"""Extend the released ONNX model's frozen backbone using licensed, new observations.

No original weights or test examples are replaced until the separate candidate
passes the validation and held-out quality gates.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper
import onnxruntime as ort
from PIL import Image
import torch
from torch import nn

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data/photo'
sys.path.insert(0, str(ROOT))
from app.vision_service import preprocess


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def image_hash(path):
    with Image.open(path) as image:
        pixels = np.asarray(image.convert('L').resize((9, 8)))
    return int(''.join(str(int(v)) for v in (pixels[:, 1:] > pixels[:, :-1]).flat), 2)


def source_splits(manifest, report):
    records = {row['row']: row for row in manifest['records']}
    splits = {key: [records[row] for row in values] for key, values in report['split_manifest'].items()}
    old_ids = {row['row'] for rows in splits.values() for row in rows}
    old_labels = set(report['labels'])
    additions = [row for row in manifest['records'] if row['row'] not in old_ids and row['label'] not in old_labels]
    seen = {row['sha256'] for rows in splits.values() for row in rows}
    prior = [(image_hash(DATA / row['file']), key) for key, rows in splits.items() for row in rows]
    for row in additions:
        key = row['fixed_split']
        image = DATA / row['file']
        perceptual = image_hash(image)
        if row['sha256'] in seen or any(other != key and (perceptual ^ code).bit_count() <= 4 for code, other in prior):
            continue
        seen.add(row['sha256'])
        prior.append((perceptual, key))
        splits[key].append(row)
    return splits


def make_session(model):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    return ort.InferenceSession(model.SerializeToString(), options, providers=['CPUExecutionProvider'])


def features(session, rows, labels):
    vectors = []
    for index in range(0, len(rows), 16):
        batch = []
        for row in rows[index:index + 16]:
            path = DATA / row['file']
            if sha(path) != row['sha256']:
                raise RuntimeError('Source image hash mismatch')
            tensor = preprocess(path.read_bytes(), 'image/jpeg')
            if tensor is None:
                raise RuntimeError('Blank image in declared dataset')
            batch.append(tensor)
        vectors.append(session.run(None, {'image': np.concatenate(batch)})[0])
    return torch.from_numpy(np.concatenate(vectors)), torch.tensor([labels.index(row['label']) for row in rows])


def metrics(logits, targets, temperature, threshold, margin, labels, old_labels):
    probs = torch.softmax(logits / temperature, dim=1)
    top = probs.topk(3, dim=1)
    guess = top.indices[:, 0]
    known = targets != len(labels) - 1
    correct = guess == targets
    accepted = (guess != len(labels) - 1) & (top.values[:, 0] >= threshold) & (top.values[:, 0] - top.values[:, 1] >= margin)
    def average(values):
        return float(values.float().mean()) if values.numel() else 0.0
    confusion = torch.bincount(targets*len(labels)+guess, minlength=len(labels)**2).reshape(len(labels),len(labels))
    classes = {}
    for i, label in enumerate(labels[:-1]):
        selected = targets == i
        classes[label] = {'count': int(selected.sum()), 'top1': average(correct[selected]),
                          'coverage': average(accepted[selected]), 'accepted_accuracy': average(correct[selected & accepted])}
    old = torch.isin(targets, torch.tensor([labels.index(label) for label in old_labels[:-1]]))
    return {'known_top1': average(correct[known]), 'known_top3': average((top.indices[known] == targets[known, None]).any(dim=1)),
            'known_coverage': average(accepted[known]), 'accepted_accuracy': average(correct[known & accepted]),
            'unknown_rejection': average(~accepted[~known]), 'known_count': int(known.sum()), 'unknown_count': int((~known).sum()),
            'old_top1': average(correct[old]), 'old_coverage': average(accepted[old]),
            'old_accepted_accuracy': average(correct[old & accepted]),
            'classes': classes, 'confusion_matrix': confusion.tolist()}


def gate(result, new_labels, baseline):
    return (result['known_top1'] >= .90 and result['known_top3'] >= .95
            and result['known_coverage'] >= .75 and result['accepted_accuracy'] >= .95
            and result['unknown_rejection'] >= max(.85, baseline['unknown_rejection'] - .025)
            and result['old_top1'] >= baseline['known_top1'] - .03
            and result['old_coverage'] >= baseline['known_coverage'] - .06
            and result['old_accepted_accuracy'] >= baseline['accepted_accuracy'] - .03
            and all(result['classes'][label]['count'] >= 18 and result['classes'][label]['top1'] >= .75
                    and result['classes'][label]['coverage'] >= .50 and result['classes'][label]['accepted_accuracy'] >= .85
                    for label in new_labels))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', type=Path, required=True)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    if (args.out / 'model.onnx').exists():
        raise RuntimeError('Choose a new candidate output directory')
    torch.manual_seed(2026)
    torch.set_num_threads(4)
    report = json.loads((args.base / 'evaluation.json').read_text(encoding='utf8'))
    manifest = json.loads(args.manifest.read_text(encoding='utf8'))
    labels, names = manifest['labels'], manifest['names']
    old_labels = report['labels']
    new_labels = [label for label in labels if label not in old_labels]
    if not new_labels or labels[-1] != '__unknown__' or len(set(labels)) != len(labels):
        raise RuntimeError('Invalid expansion labels')

    base_model = args.base / 'model.onnx'
    if sha(base_model) != report['model_sha256']:
        raise RuntimeError('Baseline model checksum mismatch')
    original = onnx.load(base_model)
    final = original.graph.node[-1]
    if final.op_type != 'Gemm' or list(final.output) != ['logits']:
        raise RuntimeError('Unsupported baseline model head')
    initializers = {item.name: numpy_helper.to_array(item) for item in original.graph.initializer}
    old_weights, old_bias = initializers[final.input[1]], initializers[final.input[2]]
    hidden = old_weights.shape[1]
    embed = onnx.ModelProto()
    embed.CopyFrom(original)
    embed.graph.node.pop()
    del embed.graph.output[:]
    embed.graph.output.append(helper.make_tensor_value_info(final.input[0], onnx.TensorProto.FLOAT, ['batch', hidden]))
    embed.graph.input[0].type.tensor_type.shape.dim[0].dim_param = 'batch'

    splits = source_splits(manifest, report)
    for key, rows in splits.items():
        counts = {label: sum(row['label'] == label for row in rows) for label in labels}
        if min(counts.values()) < 18:
            raise RuntimeError(f'Insufficient {key} observations: {counts}')
        print(key, counts, flush=True)

    session = make_session(embed)
    # Extract only training and validation features until the head and
    # calibration thresholds have been selected. Holdout is evaluated once.
    x, y = features(session, splits['train'], labels)
    xv, yv = features(session, splits['validation'], labels)
    # Preserve the existing model and calibrate against the actual old
    # validation performance, without inspecting any held-out test labels.
    old_indices = torch.tensor([labels.index(label) for label in old_labels])
    old_mask = torch.isin(yv, old_indices)
    old_validation_target = torch.tensor([old_labels.index(labels[index]) for index in yv[old_mask].tolist()])
    baseline_logits = nn.functional.linear(xv[old_mask], torch.from_numpy(old_weights.copy()), torch.from_numpy(old_bias.copy()))
    baseline = metrics(baseline_logits, old_validation_target, report['temperature'], report['threshold'], report['margin'], old_labels, old_labels)
    print('Baseline validation', {k: baseline[k] for k in ('known_top1','known_coverage','accepted_accuracy','unknown_rejection')}, flush=True)

    counts = torch.bincount(y, minlength=len(labels)).float()
    weights = (counts.mean() / counts).sqrt()
    best = None
    for freeze_old in (True, False):
        torch.manual_seed(2026)
        head = nn.Linear(hidden, len(labels))
        with torch.no_grad():
            for index, label in enumerate(old_labels):
                head.weight[labels.index(label)] = torch.from_numpy(old_weights[index].copy())
                head.bias[labels.index(label)] = float(old_bias[index])
        preserved_weight = head.weight[old_indices].detach().clone()
        preserved_bias = head.bias[old_indices].detach().clone()
        optimizer = torch.optim.AdamW(head.parameters(), lr=.003 if freeze_old else .001, weight_decay=.01)
        for epoch in range(45):
            head.train()
            for batch in torch.randperm(len(y)).split(64):
                loss = nn.functional.cross_entropy(head(x[batch]), y[batch], weight=weights)
                if not freeze_old:
                    loss += .25 * ((head.weight[old_indices] - preserved_weight).square().mean() +
                                   (head.bias[old_indices] - preserved_bias).square().mean())
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
                if freeze_old:
                    with torch.no_grad():
                        head.weight[old_indices] = preserved_weight
                        head.bias[old_indices] = preserved_bias
            if epoch % 5 != 4:
                continue
            head.eval()
            with torch.no_grad():
                logits = head(xv)
                for temperature in [.75, 1., 1.5, 2., 3., 4.]:
                    for threshold in np.arange(.45, .91, .05):
                        for margin in [.10, .20, .30, .40]:
                            result = metrics(logits, yv, temperature, float(threshold), margin, labels, old_labels)
                            if (result['unknown_rejection'] >= max(.80, baseline['unknown_rejection']-.02)
                                and result['accepted_accuracy'] >= max(.93, baseline['accepted_accuracy']-.03)
                                and result['old_top1'] >= baseline['known_top1']-.03
                                and result['old_coverage'] >= baseline['known_coverage']-.06
                                and all(result['classes'][label]['coverage']>=.50 and result['classes'][label]['accepted_accuracy']>=.85 for label in new_labels)):
                                score = result['known_coverage']
                                if best is None or score > best[0]:
                                    best = (score, float(temperature), float(threshold), margin,
                                            {name: value.detach().clone() for name, value in head.state_dict().items()})
        print('Validation mode', 'frozen old head' if freeze_old else 'regularized head', 'candidate found', bool(best), flush=True)
    if best is None:
        args.out.mkdir(parents=True, exist_ok=True)
        (args.out / 'evaluation.json').write_text(json.dumps({'passed':False,'stage':'validation','baseline':baseline,'added_species':new_labels},indent=2)+'\n',encoding='utf8')
        raise RuntimeError('Validation gate rejected the expansion')
    _, temperature, threshold, margin, state = best
    head.load_state_dict(state)
    head.eval()
    # Replace only the final linear head. The original backbone remains intact.
    for item in original.graph.initializer:
        if item.name == final.input[1]:
            item.CopyFrom(numpy_helper.from_array(head.weight.detach().numpy(), item.name))
        elif item.name == final.input[2]:
            item.CopyFrom(numpy_helper.from_array(head.bias.detach().numpy(), item.name))
    original.graph.output[0].type.tensor_type.shape.dim[1].dim_value = len(labels)
    onnx.checker.check_model(original)
    # Reproduce holdout metrics using the actual ONNX candidate graph (not Torch).
    candidate = make_session(original)
    scores = []
    for row in splits['test']:
        image = DATA / row['file']
        if sha(image) != row['sha256']:
            raise RuntimeError('Holdout image hash mismatch')
        scores.append(candidate.run(None, {'image': preprocess(image.read_bytes(), 'image/jpeg')})[0])
    yt = torch.tensor([labels.index(row['label']) for row in splits['test']])
    result = metrics(torch.from_numpy(np.concatenate(scores)), yt, temperature, threshold, margin, labels, old_labels)
    args.out.mkdir(parents=True, exist_ok=True)
    approved = gate(result, new_labels, report['metrics'])
    expanded = {**report, 'labels': labels, 'names': names, 'temperature': temperature, 'threshold': threshold, 'margin': margin,
                'metrics': result, 'metrics_by_source': {}, 'split_manifest': {key: [row['row'] for row in rows] for key, rows in splits.items()},
                'splits': {key: len(rows) for key, rows in splits.items()}, 'passed': approved,
                'previous_model_version': report['model_version'], 'base_model_sha256': report['model_sha256'],
                'model_version': None, 'model_sha256': None, 'added_species': new_labels}
    (args.out / 'evaluation.json').write_text(json.dumps(expanded, indent=2) + '\n', encoding='utf8')
    print(json.dumps({'passed': approved, 'metrics': result}, indent=2), flush=True)
    if not approved:
        raise RuntimeError('Held-out expansion gate failed; existing deployed artifact retained')
    model_path = args.out / 'model.onnx'
    onnx.save(original, model_path)
    expanded['model_sha256'] = sha(model_path)
    expanded['model_version'] = 'gl-vision-' + expanded['model_sha256'][:16]
    (args.out / 'evaluation.json').write_text(json.dumps(expanded, indent=2) + '\n', encoding='utf8')
    (args.out / 'source_manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
