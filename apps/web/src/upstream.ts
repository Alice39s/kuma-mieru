import JSON5 from 'json5';
import type {
  Heartbeat,
  Incident,
  Maintenance,
  MonitorGroup,
  MonitoringData,
  PageConfig,
  PageTabMeta,
  PreloadData,
  RuntimeConfig,
  SiteConfigData,
} from './types';

export function ensureUTCTimezone(dateStr: string): string {
  if (!dateStr) return dateStr;
  if (dateStr.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(dateStr)) return dateStr;
  return `${dateStr.replace(' ', 'T')}Z`;
}

async function fetchWithRetry(
  url: string,
  timeoutMs: number,
  maxRetries: number,
  accept = 'application/json'
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: accept,
          'User-Agent': 'Kuma-Mieru/2.0',
        },
      });
      clearTimeout(timer);
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        return res;
      }
      lastError = new Error(`Upstream HTTP ${res.status} for ${url}`);
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
    }
  }
  throw new Error(
    `Request failed for ${url}: ${lastError instanceof Error ? lastError.message : String(lastError)}`
  );
}

const PRELOAD_SCRIPT_RE = /<script\b([^>]*\bid=["']preload-data["'][^>]*)>([\s\S]*?)<\/script>/i;
const DATA_JSON_RE = /\bdata-json=["']([^"']+)["']/i;
const WINDOW_PRELOAD_RE = /window\.preloadData\s*=\s*(\{[\s\S]*\})\s*;?/;

function parseJsonOrJson5(raw: string): PreloadData {
  try {
    return JSON.parse(raw) as PreloadData;
  } catch {
    return JSON5.parse<PreloadData>(raw);
  }
}

export function extractPreloadFromHtml(html: string): PreloadData {
  const scriptMatch = html.match(PRELOAD_SCRIPT_RE);
  if (scriptMatch) {
    const attrs = scriptMatch[1] ?? '';
    const inner = (scriptMatch[2] ?? '').trim();
    if (inner) {
      const assignMatch = inner.match(WINDOW_PRELOAD_RE);
      return parseJsonOrJson5(assignMatch?.[1] ?? inner);
    }
    const dataJson = attrs.match(DATA_JSON_RE)?.[1]?.trim();
    if (dataJson && dataJson !== '{}') {
      const decoded = dataJson
        .replaceAll('&quot;', '"')
        .replaceAll('&#39;', "'")
        .replaceAll('&amp;', '&');
      return parseJsonOrJson5(decoded);
    }
  }
  const legacyMatch = html.match(WINDOW_PRELOAD_RE);
  if (legacyMatch?.[1]) {
    return parseJsonOrJson5(legacyMatch[1]);
  }
  throw new Error('Preload data not found in upstream HTML');
}

/**
 * API-First fetcher: directly hits `/api/status-page/:slug` (pure JSON, 0 HTML parsing).
 * Falls back to HTML `preload-data` only if the JSON endpoint returns 404.
 */
export async function fetchStatusPagePreload(
  page: PageConfig,
  runtime: RuntimeConfig
): Promise<PreloadData> {
  const apiRes = await fetchWithRetry(
    page.statusApiEndpoint,
    runtime.requestTimeoutMs,
    runtime.requestRetryMax,
    'application/json'
  );

  if (apiRes.ok) {
    const json = (await apiRes.json()) as PreloadData;
    if (json && typeof json === 'object' && Array.isArray(json.publicGroupList)) {
      return json;
    }
  }

  const htmlRes = await fetchWithRetry(
    page.htmlEndpoint,
    runtime.requestTimeoutMs,
    runtime.requestRetryMax,
    'text/html'
  );
  if (!htmlRes.ok) {
    throw new Error(`Upstream status page failed (${htmlRes.status}) for ${page.pageId}`);
  }
  return extractPreloadFromHtml(await htmlRes.text());
}

export async function fetchHeartbeats(
  page: PageConfig,
  runtime: RuntimeConfig
): Promise<MonitoringData> {
  const res = await fetchWithRetry(
    page.apiEndpoint,
    runtime.requestTimeoutMs,
    runtime.requestRetryMax,
    'application/json'
  );
  if (!res.ok) {
    throw new Error(`Upstream heartbeat failed (${res.status}) for ${page.pageId}`);
  }

  const raw = (await res.json()) as MonitoringData;
  const heartbeatList: Record<string, Heartbeat[]> = {};
  for (const [id, list] of Object.entries(raw.heartbeatList ?? {})) {
    heartbeatList[id] = list.map(hb => ({
      ...hb,
      time: ensureUTCTimezone(hb.time),
    }));
  }

  return {
    heartbeatList,
    uptimeList: raw.uptimeList ?? {},
  };
}

export function processMaintenanceList(list: Maintenance[] | undefined): Maintenance[] {
  if (!Array.isArray(list)) return [];
  const now = Date.now();
  return list.map(item => {
    const slots = item.timeslotList?.map(slot => ({
      startDate: ensureUTCTimezone(slot.startDate),
      endDate: ensureUTCTimezone(slot.endDate),
    }));
    let status = item.status;
    if (slots && slots.length > 0) {
      const start = Date.parse(slots[0].startDate);
      const end = Date.parse(slots[0].endDate);
      if (now >= start && now < end) status = 'under-maintenance';
      else if (now < start) status = 'scheduled';
      else status = 'ended';
    }
    return { ...item, timeslotList: slots, status };
  });
}

export function processIncidents(preload: PreloadData): Incident[] {
  const raw = Array.isArray(preload.incidents)
    ? preload.incidents
    : preload.incident
      ? [preload.incident]
      : [];
  return raw
    .filter(item => item && item.active !== false && Boolean(item.createdDate))
    .map(item => ({
      ...item,
      pin: Boolean(item.pin),
      createdDate: ensureUTCTimezone(item.createdDate),
      lastUpdatedDate: item.lastUpdatedDate ? ensureUTCTimezone(item.lastUpdatedDate) : null,
    }));
}

export function buildSiteConfig(page: PageConfig, preload: PreloadData): SiteConfigData {
  const raw = preload.config ?? {};
  const theme = raw.theme === 'dark' ? 'dark' : raw.theme === 'light' ? 'light' : 'system';
  return {
    slug: raw.slug ?? page.pageId,
    title: raw.title || page.siteMeta.title,
    description: raw.description || page.siteMeta.description,
    icon: `/api/icon?pageId=${encodeURIComponent(page.pageId)}`,
    theme,
    published: raw.published ?? true,
    showTags: raw.showTags ?? true,
    customCSS: raw.customCSS ?? '',
    footerText: raw.footerText ?? '',
    showPoweredBy: raw.showPoweredBy ?? false,
    googleAnalyticsId: raw.googleAnalyticsId ?? null,
    showCertificateExpiry: raw.showCertificateExpiry ?? false,
  };
}

export function buildTabMeta(
  page: PageConfig,
  preload: PreloadData | null,
  error?: unknown
): PageTabMeta {
  if (!preload) {
    return {
      id: page.pageId,
      title: page.siteMeta.title || page.pageId,
      description: page.siteMeta.description,
      icon: `/api/icon?pageId=${encodeURIComponent(page.pageId)}`,
      health: 'unavailable',
      failureMessage: error instanceof Error ? error.message : 'Unavailable',
    };
  }
  return {
    id: page.pageId,
    title: preload.config?.title?.trim() || page.siteMeta.title || page.pageId,
    description: preload.config?.description?.trim() || page.siteMeta.description,
    icon: `/api/icon?pageId=${encodeURIComponent(page.pageId)}`,
    health: 'healthy',
  };
}

export interface MonitorPayload {
  monitorGroups: MonitorGroup[];
  data: MonitoringData;
  success: boolean;
  status: 'ok' | 'all_failed';
  error?: string;
  timestamp: number;
}
