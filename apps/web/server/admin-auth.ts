import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { safeParse } from 'valibot';

import {
  ADMIN_COOKIE_NAMES,
  ADMIN_ENV_KEYS,
  ADMIN_RATE_LIMIT_DEFAULTS,
  ADMIN_REVOCATION_MAX_ENTRIES,
  ADMIN_SESSION_KEY_DOMAIN,
  ADMIN_SESSION_TTL,
  ADMIN_TOKEN_LIMITS,
  BASE64URL_PATTERN,
  VALID_IP_CANDIDATE_PATTERN,
} from '@/constants/admin';
import { THEME_ENV_KEYS } from '@/constants/theme';
import type {
  AdminAuthConfig,
  IssuedAdminSession,
  LoginRateLimitResult,
  LoginRateLimiter,
  LoginRateLimiterOptions,
  SessionRevocationStore,
  VerifiedAdminSession,
} from '@/types/admin';
import { adminSessionPayloadSchema } from './admin-schemas';

let hasWarnedShortToken = false;

function parseSessionTtlSeconds(raw: string | undefined): number {
  if (!raw) return ADMIN_SESSION_TTL.defaultSeconds;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return ADMIN_SESSION_TTL.defaultSeconds;
  if (parsed < ADMIN_SESSION_TTL.minSeconds || parsed > ADMIN_SESSION_TTL.maxSeconds) {
    return ADMIN_SESSION_TTL.defaultSeconds;
  }
  return parsed;
}

export function getAdminAuthConfig(
  sourceEnv: Record<string, string | undefined> = process.env
): AdminAuthConfig {
  const token = sourceEnv[ADMIN_ENV_KEYS.token]?.trim() ?? '';
  if (!token) {
    return { enabled: false, reason: 'unset' };
  }

  if (token.length < ADMIN_TOKEN_LIMITS.minLength) {
    if (!hasWarnedShortToken) {
      hasWarnedShortToken = true;
      console.warn(
        `[admin-auth] ${ADMIN_ENV_KEYS.token} must be at least ${ADMIN_TOKEN_LIMITS.minLength} characters; admin mode stays disabled.`
      );
    }
    return { enabled: false, reason: 'too_short' };
  }

  return {
    enabled: true,
    token,
    sessionTtlSeconds: parseSessionTtlSeconds(sourceEnv[ADMIN_ENV_KEYS.sessionTtlSeconds]),
    trustProxy: sourceEnv[ADMIN_ENV_KEYS.trustProxy]?.trim().toLowerCase() === 'true',
  };
}

export function isAdminAuthEnabled(
  sourceEnv: Record<string, string | undefined> = process.env
): boolean {
  return getAdminAuthConfig(sourceEnv).enabled;
}

/**
 * Enables the client-only read-only Theme Playground sandbox only when
 * `KUMA_MIERU_THEME_DEMO_MODE=true` is explicitly set and real admin auth is
 * not configured (admin token always takes precedence, fail-safe).
 */
export function isThemeDemoModeEnabled(
  sourceEnv: Record<string, string | undefined> = process.env
): boolean {
  if (isAdminAuthEnabled(sourceEnv)) {
    return false;
  }
  return sourceEnv[THEME_ENV_KEYS.demoMode]?.trim().toLowerCase() === 'true';
}

/**
 * Constant-time token verification using fixed-length SHA-256 digests so
 * candidate length differences cannot leak via timing side channels.
 */
export function verifyAdminToken(candidate: string, expected: string): boolean {
  if (!candidate || !expected) return false;
  const candidateDigest = createHash('sha256').update(candidate, 'utf8').digest();
  const expectedDigest = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(candidateDigest, expectedDigest);
}

function deriveSessionSigningKey(token: string): Buffer {
  return createHmac('sha256', token).update(ADMIN_SESSION_KEY_DOMAIN).digest();
}

function signPayloadSegment(signingKey: Buffer, payloadSegment: string): string {
  return createHmac('sha256', signingKey).update(`v1.${payloadSegment}`).digest('base64url');
}

