/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
  buildTagImageUrl,
  formatImageTitle,
  isReleaseImagePath,
  renderUpgradeGuide,
  renderVisualsSection,
} from './release-notes';

describe('scripts/release-notes', () => {
  test('filters release images to allowed docs visual directories', () => {
    expect(isReleaseImagePath('docs/benchmarks/hono-bun-throughput-latency.png')).toBe(true);
    expect(isReleaseImagePath('docs/releases/v1.8.0-overview.webp')).toBe(true);
    expect(isReleaseImagePath('apps/web/public/icon.svg')).toBe(false);
    expect(isReleaseImagePath('docs/benchmarks/notes.md')).toBe(false);
  });

  test('formats known and generic image titles cleanly', () => {
    expect(formatImageTitle('docs/benchmarks/hono-bun-throughput-latency.png')).toBe(
      'Hono on Bun Gateway: Throughput & Latency'
    );
    expect(formatImageTitle('docs/releases/v1.9.0/01-theme-playground-md3.png')).toBe(
      'Theme Playground: Material Design 3 (Light Mode)'
    );
    expect(formatImageTitle('docs/releases/ssr-api-cpu-profile.png')).toBe('SSR API CPU Profile');
  });

  test('builds immutable tag-pinned raw GitHub image URLs', () => {
    expect(
      buildTagImageUrl(
        'Alice39s/kuma-mieru',
        '1.8.0',
        'docs/benchmarks/hono-bun-startup-footprint.png'
      )
    ).toBe(
      'https://raw.githubusercontent.com/Alice39s/kuma-mieru/v1.8.0/docs/benchmarks/hono-bun-startup-footprint.png'
    );
  });

  test('renders visuals section and upgrade guide', () => {
    const visuals = renderVisualsSection('Alice39s/kuma-mieru', '1.8.0', [
      'docs/benchmarks/hono-bun-throughput-latency.png',
    ]);
    expect(visuals).toContain('## 📊 Benchmarks & Visuals');
    expect(visuals).toContain(
      '![Hono on Bun Gateway: Throughput & Latency](https://raw.githubusercontent.com/Alice39s/kuma-mieru/v1.8.0/docs/benchmarks/hono-bun-throughput-latency.png)'
    );
    expect(renderVisualsSection('Alice39s/kuma-mieru', '1.8.0', [])).toBe('');

    const guide = renderUpgradeGuide('Alice39s/kuma-mieru');
    expect(guide).toContain('ghcr.io/alice39s/kuma-mieru:1');
    expect(guide).toContain('docker compose pull');
  });
});
