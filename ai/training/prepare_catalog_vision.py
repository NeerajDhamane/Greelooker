"""Prepare real, attributed catalog-species photos for offline vision expansion.

The runtime model never calls either source. Exact scientific names alone are
eligible; cultivar records are reported but never labelled with species photos.
"""
import argparse
import collections
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import io
import json
from pathlib import Path
import time
from urllib.parse import urlparse
import requests
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data/photo'
SPLITS = {'train': 48, 'validation': 18, 'test': 18}
LICENSES = {'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA', 'cc0': 'CC0'}
HEADERS = {'User-Agent': 'GreeLooker/1.0 (local plant identification research)'}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    temporary.replace(path)


def exact_species(name):
    parts = name.split()
    return (len(parts)==2 and all(part.isalpha() for part in parts)
            and parts[1].casefold() not in {'x','sp','spp','var','subsp','subgenus','sect','section','cf','aff','species','hybrid','cultivar','group','complex','aggregate'})


def source_index():
    species = {row['species_id']: row['species'] for row in csv.DictReader((DATA/'species_metadata.csv').open(encoding='utf-8'))}
    groups = collections.defaultdict(lambda: collections.defaultdict(list))
    for row in csv.DictReader((DATA/'plantnet_metadata.csv').open(encoding='utf-8')):
        if row['license']=='cc-by-sa' and row['author']:
            groups[species[row['species_id']]][{'train':'train','val':'validation','test':'test'}[row['split']]].append(row)
    return groups


def plantnet_rows(species, groups, used, label=None):
    selected = []
    for split, limit in SPLITS.items():
        rows = sorted(groups[species][split],key=lambda row:digest(row['PN_hash'].encode()))
        count = 0
        for row in rows:
            observation = 'plantnet/'+row['PN_observation_id']
            if observation in used:
                continue
            used.add(observation)
            selected.append({'source_label':species,'label':label or species,'fixed_split':split,
                'capture_group':observation,'observation_id':row['PN_observation_id'],'author':row['author'],
                'license':'CC BY-SA','organ':row['organ'],'url':'https://bs.plantnet.org/image/m/'+row['PN_hash'],
                'image_hash':row['PN_hash'],'file':'images/pn-'+row['PN_hash']+'.jpg','dataset':'Pl@ntNet-300K-v2'})
            count += 1
            if count >= limit+5:
                break
    return selected


def observer_split(observer):
    bucket = int(digest(('inat-observer-v1:'+str(observer)).encode())[:8],16)%10
    return 'train' if bucket<6 else 'validation' if bucket<8 else 'test'


def inat_rows(species, used, max_pages=1, label=None, limits=None, exclude_observers=None):
    # Requests are small, exact-taxon, research-grade and rate limited.
    limits=limits or SPLITS
    exclude_observers=exclude_observers or set()
    selected=[]
    counts=collections.Counter()
    for page in range(1,max_pages+1):
        response=requests.get('https://api.inaturalist.org/v1/observations',params={
            'taxon_name':species,'quality_grade':'research','photo_license':'cc-by,cc-by-sa,cc0',
            'photos':'true','per_page':200,'page':page,'order_by':'id','order':'desc'},headers=HEADERS,timeout=30)
        if response.status_code==429:
            raise RuntimeError('iNaturalist throttled metadata access; stop and resume later')
        response.raise_for_status()
        results=response.json()['results']
        for row in results:
            taxon=row.get('taxon') or {}
            if taxon.get('name')!=species or taxon.get('rank')!='species' or row.get('quality_grade')!='research':
                continue
            observation='inat/'+str(row['id'])
            observer=(row.get('user') or {}).get('id')
            if observation in used or not observer or digest(str(observer).encode()) in exclude_observers:
                continue
            split=observer_split(observer)
            if counts[split]>=limits[split]+5:
                continue
            for photo in row.get('photos',[]):
                url=photo.get('url') or ''
                parsed=urlparse(url)
                license_code=photo.get('license_code')
                author=photo.get('attribution')
                if (parsed.scheme!='https' or parsed.hostname!='inaturalist-open-data.s3.amazonaws.com' or
                        license_code not in LICENSES or not author or not photo.get('id') or '/square.' not in url):
                    continue
                url=url.replace('/square.','/small.')
                used.add(observation); counts[split]+=1
                selected.append({'source_label':species,'label':label or species,'fixed_split':split,
                    'capture_group':observation,'observation_id':'inat-'+str(row['id']),
                    'observer_group':digest(str(observer).encode()),'author':author,'license':LICENSES[license_code],
                    'url':url,'observation_url':'https://www.inaturalist.org/observations/'+str(row['id']),
                    'image_hash':'inat-'+str(photo['id']),'file':'images/inat-'+str(photo['id'])+'.jpg','dataset':'iNaturalist'})
                break
        if len(results)<200 or all(counts[split]>=limits[split] for split in limits):
            break
        if page<max_pages:
            time.sleep(1.1)
    return selected


