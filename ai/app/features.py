"""Feature schema shared by training and inference. No calls outside this process."""
import re

LIGHT = ['low', 'medium', 'bright', 'direct']
SIZE = ['small', 'medium', 'large']
HUMIDITY = ['low', 'medium', 'high']
CLIMATE = dict(mumbai='high', chennai='high', kolkata='high', delhi='low', bangalore='medium', pune='medium', other='medium')
FEATURE_COUNT = 20


def distance(values, a, b):
    return abs(values.index(a) - values.index(b))


def imported_features(facts, answers):
    """Return eligible source features, or None when suitability is unverified."""
    indoor = facts['category'] == 'houseplant'
    balcony = answers['room'] == 'balcony'
    if facts['is_container_friendly'] != 'true' or indoor == balcony:
        return None
    sunlight = facts['sun_requirement'].lower()
    matches = (sunlight.startswith('full sun') if answers['sun'] == 'direct' else
               answers['sun'] in ('medium', 'bright') and bool(re.search(r'partial (shade|sun)|full shade', sunlight)))
    if not matches or (balcony and answers['floor'] >= 10):
        return None
    height = re.match(r'^(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(feet|ft|inches|in\b)', facts.get('plant_height') or '', re.I)
    feet = float(height[2] or height[1]) / (12 if height[3].lower().startswith('in') else 1) if height else None
    if feet is not None and answers['size'] == 'small' and feet > 4:
        return None
    easy = bool(re.search(r'easy|beginner', facts.get('growing_difficulty', '').lower()))
    fits = feet is not None and (answers['size'] == 'large' or feet <= (4 if answers['size'] == 'small' else 7))
    return easy, fits


def features(plant, answers, catalog):
    x = [0.0] * FEATURE_COUNT
    if not plant.get('light_requirement'):
        facts = catalog.get(plant.get('source_url'))
        values = imported_features(facts, answers) if facts else None
        if values is None:
            raise ValueError('Unverified catalog candidate')
        x[17], x[18], x[19] = 1, int(values[0]), int(values[1])
        return x
    light_dist = distance(LIGHT, plant['light_requirement'], answers['sun'])
    if (light_dist > 1 or (answers['size'] == 'small' and plant['size_category'] == 'large') or
            (answers['room'] == 'balcony' and ('balcony' not in plant['suitable_rooms'] or
                                              (answers['floor'] >= 10 and not plant['wind_tolerant'])))):
        raise ValueError('Incompatible curated candidate')
    x[light_dist + 4 * int(plant['care_level'] == 'low')] = 1
    x[8 + int(answers['room'] in plant['suitable_rooms'])] = 1
    size_match = 0 if plant['size_category'] == answers['size'] else 1 if answers['size'] == 'small' and plant['size_category'] == 'large' else 2
    x[10 + size_match] = 1
    floor = 0 if answers['floor'] < 10 else 1 if plant['wind_tolerant'] or plant['light_requirement'] in ('bright','direct') else 2
    # Two floor contrasts plus an implicit baseline; humidity has three levels.
    x[13] = int(floor == 1)
    x[14] = int(floor == 2)
    humidity_dist = distance(HUMIDITY, plant['humidity_preference'], CLIMATE[answers['city']])
    x[15] = int(humidity_dist == 1)
    x[16] = int(humidity_dist == 2)
    return x
