import { createSwrCache, type SwrCacheOptions } from './cache';
import { createConfigError, createMonitorDataError } from './errors';
import { resolvePreloadDataFromHtml } from './preload';
import { calculateMonitorStatusCounts, getSystemStatus } from './status';
import { buildGlobalConfig, processHeartbeatData, processMaintenanceData } from './transform';
import type {
  GlobalConfig,
  HeartbeatData,
  KumaFetchFn,
  Maintenance,
  MonitorGroup,
  MonitoringData,
  MonitorStatusCounts,
  PreloadData,
  PreloadLogger,
  StatusPageTarget,
  SystemStatus,
  UptimeData,
} from './types';
import { buildStatusPageEndpoints, resolveUpstreamIconUrl } from './url';

export interface KumaClientOptions {
  baseUrl?: string;
  pageId?: string;
  fetchFn?: KumaFetchFn;
  requestInit?: Record<string, unknown>;
  cacheTtlMs?: number;
  cacheOptions?: SwrCacheOptions;
  logger?: PreloadLogger;
}

export interface MonitoringSnapshot {
  monitorGroups: MonitorGroup[];
  data: MonitoringData;
  counts: MonitorStatusCounts;
  systemStatus: SystemStatus;
}

export interface KumaClient {
  getPreloadData(target?: Partial<StatusPageTarget>): Promise<PreloadData>;
  getHeartbeatData(target?: Partial<StatusPageTarget>): Promise<MonitoringData>;
  getGlobalConfig(target?: Partial<StatusPageTarget>): Promise<GlobalConfig>;
  getMaintenanceList(target?: Partial<StatusPageTarget>): Promise<Maintenance[]>;
  getMonitoringSnapshot(target?: Partial<StatusPageTarget>): Promise<MonitoringSnapshot>;
  getUpstreamIconUrl(target?: Partial<StatusPageTarget>): Promise<string | null>;
  clearCache(): void;
}

function isHeartbeatPayload(
  value: unknown
): value is { heartbeatList: HeartbeatData; uptimeList: UptimeData } {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    typeof record.heartbeatList === 'object' &&
    record.heartbeatList !== null &&
    typeof record.uptimeList === 'object' &&
    record.uptimeList !== null
  );
}

export function createKumaClient(options: KumaClientOptions = {}): KumaClient {
  const cacheTtlMs = options.cacheTtlMs ?? 15_000;
  const preloadCache = createSwrCache<PreloadData>(cacheTtlMs, options.cacheOptions);
  const heartbeatCache = createSwrCache<MonitoringData>(cacheTtlMs, options.cacheOptions);

  const effectiveFetch: KumaFetchFn = options.fetchFn ?? ((url, init) => fetch(url, init));

  function resolveTarget(target?: Partial<StatusPageTarget>): StatusPageTarget {
    const baseUrl = target?.baseUrl ?? options.baseUrl;
    const pageId = target?.pageId ?? options.pageId;

    if (!baseUrl) {
      throw createConfigError('Uptime Kuma baseUrl is required');
    }
    if (!pageId) {
      throw createConfigError('Uptime Kuma pageId is required');
    }

    return { baseUrl, pageId };
  }

  async function fetchPreload(target: StatusPageTarget): Promise<PreloadData> {
    const endpoints = buildStatusPageEndpoints(target);
    const htmlResponse = await effectiveFetch(endpoints.htmlEndpoint, options.requestInit);

    if (!htmlResponse.ok) {
      throw createConfigError(
        `Failed to fetch status page HTML (${endpoints.htmlEndpoint}): ${htmlResponse.status} ${htmlResponse.statusText}`
      );
    }

    const html = await htmlResponse.text();
    const resolved = await resolvePreloadDataFromHtml({
      html,
      baseUrl: endpoints.baseUrl,
      pageId: endpoints.pageId,
      fetchFn: effectiveFetch,
      requestInit: options.requestInit,
      logger: options.logger ?? {},
    });

    return resolved.data;
  }

  async function fetchHeartbeats(target: StatusPageTarget): Promise<MonitoringData> {
    const endpoints = buildStatusPageEndpoints(target);
    const response = await effectiveFetch(endpoints.heartbeatEndpoint, options.requestInit);

    if (!response.ok) {
      throw createMonitorDataError(
        `Heartbeat request failed (${endpoints.heartbeatEndpoint}): ${response.status} ${response.statusText}`
      );
    }

    let rawData: unknown;
    try {
      rawData = await response.json();
    } catch (error) {
      throw createMonitorDataError('Monitor data JSON parsing failed', error);
    }

    if (!isHeartbeatPayload(rawData)) {
      throw createMonitorDataError(
        'Monitor data must include heartbeatList and uptimeList objects'
      );
    }

    return {
      heartbeatList: processHeartbeatData(rawData.heartbeatList),
      uptimeList: rawData.uptimeList,
    };
  }

  async function getPreloadData(target?: Partial<StatusPageTarget>): Promise<PreloadData> {
    const resolved = resolveTarget(target);
    const endpoints = buildStatusPageEndpoints(resolved);
    return preloadCache.get(endpoints.htmlEndpoint, () => fetchPreload(resolved));
  }

  async function getHeartbeatData(target?: Partial<StatusPageTarget>): Promise<MonitoringData> {
    const resolved = resolveTarget(target);
    const endpoints = buildStatusPageEndpoints(resolved);
    return heartbeatCache.get(endpoints.heartbeatEndpoint, () => fetchHeartbeats(resolved));
  }

  return {
    getPreloadData,
    getHeartbeatData,

    async getGlobalConfig(target?: Partial<StatusPageTarget>): Promise<GlobalConfig> {
      const preloadData = await getPreloadData(target);
      return buildGlobalConfig(preloadData);
    },

    async getMaintenanceList(target?: Partial<StatusPageTarget>): Promise<Maintenance[]> {
      const preloadData = await getPreloadData(target);
      if (!Array.isArray(preloadData.maintenanceList)) {
        throw createMonitorDataError('Maintenance list data must be an array');
      }
      return processMaintenanceData(preloadData.maintenanceList);
    },

    async getMonitoringSnapshot(target?: Partial<StatusPageTarget>): Promise<MonitoringSnapshot> {
      const [preloadData, monitoringData] = await Promise.all([
        getPreloadData(target),
        getHeartbeatData(target),
      ]);

      if (!Array.isArray(preloadData.publicGroupList)) {
        throw createMonitorDataError('Monitor group data must be an array');
      }

      const counts = calculateMonitorStatusCounts(
        preloadData.publicGroupList,
        monitoringData.heartbeatList
      );

      return {
        monitorGroups: preloadData.publicGroupList,
        data: monitoringData,
        counts,
        systemStatus: getSystemStatus(counts),
      };
    },

    async getUpstreamIconUrl(target?: Partial<StatusPageTarget>): Promise<string | null> {
      const resolved = resolveTarget(target);
      const preloadData = await getPreloadData(resolved);
      const rawIcon = preloadData.config?.icon;
      if (typeof rawIcon !== 'string' || rawIcon.trim().length === 0) {
        return null;
      }
      return resolveUpstreamIconUrl(rawIcon.trim(), resolved.baseUrl);
    },

    clearCache() {
      preloadCache.clear();
      heartbeatCache.clear();
    },
  };
}