def download(row):
    path=DATA/row['file']
    if not path.exists():
        try:
            with requests.get(row['url'],headers=HEADERS,timeout=20,stream=True) as response:
                response.raise_for_status()
                raw=bytearray()
                for chunk in response.iter_content(65536):
                    raw.extend(chunk)
                    if len(raw)>1024*1024:
                        return None
            with Image.open(io.BytesIO(raw)) as image:
                if min(image.size)<64 or image.width*image.height>20_000_000:
                    return None
                rgb=ImageOps.exif_transpose(image).convert('RGB').resize((224,224),Image.Resampling.BILINEAR)
                temporary=path.with_suffix('.tmp')
                rgb.save(temporary,format='JPEG',quality=94)
                temporary.replace(path)
        except (requests.RequestException,OSError,ValueError):
            return None
    row['sha256']=digest(path.read_bytes())
    return row


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--base-manifest',type=Path,default=ROOT/'app/vision/source_manifest.json')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--all-exact',action='store_true',help='Include every exact scientific species in catalog')
    parser.add_argument('--include-parent-species',action='store_true',help='Acquire evidence for species-level recognition of qualified catalog names')
    parser.add_argument('--skip-attempted',action='store_true',help='Avoid repeating species in the prior acquisition audit')
    parser.add_argument('--retry-insufficient',action='store_true',help='Retry only previously attempted species with insufficient licensed evidence')
    parser.add_argument('--exclude-manifest',type=Path,action='append',default=[],help='Exclude observations reserved for independent audits')
    parser.add_argument('--supplement-species',action='append',default=[],help='Collect additional independent photos for an existing model species; repeat for each species')
    parser.add_argument('--verified-aliases',action='store_true',help='Acquire exact-species evidence under documented botanical synonyms')
    parser.add_argument('--inat-only',action='store_true',help='Use independently observed iNaturalist photos only for targeted domain coverage')
    parser.add_argument('--inat-pages',type=int,default=1,help='Maximum metadata pages per taxon, at one request per second')
    parser.add_argument('--limit',type=int,default=40,help='Maximum newly attempted species per run')
    parser.add_argument('--offset',type=int,default=0,help='Start at this position in the deterministic target list')
    args=parser.parse_args()
    if not 1<=args.inat_pages<=3:
        parser.error('Choose one to three iNaturalist metadata pages per taxon')
    if not 1<=args.limit<=50:
        raise ValueError('Choose 1–50 species per acquisition batch; use a licensed bulk export for larger data collection')
    (DATA/'images').mkdir(parents=True,exist_ok=True)
    catalog=read_json(ROOT/'data/plants.json')
    base=read_json(args.base_manifest)
    groups=source_index()
    existing=set(base['labels'])
    # Preserve unknown taxa in the incumbent evaluation as out-of-scope.
    reserved_unknown={row['source_label'] for row in base['records'] if row['label']=='__unknown__'}
    for path in args.exclude_manifest:
        reserved_unknown.update(row['source_label'] for row in read_json(path)['records'] if row['label']=='__unknown__')
    eligible={row['scientific_name']:row for row in catalog if exact_species(row['scientific_name'])}
    parent_counts=collections.Counter()
    if args.include_parent_species:
        for row in catalog:
            name=' '.join(row['scientific_name'].split()[:2])
            if exact_species(name):
                parent_counts[name]+=1
                eligible.setdefault(name,row)
    if args.retry_insufficient and args.skip_attempted:
        parser.error('Choose either --skip-attempted or --retry-insufficient')
    history=base.get('catalog_acquisition',{})
    attempted=set(history) if args.skip_attempted else set()
    if args.retry_insufficient:
        eligible={name:row for name,row in eligible.items() if name in history and not history[name]['qualified']}
    prioritized=sorted(eligible,key=lambda name:(
        not all(len(groups[name][split])>=15 for split in SPLITS),
        eligible[name]['category']!='houseplant',-parent_counts[name],name))
    names=[name for name in prioritized if name not in existing and name not in reserved_unknown and name not in attempted and
           (args.all_exact or args.include_parent_species or eligible[name]['category']=='houseplant' or all(len(groups[name][split])>=SPLITS[split] for split in SPLITS))][args.offset:args.offset+args.limit]
    aliases={}
    if args.verified_aliases:
        if args.supplement_species:
            parser.error('Verified alias discovery and supplemental collection are separate batches')
        aliases=read_json(Path(__file__).with_name('verified_vision_taxon_aliases.json'))
        names=[name for name,entry in aliases.items() if name in eligible and name not in existing
               and name not in reserved_unknown and entry['source_species'] not in existing
               and entry['source_species'] not in reserved_unknown][:args.limit]
    if args.supplement_species:
        names=list(dict.fromkeys(args.supplement_species))
        if len(names)>args.limit or not set(names)<=existing-{'__unknown__'} or any(not exact_species(name) for name in names):
            parser.error('Supplement species must be existing exact species, within the batch limit')
    used={row['capture_group'] for row in base['records']}
    for path in args.exclude_manifest:
        used.update(row['capture_group'] for row in read_json(path)['records'])
    records=list(base['records']); known=list(base['labels'][:-1]); common=list(base['names'][:-1]); audit=dict(base.get('catalog_acquisition',{})); supplement_audit=dict(base.get('supplement_acquisition',{}))
    next_row=max(299999, max(row['row'] for row in records))+1
    qualified_count=0
    checkpoint=args.out.with_suffix('.acquisition.json')
    previous=read_json(checkpoint) if checkpoint.exists() else {}
    # Fetch provider metadata sequentially but overlap permitted, bounded media
    # downloads across species. A checkpoint makes interrupted runs resumable.
    with ThreadPoolExecutor(max_workers=16) as executor:
        pending={}
        def finish(name):
            nonlocal next_row,qualified_count
            downloaded=[row for future in pending.pop(name) if (row:=future.result())]
            unique={}; counts=collections.Counter()
            for row in downloaded:
                if row['sha256'] in unique or counts[row['fixed_split']]>=SPLITS[row['fixed_split']]:
                    continue
                unique[row['sha256']]=row; counts[row['fixed_split']]+=1
            minima={'train':20,'validation':5,'test':5} if args.supplement_species else {'train':35,'validation':15,'test':15}
            qualified=all(counts[split]>=minimum for split,minimum in minima.items())
            result={'downloaded':dict(counts),'qualified':qualified}
            if args.supplement_species:
                supplement_audit.setdefault(name,[]).append(result)
            else:
                audit[name]=result
            if qualified:
                qualified_count+=1
                for row in unique.values():
                    records.append({**row,'row':next_row})
                    next_row+=1
                if name not in known:
                    known.append(name); common.append(name)
            print(name,dict(counts),'qualified' if qualified else 'insufficient',flush=True)
            write_json(args.out,{**base,'labels':known+['__unknown__'],'names':common+['Unknown'],'records':records,
                'catalog_acquisition':audit,'supplement_acquisition':supplement_audit,'catalog_sha256':digest(json.dumps(catalog,sort_keys=True,separators=(',',':')).encode())})
        for name in names:
            if name in previous:
                chosen=previous[name]
                used.update(row['capture_group'] for row in chosen)
            else:
                source_name=aliases.get(name,{}).get('source_species',name)
                chosen=[] if args.inat_only else plantnet_rows(source_name,groups,used,label=name)
                counts=collections.Counter(row['fixed_split'] for row in chosen)
                if any(counts[s]<SPLITS[s] for s in SPLITS):
                    try:
                        chosen+=inat_rows(source_name,used,args.inat_pages,label=name)
                        time.sleep(1.1)
                    except requests.RequestException as error:
                        print(name,'metadata unavailable',type(error).__name__,flush=True)
                        time.sleep(1.1)
                if name in aliases:
                    for row in chosen:
                        row['taxonomic_reference']=aliases[name]['reference']
                previous[name]=chosen
                write_json(checkpoint,previous)
            pending[name]=[executor.submit(download,row) for row in chosen]
            for ready in list(pending):
                if all(future.done() for future in pending[ready]):
                    finish(ready)
        for name in list(pending):
            finish(name)
    print('Qualified supplemental species:' if args.supplement_species else 'Qualified new species:',qualified_count,flush=True)


if __name__=='__main__':
    main()