export function issueAdminSessionToken(
  token: string,
  ttlSeconds: number,
  nowMs = Date.now()
): IssuedAdminSession {
  const issuedAtSec = Math.floor(nowMs / 1000);
  const clampedTtl = Math.min(
    Math.max(Math.floor(ttlSeconds), ADMIN_SESSION_TTL.minSeconds),
    ADMIN_SESSION_TTL.maxSeconds
  );
  const expiresAtSec = issuedAtSec + clampedTtl;
  const jti = randomBytes(16).toString('base64url');

  const payloadSegment = Buffer.from(
    JSON.stringify({ v: 1, iat: issuedAtSec, exp: expiresAtSec, jti }),
    'utf8'
  ).toString('base64url');

  const signingKey = deriveSessionSigningKey(token);
  const signatureSegment = signPayloadSegment(signingKey, payloadSegment);

  return {
    cookieValue: `v1.${payloadSegment}.${signatureSegment}`,
    jti,
    expiresAt: expiresAtSec * 1000,
  };
}

export function verifyAdminSessionToken(
  cookieValue: string,
  token: string,
  revocations: SessionRevocationStore,
  nowMs = Date.now()
): VerifiedAdminSession | null {
  if (!cookieValue || cookieValue.length > ADMIN_TOKEN_LIMITS.maxCookieLength) {
    return null;
  }

  const parts = cookieValue.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    return null;
  }

  const [, payloadSegment, signatureSegment] = parts;
  if (
    !payloadSegment ||
    !signatureSegment ||
    !BASE64URL_PATTERN.test(payloadSegment) ||
    !BASE64URL_PATTERN.test(signatureSegment)
  ) {
    return null;
  }

  const signingKey = deriveSessionSigningKey(token);
  const expectedSig = signPayloadSegment(signingKey, payloadSegment);

  const providedSigBuf = Buffer.from(signatureSegment, 'utf8');
  const expectedSigBuf = Buffer.from(expectedSig, 'utf8');
  if (providedSigBuf.length !== expectedSigBuf.length) {
    return null;
  }
  if (!timingSafeEqual(providedSigBuf, expectedSigBuf)) {
    return null;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(Buffer.from(payloadSegment, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  const result = safeParse(adminSessionPayloadSchema, parsedJson);
  if (!result.success) {
    return null;
  }

  const { iat, exp, jti } = result.output;
  const nowSec = Math.floor(nowMs / 1000);
  if (iat > nowSec + 5 || exp <= nowSec || exp - iat > ADMIN_SESSION_TTL.maxSeconds) {
    return null;
  }
  if (revocations.isRevoked(jti, nowMs)) {
    return null;
  }

  return {
    jti,
    issuedAt: iat * 1000,
    expiresAt: exp * 1000,
  };
}

export function createRevocationStore(
  maxEntries = ADMIN_REVOCATION_MAX_ENTRIES
): SessionRevocationStore {
  const revoked = new Map<string, number>();

  function prune(nowMs: number) {
    for (const [jti, expiresAt] of revoked) {
      if (expiresAt <= nowMs) {
        revoked.delete(jti);
      }
    }
    while (revoked.size >= maxEntries) {
      const oldestKey = revoked.keys().next().value;
      if (oldestKey === undefined) break;
      revoked.delete(oldestKey);
    }
  }

  return {
    revoke(jti: string, expiresAtMs: number, nowMs = Date.now()) {
      prune(nowMs);
      if (expiresAtMs > nowMs) {
        revoked.set(jti, expiresAtMs);
      }
    },
    isRevoked(jti: string, nowMs = Date.now()) {
      const expiresAt = revoked.get(jti);
      if (expiresAt === undefined) return false;
      if (expiresAt <= nowMs) {
        revoked.delete(jti);
        return false;
      }
      return true;
    },
  };
}

interface FailureBucket {
  count: number;
  windowStartMs: number;
  lockedUntilMs: number;
}

export function createLoginRateLimiter(options: LoginRateLimiterOptions = {}): LoginRateLimiter {
  const maxFailures = options.maxFailures ?? ADMIN_RATE_LIMIT_DEFAULTS.maxFailures;
  const windowMs = options.windowMs ?? ADMIN_RATE_LIMIT_DEFAULTS.windowMs;
  const lockMs = options.lockMs ?? ADMIN_RATE_LIMIT_DEFAULTS.lockMs;
  const maxGlobalFailures =
    options.maxGlobalFailures ?? ADMIN_RATE_LIMIT_DEFAULTS.maxGlobalFailures;
  const maxEntries = options.maxEntries ?? ADMIN_RATE_LIMIT_DEFAULTS.maxEntries;

  const clientBuckets = new Map<string, FailureBucket>();
  let globalBucket: FailureBucket = { count: 0, windowStartMs: 0, lockedUntilMs: 0 };

  function pruneBuckets(nowMs: number) {
    for (const [key, bucket] of clientBuckets) {
      const isUnlocked = bucket.lockedUntilMs <= nowMs;
      const isWindowExpired = nowMs - bucket.windowStartMs > windowMs;
      if (isUnlocked && isWindowExpired) {
        clientBuckets.delete(key);
      }
    }
    while (clientBuckets.size >= maxEntries) {
      const oldestKey = clientBuckets.keys().next().value;
      if (oldestKey === undefined) break;
      clientBuckets.delete(oldestKey);
    }
  }

  function evaluateLock(bucket: FailureBucket | undefined, nowMs: number): number {
    if (!bucket || bucket.lockedUntilMs <= nowMs) return 0;
    return Math.max(1, Math.ceil((bucket.lockedUntilMs - nowMs) / 1000));
  }

  function advanceFailure(bucket: FailureBucket, limit: number, nowMs: number): number {
    if (bucket.lockedUntilMs > nowMs) {
      return Math.max(1, Math.ceil((bucket.lockedUntilMs - nowMs) / 1000));
    }
    if (nowMs - bucket.windowStartMs > windowMs) {
      bucket.count = 0;
      bucket.windowStartMs = nowMs;
    }
    bucket.count += 1;
    if (bucket.count >= limit) {
      bucket.lockedUntilMs = nowMs + lockMs;
      return Math.max(1, Math.ceil(lockMs / 1000));
    }
    return 0;
  }

  return {
    check(clientKey: string, nowMs = Date.now()): LoginRateLimitResult {
      const globalRetry = evaluateLock(globalBucket, nowMs);
      const clientRetry = evaluateLock(clientBuckets.get(clientKey), nowMs);
      const retryAfterSeconds = Math.max(globalRetry, clientRetry);
      return {
        allowed: retryAfterSeconds === 0,
        retryAfterSeconds,
      };
    },
    recordFailure(clientKey: string, nowMs = Date.now()): LoginRateLimitResult {
      pruneBuckets(nowMs);
      const globalRetry = advanceFailure(globalBucket, maxGlobalFailures, nowMs);
      let bucket = clientBuckets.get(clientKey);
      if (!bucket) {
        bucket = { count: 0, windowStartMs: nowMs, lockedUntilMs: 0 };
        clientBuckets.set(clientKey, bucket);
      }
      const clientRetry = advanceFailure(bucket, maxFailures, nowMs);
      const retryAfterSeconds = Math.max(globalRetry, clientRetry);
      return {
        allowed: retryAfterSeconds === 0,
        retryAfterSeconds,
      };
    },
    recordSuccess(clientKey: string) {
      clientBuckets.delete(clientKey);
      if (globalBucket.count > 0 && globalBucket.lockedUntilMs <= Date.now()) {
        globalBucket = { ...globalBucket, count: Math.max(0, globalBucket.count - 1) };
      }
    },
  };
}

export function parseCookieHeader(cookieHeader: string | null): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!cookieHeader) return cookies;

  for (const rawPair of cookieHeader.split(';')) {
    const eqIndex = rawPair.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = rawPair.slice(0, eqIndex).trim();
    const value = rawPair.slice(eqIndex + 1).trim();
    if (!name || cookies.has(name)) continue;
    cookies.set(name, value);
  }
  return cookies;
}

