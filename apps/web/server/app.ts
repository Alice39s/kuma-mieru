import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getConfig } from '@/config/api';
import {
  getGlobalConfigResult,
  getPageTabsMetadataResult,
  getUpstreamIconUrl,
} from '@/services/config.server';
import { getMonitoringDataResult } from '@/services/monitor.server';
import { upstreamCacheTtlMs } from '@/services/utils/common';
import { customFetch } from '@/services/utils/fetch';
import { buildIconProxyUrl } from '@/utils/icon-proxy';
import { normalizeBaseUrl } from '@/utils/url';
import type { AdminRouteBindings } from '@/types/admin';
import { Hono } from 'hono';
import { createAdminRoutes } from './admin-routes';
import {
  buildPrecompressedPayload,
  createSwrCache,
  servePrecompressed,
  type PrecompressedPayload,
} from './cache';

const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

const SHARED_API_HEADERS: Record<string, string> = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30',
};

const ICON_CACHE_HEADERS: Record<string, string> = {
  'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=600',
};

const FALLBACK_ICON = '/icon.svg';
const MAX_ICON_SIZE = 2 * 1024 * 1024;
const FALLBACK_ICON_PATH = join(process.cwd(), 'public', 'icon.svg');

const fallbackIconPromise: Promise<PrecompressedPayload | null> = readFile(FALLBACK_ICON_PATH)
  .then(buf => {
    const copy = new Uint8Array(new ArrayBuffer(buf.byteLength));
    copy.set(buf);
    return buildPrecompressedPayload(copy, 'image/svg+xml', 200, ICON_CACHE_HEADERS);
  })
  .catch(() => null);

const monitorResponseCache = createSwrCache<PrecompressedPayload>(upstreamCacheTtlMs, {
  maxEntries: 64,
});
const configResponseCache = createSwrCache<PrecompressedPayload>(upstreamCacheTtlMs, {
  maxEntries: 64,
});
const iconResponseCache = createSwrCache<PrecompressedPayload>(
  Math.max(upstreamCacheTtlMs * 20, 300_000),
  { maxEntries: 64 }
);

function resolveCanonicalPageId(pageId?: string): string | null {
  const resolved = getConfig(pageId);
  return resolved ? resolved.pageId : null;
}

function normalizeIconValue(icon: string | null | undefined): string | null {
  if (typeof icon !== 'string') return null;
  const trimmed = icon.trim();
  if (!trimmed) return null;
  if (
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))) &&
    trimmed.length >= 2
  ) {
    return trimmed.slice(1, -1).trim() || null;
  }
  return trimmed;
}

function resolveUpstreamIconUrl(icon: string, baseUrl: string): string | null {
  if (!icon || icon === FALLBACK_ICON || icon.startsWith('data:') || icon.startsWith('//')) {
    return null;
  }
  try {
    const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
    const baseOrigin = new URL(normalizedBaseUrl).origin;
    if (/^https?:\/\//i.test(icon)) {
      const parsed = new URL(icon);
      return parsed.origin === baseOrigin ? parsed.toString() : null;
    }
    return `${normalizedBaseUrl}/${icon.replace(/^\/+/, '')}`;
  } catch {
    return null;
  }
}

async function fetchMonitorPayload(pageId?: string): Promise<PrecompressedPayload> {
  const result = await getMonitoringDataResult(pageId);
  const isAllFailed = result.status === 'all_failed';
  const body = JSON.stringify({
    ...result.data,
    success: result.success,
    status: result.status,
    failureType: result.failureType,
    error: result.error,
    timestamp: Date.now(),
  });
  return buildPrecompressedPayload(
    body,
    'application/json; charset=utf-8',
    isAllFailed ? 503 : 200,
    isAllFailed ? NO_STORE_HEADERS : SHARED_API_HEADERS
  );
}

async function fetchConfigPayload(pageId?: string): Promise<PrecompressedPayload> {
  const resolvedConfig = getConfig(pageId) ?? getConfig();
  const [result, tabsResult] = await Promise.all([
    getGlobalConfigResult(pageId),
    getPageTabsMetadataResult(),
  ]);
  const isAllFailed = result.status === 'all_failed';
  const body = JSON.stringify({
    ...result.data,
    config: {
      ...result.data.config,
      icon: buildIconProxyUrl(resolvedConfig?.pageId),
    },
    success: result.success,
    status: result.status,
    pageTabs: tabsResult.tabs,
    matrixStatus: tabsResult.matrix.status,
    failureType: result.failureType,
    error: result.error,
    timestamp: Date.now(),
  });
  return buildPrecompressedPayload(
    body,
    'application/json; charset=utf-8',
    isAllFailed ? 503 : 200,
    isAllFailed ? NO_STORE_HEADERS : SHARED_API_HEADERS
  );
}

