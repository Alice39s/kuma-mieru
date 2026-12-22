import { createConfigError } from './errors';
import { ensureUTCTimezone } from './time';
import type { GlobalConfig, HeartbeatData, Incident, Maintenance, PreloadData } from './types';

export function processHeartbeatData(data: HeartbeatData): HeartbeatData {
  const processed: HeartbeatData = {};
  for (const [key, heartbeats] of Object.entries(data)) {
    processed[key] = heartbeats.map(hb => ({
      ...hb,
      time: ensureUTCTimezone(hb.time),
    }));
  }
  return processed;
}

export function processMaintenanceData(
  maintenanceList: Maintenance[],
  now: number = Date.now()
): Maintenance[] {
  return maintenanceList.map(maintenance => {
    const processed: Maintenance = {
      ...maintenance,
    };

    if (maintenance.timeslotList && maintenance.timeslotList.length > 0) {
      processed.timeslotList = maintenance.timeslotList.map(slot => ({
        startDate: ensureUTCTimezone(slot.startDate),
        endDate: ensureUTCTimezone(slot.endDate),
      }));
    }

    if (processed.timeslotList && processed.timeslotList.length > 0) {
      const firstSlot = processed.timeslotList[0];
      if (firstSlot) {
        const startTime = new Date(firstSlot.startDate).getTime();
        const endTime = new Date(firstSlot.endDate).getTime();

        if (now >= startTime && now < endTime) {
          processed.status = 'under-maintenance';
        } else if (now < startTime) {
          processed.status = 'scheduled';
        } else if (now >= endTime) {
          processed.status = 'ended';
        }
      }
    }

    return processed;
  });
}

export function normalizeIncidents(
  preloadData: Pick<PreloadData, 'incident' | 'incidents'>
): Incident[] {
  const rawIncidents = Array.isArray(preloadData.incidents)
    ? preloadData.incidents
    : preloadData.incident
      ? [preloadData.incident]
      : [];

  return rawIncidents
    .filter(incident => Boolean(incident && incident.active !== false && incident.createdDate))
    .map(incident => ({
      ...incident,
      pin: Boolean(incident.pin),
      createdDate: ensureUTCTimezone(incident.createdDate),
      lastUpdatedDate: incident.lastUpdatedDate
        ? ensureUTCTimezone(incident.lastUpdatedDate)
        : null,
    }));
}

export interface BuildGlobalConfigOptions {
  iconOverride?: string;
  now?: number;
}

export function buildGlobalConfig(
  preloadData: PreloadData,
  options?: BuildGlobalConfigOptions
): GlobalConfig {
  if (!preloadData.config) {
    throw createConfigError('Configuration data is missing');
  }

  const requiredFields = ['slug', 'title', 'description', 'icon', 'theme'] as const;
  for (const field of requiredFields) {
    if (!(field in preloadData.config)) {
      throw createConfigError(`Configuration is missing required field: ${field}`);
    }
  }

  if (typeof preloadData.config.theme !== 'string') {
    throw createConfigError('Theme must be a string');
  }

  const theme =
    preloadData.config.theme === 'dark'
      ? 'dark'
      : preloadData.config.theme === 'light'
        ? 'light'
        : 'system';

  const maintenanceList = Array.isArray(preloadData.maintenanceList)
    ? processMaintenanceData(preloadData.maintenanceList, options?.now)
    : [];

  const incidents = normalizeIncidents(preloadData);

  return {
    config: {
      ...preloadData.config,
      icon: options?.iconOverride ?? preloadData.config.icon,
      theme,
    },
    incidents: incidents.length > 0 ? incidents : undefined,
    maintenanceList,
  };
}
