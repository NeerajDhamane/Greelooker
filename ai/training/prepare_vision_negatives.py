"""Add species-disjoint, licensed non-catalog negatives for open-set calibration."""
import argparse
import collections
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from prepare_catalog_vision import ROOT, DATA, digest, download, read_json, source_index, write_json


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--manifest',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    manifest=read_json(args.manifest); sources=source_index()
    catalog=read_json(ROOT/'data/plants.json')
    parent_species={' '.join(row['scientific_name'].split()[:2]).casefold() for row in catalog}
    reserved={row['source_label'].casefold() for row in manifest['records']}|parent_species
    used={row['capture_group'] for row in manifest['records']}
    selected=[]
    for split,limit in [('train',36),('validation',22),('test',22)]:
        eligible=sorted((name for name in sources if name.casefold() not in reserved and len(sources[name][split])>=limit+5),
                        key=lambda name:digest(('greelooker-negative-v1:'+name).encode()))
        for species in eligible[:4]:
            reserved.add(species.casefold()); count=0
            for row in sorted(sources[species][split],key=lambda item:digest(item['PN_hash'].encode())):
                observation='plantnet/'+row['PN_observation_id']
                if observation in used:continue
                used.add(observation); count+=1
                selected.append({'source_label':species,'label':'__unknown__','fixed_split':split,
                    'capture_group':observation,'observation_id':row['PN_observation_id'],'author':row['author'],
                    'license':'CC BY-SA','organ':row['organ'],'url':'https://bs.plantnet.org/image/m/'+row['PN_hash'],
                    'image_hash':row['PN_hash'],'file':'images/pn-'+row['PN_hash']+'.jpg','dataset':'Pl@ntNet-300K-v2'})
                if count>=limit+5:break
    counts=collections.Counter(); records=[]; seen={row['sha256'] for row in manifest['records']}
    with ThreadPoolExecutor(max_workers=12) as executor:
        for row in executor.map(download,selected):
            if row and row['sha256'] not in seen:
                seen.add(row['sha256']);counts[(row['fixed_split'],row['source_label'])]+=1
                records.append({**row,'row':600000+len(records)})
    if any(sum(1 for key,count in counts.items() if key[0]==split and count>=15)<3 for split in ('train','validation','test')):
        raise RuntimeError('Insufficient independent negative taxa')
    manifest['records']+=records;manifest['negative_counts']={f'{split}:{species}':count for (split,species),count in counts.items()}
    write_json(args.out,manifest)
    print('Additional licensed out-of-catalog negatives:',len(records),dict(counts),flush=True)


if __name__=='__main__':main()
