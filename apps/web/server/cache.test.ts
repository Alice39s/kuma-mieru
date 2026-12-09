/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
  acceptsGzip,
  buildPrecompressedPayload,
  createSwrCache,
  matchesIfNoneMatch,
  servePrecompressed,
} from './cache';

describe('server/cache', () => {
  test('deduplicates concurrent callers and serves fresh cache', async () => {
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

  test('evicts oldest entries when maxEntries is exceeded', async () => {
    const cache = createSwrCache<string>(5000, { maxEntries: 2 });
    await cache.get('a', () => Promise.resolve('va'));
    await cache.get('b', () => Promise.resolve('vb'));
    // Touch 'a' so 'b' becomes the least recently used entry
    expect(await cache.get('a', () => Promise.resolve('should-not-run'))).toBe('va');
    await cache.get('c', () => Promise.resolve('vc'));

    expect(cache.size()).toBe(2);
    let refetchedB = false;
    await cache.get('b', () => {
      refetchedB = true;
      return Promise.resolve('vb2');
    });
    expect(refetchedB).toBe(true);
  });

  test('handles ttlMs <= 0 by deduplicating inflight without retaining entries', async () => {
    let calls = 0;
    const cache = createSwrCache<number>(0);
    const [a, b] = await Promise.all([
      cache.get('zero', async () => {
        calls++;
        await Bun.sleep(10);
        return 7;
      }),
      cache.get('zero', () => {
        calls++;
        return Promise.resolve(8);
      }),
    ]);
    expect([a, b]).toEqual([7, 7]);
    expect(calls).toBe(1);
    expect(cache.size()).toBe(0);
  });

  test('serves precompressed gzip payload, HEAD without body, and 304 on ETag match', async () => {
    const payload = buildPrecompressedPayload(
      '{"status":"ok","items":[1,2,3]}'.repeat(20),
      'application/json; charset=utf-8',
      200,
      { 'Cache-Control': 'public, max-age=60' }
    );

    const res200 = servePrecompressed(
      new Request('http://localhost/api/monitor', {
        headers: { 'Accept-Encoding': 'gzip' },
      }),
      payload
    );
    expect(res200.status).toBe(200);
    expect(res200.headers.get('content-encoding')).toBe('gzip');
    expect(res200.headers.get('content-length')).toBe(String(payload.gzip.byteLength));
    const etag = res200.headers.get('etag');
    expect(etag).toBeTruthy();

    const headRes = servePrecompressed(
      new Request('http://localhost/api/monitor', {
        method: 'HEAD',
        headers: { 'Accept-Encoding': 'gzip' },
      }),
      payload
    );
    expect(headRes.status).toBe(200);
    expect(headRes.headers.get('content-encoding')).toBe('gzip');
    expect(headRes.headers.get('content-length')).toBe(String(payload.gzip.byteLength));
    expect((await headRes.arrayBuffer()).byteLength).toBe(0);

    const res304 = servePrecompressed(
      new Request('http://localhost/api/monitor', {
        headers: { 'If-None-Match': etag ?? '' },
      }),
      payload
    );
    expect(res304.status).toBe(304);
  });

  test('supports RFC 9110 If-None-Match lists, wildcard, and weak comparison', () => {
    expect(matchesIfNoneMatch('*', 'W/"abc-10"')).toBe(true);
    expect(matchesIfNoneMatch('"other", W/"abc-10"', 'W/"abc-10"')).toBe(true);
    expect(matchesIfNoneMatch('"abc-10"', 'W/"abc-10"')).toBe(true);
    expect(matchesIfNoneMatch('"other-1", "other-2"', 'W/"abc-10"')).toBe(false);
    expect(matchesIfNoneMatch(null, 'W/"abc-10"')).toBe(false);
  });

  test('respects Accept-Encoding q=0 opt-out for gzip', () => {
    expect(acceptsGzip('gzip, deflate, br')).toBe(true);
    expect(acceptsGzip('br, x-gzip;q=0.5')).toBe(true);
    expect(acceptsGzip('gzip;q=0')).toBe(false);
    expect(acceptsGzip('br, gzip;q=0.000')).toBe(false);
    expect(acceptsGzip('br, deflate')).toBe(false);
    expect(acceptsGzip(null)).toBe(false);
  });

  test('serves raw uncompressed bytes when allowPrecompressedGzip is false', async () => {
    const rawJson = JSON.stringify({ ok: true, items: Array.from({ length: 20 }, (_, i) => i) });
    const payload = buildPrecompressedPayload(rawJson, 'application/json; charset=utf-8', 200, {
      'Cache-Control': 'public, max-age=60',
    });

    const res = servePrecompressed(
      new Request('http://localhost/api/config', {
        headers: { 'Accept-Encoding': 'gzip, br' },
      }),
      payload,
      { allowPrecompressedGzip: false }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-encoding')).toBeNull();
    expect(await res.text()).toBe(rawJson);
  });

  test('drops failed inflight entries so next caller retries', async () => {
    let attempts = 0;
    const cache = createSwrCache<string>(1000);
    let caught: unknown;
    try {
      await cache.get('err', () => {
        attempts++;
        return Promise.reject(new Error('upstream down'));
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toBe('upstream down');

    const ok = await cache.get('err', () => {
      attempts++;
      return Promise.resolve('recovered');
    });
    expect(ok).toBe('recovered');
    expect(attempts).toBe(2);
  });

  test('case-insensitively overrides lowercase upstream Cache-Control and Vary headers', () => {
    const payload = buildPrecompressedPayload('<html>ok</html>', 'text/html; charset=utf-8', 200, {
      'cache-control': 'public, max-age=300, stale-while-revalidate=60',
      vary: 'Accept-Encoding',
    });

    const res = servePrecompressed(new Request('http://localhost/'), payload, {
      extraHeaders: {
        'Cache-Control': 'private, no-store, no-cache, must-revalidate',
        Vary: 'Accept-Encoding, Cookie, Accept-Language',
      },
      allowPrecompressedGzip: true,
    });

    expect(res.headers.get('cache-control')).toBe('private, no-store, no-cache, must-revalidate');
    expect(res.headers.get('vary')).toBe('Accept-Encoding, Cookie, Accept-Language');
  });
});
