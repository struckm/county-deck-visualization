import {expect, it, vi, afterEach} from 'vitest';
import {enrollmentTable, schoolEthnicityPanel, hydrateSchoolEthnicity, changeSchoolEthnicityYear} from './schoolEthnicity';

afterEach(() => vi.unstubAllGlobals());
it('uses the reported total and preserves suppressed, missing and zero values', () => {
  const html = enrollmentTable([60, -3, null, 0, 20, -1, -2, 0, 100],
    ['Hispanic', 'Black', 'White', 'Asian', 'Multiracial', 'Native', 'Pacific', 'Unknown']);
  expect(html).toContain('Hispanic</th><td>60</td><td>60.0%');
  expect(html).toContain('Black</th><td>Suppressed</td><td>—');
  expect(html).toContain('White</th><td>—</td><td>—');
  expect(html).toContain('Asian</th><td>0</td><td>0.0%');
  expect(html).toContain('<th>Total</th><td>100</td>');
  expect(enrollmentTable(null, [])).toContain('No NCES enrollment report');
  expect(enrollmentTable([10,0,0,0,0,0,0,0,20], ['Hispanic'])).toContain('do not sum');
});
it('does not render the additional panel for Illinois schools', () => {
  expect(schoolEthnicityPanel({id:'400153',county:'17031'},8)).toBe('');
  for (const county of ['06001','12001','36001','48001'])
    expect(schoolEthnicityPanel({id:'N123',county},7)).toContain('Race &amp; ethnicity');
});
it('loads historical data and changes the table independently by year', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    years:[2023,2024], groups:['Hispanic'], schools:{N123:{2023:[10,null,null,null,null,null,null,null,20],
      2024:[30,null,null,null,null,null,null,null,40]}},
  }))));
  const content = {}, table = {};
  const section = {dataset:{state:'ny',school:'N123',year:'2024'}, isConnected:true,
    querySelector: selector => selector === '.enrollment-content' ? content : table};
  await hydrateSchoolEthnicity({querySelector:()=>section});
  expect(content.innerHTML).toContain('value="2024" selected');
  expect(content.innerHTML).toContain('75.0%');
  await changeSchoolEthnicityYear({target:{matches:()=>true,closest:()=>section,value:'2023'}});
  expect(table.innerHTML).toContain('50.0%');
  expect(fetch).toHaveBeenCalledTimes(1);
});
