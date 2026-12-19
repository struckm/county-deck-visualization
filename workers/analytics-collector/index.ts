import {dashboard} from './dashboard';
import type {
  AnalyticsRow,
  AnalyticsSection,
  DailyAnalyticsData,
  ReportDelivery,
} from '../shared/types';

interface ServiceBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface Env {
  DASHBOARD_TOKEN?: string;
  GA_PROPERTY_ID: string;
  GA_CLIENT_EMAIL: string;
  GA_PRIVATE_KEY: string;
  ON_DEMAND_TOKEN: string;
  REPORT_GENERATOR: ServiceBinding;
}

interface ScheduledController {
  scheduledTime: number;
}

interface GaValue {
  value?: string;
}

interface GaReportResponse {
  dimensionHeaders?: Array<{name?: string}>;
  metricHeaders?: Array<{name?: string}>;
  rows?: Array<{
    dimensionValues?: GaValue[];
    metricValues?: GaValue[];
  }>;
  propertyQuota?: unknown;
}

interface ReportQuery {
  title: string;
  dimensions: string[];
  metrics: string[];
  eventName?: string;
  optional?: boolean;
  limit?: number;
}

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ANALYTICS_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const REPORT_TIME_ZONE = 'America/Chicago';

const REPORT_QUERIES: ReportQuery[] = [
  {
    title: 'Events',
    dimensions: ['eventName'],
    metrics: ['eventCount', 'totalUsers'],
  },
  {
    title: 'County selections',
    dimensions: [
      'customEvent:county_name',
      'customEvent:state_code',
      'customEvent:county_geoid',
      'customEvent:metric_id',
    ],
    metrics: ['eventCount', 'totalUsers'],
    eventName: 'county_select',
    optional: true,
  },
  {
    title: 'Metric selections',
    dimensions: ['customEvent:metric_id', 'customEvent:metric_label'],
    metrics: ['eventCount', 'totalUsers'],
    eventName: 'metric_select',
    optional: true,
  },
  {
    title: 'Contact clicks',
    dimensions: ['customEvent:contact_method'],
    metrics: ['eventCount', 'totalUsers'],
    eventName: 'contact_click',
    optional: true,
  },
  {
    title: 'Pages',
    dimensions: ['pageTitle', 'pagePath'],
    metrics: ['screenPageViews', 'totalUsers'],
  },
  {
    title: 'Traffic acquisition',
    dimensions: ['sessionSource', 'sessionMedium'],
    metrics: ['sessions', 'totalUsers'],
  },
  {
    title: 'Devices',
    dimensions: ['deviceCategory'],
    metrics: ['sessions', 'totalUsers'],
  },
  {
    title: 'Locations',
    dimensions: ['country', 'region', 'city'],
    metrics: ['sessions', 'totalUsers'],
    limit: 50,
  },
];

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function encodeJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function decodePem(privateKey: string): ArrayBuffer {
  const normalized = privateKey.replace(/\\n/g, '\n');
  const body = normalized
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');

  const binary = atob(body);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return bytes.buffer;
}

async function createServiceAccountJwt(env: Env): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = encodeJson({alg: 'RS256', typ: 'JWT'});
  const claims = encodeJson({
    iss: env.GA_CLIENT_EMAIL,
    scope: ANALYTICS_SCOPE,
    aud: GOOGLE_TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + 3600,
  });
  const unsignedToken = `${header}.${claims}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    decodePem(env.GA_PRIVATE_KEY),
    {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsignedToken),
  );

  return `${unsignedToken}.${base64Url(new Uint8Array(signature))}`;
}

async function getAccessToken(env: Env): Promise<string> {
  const assertion = await createServiceAccountJwt(env);
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!response.ok) {
    throw new Error(`Google OAuth failed (${response.status}): ${await response.text()}`);
  }

  const body = (await response.json()) as {access_token?: string};
  if (!body.access_token) throw new Error('Google OAuth did not return an access token.');
  return body.access_token;
}

export function previousDateInTimeZone(
  scheduledTime: number,
  timeZone = REPORT_TIME_ZONE,
): string {
  const localDate = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(scheduledTime));
  const [year, month, day] = localDate.split('-').map(Number);
  const previous = new Date(Date.UTC(year, month - 1, day - 1));
  return previous.toISOString().slice(0, 10);
}

export function isScheduledReportTime(
  scheduledTime: number,
  timeZone = REPORT_TIME_ZONE,
): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(scheduledTime));
  const values = Object.fromEntries(parts.map(({type, value}) => [type, value]));
  return Number(values.hour) === 6 && Number(values.minute) === 0;
}

function parseRows(response: GaReportResponse): AnalyticsRow[] {
  const dimensions = response.dimensionHeaders?.map(({name}) => name ?? '') ?? [];
  const metrics = response.metricHeaders?.map(({name}) => name ?? '') ?? [];

  return (response.rows ?? []).map((row) => ({
    dimensions: Object.fromEntries(
      dimensions.map((name, index) => [name, row.dimensionValues?.[index]?.value ?? '']),
    ),
    metrics: Object.fromEntries(
      metrics.map((name, index) => [
        name,
        Number(row.metricValues?.[index]?.value ?? 0),
      ]),
    ),
  }));
}

async function runReport(
  env: Env,
  accessToken: string,
  date: string,
  query: ReportQuery,
): Promise<AnalyticsSection> {
  const body: Record<string, unknown> = {
    dateRanges: [{startDate: date, endDate: date}],
    dimensions: query.dimensions.map((name) => ({name})),
    metrics: query.metrics.map((name) => ({name})),
    orderBys: [
      {
        metric: {metricName: query.metrics[0]},
        desc: true,
      },
    ],
    limit: String(query.limit ?? 100),
    returnPropertyQuota: true,
  };

  if (query.eventName) {
    body.dimensionFilter = {
      filter: {
        fieldName: 'eventName',
        stringFilter: {matchType: 'EXACT', value: query.eventName},
      },
    };
  }

  const response = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${env.GA_PROPERTY_ID}:runReport`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    if (query.optional) {
      return {
        title: query.title,
        rows: [],
        warning: `This breakdown is unavailable. Confirm its GA4 custom dimensions are registered. (${response.status})`,
      };
    }
    throw new Error(`GA4 ${query.title} report failed (${response.status}): ${detail}`);
  }

  return {
    title: query.title,
    rows: parseRows((await response.json()) as GaReportResponse),
  };
}

