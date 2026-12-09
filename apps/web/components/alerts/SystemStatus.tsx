'use client';

import { calculateMonitorStatusCounts } from '@/utils/monitor-status';
import { cn } from '@heroui/react';
import { AlertTriangle, CheckCircle, Clock, type LucideIcon, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMonitorData } from '../utils/swr';

type BannerState = 'loading' | 'normal' | 'warning' | 'error' | 'unknown';

const STATUS_VAR_BY_STATE: Record<BannerState, string> = {
  loading: '--km-status-unknown',
  normal: '--km-status-up',
  warning: '--km-status-pending',
  error: '--km-status-down',
  unknown: '--km-status-unknown',
};

const STATUS_ICONS: Record<BannerState, LucideIcon> = {
  normal: CheckCircle,
  warning: AlertTriangle,
  error: X,
  unknown: AlertTriangle,
  loading: Clock,
};

export function SystemStatusAlert() {
  const t = useTranslations('status');
  const { monitoringData, monitorGroups, isLoading: isLoadingMonitors } = useMonitorData();

  const isLoading = isLoadingMonitors;

  const statusCounts = calculateMonitorStatusCounts(
    monitorGroups,
    monitoringData?.heartbeatList || {}
  );
  const totalMonitors = statusCounts.total;
  const affectedMonitors = statusCounts.abnormal;

  let bannerState: BannerState = 'normal';

  if (isLoading) {
    bannerState = 'loading';
  } else if (totalMonitors === 0) {
    bannerState = 'unknown';
  } else if (affectedMonitors === totalMonitors) {
    bannerState = 'error';
  } else if (affectedMonitors > 0) {
    bannerState = 'warning';
  }

  const statusToken = STATUS_VAR_BY_STATE[bannerState];
  const Icon = STATUS_ICONS[bannerState];

  const getStatusText = () => {
    if (isLoading) return t('loading');
    switch (bannerState) {
      case 'normal':
        return t('systemNormal');
      case 'warning':
        return t('systemWarning');
      case 'error':
        return t('systemError');
      default:
        return t('systemUnknown');
    }
  };

  return (
    <div
      className={cn(
        'km-status-banner relative overflow-hidden w-full py-3.5 md:py-4 px-4 md:px-6 mx-auto my-4 border transition-colors'
      )}
      style={
        {
          '--km-banner-bg': `hsl(var(${statusToken}) / 0.14)`,
          '--km-banner-border': `hsl(var(${statusToken}) / 0.36)`,
          '--km-banner-accent': `hsl(var(${statusToken}))`,
          '--km-banner-bg-image': `linear-gradient(110deg, hsl(var(${statusToken}) / 0.18) 0%, hsl(var(${statusToken}) / 0.05) 60%, transparent 100%)`,
        } as React.CSSProperties
      }
    >
      <div className="max-w-(--breakpoint-xl) mx-auto">
        <div className="flex flex-col items-center md:items-start">
          <div className="flex items-center relative z-10">
            <div className="relative mr-3.5">
              <div
                aria-hidden="true"
                className="km-status-pulse absolute -inset-1.5 rounded-full opacity-25 animate-ping"
                style={{
                  backgroundColor: `hsl(var(${statusToken}))`,
                  animationDuration: '3s',
                }}
              />
              <div
                className="km-status-icon-wrap relative z-10 flex h-10 w-10 items-center justify-center rounded-full border"
                style={{
                  backgroundColor: `hsl(var(${statusToken}) / 0.18)`,
                  borderColor: `hsl(var(${statusToken}) / 0.4)`,
                  color: `hsl(var(${statusToken}))`,
                }}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>
            <h1 className="text-foreground font-semibold text-lg md:text-xl tracking-tight">
              {isLoading ? (
                <div className="h-7 w-56 bg-default-200 rounded animate-pulse" />
              ) : (
                <>
                  {getStatusText()}
                  <span className="km-numeric text-default-500 text-sm md:text-base font-medium ml-2">
                    {`(${affectedMonitors}/${totalMonitors})`}
                  </span>
                </>
              )}
            </h1>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SystemStatusAlert;
