"""Load only evaluated, version-compatible feedback weights from local disk."""
import hashlib
import json
import math
import os
from pathlib import Path
from threading import Lock
from .catalog import catalog_hash
from .features import FEATURE_COUNT


def load_feedback(path, base):
    artifact=json.loads(Path(path).read_text(encoding='utf-8'))
    version=artifact.pop('version')
    expected='gl-local-'+hashlib.sha256(json.dumps(artifact,sort_keys=True).encode()).hexdigest()[:16]
    if version!=expected or artifact['base_version']!=base['version'] or artifact['catalog_sha256']!=catalog_hash() or artifact['schema_version']!=1:
        raise ValueError('Feedback artifact mismatch')
    if artifact['status']!='accepted' or len(artifact['residual'])!=FEATURE_COUNT or not all(math.isfinite(w) and abs(w)<=8 for w in artifact['residual']):
        raise ValueError('Invalid residual weights')
    counts=artifact['counts']; before=artifact['baseline']; after=artifact['candidate']
    if not all(math.isfinite(metrics[key]) and 0<=metrics[key]<=1 for metrics in (before,after) for key in ('ndcg_at_3','hit_rate_at_3')):
        raise ValueError('Invalid feedback metrics')
    if counts['train_users']<30 or counts['test_users']<10 or counts['train_pairs']<100 or counts['test_requests']<40 or after['ndcg_at_3']<before['ndcg_at_3']+.01 or after['hit_rate_at_3']<before['hit_rate_at_3']:
        raise ValueError('Feedback quality gate failed')
    artifact['version']=version
    return artifact


class FeedbackModel:
    def __init__(self,base):
        self.base=base
        self.path=Path(os.environ.get('GL_FEEDBACK_MODEL_DIR',Path(__file__).resolve().parents[1]/'models'))/'feedback-active.json'
        self.lock=Lock()
        self.artifact=None
        self.signature=None

    def current(self):
        with self.lock:
            try:
                stat=self.path.stat()
                signature=(stat.st_mtime_ns,stat.st_size)
                if signature!=self.signature:
                    self.artifact=load_feedback(self.path,self.base)
                    self.signature=signature
            except (OSError,ValueError,KeyError,TypeError):
                # Invalid or missing active file restores the packaged baseline.
                self.artifact=None
                self.signature=None
            return self.artifact


def feedback_score(vector, base, artifact):
    score=sum(x*w for x,w in zip(vector,base['weights']))
    if artifact:
        delta=sum(x*w for x,w in zip(vector,artifact['residual']))
        score+=max(-10,min(10,delta))
    return max(0,min(100,round(score)))
