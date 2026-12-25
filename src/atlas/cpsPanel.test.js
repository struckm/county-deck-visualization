import {expect, it} from 'vitest';
import {cpsPanel, changeCpsYear} from './cpsPanel';
import counts from './cpsCounts.json';
import {readFileSync} from 'node:fs';

it('matches CPS IDs and enrollment totals for each available year', () => {
  const schools = JSON.parse(readFileSync('public/data/atlas-schools.json', 'utf8'));
  const cps = schools.filter(s => s.id.length === 6);
  expect(cps.length).toEqual(639);
  for (const school of cps) {
    counts[school.id].forEach((row, i) => {
      if (row) expect(row.reduce((a,b) => a + (b ?? 0), 0)).toBe(+school.en[i]);
    });
  }
});
it('renders a selected school and allows a different enrollment year', () => {
  expect(cpsPanel('400153',8)).toContain('<td>445</td>');
  expect(cpsPanel('400153',7)).toContain('<td>466</td>');
  expect(cpsPanel('010010010260001',8)).toBe('');
  const table = {};
  changeCpsYear({target:{value:'9',matches:()=>true,closest:()=>({
    dataset:{school:'400153'},querySelector:()=>table,
  })}});
  expect(table.innerHTML).toContain('<td>391</td>');
  expect(table.innerHTML).toContain('Black / African American</th><td>4</td><td>1.0%');
});
