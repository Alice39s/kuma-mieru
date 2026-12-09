/// <reference types="bun" />
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

export interface SwrCache<T> {
  get(key: string, fetcher: () => Promise<T>): Promise<T>;
  clear(): void;
  size(): number;
}

export interface SwrCacheOptions {
  staleWindowMs?: number;
  maxEntries?: number;
}

interface SwrEntry<T> {
  value?: T;
  freshUntil: number;
  staleUntil: number;
  inflight?: Promise<T>;
}

const DEFAULT_MAX_ENTRIES = 256;

/**
 * Shares upstream results across requests with Stale-While-Revalidate semantics.
 * Concurrent callers for the same key share one inflight fetch; stale entries are
 * served immediately while refreshing in the background. Bounded by maxEntries
 * with LRU-style eviction to prevent unbounded memory growth.
 */
export function createSwrCache<T>(ttlMs: number, options?: number | SwrCacheOptions): SwrCache<T> {
  const staleWindowMs =
    typeof options === 'number' ? options : (options?.staleWindowMs ?? ttlMs * 4);
  const maxEntries =
    typeof options === 'number'
      ? DEFAULT_MAX_ENTRIES
      : Math.max(1, options?.maxEntries ?? DEFAULT_MAX_ENTRIES);

  const store = new Map<string, SwrEntry<T>>();

  function touch(key: string, entry: SwrEntry<T>) {
    store.delete(key);
    store.set(key, entry);
  }

  function evictIfNeeded(now: number) {
    if (store.size < maxEntries) return;

    for (const [k, v] of store) {
      if (!v.inflight && (v.value === undefined || now >= v.staleUntil)) {
        store.delete(k);
      }
      if (store.size < maxEntries) return;
    }

    for (const [k, v] of store) {
      if (!v.inflight) {
        store.delete(k);
      }
      if (store.size < maxEntries) return;
    }
  }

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
        touch(key, entry);
        if (now < entry.freshUntil) {
          return Promise.resolve(entry.value);
        }
        if (now < entry.staleUntil) {
          void refresh(key, entry, fetcher).catch(() => {});
          return Promise.resolve(entry.value);
        }
      }

      if (!entry) {
        evictIfNeeded(now);
        entry = { freshUntil: 0, staleUntil: 0 };
        store.set(key, entry);
      }

      return refresh(key, entry, fetcher);
    },
    clear() {
      store.clear();
    },
    size() {
      return store.size;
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

function stripWeakPrefix(tag: string): string {
  return tag.startsWith('W/') || tag.startsWith('w/') ? tag.slice(2) : tag;
}

export function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (!trimmed) return false;
  if (trimmed === '*') return true;

  const target = stripWeakPrefix(etag.trim());
  for (const rawCandidate of trimmed.split(',')) {
    const candidate = rawCandidate.trim();
    if (!candidate) continue;
    if (candidate === '*' || stripWeakPrefix(candidate) === target) {
      return true;
    }
  }
  return false;
}

export function acceptsGzip(header: string | null): boolean {
  if (!header) return false;
  for (const rawPart of header.split(',')) {
    const [encodingRaw, ...params] = rawPart.trim().split(';');
    const encoding = encodingRaw?.trim().toLowerCase();
    if (encoding !== 'gzip' && encoding !== 'x-gzip') continue;

    let q = 1;
    for (const param of params) {
      const [key, value] = param.trim().split('=');
      if (key?.trim().toLowerCase() === 'q' && value !== undefined) {
        const parsed = Number.parseFloat(value.trim());
        if (Number.isFinite(parsed)) {
          q = parsed;
        }
      }
    }
    if (q > 0) return true;
  }
  return false;
}

export function servePrecompressed(
  req: Request,
  payload: PrecompressedPayload,
  options?: ServePrecompressedOptions
): Response {
  const allowPrecompressedGzip = options?.allowPrecompressedGzip ?? true;
  // Use Headers for case-insensitive override so extraHeaders cleanly replace lowercase upstream headers.
  const headers = new Headers();
  for (const [key, value] of Object.entries(payload.headers)) {
    headers.set(key, value);
  }
  if (options?.extraHeaders) {
    for (const [key, value] of Object.entries(options.extraHeaders)) {
      headers.set(key, value);
    }
  }
  headers.set('Content-Type', payload.contentType);
  headers.set('ETag', payload.etag);

  if (allowPrecompressedGzip) {
    const existingVary = headers.get('vary');
    if (!existingVary) {
      headers.set('Vary', 'Accept-Encoding');
    } else if (!existingVary.toLowerCase().includes('accept-encoding')) {
      headers.set('Vary', `${existingVary}, Accept-Encoding`);
    }
  }

  if (matchesIfNoneMatch(req.headers.get('if-none-match'), payload.etag)) {
    return new Response(null, { status: 304, headers });
  }

  const useGzip =
    allowPrecompressedGzip &&
    acceptsGzip(req.headers.get('accept-encoding')) &&
    payload.gzip.byteLength < payload.raw.byteLength;

  if (useGzip) {
    headers.set('Content-Encoding', 'gzip');
    headers.set('Content-Length', String(payload.gzip.byteLength));
    return new Response(req.method === 'HEAD' ? null : payload.gzip, {
      status: payload.status,
      headers,
    });
  }

  if (allowPrecompressedGzip || req.method === 'HEAD') {
    headers.set('Content-Length', String(payload.raw.byteLength));
  }
  return new Response(req.method === 'HEAD' ? null : payload.raw, {
    status: payload.status,
    headers,
  });
}
