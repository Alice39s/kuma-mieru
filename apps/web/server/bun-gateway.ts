/// <reference types="bun" />
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { hasAdminSessionCookie } from './admin-auth';
import { directApiApp } from './app';
import {
  buildPrecompressedPayload,
  createSwrCache,
  servePrecompressed,
  type PrecompressedPayload,
} from './cache';

function parseNonNegativeInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

const PUBLIC_PORT = parseNonNegativeInt(process.env.PORT, 3000);
const HOSTNAME = process.env.HOSTNAME ?? '0.0.0.0';
const INTERNAL_NEXT_ORIGIN = process.env.INTERNAL_NEXT_ORIGIN ?? 'http://127.0.0.1:3001';
const SSR_CACHE_TTL_MS = parseNonNegativeInt(process.env.SSR_CACHE_TTL_MS, 10000);
const MAX_STATIC_CACHE_ENTRIES = 256;
const MAX_SSR_CACHE_ENTRIES = 64;
const NEXT_CONNECT_RETRY_DELAYS_MS = [100, 200, 300, 500];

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
const ssrPageCache = createSwrCache<PrecompressedPayload>(SSR_CACHE_TTL_MS, {
  maxEntries: MAX_SSR_CACHE_ENTRIES,
});

function extractLocaleBucket(
  cookieHeader: string | null,
  acceptLanguageHeader: string | null
): string {
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)(?:Next_i18n|NEXT_LOCALE)=([^;]+)/);
    const raw = match?.[1]?.trim();
    if (raw && raw.length <= 32) {
      return `cookie:${raw}`;
    }
  }
  const primaryLang = acceptLanguageHeader?.split(',')[0]?.split(';')[0]?.trim().toLowerCase();
  if (primaryLang && primaryLang.length <= 32) {
    return `lang:${primaryLang}`;
  }
  return 'default';
}

function isWithinRoot(rootDir: string, fullPath: string): boolean {
  const prefix = rootDir.endsWith(sep) ? rootDir : `${rootDir}${sep}`;
  return fullPath.startsWith(prefix);
}

function loadStaticAsset(
  rootDir: string,
  relPath: string,
  cacheControl: string
): Promise<PrecompressedPayload | null> {
  if (!relPath || relPath.includes('\0')) {
    return Promise.resolve(null);
  }

  let decodedRelPath: string;
  try {
    decodedRelPath = decodeURIComponent(relPath);
  } catch {
    return Promise.resolve(null);
  }

  if (decodedRelPath.includes('\0')) {
    return Promise.resolve(null);
  }

  const fullPath = resolve(rootDir, decodedRelPath.replace(/^\/+/, ''));
  if (!isWithinRoot(rootDir, fullPath)) {
    return Promise.resolve(null);
  }

  const key = fullPath;
  const cached = staticAssetCache.get(key);
  if (cached) {
    staticAssetCache.delete(key);
    staticAssetCache.set(key, cached);
    return cached;
  }

  if (staticAssetCache.size >= MAX_STATIC_CACHE_ENTRIES) {
    const oldestKey = staticAssetCache.keys().next().value;
    if (oldestKey !== undefined) {
      staticAssetCache.delete(oldestKey);
    }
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

function isTransientConnectError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const rawCode = 'code' in error ? (error as { code?: unknown }).code : undefined;
  const code = typeof rawCode === 'string' ? rawCode : '';
  const message = error instanceof Error ? error.message : '';
  return (
    code === 'ConnectionRefused' ||
    code === 'ECONNREFUSED' ||
    message.includes('Unable to connect') ||
    message.includes('ECONNREFUSED')
  );
}

async function fetchInternalWithRetry(url: string, init: RequestInit): Promise<Response> {
  const canRetry = init.method === 'GET' || init.method === 'HEAD' || init.body === undefined;
  let lastError: unknown;
  const attempts = canRetry ? NEXT_CONNECT_RETRY_DELAYS_MS.length + 1 : 1;

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fetch(url, init);
    } catch (error) {
      lastError = error;
      if (attempt < NEXT_CONNECT_RETRY_DELAYS_MS.length && isTransientConnectError(error)) {
        await Bun.sleep(NEXT_CONNECT_RETRY_DELAYS_MS[attempt]);
        continue;
      }
      throw error;
    }
  }

  throw lastError;
}

