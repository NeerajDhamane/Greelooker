from pathlib import Path
import json
import hashlib

ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = ROOT / 'data' / 'plants.json'


def load_catalog():
    return {row['url']: row for row in json.loads(CATALOG_PATH.read_text(encoding='utf-8'))}


def catalog_hash():
    # Canonical data hash works with either Windows or Linux checkout endings.
    data = json.loads(CATALOG_PATH.read_text(encoding='utf-8'))
    return hashlib.sha256(json.dumps(data, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def source_digest(facts):
    keys = ('category','is_container_friendly','sun_requirement','water_requirement','plant_height','growing_difficulty')
    return hashlib.sha256(json.dumps([facts.get(key) for key in keys],ensure_ascii=False,separators=(',', ':')).encode()).hexdigest()
