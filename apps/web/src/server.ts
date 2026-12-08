import {
  buildPrecompressedPayload,
  createSwrCache,
  servePrecompressed,
  type PrecompressedPayload,
} from './cache';
import { loadRuntimeConfig, normalizeBaseUrl } from './config';
import {
  API_CACHE_CONTROL,
  buildSecurityHeaders,
  ICON_CACHE_CONTROL,
  NO_STORE_CACHE_CONTROL,
  renderSafeMarkdown,
} from './security';
import type { MonitoringData, PageConfig, PreloadData, RuntimeConfig } from './types';
import {
  buildSiteConfig,
  buildTabMeta,
  fetchHeartbeats,
  fetchStatusPagePreload,
  processIncidents,
  processMaintenanceList,
} from './upstream';
import { APP_CSS, APP_JS, renderHtmlShell } from './ui';

const FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#16a34a"/><path d="M18 33l10 10 18-22" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const MAX_ICON_BYTES = 2 * 1024 * 1024;

export function createAppHandler(runtime: RuntimeConfig) {
  const secHeaders = buildSecurityHeaders(runtime.allowEmbedding);
  const preloadCache = createSwrCache<PreloadData>(runtime.upstreamCacheTtlMs);
  const heartbeatCache = createSwrCache<MonitoringData>(runtime.upstreamCacheTtlMs);
  const iconCache = createSwrCache<PrecompressedPayload>(
    Math.max(runtime.upstreamCacheTtlMs * 20, 300_000)
  );
  const monitorPayloadCache = createSwrCache<PrecompressedPayload>(runtime.upstreamCacheTtlMs);
  const configPayloadCache = createSwrCache<PrecompressedPayload>(runtime.upstreamCacheTtlMs);

  const staticCss = buildPrecompressedPayload(
    APP_CSS,
    'text/css; charset=utf-8',
    200,
    'public, max-age=31536000, immutable'
  );
  const staticJs = buildPrecompressedPayload(
    APP_JS,
    'application/javascript; charset=utf-8',
    200,
    'public, max-age=31536000, immutable'
  );
  const fallbackIcon = buildPrecompressedPayload(
    FALLBACK_SVG,
    'image/svg+xml',
    200,
    ICON_CACHE_CONTROL
  );
  const htmlShells = new Map<string, PrecompressedPayload>();
  for (const [id, page] of runtime.pages) {
    htmlShells.set(
      id,
      buildPrecompressedPayload(
        renderHtmlShell(page, runtime),
        'text/html; charset=utf-8',
        200,
        'public, max-age=300, stale-while-revalidate=60'
      )
    );
  }

  function resolvePage(rawPageId: string | null): PageConfig | undefined {
    const id = rawPageId?.trim() || runtime.defaultPageId;
    return runtime.pages.get(id);
  }

  function getPreload(page: PageConfig): Promise<PreloadData> {
    return preloadCache.get(page.pageId, () => fetchStatusPagePreload(page, runtime));
  }

  function getHeartbeats(page: PageConfig): Promise<MonitoringData> {
    return heartbeatCache.get(page.pageId, () => fetchHeartbeats(page, runtime));
  }

  async function buildMonitorBody(page: PageConfig): Promise<{ body: string; status: number }> {
    try {
      const [preload, monitoring] = await Promise.all([getPreload(page), getHeartbeats(page)]);
      return {
        status: 200,
        body: JSON.stringify({
          monitorGroups: preload.publicGroupList ?? [],
          data: monitoring,
          success: true,
          status: 'ok',
          timestamp: Date.now(),
        }),
      };
    } catch (err) {
      return {
        status: 503,
        body: JSON.stringify({
          monitorGroups: [],
          data: { heartbeatList: {}, uptimeList: {} },
          success: false,
          status: 'all_failed',
          error: err instanceof Error ? err.message : 'Upstream error',
          timestamp: Date.now(),
        }),
      };
    }
  }

  async function buildConfigBody(page: PageConfig): Promise<{ body: string; status: number }> {
    try {
      const tabs = await Promise.all(
        runtime.pageIds.map(async id => {
          const p = runtime.pages.get(id)!;
          try {
            return buildTabMeta(p, await getPreload(p));
          } catch (err) {
            return buildTabMeta(p, null, err);
          }
        })
      );
      const preload = await getPreload(page);
      const incidents = processIncidents(preload).map(inc => ({
        ...inc,
        contentHtml: renderSafeMarkdown(inc.content),
      }));
      const maintenanceList = processMaintenanceList(preload.maintenanceList).map(m => ({
        ...m,
        descriptionHtml: renderSafeMarkdown(m.description),
      }));
      const failedCount = tabs.filter(x => x.health === 'unavailable').length;
      const matrixStatus =
        failedCount === tabs.length ? 'all_failed' : failedCount > 0 ? 'partial_failed' : 'ok';

      return {
        status: 200,
        body: JSON.stringify({
          config: buildSiteConfig(page, preload),
          incidents: incidents.length > 0 ? incidents : undefined,
          maintenanceList,
          success: true,
          status: 'ok',
          pageTabs: tabs,
          matrixStatus,
          timestamp: Date.now(),
        }),
      };
    } catch (err) {
      return {
        status: 503,
        body: JSON.stringify({
          config: buildSiteConfig(page, { config: {}, publicGroupList: [], maintenanceList: [] }),
          maintenanceList: [],
          success: false,
          status: 'all_failed',
          pageTabs: [],
          matrixStatus: 'all_failed',
          error: err instanceof Error ? err.message : 'Upstream error',
          timestamp: Date.now(),
        }),
      };
    }
  }

  async function handleIcon(req: Request, page: PageConfig): Promise<Response> {
    const payload = await iconCache.get(page.pageId, async () => {
      try {
        const preload = await getPreload(page);
        const rawIcon = (preload.config?.icon || page.siteMeta.icon || '').trim();
        if (
          !rawIcon ||
          rawIcon === '/icon.svg' ||
          rawIcon.startsWith('data:') ||
          rawIcon.startsWith('//')
        ) {
          return fallbackIcon;
        }
        const base = normalizeBaseUrl(page.baseUrl);
        const baseOrigin = new URL(base).origin;
        const target = /^https?:\/\//i.test(rawIcon)
          ? rawIcon
          : `${base}/${rawIcon.replace(/^\/+/, '')}`;
        if (new URL(target).origin !== baseOrigin) return fallbackIcon;

        const res = await fetch(target, { headers: { Accept: 'image/*,*/*;q=0.8' } });
        if (!res.ok) return fallbackIcon;
        const ct = res.headers.get('content-type') || '';
        if (!ct.startsWith('image/')) return fallbackIcon;
        const buf = new Uint8Array(await res.arrayBuffer());
        if (buf.byteLength === 0 || buf.byteLength > MAX_ICON_BYTES) return fallbackIcon;
        return buildPrecompressedPayload(buf, ct, 200, ICON_CACHE_CONTROL);
      } catch {
        return fallbackIcon;
      }
    });
    return servePrecompressed(req, payload, secHeaders);
  }

  function jsonResponse(body: string, status: number, cacheControl: string): Response {
    return new Response(body, {
      status,
      headers: {
        ...secHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': cacheControl,
      },
    });
  }

  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;

    if (pathname === '/api/health') {
      return jsonResponse(
        JSON.stringify({
          status: 'ok',
          uptime: process.uptime(),
          success: true,
          timestamp: Date.now(),
        }),
        200,
        NO_STORE_CACHE_CONTROL
      );
    }

    if (pathname === '/assets/app.css') {
      return servePrecompressed(req, staticCss, secHeaders);
    }

    if (pathname === '/assets/app.js') {
      return servePrecompressed(req, staticJs, secHeaders);
    }

    if (pathname === '/icon.svg') {
      return servePrecompressed(req, fallbackIcon, secHeaders);
    }

    if (pathname === '/api/monitor') {
      const page = resolvePage(url.searchParams.get('pageId'));
      if (!page) {
        return jsonResponse(
          JSON.stringify({ success: false, status: 'all_failed', error: 'Invalid pageId' }),
          404,
          NO_STORE_CACHE_CONTROL
        );
      }
      if (runtime.zeroCopyMode) {
        const payload = await monitorPayloadCache.get(page.pageId, async () => {
          const { body, status } = await buildMonitorBody(page);
          return buildPrecompressedPayload(
            body,
            'application/json; charset=utf-8',
            status,
            status === 200 ? API_CACHE_CONTROL : NO_STORE_CACHE_CONTROL
          );
        });
        return servePrecompressed(req, payload, secHeaders);
      }
      const { body, status } = await buildMonitorBody(page);
      return jsonResponse(
        body,
        status,
        status === 200 ? API_CACHE_CONTROL : NO_STORE_CACHE_CONTROL
      );
    }

    if (pathname === '/api/config') {
      const page = resolvePage(url.searchParams.get('pageId'));
      if (!page) {
        return jsonResponse(
          JSON.stringify({ success: false, status: 'all_failed', error: 'Invalid pageId' }),
          404,
          NO_STORE_CACHE_CONTROL
        );
      }
      if (runtime.zeroCopyMode) {
        const payload = await configPayloadCache.get(page.pageId, async () => {
          const { body, status } = await buildConfigBody(page);
          return buildPrecompressedPayload(
            body,
            'application/json; charset=utf-8',
            status,
            status === 200 ? API_CACHE_CONTROL : NO_STORE_CACHE_CONTROL
          );
        });
        return servePrecompressed(req, payload, secHeaders);
      }
      const { body, status } = await buildConfigBody(page);
      return jsonResponse(
        body,
        status,
        status === 200 ? API_CACHE_CONTROL : NO_STORE_CACHE_CONTROL
      );
    }

    if (pathname === '/api/icon') {
      const page =
        resolvePage(url.searchParams.get('pageId')) ?? runtime.pages.get(runtime.defaultPageId)!;
      return handleIcon(req, page);
    }

    if (pathname === '/api/manage-status-page') {
      const page = resolvePage(url.searchParams.get('pageId'));
      if (!page || !page.isEditThisPage) {
        return Response.redirect(new URL('/', url).toString(), 307);
      }
      return Response.redirect(`${normalizeBaseUrl(page.baseUrl)}/manage-status-page`, 307);
    }

    const pageIdFromPath =
      pathname === '/' ? runtime.defaultPageId : decodeURIComponent(pathname.slice(1));
    const pageShell = htmlShells.get(pageIdFromPath);
    if (pageShell) {
      if (runtime.zeroCopyMode) {
        return servePrecompressed(req, pageShell, secHeaders);
      }
      const page = runtime.pages.get(pageIdFromPath)!;
      return new Response(renderHtmlShell(page, runtime), {
        status: 200,
        headers: {
          ...secHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=60',
        },
      });
    }

    return new Response('Not Found', { status: 404, headers: secHeaders });
  };
}

if (import.meta.main) {
  const runtime = loadRuntimeConfig();
  const fetchHandler = createAppHandler(runtime);
  const server = Bun.serve({
    port: runtime.port,
    hostname: runtime.hostname,
    fetch: fetchHandler,
  });
  console.log(
    `kuma-mieru-core listening on http://${server.hostname}:${server.port} (pages=${runtime.pageIds.join(',')}, zeroCopy=${runtime.zeroCopyMode})`
  );
}
