import {expect, it, vi} from 'vitest';
import collector, {handleDashboard, historical, historyRange} from './index';

const env = {
  GA_PROPERTY_ID: '123', GA_CLIENT_EMAIL: '', GA_PRIVATE_KEY: '',
  DASHBOARD_TOKEN: 'view', ON_DEMAND_TOKEN: 'mail', REPORT_GENERATOR: {fetch: vi.fn()},
};
const request = (key: string) => new Request('https://example.org/realtime', {
  headers: {authorization: 'Bearer ' + key},
});

it('keeps dashboard and email authorization separate and fails closed', async () => {
  const read = vi.fn();
  expect((await handleDashboard(request('mail'), env, read)).status).toBe(401);
  expect((await handleDashboard(request('view'), {...env, DASHBOARD_TOKEN: undefined}, read)).status).toBe(401);
  expect(read).not.toHaveBeenCalled();
  expect((await collector.fetch(new Request('https://example.org/generate', {
    method: 'POST', headers: {authorization: 'Bearer view'},
  }),env)).status).toBe(401);
});
it('returns uncached data without sending a report and hides upstream errors', async () => {
  const r = await handleDashboard(request('view'), env, vi.fn().mockResolvedValue({total:{activeUsers:3}}));
  expect(await r.json()).toEqual({total:{activeUsers:3}});
  expect(r.headers.get('cache-control')).toContain('no-store');
  const failed = await handleDashboard(request('view'), env, async () => { throw Error('private'); });
  expect(failed.status).toBe(502);
  expect(await failed.text()).not.toContain('private');
  expect(env.REPORT_GENERATOR.fetch).not.toHaveBeenCalled();
});

const range = (start: string, end: string) =>
  historyRange(new URLSearchParams({start, end}), Date.parse('2026-03-11T02:00:00Z'));

it('uses inclusive Chicago calendar dates and equal comparisons through DST', () => {
  expect(range('2026-03-04','2026-03-10')).toMatchObject({
    days: 7, previousStart: '2026-02-25', previousEnd: '2026-03-03', partial: true,
  });
  expect(range('2026-03-11','2026-03-11')).toBeNull();
  expect(range('2025-02-29','2025-03-01')).toBeNull();
  expect(range('2025-01-02','2025-01-01')).toBeNull();
  expect(range('2024-01-01','2025-01-01')).toBeNull();
});

it('denies history before querying Analytics and validates dates', async () => {
  const read = vi.fn();
  const url = 'https://example.org/history?start=2025-03-01&end=2025-03-02';
  expect((await handleDashboard(new Request(url),env,undefined,read)).status).toBe(401);
  const headers = {authorization:'Bearer view'};
  expect((await handleDashboard(new Request('https://example.org/history',{headers}),env,undefined,read)).status).toBe(400);
  expect(read).not.toHaveBeenCalled();
  read.mockResolvedValue({total:{}});
  const r = await handleDashboard(new Request(url,{headers}),env,undefined,read);
  expect(r.headers.get('cache-control')).toContain('no-store');
  expect(read).toHaveBeenCalledOnce();
});

it('batches historical reports and keeps distinct totals separate from time buckets', async () => {
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const {requests} = JSON.parse(String(init.body));
    expect(requests.length).toBeLessThanOrEqual(5);
    const reports = requests.map((q: {dimensions:{name:string}[]}) => {
      const dim=q.dimensions[0]?.name;
      if (!dim) return {
        dimensionHeaders:[{name:'dateRange'}],
        metricHeaders:[{name:'activeUsers'},{name:'userEngagementDuration'}],
        rows:[{dimensionValues:[{value:'current'}],metricValues:[{value:'3'},{value:'180'}]}],
      };
      if (dim==='newVsReturning') return {
        dimensionHeaders:[{name:'newVsReturning'},{name:'dateRange'}],
        metricHeaders:[{name:'totalUsers'}],
        rows:[{dimensionValues:[{value:'returning'},{value:'previous'}],metricValues:[{value:'2'}]}],
      };
      return {};
    });
    return Response.json({reports});
  });
  vi.stubGlobal('fetch',fetchMock);
  try {
    const result=await historical(env,range('2025-01-01','2025-01-01')!, async ()=>'fake');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.total.engagement).toBe(60);
    expect(result.previous.returning).toBe(2);
    expect(result.previous.engagement).toBe(0);
    expect(result.trend).toEqual([]);
  } finally { vi.unstubAllGlobals(); }
});
