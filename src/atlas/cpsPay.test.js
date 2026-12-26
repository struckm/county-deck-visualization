import {afterEach, expect, it, vi} from 'vitest';
import {payPeople, paySnapshot, principalPayPanel, districtPayPanel} from './cpsPay';

const principal = {position:'1', name:'Example, Principal', title:'Principal',
  department:'Example School', fte:1, salary:192847, benefits:53091};
const snapshot = {date:'2026-09-30', url:'https://www.cps.edu/roster.xls',
  schools:{610177:[principal]}, district:[{...principal, name:'Example, CEO', title:'Chief Executive Officer'}],
  network:[], unmatchedPrincipals:[{...principal, name:'Unmatched, Principal'}]};

afterEach(() => vi.unstubAllGlobals());

it('shows salary and benefit cost separately, calculates their sum, and preserves missing values', () => {
  const html = payPeople([principal]);
  expect(html).toContain('$192,847');
  expect(html).toContain('$53,091');
  expect(html).toContain('$245,938');
  expect(payPeople([{...principal, benefits:null}])).toContain('Salary + benefits</dt><dd>—');
  expect(payPeople([{...principal, salary:0, benefits:0}])).toContain('Salary + benefits</dt><dd>$0');
  expect(payPeople([{...principal, name:'<img src=x onerror=alert(1)>'}])).not.toContain('<img');
  expect(payPeople([principal, {...principal, name:'Second, Person'}])).toContain('should not be added together');
});

it('keeps district records separate and does not guess a principal for an unmatched school', () => {
  expect(paySnapshot(snapshot, 'school', '610177')).toContain('Example, Principal');
  expect(paySnapshot(snapshot, 'school', '610177')).not.toContain('Example, CEO');
  expect(paySnapshot(snapshot, 'school', '400153')).toContain('No named principal record is matched');
  const district = paySnapshot(snapshot, 'district');
  expect(district).toContain('Example, CEO');
  expect(district).toContain('Unmatched, Principal');
  expect(district).toContain('Sep 30, 2026');
  expect(district).toContain('not actual annual earnings');
  expect(principalPayPanel({id:'610177',county:'17031'})).toContain('Principal salary year');
  expect(principalPayPanel({id:'N360000104498',county:'36043'})).toBe('');
  expect(principalPayPanel({id:'150162990123456',county:'17031'})).toBe('');
  expect(districtPayPanel()).toContain('CPS leadership salary year');
});

function section(view = 'school') {
  const select = {value:'', disabled:true, innerHTML:''};
  const content = {innerHTML:''};
  return {select, content, dataset:{payView:view,school:'610177'}, isConnected:true,
    querySelector: key => key === 'select' ? select : content};
}

it('loads once, defaults to the newest snapshot and changes only the selected section', async () => {
  vi.resetModules();
  const {hydrateCpsPay, changeCpsPayYear} = await import('./cpsPay');
  const older = {...snapshot, date:'2017-12-31', schools:{610177:[{...principal,salary:165201,benefits:46937}]}};
  const fetcher = vi.fn(async () => new Response(JSON.stringify({years:[2017,2026],snapshots:{2017:older,2026:snapshot}})));
  vi.stubGlobal('fetch',fetcher);
  const school = section(), district = section('district');
  await hydrateCpsPay({querySelectorAll:()=>[school,district]});
  expect(school.select.value).toBe('2026');
  expect(school.select.disabled).toBe(false);
  expect(school.content.innerHTML).toContain('$192,847');
  const districtHtml = district.content.innerHTML;
  await changeCpsPayYear({target:{matches:()=>true,value:'2017',closest:()=>school}});
  expect(school.content.innerHTML).toContain('$165,201');
  expect(school.content.innerHTML).toContain('Dec 31, 2017');
  expect(district.content.innerHTML).toBe(districtHtml);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('offers a retry after a failed fetch and ignores views removed while loading', async () => {
  vi.resetModules();
  const {hydrateCpsPay} = await import('./cpsPay');
  const fetcher = vi.fn().mockResolvedValueOnce(new Response('',{status:503}))
    .mockResolvedValue(new Response(JSON.stringify({years:[2026],snapshots:{2026:snapshot}})));
  vi.stubGlobal('fetch',fetcher);
  const first = section();
  await hydrateCpsPay({querySelectorAll:()=>[first]});
  expect(first.content.innerHTML).toContain('could not be loaded');
  expect(first.select.innerHTML).toContain('Unavailable');
  const removed = section(); removed.isConnected = false;
  const second = section();
  await hydrateCpsPay({querySelectorAll:()=>[removed,second]});
  expect(removed.content.innerHTML).toBe('');
  expect(second.content.innerHTML).toContain('$192,847');
  expect(fetcher).toHaveBeenCalledTimes(2);
});
