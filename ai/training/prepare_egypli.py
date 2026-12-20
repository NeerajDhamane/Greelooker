"""Prepare the public CC BY 4.0 EgyPLI field-photo archive (DOI 10.34740/kaggle/dsv/9782525)."""
import collections
import hashlib
import io
import json
from pathlib import Path
import random
import re
import zipfile
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/photo'
ARCHIVE_SHA='a3ad2cb1d91204c4466f396fa1bba3c96d84bc60bacd5ed3c01927159e558242'
KNOWN={'Apple':('Malus domestica','Apple'),'Fig':('Ficus carica','Fig'),'Guava':('Psidium guajava','Guava'),'Orange':('Citrus sinensis','Orange'),'Tomato':('Solanum lycopersicum','Tomato')}
# The archive says Palm while the paper says Plum; do not assign a scientific label.
UNKNOWN={'Berry':'train','Palm':'validation','Persimmon':'test'}


def main():
    archive=DATA/'egypli.zip'
    if hashlib.sha256(archive.read_bytes()).hexdigest()!=ARCHIVE_SHA: raise RuntimeError('Unexpected dataset archive')
    (DATA/'images').mkdir(parents=True,exist_ok=True)
    groups=collections.defaultdict(list)
    with zipfile.ZipFile(archive) as source:
        for name in source.namelist():
            if not name.lower().endswith('.jpg'): continue
            category=name.split('/')[1]
            timestamp=re.search(r'\d{8}_\d{6}',name)
            if category not in KNOWN and category not in UNKNOWN or not timestamp: continue
            groups[(category,timestamp.group()[:13])].append(name)
        records=[]
        for (category,capture_group),paths in sorted(groups.items()):
            # Cap each minute's contribution to reduce dominance by bursts of near-identical images.
            random.Random(2026).shuffle(paths)
            for name in paths[:18]:
                index=len(records); target=DATA/'images'/f'{index}.jpg'
                with Image.open(io.BytesIO(source.read(name))) as im: im.convert('RGB').resize((224,224),Image.Resampling.BILINEAR).save(target,quality=94)
                records.append({'row':index,'archive_path':name,'source_label':category,'capture_group':f'{category}/{capture_group}','label':KNOWN[category][0] if category in KNOWN else '__unknown__','unknown_split':UNKNOWN.get(category),'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'file':f'images/{index}.jpg'})
    manifest={'dataset':'EgyPLI','revision':ARCHIVE_SHA,'doi':'10.34740/kaggle/dsv/9782525','license':'CC BY 4.0','labels':[v[0] for v in KNOWN.values()]+['__unknown__'],'names':[v[1] for v in KNOWN.values()]+['Unknown'],'records':records}
    (DATA/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
    print(f'Prepared {len(records)} original-source images across {len(groups)} timestamp groups',flush=True)


if __name__=='__main__': main()