export async function collectAndSend(
  env: Env,
  reportDate = previousDateInTimeZone(Date.now()),
): Promise<ReportDelivery> {
  const accessToken = await getAccessToken(env);
  const sections: AnalyticsSection[] = [];

  for (const query of REPORT_QUERIES) {
    sections.push(await runReport(env, accessToken, reportDate, query));
  }

  const payload: DailyAnalyticsData = {
    propertyId: env.GA_PROPERTY_ID,
    reportDate,
    generatedAt: new Date().toISOString(),
    sections,
  };

  const response = await env.REPORT_GENERATOR.fetch('https://report-generator/generate', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Report pipeline failed (${response.status}): ${await response.text()}`);
  }

  const delivery = (await response.json()) as {resendId?: unknown};
  if (typeof delivery.resendId !== 'string' || delivery.resendId.length === 0) {
    throw new Error('Report generator did not return a delivery ID.');
  }

  return {reportDate, resendId: delivery.resendId};
}

function isValidReportDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

async function tokensMatch(provided: string, expected: string): Promise<boolean> {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const left = new Uint8Array(providedHash);
  const right = new Uint8Array(expectedHash);
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

type ReportRunner = (env: Env, reportDate?: string) => Promise<ReportDelivery>;

export async function handleOnDemand(
  request: Request,
  env: Env,
  runReport: ReportRunner = collectAndSend,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== '/generate') return new Response('Not found', {status: 404});
  if (request.method !== 'POST') {
    return new Response('Method not allowed', {
      status: 405,
      headers: {allow: 'POST'},
    });
  }

  const authorization = request.headers.get('authorization') ?? '';
  const providedToken = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : '';
  if (!(await tokensMatch(providedToken, env.ON_DEMAND_TOKEN))) {
    return Response.json({error: 'Unauthorized'}, {status: 401});
  }

  const rawBody = await request.text();
  const body = rawBody.trim() === ''
    ? {}
    : (() => {
        try {
          return JSON.parse(rawBody) as {reportDate?: unknown};
        } catch {
          return null;
        }
      })();
  if (!body || (body.reportDate !== undefined && !isValidReportDate(body.reportDate))) {
    return Response.json(
      {error: 'Body must be JSON with an optional reportDate in YYYY-MM-DD format.'},
      {status: 400},
    );
  }

  try {
    const delivery = await runReport(
      env,
      body.reportDate === undefined ? undefined : body.reportDate,
    );
    return Response.json({sent: true, ...delivery});
  } catch (error) {
    console.error('On-demand analytics report failed', error);
    return Response.json({error: 'Analytics report generation failed.'}, {status: 502});
  }
}

async function realtime(env: Env) {
  const token = await getAccessToken(env);
  async function query(dimensions: string[], metrics: string[], limit = 30) {
    const response = await fetch(
      `https://analyticsdata.googleapis.com/v1beta/properties/${env.GA_PROPERTY_ID}:runRealtimeReport`,
      {
        method: 'POST',
        headers: {authorization: 'Bearer ' + token, 'content-type': 'application/json'},
        body: JSON.stringify({
          dimensions: dimensions.map(name => ({name})),
          metrics: metrics.map(name => ({name})),
          minuteRanges: [{startMinutesAgo: 29, endMinutesAgo: 0}],
          limit: String(limit),
          orderBys: [{metric: {metricName: metrics[0]}, desc: true}],
        }),
      },
    );
    if (!response.ok) throw new Error('GA4 report failed');
    return parseRows(await response.json() as GaReportResponse);
  }
  // Distinct users cannot be summed across overlapping time or location rows.
  const [total, minutes, places, devices, events] = await Promise.all([
    query([], ['activeUsers', 'screenPageViews', 'eventCount']),
    query(['minutesAgo'], ['screenPageViews']),
    query(['city', 'country'], ['activeUsers'], 10),
    query(['deviceCategory'], ['activeUsers']),
    query(['eventName'], ['eventCount'], 10),
  ]);
  return {at: Date.now(), total: total[0]?.metrics ?? {}, minutes, places, devices, events};
}