export function hasAdminSessionCookie(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  const cookies = parseCookieHeader(cookieHeader);
  return cookies.has(ADMIN_COOKIE_NAMES.secure) || cookies.has(ADMIN_COOKIE_NAMES.insecure);
}

export function extractAdminSessionCookie(
  cookieHeader: string | null,
  preferSecure: boolean
): string | null {
  const cookies = parseCookieHeader(cookieHeader);
  if (preferSecure) {
    return cookies.get(ADMIN_COOKIE_NAMES.secure) ?? null;
  }
  return cookies.get(ADMIN_COOKIE_NAMES.insecure) ?? null;
}

export function extractAllAdminSessionCookies(cookieHeader: string | null): string[] {
  const cookies = parseCookieHeader(cookieHeader);
  const values: string[] = [];
  const secureCookie = cookies.get(ADMIN_COOKIE_NAMES.secure);
  if (secureCookie) values.push(secureCookie);
  const insecureCookie = cookies.get(ADMIN_COOKIE_NAMES.insecure);
  if (insecureCookie && insecureCookie !== secureCookie) values.push(insecureCookie);
  return values;
}

export function isSecureRequest(req: Request, trustProxy: boolean): boolean {
  try {
    const parsedUrl = new URL(req.url);
    if (parsedUrl.protocol === 'https:') {
      return true;
    }
  } catch {
    // Fall through to proxy check.
  }

  if (trustProxy) {
    const forwardedProto = req.headers
      .get('x-forwarded-proto')
      ?.split(',')[0]
      ?.trim()
      .toLowerCase();
    if (forwardedProto === 'https') {
      return true;
    }
  }

  return false;
}

