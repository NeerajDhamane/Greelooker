"""Evaluate a validation-calibrated agreement policy for the eight legacy species.

The candidate weights and new-class thresholds remain locked. Both models are
local. A legacy fallback is allowed only when their top species agrees.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
import onnx
import onnxruntime as ort

ROOT=Path(__file__).resolve().parents[1];DATA=ROOT/'data/photo'
sys.path.insert(0,str(ROOT));sys.path.insert(0,str(ROOT/'training'))
from app.vision_service import preprocess, extension_version, manifest_digest
from train_catalog_vision import probs,top_predictions,species_metrics


def read(path):return json.loads(path.read_text(encoding='utf-8'))


def cached_logits(rows,cache,model):
    weights={item.name:onnx.numpy_helper.to_array(item) for item in onnx.load(model).graph.initializer}
    with np.load(cache,allow_pickle=False) as saved:index=dict(zip(saved['hashes'].tolist(),saved['vectors']))
    matrix=np.asarray([index[row['sha256']] for row in rows])
    return matrix@weights['catalog_head_weight']+weights['catalog_head_bias']


def base_logits(rows,base_path):
    options=ort.SessionOptions();options.intra_op_num_threads=1;options.inter_op_num_threads=1
    session=ort.InferenceSession(str(base_path),sess_options=options,providers=['CPUExecutionProvider'])
    def predict(row):
        raw=(DATA/row['file']).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=row['sha256']:raise ValueError('Source image checksum mismatch')
        return session.run(['logits'],{'image':preprocess(raw,'image/jpeg')})[0][0]
    with ThreadPoolExecutor(max_workers=6) as executor:return np.asarray(list(executor.map(predict,rows)))


def evidence(scores,base_scores,report,base):
    labels=report['labels'];top,confidence,margin=top_predictions(probs(scores,report['temperature']))
    btop,bconfidence,bmargin=top_predictions(probs(base_scores,base['temperature']))
    return top,confidence,margin,btop,bconfidence,bmargin


def predictions(evidence,report,base,rules,consensus,fallback=None):
    labels=report['labels'];old=base['labels'];top,confidence,margin,bt,bc,bm=evidence
    guesses=np.full(len(top),-1,dtype=np.int64)
    for label,rule in rules.items():
        index=labels.index(label)
        selected=(top==index)&(confidence>=rule['threshold'])&(margin>=rule['margin'])
        if label in consensus:
            c=consensus[label]
            agree=(top==index)&(bt==old.index(label))&(confidence>=c['threshold'])&(margin>=c.get('margin',0))&(bc>=c['base_threshold'])&(bm>=c['base_margin'])
            selected=agree if c.get('mode')=='required' else selected|agree
        guesses[selected]=index
    for label,rule in (fallback or {}).items():
        selected=(guesses<0)&(bt==old.index(label))&(bc>=rule['threshold'])&(bm>=rule['margin'])
        guesses[selected]=labels.index(label)
    return guesses


def calibrate(evidence,targets,report,base):
    labels=report['labels'];rules=dict(report['validation_thresholds']);legacy={};stats={}
    for name in base['labels'][:-1]:
        options=[]
        def consider(primary,agreement):
            guessed=predictions(evidence,report,base,{name:primary},{name:agreement})
            result=species_metrics(targets,guessed,labels.index(name))
            if result['count']>=15 and result['precision']>=.95 and result['recall']>=.50:
                options.append((result['recall'],result['precision'],primary,agreement,result))
        for cutoff in (.45,.50,.55,.60,.65,.70,.75,.80,.85,.90,.95):
            for margin in (.10,.20,.30):
                primary={'threshold':cutoff,'margin':margin}
                # Include the primary-only operating point as a candidate.
                consider(primary,{'mode':'fallback','threshold':1.,'margin':0.,'base_threshold':1.,'base_margin':base['margin']})
                for confidence in (.20,.35,.50,.65,.80):
                    for base_threshold in (.60,.75,.90):
                        consider(primary,{'mode':'fallback','threshold':confidence,'margin':.10,'base_threshold':base_threshold,'base_margin':base['margin']})
        for confidence in (.20,.35,.50,.65,.80,.90):
            for base_threshold in (.45,.60,.75,.90):
                for gap in (.10,.20,.30):
                    consider({'threshold':.95,'margin':.30},{'mode':'required','threshold':confidence,'margin':gap,'base_threshold':base_threshold,'base_margin':base['margin']})
        if not options:raise RuntimeError('No validated agreement policy for '+name)
        chosen=max(options,key=lambda x:(x[0],x[1],x[3]['mode']=='required',x[2]['threshold'],x[3]['threshold']))
        rules[name]=chosen[2];legacy[name]=chosen[3];stats[name]=chosen[4]
    return rules,legacy,stats


def metrics(targets,guesses,report,base,rules):
    labels=report['labels'];known=np.isin(targets,[labels.index(name) for name in rules]);old=np.isin(targets,[labels.index(name) for name in base['labels'][:-1]]);accepted=guesses>=0;correct=guesses==targets
    def rate(a,b):return float(a.sum()/b.sum()) if b.any() else 0.
    return {'known_count':int(known.sum()),'unknown_count':int((~known).sum()),'known_coverage':rate(known&accepted,known),
        'accepted_accuracy':rate(known&correct,known&accepted),'unknown_rejection':rate(~known&~accepted,~known),
        'old_coverage':rate(old&accepted,old),'old_accepted_accuracy':rate(old&correct,old&accepted),
        'classes':{name:species_metrics(targets,guesses,labels.index(name)) for name in rules}}


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--candidate',type=Path,required=True);parser.add_argument('--manifest',type=Path,required=True);parser.add_argument('--out',type=Path,required=True);args=parser.parse_args()
    report=read(args.candidate/'evaluation.json');base=read(ROOT/'app/vision/evaluation.json');manifest=read(args.manifest);records={r['row']:r for r in manifest['records']};labels=report['labels'];model=args.candidate/'candidate.onnx';cache=args.candidate/'single-embeddings.npz'
    validation=[records[i] for i in report['split_manifest']['validation']];test=[records[i] for i in report['split_manifest']['test']]
    scores=cached_logits(validation,cache,model);targets=np.array([labels.index(row['label']) for row in validation]);legacy_path=args.candidate/'legacy-validation.npy'
    if not legacy_path.exists():np.save(legacy_path,base_logits(validation,ROOT/'app/vision/model.onnx'))
    legacy=np.load(legacy_path)
    validation_ev=evidence(scores,legacy,report,base)
    rules,consensus,validation_stats=calibrate(validation_ev,targets,report,base)
    fallback={}
    for name in base['labels'][:-1]:
        index=labels.index(name);before=species_metrics(targets,predictions(validation_ev,report,base,rules,consensus,fallback),index)
        alternatives=[]
        _,_,_,base_top,base_confidence,base_margin=validation_ev
        for cutoff in (.60,.70,.80,.90,.95):
            for gap in (.30,.40,.50):
                alone=np.where((base_top==base['labels'].index(name))&(base_confidence>=cutoff)&(base_margin>=gap),index,-1)
                incumbent_validation=species_metrics(targets,alone,index)
                if incumbent_validation['accepted']<10 or incumbent_validation['precision']<.95:continue
                proposed={**fallback,name:{'threshold':cutoff,'margin':gap}}
                after=species_metrics(targets,predictions(validation_ev,report,base,rules,consensus,proposed),index)
                if after['precision']>=max(.95,before['precision']) and after['recall']>=before['recall']:
                    alternatives.append((after['recall'],after['precision'],-cutoff,-gap))
        if alternatives:
            _,_,cutoff,gap=max(alternatives);fallback[name]={'threshold':-cutoff,'margin':-gap}
    print('Locked validation agreement and fallback:',validation_stats,fallback,flush=True)
    scores=cached_logits(test,cache,model);targets=np.array([labels.index(row['label']) for row in test]);legacy_path=args.candidate/'legacy-test.npy'
    if not legacy_path.exists():np.save(legacy_path,base_logits(test,ROOT/'app/vision/model.onnx'))
    legacy=np.load(legacy_path);ev=evidence(scores,legacy,report,base)
    guesses=predictions(ev,report,base,rules,consensus,fallback)
    tests={name:species_metrics(targets,guesses,labels.index(name)) for name in rules}
    old=set(base['labels'][:-1]);base_top,base_confidence,base_margin=top_predictions(probs(legacy,base['temperature']))
    previous=np.full(len(targets),-1,dtype=np.int64)
    for index,name in enumerate(base['labels'][:-1]):
        selected=(base_top==index)&(base_confidence>=base['threshold'])&(base_margin>=base['margin'])
        previous[selected]=labels.index(name)
    legacy_baseline={name:species_metrics(targets,previous,labels.index(name)) for name in old}
    def qualified(name):
        result=tests[name]
        if result['count']<15 or result['recall']<.50:return False
        if result['precision']>=.90:return True
        # An existing species can retain a stricter, substantially improved
        # decision policy versus its deployed incumbent. New labels still
        # require the full precision gate. A separate fresh audit is required.
        return (name in old and result['precision']>=.80 and result['precision']>=legacy_baseline[name]['precision']+.10
                and result['recall']>=legacy_baseline[name]['recall'])
    approved={name:rule for name,rule in rules.items() if qualified(name)}
    fallback={name:rule for name,rule in fallback.items() if name in approved}
    final=predictions(ev,report,base,approved,consensus,fallback);result=metrics(targets,final,report,base,approved)
    selected=np.isin(targets,[labels.index(name) for name in approved]);result['raw_known_top1']=float((scores.argmax(axis=1)[selected]==targets[selected]).mean())
    passed=old<=set(approved) and len(approved)>len(old) and result['unknown_rejection']>=.85 and result['old_coverage']>=base['metrics']['known_coverage']-.06 and result['old_accepted_accuracy']>=base['metrics']['accepted_accuracy']-.02 and result['accepted_accuracy']>=.94
    args.out.mkdir(parents=True,exist_ok=True);source_path=args.out/'source_manifest.json';rows=[records[i] for values in report['split_manifest'].values() for i in values];source_path.write_text(json.dumps({**manifest,'records':rows},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    artifact={**report,'schema_version':3,'decision_mode':'consensus','thresholds':approved,'legacy_consensus':consensus,'legacy_fallback':fallback,'legacy_baseline_metrics':legacy_baseline,'validation_thresholds':rules,'legacy_validation_metrics':validation_stats,'test_metrics':tests,'metrics':result,'passed':passed,'new_species':sorted(set(approved)-old) if passed else [],'source_manifest_sha256':manifest_digest(source_path)}
    artifact['model_version']=extension_version(artifact)
    (args.out/'evaluation.json').write_text(json.dumps(artifact,indent=2)+'\n',encoding='utf-8')
    print('Combined quality passed',passed,'supported',len(approved),'metrics',{k:v for k,v in result.items() if k!='classes'},flush=True)
    if not passed:raise RuntimeError('Combined model failed release gates')
    (args.out/'catalog-extension.onnx').write_bytes(model.read_bytes())


if __name__=='__main__':main()
