/* The word index of the copy's people and its two scores (lane match-server; moved from the ab-search tool, engine3.mjs).
   A person's text is four fields: t = title; s = skills, tools, expertise and activity areas; o = summary, description, training, diplomas;
   c = the shown CV records. Per field: postings word -> { ids, tf }, joined neighbours (2 and 3 words), the words as one spaced string for
   phrases, and each person's length.
   count: a group counts by the best field it is found in (weight); bm25f: idf = ln(1 + (N - df + 0.5) / (df + 0.5)), tf~ = sum of
   w_f * tf_f / (1 - b + b * len_f / avglen_f), word score idf * tf~ / (k1 + tf~), a group by its best word. Pure: no I/O. */

import { rawWords, stem } from "./text.mjs";

/** The four text fields of a person. @typedef {"t" | "s" | "o" | "c"} Field
    The postings of a word: the people (by place) it is in, and how often in each.
    @typedef {{ ids: number[], tf: number[] }} Posting
    One field's index: the words, the joined neighbours, the words as one spaced string per person, each person's length.
    @typedef {{ post: Map<string, Posting>, joined: Map<string, Posting>, spaced: string[], len: Float64Array, avg: number }} FieldIndex
    The postings of one query word per field, and its df over every field.
    @typedef {{ [F in Field]: { ids: Int32Array, tf: Float64Array } } & { df: number }} Found
    The index of the copy's people. @typedef {{ n: number, ids: string[], kind: Uint8Array, F: { [F in Field]: FieldIndex }, cache: Map<string, Found>, joinedFields: Field[] }} Index
    A person's text. @typedef {{ id: string } & { [F in Field]?: string | null }} PersonText */

/** @type {Field[]} */
export const FIELDS = ["t", "s", "o", "c"];
const add = (/** @type {Map<string, Posting>} */ m, /** @type {string} */ k, /** @type {number} */ i) => {
  let e = m.get(k);
  if (!e) {
    e = { ids: [], tf: [] };
    m.set(k, e);
  }
  const L = e.ids.length;
  if (L && e.ids[L - 1] === i) e.tf[L - 1]++;
  else {
    e.ids.push(i);
    e.tf.push(1);
  }
};

/** people: [{ id, t, s, o, c }] -> the index { n, ids, kind (1 = consultant), F }. joinedFields: the fields whose neighbour words are also
    indexed written as one (default all four; M2's smaller way leaves the CV out: ["t", "s", "o"]). */
/** @param {PersonText[]} people @param {{ joinedFields?: readonly Field[] }} [options] @returns {Index} */
export function buildIndex(people, { joinedFields = FIELDS } = {}) {
  const J = new Set(joinedFields);
  const n = people.length,
    field = () => ({ post: new Map(), joined: new Map(), spaced: new Array(n), len: new Float64Array(n), avg: 0 }),
    F = { t: field(), s: field(), o: field(), c: field() };
  people.forEach((p, i) => {
    for (const f of FIELDS) {
      const raw = rawWords(p[f] ?? ""),
        st = raw.map(stem),
        x = F[f];
      x.len[i] = raw.length;
      x.spaced[i] = raw.length ? " " + st.join(" ") + " " : "";
      for (const w of st) add(x.post, w, i);
      if (J.has(f))
        for (let k = 0; k + 1 < raw.length; k++) {
          add(x.joined, stem(raw[k] + raw[k + 1]), i);
          if (k + 2 < raw.length) add(x.joined, stem(raw[k] + raw[k + 1] + raw[k + 2]), i);
        }
    }
  });
  for (const f of FIELDS) {
    let s = 0;
    for (let i = 0; i < n; i++) s += F[f].len[i];
    F[f].avg = n ? s / n || 1 : 1;
  }
  return {
    n,
    ids: people.map(p => p.id),
    kind: Uint8Array.from(people, p => (p.id.startsWith("resource:") ? 1 : 0)),
    F,
    cache: new Map(),
    joinedFields: [...J]
  };
}

