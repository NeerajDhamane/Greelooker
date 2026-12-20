"""Train our species classifier on a frozen, locally executed MobileNetV3 backbone."""
import hashlib
import json
import random
from pathlib import Path
import sys
import numpy as np
import torch
from torch import nn
from PIL import Image
import timm
from safetensors.torch import load_file

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/photo'
ARTIFACT=ROOT/'app/vision'
LABELS=['Aloe vera','Psidium guajava','Mangifera indica','Azadirachta indica','Carica papaya','Ocimum tenuiflorum','__unknown__']
NAMES=['Aloe vera','Guava','Mango','Neem','Papaya','Tulsi','Unknown']
MEAN=np.array([.485,.456,.406],dtype=np.float32)
STD=np.array([.229,.224,.225],dtype=np.float32)
BACKBONE_SHA='46d2c063b18125884c48937afa4c49e18128869e52e8db96df48bf0a4d7ff697'


def perceptual(path):
    with Image.open(path) as im: a=np.asarray(im.convert('L').resize((9,8)))
    return int(''.join(str(int(v)) for v in (a[:,1:]>a[:,:-1]).flat),2)


def split_records(records):
    # Keep near-duplicates together; originals have no individual-plant IDs.
    groups={label:[] for label in LABELS}; seen=set()
    for row in sorted(records,key=lambda r:r['row']):
        if row['sha256'] in seen: continue
        seen.add(row['sha256'])
        p=perceptual(DATA/row['file'])
        matches=[g for g in groups[row['label']] if any((p^h).bit_count()<=4 or (row.get('capture_group') is not None and row['capture_group']==r.get('capture_group')) for h,r in g)]
        if matches:
            first=matches[0]; first.append((p,row))
            for g in matches[1:]: first.extend(g); groups[row['label']].remove(g)
        else: groups[row['label']].append([(p,row)])
    splits={key:[] for key in ('train','validation','test')}
    for label,items in groups.items():
        random.Random(2026).shuffle(items)
        if label=='__unknown__':
            for group in items:
                keys={r['unknown_split'] for _,r in group}
                if len(keys)==1: splits[keys.pop()].extend(r for _,r in group)
        else:
            for i,group in enumerate(items):
                assigned={r['fixed_split'] for _,r in group if r.get('fixed_split')}
                if len(assigned)>1: continue
                key=assigned.pop() if assigned else 'test' if i%5==0 else 'validation' if i%5==1 else 'train'
                splits[key].extend(r for _,r in group)
    return splits


def tensor(row):
    with Image.open(DATA/row['file']) as im: a=np.asarray(im.convert('RGB').resize((224,224),Image.Resampling.BILINEAR),dtype=np.float32)/255
    return torch.from_numpy(((a-MEAN)/STD).transpose(2,0,1).copy())


def embeddings(backbone, rows):
    result=[]
    with torch.inference_mode():
        for i in range(0,len(rows),16):
            batch=torch.stack([tensor(row) for row in rows[i:i+16]])
            result.append(backbone(batch))
    return torch.cat(result),torch.tensor([LABELS.index(r['label']) for r in rows])


def probabilities(logits,temp): return torch.softmax(logits/temp,dim=1)


def stats(probs,labels,threshold,margin):
    unknown=len(LABELS)-1
    top=probs.topk(3,dim=1)
    pred=top.indices[:,0]
    known=labels!=unknown
    accepted=(pred!=unknown)&(top.values[:,0]>=threshold)&((top.values[:,0]-top.values[:,1])>=margin)
    correct=pred==labels
    confusion=torch.zeros((len(LABELS),len(LABELS)),dtype=torch.int64)
    for actual,guess in zip(labels.tolist(),pred.tolist()): confusion[actual,guess]+=1
    ece=0.
    for i in range(10):
        mask=(top.values[:,0]>=i/10)&(top.values[:,0]<(i+1)/10 if i<9 else top.values[:,0]<=1.)
        if mask.any(): ece+=float(mask.float().mean())*abs(float(correct[mask].float().mean())-float(top.values[mask,0].mean()))
    return {'known_top1':float(correct[known].float().mean()),'known_top3':float((top.indices[known]==labels[known,None]).any(dim=1).float().mean()),'known_coverage':float(accepted[known].float().mean()),'accepted_accuracy':float(correct[known&accepted].float().mean()) if (known&accepted).any() else 0.,'unknown_rejection':float((~accepted[~known]).float().mean()),'known_count':int(known.sum()),'unknown_count':int((~known).sum()),'expected_calibration_error':ece,'confusion_matrix':confusion.tolist()}


