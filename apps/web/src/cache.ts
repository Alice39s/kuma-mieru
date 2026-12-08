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
 * Stale-While-Revalidate memory cache:
 * - Fresh hit: returns resolved value immediately (zero Promise allocation if needed).
 * - Stale hit: returns stale value immediately and refreshes in background.
 * - Miss: deduplicates concurrent callers onto one inflight fetch.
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
  readonly cacheControl: string;
}

export function buildPrecompressedPayload(
  body: string | Uint8Array<ArrayBuffer>,
  contentType: string,
  status: number,
  cacheControl: string
): PrecompressedPayload {
  const raw: Uint8Array<ArrayBuffer> =
    typeof body === 'string' ? new TextEncoder().encode(body) : body;
  const gzip = Bun.gzipSync(raw, { level: 6 });
  const hash = Bun.hash(raw).toString(36);
  return {
    raw,
    gzip,
    etag: `W/"${hash}-${raw.byteLength}"`,
    contentType,
    status,
    cacheControl,
  };
}

export function servePrecompressed(
  req: Request,
  payload: PrecompressedPayload,
  extraHeaders: Record<string, string>
): Response {
  const ifNoneMatch = req.headers.get('if-none-match');
  const headers: Record<string, string> = {
    ...extraHeaders,
    'Content-Type': payload.contentType,
    'Cache-Control': payload.cacheControl,
    ETag: payload.etag,
    Vary: 'Accept-Encoding',
  };

  if (ifNoneMatch && ifNoneMatch === payload.etag) {
    return new Response(null, { status: 304, headers });
  }

  const acceptEncoding = req.headers.get('accept-encoding') ?? '';
  if (acceptEncoding.includes('gzip') && payload.gzip.byteLength < payload.raw.byteLength) {
    headers['Content-Encoding'] = 'gzip';
    return new Response(payload.gzip, { status: payload.status, headers });
  }

  return new Response(payload.raw, { status: payload.status, headers });
}
