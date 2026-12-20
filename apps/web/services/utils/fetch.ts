import http from 'node:http';
import type { OutgoingHttpHeaders } from 'node:http';
import https from 'node:https';
import { Writable, pipeline } from 'node:stream';
import { URL } from 'node:url';
import { createBrotliDecompress, createGunzip } from 'node:zlib';
import { allowInsecureTls, customFetchOptions, upstreamResponseLimit } from './common';

interface CustomResponse {
  ok: boolean;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

interface FetchOptions extends RequestInit {
  maxRetries?: number;
  retryDelay?: number;
  timeout?: number;
  maxResponseBytes?: number;
}

const MAX_DECOMPRESSED_BYTES = 16 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

function resolveRedirectUrl(locationHeader: string | string[], currentUrl: string): string {
  const rawLocation = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;
  const target = new URL(rawLocation, currentUrl);
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new Error(`Unsupported redirect protocol "${target.protocol}" from ${currentUrl}`);
  }
  return target.toString();
}

function buildRedirectHeaders(
  headers: Record<string, string>,
  isCrossOrigin: boolean,
  dropBody: boolean
): Record<string, string> {
  const nextHeaders: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (
      isCrossOrigin &&
      (lower === 'authorization' || lower === 'cookie' || lower === 'proxy-authorization')
    ) {
      continue;
    }
    if (dropBody && (lower === 'content-type' || lower === 'content-length')) {
      continue;
    }
    nextHeaders[key] = value;
  }
  return nextHeaders;
}

function responseDecoders(encoding: string) {
  if (encoding === 'identity') return [];
  if (encoding === 'gzip' || encoding === 'x-gzip') return [createGunzip()];
  if (encoding === 'br') return [createBrotliDecompress()];
  return null;
}

function normalizeRequestHeaders(headers?: RequestInit['headers']): Record<string, string> {
  if (!headers) {
    return {};
  }

  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries());
  }

  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }

  const normalized: Record<string, string> = {};

  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }

    normalized[key] = String(value);
  }

  return normalized;
}

