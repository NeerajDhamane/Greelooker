"""Calibrate a reject-only disagreement policy on the cumulative validation split."""
import argparse
import json
from pathlib import Path
import shutil

import numpy as np
import onnx
import torch
from onnx import numpy_helper

from app.vision_service import VisionModel, extension_version
from train_catalog_batch import incumbent_guesses
from train_catalog_primary import rates
from train_catalog_vision import probs, top_predictions, species_metrics


def apply_guard(guesses, labels, top, confidence, margin, rules):
    result = guesses.copy()
    for label, rule in rules.items():
        index = labels.index(label)
        confident = (confidence >= rule['threshold']) & (margin >= rule['margin'])
        if rule.get('mode','disagreement') == 'confirmation':
            rejected = (guesses == index) & ~((top == index) & confident)
        else:
            rejected = (guesses == index) & (top != index) & confident
        result[rejected] = -1
    return result


def calibrate(targets, guesses, labels, evidence, supported):
    rules = {}
    unknown = ~np.isin(targets, [labels.index(label) for label in supported])
    for label in sorted(supported):
        index = labels.index(label)
        baseline = species_metrics(targets, guesses, index)
        if baseline['count'] < 15 or baseline['accepted']==baseline['correct']:
            continue
        unknown_before=np.count_nonzero((guesses==index)&unknown)
        best = None
        for mode in ('disagreement','confirmation'):
            for confidence in (.30, .40, .50, .60, .70, .80, .90, .95):
                for gap in (.10, .20, .30):
                    rule = {'mode': mode, 'threshold': confidence, 'margin': gap}
                    guarded=apply_guard(guesses,labels,*evidence,{label:rule})
                    result=species_metrics(targets,guarded,index)
                    unknown_removed=unknown_before-np.count_nonzero((guarded==index)&unknown)
                    if baseline['precision']>=.95:
                        # A high-precision label may still leak unknown plants.
                        # Adopt a rule only when validation proves zero lost
                        # correct examples and at least one removed false match.
                        if result['correct']!=baseline['correct'] or result['accepted']>=baseline['accepted']:
                            continue
                    elif (result['recall'] < min(baseline['recall'], max(.50, baseline['recall']-.10))
                            or result['precision'] < baseline['precision']+.03):
                        continue
                    score=(result['precision'],unknown_removed,result['recall'],mode=='disagreement',confidence,gap)
                    if best is None or score > best[0]:
                        best = score, rule
        if best:
            rules[label] = best[1]
    return rules


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--candidate', type=Path, required=True)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    model = VisionModel(args.candidate)
    report = model.extension_report
    if not report or not report.get('batches'):
        raise RuntimeError('An unguarded cumulative candidate is required')
    batch = report['batches'][-1]
    if any(guard['output']==batch['output'] for guard in report.get('guards',[])):
        raise RuntimeError('Latest batch is already guarded')
    labels = batch['labels']
    supported = model.info()['species']
    directory = args.candidate/'catalog-extension'
    manifest = json.loads((directory/'source_manifest.json').read_text(encoding='utf8'))
    records = {row['row']: row for row in manifest['records']}
    with np.load(args.cache/'single-embeddings.npz', allow_pickle=False) as saved:
        cached = dict(zip(saved['hashes'].tolist(), saved['vectors']))
    graph = onnx.load(directory/'catalog-extension.onnx')
    weights = {item.name: numpy_helper.to_array(item) for item in graph.graph.initializer}
    output = batch['output']

    def evaluate(split):
        rows = [records[row] for row in batch['split_manifest'][split]]
        matrix = np.asarray([cached[row['sha256']] for row in rows])
        guesses = incumbent_guesses(model, rows, labels, torch.from_numpy(matrix), graph,
                                    args.cache/'legacy-logits.npz')
        scores = matrix @ weights[output+'_weight'] + weights[output+'_bias']
        evidence = top_predictions(probs(scores, batch['temperature']))
        targets = np.asarray([labels.index(row['label']) for row in rows])
        return targets, guesses, evidence

    validation, baseline_val, validation_evidence = evaluate('validation')
    rules = calibrate(validation, baseline_val, labels, validation_evidence, supported)
    targets, baseline, test_evidence = evaluate('test')
    guesses = apply_guard(baseline, labels, *test_evidence, rules)
    legacy = model.report['labels'][:-1]
    before = rates(targets, baseline, labels, supported, legacy)
    after = rates(targets, guesses, labels, supported, legacy)
    if (not rules or after['accepted_accuracy'] < max(.94, before['accepted_accuracy']+.005)
            or after['known_coverage'] < before['known_coverage']-.05
            or after['unknown_rejection'] < max(.90, before['unknown_rejection']+.01)):
        print('Guard failed:', {k:v for k,v in after.items() if k!='classes'}, flush=True)
        raise RuntimeError('Disagreement guard failed release gates')
    report.setdefault('guards',[]).append({'output': output, 'rules': rules, 'metrics': after,
                       'baseline_metrics': before, 'split_manifest': batch['split_manifest']})
    report['model_version'] = extension_version(report)
    shutil.copytree(args.candidate, args.out, dirs_exist_ok=False)
    (args.out/'catalog-extension/evaluation.json').write_text(json.dumps(report,indent=2)+'\n', encoding='utf8')
    if not VisionModel(args.out).extension_report:
        raise RuntimeError('Guarded candidate runtime integrity failed')
    print('Guarded species:', len(rules), 'metrics:', {k:v for k,v in after.items() if k!='classes'}, flush=True)
    print('Lowest precision:', sorted((m['precision'],label) for label,m in after['classes'].items())[:10], flush=True)


if __name__=='__main__':
    main()
