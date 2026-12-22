import type { Heartbeat, Monitor } from '@kuma-mieru/core';

export type {
  Heartbeat,
  HeartbeatData,
  Incident,
  Monitor,
  MonitorGroup,
  MonitoringData,
  MonitorResponse,
  MonitorStatusCounts,
  MonitorStatusKey,
  MonitorTag,
  UptimeData,
} from '@kuma-mieru/core';

/*
 * Monitor Card Props
 */
export interface MonitorCardProps {
  monitor: Monitor;
  heartbeats: Heartbeat[];
  uptime24h: number;
  isHome?: boolean;
  isLiteView?: boolean;
  disableViewToggle?: boolean;
}

export interface StatusVisualConfig {
  chartColor: 'success' | 'warning' | 'danger' | 'primary' | 'default';
  ringFill: string;
  iconClassName: string;
  valueClassName: string;
}
