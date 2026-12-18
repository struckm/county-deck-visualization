import {readFileSync} from 'node:fs';
import {afterEach, expect, it, vi} from 'vitest';
import {loadAtlas} from './loadAtlas';

afterEach(() => vi.unstubAllGlobals());

it('joins county measures by GEOID and preserves school coverage', async () => {
  vi.stubGlobal('fetch', async (path: string) =>
    new Response(readFileSync(new URL('../../public' + path, import.meta.url), 'utf8')),
  );
  const {counties, schools, meta} = await loadAtlas();
  expect(meta).toHaveLength(6);
  expect(counties.find(c => c.properties.GEOID === '17031')?.properties.v[0]).toBe(5182617);
  expect(new Set(schools.map((s: {id:string}) => s.id)).size).toBe(645);
  expect(schools.filter((s: {ros?: boolean}) => s.ros)).toHaveLength(6);
  const raby = schools.find((s: {id:string}) => s.id === '610334');
  expect(Number(raby.cost[8])).toBeCloseTo(73292.53);
  expect(raby.tests[8][0]).toBe('Suppressed');
});
