import { describe, expect, test } from 'bun:test';
import { buildPrecompressedPayload, createSwrCache } from '../src/cache';
import { loadRuntimeConfig } from '../src/config';
import { buildSecurityHeaders, renderSafeMarkdown } from '../src/security';
import { createAppHandler } from '../src/server';
import { extractPreloadFromHtml } from '../src/upstream';

describe('loadRuntimeConfig', () => {
  test('parses pipe-separated UPTIME_KUMA_URLS', () => {
    const cfg = loadRuntimeConfig({
      UPTIME_KUMA_URLS: 'https://a.example/status/main|https://b.example/status/sub',
      KUMA_MIERU_EDIT_THIS_PAGE: 'true',
      UPSTREAM_CACHE_TTL_MS: '5000',
    });
    expect(cfg.defaultPageId).toBe('main');
    expect(cfg.pageIds).toEqual(['main', 'sub']);
    expect(cfg.pages.get('sub')?.statusApiEndpoint).toBe('https://b.example/api/status-page/sub');
    expect(cfg.pages.get('main')?.isEditThisPage).toBe(true);
    expect(cfg.upstreamCacheTtlMs).toBe(5000);
  });

  test('falls back to legacy UPTIME_KUMA_BASE_URL + PAGE_ID', () => {
    const cfg = loadRuntimeConfig({
      UPTIME_KUMA_BASE_URL: 'https://kuma.example/',
      PAGE_ID: 'p1,p2',
    });
    expect(cfg.pageIds).toEqual(['p1', 'p2']);
    expect(cfg.pages.get('p1')?.apiEndpoint).toBe(
      'https://kuma.example/api/status-page/heartbeat/p1'
    );
  });
});

describe('security & markdown', () => {
  test('builds strict frame headers when ALLOW_EMBEDDING=false', () => {
    const h = buildSecurityHeaders('false');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['Content-Security-Policy']).toBe("frame-ancestors 'none'");
  });

  test('allows specific origins in frame-ancestors', () => {
    const h = buildSecurityHeaders('example.com,https://app.example.com');
    expect(h['Content-Security-Policy']).toBe(
      "frame-ancestors 'self' https://example.com https://app.example.com"
    );
  });

  test('escapes XSS and blocks javascript: URLs in markdown', () => {
    const html = renderSafeMarkdown(
      '**Bold** <script>alert(1)</script> [click](javascript:alert(1))'
    );
    expect(html).toContain('<strong>Bold</strong>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('href="#"');
  });
});

describe('createSwrCache & precompression', () => {
  test('deduplicates concurrent requests and serves fresh cache', async () => {
    let calls = 0;
    const cache = createSwrCache<number>(1000);
    const [a, b, c] = await Promise.all([
      cache.get('k', async () => {
        calls++;
        await Bun.sleep(10);
        return 42;
      }),
      cache.get('k', () => {
        calls++;
        return Promise.resolve(99);
      }),
      cache.get('k', () => {
        calls++;
        return Promise.resolve(100);
      }),
    ]);
    expect([a, b, c]).toEqual([42, 42, 42]);
    expect(calls).toBe(1);
  });

  test('builds gzip payload and stable etag', () => {
    const payload = buildPrecompressedPayload(
      '{"ok":true}'.repeat(50),
      'application/json',
      200,
      'public'
    );
    expect(payload.gzip.byteLength).toBeLessThan(payload.raw.byteLength);
    expect(payload.etag.startsWith('W/"')).toBe(true);
  });
});

describe('HTTP routes', () => {
  test('serves /api/health, static assets, and HTML shell with ETag 304', async () => {
    const cfg = loadRuntimeConfig({
      UPTIME_KUMA_BASE_URL: 'https://demo.invalid',
      PAGE_ID: 'demo',
      ZERO_COPY_MODE: 'true',
    });
    const handler = createAppHandler(cfg);

    const health = await handler(new Request('http://localhost/api/health'));
    expect(health.status).toBe(200);
    const healthBody = (await health.json()) as { status: string };
    expect(healthBody.status).toBe('ok');

    const root1 = await handler(
      new Request('http://localhost/', { headers: { 'Accept-Encoding': 'gzip' } })
    );
    expect(root1.status).toBe(200);
    expect(root1.headers.get('content-encoding')).toBe('gzip');
    const etag = root1.headers.get('etag');
    expect(etag).toBeTruthy();

    const root304 = await handler(
      new Request('http://localhost/', { headers: { 'If-None-Match': etag! } })
    );
    expect(root304.status).toBe(304);
  });

  test('extracts JSON5 window.preloadData from upstream HTML', () => {
    const html = `<script id="preload-data" data-json="{}">
      window.preloadData = { config: { slug: "demo", title: "Demo", }, publicGroupList: [], maintenanceList: [], };
    </script>`;
    const parsed = extractPreloadFromHtml(html);
    expect(parsed.config.slug).toBe('demo');
    expect(parsed.publicGroupList).toEqual([]);
  });
});
