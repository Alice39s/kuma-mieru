import { getConfig } from '@/config/api';
import { createSwrCache } from '@/server/cache';
import { getPreloadData } from '@/services/config.server';
import type { Config } from '@/types/config';
import type { HeartbeatData, MonitorGroup, MonitoringData, UptimeData } from '@/types/monitor';
import type { PageFailureType } from '@/types/page';
import { customFetchOptions, ensureUTCTimezone, upstreamCacheTtlMs } from './utils/common';
import { customFetch } from './utils/fetch';
import { classifyRequestError } from './utils/request-error';

const heartbeatCache = createSwrCache<MonitoringData>(upstreamCacheTtlMs);

/**
 * Process heartbeat data to ensure UTC timezone
 * @param data - Heartbeat data
 * @returns Heartbeat data with UTC timezone
 */
function processHeartbeatData(data: HeartbeatData): HeartbeatData {
  const processed: HeartbeatData = {};
  for (const [key, heartbeats] of Object.entries(data)) {
    processed[key] = heartbeats.map(hb => ({
      ...hb,
      time: ensureUTCTimezone(hb.time),
    }));
  }
  return processed;
}

class MonitorDataError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'MonitorDataError';
  }
}

export interface MonitoringDataResult {
  success: boolean;
  status: 'ok' | 'all_failed';
  data: {
    monitorGroups: MonitorGroup[];
    data: MonitoringData;
  };
  failureType?: PageFailureType;
  error?: string;
}

function createFallbackMonitoringData() {
  return {
    monitorGroups: [],
    data: { heartbeatList: {}, uptimeList: {} },
  };
}

export async function getMonitoringData(pageId?: string): Promise<{
  monitorGroups: MonitorGroup[];
  data: MonitoringData;
}> {
  const result = await getMonitoringDataResult(pageId);
  return result.data;
}

async function fetchHeartbeatData(config: Config): Promise<MonitoringData> {
  const apiResponse = await customFetch(config.apiEndpoint, customFetchOptions);

  if (!apiResponse.ok) {
    throw new MonitorDataError(
      `API request failed: ${apiResponse.status} ${apiResponse.statusText}`
    );
  }

  try {
    const rawData = (await apiResponse.json()) as {
      heartbeatList: HeartbeatData;
      uptimeList: UptimeData;
    };

    if (!rawData || typeof rawData !== 'object') {
      throw new MonitorDataError('Monitor data must be an object');
    }

    if (!('heartbeatList' in rawData) || !('uptimeList' in rawData)) {
      throw new MonitorDataError('Monitor data is missing required fields');
    }

    if (typeof rawData.heartbeatList !== 'object' || typeof rawData.uptimeList !== 'object') {
      throw new MonitorDataError('Heartbeat list and uptime list must be objects');
    }

    return {
      ...rawData,
      heartbeatList: processHeartbeatData(rawData.heartbeatList),
    };
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new MonitorDataError('Monitor data JSON parsing failed', error);
    }
    throw new MonitorDataError('Monitor data parsing failed', error);
  }
}

export async function getMonitoringDataResult(pageId?: string): Promise<MonitoringDataResult> {
  const config = getConfig(pageId);

  if (!config) {
    console.error('Invalid status page id received for monitoring data', {
      pageId,
    });
    return {
      success: false,
      status: 'all_failed',
      data: createFallbackMonitoringData(),
      failureType: 'unknown',
      error: `Invalid status page id: ${pageId ?? 'undefined'}`,
    };
  }

  try {
    const [preloadResult, heartbeatResult] = await Promise.allSettled([
      getPreloadData(config),
      heartbeatCache.get(config.apiEndpoint, () => fetchHeartbeatData(config)),
    ]);

    if (preloadResult.status === 'rejected') {
      throw preloadResult.reason;
    }

    const preloadData = preloadResult.value;

    if (!Array.isArray(preloadData.publicGroupList)) {
      throw new MonitorDataError('Monitor group data must be an array');
    }

    if (heartbeatResult.status === 'rejected') {
      throw heartbeatResult.reason;
    }

    return {
      success: true,
      status: 'ok',
      data: {
        monitorGroups: preloadData.publicGroupList,
        data: heartbeatResult.value,
      },
    };
  } catch (error) {
    console.error(
      'Failed to get monitoring data:',
      error instanceof MonitorDataError ? error.message : 'Unknown error',
      {
        error:
          error instanceof Error
            ? {
                name: error.name,
                message: error.message,
                stack: error.stack,
                cause: error.cause,
              }
            : error,
        endpoint: config.apiEndpoint,
      }
    );

    return {
      success: false,
      status: 'all_failed',
      data: createFallbackMonitoringData(),
      failureType: classifyRequestError(error),
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
