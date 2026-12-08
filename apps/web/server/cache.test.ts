/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { buildPrecompressedPayload, createSwrCache, servePrecompressed } from './cache';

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

  test('serves precompressed gzip payload and 304 on matching ETag', () => {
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
    const etag = res200.headers.get('etag');
    expect(etag).toBeTruthy();

    const res304 = servePrecompressed(
      new Request('http://localhost/api/monitor', {
        headers: { 'If-None-Match': etag ?? '' },
      }),
      payload
    );
    expect(res304.status).toBe(304);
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
});
