import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  integer,
  literal,
  maxLength,
  minLength,
  number,
  object,
  pipe,
  safeParse,
  string,
} from 'valibot';

export const MIN_ADMIN_TOKEN_LENGTH = 32;
export const MAX_ADMIN_TOKEN_INPUT_LENGTH = 512;
export const DEFAULT_ADMIN_SESSION_TTL_SECONDS = 1800;
export const MIN_ADMIN_SESSION_TTL_SECONDS = 60;
export const MAX_ADMIN_SESSION_TTL_SECONDS = 86_400;

export const ADMIN_COOKIE_NAME_INSECURE = 'kuma_mieru_admin';
export const ADMIN_COOKIE_NAME_SECURE = '__Host-kuma_mieru_admin';

const SESSION_KEY_DOMAIN = 'kuma-mieru:admin-session:v1';
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const MAX_SESSION_COOKIE_LENGTH = 512;

export const ADMIN_NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
  Expires: '0',
  Vary: 'Cookie, Origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

export interface AdminAuthDisabledConfig {
  enabled: false;
  reason: 'unset' | 'too_short';
}

export interface AdminAuthEnabledConfig {
  enabled: true;
  token: string;
  sessionTtlSeconds: number;
  trustProxy: boolean;
}

export type AdminAuthConfig = AdminAuthDisabledConfig | AdminAuthEnabledConfig;

export interface VerifiedAdminSession {
  jti: string;
  issuedAt: number;
  expiresAt: number;
}

export interface IssuedAdminSession {
  cookieValue: string;
  jti: string;
  expiresAt: number;
}

export interface LoginRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface LoginRateLimiter {
  check: (clientKey: string, nowMs?: number) => LoginRateLimitResult;
  recordFailure: (clientKey: string, nowMs?: number) => LoginRateLimitResult;
  recordSuccess: (clientKey: string) => void;
}

export interface SessionRevocationStore {
  revoke: (jti: string, expiresAtMs: number, nowMs?: number) => void;
  isRevoked: (jti: string, nowMs?: number) => boolean;
}

const sessionPayloadSchema = object({
  v: literal(1),
  iat: pipe(number(), integer()),
  exp: pipe(number(), integer()),
  jti: pipe(string(), minLength(16), maxLength(64)),
});

export const adminLoginBodySchema = object({
  token: pipe(string(), minLength(1), maxLength(MAX_ADMIN_TOKEN_INPUT_LENGTH)),
});

let hasWarnedShortToken = false;

function parseSessionTtlSeconds(raw: string | undefined): number {
  if (!raw) return DEFAULT_ADMIN_SESSION_TTL_SECONDS;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return DEFAULT_ADMIN_SESSION_TTL_SECONDS;
  if (parsed < MIN_ADMIN_SESSION_TTL_SECONDS || parsed > MAX_ADMIN_SESSION_TTL_SECONDS) {
    return DEFAULT_ADMIN_SESSION_TTL_SECONDS;
  }
  return parsed;
}

export function getAdminAuthConfig(
  sourceEnv: Record<string, string | undefined> = process.env
): AdminAuthConfig {
  const token = sourceEnv.KUMA_MIERU_ADMIN_TOKEN?.trim() ?? '';
  if (!token) {
    return { enabled: false, reason: 'unset' };
  }

  if (token.length < MIN_ADMIN_TOKEN_LENGTH) {
    if (!hasWarnedShortToken) {
      hasWarnedShortToken = true;
      console.warn(
        `[admin-auth] KUMA_MIERU_ADMIN_TOKEN must be at least ${MIN_ADMIN_TOKEN_LENGTH} characters; admin mode stays disabled.`
      );
    }
    return { enabled: false, reason: 'too_short' };
  }

  return {
    enabled: true,
    token,
    sessionTtlSeconds: parseSessionTtlSeconds(sourceEnv.KUMA_MIERU_ADMIN_SESSION_TTL_SECONDS),
    trustProxy: sourceEnv.KUMA_MIERU_TRUST_PROXY?.trim().toLowerCase() === 'true',
  };
}

