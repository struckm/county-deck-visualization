import {readFileSync} from 'node:fs';
import {afterEach, expect, it, vi} from 'vitest';
import {loadAtlas} from './loadAtlas';

afterEach(() => vi.unstubAllGlobals());

it('joins county measures by GEOID and preserves school coverage', async () => {
  vi.stubGlobal(
    'fetch',
    async (path: string) =>
      new Response(
        readFileSync(new URL('../../public' + path, import.meta.url), 'utf8'),
      ),
  );
  const {counties, schools: all, meta} = await loadAtlas();
  expect(new Set(all.map((s: {id: string}) => s.id)).size).toBe(all.length);
  const schools = all.filter((s: {county: string}) => s.county.startsWith('17'));
  for (const [state, prefix, count, countyCount, spending] of [
    ['CA', '06', 10303, 58, 9593],
    ['NY', '36', 4810, 62, 4735],
    ['FL', '12', 4186, 67, 3691],
    ['TX', '48', 9192, 253, 8871],
  ] as const) {
    const ids = new Set(counties.filter(c => c.properties.STUSPS === state)
      .map(c => c.properties.GEOID));
    const rows = all.filter((s: {county: string}) => s.county.startsWith(prefix));
    expect(rows).toHaveLength(count);
    expect(new Set(rows.map((s: {county: string}) => s.county)).size).toBe(countyCount);
    expect(rows.filter((s: {cost: unknown[]}) => Number(s.cost[7]) > 0)).toHaveLength(spending);
    expect(rows.every((s: {county: string; tests: unknown[][]; p: number[]}) =>
      ids.has(s.county) && s.p.every(Number.isFinite) &&
      s.tests[2].every(t => t === '') && s.tests.every(r => r.length === 3 &&
        r.every(t => t === '' || t === 'Suppressed' ||
          (typeof t === 'number' && t >= 0 && t <= 100))))).toBe(true);
  }
  expect(meta).toHaveLength(6);
  expect(
    counties.find((c) => c.properties.GEOID === '17031')?.properties.v[0],
  ).toBe(5182617);
  expect(new Set(schools.map((s: {id: string}) => s.id)).size).toBe(4536);
  expect(new Set(schools.map((s: {county: string}) => s.county)).size).toBe(
    102,
  );
  expect(schools.filter((s: {report: boolean}) => s.report)).toHaveLength(3828);
  expect(
    schools.filter((s: {cost: unknown[]}) => s.cost[8] !== ''),
  ).toHaveLength(3819);
  const validCounties = new Set(
    counties
      .filter((c) => c.properties.STUSPS === 'IL')
      .map((c) => c.properties.GEOID),
  );
  expect(
    schools.every(
      (s: {county: string; p: number[]}) =>
        validCounties.has(s.county) &&
        s.p[0] > 36.94 &&
        s.p[0] < 42.53 &&
        s.p[1] > -91.6 &&
        s.p[1] < -87.45,
    ),
  ).toBe(true);
  const cayuga = all.find((s: {id: string}) => s.id === 'N481320000821');
  expect(cayuga.en[7]).toBe(190);
  expect(cayuga.cost[7]).toBeCloseTo(2327755 / 190);
  expect(cayuga.tests[7]).toEqual([77, 65, 79]);
  const naperville = schools.find(
    (s: {n: string}) => s.n === 'Naperville Central High School',
  );
  expect(naperville.tests[8]).toEqual([83, 72.5, 76.3]);
  expect(naperville.en[8]).toBe(2505);
  expect(naperville.tests[2]).toEqual(['—', '—', '—']);
  expect(schools.filter((s: {ros?: boolean}) => s.ros)).toHaveLength(6);
  const raby = schools.find((s: {id: string}) => s.id === '610334');
  expect(Number(raby.cost[8])).toBeCloseTo(73292.53);
  expect(raby.tests[8][0]).toBe('Suppressed');
});
