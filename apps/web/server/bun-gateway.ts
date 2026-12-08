/// <reference types="bun" />
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { directApiApp } from './app';
import {
  buildPrecompressedPayload,
  createSwrCache,
  servePrecompressed,
  type PrecompressedPayload,
} from './cache';

const PUBLIC_PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
const HOSTNAME = process.env.HOSTNAME ?? '0.0.0.0';
const INTERNAL_NEXT_ORIGIN = process.env.INTERNAL_NEXT_ORIGIN ?? 'http://127.0.0.1:3001';
const SSR_CACHE_TTL_MS = Number.parseInt(process.env.SSR_CACHE_TTL_MS ?? '10000', 10);

const STATIC_ROOT = resolve(process.cwd(), '.next', 'static');
const PUBLIC_ROOT = resolve(process.cwd(), 'public');

const MIME_TYPES: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const staticAssetCache = new Map<string, Promise<PrecompressedPayload | null>>();
const ssrPageCache = createSwrCache<PrecompressedPayload>(SSR_CACHE_TTL_MS);

function extractLocaleBucket(cookieHeader: string | null): string {
  if (!cookieHeader) return 'default';
  const match = cookieHeader.match(/(?:^|;\s*)NEXT_LOCALE=([^;]+)/);
  return match?.[1]?.trim() || 'default';
}

function loadStaticAsset(
  rootDir: string,
  relPath: string,
  cacheControl: string
): Promise<PrecompressedPayload | null> {
  const key = `${rootDir}:${relPath}`;
  const cached = staticAssetCache.get(key);
  if (cached) return cached;

  const fullPath = resolve(rootDir, relPath.replace(/^\/+/, ''));
  if (!fullPath.startsWith(rootDir)) {
    return Promise.resolve(null);
  }

  const loader = readFile(fullPath)
    .then(buf => {
      const copy = new Uint8Array(new ArrayBuffer(buf.byteLength));
      copy.set(buf);
      const mime = MIME_TYPES[extname(fullPath).toLowerCase()] ?? 'application/octet-stream';
      return buildPrecompressedPayload(copy, mime, 200, { 'Cache-Control': cacheControl });
    })
    .catch(() => {
      staticAssetCache.delete(key);
      return null;
    });

  staticAssetCache.set(key, loader);
  return loader;
}

async function fetchSsrFromNext(req: Request, url: URL): Promise<PrecompressedPayload> {
  const upstreamUrl = `${INTERNAL_NEXT_ORIGIN}${url.pathname}${url.search}`;
  const forwardHeaders = new Headers();
  for (const name of ['accept', 'accept-language', 'cookie', 'user-agent']) {
    const val = req.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }
  forwardHeaders.set('accept-encoding', 'identity');

  const res = await fetch(upstreamUrl, {
    method: 'GET',
    headers: forwardHeaders,
    redirect: 'manual',
  });

  const buf = new Uint8Array(await res.arrayBuffer());
  const headers: Record<string, string> = {};
  for (const name of [
    'cache-control',
    'x-content-type-options',
    'x-xss-protection',
    'x-frame-options',
    'content-security-policy',
    'vary',
    'location',
  ]) {
    const val = res.headers.get(name);
    if (val) headers[name] = val;
  }

  return buildPrecompressedPayload(
    buf,
    res.headers.get('content-type') ?? 'text/html; charset=utf-8',
    res.status,
    headers
  );
}

async function proxyRawToNext(req: Request, url: URL): Promise<Response> {
  const upstreamUrl = `${INTERNAL_NEXT_ORIGIN}${url.pathname}${url.search}`;
  const headers = new Headers(req.headers);
  headers.delete('host');
  return fetch(upstreamUrl, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
    redirect: 'manual',
  });
}

async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const { pathname } = url;

  if (pathname.startsWith('/api/')) {
    return directApiApp.fetch(req);
  }

  if (req.method === 'GET' && pathname.startsWith('/_next/static/')) {
    const rel = pathname.slice('/_next/static/'.length);
    const asset = await loadStaticAsset(STATIC_ROOT, rel, 'public, max-age=31536000, immutable');
    if (asset) return servePrecompressed(req, asset);
  }

  if (req.method === 'GET' && (pathname === '/icon.svg' || pathname === '/robots.txt')) {
    const asset = await loadStaticAsset(
      PUBLIC_ROOT,
      pathname,
      'public, max-age=86400, stale-while-revalidate=604800'
    );
    if (asset) return servePrecompressed(req, asset);
  }

  const isCacheablePage =
    req.method === 'GET' &&
    !pathname.startsWith('/_next/') &&
    !req.headers.has('rsc') &&
    !req.headers.has('next-router-state-tree') &&
    SSR_CACHE_TTL_MS > 0;

  if (isCacheablePage) {
    const locale = extractLocaleBucket(req.headers.get('cookie'));
    const cacheKey = `${pathname}${url.search}|${locale}`;
    const payload = await ssrPageCache
      .get(cacheKey, async () => {
        const built = await fetchSsrFromNext(req, url);
        if (built.status !== 200) {
          throw Object.assign(new Error(`Non-200 SSR response: ${built.status}`), {
            payload: built,
          });
        }
        return built;
      })
      .catch((err: unknown) => {
        if (err && typeof err === 'object' && 'payload' in err) {
          return (err as { payload: PrecompressedPayload }).payload;
        }
        throw err;
      });
    return servePrecompressed(req, payload, {
      extraHeaders: { Vary: 'Accept-Encoding, Cookie' },
      allowPrecompressedGzip: true,
    });
  }

  return proxyRawToNext(req, url);
}

if (import.meta.main) {
  const server = Bun.serve({
    port: PUBLIC_PORT,
    hostname: HOSTNAME,
    fetch: handleRequest,
  });
  console.log(
    `[bun-gateway] listening on http://${server.hostname}:${server.port} -> next=${INTERNAL_NEXT_ORIGIN} (ssrCacheTtlMs=${SSR_CACHE_TTL_MS})`
  );
}
