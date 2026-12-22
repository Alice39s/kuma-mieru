import { afterAll, beforeAll, expect, test } from 'bun:test';
import { rejects } from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { customFetch } from './fetch';

const data = { heartbeatList: { 1: [] }, uptimeList: { '1_24': 1 } };
const payload = JSON.stringify(data);
const gzip = gzipSync(payload);
const largeSize = 16 * 1024 * 1024 + 1;
const forcedEncodings: string[] = [];
const negotiatedEncodings: string[] = [];
let timeoutRequests = 0;
let interruptedRequests = 0;
const recoveredEncodings: string[] = [];
const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'application/json');
  response.setHeader('X-Accept-Encoding', request.headers['accept-encoding'] ?? '');
  switch (request.url) {
    case '/gzip':
      response.setHeader('Content-Encoding', 'gzip');
      response.setHeader('Content-Length', gzip.byteLength);
      response.end(gzip);
      break;
    case '/br':
      response.setHeader('Content-Encoding', 'br');
      response.end(brotliCompressSync(payload));
      break;
    case '/broken':
      response.setHeader('Content-Encoding', 'gzip');
      response.end('not gzip');
      break;
    case '/unknown':
    case '/stacked':
      response.setHeader('Content-Encoding', request.url === '/unknown' ? 'zstd' : 'gzip, br');
      response.end(payload);
      break;
    case '/recover-large':
      recoveredEncodings.push(request.headers['accept-encoding'] ?? '');
      if (recoveredEncodings.length === 1) {
        response.setHeader('Content-Encoding', 'gzip');
        response.end(gzipSync(Buffer.alloc(largeSize)));
      } else if (recoveredEncodings.length === 2) {
        response.setHeader('Content-Length', largeSize);
        response.write('partial');
        setTimeout(() => response.destroy(), 20);
      } else {
        response.end(Buffer.alloc(largeSize));
      }
      break;
    case '/recover':
    case '/truncated':
      response.setHeader('Content-Encoding', 'gzip');
      response.setHeader('Content-Length', gzip.byteLength);
      if (request.url === '/recover' && ++interruptedRequests > 1) {
        response.end(gzip);
        break;
      }
      response.write(gzip.subarray(0, 8));
      setTimeout(() => response.destroy(), 20);
      break;
    case '/timeout':
      timeoutRequests++;
      if (timeoutRequests > 1) response.end(payload);
      break;
    case '/large':
      negotiatedEncodings.push(request.headers['accept-encoding'] ?? '');
      if (request.headers['accept-encoding'] === 'identity') {
        response.end(Buffer.alloc(largeSize));
        break;
      }
      response.setHeader('Content-Encoding', 'gzip');
      response.end(gzipSync(Buffer.alloc(largeSize)));
      break;
    case '/oversize':
      forcedEncodings.push(request.headers['accept-encoding'] ?? '');
      response.setHeader('Content-Encoding', 'gzip');
      response.end(gzipSync(Buffer.alloc(largeSize)));
      break;
    case '/redirect-301':
      response.statusCode = 301;
      response.setHeader('Location', `${baseUrl}/gzip`);
      response.end();
      break;
    case '/redirect-relative':
      response.statusCode = 302;
      response.setHeader('Location', '/redirect-307');
      response.end();
      break;
    case '/redirect-307':
      response.statusCode = 307;
      response.setHeader('Location', '/identity');
      response.end();
      break;
    case '/redirect-loop':
      response.statusCode = 301;
      response.setHeader('Location', '/redirect-loop');
      response.end();
      break;
    default:
      response.setHeader('Content-Length', Buffer.byteLength(payload));
      response.end(payload);
  }
});

let baseUrl: string;

beforeAll(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a TCP server');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  server.close();
});

test.each(['identity', 'gzip', 'br'])('reads %s upstream responses', async encoding => {
  const response = await customFetch(`${baseUrl}/${encoding}`);

  expect(response.ok).toBe(true);
  expect(response.headers['x-accept-encoding']).toBe('gzip, br');
  expect(response.headers['content-encoding']).toBeUndefined();
  if (encoding === 'identity') {
    expect(response.headers['content-length']).toBe(String(Buffer.byteLength(payload)));
  } else {
    expect(response.headers['content-length']).toBeUndefined();
  }
  expect(await response.text()).toBe(payload);
  expect(await response.json()).toEqual(data);
  expect(Buffer.from(await response.arrayBuffer())).toEqual(Buffer.from(payload));
});

