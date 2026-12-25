"""Import NCES CCD all-grade/all-sex race counts for existing atlas schools.
Run: python3 scripts/build-school-ethnicity.py
Public API pages are cached in the system temporary directory for resumable builds.
"""
import concurrent.futures, json, pathlib, tempfile, time, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
CACHE = pathlib.Path(tempfile.gettempdir()) / 'atlellan-ccd-enrollment'
CACHE.mkdir(exist_ok=True)
RACES = [3, 2, 1, 4, 7, 5, 6, 9]
LABELS = ['Hispanic / Latino', 'Black / African American', 'White', 'Asian',
          'Two or more races', 'American Indian / Alaska Native',
          'Native Hawaiian / Pacific Islander', 'Unknown']

def fetch(url, cache):
    if cache.exists(): return json.loads(cache.read_text())
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=120) as response:
                data = json.load(response)
            cache.write_text(json.dumps(data))
            return data
        except Exception:
            if attempt == 4: raise
            time.sleep(2 ** attempt)

def build(state, fips, year):
    schools = json.loads((ROOT / f'public/data/atlas-{state}.json').read_text())
    ids = {s['id'][1:] for s in schools}
    url = f'https://educationdata.urban.org/api/v1/schools/ccd/enrollment/{year}/grade-99/race/?fips={fips}&sex=99&per_page=10000'
    page, rows, seen = 1, {}, set()
    while url:
        data = fetch(url, CACHE / f'{state}-{year}-{page}.json')
        for r in data['results']:
            if r['ncessch'] not in ids: continue
            assert r['year'] == year and r['grade'] == 99 and r['sex'] == 99 and r['fips'] == fips
            race = r['race']
            if race not in RACES + [99]: continue
            key = (r['ncessch'], race)
            assert key not in seen, key
            seen.add(key)
            row = rows.setdefault('N' + r['ncessch'], [None] * 9)
            row[8 if race == 99 else RACES.index(race)] = r['enrollment']
        url = data['next']
        page += 1
    print(f'{state} {year}: {len(rows)} schools', flush=True)
    return state, year, rows

if __name__ == '__main__':
    output = {s: {} for s in ['ny', 'ca', 'fl', 'tx']}
    jobs = [(s, f, y) for s, f in [('ny',36),('ca',6),('fl',12),('tx',48)] for y in range(2018,2026)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for state, year, rows in pool.map(lambda args: build(*args), jobs):
            for school, values in rows.items():
                output[state].setdefault(school, {})[str(year)] = values
    for state, schools in output.items():
        result = {'source': 'https://educationdata.urban.org/documentation/schools.html',
                  'years': list(range(2018,2026)), 'groups': LABELS, 'schools': schools}
        (ROOT / f'public/data/school-ethnicity-{state}.json').write_text(json.dumps(result, separators=(',', ':')) + '\n')
