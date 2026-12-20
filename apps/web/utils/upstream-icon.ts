import { normalizeBaseUrl } from './url';

const FALLBACK_ICON = '/icon.svg';

/**
 * Resolves an upstream Uptime Kuma icon path or URL against the configured status page base URL.
 * Rejects cross-origin absolute URLs and avoids duplicating a shared subpath prefix such as
 * `/kuma-mieru-mock` when the upstream payload already includes it.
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