test('reads HEAD metadata without decompressing an empty body', async () => {
  const response = await customFetch(`${baseUrl}/gzip`, { method: 'HEAD' });
  expect(response.headers['content-encoding']).toBe('gzip');
  expect(response.headers['content-length']).toBe(String(gzip.byteLength));
  expect(await response.text()).toBe('');
});

test('rejects malformed compressed bodies', async () => {
  await rejects(customFetch(`${baseUrl}/broken`), /Failed to decode gzip response/);
});

test('reads a large page uncompressed after reaching the decompression limit', async () => {
  const response = await customFetch(`${baseUrl}/large`, { maxRetries: 0 });
  expect((await response.arrayBuffer()).byteLength).toBe(largeSize);
  expect(negotiatedEncodings).toEqual(['gzip, br', 'identity']);
});

test('stops if the upstream keeps compressing an oversized response', async () => {
  const before = forcedEncodings.length;
  await rejects(customFetch(`${baseUrl}/oversize`), /Response exceeds 16777216 bytes/);
  expect(forcedEncodings.slice(before)).toEqual(['gzip, br', 'identity']);
});

test('does not repeat a request that already asked for identity', async () => {
  const before = forcedEncodings.length;
  await rejects(
    customFetch(`${baseUrl}/oversize`, { headers: { 'Accept-Encoding': 'identity' } }),
    /Response exceeds 16777216 bytes/
  );
  expect(forcedEncodings.slice(before)).toEqual(['identity']);
});

test.each(['unknown', 'stacked'])('rejects %s content encodings', async encoding => {
  await rejects(customFetch(`${baseUrl}/${encoding}`), /Unsupported Content-Encoding/);
});

test.each(['identity', 'gzip', 'br'])('applies a custom byte limit to %s', async encoding => {
  const url = `${baseUrl}/${encoding}`;
  const maxResponseBytes = Buffer.byteLength(payload);
  const response = await customFetch(url, { maxResponseBytes });
  expect(await response.text()).toBe(payload);
  await rejects(customFetch(url, { maxResponseBytes: maxResponseBytes - 1 }), /Response exceeds/);
});

test('rejects a compressed response interrupted mid-stream', async () => {
  await rejects(
    customFetch(`${baseUrl}/truncated`, { maxRetries: 0 }),
    /aborted|reset|closed|decode/i
  );
});

test('retries a timed-out request only once', async () => {
  const response = await customFetch(`${baseUrl}/timeout`, {
    maxRetries: 1,
    retryDelay: 10,
    timeout: 150,
  });
  expect(await response.text()).toBe(payload);
  expect(timeoutRequests).toBe(2);
});

test('retries a connection lost during a compressed transfer', async () => {
  const response = await customFetch(`${baseUrl}/recover`, { maxRetries: 1, retryDelay: 10 });
  expect(await response.json()).toEqual(data);
  expect(interruptedRequests).toBe(2);
});

test('keeps the negotiated encoding when retrying a network failure', async () => {
  const response = await customFetch(`${baseUrl}/recover-large`, { maxRetries: 1, retryDelay: 10 });
  expect((await response.arrayBuffer()).byteLength).toBe(largeSize);
  expect(recoveredEncodings).toEqual(['gzip, br', 'identity', 'identity']);
});

test('follows 301 and multi-hop relative redirects', async () => {
  const redirected = await customFetch(`${baseUrl}/redirect-301`);
  expect(redirected.ok).toBe(true);
  expect(redirected.status).toBe(200);
  expect(await redirected.json()).toEqual(data);

  const multiHop = await customFetch(`${baseUrl}/redirect-relative`);
  expect(multiHop.ok).toBe(true);
  expect(multiHop.status).toBe(200);
  expect(await multiHop.json()).toEqual(data);
});

test('rejects requests exceeding the redirect limit', async () => {
  await rejects(customFetch(`${baseUrl}/redirect-loop`), /Too many redirects/);
});
