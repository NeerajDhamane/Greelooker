"""Restore the previously promoted local artifact or the packaged baseline."""
import json
import os
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from app.feedback_model import load_feedback
from train_feedback import write_atomic

model_dir=Path(os.environ.get('GL_FEEDBACK_MODEL_DIR',ROOT/'models'))
active=model_dir/'feedback-active.json'
previous=model_dir/'feedback-previous.json'
base=json.loads((ROOT/'app/model.json').read_text(encoding='utf-8'))
if '--baseline' in sys.argv or not previous.exists() or json.loads(previous.read_text(encoding='utf-8')).get('base_version') != base['version']:
    active.unlink(missing_ok=True)
    print('Restored packaged baseline.')
else:
    artifact=load_feedback(previous,base)
    write_atomic(active,artifact)
    print('Restored',artifact['version'])
