import json
from pathlib import Path
import tempfile
import unittest
from training.catalog_vision_coverage import coverage
from app.vision_service import VisionModel, extension_version

ROOT=Path(__file__).resolve().parents[1]


class CatalogVisionTest(unittest.TestCase):
    def test_catalog_coverage_never_equates_cultivar_to_species(self):
        catalog=[{'name':'Species','scientific_name':'Monstera deliciosa','url':'source1'},
                 {'name':'Cultivar','scientific_name':"Monstera deliciosa 'Thai Constellation'",'url':'source2'},
                 {'name':'Different species','scientific_name':'Monstera adansonii','url':'source3'}]
        result=coverage(catalog,['Monstera deliciosa'])
        self.assertEqual(result['status_counts'],{'exact':1,'species_only':1,'unsupported':1})
        self.assertEqual(result['records'][1]['recognized_species'],'Monstera deliciosa')
        self.assertEqual(result['records'][2]['recognized_species'],None)
        self.assertEqual(len(coverage(json.loads((ROOT/'data/plants.json').read_text(encoding='utf8')),['Monstera deliciosa'])['records']),1000)

    def test_calibration_changes_the_primary_model_version(self):
        report={'schema_version':2,'model_sha256':'a'*64,'base_model_sha256':'b'*64,'source_manifest_sha256':'c'*64,'labels':['Plant species','__unknown__'],
                'temperature':1.0,'thresholds':{'Plant species':{'threshold':.7,'margin':.2}},'decision_mode':'primary'}
        version=extension_version(report)
        report['thresholds']['Plant species']['threshold']=.8
        self.assertNotEqual(version,extension_version(report))

    def test_invalid_extension_keeps_incumbent(self):
        with tempfile.TemporaryDirectory() as temporary:
            path=Path(temporary)
            for name in ('model.onnx','evaluation.json'):
                (path/name).write_bytes((ROOT/'app/vision'/name).read_bytes())
            extension=path/'catalog-extension';extension.mkdir();(extension/'evaluation.json').write_text('{}',encoding='utf8')
            model=VisionModel(path)
            self.assertEqual(model.info()['status'],'ready')
            self.assertEqual(len(model.info()['species']),8)
            self.assertIsNone(model.extension_report)

    def test_released_extension_has_only_evaluated_species(self):
        directory=ROOT/'app/vision/catalog-extension'
        if not directory.exists():return
        model=VisionModel()
        self.assertIsNotNone(model.extension_report)
        self.assertEqual((set(model.extension_report['new_species']) | {label for batch in model.extension_report.get('batches',[]) for label in batch['thresholds']}),set(model.info()['species'])-set(model.report['labels']))
        self.assertTrue(all(name in model.info()['species'] for name in model.extension_report['thresholds']))


if __name__=='__main__':unittest.main()