const countIn = (/** @type {string} */ hay, /** @type {string} */ needle) => {
  let c = 0,
    k = hay.indexOf(needle);
  while (k >= 0) {
    c++;
    k = hay.indexOf(needle, k + needle.length - 1);
  }
  return c;
};
/** The postings of one query word or phrase per field, and its df over every field; kept on the index (at most 20,000 terms). */
/** @param {Index} I @param {string} q @returns {Found | null | undefined} */
export function postingsOf(I, q) {
  const raw = rawWords(q),
    key = raw.map(stem).join(" ");
  if (!raw.length) return null;
  if (I.cache.has(key)) return I.cache.get(key);
  const empty = () => ({ ids: new Int32Array(0), tf: new Float64Array(0) }),
    out = { t: empty(), s: empty(), o: empty(), c: empty(), df: 0 },
    any = new Set();
  for (const f of FIELDS) {
    const x = I.F[f],
      m = new Map();
    const put = (/** @type {Posting | undefined} */ e) => {
      if (e) e.ids.forEach((i, k) => m.set(i, (m.get(i) ?? 0) + e.tf[k]));
    };
    if (raw.length === 1) {
      put(x.post.get(stem(raw[0])));
      put(x.joined.get(stem(raw[0])));
    } else {
      const st = raw.map(stem),
        phrase = " " + st.join(" ") + " ";
      const lists = st.map(w => x.post.get(w)?.ids ?? []).sort((a, b) => a.length - b.length);
      for (const i of lists[0]) {
        const c = countIn(x.spaced[i], phrase);
        if (c) m.set(i, (m.get(i) ?? 0) + c);
      }
      put(x.post.get(stem(raw.join(""))));
    }
    out[f] = { ids: Int32Array.from(m.keys()), tf: Float64Array.from(m.values()) };
    for (const i of m.keys()) any.add(i);
  }
  out.df = any.size;
  if (I.cache.size >= 20000) I.cache.clear();
  I.cache.set(key, out);
  return out;
}
export const idfOf = (/** @type {number} */ N, /** @type {number} */ df) => Math.log(1 + (N - df + 0.5) / (df + 0.5));

/** Scores every person for groups of words: Float64Array(n). w = { t, s, o, c } field weights; mode "count" or "bm25f".
    count: per person, the number of groups hit (the best field's weight); bm25f: the sum of the groups' best word scores. */
/** @param {Index} I @param {string[][]} groups @param {{ [F in Field]: number }} w @param {"count" | "bm25f"} mode @param {{ k1?: number, b?: number }} [options] */
export function scoreGroups(I, groups, w, mode, { k1 = 1.2, b = 0.75 } = {}) {
  const n = I.n,
    score = new Float64Array(n),
    best = new Float64Array(n),
    acc = new Float64Array(n);
  for (const g of groups) {
    const all = new Set();
    for (const word of g) {
      const P = postingsOf(I, word);
      if (!P) continue;
      const touched = [];
      for (const f of FIELDS) {
        if (!w[f]) continue;
        const x = I.F[f],
          e = P[f];
        for (let k = 0; k < e.ids.length; k++) {
          const i = e.ids[k];
          if (acc[i] === 0) touched.push(i);
          if (mode === "bm25f") acc[i] += (w[f] * e.tf[k]) / (1 - b + (b * x.len[i]) / x.avg);
          else if (w[f] > acc[i]) acc[i] = w[f];
        }
      }
      const idf = mode === "bm25f" ? idfOf(n, P.df) : 0;
      for (const i of touched) {
        const s = mode === "bm25f" ? (idf * acc[i]) / (k1 + acc[i]) : acc[i];
        acc[i] = 0;
        if (s > best[i]) best[i] = s;
        all.add(i);
      }
    }
    for (const i of all) {
      score[i] += best[i];
      best[i] = 0;
    }
  }
  return score;
}