async function fetchIconPayload(pageId?: string): Promise<PrecompressedPayload> {
  const fallback = await fallbackIconPromise;
  const pageConfig = getConfig(pageId) ?? getConfig();
  if (!pageConfig) {
    return (
      fallback ??
      buildPrecompressedPayload('', 'image/svg+xml', 404, { 'Cache-Control': 'no-store' })
    );
  }

  try {
    const icon =
      normalizeIconValue(pageConfig.siteMeta.icon) ??
      normalizeIconValue(await getUpstreamIconUrl(pageConfig));
    const targetUrl = icon ? resolveUpstreamIconUrl(icon, pageConfig.baseUrl) : null;
    if (!targetUrl) {
      return (
        fallback ??
        buildPrecompressedPayload('', 'image/svg+xml', 404, { 'Cache-Control': 'no-store' })
      );
    }

    const upstreamResponse = await customFetch(targetUrl, {
      headers: { Accept: 'image/*,*/*;q=0.8' },
      timeout: 10000,
    });
    if (!upstreamResponse.ok) {
      return (
        fallback ??
        buildPrecompressedPayload('', 'image/svg+xml', 404, { 'Cache-Control': 'no-store' })
      );
    }

    const contentType = upstreamResponse.headers['content-type'] || '';
    const contentLength = Number(upstreamResponse.headers['content-length'] || '0');
    if (!contentType.startsWith('image/') || contentLength > MAX_ICON_SIZE) {
      return (
        fallback ??
        buildPrecompressedPayload('', 'image/svg+xml', 404, { 'Cache-Control': 'no-store' })
      );
    }

    const data = await upstreamResponse.arrayBuffer();
    if (data.byteLength > MAX_ICON_SIZE) {
      return (
        fallback ??
        buildPrecompressedPayload('', 'image/svg+xml', 404, { 'Cache-Control': 'no-store' })
      );
    }

    return buildPrecompressedPayload(new Uint8Array(data), contentType, 200, ICON_CACHE_HEADERS);
  } catch {
    return (
      fallback ??
      buildPrecompressedPayload('', 'image/svg+xml', 404, { 'Cache-Control': 'no-store' })
    );
  }
}

export function createApiApp(options?: { allowPrecompressedGzip?: boolean }) {
  const serveOptions = { allowPrecompressedGzip: options?.allowPrecompressedGzip ?? false };
  const adminRoutes = createAdminRoutes();

  const app = new Hono<{ Bindings: AdminRouteBindings }>()
    .route('/', adminRoutes)
    .get('/api/health', c =>
      c.json(
        {
          status: 'ok',
          uptime: process.uptime(),
          success: true,
          timestamp: Date.now(),
        },
        200,
        NO_STORE_HEADERS
      )
    )
    .get('/api/monitor', async c => {
      const pageId = c.req.query('pageId') ?? undefined;
      const canonicalPageId = resolveCanonicalPageId(pageId);
      if (!canonicalPageId) {
        const built = await fetchMonitorPayload(pageId);
        return servePrecompressed(c.req.raw, built, serveOptions);
      }
      const payload = await monitorResponseCache
        .get(canonicalPageId, async () => {
          const built = await fetchMonitorPayload(canonicalPageId);
          if (built.status >= 500) {
            throw Object.assign(new Error('Upstream monitor unavailable'), { payload: built });
          }
          return built;
        })
        .catch((err: unknown) => {
          if (err && typeof err === 'object' && 'payload' in err) {
            return (err as { payload: PrecompressedPayload }).payload;
          }
          throw err;
        });
      return servePrecompressed(c.req.raw, payload, serveOptions);
    })
    .get('/api/config', async c => {
      const pageId = c.req.query('pageId') ?? undefined;
      const canonicalPageId = resolveCanonicalPageId(pageId);
      if (!canonicalPageId) {
        const body = JSON.stringify({
          success: false,
          status: 'all_failed',
          failureType: 'unknown',
          error: `Invalid status page id: ${pageId ?? 'undefined'}`,
          timestamp: Date.now(),
        });
        const built = buildPrecompressedPayload(
          body,
          'application/json; charset=utf-8',
          503,
          NO_STORE_HEADERS
        );
        return servePrecompressed(c.req.raw, built, serveOptions);
      }
      const payload = await configResponseCache
        .get(canonicalPageId, async () => {
          const built = await fetchConfigPayload(canonicalPageId);
          if (built.status >= 500) {
            throw Object.assign(new Error('Upstream config unavailable'), { payload: built });
          }
          return built;
        })
        .catch((err: unknown) => {
          if (err && typeof err === 'object' && 'payload' in err) {
            return (err as { payload: PrecompressedPayload }).payload;
          }
          throw err;
        });
      return servePrecompressed(c.req.raw, payload, serveOptions);
    })
    .get('/api/icon', async c => {
      const pageId = c.req.query('pageId') ?? undefined;
      const canonicalPageId = resolveCanonicalPageId(pageId) ?? resolveCanonicalPageId();
      const cacheKey = canonicalPageId ?? '__fallback__';
      const payload = await iconResponseCache.get(cacheKey, () =>
        fetchIconPayload(canonicalPageId ?? undefined)
      );
      return servePrecompressed(c.req.raw, payload, serveOptions);
    })
    .get('/api/manage-status-page', c => {
      const pageId = c.req.query('pageId') ?? undefined;
      const config = getConfig(pageId) ?? getConfig();
      if (!config || !config.isEditThisPage) {
        return c.redirect('/', 307);
      }
      return c.redirect(`${normalizeBaseUrl(config.baseUrl)}/manage-status-page`, 307);
    });

  app.onError((error, c) => {
    console.error('Unhandled API error', { path: c.req.path, error });
    return c.body(null, 500);
  });

  return app;
}

/** Used by Next.js route handlers (lets Vercel/Next.js edge handle transport compression). */
export const apiApp = createApiApp({ allowPrecompressedGzip: false });

/** Used by the standalone Bun gateway (serves precompressed gzip buffers directly). */
export const directApiApp = createApiApp({ allowPrecompressedGzip: true });
