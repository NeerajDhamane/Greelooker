import csv, json
from pathlib import Path
root = Path('ai/data')
rows = list(csv.DictReader((root/'varieties-source.csv').open(encoding='utf-8-sig', newline='')))
priority = {'houseplant':0,'succulent':1,'tropical':2,'flower':3,'herb':4,'rose':5}
rows.sort(key=lambda r: (priority.get(r['category'], 6), r['is_container_friendly'] != 'true', r['slug']))
selected, seen = [], set()
for r in rows:
    key = r['scientific_name'].strip().casefold()
    if not key or key in seen or not r['sun_requirement'] or not r['water_requirement'] or not r['url']: continue
    seen.add(key)
    selected.append({k:r[k] for k in ('slug','name','scientific_name','category','sun_requirement','water_requirement','plant_height','soil_type','growing_difficulty','is_container_friendly','source_database','url')})
    if len(selected)==1000: break
assert len(selected)==1000
(root/'plants.json').write_text(json.dumps(selected, ensure_ascii=False, indent=2)+'\n',encoding='utf-8')
