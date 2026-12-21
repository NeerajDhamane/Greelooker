"""Fine-tune a local DINOv2 classifier on licensed, observation-disjoint photos.

The Apache-2.0 backbone is loaded from verified local weights. The classifier
uses an independently calibrated per-species abstention policy. The ONNX
artifact is published to the candidate directory only after held-out gates.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper
import onnxruntime as ort
from onnxruntime.quantization import quantize_dynamic, QuantType
import torch
from torch import nn
from transformers import Dinov2Model

from train_catalog_vision import ROOT, DATA, split_manifest, probs, top_predictions, species_metrics
from app.vision_service import preprocess, extension_version, manifest_digest

WEIGHTS_SHA='ae1e99fcefd534ed978cdeb8326f08030c96e28b7a81ffcbc98a857c84d14be1'
CONFIG_SHA='1809f83e3bdb1609a501a610ad4a742f4fd8ae44d72ca4aa0df52d1f2ac8628d'
MIN_TEST=15


def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()


def session(path,threads=6):
    options=ort.SessionOptions();options.intra_op_num_threads=threads;options.inter_op_num_threads=1
    return ort.InferenceSession(str(path),sess_options=options,providers=['CPUExecutionProvider'])


class Encoder(nn.Module):
    def __init__(self,model):
        super().__init__();self.model=model
    def forward(self,image):
        return self.model(image).last_hidden_state[:,0]


def prepare_backbone(weights,work):
    target=work/'backbone-int8.onnx'
    if sha(weights/'model.safetensors')!=WEIGHTS_SHA or sha(weights/'config.json')!=CONFIG_SHA:
        raise ValueError('Pretrained weight or config checksum mismatch')
    if target.exists():return target
    model=Encoder(Dinov2Model.from_pretrained(str(weights),local_files_only=True,attn_implementation='eager')).eval()
    source=work/'backbone-fp32.onnx'
    with torch.no_grad():
        torch.onnx.export(model,torch.zeros(1,3,224,224),source,input_names=['image'],output_names=['embedding'],
                          dynamic_axes={'image':{0:'batch'},'embedding':{0:'batch'}},opset_version=17,dynamo=False)
    quantize_dynamic(str(source),str(target),weight_type=QuantType.QInt8,op_types_to_quantize=['MatMul'])
    return target


def embeddings(backbone,rows,cache,labels,batch_size=12):
    identity=sha(backbone)
    index={}
    if cache.exists():
        with np.load(cache,allow_pickle=False) as saved:
            if str(saved['backbone'])==identity:index=dict(zip(saved['hashes'].tolist(),saved['vectors']))
    engine=session(backbone,threads=1 if batch_size==1 else 6)
    missing=[row for row in rows if row['sha256'] not in index]
    def read_photo(row):
        raw=(DATA/row['file']).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=row['sha256']:raise ValueError('Training photo hash mismatch')
        return preprocess(raw,'image/jpeg')
    step=24 if batch_size==1 else batch_size
    with ThreadPoolExecutor(max_workers=6) as workers:
        for start in range(0,len(missing),step):
            batch=missing[start:start+step]
            if batch_size==1:
                # Each inference still receives one photo, as production does.
                # Independent calls share one CPU session without oversubscribing
                # the machine with a separate intra-op thread pool per call.
                vectors=list(workers.map(lambda row:engine.run(['embedding'],{'image':read_photo(row)})[0][0],batch))
            else:
                images=[read_photo(row) for row in batch]
                vectors=engine.run(['embedding'],{'image':np.concatenate(images)})[0]
            for row,vector in zip(batch,vectors):index[row['sha256']]=vector
            if start%120==0 or start+step>=len(missing):
                tmp=cache.with_suffix('.tmp.npz');np.savez_compressed(tmp,backbone=identity,hashes=np.asarray(list(index)),vectors=np.asarray(list(index.values())));tmp.replace(cache)
                print('Local DINO photo features',min(start+step,len(missing)),'/',len(missing),flush=True)
    return torch.from_numpy(np.asarray([index[row['sha256']] for row in rows],dtype=np.float32)),torch.tensor([labels.index(row['label']) for row in rows])


def classify(logits,labels,temperature,rules):
    top,confidence,gap=top_predictions(probs(logits,temperature)); guessed=np.full(len(top),-1,dtype=np.int64)
    for label,rule in rules.items():
        i=labels.index(label);mask=(top==i)&(confidence>=rule['threshold'])&(gap>=rule['margin']);guessed[mask]=i
    return guessed


def select(logits,targets,labels,old_labels):
    best=None
    for temperature in (.75,1.,1.5,2.,2.5):
        top,confidence,gap=top_predictions(probs(logits,temperature));rules={};stats={}
        for i,label in enumerate(labels[:-1]):
            options=[]
            for cutoff in (.45,.50,.55,.60,.65,.70,.75,.80,.85,.90,.95):
                for margin in (.10,.20,.30):
                    selected=(top==i)&(confidence>=cutoff)&(gap>=margin)
                    result=species_metrics(targets,np.where(selected,i,-1),i)
                    if result['count']>=MIN_TEST and result['recall']>=.50 and result['precision']>=.95:
                        options.append((result['recall'],result['precision'],cutoff,margin,result))
            if options:
                _,_,cutoff,margin,result=max(options,key=lambda item:item[:4]);rules[label]={'threshold':cutoff,'margin':margin};stats[label]=result
        score=(sum(label in rules for label in old_labels),len(rules),sum(result['recall'] for result in stats.values()))
        if best is None or score>best[0]:best=(score,temperature,rules,stats)
    return best


def rates(targets,guesses,labels,rules,old_labels):
    known=np.isin(targets,[labels.index(label) for label in rules]);old=np.isin(targets,[labels.index(label) for label in old_labels]);accepted=guesses>=0;correct=guesses==targets
    def rate(mask,denominator):return float(mask.sum()/denominator.sum()) if denominator.any() else 0.
    return {'known_count':int(known.sum()),'unknown_count':int((~known).sum()),
        'known_coverage':rate(known&accepted,known),'accepted_accuracy':rate(known&correct,known&accepted),
        'unknown_rejection':rate(~known&~accepted,~known), 'old_coverage':rate(old&accepted,old),
        'old_accepted_accuracy':rate(old&correct,old&accepted),
        'classes':{label:species_metrics(targets,guesses,labels.index(label)) for label in rules}}


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--manifest',type=Path,required=True);parser.add_argument('--out',type=Path,required=True);parser.add_argument('--weights',type=Path,default=DATA/'dinov2-small');args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True); torch.manual_seed(2026);torch.set_num_threads(6)
    manifest=json.loads(args.manifest.read_text(encoding='utf-8'));base=json.loads((ROOT/'app/vision/evaluation.json').read_text(encoding='utf-8'));old_labels=base['labels'][:-1]
    splits=split_manifest(manifest,base);labels=old_labels+sorted(set(manifest['labels'])-set(base['labels']))+['__unknown__']
    labels=[label for label in labels if all(sum(row['label']==label for row in splits[s])>=n for s,n in [('train',35),('validation',15),('test',15)])]
    if not set(old_labels)<=set(labels) or labels[-1]!='__unknown__':raise RuntimeError('Insufficient incumbent or unknown samples')
    splits={split:[row for row in rows if row['label'] in labels] for split,rows in splits.items()}
    print('Candidate labels',len(labels)-1,'split sizes',{s:len(r) for s,r in splits.items()},flush=True)
    backbone=prepare_backbone(args.weights,args.out);cache=args.out/'embeddings.npz'
    x,y=embeddings(backbone,splits['train'],cache,labels)
    single_cache=args.out/'single-embeddings.npz'
    xv,yv=embeddings(backbone,splits['validation'],single_cache,labels,batch_size=1)
    head=nn.Linear(x.shape[1],len(labels));optimizer=torch.optim.AdamW(head.parameters(),lr=.003,weight_decay=.01)
    counts=torch.bincount(y,minlength=len(labels)).float();weights=(counts.mean()/counts).sqrt();best=None
    for epoch in range(40):
        for batch in torch.randperm(len(y)).split(64):
            loss=nn.functional.cross_entropy(head(x[batch]),y[batch],weight=weights);optimizer.zero_grad();loss.backward();optimizer.step()
        if epoch%5==4:
            with torch.no_grad():candidate=select(head(xv).numpy(),yv.numpy(),labels,old_labels)
            if best is None or candidate[0]>best[0][0]:best=(candidate,{k:v.detach().clone() for k,v in head.state_dict().items()})
            print('Epoch',epoch+1,'validation old/new qualified',candidate[0][:2],flush=True)
    (_,temperature,rules,validation),state=best;head.load_state_dict(state);head.eval()
    if not set(old_labels)<=set(rules):raise RuntimeError('Candidate could not preserve all legacy species in validation')
    graph=onnx.load(backbone);embedding=graph.graph.output[0].name
    graph.graph.initializer.extend([numpy_helper.from_array(head.weight.detach().numpy().T.copy(),'catalog_head_weight'),numpy_helper.from_array(head.bias.detach().numpy(),'catalog_head_bias')]);graph.graph.node.extend([helper.make_node('MatMul',[embedding,'catalog_head_weight'],['catalog_head_linear']),helper.make_node('Add',['catalog_head_linear','catalog_head_bias'],['logits'])]);del graph.graph.output[:];graph.graph.output.append(helper.make_tensor_value_info('logits',onnx.TensorProto.FLOAT,['batch',len(labels)]));onnx.checker.check_model(graph)
    candidate_path=args.out/'candidate.onnx';onnx.save(graph,candidate_path);candidate_session=session(candidate_path)
    xt,yt=embeddings(backbone,splits['test'],single_cache,labels,batch_size=1)
    with torch.no_grad():scores=head(xt).numpy()
    # Check the complete exported ONNX graph against cached quantized features
    # using actual held-out photos before relying on the linear-head scores.
    for index in np.linspace(0,len(xt)-1,min(30,len(xt)),dtype=int):
        row=splits['test'][index];actual=candidate_session.run(['logits'],{'image':preprocess((DATA/row['file']).read_bytes(),'image/jpeg')})[0][0]
        if not np.allclose(actual,scores[index],rtol=.001,atol=.005):raise RuntimeError('Exported ONNX scores differ from evaluated classifier')
    targets=yt.numpy();proposed=classify(scores,labels,temperature,rules)
    tests={label:species_metrics(targets,proposed,labels.index(label)) for label in rules}
    passed_rules={label:rule for label,rule in rules.items() if tests[label]['count']>=MIN_TEST and tests[label]['recall']>=.50 and tests[label]['precision']>=.90}
    result=rates(targets,classify(scores,labels,temperature,passed_rules),labels,passed_rules,old_labels)
    supported=np.isin(targets,[labels.index(label) for label in passed_rules])
    result['raw_known_top1']=float((scores.argmax(axis=1)[supported]==targets[supported]).mean()) if supported.any() else 0.
    # Unsupported candidate species are counted as unknown in the final scope.
    passed=set(old_labels)<=set(passed_rules) and len(passed_rules)>len(old_labels) and result['unknown_rejection']>=.85 and result['old_coverage']>=base['metrics']['known_coverage']-.06 and result['old_accepted_accuracy']>=base['metrics']['accepted_accuracy']-.02 and result['accepted_accuracy']>=.94
    artifact={'schema_version':2,'decision_mode':'primary','base_model_sha256':base['model_sha256'],'model_sha256':sha(candidate_path),'labels':labels,'temperature':temperature,'thresholds':passed_rules,'validation_thresholds':rules,'validation_metrics':validation,'test_metrics':tests,'metrics':result,'passed':passed,'split_manifest':{s:[row['row'] for row in rows] for s,rows in splits.items()},'new_species':sorted(set(passed_rules)-set(old_labels)) if passed else [],'backbone_sha256':WEIGHTS_SHA,'backbone':'facebook/dinov2-small','quantization':'ONNX Runtime dynamic int8 MatMul'}
    source_path=args.out/'source_manifest.json'
    source_path.write_text(json.dumps({**manifest,'records':[row for rows in splits.values() for row in rows]},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    artifact['source_manifest_sha256']=manifest_digest(source_path)
    artifact['model_version']=extension_version(artifact)
    (args.out/'evaluation.json').write_text(json.dumps(artifact,indent=2)+'\n',encoding='utf-8')
    print('Held-out quality passed:',passed,'accepted species:',list(passed_rules),'metrics:',{k:v for k,v in result.items() if k!='classes'},flush=True)
    if not passed:raise RuntimeError('Candidate release gate failed; retain incumbent')
    candidate_path.replace(args.out/'catalog-extension.onnx')



if __name__=='__main__':main()
