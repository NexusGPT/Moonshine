/* A short cache per server process for the two detail reads (person, need): 5 minutes, at most 200 entries.
   In memory only: never written to disk or to the database. Only a readable answer is kept. */

export const CACHE_MS = 5 * 60 * 1000;
export const CACHE_MAX = 200;

export type Cache<V> = {
  get: (key: string, nowMs: number) => V | undefined;
  set: (key: string, value: V, nowMs: number) => void;
  clear: () => void;
  readonly size: number;
};

export function createCache<V>({ ms = CACHE_MS, max = CACHE_MAX }: { ms?: number; max?: number } = {}): Cache<V> {
  const map: Map<string, { at: number; value: V }> = new Map();
  return {
    /** The kept value, or undefined when absent or older than `ms` at `nowMs`. */
    get(key: string, nowMs: number) {
      const hit = map.get(key);
      if (!hit) return undefined;
      if (nowMs - hit.at > ms) {
        map.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key: string, value: V, nowMs: number) {
      map.delete(key);
      map.set(key, { at: nowMs, value });
      while (map.size > max) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
    },
    clear: () => map.clear(),
    get size() {
      return map.size;
    }
  };
}

/** The two caches of this process. */
export const detailCache: {
  person: Cache<ReturnType<typeof import("./map-person.ts").toPerson>>;
  need: Cache<ReturnType<typeof import("./map-need.ts").toNeedLine> & { text: string | null }>;
} = { person: createCache(), need: createCache() };