async function fetchSsrFromNext(req: Request, url: URL): Promise<PrecompressedPayload> {
  const upstreamUrl = `${INTERNAL_NEXT_ORIGIN}${url.pathname}${url.search}`;
  const forwardHeaders = new Headers();
  for (const name of [
    'accept',
    'accept-language',
    'cookie',
    'user-agent',
    'x-forwarded-proto',
    'x-forwarded-host',
    'x-forwarded-for',
  ]) {
    const val = req.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }
  forwardHeaders.set('accept-encoding', 'identity');

  const res = await fetchInternalWithRetry(upstreamUrl, {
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

  const hasSetCookie = res.headers.has('set-cookie');
  const payload = buildPrecompressedPayload(
    buf,
    res.headers.get('content-type') ?? 'text/html; charset=utf-8',
    res.status,
    headers
  );

  if (hasSetCookie) {
    throw Object.assign(new Error('Uncacheable SSR response with Set-Cookie'), {
      payload,
      setCookie: res.headers.getSetCookie(),
    });
  }

  return payload;
}

async function proxyRawToNext(
  req: Request,
  url: URL,
  options?: { forceNoStore?: boolean }
): Promise<Response> {
  const upstreamUrl = `${INTERNAL_NEXT_ORIGIN}${url.pathname}${url.search}`;
  const headers = new Headers(req.headers);
  headers.delete('host');
  // Avoid double-decompression mismatch when Bun fetch transparently decodes compressed bodies.
  headers.set('accept-encoding', 'identity');
  const upstream = await fetchInternalWithRetry(upstreamUrl, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
    redirect: 'manual',
  });

  if (!options?.forceNoStore) {
    return upstream;
  }

  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  responseHeaders.append('Vary', 'Cookie');
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

async function handleRequest(req: Request, remoteIp: string | null = null): Promise<Response> {
  const url = new URL(req.url);
  const { pathname } = url;
  const isReadMethod = req.method === 'GET' || req.method === 'HEAD';

  if (pathname.startsWith('/api/')) {
    return directApiApp.fetch(req, { remoteIp });
  }

  if (isReadMethod && pathname.startsWith('/_next/static/')) {
    const rel = pathname.slice('/_next/static/'.length);
    const asset = await loadStaticAsset(STATIC_ROOT, rel, 'public, max-age=31536000, immutable');
    if (asset) return servePrecompressed(req, asset);
  }

  if (
    isReadMethod &&
    (pathname === '/icon.svg' ||
      pathname === '/robots.txt' ||
      /^\/kuma\/[a-z]+\.svg$/.test(pathname))
  ) {
    const asset = await loadStaticAsset(
      PUBLIC_ROOT,
      pathname === '/icon.svg' ? '/kuma/brand.svg' : pathname,
      'public, max-age=86400, stale-while-revalidate=604800'
    );
    if (asset) return servePrecompressed(req, asset);
  }

  const hasAdminCookie = hasAdminSessionCookie(req.headers.get('cookie'));

  const isCacheablePage =
    isReadMethod &&
    !pathname.startsWith('/_next/') &&
    !req.headers.has('rsc') &&
    !req.headers.has('next-router-state-tree') &&
    !hasAdminCookie &&
    SSR_CACHE_TTL_MS > 0;

  if (isCacheablePage) {
    const locale = extractLocaleBucket(
      req.headers.get('cookie'),
      req.headers.get('accept-language')
    );
    const cacheKey = `${pathname}${url.search}|${locale}`;
    let setCookieHeaders: string[] | undefined;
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
          if ('setCookie' in err && Array.isArray((err as { setCookie?: unknown }).setCookie)) {
            setCookieHeaders = (err as { setCookie: string[] }).setCookie;
          }
          return (err as { payload: PrecompressedPayload }).payload;
        }
        throw err;
      });
    const extraHeaders: Record<string, string> = {
      Vary: 'Accept-Encoding, Cookie, Accept-Language',
    };
    if (setCookieHeaders && setCookieHeaders.length > 0) {
      extraHeaders['Cache-Control'] = 'private, no-store, no-cache, must-revalidate';
    } else if (payload.status !== 200) {
      extraHeaders['Cache-Control'] = 'no-store';
    }
    const response = servePrecompressed(req, payload, {
      extraHeaders,
      allowPrecompressedGzip: true,
    });
    if (setCookieHeaders && setCookieHeaders.length > 0) {
      for (const cookie of setCookieHeaders) {
        response.headers.append('set-cookie', cookie);
      }
    }
    return response;
  }

  return proxyRawToNext(req, url, { forceNoStore: hasAdminCookie });
}

if (import.meta.main) {
  const server = Bun.serve({
    port: PUBLIC_PORT,
    hostname: HOSTNAME,
    fetch(req, bunServer) {
      const remoteIp = bunServer.requestIP(req)?.address ?? null;
      return handleRequest(req, remoteIp);
    },
  });
  console.log(
    `[bun-gateway] listening on http://${server.hostname}:${server.port} -> next=${INTERNAL_NEXT_ORIGIN} (ssrCacheTtlMs=${SSR_CACHE_TTL_MS})`
  );
}
