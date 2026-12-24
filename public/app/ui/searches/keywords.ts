/* The criteria of a search as they are shown: their order, their names, and the keywords as groups. A person matches with at least one
   word of each group; a group can also stand offered, not asked yet. */
import type { KeywordOffer, Needs, SearchCrit, SearchField, SearchLike } from "../../../../src/screen-types.ts";
import { groups } from "./facts.ts";

export type KwState = { kg: string[][]; kgl: (string | null)[]; kgf: boolean[]; kgo: KeywordOffer[] };

export const KG_MAX = 8,
  KW_MAX = 40;
const FIRST = ["loc", "lang", "key", "years"];
const LAB: { [id: string]: string[] } = {
  loc: ["map-pin", "Location"],
  lang: ["globe", "Languages"],
  key: ["tag", "Keywords"],
  years: ["clock", "Experience"],
  titles: ["briefcase", "Job titles"]
};
/* a field's label, never its key: the line's own label (a database search writes src "In the CRM", yrs "Last placement"), then
 the field list, then the names of the fields Moonshine itself adds; a field with none of them reads "Other criterion" */
const KNOWN: { [id: string]: string[] } = {
  src: ["database", "In CRM"],
  yrs: ["calendar", "Last placement"],
  rules: ["shield", "Rules of contact"]
};
export const labOf = (X: Needs, id: string, c?: SearchCrit) =>
  LAB[id] ||
  ((g: Partial<SearchField>) => [
    c?.ic || g.ic || (KNOWN[id] || [])[0] || "list-checks",
    (c?.l && c.l !== id ? c.l : "") || g.l || (KNOWN[id] || [])[1] || "Other criterion"
  ])((X.groups || []).find(g => g.id === id) || {});
export const order = (S: SearchLike) => {
  const C = (S.crit || []).filter(c => c && (c.inc.length || c.exc.length));
  return [...FIRST.map(id => C.find(c => c.id === id)).filter(c => !!c), ...C.filter(c => !FIRST.includes(c.id))];
};
export const nOf = (S: SearchLike) => order(S).length;
/* The read answers key.groups (required, with key.labels) and
 key.more (offered: [{ label, words }]). A click on an offered chip makes it a required group; removing a group that came from the offer
 puts it back. One shape for the page of a search and the New search box: { kg, kgl (labels), kgf (came from the offer), kgo (offered) } ---- */
export const kst = (S: SearchLike) => ({
  kg: groups(S).map(g => g.slice()),
  kgl: (S.kgl || []).slice(),
  kgf: (S.kgf || []).slice(),
  kgo: (S.kgo || []).map(o => ({ label: o.label, words: o.words.slice() }))
});
export const norm = (st: KwState) => {
  const n = st.kg.length;
  while (st.kgl.length < n) st.kgl.push(null);
  while (st.kgf.length < n) st.kgf.push(false);
  const keep = st.kg
    .map((g, i) => ((g || []).some(w => String(w).trim()) ? i : -1))
    .filter(i => i >= 0)
    .slice(0, KG_MAX);
  st.kg = keep.map(i => [...new Set(st.kg[i].map(w => String(w).trim()).filter(Boolean))].slice(0, KW_MAX));
  st.kgl = keep.map(i => st.kgl[i] || null);
  st.kgf = keep.map(i => !!st.kgf[i]);
  return st;
};
export const offer = (st: KwState, j: number) => {
  const o = st.kgo[j];
  if (!o || st.kg.length >= KG_MAX) return st;
  st.kgo.splice(j, 1);
  norm(st);
  st.kg.push(o.words.slice(0, KW_MAX));
  st.kgl.push(o.label);
  st.kgf.push(true);
  return st;
};
export const gdel = (st: KwState, i: number) => {
  norm(st);
  if (!st.kg[i]) return st;
  const w = st.kg.splice(i, 1)[0],
    l = st.kgl.splice(i, 1)[0],
    f = st.kgf.splice(i, 1)[0];
  if (f) st.kgo.push({ label: l || w[0], words: w });
  return st;
};
/* the offered groups of an answer's key.more, cleaned: each { label, words } with at least one word */
export const offOf = (more: unknown) =>
  (Array.isArray(more) ? more : [])
    .map(o =>
      o && Array.isArray(o.words)
        ? {
            label: String(o.label || o.words[0] || "")
              .trim()
              .slice(0, 80),
            words: [...new Set(o.words.map((w: unknown) => String(w == null ? "" : w).trim()).filter(Boolean))].slice(
              0,
              KW_MAX
            )
          }
        : null
    )
    .filter((o): o is KeywordOffer => !!(o?.words.length && o.label));
