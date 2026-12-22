'use client';

import { KumaMark } from '@/components/basic/KumaMark';
import { usePageConfig } from '@/components/context/PageConfigContext';
import type { Messages } from '@/utils/i18n/messages';
import { getPageIcon } from '@/utils/kuma-icon';
import {
  calculateMonitorStatusCounts,
  getSystemStatus,
  type SystemStatus,
} from '@/utils/monitor-status';
import { useTranslations } from 'next-intl';
import { useMonitorData } from '../utils/swr';

const STATUS_LABELS = {
  up: 'systemNormal',
  warning: 'systemWarning',
  down: 'systemError',
  pending: 'systemPending',
  maintenance: 'systemMaintenance',
  unknown: 'systemUnknown',
} as const satisfies Record<SystemStatus, keyof Messages['status']>;

export function SystemStatusAlert() {
  const t = useTranslations('status');
  const { pageId, siteMeta } = usePageConfig();
  const { monitoringData, monitorGroups, isLoading, isError } = useMonitorData();
  const counts = calculateMonitorStatusCounts(monitorGroups, monitoringData.heartbeatList);
  const status = isError || isLoading ? 'unknown' : getSystemStatus(counts);
  const statusToken = `--km-status-${status === 'warning' ? 'pending' : status}`;
  const count = counts[status === 'warning' ? 'down' : status];
  const favicon = getPageIcon(pageId, siteMeta.icon, isLoading ? undefined : status);

  return (
    <div
      className="km-status-banner w-full min-w-0 py-3 md:py-3.5 px-4 md:px-6 mx-auto my-4 border transition-colors"
      style={
        {
          '--km-banner-bg': `hsl(var(${statusToken}) / 0.14)`,
          '--km-banner-border': `hsl(var(${statusToken}) / 0.36)`,
          '--km-banner-accent': `hsl(var(${statusToken}))`,
          '--km-banner-bg-image': `linear-gradient(110deg, hsl(var(${statusToken}) / 0.18) 0%, hsl(var(${statusToken}) / 0.05) 60%, transparent 100%)`,
        } as React.CSSProperties
      }
    >
      <link rel="icon" href={favicon} />
      <div className="mx-auto flex max-w-(--breakpoint-xl) items-center gap-3 max-[20rem]:flex-col max-[20rem]:items-start">
        <span className="km-status-icon-wrap shrink-0 rounded-full">
          <KumaMark pose={isLoading ? 'brand' : status} size={48} className="size-10 md:size-12" />
        </span>
        <h1
          aria-live="polite"
          aria-atomic="true"
          className="flex min-w-0 flex-wrap items-baseline gap-x-2 wrap-anywhere text-foreground font-semibold text-lg md:text-xl tracking-tight"
        >
          {isLoading ? t('loading') : t(STATUS_LABELS[status])}
          {!isLoading && !isError && counts.total > 0 && (
            <span className="km-numeric whitespace-nowrap text-default-700 text-sm md:text-base font-medium">
              ({count}/{counts.total})
            </span>
          )}
        </h1>
      </div>
    </div>
  );
}

export default SystemStatusAlert;