const dayMs = 86400000;
export function historyRange(params: URLSearchParams, now = Date.now()) {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: REPORT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  const start = params.get('start'), end = params.get('end');
  if (!isValidReportDate(start) || !isValidReportDate(end) ||
      start < '2015-08-14' || end < start || end > today) return null;
  const days = (Date.parse(end) - Date.parse(start)) / dayMs + 1;
  if (days > 366) return null;
  const before = (n: number) => new Date(Date.parse(start) - n * dayMs).toISOString().slice(0,10);
  if (before(days) < '2015-08-14') return null;
  return {start, end, previousStart: before(days), previousEnd: before(1), days, partial: end === today};
}

type Period = NonNullable<ReturnType<typeof historyRange>>;
export async function historical(env: Env, period: Period, authorize = getAccessToken) {
  const token = await authorize(env);
  const property = 'properties/' + env.GA_PROPERTY_ID;
  const current = {startDate: period.start, endDate: period.end, name: 'current'};
  const previous = {startDate: period.previousStart, endDate: period.previousEnd, name: 'previous'};
  const report = (dimensions: string[], metrics: string[], limit = 10, compare = false) => ({
    property, dateRanges: compare ? [current, previous] : [current],
    dimensions: dimensions.map(name => ({name})),
    metrics: metrics.map(name => ({name})),
    orderBys: [{metric: {metricName: metrics[0]}, desc: true}],
    limit: String(limit),
  });
  async function batch(requests: ReturnType<typeof report>[]) {
    const response = await fetch('https://analyticsdata.googleapis.com/v1beta/' + property + ':batchRunReports', {
      method: 'POST',
      headers: {authorization: 'Bearer ' + token, 'content-type': 'application/json'},
      body: JSON.stringify({requests}),
    });
    if (!response.ok) throw new Error('GA4 batch failed');
    const data = await response.json() as {reports: GaReportResponse[]};
    if (data.reports?.length !== requests.length) throw new Error('Incomplete reports');
    return data.reports.map(parseRows);
  }
  const axis = period.days === 1 ? 'hour' : 'date';
  const [[totals, loyalty, trend, places, countries], [devices, events, sources, pages]] =
    await Promise.all([
      batch([
        report([], ['totalUsers','activeUsers','newUsers','sessions','screenPageViews','userEngagementDuration','eventCount'], 2, true),
        report(['newVsReturning'], ['totalUsers'], 10, true),
        report([axis], ['screenPageViews','totalUsers'], 732, true),
        report(['city','country'], ['totalUsers']),
        report(['countryId','country'], ['totalUsers'], 300),
      ]),
      batch([
        report(['deviceCategory'], ['totalUsers']),
        report(['eventName'], ['eventCount']),
        report(['sessionSourceMedium'], ['sessions']),
        report(['pagePath'], ['screenPageViews']),
      ]),
    ]);
  function summary(range: string) {
    const values = totals.find(r => r.dimensions.dateRange === range)?.metrics ?? {};
    const returning = loyalty.find(r => r.dimensions.dateRange === range &&
      r.dimensions.newVsReturning === 'returning')?.metrics.totalUsers ?? 0;
    return {...values, returning, engagement: values.activeUsers
      ? values.userEngagementDuration / values.activeUsers : 0};
  }
  return {at: Date.now(), period, total: summary('current'), previous: summary('previous'),
    trend, places, countries, devices, events, sources, pages};
}

export async function handleDashboard(request: Request, env: Env, read = realtime, history = historical) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  };
  if (request.method !== 'GET') return new Response(null, {status: 405, headers});
  if (new URL(request.url).pathname === '/dashboard') {
    return new Response(dashboard, {headers: {...headers, 'Content-Type': 'text/html; charset=utf-8'}});
  }
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ') || !await tokensMatch(auth.slice(7), env.DASHBOARD_TOKEN || '')) {
    return new Response(null, {status: 401, headers});
  }
  try {
    const url = new URL(request.url);
    if (url.pathname === '/history') {
      const period = historyRange(url.searchParams);
      if (!period) return Response.json({error: 'Invalid date range'}, {status: 400, headers});
      return Response.json(await history(env, period), {headers});
    }
    return Response.json(await read(env), {headers});
  } catch {
    return Response.json({error: 'GA4 unavailable'}, {status: 502, headers});
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/dashboard' || path === '/realtime' || path === '/history') return handleDashboard(request, env);
    return handleOnDemand(request, env);
  },

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    if (!isScheduledReportTime(controller.scheduledTime)) return;
    await collectAndSend(env, previousDateInTimeZone(controller.scheduledTime));
  },
};
