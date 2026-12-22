import { describe, expect, test } from 'bun:test';
import {
  buildStatusPageEndpoints,
  calculateMonitorStatusCounts,
  classifyRequestError,
  createKumaClient,
  createSwrCache,
  ensureUTCTimezone,
  extractHttpStatusDetails,
  getSystemStatus,
  isConfigError,
  isMonitorDataError,
  parseStatusPageUrl,
  processMaintenanceData,
  resolvePreloadDataFromHtml,
  resolveUpstreamIconUrl,
  type PreloadData,
} from '../src/index';

const samplePreload: PreloadData = {
  config: {
    slug: 'default',
    title: 'Demo Status',
    description: 'Service telemetry',
    icon: '/upload/logo.png',
    theme: 'dark',
    published: true,
    showTags: true,
    customCSS: '',
    footerText: '',
    showPoweredBy: false,
    googleAnalyticsId: null,
    showCertificateExpiry: false,
  },
  publicGroupList: [
    {
      id: 1,
      name: 'Core',
      weight: 1,
      monitorList: [
        { id: 10, name: 'API', sendUrl: 0, type: 'http' },
        { id: 11, name: 'DB', sendUrl: 0, type: 'tcp' },
      ],
    },
  ],
  maintenanceList: [
    {
      id: 1,
      title: 'Scheduled DB Upgrade',
      description: 'Rolling restart',
      strategy: 'single',
      intervalDay: 1,
      active: true,
      dateRange: [],
      timeRange: [],
      weekdays: [],
      daysOfMonth: [],
      timeslotList: [{ startDate: '2026-01-01 00:00:00', endDate: '2026-01-01 02:00:00' }],
      cron: '',
      durationMinutes: 120,
      timezone: 'UTC',
      timezoneOption: 'UTC',
      timezoneOffset: '+00:00',
      status: 'scheduled',
    },
  ],
  incident: {
    id: 7,
    style: 'warning',
    title: 'Latency spike',
    content: 'Investigating',
    pin: 1,
    createdDate: '2026-01-01 01:00:00',
    lastUpdatedDate: null,
  },
};

describe('url helpers', () => {
  test('parses root and subpath status page URLs', () => {
    expect(parseStatusPageUrl('https://status.example.com/status/default')).toEqual({
      baseUrl: 'https://status.example.com',
      pageId: 'default',
    });

    expect(parseStatusPageUrl('https://example.com/kuma/status/infra/')).toEqual({
      baseUrl: 'https://example.com/kuma',
      pageId: 'infra',
    });
  });

  test('builds encoded endpoints and resolves same-origin icons', () => {
    const endpoints = buildStatusPageEndpoints({
      baseUrl: 'https://status.example.com/',
      pageId: 'my page',
    });
    expect(endpoints.htmlEndpoint).toBe('https://status.example.com/status/my%20page');
    expect(endpoints.heartbeatEndpoint).toBe(
      'https://status.example.com/api/status-page/heartbeat/my%20page'
    );

    expect(resolveUpstreamIconUrl('/upload/logo.png', 'https://status.example.com')).toBe(
      'https://status.example.com/upload/logo.png'
    );
    expect(resolveUpstreamIconUrl('/kuma/upload/logo.png', 'https://example.com/kuma')).toBe(
      'https://example.com/kuma/upload/logo.png'
    );
    expect(resolveUpstreamIconUrl('https://evil.example/a.png', 'https://status.example.com')).toBe(
      null
    );
  });
});

describe('preload parsing', () => {
  test('extracts script#preload-data inner JSON', async () => {
    const html = `<html><body><script id="preload-data">${JSON.stringify(samplePreload)}</script></body></html>`;
    const resolved = await resolvePreloadDataFromHtml({
      html,
      baseUrl: 'https://status.example.com',
      pageId: 'default',
      logger: {},
    });

    expect(resolved.source).toBe('script');
    expect(resolved.data.config.title).toBe('Demo Status');
  });

  test('extracts data-json attribute with HTML entities', async () => {
    const encoded = JSON.stringify(samplePreload).replaceAll('"', '&quot;');
    const html = `<html><body><script id="preload-data" data-json="${encoded}"></script></body></html>`;
    const resolved = await resolvePreloadDataFromHtml({
      html,
      baseUrl: 'https://status.example.com',
      pageId: 'default',
      logger: {},
    });

    expect(resolved.source).toBe('data-json');
    expect(resolved.data.publicGroupList).toHaveLength(1);
  });

  test('extracts legacy window.preloadData scripts with nested braces and strings', async () => {
    const legacyPreload: PreloadData = {
      ...samplePreload,
      config: {
        ...samplePreload.config,
        description: 'contains }; inside string',
      },
    };
    const html = `<html><body><script>window.preloadData = ${JSON.stringify(legacyPreload)};</script></body></html>`;
    const resolved = await resolvePreloadDataFromHtml({
      html,
      baseUrl: 'https://status.example.com',
      pageId: 'default',
      logger: {},
    });

    expect(resolved.source).toBe('legacy-window-preload');
    expect(resolved.data.config.description).toBe('contains }; inside string');
  });

  test('falls back to status page API when HTML has no preload script', async () => {
    const resolved = await resolvePreloadDataFromHtml({
      html: '<html><body>No preload</body></html>',
      baseUrl: 'https://status.example.com',
      pageId: 'default',
      logger: {},
      fetchFn: () =>
        Promise.resolve({
          ok: true,
          status: 200,
          statusText: 'OK',
          json: () => Promise.resolve(samplePreload),
        }),
    });

    expect(resolved.source).toBe('api-fallback');
    expect(resolved.data.config.slug).toBe('default');
  });
});

