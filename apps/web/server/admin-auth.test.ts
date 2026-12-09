import { describe, expect, test } from 'bun:test';

import { ADMIN_API_ROUTES, ADMIN_COOKIE_NAMES } from '@/constants/admin';
import type { AdminSessionResponse } from '@/types/admin';
import {
  createLoginRateLimiter,
  createRevocationStore,
  extractAdminSessionCookie,
  getAdminAuthConfig,
  hasAdminSessionCookie,
  isThemeDemoModeEnabled,
  issueAdminSessionToken,
  resolveClientRateLimitKey,
  verifyAdminSessionToken,
  verifyAdminToken,
  verifySameOriginMutation,
} from './admin-auth';
import { createAdminRoutes } from './admin-routes';

const STRONG_TOKEN = 'kuma-mieru-super-secret-admin-token-0123456789abcdef';
const ALT_STRONG_TOKEN = 'another-strong-admin-token-9876543210fedcba987654321';

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0] ?? '';
}

describe('admin auth primitives', () => {
  test('fails closed when KUMA_MIERU_ADMIN_TOKEN is missing or shorter than 32 chars', () => {
    expect(getAdminAuthConfig({})).toEqual({ enabled: false, reason: 'unset' });
    expect(getAdminAuthConfig({ KUMA_MIERU_ADMIN_TOKEN: '   ' })).toEqual({
      enabled: false,
      reason: 'unset',
    });
    expect(getAdminAuthConfig({ KUMA_MIERU_ADMIN_TOKEN: 'short-token-12345' })).toEqual({
      enabled: false,
      reason: 'too_short',
    });

    const enabled = getAdminAuthConfig({ KUMA_MIERU_ADMIN_TOKEN: STRONG_TOKEN });
    expect(enabled.enabled).toBe(true);
  });

  test('enables demo sandbox only when explicitly configured and never overrides admin auth', () => {
    expect(isThemeDemoModeEnabled({})).toBe(false);
    expect(isThemeDemoModeEnabled({ KUMA_MIERU_THEME_DEMO_MODE: 'false' })).toBe(false);
    expect(isThemeDemoModeEnabled({ KUMA_MIERU_THEME_DEMO_MODE: 'true' })).toBe(true);
    expect(
      isThemeDemoModeEnabled({
        KUMA_MIERU_THEME_DEMO_MODE: 'true',
        KUMA_MIERU_ADMIN_TOKEN: STRONG_TOKEN,
      })
    ).toBe(false);
  });

  test('verifies tokens in constant time regardless of length', () => {
    expect(verifyAdminToken(STRONG_TOKEN, STRONG_TOKEN)).toBe(true);
    expect(verifyAdminToken(`${STRONG_TOKEN}x`, STRONG_TOKEN)).toBe(false);
    expect(verifyAdminToken('short', STRONG_TOKEN)).toBe(false);
    expect(verifyAdminToken('', STRONG_TOKEN)).toBe(false);
  });

  test('issues and verifies HMAC-signed sessions and rejects tampering, expiry, rotation, or revocation', () => {
    const revocations = createRevocationStore();
    const baseTime = 1_700_000_000_000;
    const issued = issueAdminSessionToken(STRONG_TOKEN, 600, baseTime);

    const verified = verifyAdminSessionToken(
      issued.cookieValue,
      STRONG_TOKEN,
      revocations,
      baseTime + 10_000
    );
    expect(verified).not.toBeNull();
    expect(verified?.jti).toBe(issued.jti);

    // Tampered payload
    const parts = issued.cookieValue.split('.');
    const tampered = `${parts[0]}.${parts[1]}A.${parts[2]}`;
    expect(
      verifyAdminSessionToken(tampered, STRONG_TOKEN, revocations, baseTime + 10_000)
    ).toBeNull();

    // Token rotation invalidates old sessions immediately
    expect(
      verifyAdminSessionToken(issued.cookieValue, ALT_STRONG_TOKEN, revocations, baseTime + 10_000)
    ).toBeNull();

    // Expired session rejected
    expect(
      verifyAdminSessionToken(issued.cookieValue, STRONG_TOKEN, revocations, baseTime + 601_000)
    ).toBeNull();

    // Revoked session rejected
    revocations.revoke(issued.jti, issued.expiresAt, baseTime + 20_000);
    expect(
      verifyAdminSessionToken(issued.cookieValue, STRONG_TOKEN, revocations, baseTime + 30_000)
    ).toBeNull();
  });

  test('detects admin session cookies for gateway cache bypass', () => {
    expect(hasAdminSessionCookie(null)).toBe(false);
    expect(hasAdminSessionCookie('NEXT_LOCALE=zh-CN')).toBe(false);
    expect(hasAdminSessionCookie(`NEXT_LOCALE=en-US; ${ADMIN_COOKIE_NAMES.insecure}=v1.a.b`)).toBe(
      true
    );
    expect(hasAdminSessionCookie(`${ADMIN_COOKIE_NAMES.secure}=v1.a.b`)).toBe(true);
  });

  test('enforces strict same-origin mutation checks', () => {
    const sameOriginReq = new Request('https://status.example.com/api/admin/login', {
      method: 'POST',
      headers: {
        Origin: 'https://status.example.com',
        'Sec-Fetch-Site': 'same-origin',
      },
    });
    expect(verifySameOriginMutation(sameOriginReq, false)).toBe(true);

    const crossOriginReq = new Request('https://status.example.com/api/admin/login', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example.com',
        'Sec-Fetch-Site': 'cross-site',
      },
    });
    expect(verifySameOriginMutation(crossOriginReq, false)).toBe(false);

    const nullOriginReq = new Request('https://status.example.com/api/admin/login', {
      method: 'POST',
      headers: {
        Origin: 'null',
      },
    });
    expect(verifySameOriginMutation(nullOriginReq, false)).toBe(false);

    const missingHeadersReq = new Request('https://status.example.com/api/admin/login', {
      method: 'POST',
    });
    expect(verifySameOriginMutation(missingHeadersReq, false)).toBe(false);
  });
});

