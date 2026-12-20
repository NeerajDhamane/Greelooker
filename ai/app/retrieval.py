"""Local lexical retrieval and constrained generation from source records."""
import math
import re
from collections import Counter


def tokens(text):
    return re.findall(r'[a-z0-9]+', text.lower())


class Retriever:
    def __init__(self, catalog):
        self.catalog = catalog
        self.documents = {url: Counter(tokens(' '.join(str(row.get(key, '')) for key in (
            'name','scientific_name','category','sun_requirement','water_requirement','plant_height','soil_type')))) for url,row in catalog.items()}
        self.df = Counter(term for doc in self.documents.values() for term in doc)
        self.average_length = sum(sum(doc.values()) for doc in self.documents.values()) / len(self.documents)

    def search(self, query, limit=5):
        terms = set(tokens(query))
        scores = []
        for url, document in self.documents.items():
            length = sum(document.values())
            score = 0.0
            for term in terms & document.keys():
                idf = math.log(1 + (len(self.documents) - self.df[term] + .5)/(self.df[term]+.5))
                count = document[term]
                score += idf * count * 2.2 / (count + 1.2 * (.25 + .75 * length/self.average_length))
            if score:
                scores.append((score,url))
        return [self.evidence(url) for _,url in sorted(scores,key=lambda item:(-item[0],item[1]))[:limit]]

    def evidence(self, url):
        facts = self.catalog[url]
        return {key:facts[key] for key in ('name','scientific_name','sun_requirement','water_requirement','plant_height','url')}

    def recommendation(self, url, size_fits):
        facts = self.evidence(url)
        reason = f"Container-friendly; source lists {facts['sun_requirement']}."
        if size_fits:
            reason += ' Reported height fits the available space.'
        return reason + ' Check local climate before choosing.', facts

    def care(self, query, field):
        # Exact complete names prevent answering for a different species solely
        # because its growing conditions use similar words.
        words = ' ' + ' '.join(tokens(query)) + ' '
        matches = []
        for url,row in self.catalog.items():
            names = [row['name'],row['scientific_name']]
            if any(' '+ ' '.join(tokens(name)) + ' ' in words for name in names if name and len(name)>3):
                matches.append(url)
        if len(matches) != 1:
            return None
        facts = self.evidence(matches[0])
        return {'reply':f"{facts['name']}: {facts[field]}", 'evidence':facts}
