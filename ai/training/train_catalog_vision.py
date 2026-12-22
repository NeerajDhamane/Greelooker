"""Train a conservative catalog extension using the existing local ONNX backbone.

Existing accepted predictions remain authoritative. The second classifier can
answer only where the incumbent abstained and its species passed independent
validation and held-out acceptance checks. No source downloads occur here.
"""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper
import torch
from torch import nn

from expand_vision import DATA, ROOT, image_hash, make_session, features, sha

sys.path.insert(0,str(ROOT))
from app.vision_service import preprocess

MIN_TEST = 15
MIN_RECALL = .50
MIN_PRECISION = .90
MIN_VALIDATION_PRECISION = .95
MAX_UNKNOWN_LOSS = .025


def split_manifest(manifest, incumbent, hash_cache=None):
    records={row['row']:row for row in manifest['records']}
    splits={name:[records[row] for row in ids] for name,ids in incumbent['split_manifest'].items()}
    seen={row['sha256'] for rows in splits.values() for row in rows}
    groups={row['capture_group']:name for name,rows in splits.items() for row in rows}
    old_ids={row['row'] for rows in splits.values() for row in rows}
    labels=set(manifest['labels'])
    cached={}
    if hash_cache and hash_cache.exists():
        cached=json.loads(hash_cache.read_text(encoding='utf-8'))
    index={name:[defaultdict(set) for _ in range(5)] for name in splits}
    mask=(1<<13)-1

    def perceptual(row):
        key=row['sha256']
        if key not in cached:
            cached[key]=image_hash(DATA/row['file'])
        return cached[key]

    def register(code,split):
        for chunk,bucket in enumerate(index[split]):
            bucket[(code>>(13*chunk))&mask].add(code)

    def overlaps(code,split):
        # Two 64-bit hashes with Hamming distance <=4 must share at least
        # one of five non-overlapping chunks. Only those codes need a
        # full-distance comparison, preserving the original threshold.
        for other,buckets in index.items():
            if other==split:
                continue
            for chunk,bucket in enumerate(buckets):
                key=(code>>(13*chunk))&mask
                if any((code^candidate).bit_count()<=4 for candidate in bucket.get(key,())):
                    return True
        return False

    for name,rows in splits.items():
        for row in rows:
            register(perceptual(row),name)
    for row in manifest['records']:
        if row['row'] in old_ids or row['label'] not in labels:
            continue
        split=row['fixed_split']; group=row['capture_group']
        if row['sha256'] in seen or (group in groups and groups[group]!=split):
            continue
        code=perceptual(row)
        if overlaps(code,split):
            continue
        seen.add(row['sha256']);groups[group]=split;register(code,split);splits[split].append(row)
    if hash_cache:
        temporary=hash_cache.with_suffix('.tmp.json')
        temporary.write_text(json.dumps(cached,separators=(',',':')),encoding='utf-8')
        temporary.replace(hash_cache)
    return splits


def probs(logits,temperature):
    values=np.asarray(logits,dtype=np.float64)/temperature
    result=np.exp(values-values.max(axis=1,keepdims=True))
    return result/result.sum(axis=1,keepdims=True)


def top_predictions(probabilities):
    order=np.argsort(-probabilities,axis=1,kind='stable')
    top=order[:,0]
    best=probabilities[np.arange(len(top)),top]
    margin=best-probabilities[np.arange(len(top)),order[:,1]]
    return top,best,margin


def accepted_base(logits,report):
    top,best,margin=top_predictions(probs(logits,report['temperature']))
    return np.where((top!=len(report['labels'])-1)&(best>=report['threshold'])&(margin>=report['margin']),top,-1)


def rate(numerator,denominator):
    return float(numerator/denominator) if denominator else 0.0


def species_metrics(targets, guesses, target):
    correct=np.count_nonzero((targets==target)&(guesses==target))
    count=np.count_nonzero(targets==target)
    predicted=np.count_nonzero(guesses==target)
    return {'count':int(count),'accepted':int(predicted),'correct':int(correct),
            'recall':rate(correct,count),'precision':rate(correct,predicted)}


def select_thresholds(logits,targets,base,labels,old_count,unknown):
    """Select thresholds on validation data only, with zero unknown false positives per class."""
    best=None
    for temperature in (.75,1.,1.5,2.,3.):
        top,confidence,margin=top_predictions(probs(logits,temperature))
        thresholds={}; metrics={}
        for index in range(old_count,len(labels)-1):
            options=[]
            for threshold in (.45,.50,.55,.60,.65,.70,.75,.80,.85,.90,.95):
                for gap in (.15,.25,.35):
                    accepted=(base<0)&(top==index)&(confidence>=threshold)&(margin>=gap)
                    guesses=np.where(accepted,index,-1)
                    result=species_metrics(targets,guesses,index)
                    if (result['count']>=MIN_TEST and result['recall']>=MIN_RECALL and
                            result['precision']>=MIN_VALIDATION_PRECISION and not np.any(accepted&(targets==unknown))):
                        options.append((result['recall'],result['precision'],threshold,gap,result))
            if options:
                _,_,threshold,gap,result=max(options,key=lambda item:item[:4])
                thresholds[labels[index]]={'threshold':threshold,'margin':gap}
                metrics[labels[index]]=result
        score=(len(thresholds),sum(m['recall'] for m in metrics.values()))
        if best is None or score>best[0]:
            best=(score,temperature,thresholds,metrics)
    return best


