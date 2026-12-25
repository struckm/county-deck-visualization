import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';

for (const state of ['ny','ca','fl','tx']) {
  it(`${state} enrollment records match atlas NCES IDs and valid counts`, () => {
    const schools = JSON.parse(readFileSync(`public/data/atlas-${state}.json`, 'utf8'));
    const data = JSON.parse(readFileSync(`public/data/school-ethnicity-${state}.json`, 'utf8'));
    const ids = new Set(schools.map(s => s.id));
    expect(Object.keys(data.schools).length).toBeGreaterThan(schools.length * .9);
    expect(data.groups).toHaveLength(8);
    expect(data.years).toEqual([2018,2019,2020,2021,2022,2023,2024,2025]);
    const reported = schools.filter(s => typeof s.en[7] === 'number' && s.en[7] >= 0);
    const matches = reported.filter(s => data.schools[s.id]?.[2024]?.[8] === s.en[7]);
    expect(matches.length).toBeGreaterThan(reported.length * .99);
    let historical = 0;
    for (const [id, history] of Object.entries(data.schools)) {
      expect(ids.has(id)).toBe(true);
      if (Object.keys(history).length > 1) historical++;
      for (const [year, row] of Object.entries(history)) {
        expect(data.years).toContain(Number(year));
        expect(row).toHaveLength(9);
        expect(row.every(v => v == null || Number.isInteger(v) && v >= -3)).toBe(true);
        // Preserve the source's reported total even when categories disagree.
      }
    }
    expect(historical).toBeGreaterThan(schools.length * .8);
  });
}
