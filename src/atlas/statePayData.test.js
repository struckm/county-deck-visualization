import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
const read=state=>JSON.parse(readFileSync(`public/data/leadership-pay-${state}.json`,'utf8'));
it('preserves reviewed Texas superintendent pay and leaves benefits missing',()=>{
 const d=read('tx'),key=d.schoolDistricts.N480000101146;
 expect(key).toBe('TX054901');
 expect(d.districts[key].history[2025].leaders[0]).toMatchObject({name:'RODRIGUEZ, DAVID JOHN',pay:134533,benefits:null,extra:{label:'Base + supplemental pay',value:135733}});
 expect(d.districts[key].history[2018].leaders[0]).toMatchObject({name:'MASON, SHAWN W',pay:128000,benefits:null});
 expect(Object.values(d.districts).every(v=>Object.values(v.history).every(h=>h.principals.length===0))).toBe(true);
});
it('preserves individual California reported wages and benefit contributions without inventing names',()=>{
 const d=read('ca');const record=Object.values(d.districts).flatMap(v=>v.history[2024]?.principals||[]).find(r=>r.schoolId==='N060285000209');
 expect(record).toMatchObject({name:null,pay:192863,benefits:50597,sourceRow:7730,department:'Belshaw Elementary'});
 expect(d.years).toEqual([2024,2025]);
});
it('preserves NY single-position budgets and NYC named payroll as different reporting bases',()=>{
 const d=read('ny');const albany=d.districts.NY010100;
 expect(albany.history[2026].leaders.find(r=>r.title==='Superintendent of Schools')).toMatchObject({name:null,pay:260400,benefits:75600});
 expect(d.districts.NYC.history[2018].leaders.some(r=>r.name)).toBe(true);
 expect(d.districts.NYC.history[2018].principals.every(r=>r.benefits===null && r.schoolId===null)).toBe(true);
 expect(d.sources['ny-admin-2026'].period).toContain('budget');expect(d.sources['nyc-2025'].period).toContain('Fiscal year');
});
it('contains no Florida averages or inferred benefits and keeps records traceable to their sources',()=>{
 for(const state of ['ny','ca','fl','tx']){
  const d=read(state);const ids=new Set(JSON.parse(readFileSync(`public/data/atlas-${state}.json`,'utf8')).map(s=>s.id));
  if(state==='fl'){expect(d.years).toEqual([]);expect(Object.values(d.districts).every(v=>Object.keys(v.history).length===0)).toBe(true);}
  for(const [school,district] of Object.entries(d.schoolDistricts)){expect(ids.has(school)).toBe(true);expect(d.districts[district]).toBeDefined();}
  for(const v of Object.values(d.districts))for(const [year,h]of Object.entries(v.history))for(const records of Object.values(h))for(const r of records){
   expect(d.years).toContain(Number(year));expect(d.sources[r.source]).toBeDefined();expect(r.sourceRow).toBeGreaterThan(0);
   for(const k of ['pay','benefits'])expect(r[k]===null || Number.isFinite(r[k])).toBe(true);
   if(r.schoolId){expect(ids.has(r.schoolId)).toBe(true);expect(d.schoolDistricts[r.schoolId]).toBeDefined();}
   expect(r.title).not.toMatch(/average|median/i);
  }
 }
});
