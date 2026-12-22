import type {
  Heartbeat,
  HeartbeatData,
  MonitorGroup,
  MonitorStatusCounts,
  MonitorStatusKey,
  SystemStatus,
} from './types';

export function getLatestHeartbeat(heartbeats: Heartbeat[] | undefined): Heartbeat | undefined {
  return heartbeats && heartbeats.length > 0 ? heartbeats[heartbeats.length - 1] : undefined;
}

export function getMonitorStatusKey(status?: Heartbeat['status']): MonitorStatusKey {
  if (status === 1) return 'up';
  if (status === 0) return 'down';
  if (status === 2) return 'pending';
  if (status === 3) return 'maintenance';
  return 'unknown';
}

export function getSystemStatus(counts: MonitorStatusCounts): SystemStatus {
  if (counts.total === 0) return 'unknown';
  if (counts.down === counts.total) return 'down';
  if (counts.down > 0) return 'warning';
  if (counts.pending > 0) return 'pending';
  if (counts.unknown > 0) return 'unknown';
  if (counts.maintenance > 0) return 'maintenance';
  return 'up';
}

export function calculateMonitorStatusCounts(
  monitorGroups: MonitorGroup[],
  heartbeatList: HeartbeatData
): MonitorStatusCounts {
  const monitorIds = new Set<number>();

  for (const group of monitorGroups) {
    for (const monitor of group.monitorList) {
      monitorIds.add(monitor.id);
    }
  }

  const counts: MonitorStatusCounts = {
    total: monitorIds.size,
    up: 0,
    down: 0,
    pending: 0,
    maintenance: 0,
    unknown: 0,
  };

  for (const monitorId of monitorIds) {
    const currentStatus = getMonitorStatusKey(getLatestHeartbeat(heartbeatList[monitorId])?.status);
    counts[currentStatus] += 1;
  }

  return counts;
}
