import os
import unittest
from fastapi.testclient import TestClient
from app.main import create_app, load_model
from app.catalog import load_catalog, source_digest
from app.features import imported_features

TOKEN = 'test-only-local-inference-token-12345'
ANSWERS = dict(room='bedroom',floor=2,sun='medium',size='small',area='window',city='pune')


class LocalServiceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ['GL_AI_TOKEN'] = TOKEN
        cls.client = TestClient(create_app())
        cls.headers = {'authorization': f'Bearer {TOKEN}'}
        cls.catalog = load_catalog()

    def post(self,path,body):
        return self.client.post(path,json=body,headers=self.headers)

    def test_model_gate(self):
        model = load_model()
        self.assertGreaterEqual(model['evaluation']['top3_agreement'], .9)
        self.assertLessEqual(model['evaluation']['mae'], 3)
        self.assertLess(model['evaluation']['mae'],model['before_fine_tuning']['mae'])
        self.assertEqual(len(self.catalog),1000)

    def test_auth_and_validation(self):
        self.assertEqual(self.client.get('/health').status_code,200)
        self.assertEqual(self.client.get('/model-info').status_code,401)
        self.assertEqual(self.client.get('/model-info',headers=self.headers).status_code,200)
        self.assertEqual(self.post('/predict/recommend',{'answers':{**ANSWERS,'floor':101},'candidates':[]}).status_code,422)
        self.assertEqual(self.post('/retrieve',{'query':'x'*501}).status_code,422)
        self.assertEqual(self.client.post('/retrieve', content=b'x'*1_000_001, headers=self.headers).status_code,413)

    def test_rank_and_evidence(self):
        source = next(row for row in self.catalog.values() if imported_features(row,ANSWERS) is not None)
        curated = dict(id=1,light_requirement='low',size_category='small',humidity_preference='medium',care_level='low',wind_tolerant=True,suitable_rooms=['bedroom'])
        candidates = [dict(id=2,source_url=source['url'],source_digest=source_digest(source)),curated]
        response = self.post('/predict/recommend',{'answers':ANSWERS,'candidates':candidates})
        self.assertEqual(response.status_code,200,response.text)
        result = response.json()['results']
        self.assertEqual(result[0]['id'],1)
        self.assertEqual(result[1]['evidence']['url'],source['url'])
        self.assertIn(source['sun_requirement'],result[1]['why'])
        self.assertEqual(self.post('/predict/recommend',{'answers':ANSWERS,'candidates':[dict(id=3,source_url='unknown',source_digest='0'*64)]}).status_code,409)

    def test_retrieval_and_grounded_care(self):
        result = self.post('/retrieve',{'query':'Monstera deliciosa'}).json()['results']
        self.assertIn('Monstera deliciosa',result[0]['scientific_name'])
        result = self.post('/answer/care',{'query':'water Monstera deliciosa','field':'water_requirement'}).json()['answer']
        self.assertIsNotNone(result)
        self.assertIn(result['evidence']['water_requirement'],result['reply'])
        self.assertIsNone(self.post('/answer/care',{'query':'water imaginary plant xyz','field':'water_requirement'}).json()['answer'])
        self.assertEqual(self.post('/answer/care',{'query':'water Pothos and Fidle Leaf Fig','field':'water_requirement'}).json(),{'status':'ambiguous','answer':None})


if __name__ == '__main__':
    unittest.main()
