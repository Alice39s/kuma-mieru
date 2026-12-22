import { MONITOR_STATUS_VISUAL } from '@/constants/monitor';
import type { Heartbeat } from '@/types/monitor';
import { getLatestHeartbeat, getMonitorStatusKey } from '@/utils/monitor-status';

export const getMonitorCardStatusMeta = (heartbeats: Heartbeat[]) => {
  const currentStatus = getMonitorStatusKey(getLatestHeartbeat(heartbeats)?.status);

  return {
    currentStatus,
    statusVisual: MONITOR_STATUS_VISUAL[currentStatus],
  };
};

export const getUptimeRingData = (uptime24h: number, ringFill: string) => [
  {
    value: uptime24h * 100,
    fill: ringFill,
  },
];

export const getMonitorDetailPath = (monitorId: number, pageId: string) =>
  `/monitor/${monitorId}?pageId=${encodeURIComponent(pageId)}`;

export const getTagChipStyle = (tagColor: string) => ({
  backgroundColor: `${tagColor}15`,
  color: tagColor,
});
