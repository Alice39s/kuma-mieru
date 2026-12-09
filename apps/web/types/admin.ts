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

export interface LoginRateLimiterOptions {
  maxFailures?: number;
  windowMs?: number;
  lockMs?: number;
  maxGlobalFailures?: number;
  maxEntries?: number;
}

export interface SessionRevocationStore {
  revoke: (jti: string, expiresAtMs: number, nowMs?: number) => void;
  isRevoked: (jti: string, nowMs?: number) => boolean;
}

export interface AdminRouteBindings {
  remoteIp?: string | null;
}

export interface CreateAdminRoutesOptions {
  getEnv?: () => Record<string, string | undefined>;
  rateLimiter?: LoginRateLimiter;
  revocations?: SessionRevocationStore;
  now?: () => number;
}

export interface AdminSessionResponse {
  enabled: boolean;
  authenticated: boolean;
  expiresAt?: number;
}

export interface AdminLoginResponse {
  ok: boolean;
  authenticated?: boolean;
  expiresAt?: number;
  error?: string;
  retryAfterSeconds?: number;
}

export type AdminUnlockResult =
  | { ok: true }
  | {
      ok: false;
      error: 'invalid_token' | 'rate_limited' | 'disabled' | 'network_error';
      retryAfterSeconds?: number;
    };
