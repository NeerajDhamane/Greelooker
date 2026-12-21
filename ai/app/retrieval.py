"""Field-weighted lexical retrieval and conservative, source-grounded care answers."""
import math
import re
import unicodedata
from collections import Counter, defaultdict

STOP = frozenset("a an and are can could does do for from how i in is it me my of on or please should the to what when where which with would you your".split())
GENERIC = STOP | frozenset("plant plants water watering light sunlight sun shade soil care need needs much often grow growing leaves leaf indoor outdoor".split())


def tokens(text):
    normalized = unicodedata.normalize('NFKD', text.casefold())
    return re.findall(r'[a-z0-9]+', ''.join(c for c in normalized if not unicodedata.combining(c)))


def one_edit(left, right):
    """One insertion, deletion, substitution or adjacent transposition."""
    if left == right:
        return True
    if abs(len(left) - len(right)) > 1:
        return False
    if len(left) == len(right):
        differences = [i for i, (a, b) in enumerate(zip(left, right)) if a != b]
        return len(differences) == 1 or (len(differences) == 2 and differences[1] == differences[0] + 1
                                         and left[differences[0]] == right[differences[1]]
                                         and left[differences[1]] == right[differences[0]])
    if len(left) > len(right):
        left, right = right, left
    for i, (a, b) in enumerate(zip(left, right)):
        if a != b:
            return left[i:] == right[i+1:]
    return True


class Retriever:
    def __init__(self, catalog):
        self.catalog = catalog
        self.names = defaultdict(set)
        self.name_terms = {}
        self.documents = {}
        for url, row in catalog.items():
            names = {tuple(tokens(row[key])) for key in ('name', 'scientific_name') if row.get(key)}
            for name in names:
                if name and any(term not in GENERIC for term in name):
                    self.names[name].add(url)
            self.name_terms[url] = set(term for name in names for term in name)
            self.documents[url] = Counter(tokens(' '.join(str(row.get(key) or '') for key in (
                'name', 'scientific_name', 'category', 'sun_requirement', 'water_requirement',
                'plant_height', 'soil_type', 'growing_difficulty'))))
        self.df = Counter(term for doc in self.documents.values() for term in doc)
        self.lengths = {url: sum(doc.values()) for url, doc in self.documents.items()}
        self.average_length = sum(self.lengths.values()) / max(1, len(self.documents)) or 1
        self.name_lengths = sorted({len(name) for name in self.names})
        self.fuzzy_names = defaultdict(list)
        for name in self.names:
            # Index by token count so fuzzy matching remains bounded.
            if any(len(term) >= 5 and term not in GENERIC for term in name):
                self.fuzzy_names[len(name)].append(name)

    def exact_mentions(self, words):
        matches = []
        for length in self.name_lengths:
            for start in range(len(words) - length + 1):
                name = tuple(words[start:start+length])
                if name in self.names:
                    matches.append((start, start+length, self.names[name]))
        return matches

    def resolve(self, words):
        exact = self.exact_mentions(words)
        exact_spans = {match[:2] for match in exact}
        matches = list(exact)
        # A unique full name with one typo is acceptable. Keep distinct spans
        # so a typo in a second species or a longer cultivar cannot be ignored.
        for length, names in self.fuzzy_names.items():
            for start in range(len(words) - length + 1):
                end = start + length
                phrase = words[start:end]
                if ((start,end) in exact_spans or
                        not any(term not in GENERIC and len(term) >= 5 for term in phrase)):
                    continue
                for name in names:
                    differences = [(a, b) for a, b in zip(phrase, name) if a != b]
                    if (len(differences) == 1 and min(map(len, differences[0])) >= 5
                            and not GENERIC.intersection(differences[0]) and one_edit(*differences[0])):
                        matches.append((start,end,self.names[name]))
        # A longer cultivar mention supersedes a name contained inside it.
        # Separate mentions and equally plausible corrections remain ambiguous.
        maximal = [match for match in matches if not any(
            other[0] <= match[0] and other[1] >= match[1] and other[:2] != match[:2]
            for other in matches)]
        return set().union(*(match[2] for match in maximal))

    def search(self, query, limit=5):
        words = tokens(query)
        terms = set(words) - STOP
        matches = self.resolve(words)
        scores = []
        for url, document in self.documents.items():
            score = 0.0
            for term in terms & document.keys():
                idf = math.log(1 + (len(self.documents) - self.df[term] + .5)/(self.df[term]+.5))
                count = document[term]
                weight = 2.5 if term in self.name_terms[url] and term not in GENERIC else 1
                score += weight * idf * count * 2.2 / (count + 1.2 * (.25 + .75 * self.lengths[url]/self.average_length))
            if score or url in matches:
                scores.append((url in matches, score, url))
        return [self.evidence(url) for _, _, url in sorted(scores,key=lambda item:(-item[0],-item[1],item[2]))[:limit]]

    def evidence(self, url):
        facts = self.catalog[url]
        return {key:facts[key] for key in ('name','scientific_name','sun_requirement','water_requirement','plant_height','url')}

    def recommendation(self, url, size_fits):
        facts = self.evidence(url)
        reason = f"Container-friendly; source lists {facts['sun_requirement']}."
        if size_fits:
            reason += ' Reported height fits the available space.'
        return reason + ' Check local climate before choosing.', facts

    def care_result(self, query, field):
        matches = self.resolve(tokens(query))
        if len(matches) != 1:
            return {'status': 'ambiguous' if matches else 'unknown', 'answer': None}
        facts = self.evidence(next(iter(matches)))
        detail = facts.get(field)
        if not detail or detail.strip().casefold() in {'unknown', 'n/a', 'not specified', 'not available'}:
            return {'status': 'unknown', 'answer': None}
        return {'status': 'answered', 'answer': {'reply':f"{facts['name']}: {detail}", 'evidence':facts}}

    def care(self, query, field):
        return self.care_result(query,field)['answer']
