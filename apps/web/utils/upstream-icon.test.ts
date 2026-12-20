import { expect, test } from 'bun:test';
import { resolveUpstreamIconUrl } from './upstream-icon';

test('resolves subpath-prefixed icons without duplicating the base path', () => {
  expect(
    resolveUpstreamIconUrl(
      '/kuma-mieru-mock/icon.svg',
      'https://alice39s.github.io/kuma-mieru-mock'
    )
  ).toBe('https://alice39s.github.io/kuma-mieru-mock/icon.svg');
});

test('resolves relative icons under subpath base URLs', () => {
  expect(resolveUpstreamIconUrl('/upload/logo.png', 'https://status.example.com/kuma')).toBe(
    'https://status.example.com/kuma/upload/logo.png'
  );
  expect(resolveUpstreamIconUrl('upload/logo.png', 'https://status.example.com/kuma/')).toBe(
    'https://status.example.com/kuma/upload/logo.png'
  );
});

test('accepts same-origin absolute icons and rejects cross-origin or fallback icons', () => {
  expect(
    resolveUpstreamIconUrl(
      'https://alice39s.github.io/kuma-mieru-mock/icon.svg',
      'https://alice39s.github.io/kuma-mieru-mock'
    )
  ).toBe('https://alice39s.github.io/kuma-mieru-mock/icon.svg');
  expect(
    resolveUpstreamIconUrl(
      'https://evil.example/icon.svg',
      'https://alice39s.github.io/kuma-mieru-mock'
    )
  ).toBeNull();
  expect(
    resolveUpstreamIconUrl('/icon.svg', 'https://alice39s.github.io/kuma-mieru-mock')
  ).toBeNull();
  expect(
    resolveUpstreamIconUrl(
      'data:image/svg+xml;base64,abc',
      'https://alice39s.github.io/kuma-mieru-mock'
    )
  ).toBeNull();
});
