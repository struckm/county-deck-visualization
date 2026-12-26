"""Import individual/position pay records; never import averages.
Requires pandas/openpyxl. Run with --raw-dir and --california-dir for cached sources.
California GCC ZIPs must be downloaded from its public Downloads page.
"""
import argparse
import collections
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import re
import unicodedata
import zipfile

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
STATES = {'ny':'New York','ca':'California','fl':'Florida','tx':'Texas'}

def norm(value):
    text = unicodedata.normalize('NFKD', str(value)).encode('ascii','ignore').decode().upper()
    return re.sub(r'[^A-Z0-9]', '', re.sub(r'\b(SCHOOL DISTRICT|COUNTY)\b', '', text))

def school_norm(value):
    text = unicodedata.normalize('NFKD', str(value)).encode('ascii','ignore').decode().upper()
    return re.sub(r'[^A-Z0-9]', '', text)

def amount(value, zero_missing=False):
    if value is None or pd.isna(value) or str(value).strip() in {'','-','.','*','**','NA','N/A','No Data Returned','UNAVAILABLE'}:
        return None
    n = float(str(value).replace(',','').replace('$',''))
    assert math.isfinite(n), value
    return None if zero_missing and n == 0 else n

def role(title):
    p = str(title).upper()
    if 'PRINCIPAL' in p:
        if re.search(r'ASSIST|ASST|VICE|CLERK|SECRETAR|ANALYST|ACCOUNT|ENGINEER|ATTORNEY|ARCHITECT|SOFTWARE',p):
            return None
        return 'principals'
    if re.search(r'SUPERINTENDENT|\bSUPT\b|CHANCELLOR|\bCHIEF\b|EXECUTIVE DIRECTOR|GENERAL COUNSEL',p):
        if re.search(r'CUSTOD|MAINTENANCE|CLERK|CHIEF INVESTIGATOR',p): return None
        return 'leaders'
    return None

def make(state, leas, schools):
    return {'state':state.upper(),'stateName':STATES[state],'years':[], 'sources':{}, 'districts':{},
            'schoolDistricts':{}, 'coverageNote':'Individual records and single-position disclosures only; no averages or estimated benefits.'}

def district(data,key,name,leas=None):
    return data['districts'].setdefault(key,{'name':name,'leas':leas or [],'history':{}})

def add(data,key,name,year,kind,record,leas=None):
    d=district(data,key,name,leas)
    d['history'].setdefault(str(year),{'principals':[],'leaders':[]})[kind].append(record)
    if year not in data['years']:data['years'].append(year)

def read_csv_report(path):
    lines=path.read_text(encoding='utf-8-sig').splitlines()
    i=next(i for i,line in enumerate(lines) if 'District Name' in line)
    return list(csv.DictReader(lines[i:],skipinitialspace=True)),i+2

