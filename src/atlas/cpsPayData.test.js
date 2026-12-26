import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
const data = JSON.parse(readFileSync('public/data/cps-leadership-pay.json','utf8'));
const audit = JSON.parse(readFileSync('data/cps-leadership-pay/validation.json','utf8'));
const manifest = JSON.parse(readFileSync('data/cps-leadership-pay/sources.json','utf8'));
const schools = new Set(JSON.parse(readFileSync('public/data/atlas-schools.json','utf8')).map(s=>s.id));

it('matches verified official principal and CEO salaries and benefits across years', () => {
  const latest = data.snapshots[2026], older = data.snapshots[2017];
  expect(latest.schools['610177'][0]).toMatchObject({departmentId:'29281',name:'Bush, Rhea R',
    salary:192847,benefits:53091,sourceRow:715});
  expect(older.schools['610177'][0]).toMatchObject({name:'Clark, Deborah M',salary:165201,benefits:46937});
  expect(latest.district.find(r=>r.title==='Chief Executive Officer')).toMatchObject({
    name:'King, Macquline S',salary:380000,benefits:87151,sourceRow:37630});
  expect(older.district.find(r=>r.title==='Chief Executive Officer')).toMatchObject({
    name:'Claypool, Forrest E',salary:250000,benefits:63276});
  // Brighton Park district school and the similarly named charter must not be conflated.
  expect(latest.schools['400153']).toBeUndefined();
});

it('reconciles every selected source row and retains multiple people listed for one position', () => {
  expect(data.years).toEqual(Array.from({length:10},(_,i)=>2017+i));
  for (const source of manifest.snapshots) {
    const year = source.year, s = data.snapshots[year], a = audit.snapshots[year];
    expect(s.date).toBe(source.date);
    expect(s.url).toBe('https://www.cps.edu/globalassets/cps-pages/about-cps/finance/employee-position-files/'+source.file);
    const principals = Object.values(s.schools).flat();
    expect(principals.length).toBe(a.matchedPrincipalPositions);
    expect(principals.length).toBeGreaterThan(490);
    const all = [...principals,...s.district,...s.network,...s.unmatchedPrincipals];
    expect(all.length+a.excludedVacancies).toBe(a.selectedPositions);
    expect(new Set(all.map(r=>r.sourceRow)).size).toBe(all.length);
    for (const [position,count] of Object.entries(a.multiplePersonPositions))
      expect(all.filter(r=>r.position===position)).toHaveLength(count);
    for (const [id,rows] of Object.entries(s.schools)) {
      expect(schools.has(id)).toBe(true);
      for (const r of rows) {
        expect(['Principal','Interim Principal','Acting Principal']).toContain(r.title);
        expect(audit.ambiguousFinanceUnits).not.toHaveProperty(r.departmentId);
      }
    }
    for (const r of all) {
      expect(r.name.trim()).not.toBe('');
      for (const field of ['salary','fteSalary','benefits','fte'])
        expect(r[field] === null || Number.isFinite(r[field]) && r[field] >= 0).toBe(true);
    }
    expect(s.district.some(r=>r.title==='Chief Executive Officer')).toBe(true);
    expect(s.network.every(r=>['Chief of Schools','Deputy Chief of Schools'].includes(r.title))).toBe(true);
  }
});
