import { DEFAULT_SITE_ICON } from '@/config/defaults';
import { buildIconProxyUrl } from '@/utils/icon-proxy';
import type { SystemStatus } from '@/utils/monitor-status';

export type KumaPose = SystemStatus | 'brand' | 'search';

export function kumaIcon(pose: KumaPose) {
  return `/kuma/${pose}.svg`;
}

export function getPageIcon(pageId: string, icon?: string, status?: SystemStatus) {
  if (status && status !== 'up') return kumaIcon(status);

  if (icon && icon !== DEFAULT_SITE_ICON) {
    return buildIconProxyUrl(pageId);
  }

  return kumaIcon(status ?? 'brand');
}
