import type { MonitorStatusKey, StatusVisualConfig } from '@/types/monitor';

export const MONITOR_STATUS_VISUAL: Record<MonitorStatusKey, StatusVisualConfig> = {
  up: {
    chartColor: 'success',
    ringFill: 'hsl(var(--km-status-up))',
    iconClassName: 'text-success',
    valueClassName: 'text-success-600 dark:text-success-500',
  },
  down: {
    chartColor: 'danger',
    ringFill: 'hsl(var(--km-status-down))',
    iconClassName: 'text-danger',
    valueClassName: 'text-danger-600 dark:text-danger-500',
  },
  pending: {
    chartColor: 'warning',
    ringFill: 'hsl(var(--km-status-pending))',
    iconClassName: 'text-warning',
    valueClassName: 'text-warning-600 dark:text-warning-500',
  },
  maintenance: {
    chartColor: 'primary',
    ringFill: 'hsl(var(--km-status-maintenance))',
    iconClassName: 'text-[hsl(var(--km-status-maintenance))]',
    valueClassName: 'text-[hsl(var(--km-status-maintenance))]',
  },
  unknown: {
    chartColor: 'default',
    ringFill: 'hsl(var(--km-status-unknown))',
    iconClassName: 'text-default-500',
    valueClassName: 'text-default-500 dark:text-default-400',
  },
};
