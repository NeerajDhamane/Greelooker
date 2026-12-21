"""Offline supervised training and catalog-domain fine-tuning, with query holdout."""
import hashlib
import json
from pathlib import Path
import sys
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.catalog import load_catalog, catalog_hash
from app.features import features, FEATURE_COUNT


def matrix(groups, catalog, curated_only=False):
    rows, labels = [], []
    for group in groups:
        for item in group['candidates']:
            if curated_only and not item['plant'].get('light_requirement'):
                continue
            rows.append(features(item['plant'], group['answers'], catalog))
            labels.append(item['score'])
    return np.asarray(rows), np.asarray(labels)


def evaluate(groups, catalog, weights):
    errors, agreement, ndcg = [], [], []
    for group in groups:
        candidates = group['candidates']
        truth = {item['plant']['id']: item['score'] for item in candidates}
        predicted = {item['plant']['id']: int(np.clip(np.rint(np.dot(features(item['plant'], group['answers'], catalog), weights)), 0, 100)) for item in candidates}
        errors.extend(abs(truth[k] - predicted[k]) for k in truth)
        actual = sorted(truth, key=lambda k: (-truth[k], k))[:3]
        ranked = sorted(predicted, key=lambda k: (-predicted[k], k))[:3]
        agreement.append(len(set(actual) & set(ranked)) / len(actual))
        discounts = np.log2(np.arange(2, len(actual) + 2))
        ideal = np.sum(np.asarray([truth[k] for k in actual]) / discounts)
        ndcg.append(float(np.sum(np.asarray([truth[k] for k in ranked]) / discounts) / ideal))
    return {'mae':float(np.mean(errors)), 'top3_agreement':float(np.mean(agreement)), 'ndcg_at_3':float(np.mean(ndcg)), 'held_out_queries':len(groups), 'held_out_labels':len(errors)}


def main():
    catalog = load_catalog()
    dataset = json.loads((ROOT/'runs/training_data.json').read_text(encoding='utf-8'))
    if dataset.get('schema_version') != 2 or dataset.get('teacher') != 'rules-v3':
        raise ValueError('Regenerate training data with the current eligibility rules')
    train = [g for g in dataset['groups'] if g['split'] == 'train']
    test = [g for g in dataset['groups'] if g['split'] == 'test']
    train_queries = {json.dumps(g['answers'],sort_keys=True) for g in train}
    test_queries = {json.dumps(g['answers'],sort_keys=True) for g in test}
    train_profiles = {p['plant']['id'] for g in train for p in g['candidates'] if p['plant'].get('light_requirement')}
    test_profiles = {p['plant']['id'] for g in test for p in g['candidates'] if p['plant'].get('light_requirement')}
    if train_queries & test_queries or train_profiles & test_profiles or len(test) < 200:
        raise ValueError('Held-out quiz configurations and curated profiles must be disjoint')
    x, y = matrix(train, catalog, curated_only=True)
    initial = np.linalg.lstsq(x, y, rcond=None)[0]
    x_all, y_all = matrix(train, catalog)
    # Warm-start from the existing model, then fit residuals over both domains.
    weights = initial + np.linalg.lstsq(x_all, y_all - x_all @ initial, rcond=None)[0]
    baseline = evaluate(test, catalog, initial)
    metrics = evaluate(test, catalog, weights)
    if metrics['mae'] > 3 or metrics['top3_agreement'] < .9:
        raise SystemExit(f'Quality gate failed: {metrics}')
    artifact = {'schema_version':2,'teacher':dataset['teacher'],'catalog_sha256':catalog_hash(),'weights':[round(float(w),10) for w in weights], 'evaluation':metrics,'training_queries':len(train),'training_labels':len(y_all),'before_fine_tuning':baseline}
    assert len(artifact['weights']) == FEATURE_COUNT
    artifact['version'] = 'gl-local-' + hashlib.sha256(json.dumps(artifact,sort_keys=True).encode()).hexdigest()[:16]
    target = ROOT/'app/model.json'
    target.write_text(json.dumps(artifact,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(artifact,indent=2))


if __name__ == '__main__':
    main()
