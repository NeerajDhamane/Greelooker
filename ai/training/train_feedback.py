"""Learn bounded residual ranking weights from observed, user-disjoint feedback."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.catalog import load_catalog, catalog_hash, source_digest
from app.features import features, FEATURE_COUNT

MIN_TRAIN_USERS = 30
MIN_TEST_USERS = 10
MIN_TRAIN_PAIRS = 100
MIN_TEST_REQUESTS = 40
MIN_GAIN = 0.01


def split_groups(groups):
    # Stable user holdout, including every request by each held-out user.
    train, test = [], []
    for group in groups:
        bucket = int(hashlib.sha256(group['user'].encode()).hexdigest()[:8], 16) % 5
        (test if bucket == 0 else train).append(group)
    return train, test


def prepare(groups, catalog):
    prepared = []
    for group in groups:
        candidates = []
        for item in group['candidates']:
            plant = item['plant']
            try:
                if not plant.get('light_requirement') and source_digest(catalog[plant['source_url']]) != plant.get('source_digest'):
                    continue
                vector = features(plant,group['answers'],catalog)
                label = float(item['label'])
                if label not in (0,0.7,1):
                    continue
                candidates.append((plant['id'],vector,label))
            except (KeyError,ValueError,TypeError):
                continue
        # Score only observed comparisons; absence of feedback is not a negative.
        if len({item[2] for item in candidates}) > 1:
            prepared.append((group['user'],candidates))
    return prepared


def pairs(groups):
    rows = []
    per_user={}
    for user, candidates in groups:
        for _,x,label in candidates:
            for _,y,other in candidates:
                if label > other and per_user.get(user,0)<100 and len(rows)<100000:
                    rows.append((np.asarray(x)-np.asarray(y),label-other))
                    per_user[user]=per_user.get(user,0)+1
    return rows


def score(vector, base, residual):
    return round(float(np.clip(np.dot(vector,base)+np.clip(np.dot(vector,residual),-10,10),0,100)))


def evaluate(groups, base, residual):
    ndcgs, hits = {}, {}
    for user, candidates in groups:
        ranked = sorted(candidates,key=lambda item:(-score(item[1],base,residual),item[0]))[:3]
        ideal = sorted(candidates,key=lambda item:-item[2])[:3]
        dcg = lambda rows: sum(item[2]/np.log2(i+2) for i,item in enumerate(rows))
        ndcgs.setdefault(user,[]).append(float(dcg(ranked)/dcg(ideal)))
        hits.setdefault(user,[]).append(float(any(item[2]>=.7 for item in ranked)))
    return {'ndcg_at_3':float(np.mean([np.mean(v) for v in ndcgs.values()])), 'hit_rate_at_3':float(np.mean([np.mean(v) for v in hits.values()]))}


def train(groups, base, catalog, incumbent=None):
    train_groups,test_groups=split_groups(groups)
    train_groups,test_groups=prepare(train_groups,catalog),prepare(test_groups,catalog)
    train_pairs=pairs(train_groups)
    counts={'train_users':len({u for u,_ in train_groups}),'test_users':len({u for u,_ in test_groups}), 'train_pairs':len(train_pairs),'test_requests':len(test_groups)}
    if counts['train_users']<MIN_TRAIN_USERS or counts['test_users']<MIN_TEST_USERS or counts['train_pairs']<MIN_TRAIN_PAIRS or counts['test_requests']<MIN_TEST_REQUESTS:
        return {'status':'insufficient_feedback','counts':counts}
    x=np.asarray([row[0] for row in train_pairs]); importance=np.asarray([row[1] for row in train_pairs])
    base=np.asarray(base,dtype=float)
    initial=np.asarray(incumbent if incumbent is not None else np.zeros(FEATURE_COUNT),dtype=float)
    residual=initial.copy()
    # Pairwise logistic objective with regularization, starting from incumbent.
    for _ in range(400):
        logits=np.clip((x@(base+residual))/10,-30,30)
        gradient=-(x.T@(importance/(1+np.exp(logits))))/(len(x)*10)+.0005*residual
        residual=np.clip(residual-1.5*gradient,-8,8)
    before=evaluate(test_groups,base,initial); after=evaluate(test_groups,base,residual)
    accepted=after['ndcg_at_3']>=before['ndcg_at_3']+MIN_GAIN and after['hit_rate_at_3']>=before['hit_rate_at_3']
    return {'status':'accepted' if accepted else 'rejected','counts':counts,'baseline':before,'candidate':after,'residual':[round(float(w),10) for w in residual]}


def write_atomic(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_name(f'{path.name}.{os.getpid()}.tmp')
    temp.write_text(json.dumps(value,indent=2)+'\n',encoding='utf-8')
    os.replace(temp,path)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--promote',action='store_true')
    parser.add_argument('--dataset',type=Path,default=ROOT/'runs/feedback.json')
    parser.add_argument('--report',type=Path,default=ROOT/'runs/feedback-evaluation.json')
    args=parser.parse_args()
    base=json.loads((ROOT/'app/model.json').read_text(encoding='utf-8'))
    dataset=json.loads(args.dataset.read_text(encoding='utf-8'))
    if dataset['schema_version']!=1: raise ValueError('Unsupported feedback schema')
    model_dir=Path(os.environ.get('GL_FEEDBACK_MODEL_DIR',ROOT/'models'))
    active=model_dir/'feedback-active.json'
    from app.feedback_model import load_feedback
    incumbent = None
    if active.exists():
        # A newly evaluated base invalidates old residuals. Keep the previous
        # artifact on disk, but train against the new base and quality gates.
        try:
            incumbent = load_feedback(active,base)
        except (OSError, ValueError, KeyError, TypeError):
            # Inference already ignores invalid or obsolete artifacts.
            # The worker must also be able to recover by learning from the base.
            incumbent = None
    result=train(dataset['groups'],base['weights'],load_catalog(),incumbent['residual'] if incumbent else None)
    if result['status']=='accepted':
        artifact={'schema_version':1,'base_version':base['version'],'incumbent_version':incumbent['version'] if incumbent else base['version'],'catalog_sha256':catalog_hash(),**result}
        artifact['version']='gl-local-'+hashlib.sha256(json.dumps(artifact,sort_keys=True).encode()).hexdigest()[:16]
        write_atomic(model_dir/f"{artifact['version']}.json",artifact)
        if args.promote:
            if incumbent is not None: write_atomic(model_dir/'feedback-previous.json',incumbent)
            write_atomic(active,artifact)
    write_atomic(args.report,result)
    print(json.dumps(result,indent=2))


if __name__=='__main__': main()
