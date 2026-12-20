"""Add an attributed Pl@ntNet-300K-v2 CC BY-SA observation-disjoint subset."""
import collections
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import io
import json
from pathlib import Path
import random
import time
import requests
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/photo'
KNOWN={'Zamioculcas zamiifolia':'ZZ plant','Lavandula angustifolia':'English lavender','Pelargonium zonale':'Zonal geranium'}
UNKNOWN={'Daucus carota':'train','Trifolium pratense':'validation','Calendula officinalis':'test'}
SPLIT={'train':'train','val':'validation','test':'test'}


def download(row):
    path=DATA/row['file']
    if not path.exists():
        for attempt in range(3):
            try:
                response=requests.get(row['url'],timeout=25)
                response.raise_for_status()
                with Image.open(io.BytesIO(response.content)) as image:
                    image.convert('RGB').resize((224,224),Image.Resampling.BILINEAR).save(path,quality=94)
                break
            except (requests.RequestException,OSError):
                if attempt==2: return None
                time.sleep(1+attempt)
    row['sha256']=hashlib.sha256(path.read_bytes()).hexdigest()
    return row


def main():
    manifest=json.loads((DATA/'manifest.json').read_text(encoding='utf-8'))
    species={r['species_id']:r['species'] for r in csv.DictReader((DATA/'species_metadata.csv').open(encoding='utf-8'))}
    candidates=collections.defaultdict(list)
    for row in csv.DictReader((DATA/'plantnet_metadata.csv').open(encoding='utf-8')):
        name=species[row['species_id']]; split=SPLIT[row['split']]
        if row['license']!='cc-by-sa' or not row['author'] or (name not in KNOWN and UNKNOWN.get(name)!=split): continue
        candidates[(name,split)].append(row)
    rng=random.Random(81); selected=[]; observations=set()
    for (name,split),rows in sorted(candidates.items()):
        rng.shuffle(rows); count=0; limit=55 if name in KNOWN and split=='train' else 22
        for row in rows:
            observation=row['PN_observation_id']
            if observation in observations: continue
            observations.add(observation); count+=1
            identifier=100000+len(selected)
            selected.append({'row':identifier,'source_label':name,'label':name if name in KNOWN else '__unknown__','unknown_split':split if name not in KNOWN else None,'fixed_split':split,'capture_group':'plantnet/'+observation,'observation_id':observation,'author':row['author'],'license':'CC BY-SA','organ':row['organ'],'url':'https://bs.plantnet.org/image/m/'+row['PN_hash'],'image_hash':row['PN_hash'],'file':f'images/pn-{row["PN_hash"]}.jpg'})
            if count>=limit: break
    records=[]
    with ThreadPoolExecutor(max_workers=8) as executor:
        for i,row in enumerate(executor.map(download,selected),1):
            if row: records.append(row)
            if i%25==0: print('Pl@ntNet downloaded',len(records),'of',i,flush=True)
    counts=collections.Counter((r['source_label'],r['fixed_split']) for r in records)
    for name in KNOWN:
        for split in SPLIT.values():
            if counts[name,split]<15: raise RuntimeError(f'Insufficient source photos for {name} {split}')
    for name,split in UNKNOWN.items():
        if counts[name,split]<12: raise RuntimeError(f'Insufficient unknown photos for {name}')
    manifest['records']=[r for r in manifest['records'] if not r.get('observation_id')]+records
    manifest['labels']=[label for label in manifest['labels'] if label not in KNOWN and label!='__unknown__']+list(KNOWN)+['__unknown__']
    manifest['names']=[name for name in manifest['names'] if name not in KNOWN.values() and name!='Unknown']+list(KNOWN.values())+['Unknown']
    manifest['additional_source']={'dataset':'Pl@ntNet-300K-v2','doi':'10.5281/zenodo.10419064','license':'CC BY-SA','metadata_sha256':hashlib.sha256((DATA/'plantnet_metadata.csv').read_bytes()).hexdigest(),'species_sha256':hashlib.sha256((DATA/'species_metadata.csv').read_bytes()).hexdigest()}
    (DATA/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
    print('Added',len(records),'licensed observations',flush=True)


if __name__=='__main__': main()
