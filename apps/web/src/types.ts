export interface PageConfig {
  readonly baseUrl: string;
  readonly pageId: string;
  readonly apiEndpoint: string;
  readonly statusApiEndpoint: string;
  readonly htmlEndpoint: string;
  readonly isEditThisPage: boolean;
  readonly isShowStarButton: boolean;
  readonly siteMeta: {
    readonly title: string;
    readonly description: string;
    readonly icon: string;
  };
}

export interface RuntimeConfig {
  readonly defaultPageId: string;
  readonly pageIds: readonly string[];
  readonly pages: ReadonlyMap<string, PageConfig>;
  readonly upstreamCacheTtlMs: number;
  readonly requestTimeoutMs: number;
  readonly requestRetryMax: number;
  readonly allowEmbedding: string;
  readonly zeroCopyMode: boolean;
  readonly port: number;
  readonly hostname: string;
}

export interface Heartbeat {
  status: number;
  time: string;
  msg: string;
  ping: number | null;
}

export interface MonitorTag {
  id: number;
  monitor_id: number;
  tag_id: number;
  value: string;
  name: string;
  color: string;
}

export interface Monitor {
  id: number;
  name: string;
  sendUrl?: number;
  type: string;
  url?: string;
  tags?: MonitorTag[];
}

export interface MonitorGroup {
  id: number;
  name: string;
  weight: number;
  monitorList: Monitor[];
}

export interface MaintenanceSlot {
  startDate: string;
  endDate: string;
}

export interface Maintenance {
  id: number;
  title: string;
  description: string;
  strategy: string;
  active: boolean;
  status?: string;
  timeslotList?: MaintenanceSlot[];
}

export interface Incident {
  id: number;
  style: string;
  title: string;
  content: string;
  pin: boolean;
  active?: boolean;
  createdDate: string;
  lastUpdatedDate?: string | null;
}

export interface SiteConfigData {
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

export interface PreloadData {
  config: Partial<SiteConfigData>;
  incident?: Incident | null;
  incidents?: Incident[];
  publicGroupList: MonitorGroup[];
  maintenanceList: Maintenance[];
}

export interface MonitoringData {
  heartbeatList: Record<string, Heartbeat[]>;
  uptimeList: Record<string, number>;
}

export interface PageTabMeta {
  id: string;
  title: string;
  description?: string;
  icon: string;
  health: 'healthy' | 'unavailable';
  failureMessage?: string;
}
