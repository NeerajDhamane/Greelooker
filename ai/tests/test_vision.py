import io
import json
import os
from pathlib import Path
import unittest
from PIL import Image
from fastapi.testclient import TestClient
from app.main import create_app
from app.vision_service import VisionModel, preprocess, InvalidPhoto

FIXTURES=Path(__file__).with_name('fixtures')/'vision'
TOKEN='vision-test-only-local-inference-token-1234'


class VisionTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ['GL_AI_TOKEN']=TOKEN
        cls.model=VisionModel()
        cls.client=TestClient(create_app())
        cls.headers={'authorization':f'Bearer {TOKEN}','content-type':'image/jpeg'}

    def test_real_heldout_photo(self):
        info=self.model.info()
        self.assertEqual(info['status'],'ready')
        self.assertGreaterEqual(info['metrics']['known_top1'],.65)
        result=self.client.post('/predict/identify',content=(FIXTURES/'747.jpg').read_bytes(),headers=self.headers)
        self.assertEqual(result.status_code,200,result.text)
        self.assertEqual(result.json()['status'],'identified')
        self.assertEqual(result.json()['predictions'][0]['scientific_name'],'Psidium guajava')

    def test_real_unsupported_and_blank_photo(self):
        result=self.model.identify((FIXTURES/'1657.jpg').read_bytes(),'image/jpeg')
        self.assertEqual(result['status'],'unknown')
        self.assertEqual(result['predictions'],[])
        buffer=io.BytesIO(); Image.new('RGB',(256,256),'white').save(buffer,format='PNG')
        result=self.model.identify(buffer.getvalue(),'image/png')
        self.assertEqual(result['status'],'unknown')

    def test_plantnet_heldout_species(self):
        for filename,name in [('100270.jpg','Zamioculcas zamiifolia'),('100052.jpg','Lavandula angustifolia'),('100149.jpg','Pelargonium zonale')]:
            result=self.model.identify((FIXTURES/filename).read_bytes(),'image/jpeg')
            self.assertEqual(result['status'],'identified')
            self.assertEqual(result['predictions'][0]['scientific_name'],name)
        self.assertEqual(self.model.identify((FIXTURES/'100011.jpg').read_bytes(),'image/jpeg')['status'],'unknown')

    def test_expanded_catalog_heldout_photos(self):
        manifest=json.loads((FIXTURES/'catalog-fixtures.json').read_text(encoding='utf-8'))
        self.assertGreaterEqual(len(self.model.info()['species']),23)
        manifest += json.loads((FIXTURES/'batch-fixtures.json').read_text(encoding='utf-8'))
        manifest += json.loads((FIXTURES/'additional-batch-fixtures.json').read_text(encoding='utf-8'))
        self.assertGreaterEqual(len(self.model.info()['species']),105)
        for row in manifest:
            result=self.client.post('/predict/identify',content=(FIXTURES/row['file']).read_bytes(),headers=self.headers)
            self.assertEqual(result.status_code,200,result.text)
            expected=row.get('expectedStatus','identified')
            self.assertEqual(result.json()['status'],expected,row['file'])
            if expected=='unknown':
                self.assertEqual(result.json()['predictions'],[])
            else:
                self.assertEqual(result.json()['predictions'][0]['scientific_name'],row['scientificName'])

    def test_disagreement_guard_rejects_real_lookalike(self):
        fixture=json.loads((FIXTURES/'guard-fixture.json').read_text(encoding='utf-8'))
        result=self.client.post('/predict/identify',content=(FIXTURES/fixture['file']).read_bytes(),headers=self.headers)
        self.assertEqual(result.status_code,200,result.text)
        self.assertEqual(result.json()['status'],'unknown')

    def test_confirmation_guard_rejects_wrong_maple_species(self):
        fixture=json.loads((FIXTURES/'confirmation-fixture.json').read_text(encoding='utf-8'))
        result=self.client.post('/predict/identify',content=(FIXTURES/fixture['file']).read_bytes(),headers=self.headers)
        self.assertEqual(result.status_code,200,result.text)
        self.assertEqual(result.json()['status'],'unknown')

    def test_auth_and_input_validation(self):
        raw=(FIXTURES/'747.jpg').read_bytes()
        self.assertEqual(self.client.post('/predict/identify',content=raw,headers={'content-type':'image/jpeg'}).status_code,401)
        self.assertEqual(self.client.post('/predict/identify',content=b'bad',headers=self.headers).status_code,422)
        self.assertEqual(self.client.post('/predict/identify',content=raw,headers={**self.headers,'content-type':'image/png'}).status_code,422)
        self.assertEqual(self.client.post('/predict/identify',content=b'x'*(5*1024*1024+1),headers=self.headers).status_code,413)
        with self.assertRaises(InvalidPhoto): preprocess(raw[:20],'image/jpeg')


if __name__=='__main__': unittest.main()
