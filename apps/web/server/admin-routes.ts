import { Hono } from 'hono';
import { safeParse } from 'valibot';
import {
  ADMIN_NO_STORE_HEADERS,
  type LoginRateLimiter,
  type SessionRevocationStore,
  adminLoginBodySchema,
  buildClearAdminCookieHeaders,
  buildSetAdminCookieHeader,
  createLoginRateLimiter,
  createRevocationStore,
  extractAdminSessionCookie,
  getAdminAuthConfig,
  isSecureRequest,
  issueAdminSessionToken,
  resolveClientRateLimitKey,
  verifyAdminSessionToken,
  verifyAdminToken,
  verifySameOriginMutation,
} from './admin-auth';

const MAX_LOGIN_BODY_BYTES = 4096;

export interface AdminRouteBindings {
  remoteIp?: string | null;
}

export interface CreateAdminRoutesOptions {
  getEnv?: () => Record<string, string | undefined>;
  rateLimiter?: LoginRateLimiter;
  revocations?: SessionRevocationStore;
  now?: () => number;
}

function buildAdminJsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
  setCookies?: string[]
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    ...ADMIN_NO_STORE_HEADERS,
    ...extraHeaders,
  });
  if (setCookies) {
    for (const cookie of setCookies) {
      headers.append('Set-Cookie', cookie);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function readDirectIp(env: AdminRouteBindings | undefined): string | null {
  if (!env || typeof env !== 'object') return null;
  return typeof env.remoteIp === 'string' ? env.remoteIp : null;
}

export function createAdminRoutes(options: CreateAdminRoutesOptions = {}) {
  const getEnv = options.getEnv ?? (() => process.env);
  const rateLimiter = options.rateLimiter ?? createLoginRateLimiter();
  const revocations = options.revocations ?? createRevocationStore();
  const now = options.now ?? (() => Date.now());

  const app = new Hono<{ Bindings: AdminRouteBindings }>();

  app.get('/api/admin/session', c => {
    const authConfig = getAdminAuthConfig(getEnv());
    if (!authConfig.enabled) {
      return buildAdminJsonResponse({ enabled: false, authenticated: false }, 200);
    }

    const secure = isSecureRequest(c.req.raw, authConfig.trustProxy);
    const cookieValue = extractAdminSessionCookie(c.req.header('cookie') ?? null, secure);
    if (!cookieValue) {
      return buildAdminJsonResponse({ enabled: true, authenticated: false }, 200);
    }

    const session = verifyAdminSessionToken(cookieValue, authConfig.token, revocations, now());
    if (!session) {
      return buildAdminJsonResponse(
        { enabled: true, authenticated: false },
        200,
        undefined,
        buildClearAdminCookieHeaders()
      );
    }

    return buildAdminJsonResponse(
      {
        enabled: true,
        authenticated: true,
        expiresAt: session.expiresAt,
      },
      200
    );
  });

  app.post('/api/admin/login', async c => {
    const authConfig = getAdminAuthConfig(getEnv());
    if (!authConfig.enabled) {
      return buildAdminJsonResponse({ ok: false, error: 'not_found' }, 404);
    }

    if (!verifySameOriginMutation(c.req.raw, authConfig.trustProxy)) {
      return buildAdminJsonResponse({ ok: false, error: 'forbidden_origin' }, 403);
    }

    const contentType = c.req.header('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('application/json')) {
      return buildAdminJsonResponse({ ok: false, error: 'unsupported_media_type' }, 415);
    }

    const contentLengthHeader = c.req.header('content-length');
    if (contentLengthHeader) {
      const declaredLength = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_LOGIN_BODY_BYTES) {
        return buildAdminJsonResponse({ ok: false, error: 'payload_too_large' }, 413);
      }
    }

    const clientKey = resolveClientRateLimitKey(
      c.req.raw,
      authConfig.trustProxy,
      readDirectIp(c.env)
    );
    const nowMs = now();
    const preCheck = rateLimiter.check(clientKey, nowMs);
    if (!preCheck.allowed) {
      return buildAdminJsonResponse(
        {
          ok: false,
          error: 'rate_limited',
          retryAfterSeconds: preCheck.retryAfterSeconds,
        },
        429,
        { 'Retry-After': String(preCheck.retryAfterSeconds) }
      );
    }

    let rawBody: string;
    try {
      rawBody = await c.req.text();
    } catch {
      return buildAdminJsonResponse({ ok: false, error: 'invalid_request' }, 400);
    }

    if (Buffer.byteLength(rawBody, 'utf8') > MAX_LOGIN_BODY_BYTES) {
      return buildAdminJsonResponse({ ok: false, error: 'payload_too_large' }, 413);
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      return buildAdminJsonResponse({ ok: false, error: 'invalid_request' }, 400);
    }

    const parsedBody = safeParse(adminLoginBodySchema, parsedJson);
    if (!parsedBody.success) {
      const failure = rateLimiter.recordFailure(clientKey, nowMs);
      if (!failure.allowed) {
        return buildAdminJsonResponse(
          {
            ok: false,
            error: 'rate_limited',
            retryAfterSeconds: failure.retryAfterSeconds,
          },
          429,
          { 'Retry-After': String(failure.retryAfterSeconds) }
        );
      }
      return buildAdminJsonResponse({ ok: false, error: 'invalid_token' }, 401);
    }

    const candidate = parsedBody.output.token.trim();
    if (!verifyAdminToken(candidate, authConfig.token)) {
      const failure = rateLimiter.recordFailure(clientKey, nowMs);
      if (!failure.allowed) {
        return buildAdminJsonResponse(
          {
            ok: false,
            error: 'rate_limited',
            retryAfterSeconds: failure.retryAfterSeconds,
          },
          429,
          { 'Retry-After': String(failure.retryAfterSeconds) }
        );
      }
      return buildAdminJsonResponse({ ok: false, error: 'invalid_token' }, 401);
    }

    rateLimiter.recordSuccess(clientKey);
    const issued = issueAdminSessionToken(authConfig.token, authConfig.sessionTtlSeconds, nowMs);
    const secure = isSecureRequest(c.req.raw, authConfig.trustProxy);
    const setCookie = buildSetAdminCookieHeader(
      issued.cookieValue,
      authConfig.sessionTtlSeconds,
      secure
    );

    return buildAdminJsonResponse(
      {
        ok: true,
        authenticated: true,
        expiresAt: issued.expiresAt,
      },
      200,
      undefined,
      [setCookie]
    );
  });

  app.post('/api/admin/logout', c => {
    const authConfig = getAdminAuthConfig(getEnv());
    const trustProxy = authConfig.enabled ? authConfig.trustProxy : false;

    if (!verifySameOriginMutation(c.req.raw, trustProxy)) {
      return buildAdminJsonResponse({ ok: false, error: 'forbidden_origin' }, 403);
    }

    if (authConfig.enabled) {
      const secure = isSecureRequest(c.req.raw, authConfig.trustProxy);
      const cookieValue = extractAdminSessionCookie(c.req.header('cookie') ?? null, secure);
      if (cookieValue) {
        const nowMs = now();
        const session = verifyAdminSessionToken(cookieValue, authConfig.token, revocations, nowMs);
        if (session) {
          revocations.revoke(session.jti, session.expiresAt, nowMs);
        }
      }
    }

    return buildAdminJsonResponse(
      { ok: true, authenticated: false },
      200,
      undefined,
      buildClearAdminCookieHeaders()
    );
  });

  return app;
}