export function isAdminAuthEnabled(
  sourceEnv: Record<string, string | undefined> = process.env
): boolean {
  return getAdminAuthConfig(sourceEnv).enabled;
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
  return createHmac('sha256', token).update(SESSION_KEY_DOMAIN).digest();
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
    Math.max(Math.floor(ttlSeconds), MIN_ADMIN_SESSION_TTL_SECONDS),
    MAX_ADMIN_SESSION_TTL_SECONDS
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
  if (!cookieValue || cookieValue.length > MAX_SESSION_COOKIE_LENGTH) {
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

  const result = safeParse(sessionPayloadSchema, parsedJson);
  if (!result.success) {
    return null;
  }

  const { iat, exp, jti } = result.output;
  const nowSec = Math.floor(nowMs / 1000);
  if (iat > nowSec + 5) {
    return null;
  }
  if (exp <= nowSec) {
    return null;
  }
  if (exp - iat > MAX_ADMIN_SESSION_TTL_SECONDS) {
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

export function createRevocationStore(maxEntries = 2048): SessionRevocationStore {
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

export interface LoginRateLimiterOptions {
  maxFailures?: number;
  windowMs?: number;
  lockMs?: number;
  maxGlobalFailures?: number;
  maxEntries?: number;
}

export function createLoginRateLimiter(options: LoginRateLimiterOptions = {}): LoginRateLimiter {
  const maxFailures = options.maxFailures ?? 5;
  const windowMs = options.windowMs ?? 15 * 60_000;
  const lockMs = options.lockMs ?? 15 * 60_000;
  const maxGlobalFailures = options.maxGlobalFailures ?? 40;
  const maxEntries = options.maxEntries ?? 2048;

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
  return cookies.has(ADMIN_COOKIE_NAME_SECURE) || cookies.has(ADMIN_COOKIE_NAME_INSECURE);
}

export function extractAdminSessionCookie(
  cookieHeader: string | null,
  preferSecure: boolean
): string | null {
  const cookies = parseCookieHeader(cookieHeader);
  if (preferSecure) {
    return cookies.get(ADMIN_COOKIE_NAME_SECURE) ?? cookies.get(ADMIN_COOKIE_NAME_INSECURE) ?? null;
  }
  return cookies.get(ADMIN_COOKIE_NAME_INSECURE) ?? cookies.get(ADMIN_COOKIE_NAME_SECURE) ?? null;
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
  const name = secure ? ADMIN_COOKIE_NAME_SECURE : ADMIN_COOKIE_NAME_INSECURE;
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
    `${ADMIN_COOKIE_NAME_INSECURE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`,
    `${ADMIN_COOKIE_NAME_SECURE}=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0`,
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
  if (hostHeader && !hostHeader.includes('/') && !hostHeader.includes('\\')) {
    const normalized = normalizeOriginCandidate(`${urlProtocol}//${hostHeader}`);
    if (normalized) expected.add(normalized);
  }

  if (trustProxy) {
    const forwardedProto =
      req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() ?? '';
    const proto =
      forwardedProto === 'https' ? 'https:' : forwardedProto === 'http' ? 'http:' : urlProtocol;
    const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    if (forwardedHost && !forwardedHost.includes('/') && !forwardedHost.includes('\\')) {
      const normalized = normalizeOriginCandidate(`${proto}//${forwardedHost}`);
      if (normalized) expected.add(normalized);
    }
    if (hostHeader && !hostHeader.includes('/') && !hostHeader.includes('\\')) {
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

const VALID_IP_CANDIDATE = /^[0-9a-fA-F:.]{3,64}$/;

export function resolveClientRateLimitKey(
  req: Request,
  trustProxy: boolean,
  directIp?: string | null
): string {
  if (trustProxy) {
    const cfIp = req.headers.get('cf-connecting-ip')?.trim();
    if (cfIp && VALID_IP_CANDIDATE.test(cfIp)) return `ip:${cfIp}`;

    const realIp = req.headers.get('x-real-ip')?.trim();
    if (realIp && VALID_IP_CANDIDATE.test(realIp)) return `ip:${realIp}`;

    const forwardedFor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    if (forwardedFor && VALID_IP_CANDIDATE.test(forwardedFor)) return `ip:${forwardedFor}`;
  }

  const normalizedDirect = directIp?.trim();
  if (normalizedDirect && VALID_IP_CANDIDATE.test(normalizedDirect)) {
    return `direct:${normalizedDirect}`;
  }

  return 'direct:unknown';
}
