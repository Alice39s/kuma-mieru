/// <reference types="bun" />
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

export interface SwrCache<T> {
  get(key: string, fetcher: () => Promise<T>): Promise<T>;
  clear(): void;
}

interface SwrEntry<T> {
  value?: T;
  freshUntil: number;
  staleUntil: number;
  inflight?: Promise<T>;
}

/**
 * Shares upstream results across requests with Stale-While-Revalidate semantics.
 * Concurrent callers for the same key share one inflight fetch; stale entries are
 * served immediately while refreshing in the background.
 */
export function createSwrCache<T>(ttlMs: number, staleWindowMs = ttlMs * 4): SwrCache<T> {
  const store = new Map<string, SwrEntry<T>>();

  function refresh(key: string, entry: SwrEntry<T>, fetcher: () => Promise<T>): Promise<T> {
    if (entry.inflight) return entry.inflight;

    const promise = fetcher().then(
      val => {
        const now = Date.now();
        entry.value = val;
        entry.freshUntil = now + ttlMs;
        entry.staleUntil = now + ttlMs + staleWindowMs;
        entry.inflight = undefined;
        return val;
      },
      err => {
        entry.inflight = undefined;
        if (entry.value === undefined && store.get(key) === entry) {
          store.delete(key);
        }
        throw err;
      }
    );

    entry.inflight = promise;
    return promise;
  }

  return {
    get(key, fetcher) {
      if (ttlMs <= 0) {
        let entry = store.get(key);
        if (entry?.inflight) return entry.inflight;
        entry = { freshUntil: 0, staleUntil: 0 };
        store.set(key, entry);
        return refresh(key, entry, fetcher).finally(() => {
          if (store.get(key) === entry) {
            store.delete(key);
          }
        });
      }

      const now = Date.now();
      let entry = store.get(key);

      if (entry && entry.value !== undefined) {
        if (now < entry.freshUntil) {
          return Promise.resolve(entry.value);
        }
        if (now < entry.staleUntil) {
          void refresh(key, entry, fetcher).catch(() => {});
          return Promise.resolve(entry.value);
        }
      }

      if (!entry) {
        entry = { freshUntil: 0, staleUntil: 0 };
        store.set(key, entry);
      }

      return refresh(key, entry, fetcher);
    },
    clear() {
      store.clear();
    },
  };
}

export interface PrecompressedPayload {
  readonly raw: Uint8Array<ArrayBuffer>;
  readonly gzip: Uint8Array<ArrayBuffer>;
  readonly etag: string;
  readonly contentType: string;
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
}

function toArrayBufferView(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy;
}

function compressGzip(raw: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (typeof Bun !== 'undefined' && typeof Bun.gzipSync === 'function') {
    return Bun.gzipSync(raw, { level: 6 });
  }
  return toArrayBufferView(gzipSync(raw, { level: 6 }));
}

function computeEtag(raw: Uint8Array<ArrayBuffer>): string {
  if (typeof Bun !== 'undefined' && typeof Bun.hash === 'function') {
    return `W/"${Bun.hash(raw).toString(36)}-${raw.byteLength}"`;
  }
  const digest = createHash('sha1').update(raw).digest('base64url').slice(0, 12);
  return `W/"${digest}-${raw.byteLength}"`;
}

export function buildPrecompressedPayload(
  body: string | Uint8Array<ArrayBuffer>,
  contentType: string,
  status: number,
  headers: Record<string, string>
): PrecompressedPayload {
  const raw: Uint8Array<ArrayBuffer> =
    typeof body === 'string' ? new TextEncoder().encode(body) : body;
  const gzip = compressGzip(raw);
  return {
    raw,
    gzip,
    etag: computeEtag(raw),
    contentType,
    status,
    headers,
  };
}

export interface ServePrecompressedOptions {
  extraHeaders?: Record<string, string>;
  allowPrecompressedGzip?: boolean;
}

export function servePrecompressed(
  req: Request,
  payload: PrecompressedPayload,
  options?: ServePrecompressedOptions
): Response {
  const allowPrecompressedGzip = options?.allowPrecompressedGzip ?? true;
  const headers: Record<string, string> = {
    ...payload.headers,
    ...options?.extraHeaders,
    'Content-Type': payload.contentType,
    ETag: payload.etag,
  };

  if (allowPrecompressedGzip) {
    const existingVary = headers.Vary;
    if (!existingVary) {
      headers.Vary = 'Accept-Encoding';
    } else if (!existingVary.toLowerCase().includes('accept-encoding')) {
      headers.Vary = `${existingVary}, Accept-Encoding`;
    }
  }

  const ifNoneMatch = req.headers.get('if-none-match');
  if (ifNoneMatch && ifNoneMatch === payload.etag) {
    return new Response(null, { status: 304, headers });
  }

  const acceptEncoding = req.headers.get('accept-encoding') ?? '';
  if (
    allowPrecompressedGzip &&
    acceptEncoding.includes('gzip') &&
    payload.gzip.byteLength < payload.raw.byteLength
  ) {
    headers['Content-Encoding'] = 'gzip';
    return new Response(payload.gzip, { status: payload.status, headers });
  }

  return new Response(payload.raw, { status: payload.status, headers });
}
