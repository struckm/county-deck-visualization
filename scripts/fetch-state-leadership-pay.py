"""Fetch public pay sources and NCES district-ID crosswalks into a cache.
California archives require a normal browser download from the manifest URLs.
"""
import argparse
import concurrent.futures
import json
from pathlib import Path
import subprocess
import tempfile
ROOT=Path(__file__).resolve().parents[1]
MANIFEST=json.loads((ROOT/'data/state-leadership-pay/sources.json').read_text())
p=argparse.ArgumentParser();p.add_argument('--raw-dir',type=Path,default=Path(tempfile.gettempdir())/'atlellan-state-pay');a=p.parse_args();a.raw_dir.mkdir(exist_ok=True,parents=True)

def get(url,name):
    path=a.raw_dir/name
    if not path.exists():
        pending=path.with_suffix(path.suffix+'.download')
        subprocess.run(['curl','-fsSL','--retry','2','--max-time','90',url,'-o',str(pending)],check=True)
        pending.replace(path)
    return path

def directory(state,url):
    page=1;rows=[]
    while url:
        data=json.loads(get(url,f'{state}-lea-{page}.json').read_text())
        rows.extend(data['results']);url=data['next'];page+=1
    (a.raw_dir/f'{state}-leas.json').write_text(json.dumps(rows))

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    jobs=[pool.submit(get,url,f'ny-{y}.xlsx') for y,url in MANIFEST['ny'].items()]
    jobs += [pool.submit(get,url,f'tx-supt-{y}.csv') for y,url in MANIFEST['tx'].items()]
    jobs += [pool.submit(get,MANIFEST['nycPayroll'],'nyc-payroll.json')]
    jobs += [pool.submit(directory,state,url) for state,url in MANIFEST['directory'].items()]
    for job in concurrent.futures.as_completed(jobs):job.result()
(a.raw_dir/'ny-sources.json').write_text(json.dumps(MANIFEST['ny']))
print('Cached public sources in',a.raw_dir)
print('Download California ZIPs from https://gcc.sco.ca.gov/Reports/RawExport.aspx before building.')