describe('status, time, maintenance, and error helpers', () => {
  test('aggregates monitor counts and system status', () => {
    const counts = calculateMonitorStatusCounts(samplePreload.publicGroupList, {
      10: [{ status: 1, time: '2026-01-01 00:00:00', msg: 'ok', ping: 20 }],
      11: [{ status: 0, time: '2026-01-01 00:00:00', msg: 'err', ping: null }],
    });

    expect(counts).toEqual({
      total: 2,
      up: 1,
      down: 1,
      pending: 0,
      maintenance: 0,
      unknown: 0,
    });
    expect(getSystemStatus(counts)).toBe('warning');
  });

  test('normalizes UTC timestamps and maintenance window status', () => {
    expect(ensureUTCTimezone('2026-01-01 00:00:00')).toBe('2026-01-01 00:00:00 +0000');
    expect(ensureUTCTimezone('2026-01-01T00:00:00Z')).toBe('2026-01-01T00:00:00 +0000');

    const activeAt = new Date('2026-01-01 01:00:00 +0000').getTime();
    const list = processMaintenanceData(samplePreload.maintenanceList, activeAt);
    expect(list[0]?.status).toBe('under-maintenance');
  });

  test('classifies HTTP and network errors', () => {
    const err = new Error('API request failed: 503 Service Unavailable');
    expect(classifyRequestError(err)).toBe('http_5xx');
    expect(extractHttpStatusDetails(err)).toEqual({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
    });
  });
});

describe('createKumaClient and createSwrCache', () => {
  test('fetches snapshot, config, icon, and coalesces cached requests', async () => {
    let calls = 0;
    const html = `<script id="preload-data">${JSON.stringify(samplePreload)}</script>`;
    const client = createKumaClient({
      baseUrl: 'https://status.example.com',
      pageId: 'default',
      cacheTtlMs: 60_000,
      fetchFn: url => {
        calls += 1;
        if (url.endsWith('/status/default')) {
          return Promise.resolve({
            ok: true,
            status: 200,
            statusText: 'OK',
            text: () => Promise.resolve(html),
            json: () => Promise.resolve({}),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          statusText: 'OK',
          text: () => Promise.resolve(''),
          json: () =>
            Promise.resolve({
              heartbeatList: {
                10: [{ status: 1, time: '2026-01-01 00:00:00', msg: 'ok', ping: 12 }],
                11: [{ status: 1, time: '2026-01-01 00:00:00', msg: 'ok', ping: 18 }],
              },
              uptimeList: { '10_24': 1, '11_24': 0.99 },
            }),
        });
      },
    });

    const snapshot = await client.getMonitoringSnapshot();
    expect(snapshot.systemStatus).toBe('up');
    expect(snapshot.data.heartbeatList['10']?.[0]?.time).toBe('2026-01-01 00:00:00 +0000');

    const globalConfig = await client.getGlobalConfig();
    expect(globalConfig.config.theme).toBe('dark');
    expect(globalConfig.incidents?.[0]?.pin).toBe(true);
    expect(await client.getUpstreamIconUrl()).toBe('https://status.example.com/upload/logo.png');

    // Preload HTML + Heartbeat API should each have been fetched once thanks to SWR cache.
    expect(calls).toBe(2);
  });

  test('throws structured errors on missing config or bad heartbeat response', async () => {
    const emptyClient = createKumaClient();
    await expect(emptyClient.getPreloadData()).rejects.toSatisfy(isConfigError);

    const badHeartbeatClient = createKumaClient({
      baseUrl: 'https://status.example.com',
      pageId: 'default',
      fetchFn: () =>
        Promise.resolve({
          ok: false,
          status: 502,
          statusText: 'Bad Gateway',
          text: () => Promise.resolve(''),
          json: () => Promise.resolve({}),
        }),
    });
    await expect(badHeartbeatClient.getHeartbeatData()).rejects.toSatisfy(isMonitorDataError);
  });

  test('SWR cache deduplicates concurrent inflight requests', async () => {
    const swr = createSwrCache<number>(1000);
    let runs = 0;
    const fetcher = async () => {
      runs += 1;
      await new Promise(resolve => setTimeout(resolve, 10));
      return 42;
    };

    const [a, b] = await Promise.all([swr.get('k', fetcher), swr.get('k', fetcher)]);
    expect(a).toBe(42);
    expect(b).toBe(42);
    expect(runs).toBe(1);
    expect(swr.size()).toBe(1);
  });
});
