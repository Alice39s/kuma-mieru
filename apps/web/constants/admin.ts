export const ADMIN_ENV_KEYS = {
  token: 'KUMA_MIERU_ADMIN_TOKEN',
  sessionTtlSeconds: 'KUMA_MIERU_ADMIN_SESSION_TTL_SECONDS',
  trustProxy: 'KUMA_MIERU_TRUST_PROXY',
} as const;

export const ADMIN_API_ROUTES = {
  session: '/api/admin/session',
  login: '/api/admin/login',
  logout: '/api/admin/logout',
} as const;

export const ADMIN_COOKIE_NAMES = {
  insecure: 'kuma_mieru_admin',
  secure: '__Host-kuma_mieru_admin',
} as const;

export const ADMIN_TOKEN_LIMITS = {
  minLength: 32,
  maxInputLength: 512,
  maxCookieLength: 512,
  maxLoginBodyBytes: 4096,
} as const;

export const ADMIN_SESSION_TTL = {
  defaultSeconds: 1800,
  minSeconds: 60,
  maxSeconds: 86_400,
} as const;

export const ADMIN_RATE_LIMIT_DEFAULTS = {
  maxFailures: 5,
  windowMs: 15 * 60_000,
  lockMs: 15 * 60_000,
  maxGlobalFailures: 40,
  maxEntries: 2048,
} as const;

export const ADMIN_REVOCATION_MAX_ENTRIES = 2048;
export const ADMIN_SESSION_KEY_DOMAIN = 'kuma-mieru:admin-session:v1';

export const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
export const VALID_IP_CANDIDATE_PATTERN = /^[0-9a-fA-F:.]{3,64}$/;

export const ADMIN_NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
  Expires: '0',
  Vary: 'Cookie, Origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};
