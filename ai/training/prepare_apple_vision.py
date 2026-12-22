"""Acquire independent field photographs and close look-alikes for apple training."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
from pathlib import Path
import time

from prepare_catalog_vision import DATA, download, inat_rows, read_json, write_json

TARGETS = {
    'Malus domestica': {'train': 180, 'validation': 60, 'test': 60},
    'Malus sylvestris': {'train': 90, 'validation': 35, 'test': 35},
    'Malus baccata': {'train': 90, 'validation': 35, 'test': 35},
    'Malus floribunda': {'train': 90, 'validation': 35, 'test': 35},
    'Pyrus communis': {'train': 90, 'validation': 35, 'test': 35},
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-manifest', type=Path, required=True)
    parser.add_argument('--exclude-manifest', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    base = read_json(args.base_manifest)
    independent = read_json(args.exclude_manifest)['records']
    used = {row['capture_group'] for row in base['records'] + independent}
    excluded = {row['observer_group'] for row in independent if row.get('observer_group')}
    records = list(base['records'])
    seen = {row['sha256'] for row in records}
    next_id = max(row['row'] for row in records)+1
    checkpoint = args.out.with_suffix('.acquisition.json')
    saved = read_json(checkpoint) if checkpoint.exists() else {}
    audit = {}
    for species, limits in TARGETS.items():
        label = species if species in base['labels'] else '__unknown__'
        if species in saved:
            chosen = saved[species]
            used.update(row['capture_group'] for row in chosen)
        else:
            chosen = inat_rows(species, used, max_pages=6 if species=='Malus domestica' else 4,
                               label=label, limits=limits, exclude_observers=excluded)
            saved[species] = chosen
            write_json(checkpoint, saved)
            time.sleep(1.1)
        counts = Counter()
        with ThreadPoolExecutor(max_workers=12) as workers:
            for row in workers.map(download, chosen):
                if not row or row['sha256'] in seen or counts[row['fixed_split']]>=limits[row['fixed_split']]:
                    continue
                seen.add(row['sha256']); counts[row['fixed_split']]+=1
                records.append({**row, 'row': next_id, 'specialist_source': 'apple_field'})
                next_id+=1
        audit[species]=dict(counts)
        print(species,dict(counts),flush=True)
        write_json(args.out,{**base,'records':records,'apple_field_acquisition':audit})
    if any(audit['Malus domestica'].get(split,0)<minimum for split,minimum in
           [('train',100),('validation',30),('test',30)]):
        raise RuntimeError('Apple field collection has insufficient independent photos')


if __name__=='__main__':
    main()
