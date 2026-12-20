"""Prepare an attributed observation-disjoint Pl@ntNet expansion candidate."""
import argparse
import collections
import csv
import json
from pathlib import Path
import random
from concurrent.futures import ThreadPoolExecutor

from prepare_plantnet import DATA, download

KNOWN = {'Nephrolepis exaltata': 'Boston fern', 'Sedum morganianum': "Burro's tail",
         'Tagetes erecta': 'African marigold'}
SPLIT = {'train': 'train', 'val': 'validation', 'test': 'test'}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-manifest', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    manifest = json.loads(args.base_manifest.read_text(encoding='utf8'))
    if set(KNOWN).intersection(manifest['labels']):
        raise RuntimeError('Use the pre-expansion source manifest')
    observations = {row['observation_id'] for row in manifest['records'] if row.get('observation_id')}
    species = {row['species_id']: row['species'] for row in csv.DictReader((DATA / 'species_metadata.csv').open(encoding='utf8'))}
    candidates = collections.defaultdict(list)
    for row in csv.DictReader((DATA / 'plantnet_metadata.csv').open(encoding='utf8')):
        name = species[row['species_id']]
        if name in KNOWN and row['license'] == 'cc-by-sa' and row['author']:
            candidates[(name, SPLIT[row['split']])].append(row)
    selected = []
    for (name, split), rows in sorted(candidates.items()):
        random.Random(20261220).shuffle(rows)
        count = 0
        for row in rows:
            observation = row['PN_observation_id']
            if observation in observations:
                continue
            observations.add(observation)
            count += 1
            selected.append({'row': 200000 + len(selected), 'source_label': name, 'label': name, 'unknown_split': None,
                             'fixed_split': split, 'capture_group': 'plantnet/' + observation, 'observation_id': observation,
                             'author': row['author'], 'license': 'CC BY-SA', 'organ': row['organ'],
                             'url': 'https://bs.plantnet.org/image/m/' + row['PN_hash'], 'image_hash': row['PN_hash'],
                             'file': f'images/pn-{row["PN_hash"]}.jpg'})
            if count >= (65 if split == 'train' else 25):
                break
    records = []
    with ThreadPoolExecutor(max_workers=8) as executor:
        for index, row in enumerate(executor.map(download, selected), 1):
            if row:
                records.append(row)
            if index % 30 == 0:
                print('Expansion downloaded', len(records), 'of', index, flush=True)
    counts = collections.Counter((row['label'], row['fixed_split']) for row in records)
    for name in KNOWN:
        for split in SPLIT.values():
            if counts[name, split] < (40 if split == 'train' else 18):
                raise RuntimeError(f'Insufficient licensed observations for {name} {split}: {counts}')
    manifest['labels'] = manifest['labels'][:-1] + list(KNOWN) + ['__unknown__']
    manifest['names'] = manifest['names'][:-1] + list(KNOWN.values()) + ['Unknown']
    manifest['records'] += records
    args.out.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf8')
    print('Expansion observations preserved:', len(records), flush=True)


if __name__ == '__main__':
    main()
