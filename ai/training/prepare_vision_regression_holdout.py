"""Acquire a fresh observational holdout for the legacy-policy revision."""
import argparse
import collections
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import time
from PIL import Image
import numpy as np
from prepare_catalog_vision import digest, download, inat_rows, read_json, source_index, write_json


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--manifest',type=Path,required=True);parser.add_argument('--out',type=Path,required=True);args=parser.parse_args()
    manifest=read_json(args.manifest);used={row['capture_group'] for row in manifest['records']};sources=source_index()
    observers={row['observer_group'] for row in manifest['records'] if row.get('observer_group')};seen={row['sha256'] for row in manifest['records']}
    selected=[]
    for name in ('Malus domestica','Malus sylvestris'):
        candidates=inat_rows(name,used);time.sleep(1.1)
        for row in candidates:
            if row['fixed_split']=='test' and row.get('observer_group') not in observers:
                selected.append({**row,'label':name if name=='Malus domestica' else '__unknown__'})
    for name in ('Lavandula angustifolia','Lavandula dentata','Lavandula stoechas'):
        count=0
        for row in sorted(sources[name]['test'],key=lambda item:digest(('legacy-audit-v1:'+item['PN_hash']).encode())):
            group='plantnet/'+row['PN_observation_id']
            if group in used:continue
            used.add(group);count+=1
            selected.append({'source_label':name,'label':name if name=='Lavandula angustifolia' else '__unknown__',
                'fixed_split':'test','capture_group':group,'observation_id':row['PN_observation_id'],'author':row['author'],
                'license':'CC BY-SA','organ':row['organ'],'url':'https://bs.plantnet.org/image/m/'+row['PN_hash'],
                'image_hash':row['PN_hash'],'file':'images/pn-'+row['PN_hash']+'.jpg','dataset':'Pl@ntNet-300K-v2'})
            if count>=30:break
    def perceptual(path):
        with Image.open(path) as image:
            pixels=np.asarray(image.convert('L').resize((9,8)))
        return int(''.join(str(int(value)) for value in (pixels[:,1:]>pixels[:,:-1]).flat),2)
    prior=[perceptual(DATA/row['file']) for row in manifest['records']]
    records=[];counts=collections.Counter()
    with ThreadPoolExecutor(max_workers=12) as executor:
        for row in executor.map(download,selected):
            if row and row['sha256'] not in seen:
                code=perceptual(DATA/row['file'])
                if any((code^other).bit_count()<=4 for other in prior):continue
                prior.append(code);seen.add(row['sha256']);counts[row['source_label']]+=1;records.append({**row,'row':800000+len(records)})
    write_json(args.out,{'records':records,'counts':dict(counts),'purpose':'independent legacy and lookalike photo holdout'})
    print(dict(counts),flush=True)


if __name__=='__main__':main()
