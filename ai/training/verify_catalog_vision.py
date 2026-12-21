"""Replay every declared held-out photograph through the released vision service."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import sys
import time
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from app.vision_service import VisionModel, preprocess


def ratio(n,d):return n/d if d else 0.


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--directory',type=Path,default=ROOT/'app/vision');args=parser.parse_args()
    model=VisionModel(args.directory);info=model.info();extension=model.extension_report
    if not extension:raise RuntimeError('No accepted catalog extension loaded')
    manifest=json.loads((args.directory/'catalog-extension/source_manifest.json').read_text(encoding='utf-8'))
    records={row['row']:row for row in manifest['records']}; supported=set(info['species']); legacy=set(model.report['labels'][:-1])
    known=unknown=accepted=correct=rejected=legacy_count=legacy_accepted=legacy_correct=0;latency=[]
    by_label={name:{'count':0,'accepted':0,'correct':0} for name in supported}
    latest=extension.get('batches',[extension])[-1]
    for guard in extension.get('guards',[]):
        if guard['output']==latest.get('output'):
            latest=guard
    test_rows=[records[row_id] for row_id in latest['split_manifest']['test']]
    def read_verified(row):
        raw=(ROOT/'data/photo'/row['file']).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=row['sha256']:raise ValueError('Holdout photo integrity mismatch')
        return raw
    # Benchmark normal runtime calls separately from the parallel replay.
    for row in test_rows[:10]:
        raw=read_verified(row);start=time.perf_counter();model.identify(raw,'image/jpeg');latency.append(time.perf_counter()-start)
    if extension.get('decision_mode') in ('primary','consensus'):
        import onnxruntime as ort
        options=ort.SessionOptions();options.intra_op_num_threads=1;options.inter_op_num_threads=1
        model.extension_session=ort.InferenceSession(str(args.directory/'catalog-extension/catalog-extension.onnx'),sess_options=options,providers=['CPUExecutionProvider'])
        def predict(row):
            tensor=preprocess(read_verified(row),'image/jpeg')
            result=model.extension_prediction(tensor) if tensor is not None else None
            return result['scientific_name'] if result else None
        with ThreadPoolExecutor(max_workers=6) as workers:
            predictions=[]
            for i,prediction in enumerate(workers.map(predict,test_rows),1):
                predictions.append(prediction)
                if i%120==0:print('Verified ONNX photos',i,'/',len(test_rows),flush=True)
    else:
        predictions=[]
        for row in test_rows:
            result=model.identify(read_verified(row),'image/jpeg')
            predictions.append(result['predictions'][0]['scientific_name'] if result['predictions'] else None)
    for row,prediction in zip(test_rows,predictions):
        if prediction and prediction not in supported:raise RuntimeError('Unsupported species leaked into result')
        target=row['label']
        if prediction:by_label[prediction]['accepted']+=1
        if target in supported:
            known+=1;by_label[target]['count']+=1;accepted+=bool(prediction);correct+=prediction==target
            by_label[target]['correct']+=prediction==target
        else:
            unknown+=1;rejected+=prediction is None
        if target in legacy:
            legacy_count+=1;legacy_accepted+=bool(prediction);legacy_correct+=prediction==target
    metrics={'known_count':known,'unknown_count':unknown,'known_coverage':ratio(accepted,known),
        'accepted_accuracy':ratio(correct,accepted),'unknown_rejection':ratio(rejected,unknown),
        'old_coverage':ratio(legacy_accepted,legacy_count),'old_accepted_accuracy':ratio(legacy_correct,legacy_accepted)}
    if extension.get('decision_mode') in ('primary','consensus'):
        for key,value in metrics.items():
            if abs(value-latest['metrics'][key])>.005:raise RuntimeError(f'Holdout metric mismatch: {key}: {value}')
        for name,result in by_label.items():
            expected=latest['metrics']['classes'][name]
            if any(result[key]!=expected[key] for key in result):raise RuntimeError(f'Per-species result mismatch: {name}')
    print(json.dumps({'model_version':info['model_version'],'supported_species':len(supported),'test_images':known+unknown,
        'actual_onnx_metrics':metrics,'median_ms':float(np.median(latency)*1000),'p95_ms':float(np.percentile(latency,95)*1000)},indent=2))


if __name__=='__main__':main()