def extension_predictions(logits,base,labels,temperature,thresholds):
    top,confidence,margin=top_predictions(probs(logits,temperature))
    out=np.full(len(top),-1,dtype=np.int64)
    for label,rule in thresholds.items():
        index=labels.index(label)
        accepted=(base<0)&(top==index)&(confidence>=rule['threshold'])&(margin>=rule['margin'])
        out[accepted]=index
    return out


def evaluate(targets,base,extension,labels,old_labels):
    mapped=np.full(len(base),-1,dtype=np.int64)
    for index,label in enumerate(old_labels[:-1]):
        mapped[base==index]=labels.index(label)
    combined=np.where(mapped>=0,mapped,extension)
    known=targets!=len(labels)-1
    old=np.isin(targets,[labels.index(label) for label in old_labels[:-1]])
    def accepted_accuracy(mask,guesses):
        return rate(np.count_nonzero(mask&(targets==guesses)),np.count_nonzero(mask&(guesses>=0)))
    return {'known_count':int(known.sum()),'unknown_count':int((~known).sum()),
        'known_coverage':rate(np.count_nonzero(known&(combined>=0)),np.count_nonzero(known)),
        'accepted_accuracy':accepted_accuracy(known,combined),
        'unknown_rejection':rate(np.count_nonzero((~known)&(combined<0)),np.count_nonzero(~known)),
        'baseline_unknown_rejection':rate(np.count_nonzero((~known)&(mapped<0)),np.count_nonzero(~known)),
        'old_accepted_accuracy':accepted_accuracy(old,combined),'baseline_old_accepted_accuracy':accepted_accuracy(old,mapped),
        'classes':{label:species_metrics(targets,combined,index) for index,label in enumerate(labels[:-1])}}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--base',type=Path,default=ROOT/'app/vision')
    parser.add_argument('--manifest',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    if (args.out/'catalog-extension.onnx').exists():
        raise RuntimeError('Choose a new candidate directory')
    torch.manual_seed(2026);torch.set_num_threads(4)
    report=json.loads((args.base/'evaluation.json').read_text(encoding='utf-8'))
    manifest=json.loads(args.manifest.read_text(encoding='utf-8'))
    old_labels=report['labels']; new_labels=set(manifest['labels'])-set(old_labels)
    if not new_labels:
        raise RuntimeError('No additional qualified species')
    labels=old_labels[:-1]+sorted(new_labels)+['__unknown__']
    splits=split_manifest(manifest,report)
    # Exclude any class that loses independent samples after deduplication.
    qualified=[name for name in sorted(new_labels) if all(sum(row['label']==name for row in splits[s])>=n
               for s,n in [('train',35),('validation',MIN_TEST),('test',MIN_TEST)])]
    labels=old_labels[:-1]+qualified+['__unknown__']
    if not qualified:
        raise RuntimeError('No classes retained enough disjoint photos')
    splits={split:[row for row in rows if row['label'] in labels] for split,rows in splits.items()}
    print('Training candidate species',len(labels)-1,'new',len(qualified),'rows',{s:len(r) for s,r in splits.items()},flush=True)
    model_path=args.base/'model.onnx'
    if sha(model_path)!=report['model_sha256']:
        raise RuntimeError('Incumbent checksum mismatch')
    graph=onnx.load(model_path);final=graph.graph.node[-1]
    if final.op_type!='Gemm' or list(final.output)!=['logits']:
        raise RuntimeError('Unsupported local model head')
    initializers={item.name:numpy_helper.to_array(item) for item in graph.graph.initializer}
    old_weight=initializers[final.input[1]].copy();old_bias=initializers[final.input[2]].copy()
    hidden=old_weight.shape[1]
    embed=onnx.ModelProto();embed.CopyFrom(graph);embed.graph.node.pop();del embed.graph.output[:]
    embed.graph.output.append(helper.make_tensor_value_info(final.input[0],onnx.TensorProto.FLOAT,['batch',hidden]))
    embed.graph.input[0].type.tensor_type.shape.dim[0].dim_param='batch'
    session=make_session(embed)
    x,y=features(session,splits['train'],labels);xv,yv=features(session,splits['validation'],labels)
    old_weights=torch.from_numpy(old_weight);old_biases=torch.from_numpy(old_bias)
    base_validation=accepted_base(nn.functional.linear(xv,old_weights,old_biases).numpy(),report)
    # Warm-start all original class weights, then fine-tune using balanced real photos.
    head=nn.Linear(hidden,len(labels));old_indices=[labels.index(name) for name in old_labels]
    with torch.no_grad():
        for old_index,index in enumerate(old_indices):
            head.weight[index]=old_weights[old_index];head.bias[index]=old_biases[old_index]
    optimizer=torch.optim.AdamW(head.parameters(),lr=.004,weight_decay=.01)
    class_weights=(torch.bincount(y,minlength=len(labels)).float().mean()/torch.bincount(y,minlength=len(labels)).float()).sqrt()
    selected=None
    for epoch in range(50):
        head.train()
        for batch in torch.randperm(len(y)).split(64):
            loss=nn.functional.cross_entropy(head(x[batch]),y[batch],weight=class_weights)
            optimizer.zero_grad();loss.backward();optimizer.step()
        if epoch%10!=9:
            continue
        head.eval()
        with torch.no_grad():
            candidate=select_thresholds(head(xv).numpy(),yv.numpy(),base_validation,labels,len(old_labels)-1,len(labels)-1)
        if selected is None or candidate[0]>selected[0][0]:
            selected=(candidate,{name:value.detach().clone() for name,value in head.state_dict().items()})
        print('Epoch',epoch+1,'validation qualified',candidate[0][0],flush=True)
    (_,temperature,thresholds,validation),state=selected
    args.out.mkdir(parents=True,exist_ok=True)
    if not thresholds:
        (args.out/'evaluation.json').write_text(json.dumps({'passed':False,'stage':'validation','qualified':qualified},indent=2),encoding='utf-8')
        raise RuntimeError('No new species passed validation')
    head.load_state_dict(state);head.eval()
    for item in graph.graph.initializer:
        if item.name==final.input[1]:item.CopyFrom(numpy_helper.from_array(head.weight.detach().numpy(),item.name))
        elif item.name==final.input[2]:item.CopyFrom(numpy_helper.from_array(head.bias.detach().numpy(),item.name))
    graph.graph.output[0].type.tensor_type.shape.dim[1].dim_value=len(labels)
    candidate_path=args.out/'candidate.onnx';onnx.checker.check_model(graph);onnx.save(graph,candidate_path)
    # Test only the selected weights and locked validation thresholds against
    # the actual exported ONNX graph. Each class has a predeclared release gate.
    candidate_session=make_session(onnx.load(candidate_path))
    xt,yt=features(session,splits['test'],labels);base_test=accepted_base(nn.functional.linear(xt,old_weights,old_biases).numpy(),report)
    scores=[]
    for row in splits['test']:
        raw=(DATA/row['file']).read_bytes();scores.append(candidate_session.run(['logits'],{'image':preprocess(raw,'image/jpeg')})[0][0])
    scores=np.asarray(scores);targets=yt.numpy()
    proposed=extension_predictions(scores,base_test,labels,temperature,thresholds)
    test_results={label:species_metrics(targets,proposed,labels.index(label)) for label in thresholds}
    accepted={label:rule for label,rule in thresholds.items() if test_results[label]['count']>=MIN_TEST and
              test_results[label]['recall']>=MIN_RECALL and test_results[label]['precision']>=MIN_PRECISION}
    final_extension=extension_predictions(scores,base_test,labels,temperature,accepted)
    result=evaluate(targets,base_test,final_extension,labels,old_labels)
    # Unknown samples from the incumbent must preserve the established safety gate.
    passed=bool(accepted) and result['unknown_rejection']>=max(.85,result['baseline_unknown_rejection']-MAX_UNKNOWN_LOSS) and result['old_accepted_accuracy']>=result['baseline_old_accepted_accuracy']-.02
    artifact={'schema_version':1,'base_model_sha256':report['model_sha256'],'model_sha256':sha(candidate_path),
        'labels':labels,'temperature':temperature,'thresholds':accepted,'validation_thresholds':thresholds,
        'validation_metrics':validation,'test_metrics':test_results,'metrics':result,'passed':passed,
        'split_manifest':{name:[row['row'] for row in rows] for name,rows in splits.items()},
        'source_catalog_sha256':manifest.get('catalog_sha256'),'new_species':sorted(accepted) if passed else []}
    artifact['model_version']='gl-vision-'+artifact['model_sha256'][:16]
    (args.out/'evaluation.json').write_text(json.dumps(artifact,indent=2)+'\n',encoding='utf-8')
    print('Test passed',passed,'new accepted',sorted(accepted),'unknown rejection',result['unknown_rejection'],'old accepted accuracy',result['old_accepted_accuracy'],flush=True)
    if not passed:raise RuntimeError('Candidate release gate failed; incumbent remains active')
    candidate_path.replace(args.out/'catalog-extension.onnx')
    (args.out/'source_manifest.json').write_text(json.dumps({**manifest,'records':[row for rows in splits.values() for row in rows]},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__': main()
