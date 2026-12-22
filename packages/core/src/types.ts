/**
 * Monitor heartbeat entry returned by Uptime Kuma.
 */
export interface Heartbeat {
  status: 0 | 1 | 2 | 3; // 0: down, 1: up, 2: pending, 3: maintenance
  time: string;
  msg: string;
  ping: number | null; // latency in ms
}

export interface UptimeData {
  [key: string]: number; // Format: "{monitorId}_{hours}" -> uptime ratio
}

export interface MonitorTag {
  id: number;
  monitor_id: number;
  tag_id: number;
  name: string;
  value?: string;
  color: string;
}

export interface Monitor {
  id: number;
  name: string;
  sendUrl: number; // 0: no, 1: yes
  type:
    | 'keyword'
    | 'http'
    | 'ping'
    | 'port'
    | 'push'
    | 'socket'
    | 'sqlserver'
    | 'json-query'
    | 'real-browser'
    | 'kafka-producer'
    | 'redis'
    | 'radius'
    | 'mysql'
    | 'postgres'
    | 'gamedig'
    | 'dns'
    | 'steam'
    | 'mqtt'
    | 'tcp'
    | 'docker'
    // Uptime Kuma adds monitor types over time; `string & {}` keeps known names for autocompletion.
    | (string & {});
  url?: string;
  certExpiryDaysRemaining?: number;
  validCert?: boolean;
  tags?: MonitorTag[];
}

export interface MonitorGroup {
  id: number;
  name: string;
  weight: number;
  monitorList: Monitor[];
}

export interface HeartbeatData {
  [key: string]: Heartbeat[];
}

export interface MonitoringData {
  heartbeatList: HeartbeatData;
  uptimeList: UptimeData;
}

export interface Incident {
  id: number;
  style: 'info' | 'warning' | 'danger' | 'primary' | 'light' | 'dark';
  title: string;
  content: string;
  pin: number | boolean;
  createdDate: string;
  lastUpdatedDate: string | null;
  active?: boolean;
  status_page_id?: number;
}

export interface MonitorResponse {
  success: boolean;
  monitorGroups: MonitorGroup[];
  data: MonitoringData;
}

export type MonitorStatusKey = 'up' | 'down' | 'pending' | 'maintenance' | 'unknown';

export type SystemStatus = MonitorStatusKey | 'warning';

export interface MonitorStatusCounts {
  total: number;
  up: number;
  down: number;
  pending: number;
  maintenance: number;
  unknown: number;
}

export interface SiteConfig {
  slug: string;
  title: string;
  description: string;
  icon: string;
  theme: 'light' | 'dark' | 'system';
  published: boolean;
  showTags: boolean;
  customCSS: string;
  footerText: string;
  showPoweredBy: boolean;
  googleAnalyticsId: string | null;
  showCertificateExpiry: boolean;
}

export interface GlobalConfig {
  config: SiteConfig;
  incidents?: Incident[];
  maintenanceList?: Maintenance[];
}

export interface TimeObject {
  hours: number;
  minutes: number;
}

export interface TimeSlot {
  startDate: string;
  endDate: string;
}

export interface Maintenance {
  id: number;
  title: string;
  description: string;
  strategy: 'manual' | 'single' | 'scheduled' | 'recurring-interval' | (string & {});
  intervalDay: number;
  active: boolean;
  dateRange: string[];
  timeRange: TimeObject[];
  weekdays: number[];
  daysOfMonth: number[];
  timeslotList: TimeSlot[];
  cron: string;
  durationMinutes: number | null;
  timezone: string;
  timezoneOption: string;
  timezoneOffset: string;
  status: 'inactive' | 'under-maintenance' | 'scheduled' | 'ended' | 'unknown' | (string & {});
}

export interface PreloadData {
  config: {
    slug: string;
    title: string;
    description: string;
    icon: string;
    theme: string;
    published: boolean;
    showTags: boolean;
    customCSS: string;
    footerText: string;
    showPoweredBy: boolean;
    googleAnalyticsId: string | null;
    showCertificateExpiry: boolean;
  };
  publicGroupList: MonitorGroup[];
  maintenanceList: Maintenance[];
  incident?: Incident;
  incidents?: Incident[];
}

export type PageFailureType =
  | 'timeout'
  | 'network_reset'
  | 'http_4xx'
  | 'http_5xx'
  | 'parse_error'
  | 'unknown';

export type PageHealthStatus = 'healthy' | 'unavailable';

export interface PageTabMeta {
  id: string;
  title: string;
  description?: string;
  icon?: string;
  health: PageHealthStatus;
  failureType?: PageFailureType;
  failureMessage?: string;
  failureStatusCode?: number;
  failureStatusMessage?: string;
}

export interface PageTabsStatusMatrix {
  status: 'ok' | 'partial_failed' | 'all_failed';
  failedPageIds: string[];
}

export interface StatusPageTarget {
  baseUrl: string;
  pageId: string;
}

export interface StatusPageEndpoints {
  baseUrl: string;
  pageId: string;
  htmlEndpoint: string;
  heartbeatEndpoint: string;
  apiEndpoint: string;
}

export interface MinimalHttpResponse {
  ok: boolean;
  status: number;
  statusText: string;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
}

export type KumaFetchFn = (
  url: string,
  init?: Record<string, unknown>
) => Promise<MinimalHttpResponse>;

export interface PreloadLogger {
  debug?: (...args: unknown[]) => void;
  info?: (...args: unknown[]) => void;
  warn?: (...args: unknown[]) => void;
  error?: (...args: unknown[]) => void;
}
