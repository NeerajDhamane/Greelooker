"""Local CPU image inference. No image persistence or external network requests."""
import hashlib
import io
import json
import logging
import os
from pathlib import Path
from threading import BoundedSemaphore
import warnings

MAX_BYTES=5*1024*1024
MAX_PIXELS=20_000_000
FORMATS={'image/jpeg':'JPEG','image/png':'PNG','image/webp':'WEBP'}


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
    def __init__(self, directory=None):
        self.directory=Path(directory or os.environ.get('GL_VISION_MODEL_DIR',Path(__file__).with_name('vision')))
        self.session=None
        self.report=None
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
        except Exception as error:
            # Recommendation inference remains available without the optional vision artifact.
            logging.getLogger(__name__).warning('Vision model unavailable: %s',type(error).__name__)
            self.session=None

    def info(self):
        if self.report is None: return {'status':'unavailable'}
        return {'status':'ready','model_version':self.report['model_version'],'species':self.report['labels'][:-1],'metrics':self.report['metrics']}

    def identify(self,raw,content_type):
        if self.session is None: raise VisionUnavailable('Plant identification model unavailable')
        if not self.slots.acquire(blocking=False): raise VisionUnavailable('Plant identification is busy')
        try:
            import numpy as np
            tensor=preprocess(raw,content_type)
            unknown={'status':'unknown','model_version':self.report['model_version'],'predictions':[]}
            if tensor is None: return unknown
            logits=self.session.run(['logits'],{'image':tensor})[0][0]
            if len(logits)!=len(self.report['labels']) or not np.isfinite(logits).all(): raise VisionUnavailable('Invalid model output')
            scaled=logits/self.report['temperature']; probs=np.exp(scaled-scaled.max()); probs/=probs.sum()
            order=np.argsort(-probs,kind='stable')
            if order[0]==len(probs)-1 or probs[order[0]]<self.report['threshold'] or probs[order[0]]-probs[order[1]]<self.report['margin']:
                return unknown
            predictions=[{'scientific_name':self.report['labels'][i],'name':self.report['names'][i],'confidence':round(float(probs[i]),4)} for i in order if self.report['labels'][i]!='__unknown__'][:3]
            return {'status':'identified','model_version':self.report['model_version'],'predictions':predictions}
        finally: self.slots.release()
