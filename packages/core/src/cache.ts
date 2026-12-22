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
 * In-memory Stale-While-Revalidate cache with inflight request coalescing
 * and bounded LRU eviction.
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
