import json
import tempfile
import unittest
import hashlib
import os
import subprocess
import sys
from unittest.mock import patch
from fastapi.testclient import TestClient
from pathlib import Path
from app.catalog import load_catalog, catalog_hash
from app.feedback_model import load_feedback, feedback_score
from app.features import features
from training.train_feedback import train, split_groups
from app.main import create_app

BASE=json.loads((Path(__file__).resolve().parents[1]/'app/model.json').read_text(encoding='utf-8'))
ANSWER=dict(room='bedroom',floor=2,sun='low',size='small',area='corner',city='delhi')
PLANT=dict(id=1,light_requirement='low',size_category='small',humidity_preference='low',care_level='medium',wind_tolerant=True,suitable_rooms=['bedroom'])


class FeedbackTest(unittest.TestCase):
    def test_no_real_data_no_promotion(self):
        self.assertEqual(train([],BASE['weights'],load_catalog())['status'],'insufficient_feedback')

    def test_user_holdout_and_improving_candidate(self):
        # Deliberately adversarial synthetic fixture for the training mechanics only.
        groups=[dict(user=str(user),answers=ANSWER,candidates=[dict(plant=PLANT,label=0),dict(plant={**PLANT,'id':2,'care_level':'low'},label=1)]) for user in range(100) for _ in range(4)]
        a,b=split_groups(groups)
        self.assertFalse({g['user'] for g in a}&{g['user'] for g in b})
        result=train(groups,BASE['weights'],load_catalog())
        self.assertEqual(result['status'],'accepted',result)
        self.assertGreater(result['candidate']['ndcg_at_3'],result['baseline']['ndcg_at_3'])
        artifact=dict(schema_version=1,base_version=BASE['version'],catalog_sha256=catalog_hash(),**result)
        artifact['version']='gl-local-'+hashlib.sha256(json.dumps(artifact,sort_keys=True).encode()).hexdigest()[:16]
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'artifact.json'; path.write_text(json.dumps(artifact),encoding='utf-8')
            accepted=load_feedback(path,BASE)
            vector=features(PLANT,ANSWER,load_catalog())
            self.assertLessEqual(abs(feedback_score(vector,BASE,accepted)-feedback_score(vector,BASE,None)),10)
            artifact['residual']=[100,*artifact['residual'][1:]]; path.write_text(json.dumps(artifact),encoding='utf-8')
            with self.assertRaises(ValueError): load_feedback(path,BASE)
        second=train(groups,BASE['weights'],load_catalog(),result['residual'])
        self.assertEqual(second['status'],'rejected')

    def test_promote_hot_reload_control_and_rollback(self):
        groups=[dict(user=str(user),answers=ANSWER,candidates=[dict(plant=PLANT,label=0),dict(plant={**PLANT,'id':2,'care_level':'low'},label=1)]) for user in range(100) for _ in range(4)]
        root=Path(__file__).resolve().parents[1]
        token='feedback-test-only-local-token-12345678'
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ,{'GL_FEEDBACK_MODEL_DIR':tmp,'GL_AI_TOKEN':token}):
            data=Path(tmp)/'data.json'; report=Path(tmp)/'report.json'
            data.write_text(json.dumps({'schema_version':1,'groups':groups}),encoding='utf-8')
            client=TestClient(create_app()); headers={'authorization':f'Bearer {token}'}
            request={'answers':ANSWER,'candidates':[PLANT,{**PLANT,'id':2,'care_level':'low'}]}
            self.assertEqual(client.post('/predict/recommend',json=request,headers=headers).json()['results'][0]['id'],1)
            subprocess.run([sys.executable,str(root/'training/train_feedback.py'),'--dataset',str(data),'--report',str(report),'--promote'],check=True,capture_output=True)
            self.assertEqual(json.loads(report.read_text())['status'],'accepted')
            treatment=client.post('/predict/recommend',json=request,headers=headers).json()
            self.assertEqual(treatment['results'][0]['id'],2)
            self.assertNotEqual(treatment['model_version'],BASE['version'])
            control=client.post('/predict/recommend',json={**request,'use_feedback':False},headers=headers).json()
            self.assertEqual(control['results'][0]['id'],1)
            subprocess.run([sys.executable,str(root/'training/rollback_feedback.py'),'--baseline'],check=True,capture_output=True)
            self.assertEqual(client.post('/predict/recommend',json=request,headers=headers).json()['model_version'],BASE['version'])


if __name__=='__main__': unittest.main()