let hasShownInsecureTlsWarning = false;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function makeRequest(
  url: string,
  options: FetchOptions,
  redirectCount = 0
): Promise<CustomResponse> {
  const { timeout = customFetchOptions.timeout, maxResponseBytes, ...fetchOptions } = options;

  const mergedHeaders = {
    ...normalizeRequestHeaders(customFetchOptions.headers),
    ...normalizeRequestHeaders(fetchOptions.headers),
  };

  const mergedOptions = {
    ...customFetchOptions,
    ...fetchOptions,
    headers: mergedHeaders,
  };

  const parsedUrl = new URL(url);
  const protocol = parsedUrl.protocol === 'https:' ? https : http;

  const headers: OutgoingHttpHeaders = {};
  if (mergedOptions.headers) {
    for (const [key, value] of Object.entries(mergedOptions.headers)) {
      headers[key.toLowerCase()] = value;
    }
  }

  return new Promise((resolve, reject) => {
    const isHttps = parsedUrl.protocol === 'https:';

    if (isHttps && allowInsecureTls && !hasShownInsecureTlsWarning) {
      hasShownInsecureTlsWarning = true;
      console.warn(
        'ALLOW_INSECURE_TLS=true: TLS certificate verification is disabled for HTTPS requests.'
      );
    }

    const req = protocol.request(
      url,
      {
        method: mergedOptions.method || 'GET',
        headers,
        timeout,
        ...(isHttps
          ? {
              rejectUnauthorized: !allowInsecureTls,
              minVersion: 'TLSv1.2' as const,
              maxVersion: 'TLSv1.3' as const,
              ciphers: 'HIGH:!aNULL:!MD5',
            }
          : {}),
      },
      res => {
        const statusCode = res.statusCode ?? 0;
        const locationHeader = res.headers.location;
        if (REDIRECT_STATUS_CODES.has(statusCode) && locationHeader) {
          res.resume();
          if (redirectCount >= MAX_REDIRECTS) {
            reject(new Error(`Too many redirects from ${parsedUrl.origin}`));
            return;
          }
          let nextUrl: string;
          try {
            nextUrl = resolveRedirectUrl(locationHeader, url);
          } catch (error) {
            reject(error instanceof Error ? error : new Error(String(error)));
            return;
          }
          const currentMethod = (mergedOptions.method || 'GET').toUpperCase();
          const shouldSwitchToGet =
            statusCode !== 307 &&
            statusCode !== 308 &&
            currentMethod !== 'GET' &&
            currentMethod !== 'HEAD';
          const nextOrigin = new URL(nextUrl).origin;
          const nextOptions: FetchOptions = {
            ...options,
            method: shouldSwitchToGet ? 'GET' : mergedOptions.method,
            body: shouldSwitchToGet ? undefined : mergedOptions.body,
            headers: buildRedirectHeaders(
              mergedHeaders,
              nextOrigin !== parsedUrl.origin,
              shouldSwitchToGet
            ),
          };
          makeRequest(nextUrl, nextOptions, redirectCount + 1).then(resolve, reject);
          return;
        }

        const hasBody =
          req.method !== 'HEAD' &&
          res.statusCode !== 204 &&
          res.statusCode !== 304 &&
          res.headers['content-length'] !== '0';
        const encoding = res.headers['content-encoding']?.trim().toLowerCase() || 'identity';
        const decoders = hasBody ? responseDecoders(encoding) : [];
        if (!decoders) {
          reject(new Error(`Unsupported Content-Encoding "${encoding}" from ${parsedUrl.origin}`));
          res.destroy();
          return;
        }
        const responseLimit = maxResponseBytes ?? upstreamResponseLimit;
        const limit = decoders.length
          ? Math.min(responseLimit, MAX_DECOMPRESSED_BYTES)
          : responseLimit;
        const chunks: Buffer[] = [];
        let size = 0;
        const output = new Writable({
          write(chunk: Buffer, _encoding, done) {
            size += chunk.byteLength;
            if (size > limit) {
              chunks.length = 0;
              done(new RangeError(`Response exceeds ${limit} bytes`));
              return;
            }
            chunks.push(chunk);
            done();
          },
        });

        pipeline([res, ...decoders, output], error => {
          if (error) {
            if (
              size > limit &&
              limit < responseLimit &&
              headers['accept-encoding'] === customFetchOptions.headers['Accept-Encoding']
            ) {
              reject(Object.assign(error, { code: 'ERR_DECOMPRESSED_SIZE' }));
              return;
            }
            const action = decoders.length ? `decode ${encoding}` : 'read';
            const failure = new Error(
              `Failed to ${action} response from ${parsedUrl.origin}: ${error.message}`,
              { cause: error }
            );
            reject('code' in error ? Object.assign(failure, { code: error.code }) : failure);
            return;
          }
          const responseBody = Buffer.concat(chunks, size);
          chunks.length = 0;
          const text = () => Promise.resolve(responseBody.toString('utf8'));
          const responseHeaders = Object.fromEntries(
            Object.entries(res.headers).map(([key, value]) => [
              key,
              Array.isArray(value) ? value.join(', ') : value || '',
            ])
          );
          if (decoders.length) {
            delete responseHeaders['content-encoding'];
            delete responseHeaders['content-length'];
          }
          const response: CustomResponse = {
            ok: res.statusCode ? res.statusCode >= 200 && res.statusCode < 300 : false,
            status: res.statusCode || 0,
            statusText: res.statusMessage || '',
            headers: responseHeaders,
            text,
            json: () => text().then((body): unknown => JSON.parse(body)),
            arrayBuffer: () =>
              Promise.resolve(
                responseBody.buffer.slice(
                  responseBody.byteOffset,
                  responseBody.byteOffset + responseBody.byteLength
                )
              ),
          };

          resolve(response);
        });
      }
    );

    req.on('error', reject);
    req.on('timeout', () => {
      const error = Object.assign(new Error('请求超时'), { code: 'ETIMEDOUT' });
      req.destroy(error);
    });

    if (mergedOptions.body) {
      req.write(mergedOptions.body);
    }

    req.end();
  });
}

export async function customFetch(
  url: string,
  options: FetchOptions = {}
): Promise<CustomResponse> {
  const { maxRetries = customFetchOptions.maxRetries, retryDelay = customFetchOptions.retryDelay } =
    options;

  let requestOptions = options;
  let retryCount = 0;
  for (;;) {
    try {
      return await makeRequest(url, requestOptions);
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error)) throw error;
      if (
        error.code === 'ERR_DECOMPRESSED_SIZE' &&
        (options.method ?? 'GET').toUpperCase() === 'GET' &&
        options.body == null
      ) {
        const headers = new Headers(options.headers);
        headers.set('accept-encoding', 'identity');
        requestOptions = { ...options, headers };
        continue;
      }
      const shouldRetry =
        retryCount < maxRetries &&
        (error.code === 'ECONNRESET' ||
          error.code === 'ETIMEDOUT' ||
          error.code === 'ECONNREFUSED' ||
          error.code === 'EHOSTUNREACH');

      if (shouldRetry) {
        console.warn(`请求失败，正在重试 (${retryCount + 1}/${maxRetries}):`, {
          url,
          error: {
            name: error.name,
            message: error.message,
            code: error.code,
          },
        });

        retryCount++;
        await sleep(retryDelay * retryCount);
      } else {
        console.error('请求错误:', {
          url,
          error: {
            name: error.name,
            message: error.message,
            code: error.code,
            stack: error.stack,
          },
        });
        throw error;
      }
    }
  }
}
