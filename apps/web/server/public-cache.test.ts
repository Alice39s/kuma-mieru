import { expect, test } from 'bun:test';
import { createAdminRoutes } from './admin-routes';
import { buildPrecompressedPayload, servePrecompressed } from './cache';
import { applyNetlifyCache, ICON_CACHE_HEADERS, SHARED_API_HEADERS } from './public-cache';

test.each(['/api/config', '/api/monitor'])('varies durable snapshots by pageId on %s', path => {
  const response = Response.json({ success: true }, { headers: SHARED_API_HEADERS });
  applyNetlifyCache('GET', path, response);

  expect(response.headers.get('Netlify-Vary')).toBe('query=pageId');
  expect(response.headers.get('Netlify-CDN-Cache-Control')).toBe(
    'public, s-maxage=60, stale-while-revalidate=30, durable'
  );
  expect(response.headers.get('Cache-Control')).toBe(SHARED_API_HEADERS['Cache-Control']);
});

test('keeps the icon lifetime and ETag for GET and conditional GET', async () => {
  const path = '/api/icon';
  const url = `https://example.org${path}?pageId=demo`;
  const bytes = new Uint8Array([1, 2, 3]);
  const payload = buildPrecompressedPayload(bytes, 'image/png', 200, ICON_CACHE_HEADERS);
  const icon = servePrecompressed(new Request(url), payload);
  const conditional = servePrecompressed(
    new Request(url, { headers: { 'If-None-Match': payload.etag } }),
    payload
  );

  for (const response of [icon, conditional]) {
    applyNetlifyCache('GET', path, response);
    expect(response.headers.get('Netlify-Vary')).toBe('query=pageId');
    expect(response.headers.get('Netlify-CDN-Cache-Control')).toBe(
      'public, max-age=300, s-maxage=300, stale-while-revalidate=600, durable'
    );
    expect(response.headers.get('ETag')).toBe(payload.etag);
  }
  expect(new Uint8Array(await icon.arrayBuffer())).toEqual(bytes);
  expect(conditional.status).toBe(304);
  expect(conditional.body).toBeNull();
});

test('preserves private admin sessions', async () => {
  const path = '/api/admin/session';
  const response = await createAdminRoutes().request(path);
  applyNetlifyCache('GET', path, response);

  expect(response.headers.get('Cache-Control')).toContain('private');
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  expect(response.headers.get('Vary')).toBe('Cookie, Origin');
  expect(response.headers.has('Netlify-CDN-Cache-Control')).toBe(false);
  expect(response.headers.has('Netlify-Vary')).toBe(false);
});

test('excludes redirects, errors, private data and non-GET requests', () => {
  const cases = [
    ['GET', '/api/manage-status-page', Response.redirect('https://example.org/', 307)],
    ['GET', '/api/config', new Response(null, { status: 503, headers: SHARED_API_HEADERS })],
    ['GET', '/api/health', new Response(null, { headers: { 'Cache-Control': 'no-store' } })],
    ['GET', '/api/monitor', new Response(null, { headers: { 'Cache-Control': 'private' } })],
    ['HEAD', '/api/icon', new Response(null, { headers: ICON_CACHE_HEADERS })],
    ['POST', '/api/config', new Response(null, { headers: SHARED_API_HEADERS })],
    ['GET', '/api/admin/session', new Response(null, { headers: SHARED_API_HEADERS })],
    [
      'GET',
      '/api/config',
      new Response(null, { headers: { ...SHARED_API_HEADERS, 'Set-Cookie': 'test=1' } }),
    ],
  ] as const;

  for (const [method, path, response] of cases) {
    const headers = Array.from(response.headers.entries());
    applyNetlifyCache(method, path, response);
    expect(Array.from(response.headers.entries())).toEqual(headers);
  }
});
