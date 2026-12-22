import { expect, test } from 'bun:test';
import { applyFramePolicy } from './frame-policy';

test.each([undefined, '', '  ', 'false', ' , , '])(
  'only allows same-origin framing for %p',
  value => {
    const headers = new Headers({ 'Content-Security-Policy': "frame-ancestors 'self' *;" });
    applyFramePolicy(headers, value);
    expect(headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(headers.has('Content-Security-Policy')).toBe(false);
  }
);

test('allows embedding by all sites when explicitly enabled', () => {
  const headers = new Headers({ 'X-Frame-Options': 'SAMEORIGIN' });
  applyFramePolicy(headers, ' true ');
  expect(headers.has('X-Frame-Options')).toBe(false);
  expect(headers.get('Content-Security-Policy')).toBe("frame-ancestors 'self' *;");
});

test('keeps explicit schemes and defaults bare hosts to HTTPS', () => {
  const headers = new Headers({ 'X-Frame-Options': 'SAMEORIGIN' });
  applyFramePolicy(headers, ' http.example.org, , https://app.example.org,http://localhost:3881 ');
  expect(headers.has('X-Frame-Options')).toBe(false);
  expect(headers.get('Content-Security-Policy')).toBe(
    "frame-ancestors 'self' https://http.example.org https://app.example.org http://localhost:3881;"
  );
});
