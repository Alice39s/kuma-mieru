import type {
  Heartbeat,
  HeartbeatData,
  MonitorGroup,
  MonitorStatusCounts,
  MonitorStatusKey,
} from '@/types/monitor';

export const getLatestHeartbeat = (heartbeats: Heartbeat[] | undefined) =>
  heartbeats && heartbeats.length > 0 ? heartbeats[heartbeats.length - 1] : undefined;

export const getMonitorStatusKey = (status?: Heartbeat['status']): MonitorStatusKey => {
  if (status === 1) return 'up';
  if (status === 0) return 'down';
  if (status === 2) return 'pending';
  if (status === 3) return 'maintenance';
  return 'unknown';
};

export const isAbnormalMonitorStatus = (status: MonitorStatusKey) => status !== 'up';

export const calculateMonitorStatusCounts = (
  monitorGroups: MonitorGroup[],
  heartbeatList: HeartbeatData
): MonitorStatusCounts => {
  const monitorIds = new Set<number>();

  monitorGroups.forEach(group => {
    group.monitorList.forEach(monitor => {
      monitorIds.add(monitor.id);
    });
  });

  const counts: MonitorStatusCounts = {
    total: monitorIds.size,
    up: 0,
    down: 0,
    pending: 0,
    maintenance: 0,
    unknown: 0,
    abnormal: 0,
  };

  monitorIds.forEach(monitorId => {
    const currentStatus = getMonitorStatusKey(getLatestHeartbeat(heartbeatList[monitorId])?.status);
    counts[currentStatus] += 1;

    if (isAbnormalMonitorStatus(currentStatus)) {
      counts.abnormal += 1;
    }
  });

  return counts;
};
