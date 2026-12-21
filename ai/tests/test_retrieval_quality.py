"""Human-selected name-resolution cases; no synthetic survival labels."""
import unittest
from app.catalog import load_catalog
from app.retrieval import Retriever
from app.features import features

CASES = [
    ('How often should I water Monstera deliciosa?', 'Monstera deliciosa'),
    ('water Monstera delicisoa', 'Monstera deliciosa'),
    ('water Fiddle Leaf Fig', 'Ficus lyrata'),
    ('water Fidle Leaf Fig', 'Ficus lyrata'),
    ('water Pothos', 'Epipremnum aureum'),
    ('watering pothso', 'Epipremnum aureum'),
    ('how much water does Zamioculcas zamiifolia need?', 'Zamioculcas zamiifolia'),
    ('water Zamioculcas zamiifola', 'Zamioculcas zamiifolia'),
    ('water Snake Plant', 'Dracaena trifasciata'),
    ('water Dracaena trifasciataa', 'Dracaena trifasciata'),
    ('water Monstera Deliciosa Thai Constellation', "Monstera deliciosa 'Thai Constellation'"),
    ('water Alocasia Amazonica', 'Alocasia × amazonica'),
    ('water Monstera deliciosa Thai Constellatoin', "Monstera deliciosa 'Thai Constellation'"),
    ('water imaginary plant xyz', None),
    ('what is the watering schedule for this plant?', None),
    ('water Monstera', None),
    ('water Monstera deliciosa and ZZ plant', None),
    ('water Ficus', None),
    ('water Pothos and Snake Plant', None),
    ('water Pothos and Fidle Leaf Fig', None),
    ('how much water?', None),
    ('water xylotron fern', None),
]


class RetrievalQualityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = load_catalog()
        cls.retriever = Retriever(cls.catalog)

    def test_grounded_species_and_safe_abstention(self):
        for query, expected in CASES:
            with self.subTest(query=query):
                for field in ('water_requirement', 'sun_requirement'):
                    result = self.retriever.care(query,field)
                    if expected is None:
                        self.assertIsNone(result)
                    else:
                        self.assertIsNotNone(result)
                        evidence = result['evidence']
                        self.assertEqual(evidence['scientific_name'],expected)
                        self.assertEqual(result['reply'],f"{evidence['name']}: {self.catalog[evidence['url']][field]}")
                        self.assertEqual(self.retriever.search(query,1)[0]['scientific_name'],expected)

    def test_explicit_conditions_are_hard_constraints(self):
        plant = dict(light_requirement='low', care_level='low', suitable_rooms=['bedroom'],
                     size_category='small', wind_tolerant=False, humidity_preference='medium')
        answers = dict(room='bedroom',floor=2,sun='low',size='small',area='corner',city='pune')
        self.assertEqual(features(plant,answers,self.catalog),features(plant,{**answers,'area':'window'},self.catalog))
        for unsuitable in ({'sun':'direct'}, {'room':'balcony'}, {'sun':'bright'}):
            with self.assertRaises(ValueError):
                features(plant,{**answers,**unsuitable},self.catalog)
        with self.assertRaises(ValueError):
            features({**plant,'size_category':'large'},answers,self.catalog)
        with self.assertRaises(ValueError):
            features({**plant,'suitable_rooms':['balcony']},{**answers,'room':'balcony','floor':10},self.catalog)


if __name__ == '__main__':
    unittest.main()