export function buildSetAdminCookieHeader(
  cookieValue: string,
  ttlSeconds: number,
  secure: boolean
): string {
  const name = secure ? ADMIN_COOKIE_NAMES.secure : ADMIN_COOKIE_NAMES.insecure;
  const attrs = [
    `${name}=${cookieValue}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.max(0, Math.floor(ttlSeconds))}`,
  ];
  if (secure) {
    attrs.push('Secure');
  }
  return attrs.join('; ');
}

export function buildClearAdminCookieHeaders(): string[] {
  return [
    `${ADMIN_COOKIE_NAMES.insecure}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`,
    `${ADMIN_COOKIE_NAMES.secure}=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0`,
  ];
}

function normalizeOriginCandidate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'null') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function isSafeHostHeader(value: string | undefined): value is string {
  if (!value) return false;
  return !/[\\/@\s]/.test(value);
}

function getExpectedOrigins(req: Request, trustProxy: boolean): Set<string> {
  const expected = new Set<string>();
  let urlProtocol = 'http:';
  try {
    const parsed = new URL(req.url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      urlProtocol = parsed.protocol;
      expected.add(parsed.origin);
    }
  } catch {
    // Ignore malformed URL.
  }

  const hostHeader = req.headers.get('host')?.trim();
  if (isSafeHostHeader(hostHeader)) {
    const normalized = normalizeOriginCandidate(`${urlProtocol}//${hostHeader}`);
    if (normalized) expected.add(normalized);
  }

  if (trustProxy) {
    const forwardedProto =
      req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() ?? '';
    const proto =
      forwardedProto === 'https' ? 'https:' : forwardedProto === 'http' ? 'http:' : urlProtocol;
    const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    if (isSafeHostHeader(forwardedHost)) {
      const normalized = normalizeOriginCandidate(`${proto}//${forwardedHost}`);
      if (normalized) expected.add(normalized);
    }
    if (isSafeHostHeader(hostHeader)) {
      const normalized = normalizeOriginCandidate(`${proto}//${hostHeader}`);
      if (normalized) expected.add(normalized);
    }
  }

  return expected;
}

/**
 * Defense-in-depth CSRF guard for state-changing admin endpoints.
 * Rejects cross-site fetch metadata and enforces strict same-origin matching on
 * Origin/Referer (fail-closed when neither origin signal is present).
 */
export function verifySameOriginMutation(req: Request, trustProxy: boolean): boolean {
  const secFetchSite = req.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const expectedOrigins = getExpectedOrigins(req, trustProxy);
  if (expectedOrigins.size === 0) {
    return false;
  }

  const originHeader = req.headers.get('origin');
  if (originHeader !== null) {
    const normalizedOrigin = normalizeOriginCandidate(originHeader);
    return normalizedOrigin !== null && expectedOrigins.has(normalizedOrigin);
  }

  const refererHeader = req.headers.get('referer');
  if (refererHeader !== null) {
    const normalizedRefererOrigin = normalizeOriginCandidate(refererHeader);
    return normalizedRefererOrigin !== null && expectedOrigins.has(normalizedRefererOrigin);
  }

  return false;
}

export function resolveClientRateLimitKey(
  req: Request,
  trustProxy: boolean,
  directIp?: string | null
): string {
  if (trustProxy) {
    const forwardedHeader = req.headers.get('x-forwarded-for');
    if (forwardedHeader) {
      const hops = forwardedHeader
        .split(',')
        .map(part => part.trim())
        .filter(Boolean);
      for (let i = hops.length - 1; i >= 0; i -= 1) {
        const candidate = hops[i];
        if (candidate && VALID_IP_CANDIDATE_PATTERN.test(candidate)) {
          return `ip:${candidate}`;
        }
      }
    }

    const realIp = req.headers.get('x-real-ip')?.trim();
    if (realIp && VALID_IP_CANDIDATE_PATTERN.test(realIp)) return `ip:${realIp}`;
  }

  const normalizedDirect = directIp?.trim();
  if (normalizedDirect && VALID_IP_CANDIDATE_PATTERN.test(normalizedDirect)) {
    return `direct:${normalizedDirect}`;
  }

  return 'direct:unknown';
}
