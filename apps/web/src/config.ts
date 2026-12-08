import type { PageConfig, RuntimeConfig } from './types';

function readEnv(env: Record<string, string | undefined>, ...keys: string[]): string {
  for (const key of keys) {
    const val = env[key]?.trim();
    if (val) return val;
  }
  return '';
}

function parseBool(value: string, fallback: boolean): boolean {
  if (!value) return fallback;
  const lower = value.toLowerCase();
  if (lower === 'true' || lower === '1') return true;
  if (lower === 'false' || lower === '0') return false;
  return fallback;
}

function parseIntClamped(value: string, fallback: number, min: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function parseStatusUrl(raw: string): { baseUrl: string; pageId: string } | null {
  try {
    const parsed = new URL(raw.trim());
    const segments = parsed.pathname.split('/').filter(Boolean);
    const statusIdx = segments.lastIndexOf('status');
    if (statusIdx === -1 || statusIdx + 1 >= segments.length) return null;
    const pageId = decodeURIComponent(segments[statusIdx + 1]);
    const prefix = segments.slice(0, statusIdx).join('/');
    const baseUrl = normalizeBaseUrl(`${parsed.origin}${prefix ? `/${prefix}` : ''}`);
    return pageId ? { baseUrl, pageId } : null;
  } catch {
    return null;
  }
}

export function loadRuntimeConfig(
  env: Record<string, string | undefined> = process.env
): RuntimeConfig {
  const isEditThisPage = parseBool(
    readEnv(env, 'KUMA_MIERU_EDIT_THIS_PAGE', 'FEATURE_EDIT_THIS_PAGE'),
    false
  );
  const isShowStarButton = parseBool(
    readEnv(env, 'KUMA_MIERU_SHOW_STAR_BUTTON', 'FEATURE_SHOW_STAR_BUTTON'),
    true
  );
  const siteMeta = {
    title: readEnv(env, 'KUMA_MIERU_TITLE', 'FEATURE_TITLE') || 'Kuma Mieru',
    description:
      readEnv(env, 'KUMA_MIERU_DESCRIPTION', 'FEATURE_DESCRIPTION') ||
      'A beautiful and modern uptime monitoring dashboard',
    icon: readEnv(env, 'KUMA_MIERU_ICON', 'FEATURE_ICON') || '/icon.svg',
  };

  const entries: Array<{ baseUrl: string; pageId: string }> = [];
  const multiUrls = readEnv(env, 'UPTIME_KUMA_URLS');
  if (multiUrls) {
    for (const part of multiUrls.split('|')) {
      const parsed = parseStatusUrl(part);
      if (parsed) entries.push(parsed);
    }
  } else {
    const baseUrl = normalizeBaseUrl(
      readEnv(env, 'UPTIME_KUMA_BASE_URL') || 'https://whimsical-sopapillas-78abba.netlify.app'
    );
    const ids = (readEnv(env, 'PAGE_ID') || 'demo')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    for (const pageId of ids) {
      entries.push({ baseUrl, pageId });
    }
  }

  const pages = new Map<string, PageConfig>();
  const pageIds: string[] = [];

  for (const { baseUrl, pageId } of entries) {
    if (pages.has(pageId)) continue;
    pageIds.push(pageId);
    const encodedId = encodeURIComponent(pageId);
    pages.set(pageId, {
      baseUrl,
      pageId,
      statusApiEndpoint: `${baseUrl}/api/status-page/${encodedId}`,
      apiEndpoint: `${baseUrl}/api/status-page/heartbeat/${encodedId}`,
      htmlEndpoint: `${baseUrl}/status/${encodedId}`,
      isEditThisPage,
      isShowStarButton,
      siteMeta,
    });
  }

  if (pageIds.length === 0) {
    throw new Error('No valid status page configured via UPTIME_KUMA_URLS or UPTIME_KUMA_BASE_URL');
  }

  return {
    defaultPageId: pageIds[0],
    pageIds,
    pages,
    upstreamCacheTtlMs: parseIntClamped(readEnv(env, 'UPSTREAM_CACHE_TTL_MS'), 15000, 0),
    requestTimeoutMs: parseIntClamped(readEnv(env, 'REQUEST_TIMEOUT_MS'), 8000, 500),
    requestRetryMax: parseIntClamped(readEnv(env, 'REQUEST_RETRY_MAX'), 2, 0),
    allowEmbedding: readEnv(env, 'ALLOW_EMBEDDING') || 'false',
    zeroCopyMode: parseBool(readEnv(env, 'ZERO_COPY_MODE'), true),
    port: parseIntClamped(readEnv(env, 'PORT'), 3000, 1),
    hostname: readEnv(env, 'HOSTNAME') || '0.0.0.0',
  };
}
