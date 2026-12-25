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
/* a list of texts, each there once (the people of a sequence): a text is its own id */
const texts = (...as: StoreDoc[]) =>
  as.every(
    a =>
      a === undefined ||
      (Array.isArray(a) && a.every(e => typeof e === "string") && new Set<StoreDoc>(a).size === a.length)
  );
/* The items of one side of a list whose items carry no id (the steps of a sequence), each under the item of the base it is: the same one,
   or the one changed in its place; an added item under `added` and its place. null when a side changed items next to ones it added or took
   out: which is which cannot be told. */
export function placed(base: StoreDoc[], side: StoreDoc[], added: string): Map<string, StoreDoc> | null {
  const least = Math.min(base.length, side.length),
    late = side.length - base.length;
  let head = 0,
    tail = 0;
  while (head < least && same(base[head], side[head])) head++;
  while (tail < least - head && same(base[base.length - 1 - tail], side[side.length - 1 - tail])) tail++;
  if (late && head + tail < least) return null;
  return new Map(
    side.map((e, i) => [i < head || !late ? `${i}` : i >= side.length - tail ? `${i - late}` : added + i, e])
  );
}
/* What a value both sides made holds before either: nothing. Items both hold in the same places from the start count once. */
const before = (m: StoreDoc, t: StoreDoc): StoreDoc => {
  if (!isObj(m) || !isObj(t)) return undefined;
  if (!Array.isArray(m) || !Array.isArray(t)) return Array.isArray(m) || Array.isArray(t) ? undefined : {};
  if (![...m, ...t].every(isObj)) return undefined;
  const n = m.findIndex((e, i) => !same(e, t[i]));
  return n < 0 ? m : m.slice(0, n);
};
/* Three-way merge: base (what this page read, or undefined), mine (this page now), theirs (the database now). */
export function merge(base: StoreDoc, mine: StoreDoc, theirs: StoreDoc): StoreDoc {
  if (base !== undefined && same(mine, base)) return theirs;
  if (base !== undefined && same(theirs, base)) return mine;
  if (same(mine, theirs)) return mine;
  const known = isObj(base);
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
    return [true, merge(inB ? b : known ? before(m, t) : undefined, m, t)];
  };
  const byId = (B: Map<string | null, StoreDoc>, M: typeof B, T: typeof B) => {
    const out = [];
    for (const id of [...T.keys(), ...[...M.keys()].filter(k => !T.has(k))]) {
      const r = field(B.get(id), M.get(id), T.get(id), B.has(id), M.has(id), T.has(id));
      if (r[0]) out.push(r[1]);
    }
    return out;
  };
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const by = (id: (e: StoreDoc) => string | null) =>
      byId(
        new Map((Array.isArray(base) ? base : []).map(e => [id(e), e])),
        new Map(mine.map(e => [id(e), e])),
        new Map(theirs.map(e => [id(e), e]))
      );
    if (records(base, mine, theirs)) return by(idOf);
    if (texts(base, mine, theirs)) return by(String);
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
    const M = placed(base, mine, "mine"),
      T = placed(base, theirs, "theirs");
    if (M && T) return byId(new Map(base.map((e, i) => [`${i}`, e])), M, T);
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

/** The items of a document that name a need by its place: a list (x.searches, x.tasks), the conversations of x.inbox by their id, or the
    sequences of x.sequences. */
const itemsOf = (d: StoreDoc): Map<string, StoreRecord> => {
  const held = isObj(d) && !Array.isArray(d) ? (d.c ?? d.list) : d;
  const items = new Map<string, StoreRecord>();
  if (isObj(held)) for (const [k, x] of Object.entries(held)) if (isObj(x) && !Array.isArray(x)) items.set(k, x);
  return items;
};
const isPlace = (v: StoreDoc) => typeof v === "number" || (typeof v === "string" && /^\d+$/.test(v));
/* An item the store no longer holds has its old place again when nothing but the place moved: a need that was taken out moves the places of
   the others by itself (screen-need.ts placesAfter), and read as a change a person made, it would bring the item back. */
function placesBack(base: StoreDoc, mine: StoreDoc, theirs: StoreDoc) {
  const was = itemsOf(base),
    but = (x: StoreRecord) => JSON.stringify({ ...x, need: null }),
    there = new Set([...itemsOf(theirs).values()].map(but));
  for (const [k, m] of itemsOf(mine)) {
    const b = was.get(k);
    if (b && isPlace(b.need) && (m.need === null || isPlace(m.need)) && but(b) === but(m) && !there.has(but(m)))
      m.need = b.need;
  }
}
/** The ids of the sample's people (server/app/usecases/setup/sample-people.ts), however a document names them. */
const ofTheSample = (who: StoreDoc) => /^(id:|bo:)?(candidate:|pdl-)?(sample|roster)-\d+$/.test(String(who));
const recordOf = (d: StoreDoc): StoreRecord => (isObj(d) && !Array.isArray(d) ? d : {});
/* The sample's people leave for good: a page that writes their records its own way at each load has "changed" them, and nobody's work is lost.
   They are in the people of "data", in a document of people found (by id), and in the conversations of the Inbox (by who). */
function sampleOut(base: StoreDoc, mine: StoreDoc, theirs: StoreDoc) {
  const m = recordOf(mine),
    ids = (d: StoreDoc) => {
      const { people } = recordOf(d);
      return new Set(Array.isArray(people) ? people.map(p => recordOf(p).id) : []);
    };
  if (Array.isArray(m.people)) {
    const [had, there] = [ids(base), ids(theirs)];
    m.people = m.people.filter(p => {
      const { id } = recordOf(p);
      return !(ofTheSample(id) && had.has(id) && !there.has(id));
    });
    return;
  }
  const talks = isObj(m.c),
    held = (d: StoreDoc) => (talks ? recordOf(recordOf(d).c) : recordOf(d)),
    [had, there] = [held(base), held(theirs)];
  for (const [k, x] of Object.entries(held(mine)))
    if (ofTheSample(talks ? recordOf(x).who : k) && k in had && !(k in there)) delete held(mine)[k];
}
/** This page's document (changed in place) without the changes no person made to what somebody else took out meanwhile: read as changes, they
    would bring it back. */
export function afterOthers(base: StoreDoc, mine: StoreDoc, theirs: StoreDoc): StoreDoc {
  placesBack(base, mine, theirs);
  sampleOut(base, mine, theirs);
  return mine;
}
