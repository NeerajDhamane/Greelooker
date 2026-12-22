"""Local CPU image inference. No image persistence or external network requests."""
import hashlib
import io
import json
import logging
import math
import os
from pathlib import Path
from threading import BoundedSemaphore
import warnings

MAX_BYTES=5*1024*1024
MAX_PIXELS=20_000_000
FORMATS={'image/jpeg':'JPEG','image/png':'PNG','image/webp':'WEBP'}


def manifest_digest(path):
    data=json.loads(Path(path).read_text(encoding='utf-8'))
    return hashlib.sha256(json.dumps(data,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode('utf-8')).hexdigest()


def extension_version(report):
    if report.get('schema_version') in (2,3):
        settings={key:report[key] for key in ('model_sha256','base_model_sha256','source_manifest_sha256','labels','temperature','thresholds','decision_mode')}
        if report['schema_version']==3:
            settings['legacy_consensus']=report['legacy_consensus']
            settings['legacy_fallback']=report['legacy_fallback']
        if report.get('batches'):
            settings['batches']=report['batches']
        if report.get('guards'):
            settings['guards']=report['guards']
        digest=hashlib.sha256(json.dumps(settings,sort_keys=True,separators=(',',':')).encode()).hexdigest()
        return 'gl-vision-'+digest[:16]
    return 'gl-vision-'+report['model_sha256'][:16]


class InvalidPhoto(ValueError): pass
class VisionUnavailable(RuntimeError): pass


def preprocess(raw,content_type):
    from PIL import Image, ImageOps, UnidentifiedImageError
    import numpy as np
    if not isinstance(raw,bytes) or not 0<len(raw)<=MAX_BYTES or content_type not in FORMATS:
        raise InvalidPhoto('Use a JPEG, PNG or WebP image up to 5 MB')
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error',Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(raw)) as image:
                if image.format!=FORMATS[content_type] or image.width*image.height>MAX_PIXELS or min(image.size)<64 or getattr(image,'n_frames',1)!=1:
                    raise InvalidPhoto('Unsupported photo format or dimensions')
                image.verify()
            with Image.open(io.BytesIO(raw)) as image:
                rgb=ImageOps.exif_transpose(image).convert('RGB').resize((224,224),Image.Resampling.BILINEAR)
                array=np.asarray(rgb,dtype=np.float32)/255
    except (UnidentifiedImageError,OSError,Image.DecompressionBombError,Image.DecompressionBombWarning,ValueError) as error:
        raise InvalidPhoto('Invalid or unsupported photo') from error
    # Reject visually blank photos before attempting species identification.
    if float(array.std(axis=(0,1)).max())<.015:
        return None
    mean=np.array([.485,.456,.406],dtype=np.float32); std=np.array([.229,.224,.225],dtype=np.float32)
    return ((array-mean)/std).transpose(2,0,1)[None].copy()


class VisionModel:
    def __init__(self, directory=None, require_release_audit=True):
        self.directory=Path(directory or os.environ.get('GL_VISION_MODEL_DIR',Path(__file__).with_name('vision')))
        self.require_release_audit=require_release_audit
        self.session=None
        self.report=None
        self.extension_session=None
        self.extension_report=None
        self.slots=BoundedSemaphore(2)
        try:
            import onnxruntime as ort
            report=json.loads((self.directory/'evaluation.json').read_text(encoding='utf-8'))
            model=self.directory/'model.onnx'
            digest=hashlib.sha256(model.read_bytes()).hexdigest()
            metrics=report['metrics']
            if not report['passed'] or digest!=report['model_sha256'] or report['model_version']!='gl-vision-'+digest[:16] or metrics['known_top1']<.65 or metrics['known_top3']<.85 or metrics['unknown_rejection']<.7 or metrics['accepted_accuracy']<.75 or metrics['known_coverage']<.35:
                raise ValueError('Vision artifact did not pass integrity or quality gate')
            if len(report['labels'])!=len(report['names']) or report['labels'][-1]!='__unknown__' or not .45<=report['threshold']<=1 or not 0<=report['margin']<=1 or not .01<=report['temperature']<=10:
                raise ValueError('Invalid vision manifest')
            options=ort.SessionOptions(); options.intra_op_num_threads=2; options.inter_op_num_threads=1
            self.session=ort.InferenceSession(str(model),sess_options=options,providers=['CPUExecutionProvider'])
            self.report=report
            self.load_extension(options,ort)
        except Exception as error:
            # Recommendation inference remains available without the optional vision artifact.
            logging.getLogger(__name__).warning('Vision model unavailable: %s',type(error).__name__)
            self.session=None

    def load_extension(self, options, ort):
        directory=self.directory/'catalog-extension'
        if not directory.exists():
            return
        try:
            report=json.loads((directory/'evaluation.json').read_text(encoding='utf-8'))
            path=directory/'catalog-extension.onnx'
            digest=hashlib.sha256(path.read_bytes()).hexdigest()
            labels=report['labels']; thresholds=report['thresholds']; metrics=report['metrics']
            primary=report.get('decision_mode') in ('primary','consensus')
            consensus=report.get('decision_mode')=='consensus'
            old=set(self.report['labels'][:-1]); new=set(report['new_species'])
            if (report['schema_version']!=(3 if consensus else 2 if primary else 1) or not report['passed'] or report['base_model_sha256']!=self.report['model_sha256'] or
                    report['model_sha256']!=digest or report['model_version']!=extension_version(report) or
                    not 2<=len(labels)<=1001 or labels[-1]!='__unknown__' or len(set(labels))!=len(labels) or
                    labels[:len(self.report['labels'])-1]!=self.report['labels'][:-1] or
                    any(not isinstance(label,str) or not label or len(label)>200 for label in labels) or
                    not thresholds or set(thresholds)!=(old|new if primary else new) or not new or
                    not new<=set(labels)-set(self.report['labels']) or
                    not math.isfinite(report['temperature']) or not .01<=report['temperature']<=10):
                raise ValueError('Catalog extension integrity check failed')
            for label,rule in thresholds.items():
                result=report['test_metrics'][label]
                baseline=report.get('legacy_baseline_metrics',{}).get(label)
                relative=(label in old and baseline and .80<=result['precision']<=1 and
                    result['precision']>=baseline['precision']+.10 and result['recall']>=baseline['recall'])
                if (not .45<=rule['threshold']<=1 or not 0<=rule['margin']<=1 or
                        result['count']<15 or not .50<=result['recall']<=1 or (not .90<=result['precision']<=1 and not relative)):
                    raise ValueError('Catalog species quality gate failed')
            if consensus:
                if set(report['legacy_consensus'])!=old:
                    raise ValueError('Legacy consensus labels mismatch')
                for rule in report['legacy_consensus'].values():
                    if (rule.get('mode') not in ('required','fallback') or not .20<=rule['threshold']<=1 or
                            not 0<=rule['margin']<=1 or not .45<=rule['base_threshold']<=1 or not 0<=rule['base_margin']<=1):
                        raise ValueError('Invalid legacy consensus rule')
                if not set(report['legacy_fallback'])<=old or any(not .6<=rule['threshold']<=1 or not 0<=rule['margin']<=1 for rule in report['legacy_fallback'].values()):
                    raise ValueError('Invalid legacy fallback rule')
                if self.require_release_audit:
                    audit_path=directory/'independent-audit.json'
                    audit=json.loads(audit_path.read_text(encoding='utf-8'))
                    if (not audit['comparative_release_passed'] or report['independent_audit_sha256']!=manifest_digest(audit_path) or
                            report['independent_manifest_sha256']!=manifest_digest(directory/'independent-manifest.json')):
                        raise ValueError('Independent legacy release audit missing or invalid')
            if not .85<=metrics['unknown_rejection']<=1:
                raise ValueError('Catalog extension failed unknown rejection quality gate')
            if primary:
                if (report['source_manifest_sha256']!=manifest_digest(directory/'source_manifest.json') or
                        not .65<=metrics['raw_known_top1']<=1 or
                        not self.report['metrics']['known_coverage']-.06<=metrics['old_coverage']<=1 or
                        not self.report['metrics']['accepted_accuracy']-.02<=metrics['old_accepted_accuracy']<=1 or
                        not .94<=metrics['accepted_accuracy']<=1):
                    raise ValueError('Primary model failed existing species quality gate')
            elif (metrics['unknown_rejection']<metrics['baseline_unknown_rejection']-.025 or
                  not 0<=metrics['old_accepted_accuracy']<=1 or
                  metrics['old_accepted_accuracy']<metrics['baseline_old_accepted_accuracy']-.02):
                raise ValueError('Catalog extension failed aggregate quality gate')
            supported=old|new
            outputs={'logits'}
            for batch in report.get('batches',[]):
                batch_labels=batch['labels']; rules=batch['thresholds']; result=batch['metrics']
                if (not consensus or not rules or not set(rules)<=set(batch_labels[:-1]) or
                        set(rules)&supported or batch_labels[-1]!='__unknown__' or
                        len(set(batch_labels))!=len(batch_labels) or not 2<=len(batch_labels)<=1001 or
                        batch['output'] in outputs or not .01<=batch['temperature']<=10 or
                        not .85<=result['unknown_rejection']<=1 or
                        result['unknown_rejection']<batch['baseline_unknown_rejection']-.025 or
                        not .94<=result['accepted_accuracy']<=1):
                    raise ValueError('Catalog batch quality gate failed')
                for label,rule in rules.items():
                    test=batch['test_metrics'][label]
                    if (not .45<=rule['threshold']<=1 or not 0<=rule['margin']<=1 or
                            test['count']<15 or not .50<=test['recall']<=1 or not .90<=test['precision']<=1):
                        raise ValueError('Catalog batch species quality gate failed')
                supported.update(rules); outputs.add(batch['output'])
            seen_guards=set()
            for guard in report.get('guards',[]):
                source=next((batch for batch in report.get('batches',[]) if batch['output']==guard['output']),None)
                if (source is None or guard['output'] in seen_guards or not guard['rules'] or not set(guard['rules'])<=supported or
                        any(rule.get('mode','disagreement') not in ('disagreement','confirmation') or not .25<=rule['threshold']<=1 or not 0<=rule['margin']<=1 for rule in guard['rules'].values()) or
                        not .94<=guard['metrics']['accepted_accuracy']<=1 or not .90<=guard['metrics']['unknown_rejection']<=1):
                    raise ValueError('Catalog disagreement guard failed quality checks')
                seen_guards.add(guard['output'])
            if len(supported)>1000:
                raise ValueError('Catalog species limit exceeded')
            self.extension_session=ort.InferenceSession(str(path),sess_options=options,providers=['CPUExecutionProvider'])
            if not outputs<={output.name for output in self.extension_session.get_outputs()}:
                raise ValueError('Catalog model outputs missing')
            self.extension_report=report
        except Exception as error:
            logging.getLogger(__name__).warning('Catalog vision extension unavailable: %s',type(error).__name__)
            self.extension_session=None
            self.extension_report=None

    def info(self):
        if self.report is None: return {'status':'unavailable'}
        info={'status':'ready','model_version':self.report['model_version'],'species':self.report['labels'][:-1],'metrics':self.report['metrics']}
        if self.extension_report:
            info['model_version']=self.extension_report['model_version']
            info['species']+=self.extension_report['new_species']
            info['extension_metrics']=self.extension_report['metrics']
            for batch in self.extension_report.get('batches',[]):
                info['species']+=sorted(batch['thresholds'])
                info['extension_metrics']=batch['metrics']
            for guard in self.extension_report.get('guards',[]):
                if guard['output']==self.extension_report['batches'][-1]['output']:
                    info['extension_metrics']=guard['metrics']
            if self.extension_report.get('decision_mode') in ('primary','consensus'):
                info['metrics']={**info['extension_metrics'],'known_top1':self.extension_report['metrics']['raw_known_top1']}
                if self.extension_report.get('batches'):
                    info['initial_extension_metrics']=self.extension_report['metrics']
                info['baseline_metrics']=self.report['metrics']
        return info

    def extension_prediction(self,tensor):
        if self.extension_session is None:
            return None
        import numpy as np
        report=self.extension_report
        batches=report.get('batches',[])
        outputs=self.extension_session.run(['logits']+[batch['output'] for batch in batches],{'image':tensor})
        logits=outputs[0][0]
        if len(logits)!=len(report['labels']) or not np.isfinite(logits).all():
            raise VisionUnavailable('Invalid catalog model output')
        scaled=logits/report['temperature']; probs=np.exp(scaled-scaled.max()); probs/=probs.sum()
        order=np.argsort(-probs,kind='stable'); top=order[0]; label=report['labels'][top]
        rule=report['thresholds'].get(label)
        confidence=float(probs[top]); accepted=False; original_probs=None; rank=None
        def original_prediction():
            original=self.session.run(['logits'],{'image':tensor})[0][0]
            if len(original)!=len(self.report['labels']) or not np.isfinite(original).all():
                raise VisionUnavailable('Invalid legacy model output')
            scaled=original/self.report['temperature']; values=np.exp(scaled-scaled.max());values/=values.sum()
            return values,np.argsort(-values,kind='stable')
        if rule:
            agreement=report.get('legacy_consensus',{}).get(label)
            accepted=not (agreement and agreement.get('mode')=='required') and confidence>=rule['threshold'] and confidence-probs[order[1]]>=rule['margin']
            if not accepted and agreement and confidence>=agreement['threshold'] and confidence-probs[order[1]]>=agreement['margin']:
                original_probs,rank=original_prediction();index=rank[0]
                accepted=(self.report['labels'][index]==label and original_probs[index]>=agreement['base_threshold'] and original_probs[index]-original_probs[rank[1]]>=agreement['base_margin'])
                if accepted:confidence=float(original_probs[index])
        if not accepted and report.get('legacy_fallback'):
            if original_probs is None:original_probs,rank=original_prediction()
            index=rank[0];legacy_label=self.report['labels'][index];fallback=report['legacy_fallback'].get(legacy_label)
            if fallback and original_probs[index]>=fallback['threshold'] and original_probs[index]-original_probs[rank[1]]>=fallback['margin']:
                accepted=True;label=legacy_label;confidence=float(original_probs[index])
        guards={guard['output']:guard['rules'] for guard in report.get('guards',[])}
        for batch,output in zip(batches,outputs[1:]):
            guard=guards.get(batch['output'],{})
            if accepted and label not in guard:
                continue
            values=output[0]
            if len(values)!=len(batch['labels']) or not np.isfinite(values).all():
                raise VisionUnavailable('Invalid catalog batch output')
            scaled=values/batch['temperature']; probabilities=np.exp(scaled-scaled.max()); probabilities/=probabilities.sum()
            ranked=np.argsort(-probabilities,kind='stable')
            candidate=batch['labels'][ranked[0]]
            best=float(probabilities[ranked[0]]); gap=best-float(probabilities[ranked[1]])
            if not accepted:
                rule=batch['thresholds'].get(candidate)
                if rule and best>=rule['threshold'] and gap>=rule['margin']:
                    label=candidate; confidence=best; accepted=True
            if accepted and label in guard:
                rule=guard[label]
                confident=best>=rule['threshold'] and gap>=rule['margin']
                if rule.get('mode','disagreement')=='confirmation':
                    accepted=candidate==label and confident
                elif candidate!=label and confident:
                    accepted=False
        if not accepted:return None
        name=self.report['names'][self.report['labels'].index(label)] if label in self.report['labels'] else label
        return {'scientific_name':label,'name':name,'confidence':round(confidence,4)}

    def identify(self,raw,content_type):
        if self.session is None: raise VisionUnavailable('Plant identification model unavailable')
        if not self.slots.acquire(blocking=False): raise VisionUnavailable('Plant identification is busy')
        try:
            import numpy as np
            tensor=preprocess(raw,content_type)
            version=self.extension_report['model_version'] if self.extension_report else self.report['model_version']
            unknown={'status':'unknown','model_version':version,'predictions':[]}
            if tensor is None: return unknown
            if self.extension_report and self.extension_report.get('decision_mode') in ('primary','consensus'):
                prediction=self.extension_prediction(tensor)
                return {'status':'identified','model_version':version,'predictions':[prediction]} if prediction else unknown
            logits=self.session.run(['logits'],{'image':tensor})[0][0]
            if len(logits)!=len(self.report['labels']) or not np.isfinite(logits).all(): raise VisionUnavailable('Invalid model output')
            scaled=logits/self.report['temperature']; probs=np.exp(scaled-scaled.max()); probs/=probs.sum()
            order=np.argsort(-probs,kind='stable')
            if order[0]==len(probs)-1 or probs[order[0]]<self.report['threshold'] or probs[order[0]]-probs[order[1]]<self.report['margin']:
                prediction=self.extension_prediction(tensor)
                return {'status':'identified','model_version':version,'predictions':[prediction]} if prediction else unknown
            predictions=[{'scientific_name':self.report['labels'][i],'name':self.report['names'][i],'confidence':round(float(probs[i]),4)} for i in order if self.report['labels'][i]!='__unknown__'][:3]
            return {'status':'identified','model_version':version,'predictions':predictions}
        finally: self.slots.release()
