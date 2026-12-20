"""Verify exported ONNX predictions on the exact documented holdout split."""
import hashlib
import json
from pathlib import Path
import sys
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from app.vision_service import VisionModel,preprocess


def main():
    model=VisionModel()
    if model.info()['status']!='ready': raise RuntimeError('Vision model unavailable')
    report=model.report
    manifest=json.loads((ROOT/'app/vision/source_manifest.json').read_text(encoding='utf-8'))
    records={r['row']:r for r in manifest['records']}
    known=unknown=correct=top3=accepted=accepted_correct=rejected=0
    for row_id in report['split_manifest']['test']:
        row=records[row_id]; raw=(ROOT/'data/photo'/row['file']).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=row['sha256']: raise ValueError('Test image checksum mismatch')
        tensor=preprocess(raw,'image/jpeg')
        logits=model.session.run(['logits'],{'image':tensor})[0][0]
        logits=logits/report['temperature']; probs=np.exp(logits-logits.max());probs/=probs.sum()
        order=np.argsort(-probs,kind='stable'); label=report['labels'].index(row['label'])
        is_accepted=order[0]!=len(probs)-1 and probs[order[0]]>=report['threshold'] and probs[order[0]]-probs[order[1]]>=report['margin']
        if row['label']=='__unknown__': unknown+=1;rejected+=not is_accepted
        else:
            known+=1;correct+=order[0]==label;top3+=label in order[:3]
            accepted+=is_accepted;accepted_correct+=is_accepted and order[0]==label
    observed={'known_top1':correct/known,'known_top3':top3/known,'known_coverage':accepted/known,'accepted_accuracy':accepted_correct/accepted,'unknown_rejection':rejected/unknown}
    for key,value in observed.items():
        if abs(value-report['metrics'][key])>.005: raise RuntimeError(f'ONNX evaluation mismatch: {key}')
    print(json.dumps({'model_version':report['model_version'],'test_images':known+unknown,'onnx_metrics':observed},indent=2))


if __name__=='__main__': main()