def run(raw,california):
    schools={s:json.loads((ROOT/f'public/data/atlas-{s}.json').read_text()) for s in STATES}
    leas={s:json.loads((raw/f'{s}-leas.json').read_text()) for s in STATES}
    data={s:make(s,leas[s],schools[s]) for s in STATES}
    audit={'policy':'Individual records only. No averages, salary schedules, inferred benefits, fuzzy school matches or imputed salaries.', 'files':{},'counts':{},'mapping':{}}
    def evidence(path,url):
        audit['files'][path.name]={'url':url,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
    by_state={};federal={}
    for state in STATES:
        by_state[state]=collections.defaultdict(list)
        federal[state]={r['leaid']:r for r in leas[state]}
        for r in leas[state]:
            state_id=str(r.get('state_leaid') or '').split('-')[-1]
            if state=='ny':state_id=state_id[:6]
            by_state[state][state_id].append(r['leaid'])
        for page in raw.glob(f'{state}-lea-*.json'):
            evidence(page,f'https://educationdata.urban.org/api/v1/school-districts/ccd/directory/2024/?fips='+{'ny':'36','ca':'6','fl':'12','tx':'48'}[state]+'&per_page=1000')
    # NYSED single-position budget disclosures, not staff salary averages.
    ny_urls=json.loads((raw/'ny-sources.json').read_text())
    for year,url in ny_urls.items():
        y=int(year);path=raw/f'ny-{y}.xlsx';evidence(path,url)
        frame=pd.read_excel(path,header=1);frame.columns=[str(v).strip() for v in frame.columns]
        source=f'ny-admin-{y}'
        data['ny']['sources'][source]={'year':y,'label':'NYSED School Administrator Salary Disclosure','url':url,
            'period':f'{y}–{str(y+1)[-2:]} school-year budget', 'notes':'Budgeted position amounts, not actual earnings. Employee names are not published. Other compensation is separate. Coverage of other administrators is subject to an annual salary threshold; Big Five city districts and BOCES are not covered.'}
        for i,row in frame.iterrows():
            title=row.get('TITLE');kind=role(title)
            if pd.isna(title) or not kind:continue
            code=str(row.get('BEDS CODE',row.get('CODE'))).strip()
            code=code.split('.')[0].zfill(6)
            if not code.isdigit():continue
            ids=by_state['ny'].get(code,[]);key='NY'+code
            name=str(row['DISTRICT NAME']).strip()
            record={'source':source,'sourceRow':i+3,'name':None,'title':str(title).strip(),
                    'department':name,'pay':amount(row.get('SALARY')),'benefits':amount(row.get('BENEFITS')),
                    'other':amount(row.get('OTHER')),'payLabel':'Budgeted salary','benefitLabel':'Budgeted benefits','schoolId':None}
            if record['pay'] is None:continue
            add(data['ny'],key,name,y,kind,record,ids)
    # NYC published people: annual base rate only; benefits are not in the source.
    path=raw/'nyc-payroll.json'
    if path.exists():
        evidence(path,'https://data.cityofnewyork.us/resource/k397-673e.json')
        ids=[r['leaid'] for r in leas['ny'] if re.search(r'NEW YORK CITY|NYC GEOG|NYC SPECIAL',r['lea_name'],re.I)]
        for i,row in enumerate(json.loads(path.read_text())):
            agency=row.get('agency_name','').upper();title=row.get('title_description','')
            if not (agency.startswith('DEPT OF ED') or 'BOARD OF ED' in agency or 'DEPARTMENT OF EDUCATION' in agency):continue
            kind=role(title)
            if not kind or row.get('pay_basis','').lower()!='per annum':continue
            if kind=='principals' and title!='PRINCIPAL':continue
            y=int(row['fiscal_year']);source=f'nyc-{y}'
            data['ny']['sources'][source]={'year':y,'label':'NYC Office of Payroll Administration','url':'https://data.cityofnewyork.us/City-Government/Citywide-Payroll-Data-Fiscal-Year-/k397-673e',
                'period':f'Fiscal year ended June 30, {y}','notes':'Annual base salary rate, not gross earnings. Benefits are not published in this payroll dataset. The source does not identify school assignments; records are grouped citywide.'}
            person=', '.join(filter(None,[row.get('last_name'), ' '.join(filter(None,[row.get('first_name'),row.get('mid_init')]))]))
            record={'source':source,'sourceRow':i+1,'name':person or None,'title':title,'department':agency,
                    'pay':amount(row.get('base_salary')),'benefits':None,'payLabel':'Annual base rate','benefitLabel':'Benefits',
                    'status':row.get('leave_status_as_of_june_30'),'schoolId':None}
            add(data['ny'],'NYC','New York City schools (citywide payroll)',y,kind,record,ids)
    # Texas named superintendents. Staff salary averages are deliberately not used.
    for y in range(2018,2026):
        path=raw/f'tx-supt-{y}.csv';rows,first=read_csv_report(path)
        url='https://rptsvr1.tea.texas.gov/adhocrpt/adpea.html';evidence(path,url);source=f'tx-supt-{y}'
        data['tx']['sources'][source]={'year':y,'label':'TEA Superintendent Salary Report','url':url,'period':f'{y}–{str(y+1)[-2:]} fall snapshot',
            'notes':'Scheduled base pay; may be budgeted if not known at the fall snapshot. Zero reported base pay means not submitted and is shown as missing. Benefits are not reported. Supplemental pay and full-time-equivalent pay are not benefits.'}
        for i,row in enumerate(rows):
            row={str(k).strip():v for k,v in row.items() if k is not None}
            code=str(row.get('District','')).strip().zfill(6)
            if not code.isdigit():continue
            name=row['District Name'].strip();person=row.get('Superintendent','').strip()
            if not person or person.upper() in {'VACANT','VACANCY','UNKNOWN','NOT REPORTED'}:continue
            ids=by_state['tx'].get(code,[]);key='TX'+code
            record={'source':source,'sourceRow':first+i,'name':person,'title':'Superintendent','department':name,
                    'pay':amount(row.get('Base Pay'),True),'benefits':None,'payLabel':'Scheduled base pay','benefitLabel':'Benefits',
                    'fte':amount(row.get('FTE')),'schoolId':None}
            if row.get('Total Pay') is not None:record['extra']={'label':'Base + supplemental pay','value':amount(row['Total Pay'],True)}
            elif row.get('FTE Pay') is not None:record['extra']={'label':'Full-time-equivalent pay','value':amount(row['FTE Pay'],True)}
            add(data['tx'],key,name,y,'leaders',record,ids)
    # California has anonymous individual employee/position records, never averages.
    ca_leas=collections.defaultdict(list)
    for r in leas['ca']:
        ca_leas[(norm(r['lea_name']),norm(r.get('county_name','')))].append(r['leaid'])
    for y in [2024,2025]:
        path=california/f'{y}_K12Education.zip';url=f'https://gcc.sco.ca.gov/RawExport/{y}_K12Education.zip';evidence(path,url)
        source=f'ca-gcc-{y}'
        data['ca']['sources'][source]={'year':y,'label':'California State Controller — K–12 individual positions','url':url,'period':f'{y} calendar year',
            'notes':'Individual employee rows; names are not published. Reported wages include other pay and may cover part-year service. Benefit contributions include retirement and health and may include pension unfunded liabilities. K–12 reporting is voluntary; missing employers/years are not zero.'}
        with zipfile.ZipFile(path) as archive:
            reader=csv.DictReader(io.TextIOWrapper(archive.open(archive.namelist()[0]),encoding='cp1252'))
            for i,row in enumerate(reader):
                kind=role(row['Position'])
                if not kind:continue
                name=row['EmployerName'].strip();county=row['EmployerCounty'].strip()
                ids=ca_leas.get((norm(name),norm(county)),[])
                # Retain an unmatched employer for browsing without attaching it to a school.
                key='CA'+hashlib.sha256((name+'|'+county).encode()).hexdigest()[:12]
                d=district(data['ca'],key,name + (' · '+county if county else ''),ids if len(ids)==1 else [])
                record={'source':source,'sourceRow':i+2,'name':None,'title':row['Position'],'department':row['DepartmentOrSubdivision'] or name,
                        'pay':amount(row['TotalWages']),'benefits':amount(row['TotalRetirementAndHealthContribution']),
                        'payLabel':'Reported wages','benefitLabel':'Retirement + health','schoolId':None,
                        'includesUnfundedLiability':row['IncludesUnfundedLiability']=='True'}
                add(data['ca'],key,d['name'],y,kind,record,d['leas'])
    # Florida is intentionally an explicit gap: statewide salary reports contain averages.
    data['fl']['coverageNote']='No individual Florida payroll records have been imported in this release. The reviewed statewide FDOE files publish district averages, which are excluded. No salaries or benefits have been estimated.'
    data['fl']['sources']['fl-coverage']={'label':'FDOE staff reports (averages excluded)','url':'https://www.fldoe.org/accountability/data-sys/edu-info-accountability-services/pk-12-public-school-data-pubs-reports/staff.stml','period':'Coverage information','notes':data['fl']['coverageNote']}
    for r in leas['fl']:
        district(data['fl'],'FL'+r['leaid'],r['lea_name'],[r['leaid']])
    # Attach schools by exact federal LEA ID. Conflicting source districts are not guessed.
    for state,db in data.items():
        candidates=collections.defaultdict(set)
        for key,d in db['districts'].items():
            for lea in d['leas']:candidates[lea].add(key)
        audit['mapping'][state]={'ambiguousFederalDistricts':{lea:sorted(keys) for lea,keys in candidates.items() if len(keys)>1}}
        for school in schools[state]:
            lea=school['id'][1:8];matches=candidates.get(lea,set())
            if len(matches)==1:db['schoolDistricts'][school['id']]=next(iter(matches))
        # Only an exact full school name within the matched district can assign a position.
        names=collections.defaultdict(list)
        for school in schools[state]:
            key=db['schoolDistricts'].get(school['id'])
            if key:names[(key,school_norm(school['n']))].append(school['id'])
        matched_records=0
        for key,d in db['districts'].items():
            for year,h in d['history'].items():
                for r in h['principals']:
                    name=r['department'] if state=='ca' else re.sub(r'^PRINCIPAL\s*[-,:]?\s*','',r['title'],flags=re.I) if state=='ny' and r['source'].startswith('ny-admin') else ''
                    possible=names.get((key,school_norm(name)),[]) if name else []
                    if len(possible)==1:r['schoolId']=possible[0];matched_records+=1
        db['years'].sort()
        for d in db['districts'].values():
            for h in d['history'].values():
                for records in h.values():records.sort(key=lambda r:(r['title'],r.get('name') or '',r['source'],r['sourceRow']))
        (ROOT/f'public/data/leadership-pay-{state}.json').write_text(json.dumps(db,separators=(',',':'),allow_nan=False)+'\n')
        audit['counts'][state]={'years':db['years'],'districts':len(db['districts']),'matchedSchools':len(db['schoolDistricts']),
            'principals':sum(len(h['principals']) for d in db['districts'].values() for h in d['history'].values()),
            'leaders':sum(len(h['leaders']) for d in db['districts'].values() for h in d['history'].values()),'exactSchoolRecords':matched_records}
        print(state,audit['counts'][state],flush=True)
    (ROOT/'data/state-leadership-pay/validation.json').write_text(json.dumps(audit,indent=2)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--raw-dir',type=Path,required=True);p.add_argument('--california-dir',type=Path,required=True);a=p.parse_args();run(a.raw_dir,a.california_dir)
