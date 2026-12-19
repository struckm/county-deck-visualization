import {expect, it, vi} from 'vitest';
import collector, {handleDashboard} from './index';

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
