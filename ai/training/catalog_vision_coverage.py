"""Report exact versus parent-species vision coverage for every catalog record."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]


def coverage(catalog,supported,acquisition=None):
    supported={name.casefold():name for name in supported}
    acquisition=acquisition or {}
    records=[]
    for plant in catalog:
        name=plant['scientific_name'];tokens=name.split()
        parent=' '.join(tokens[:2]) if len(tokens)>=2 and all(token.isalpha() for token in tokens[:2]) else None
        exact=supported.get(name.casefold())
        parent_match=supported.get(parent.casefold()) if parent else None
        status='exact' if exact else 'species_only' if parent_match else 'unsupported'
        # The parent result must never become an exact cultivar or hybrid link.
        records.append({'name':plant['name'],'scientific_name':name,'source_url':plant['url'],
                        'status':status,'recognized_species':exact or parent_match,
                        'acquisition':acquisition.get(name)})
    return {'catalog_records':len(catalog),'status_counts':dict(Counter(row['status'] for row in records)),
            'supported_species':sorted(supported.values()),'records':records}


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--base',type=Path,default=ROOT/'app/vision/evaluation.json')
    parser.add_argument('--extension',type=Path);parser.add_argument('--data',type=Path);parser.add_argument('--out',type=Path,required=True);args=parser.parse_args()
    base=json.loads(args.base.read_text(encoding='utf-8'));supported=base['labels'][:-1]
    if args.extension:
        extension=json.loads(args.extension.read_text(encoding='utf-8'))
        if extension['passed']:
            supported=list(extension['thresholds']) if extension.get('decision_mode')=='primary' else supported+extension['new_species']
            for batch in extension.get('batches',[]):
                supported+=sorted(batch['thresholds'])
    source=json.loads(args.data.read_text(encoding='utf-8')) if args.data else {}
    catalog=json.loads((ROOT/'data/plants.json').read_text(encoding='utf-8'))
    result=coverage(catalog,supported,source.get('catalog_acquisition'));result['catalog_sha256']=hashlib.sha256(json.dumps(catalog,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(result['status_counts'])


if __name__=='__main__':main()
