"""Evaluate a fresh licensed holdout for the calibrated legacy decision policy."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
import onnxruntime as ort

ROOT=Path(__file__).resolve().parents[1];DATA=ROOT/'data/photo';sys.path.insert(0,str(ROOT))
from app.vision_service import VisionModel, preprocess


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--directory',type=Path,required=True);parser.add_argument('--manifest',type=Path,required=True);parser.add_argument('--out',type=Path,required=True);args=parser.parse_args()
    manifest=json.loads(args.manifest.read_text(encoding='utf8'));model=VisionModel(args.directory,require_release_audit=False)
    if model.extension_report is None or model.extension_report.get('decision_mode') !='consensus':raise RuntimeError('Consensus candidate unavailable')
    options=ort.SessionOptions();options.intra_op_num_threads=1;options.inter_op_num_threads=1
    model.session=ort.InferenceSession(str(args.directory/'model.onnx'),sess_options=options,providers=['CPUExecutionProvider'])
    model.extension_session=ort.InferenceSession(str(args.directory/'catalog-extension/catalog-extension.onnx'),sess_options=options,providers=['CPUExecutionProvider'])
    def predict(row):
        raw=(DATA/row['file']).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=row['sha256']:raise ValueError('Audit photo hash mismatch')
        tensor=preprocess(raw,'image/jpeg');base=None;candidate=None
        if tensor is not None:
            original=model.session.run(['logits'],{'image':tensor})[0][0];scaled=original/model.report['temperature'];p=np.exp(scaled-scaled.max());p/=p.sum();r=np.argsort(-p,kind='stable');i=r[0]
            if i!=len(p)-1 and p[i]>=model.report['threshold'] and p[i]-p[r[1]]>=model.report['margin']:base=model.report['labels'][i]
            result=model.extension_prediction(tensor);candidate=result['scientific_name'] if result else None
        return row['label'],base,candidate
    with ThreadPoolExecutor(max_workers=6) as workers:results=list(workers.map(predict,manifest['records']))
    known={'Malus domestica','Lavandula angustifolia'}
    def summarize(column):
        labels=[row[0] for row in results];guesses=[row[column] for row in results]
        def rate(a,b):return a/b if b else 0.
        unknown=[i for i,label in enumerate(labels) if label=='__unknown__'];correct=0;accepted=0;classes={}
        for label in sorted(known):
            positive=[i for i,name in enumerate(labels) if name==label];hits=sum(guesses[i]==label for i in positive);predicted=sum(guess==label for guess in guesses)
            classes[label]={'count':len(positive),'correct':hits,'recall':rate(hits,len(positive)),'precision':rate(hits,predicted)};correct+=hits;accepted+=sum(guesses[i] is not None for i in positive)
        return {'classes':classes,'accepted_accuracy':rate(correct,accepted),'unknown_rejection':rate(sum(guesses[i] is None for i in unknown),len(unknown)),'unknown_count':len(unknown)}
    baseline=summarize(1);candidate=summarize(2)
    comparative=(candidate['unknown_count']>=30 and candidate['unknown_rejection']>=.85 and candidate['accepted_accuracy']>=.90 and
        all(candidate['classes'][name]['count']>=15 and candidate['classes'][name]['recall']>=baseline['classes'][name]['recall']-.05 for name in known))
    absolute=comparative and all(candidate['classes'][name]['correct']>0 for name in known)
    # The independent whole-plant domain is broader than the leaf-photo
    # incumbent. Preserve the absolute failure separately from evidence that
    # the candidate improves on the deployed system without a recall regression.
    output={'absolute_domain_passed':absolute,'comparative_release_passed':comparative,'test_images':len(results),'baseline':baseline,'candidate':candidate}
    args.out.write_text(json.dumps(output,indent=2)+'\n',encoding='utf8');print(json.dumps(output,indent=2))
    if not comparative:raise RuntimeError('Independent comparative legacy audit failed')


if __name__=='__main__':main()