def main():
    global LABELS,NAMES
    torch.manual_seed(2026); torch.set_num_threads(4)
    manifest=json.loads((DATA/'manifest.json').read_text(encoding='utf-8'))
    LABELS=manifest.get('labels',LABELS); NAMES=manifest.get('names',NAMES)
    for row in manifest['records']:
        if hashlib.sha256((DATA/row['file']).read_bytes()).hexdigest()!=row['sha256']: raise RuntimeError('Image hash mismatch')
    splits=split_records(manifest['records'])
    for key,rows in splits.items():
        counts={label:sum(r['label']==label for r in rows) for label in LABELS}
        if min(counts.values())<5: raise RuntimeError(f'Insufficient {key} data: {counts}')
        print(key,counts,flush=True)
    weights=DATA/'mobilenet.safetensors'
    if hashlib.sha256(weights.read_bytes()).hexdigest()!=BACKBONE_SHA: raise RuntimeError('Backbone checksum mismatch')
    model=timm.create_model('mobilenetv3_small_100.lamb_in1k',pretrained=False)
    model.load_state_dict(load_file(weights)); model.reset_classifier(0); model.eval()
    data={key:embeddings(model,rows) for key,rows in splits.items()}
    x,y=data['train']; head=nn.Linear(x.shape[1],len(LABELS)); optim=torch.optim.AdamW(head.parameters(),lr=.008,weight_decay=.01)
    for _ in range(70):
        for batch in torch.randperm(len(y)).split(32):
            loss=nn.functional.cross_entropy(head(x[batch]),y[batch]); optim.zero_grad(); loss.backward(); optim.step()
    head.eval()
    with torch.no_grad():
        val,yv=data['validation']; logits=head(val)
        temperature=min([.5,.75,1.,1.25,1.5,2.,3.],key=lambda t:float(nn.functional.cross_entropy(logits/t,yv)))
        pv=probabilities(logits,temperature)
        options=[]
        for threshold in np.arange(.45,.96,.05):
            for margin in [.1,.2,.3]:
                metrics=stats(pv,yv,float(threshold),margin)
                if metrics['unknown_rejection']>=.8 and metrics['accepted_accuracy']>=.8:
                    options.append((metrics['known_coverage'],float(threshold),margin))
        if not options: raise RuntimeError('Validation unknown rejection gate failed')
        _,threshold,margin=max(options)
        xt,yt=data['test']; pt=probabilities(head(xt),temperature); metrics=stats(pt,yt,threshold,margin)
        source_metrics={}
        for source in ('EgyPLI','PlantNet'):
            mask=torch.tensor([bool(r.get('observation_id'))==(source=='PlantNet') for r in splits['test']])
            if mask.any(): source_metrics[source]=stats(pt[mask],yt[mask],threshold,margin)
    print(json.dumps(metrics,indent=2),flush=True)
    report={'version':1,'labels':LABELS,'names':NAMES,'source_doi':manifest['doi'],'source_revision':manifest['revision'],'additional_source':manifest.get('additional_source'),'backbone_sha256':BACKBONE_SHA,'temperature':temperature,'threshold':threshold,'margin':margin,'metrics':metrics,'metrics_by_source':source_metrics,'splits':{k:len(v) for k,v in splits.items()},'split_manifest':{k:[r['row'] for r in v] for k,v in splits.items()}}
    report['passed']=metrics['known_top1']>=.65 and metrics['known_top3']>=.85 and metrics['unknown_rejection']>=.7 and metrics['accepted_accuracy']>=.75 and metrics['known_coverage']>=.35
    ARTIFACT.mkdir(parents=True,exist_ok=True)
    (ROOT/'runs').mkdir(exist_ok=True)
    (ROOT/'runs/vision-evaluation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    if not report['passed']: raise RuntimeError('Held-out quality gate failed; model not exported')
    combined=nn.Sequential(model,head).eval()
    target=ARTIFACT/'model-candidate.onnx'
    torch.onnx.export(combined,torch.zeros(1,3,224,224),target,input_names=['image'],output_names=['logits'],opset_version=17,dynamo=False)
    report['model_sha256']=hashlib.sha256(target.read_bytes()).hexdigest()
    report['model_version']='gl-vision-'+report['model_sha256'][:16]
    target.replace(ARTIFACT/'model.onnx')
    (ARTIFACT/'evaluation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__': main()
