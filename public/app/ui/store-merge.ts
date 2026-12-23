/* How store.ts puts a page's document and the database's into one when both changed. */
import type { StoreDoc, StoreList, StoreRecord } from "./store.ts";

export const isObj: (o: StoreDoc) => o is StoreRecord | StoreList = o => o !== null && typeof o === "object";
const same = (a: StoreDoc, b: StoreDoc) => JSON.stringify(a) === JSON.stringify(b);
export const idOf = (e: StoreDoc) =>
  isObj(e) && !Array.isArray(e) ? (e.id != null ? "i:" + e.id : typeof e.key === "string" ? "k:" + e.key : null) : null;
export const records = (...as: StoreDoc[]) => {
  const all = as.filter(a => Array.isArray(a) && a.length);
  return all.length > 0 && all.every(a => Array.isArray(a) && a.every(e => idOf(e) != null));
};
/* Three-way merge: base (what this page read, or undefined), mine (this page now), theirs (the database now). */
export function merge(base: StoreDoc, mine: StoreDoc, theirs: StoreDoc): StoreDoc {
  if (base !== undefined && same(mine, base)) return theirs;
  if (base !== undefined && same(theirs, base)) return mine;
  if (same(mine, theirs)) return mine;
  const field = (
    b: StoreDoc,
    m: StoreDoc,
    t: StoreDoc,
    inB: boolean,
    inM: boolean,
    inT: boolean
  ): [true, StoreDoc] | [false] => {
    if (!inM)
      return inB && !same(t, b)
        ? [true, t]
        : inB
          ? [false]
          : [true, t]; /* this page removed it: gone unless the other page changed it */
    if (!inT)
      return inB && !same(m, b)
        ? [true, m]
        : inB
          ? [false]
          : [true, m]; /* the other page removed it: gone unless this page changed it */
    return [true, merge(inB ? b : undefined, m, t)];
  };
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    if (records(base, mine, theirs)) {
      const B = new Map((Array.isArray(base) ? base : []).map(e => [idOf(e), e])),
        M = new Map(mine.map(e => [idOf(e), e])),
        T = new Map(theirs.map(e => [idOf(e), e]));
      const out = [];
      for (const id of [...T.keys(), ...[...M.keys()].filter(k => !T.has(k))]) {
        const r = field(B.get(id), M.get(id), T.get(id), B.has(id), M.has(id), T.has(id));
        if (r[0]) out.push(r[1]);
      }
      return out;
    }
    if (!Array.isArray(base)) {
      const out = [];
      for (let i = 0; i < Math.max(mine.length, theirs.length); i++)
        out.push(
          i < mine.length && i < theirs.length
            ? merge(undefined, mine[i], theirs[i])
            : i < mine.length
              ? mine[i]
              : theirs[i]
        );
      return out;
    } /* no common copy: by place */
    const n = base.length;
    if (mine.length < n) return [...mine, ...theirs.slice(n)];
    if (theirs.length < n) return [...theirs, ...mine.slice(n)];
    const out = [];
    for (let i = 0; i < Math.max(mine.length, theirs.length, n); i++)
      if (i < n) out.push(merge(base[i], mine[i], theirs[i]));
    return [...out, ...theirs.slice(n), ...mine.slice(n)];
  }
  if (isObj(mine) && isObj(theirs) && !Array.isArray(mine) && !Array.isArray(theirs)) {
    const b: StoreRecord = isObj(base) && !Array.isArray(base) ? base : {},
      out: StoreRecord = {};
    for (const k of [...new Set([...Object.keys(theirs), ...Object.keys(mine)])]) {
      const r = field(b[k], mine[k], theirs[k], k in b, k in mine, k in theirs);
      if (r[0]) out[k] = r[1];
    }
    return out;
  }
  return mine;
}