describe('admin HTTP endpoints security', () => {
  test('hides login endpoint and reports disabled when token is unset', async () => {
    const app = createAdminRoutes({ getEnv: () => ({}) });

    const sessionRes = await app.fetch(
      new Request(`https://status.example.com${ADMIN_API_ROUTES.session}`)
    );
    expect(sessionRes.status).toBe(200);
    expect(await sessionRes.json()).toEqual({ enabled: false, authenticated: false });
    expect(sessionRes.headers.get('cache-control')).toContain('no-store');
    expect(sessionRes.headers.get('x-robots-tag')).toContain('noindex');

    const loginRes = await app.fetch(
      new Request(`https://status.example.com${ADMIN_API_ROUTES.login}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://status.example.com',
        },
        body: JSON.stringify({ token: STRONG_TOKEN }),
      })
    );
    expect(loginRes.status).toBe(404);
  });

  test('sets __Host- HttpOnly Secure SameSite=Strict cookie on HTTPS login and revokes on logout', async () => {
    let nowMs = 1_700_000_000_000;
    const app = createAdminRoutes({
      getEnv: () => ({
        KUMA_MIERU_ADMIN_TOKEN: STRONG_TOKEN,
        KUMA_MIERU_ADMIN_SESSION_TTL_SECONDS: '900',
      }),
      now: () => nowMs,
    });

    const loginRes = await app.fetch(
      new Request('https://status.example.com/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://status.example.com',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify({ token: STRONG_TOKEN }),
      }),
      { remoteIp: '203.0.113.10' }
    );

    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get('set-cookie');
    expect(setCookie).toContain(`${ADMIN_COOKIE_NAMES.secure}=`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('Path=/');

    const cookiePair = extractCookiePair(setCookie);

    const sessionRes = await app.fetch(
      new Request(`https://status.example.com${ADMIN_API_ROUTES.session}`, {
        headers: { Cookie: cookiePair },
      })
    );
    const sessionBody = (await sessionRes.json()) as AdminSessionResponse;
    expect(sessionBody.enabled).toBe(true);
    expect(sessionBody.authenticated).toBe(true);
    expect(typeof sessionBody.expiresAt).toBe('number');

    // Cross-origin logout must be rejected
    const badLogout = await app.fetch(
      new Request('https://status.example.com/api/admin/logout', {
        method: 'POST',
        headers: {
          Origin: 'https://attacker.invalid',
          Cookie: cookiePair,
        },
      })
    );
    expect(badLogout.status).toBe(403);

    // Same-origin logout revokes jti and clears cookie
    const logoutRes = await app.fetch(
      new Request('https://status.example.com/api/admin/logout', {
        method: 'POST',
        headers: {
          Origin: 'https://status.example.com',
          'Sec-Fetch-Site': 'same-origin',
          Cookie: cookiePair,
        },
      })
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0');

    // Replaying the revoked cookie must fail even before expiry
    nowMs += 5_000;
    const replayRes = await app.fetch(
      new Request('https://status.example.com/api/admin/session', {
        headers: { Cookie: cookiePair },
      })
    );
    expect(await replayRes.json()).toEqual({ enabled: true, authenticated: false });
  });

  test('rate-limits brute force and ignores spoofed X-Forwarded-For when trust proxy is off', async () => {
    const nowMs = 1_700_000_000_000;
    const app = createAdminRoutes({
      getEnv: () => ({ KUMA_MIERU_ADMIN_TOKEN: STRONG_TOKEN }),
      rateLimiter: createLoginRateLimiter({ maxFailures: 3, windowMs: 60_000, lockMs: 120_000 }),
      now: () => nowMs,
    });

    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await app.fetch(
        new Request('http://127.0.0.1:3000/api/admin/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'http://127.0.0.1:3000',
            'X-Forwarded-For': `198.51.100.${attempt}`,
          },
          body: JSON.stringify({ token: 'wrong-token-attempt' }),
        }),
        { remoteIp: '203.0.113.55' }
      );
      expect(res.status).toBe(attempt < 3 ? 401 : 429);
      if (attempt === 3) {
        expect(Number(res.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
      }
    }

    // Even valid token is blocked while locked out
    const blockedValidRes = await app.fetch(
      new Request('http://127.0.0.1:3000/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://127.0.0.1:3000',
          'X-Forwarded-For': '198.51.100.250',
        },
        body: JSON.stringify({ token: STRONG_TOKEN }),
      }),
      { remoteIp: '203.0.113.55' }
    );
    expect(blockedValidRes.status).toBe(429);
  });

  test('rejects invalid content-type and oversized payloads', async () => {
    const app = createAdminRoutes({
      getEnv: () => ({ KUMA_MIERU_ADMIN_TOKEN: STRONG_TOKEN }),
    });

    const wrongType = await app.fetch(
      new Request('http://127.0.0.1:3000/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain',
          Origin: 'http://127.0.0.1:3000',
        },
        body: STRONG_TOKEN,
      })
    );
    expect(wrongType.status).toBe(415);

    const oversized = await app.fetch(
      new Request('http://127.0.0.1:3000/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://127.0.0.1:3000',
        },
        body: JSON.stringify({ token: 'a'.repeat(5000) }),
      })
    );
    expect(oversized.status).toBe(413);
  });

  test('enforces strict HTTPS __Host- cookie isolation, right-most proxy IP, and rejects @ in host', () => {
    // HTTPS requests must never fall back to non-__Host- cookies
    expect(
      extractAdminSessionCookie(`${ADMIN_COOKIE_NAMES.insecure}=insecure-val`, true)
    ).toBeNull();
    expect(
      extractAdminSessionCookie(
        `${ADMIN_COOKIE_NAMES.insecure}=insecure-val; ${ADMIN_COOKIE_NAMES.secure}=secure-val`,
        true
      )
    ).toBe('secure-val');
    expect(extractAdminSessionCookie(`${ADMIN_COOKIE_NAMES.secure}=secure-val`, false)).toBeNull();

    // Trust proxy ignores spoofed CF-Connecting-IP and reads the right-most X-Forwarded-For hop
    const proxyReq = new Request('https://status.example.com/api/admin/login', {
      method: 'POST',
      headers: {
        'CF-Connecting-IP': '198.51.100.99',
        'X-Forwarded-For': '198.51.100.1, 203.0.113.42',
      },
    });
    expect(resolveClientRateLimitKey(proxyReq, true, '127.0.0.1')).toBe('ip:203.0.113.42');

    // Host/X-Forwarded-Host containing '@' must not match a forged origin
    const userinfoHostReq = new Request('http://127.0.0.1:3000/api/admin/login', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.invalid',
        'X-Forwarded-Proto': 'https',
        'X-Forwarded-Host': 'status.example.com@evil.invalid',
      },
    });
    expect(verifySameOriginMutation(userinfoHostReq, true)).toBe(false);
  });
});
