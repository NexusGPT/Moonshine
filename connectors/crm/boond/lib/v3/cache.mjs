/* A short cache per server process for the two detail reads (person, need): 5 minutes, at most 200 entries.
   In memory only: never written to disk or to the database. Only a readable answer is kept. */

export const CACHE_MS = 5 * 60 * 1000;
export const CACHE_MAX = 200;

/** @template V @typedef {{ get: (key: string, nowMs: number) => V | undefined, set: (key: string, value: V, nowMs: number) => void,
      clear: () => void, readonly size: number }} Cache */

/** @template V @param {{ ms?: number, max?: number }} [limits] @returns {Cache<V>} */
export function createCache({ ms = CACHE_MS, max = CACHE_MAX } = {}) {
  /** @type {Map<string, { at: number, value: V }>} */
  const map = new Map();
  return {
    /** The kept value, or undefined when absent or older than `ms` at `nowMs`. */
    get(/** @type {string} */ key, /** @type {number} */ nowMs) {
      const hit = map.get(key);
      if (!hit) return undefined;
      if (nowMs - hit.at > ms) {
        map.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(/** @type {string} */ key, /** @type {V} */ value, /** @type {number} */ nowMs) {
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
/** @type {{ person: Cache<ReturnType<typeof import("./map-person.mjs").toPerson>>, need: Cache<ReturnType<typeof import("./map-need.mjs").toNeedLine> & { text: string | null }> }} */
export const detailCache = { person: createCache(), need: createCache() };
