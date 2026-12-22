import type { StatusPageEndpoints, StatusPageTarget } from './types';

const STATUS_SEGMENT = 'status';
const FALLBACK_ICON = '/icon.svg';

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
}

export function parseStatusPageUrl(rawUrl: string): StatusPageTarget {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid Uptime Kuma status page URL: ${rawUrl}`);
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  const statusIndex = segments.findIndex(segment => segment.toLowerCase() === STATUS_SEGMENT);

  if (statusIndex < 0 || statusIndex >= segments.length - 1) {
    throw new Error(
      `Expected status page URL like https://example.com/status/<pageId>, got: ${rawUrl}`
    );
  }

  const pageId = decodeURIComponent(segments[statusIndex + 1] ?? '').trim();
  if (!pageId) {
    throw new Error(`Empty page id in URL: ${rawUrl}`);
  }

  const basePathSegments = segments.slice(0, statusIndex);
  const basePath = basePathSegments.length > 0 ? `/${basePathSegments.join('/')}` : '';

  return {
    baseUrl: normalizeBaseUrl(`${parsed.origin}${basePath}`),
    pageId,
  };
}

export function buildStatusPageEndpoints(target: StatusPageTarget): StatusPageEndpoints {
  const baseUrl = normalizeBaseUrl(target.baseUrl);
  const encodedPageId = encodeURIComponent(target.pageId);

  return {
    baseUrl,
    pageId: target.pageId,
    htmlEndpoint: `${baseUrl}/status/${encodedPageId}`,
    heartbeatEndpoint: `${baseUrl}/api/status-page/heartbeat/${encodedPageId}`,
    apiEndpoint: `${baseUrl}/api/status-page/${encodedPageId}`,
  };
}

/**
 * Resolve an upstream Uptime Kuma icon path or URL against the status page base URL.
 * Rejects cross-origin absolute URLs and avoids duplicating a shared subpath prefix.
 */
export function resolveUpstreamIconUrl(icon: string, baseUrl: string): string | null {
  if (!icon || icon === FALLBACK_ICON || icon.startsWith('data:') || icon.startsWith('//')) {
    return null;
  }

  try {
    const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
    const parsedBase = new URL(normalizedBaseUrl);
    if (/^https?:\/\//i.test(icon)) {
      const parsed = new URL(icon);
      return parsed.origin === parsedBase.origin ? parsed.toString() : null;
    }

    const basePath = parsedBase.pathname.replace(/\/+$/, '');
    if (
      icon.startsWith('/') &&
      basePath &&
      (icon === basePath || icon.startsWith(`${basePath}/`))
    ) {
      return `${parsedBase.origin}${icon}`;
    }

    return `${normalizedBaseUrl}/${icon.replace(/^\/+/, '')}`;
  } catch {
    return null;
  }
}
