"""Build CPS principal/district leadership annual salary snapshots.
Requires Python 3 and xlrd==2.0.2 (pip install -r scripts/requirements-cps-pay.txt).
Raw public XLS downloads are cached in the system temporary directory.
"""
import collections
import concurrent.futures
import hashlib
import json
import math
from pathlib import Path
import re
import subprocess
import tempfile

import xlrd

ROOT = Path(__file__).resolve().parents[1]
META = ROOT / 'data/cps-leadership-pay'
CACHE = Path(tempfile.gettempdir()) / 'atlellan-cps-pay'
BASE = 'https://www.cps.edu/globalassets/cps-pages/about-cps/finance/employee-position-files/'
PRINCIPAL_TITLES = {'Principal', 'Interim Principal', 'Acting Principal'}
# These operational roles have "chief" in the title but are not district executives.
EXCLUDED_CHIEFS = {'Chief Investigator', 'Chief Performance Analyst'}
NETWORK_TITLES = {'Chief of Schools', 'Deputy Chief of Schools'}


def download(url, name):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / name
    if not path.exists():
        pending = path.with_suffix(path.suffix + '.download')
        subprocess.run(['curl', '-fsSL', '--retry', '2', '--max-time', '120', url,
                        '-o', str(pending)], check=True)
        pending.replace(path)
    return path


def identifier(value):
    if isinstance(value, (int, float)):
        assert math.isfinite(value) and value == int(value)
        return str(int(value))
    return str(value).strip()


def amount(value):
    if value == '' or value is None:
        return None
    assert isinstance(value, (int, float)) and math.isfinite(value) and value >= 0, value
    return value


def category(title):
    if title in PRINCIPAL_TITLES:
        return 'principal'
    if title in NETWORK_TITLES:
        return 'network'
    if title not in EXCLUDED_CHIEFS and (
        re.search(r'\b(chief|superintendent)\b', title, re.I) or title == 'General Counsel'
    ):
        return 'district'
    return None


def crosswalk(manifest):
    by_unit = collections.defaultdict(set)
    evidence = {}
    for field, name in [('schoolCrosswalk', 'school-finance-2024.json'),
                        ('schoolCrosswalkHistorical', 'school-finance-2018.json')]:
        path = download(manifest[field], name)
        evidence[name] = hashlib.sha256(path.read_bytes()).hexdigest()
        for row in json.loads(path.read_text()):
            unit = identifier(row.get('finance_id', ''))
            if unit and unit != '0':
                by_unit[unit].add(identifier(row['school_id']))
    atlas = {s['id'] for s in json.loads((ROOT / 'public/data/atlas-schools.json').read_text())}
    conflicts = {k: sorted(v) for k, v in by_unit.items() if len(v) > 1}
    mapping = {unit: next(iter(ids)) for unit, ids in by_unit.items()
               if len(ids) == 1 and next(iter(ids)) in atlas}
    return mapping, conflicts, evidence


def read_snapshot(source, mapping):
    url = BASE + source['file']
    path = download(url, source['file'])
    sheet = xlrd.open_workbook(path).sheet_by_index(0)
    headers = sheet.row_values(0)
    required = ['Pos #', 'Dept ID', 'Department', 'FTE', 'Annual Salary',
                'FTE Annual Salary', 'Annual Benefit Cost', 'Job Title', 'Name']
    assert all(k in headers for k in required), headers
    schools, district, network, unmatched = collections.defaultdict(list), [], [], []
    vacancies, selected = 0, 0
    position_counts = collections.Counter()
    for i in range(1, sheet.nrows):
        raw = dict(zip(headers, sheet.row_values(i)))
        title = str(raw['Job Title']).strip()
        kind = category(title)
        if kind is None:
            continue
        selected += 1
        name = ' '.join(str(raw['Name']).split())
        if not name or name.lower() in {'vacant', 'vacancy', 'vacant position'}:
            vacancies += 1
            continue
        record = {
            'sourceRow': i + 1, 'position': identifier(raw['Pos #']), 'departmentId': identifier(raw['Dept ID']),
            'department': str(raw['Department']).strip(), 'title': title, 'name': name,
            'fte': amount(raw['FTE']), 'salary': amount(raw['Annual Salary']),
            'fteSalary': amount(raw['FTE Annual Salary']), 'benefits': amount(raw['Annual Benefit Cost']),
        }
        position_counts[record['position']] += 1
        if kind == 'principal':
            school = mapping.get(record['departmentId'])
            if school:
                schools[school].append(record)
            else:
                unmatched.append(record)
        elif kind == 'network':
            network.append(record)
        else:
            district.append(record)
    order = lambda r: (r['title'] != 'Chief Executive Officer', r['title'], r['department'], r['name'])
    for rows in list(schools.values()) + [district, network, unmatched]:
        rows.sort(key=order)
    result = {'date': source['date'], 'url': url, 'schools': dict(sorted(schools.items())),
              'district': district, 'network': network, 'unmatchedPrincipals': unmatched}
    audit = {'sourceRows': sheet.nrows - 1, 'selectedPositions': selected,
             'excludedVacancies': vacancies, 'matchedPrincipalPositions': sum(map(len, schools.values())),
             'multiplePersonPositions': {k: v for k, v in position_counts.items() if v > 1},
             'unmatchedPrincipals': unmatched, 'districtPositions': len(district),
             'networkPositions': len(network), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}
    assert selected == vacancies + audit['matchedPrincipalPositions'] + len(unmatched) + len(district) + len(network)
    print(source['year'], 'principal positions:', audit['matchedPrincipalPositions'],
          'district:', len(district), 'network:', len(network), 'unmatched:', len(unmatched), flush=True)
    return source['year'], result, audit


if __name__ == '__main__':
    manifest = json.loads((META / 'sources.json').read_text())
    mapping, conflicts, crosswalk_hashes = crosswalk(manifest)
    snapshots, audits = {}, {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for year, snapshot, audit in pool.map(lambda s: read_snapshot(s, mapping), manifest['snapshots']):
            snapshots[str(year)], audits[str(year)] = snapshot, audit
    data = {'source': manifest['rosterIndex'],
            'crosswalkSource': 'https://data.cityofchicago.org/Education/Chicago-Public-Schools-School-Profile-Information-/3dhs-m3w4',
            'years': sorted(map(int, snapshots)), 'snapshots': snapshots}
    (ROOT / 'public/data/cps-leadership-pay.json').write_text(json.dumps(data, separators=(',', ':')) + '\n')
    audit = {'schoolMapping': 'Exact finance ID to school ID; ambiguous units excluded; no name matching.',
             'crosswalkHashes': crosswalk_hashes, 'ambiguousFinanceUnits': conflicts,
             'roleDefinition': {'principals': sorted(PRINCIPAL_TITLES),
                 'district': 'Chief and superintendent titles plus General Counsel; network titles grouped separately.',
                 'excludedChiefTitles': sorted(EXCLUDED_CHIEFS), 'network': sorted(NETWORK_TITLES)},
             'snapshots': audits}
    (META / 'validation.json').write_text(json.dumps(audit, indent=2) + '\n')
