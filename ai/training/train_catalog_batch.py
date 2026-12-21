"""Extend the local DINO classifier in independently gated, cumulative batches."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import shutil

import numpy as np
import onnx
import onnxruntime as ort
from onnx import helper, numpy_helper
import torch
from torch import nn

from train_catalog_primary import DATA, ROOT, embeddings, rates, sha
from train_catalog_vision import split_manifest, select_thresholds, extension_predictions, species_metrics
from app.vision_service import VisionModel, extension_version, manifest_digest, preprocess


def incumbent_guesses(model, rows, labels):
    def predict(row):
        raw = (DATA / row['file']).read_bytes()
        tensor = preprocess(raw, 'image/jpeg')
        result = model.extension_prediction(tensor) if tensor is not None else None
        return labels.index(result['scientific_name']) if result else -1

    with ThreadPoolExecutor(max_workers=6) as workers:
        guesses = list(workers.map(predict, rows))
    return np.asarray(guesses)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--incumbent', type=Path, default=ROOT / 'app/vision')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(2026)
    torch.set_num_threads(6)
    incumbent = VisionModel(args.incumbent)
    report = incumbent.extension_report
    if not report or report['decision_mode'] != 'consensus':
        raise RuntimeError('A verified consensus incumbent is required')
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    incumbent.extension_session = ort.InferenceSession(str(args.incumbent / 'catalog-extension/catalog-extension.onnx'), sess_options=options, providers=['CPUExecutionProvider'])
    incumbent.session = ort.InferenceSession(str(args.incumbent / 'model.onnx'), sess_options=options, providers=['CPUExecutionProvider'])
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    previous = report.get('batches', [report])[-1]
    splits = split_manifest(manifest, previous)
    old = set(incumbent.info()['species'])
    prior_labels = previous['labels']
    candidates = sorted(set(manifest['labels']) - set(prior_labels))
    candidates = [label for label in candidates if all(
        sum(row['label'] == label for row in splits[split]) >= minimum
        for split, minimum in [('train', 35), ('validation', 15), ('test', 15)])]
    if not candidates:
        raise RuntimeError('No new species have independent evidence')
    labels = prior_labels[:-1] + candidates + ['__unknown__']
    splits = {split: [row for row in rows if row['label'] in labels] for split, rows in splits.items()}
    backbone = args.cache / 'backbone-int8.onnx'
    x, y = embeddings(backbone, splits['train'], args.cache / 'embeddings.npz', labels)
    xv, yv = embeddings(backbone, splits['validation'], args.cache / 'single-embeddings.npz', labels, 1)
    print('Replaying incumbent validation predictions', flush=True)
    base_val = incumbent_guesses(incumbent, splits['validation'], labels)
    head = nn.Linear(x.shape[1], len(labels))
    graph = onnx.load(args.incumbent / 'catalog-extension/catalog-extension.onnx')
    optimizer = torch.optim.AdamW(head.parameters(), lr=.003, weight_decay=.01)
    counts = torch.bincount(y, minlength=len(labels)).float()
    weights = (counts.mean()/counts).sqrt()
    best = None
    for epoch in range(40):
        for indices in torch.randperm(len(y)).split(64):
            loss = nn.functional.cross_entropy(head(x[indices]), y[indices], weight=weights)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
        if epoch % 5 == 4:
            with torch.no_grad():
                choice = select_thresholds(head(xv).numpy(), yv.numpy(), base_val, labels,
                                           len(prior_labels)-1, len(labels)-1)
            if best is None or choice[0] > best[0][0]:
                best = choice, {name: value.detach().clone() for name, value in head.state_dict().items()}
            print('Epoch', epoch+1, 'validation qualified', choice[0][0], flush=True)
    (_, temperature, rules, validation), state = best
    head.load_state_dict(state)
    xt, yt = embeddings(backbone, splits['test'], args.cache / 'single-embeddings.npz', labels, 1)
    print('Replaying incumbent held-out predictions', flush=True)
    base_test = incumbent_guesses(incumbent, splits['test'], labels)
    with torch.no_grad():
        scores = head(xt).numpy()
    targets = yt.numpy()
    proposed = extension_predictions(scores, base_test, labels, temperature, rules)
    proposed = np.where(base_test >= 0, base_test, proposed)
    tests = {label: species_metrics(targets, proposed, labels.index(label)) for label in rules}
    passed_rules = {label: rule for label, rule in rules.items()
                    if tests[label]['count'] >= 15 and tests[label]['recall'] >= .50
                    and tests[label]['precision'] >= .90}
    guesses = extension_predictions(scores, base_test, labels, temperature, passed_rules)
    guesses = np.where(base_test >= 0, base_test, guesses)
    supported = old | set(passed_rules)
    legacy = incumbent.report['labels'][:-1]
    result = rates(targets, guesses, labels, supported, legacy)
    baseline = rates(targets, base_test, labels, supported, legacy)
    prior_result = rates(targets, guesses, labels, old, old)
    prior_base = rates(targets, base_test, labels, old, old)
    passed = (bool(passed_rules) and result['unknown_rejection'] >= .85
              and result['unknown_rejection'] >= baseline['unknown_rejection']-.025
              and result['accepted_accuracy'] >= .94
              and prior_result['old_accepted_accuracy'] >= prior_base['old_accepted_accuracy']-.02)
    print('Held-out batch:', passed, sorted(passed_rules), result, flush=True)
    if not passed:
        raise RuntimeError('Candidate failed release gates; incumbent retained')
    number = len(report.get('batches', []))+2
    output = f'batch_logits_{number:02}'
    weight, bias, linear = (f'{output}_{suffix}' for suffix in ('weight', 'bias', 'linear'))
    graph.graph.initializer.extend([
        numpy_helper.from_array(head.weight.detach().numpy().T.copy(), weight),
        numpy_helper.from_array(head.bias.detach().numpy(), bias)])
    graph.graph.node.extend([helper.make_node('MatMul', ['embedding', weight], [linear]),
                             helper.make_node('Add', [linear, bias], [output])])
    graph.graph.output.append(helper.make_tensor_value_info(output, onnx.TensorProto.FLOAT, ['batch', len(labels)]))
    onnx.checker.check_model(graph)
    directory = args.out / 'catalog-extension'
    directory.mkdir(exist_ok=True)
    artifact = directory / 'catalog-extension.onnx'
    onnx.save(graph, artifact)
    for name in ('independent-audit.json', 'independent-manifest.json'):
        shutil.copyfile(args.incumbent / 'catalog-extension' / name, directory / name)
    for name in ('evaluation.json', 'model.onnx'):
        shutil.copyfile(args.incumbent / name, args.out / name)
    source = directory / 'source_manifest.json'
    names = dict(zip(manifest['labels'], manifest['names']))
    source.write_text(json.dumps({**manifest, 'labels': labels, 'names': [names[label] for label in labels],
                                  'records': [row for rows in splits.values() for row in rows]},
                                 ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    batch = {'output': output, 'labels': labels, 'temperature': temperature, 'thresholds': passed_rules,
             'validation_thresholds': rules, 'validation_metrics': validation,
             'test_metrics': tests, 'metrics': result,
             'baseline_unknown_rejection': baseline['unknown_rejection'],
             'baseline_previous_accepted_accuracy': prior_base['old_accepted_accuracy'],
             'previous_accepted_accuracy': prior_result['old_accepted_accuracy'],
             'incumbent_model_version': report['model_version'],
             'split_manifest': {split: [row['row'] for row in rows] for split, rows in splits.items()}}
    report.setdefault('batches', []).append(batch)
    report['model_sha256'] = sha(artifact)
    report['source_manifest_sha256'] = manifest_digest(source)
    report['model_version'] = extension_version(report)
    (directory / 'evaluation.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
    if not VisionModel(args.out).extension_report:
        raise RuntimeError('Exported candidate failed runtime integrity checks')


if __name__ == '__main__':
    main()
