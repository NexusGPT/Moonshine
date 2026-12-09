/* A short cache per server process for the two detail reads (person, need): 5 minutes, at most 200 entries.
   In memory only: never written to disk or to the database. Only a readable answer is kept. */

export const CACHE_MS = 5 * 60 * 1000;
export const CACHE_MAX = 200;

export function createCache({ ms = CACHE_MS, max = CACHE_MAX } = {}) {
  const map = new Map();
  return {
    /** The kept value, or undefined when absent or older than `ms` at `nowMs`. */
    get(key, nowMs) {
      const hit = map.get(key);
      if (!hit) return undefined;
      if (nowMs - hit.at > ms) {
        map.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value, nowMs) {
      map.delete(key);
      map.set(key, { at: nowMs, value });
      while (map.size > max) map.delete(map.keys().next().value);
    },
    clear: () => map.clear(),
    get size() {
      return map.size;
    },
  };
}

/** The two caches of this process. */
export const detailCache = { person: createCache(), need: createCache() };
