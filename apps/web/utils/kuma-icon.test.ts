import { describe, expect, test } from 'bun:test';
import { DEFAULT_SITE_ICON } from '@/config/defaults';
import type { Heartbeat, MonitorGroup } from '@/types/monitor';
import { getPageIcon, kumaIcon, type KumaPose } from './kuma-icon';
import { calculateMonitorStatusCounts, getSystemStatus } from './monitor-status';

const heartbeat = (status: Heartbeat['status']): Heartbeat => ({
  status,
  time: '2026-01-01 00:00:00',
  msg: '',
  ping: null,
});

const group: MonitorGroup = {
  id: 1,
  name: 'Services',
  weight: 1,
  monitorList: [
    { id: 1, name: 'Web', type: 'http', sendUrl: 0 },
    { id: 2, name: 'API', type: 'http', sendUrl: 0 },
  ],
};

describe('status banner and favicon', () => {
  test('follows the latest heartbeat and counts a shared monitor once', () => {
    const groups = [group, { ...group, id: 2, monitorList: [group.monitorList[0]] }];
    const data = { 1: [heartbeat(0)], 2: [heartbeat(1)] };
    const counts = calculateMonitorStatusCounts(groups, data);
    expect(counts.total).toBe(2);
    expect(getSystemStatus(counts)).toBe('warning');
    data[1].push(heartbeat(1));
    expect(getSystemStatus(calculateMonitorStatusCounts(groups, data))).toBe('up');
  });

  test('distinguishes downtime, retrying, maintenance and missing data', () => {
    const status = (first: Heartbeat['status'], second?: Heartbeat['status']) =>
      getSystemStatus(
        calculateMonitorStatusCounts([group], {
          1: [heartbeat(first)],
          2: second === undefined ? [] : [heartbeat(second)],
        })
      );

    expect(status(0, 0)).toBe('down');
    expect(status(0, 3)).toBe('warning');
    expect(status(0, 2)).toBe('warning');
    expect(status(2, 3)).toBe('pending');
    expect(status(3, 3)).toBe('maintenance');
    expect(status(3, 1)).toBe('maintenance');
    expect(status(1)).toBe('unknown');
    expect(getSystemStatus(calculateMonitorStatusCounts([], {}))).toBe('unknown');
  });

  test('keeps the site logo on recovery and scopes custom logos to their page', () => {
    expect(getPageIcon('a', DEFAULT_SITE_ICON)).toBe('/kuma/brand.svg');
    expect(getPageIcon('a', DEFAULT_SITE_ICON, 'up')).toBe('/kuma/up.svg');
    const custom = '/upload/custom.png';
    expect(getPageIcon('a b', custom)).toBe('/api/icon?pageId=a%20b');
    expect(getPageIcon('a b', custom, 'down')).toBe('/kuma/down.svg');
    expect(getPageIcon('a b', custom, 'up')).toBe('/api/icon?pageId=a%20b');
  });

  test('every pose resolves to a distinct local asset', async () => {
    const poses: KumaPose[] = [
      'brand',
      'up',
      'pending',
      'warning',
      'down',
      'maintenance',
      'unknown',
      'search',
    ];
    const assets = await Promise.all(
      poses.map(pose => Bun.file(`${import.meta.dir}/../public${kumaIcon(pose)}`).text())
    );
    expect(new Set(assets).size).toBe(poses.length);
  });
});
