# Local plant knowledge snapshot

Source: Wind River Greens Plant Variety Database, v1.0.0, CC BY 4.0.
https://github.com/bripatch/plant-variety-database/tree/v1.0.0
https://plants.windrivergreens.com
https://creativecommons.org/licenses/by/4.0/

The 1,000 records are a normalized selection of source facts, deduplicated by
scientific name, prioritizing houseplants and container candidates. These are
species and named varieties, and the source is primarily North American.
Individual records retain the publisher's URL and underlying source labels.
Source fields are preserved, including unknown container suitability. We do
not infer humidity, pet safety, watering schedules, or Indian climate suitability
from missing data. Only explicitly container-friendly records with matching
light and room conditions are eligible for the expanded recommender. Existing
curated plants retain their original scoring. The source has not been independently
audited plant by plant; review regional suitability before production launch.

To reproduce, download `data/varieties.csv` from the tagged release into this
folder as `varieties-source.csv` and run `python ai/data/normalize.py` from the
repository root. The raw input is ignored. The snapshot is stored in Git and
loaded locally during migration. No network calls are required at runtime.
