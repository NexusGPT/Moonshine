/* The fields of a search written by hand: the values the people search publishes for each (lists.ts), how close a typed word is to a value,
   and the rules of a range and of a Boolean expression. */
import type { ListValue } from "../../../../src/screen-types-search.ts";
import type { Needs, SearchField } from "../../../../src/screen-types.ts";
import { APPSERVICE } from "../words.ts";
import { marksOf, nw } from "./marks.ts";
import type { Alt } from "./types.ts";

export const parseB = (s: string) => {
  const out: { not: boolean; terms: string[] }[] = [],
    re = /(NOT\s+)?(\(([^()]*)\)|"[^"]*"|[^\s()]+)/g;
  for (const m of s.matchAll(re)) {
    if (/^(AND|OR|NOT)$/i.test(m[2])) continue;
    const inner = m[3] != null ? m[3] : m[2];
    const terms = inner
      .split(/\s+OR\s+/i)
      .map(t => t.replace(/"/g, "").trim())
      .filter(Boolean);
    if (terms.length) out.push({ not: !!m[1], terms });
  }
  return out;
};
export const balanced = (s: string) => {
  let d = 0;
  for (const c of s) {
    if (c === "(") d++;
    if (c === ")") d--;
    if (d < 0) return false;
  }
  return d === 0 && (s.match(/"/g) || []).length % 2 === 0;
};
export const BWORD = new Set([
  "titles",
  "func",
  "skills",
  "plang",
  "comp",
  "pastco",
  "ind",
  "key",
  "school",
  "degree",
  "field"
]);
export const boolFrom = (s: string) => {
  s = String(s || "");
  const q = (v: string) => (/\s/.test(v) ? `"${v.replace(/"/g, "")}"` : v.replace(/"/g, "")),
    seen = new Set(),
    t: string[] = [],
    w: string[] = [];
  marksOf(s)
    .filter(x => BWORD.has(x.key))
    .forEach(x => {
      const v = s.slice(x.a, x.b).trim(),
        k = v.toLowerCase();
      if (!v || seen.has(k)) return;
      seen.add(k);
      (x.key === "titles" ? t : w).push(q(v));
    });
  return [t.length > 1 ? `(${t.join(" OR ")})` : t[0], ...w].filter(Boolean).join(" AND ");
};
export const hsh = (v: string) => [...v].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
export const LIVE = new Set(["titles", "comp", "pastco", "skills", "school", "degree", "field"]);
export const nrm = (s: unknown) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const GLIVE = () => `Searched in ${APPSERVICE.search} as you type: millions of values, no fixed list.`;
export const GSAY: { [key: string]: () => string } = {
  titles: GLIVE,
  comp: GLIVE,
  pastco: GLIVE,
  skills: GLIVE,
  school: GLIVE,
  field: () => `Behind a signed-in API. Searched in ${APPSERVICE.search} as you type.`,
  degree: () =>
    `The published page names examples only (Master's, Bachelor's, Associate's, High School diploma); the degree list is behind a signed-in API. Searched in ${APPSERVICE.search} as you type.`,
  loc: () =>
    `Belgian provinces and cities: the published list holds only Belgium, Antwerp Area and Brussels Area. ${APPSERVICE.searchCap} finds cities live as you type.`,
  zip: () => "No published list of Belgian postal codes, nor of the radius choices."
};
export const DSAY: { [key: string]: () => string } = {
  "Active talent": () => `More active on ${APPSERVICE.network}, more likely to respond`
};
let PREP = false;
/** the published lists join the fields once, on the general set every need's set reads through */
export function prep(X: Needs) {
  if (PREP) return;
  PREP = true;
  const LS = window.O01LISTS || {},
    GS = X.groupsGen || X.groups;
  GS.forEach(g => {
    const L = LS[g.id];
    if (!L) return;
    g.list = L.values || [];
    g.src = L.source;
    g.gap = GSAY[g.id] ? GSAY[g.id]() : L.gap || "";
    g.lnote = L.note || "";
    g.live = LIVE.has(g.id);
    if (L.examples) g.sug = [...L.examples, ...(g.sug || []).filter(v => !L.examples?.includes(v))];
    if (!g.list.length) return;
    const canon = new Map(g.list.map(x => [nrm(x.v), x.v])),
      fix = (a: string[]) => [...new Set(a.map(v => canon.get(nrm(v)) || v))];
    g.inc = fix(g.inc);
    g.exc = fix(g.exc);
    if (g.kind === "options" || g.kind === "toggles") {
      if (g.list.length > 12) {
        delete g.kind;
        g.sug = g.sug || [];
      } else {
        const old = new Map((g.opts || []).map(o => [nrm(o[0]), o]));
        g.opts = g.list.map(x => {
          const o = old.get(nrm(x.v)),
            sh = o ? o[o.length - 1] : 2 + (hsh(x.v) % 28);
          return g.kind === "toggles" ? [x.v, DSAY[x.v] ? DSAY[x.v]() : x.d || "", sh] : [x.v, sh];
        });
        g.inc = g.inc.filter(v => g.list?.some(x => x.v === v));
      }
    }
  });
  const tt = LS.term_time?.values;
  if (tt)
    GS.filter(g => g.id === "titles" || g.id === "comp").forEach(g => {
      g.opt = tt.slice(0, 4).map(x => x.v);
      g.oi = 0;
    });
  const lang = GS.find(g => g.id === "lang");
  if (lang && LS.lang_level) {
    lang.levels = LS.lang_level.values.map(x => x.v.replace(/ proficiency$/, ""));
    if (lang.prof == null) lang.prof = 2;
  }
  const ra = GS.find(g => g.id === "ract");
  if (ra && LS.ract) ra.note = `Sample activity types: ${APPSERVICE.searchCap} does not publish the list.`;
  const ky = GS.find(g => g.id === "key");
  if (ky && LS.key_stop) ky.stop = LS.key_stop.values.map(x => x.v);
}
export const rank = (x: { v: string; path?: string }, q: string) => {
  const v = nrm(x.v);
  if (v.startsWith(q)) return 0;
  if (new RegExp("(^|[^a-z0-9])" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(v)) return 1;
  if (v.includes(q)) return 2;
  if (x.path && nrm(x.path).includes(q)) return 3;
  return -1;
};
export const groupsOf = (list: ListValue[]) => [...new Set(list.flatMap(x => (x.g ? [x.g] : [])))];
export const SECS = [
  ["main", "Most used"],
  ["cand", "Candidate"],
  ["co", "Company"],
  ["edu", "Education"],
  ["spot", "Spotlights"],
  ["act", "Recruiting activity"],
  ["firm", "Rules of the firm"]
];
export const rlab = (g: SearchField) =>
  !g.range
    ? ""
    : g.range[1] >= (g.max ?? NaN)
      ? `${g.range[0]}${g.unit ? " " + g.unit : ""} ${g.more}`
      : `${g.range[0]} to ${g.range[1]}${g.unit ? " " + g.unit : ""}`;
export const setRange = (g: SearchField | undefined, r: number[] | null) => {
  if (!g) return;
  g.range = r;
  g.inc = r ? [rlab(g)] : [];
};
export const setExpr = (g: SearchField | undefined, s: string) => {
  if (!g) return;
  g.expr = s;
  const x = parseB(s);
  g.inc = x.filter(y => !y.not).map(y => y.terms.join(" OR "));
  g.exc = x.filter(y => y.not).map(y => y.terms.join(" OR "));
};
export const none: Partial<SearchField> = {};
export const alts = (X: Needs, k: string, t: string): Alt[] => {
  prep(X);
  const g = X.groups.find(y => y.id === k),
    n = nw(t);
  if (!g) return [];
  if (k === "years" || k === "yrsco" || k === "yrspos") {
    const yg = X.groups.find(y => y.id === "years");
    if (!yg) return [];
    const lab = ([a, b]: number[]) => (b >= (yg.max ?? NaN) ? `${a}+ years` : `${a} to ${b} years`),
      v = +(t.match(/\d+/)?.[0] ?? NaN) || 0;
    return [...(yg.presets || []).map(lab), `${v + 3}+ years`]
      .filter(x => nw(x) !== n)
      .sort((x, y) => Math.abs(+(x.match(/\d+/)?.[0] ?? NaN) - v) - Math.abs(+(y.match(/\d+/)?.[0] ?? NaN) - v))
      .slice(0, 3)
      .map(v2 => ({ v: v2, ic: "clock" }));
  }
  if (k === "loc") {
    const hits = (g.list || []).filter(x => nw(x.v) !== n && nw(x.v).includes(n)),
      cty = hits.map(x => x.v.split(", ").pop()).find(c => nw(c) !== n && (g.list || []).some(y => y.v === c));
    const city = !(g.list || []).some(x => nw(x.v) === n && x.k !== "City");
    return [
      ...(city ? [{ v: `${t} city`, tag: "narrower", ic: "minimize-2" }] : []),
      { v: `${t} and 40 km around`, tag: "wider", ic: "maximize-2" },
      ...hits.slice(0, city ? 1 : 2).map(x => ({ v: x.v, tag: "wider", ic: "maximize-2" })),
      ...(cty ? [{ v: cty, tag: "wider", ic: "maximize-2" }] : [])
    ].slice(0, 4);
  }
  if (g.live)
    return X.real
      ? []
      : (g.sug || [])
          .filter(v => nw(v) !== n)
          .slice(0, 3)
          .map(v => ({ v, ic: g.ic }));
  const vals = (g.list?.length ? g.list.map(x => x.v) : (g.opts || []).map(o => String(o[0]))).filter(v => nw(v) !== n),
    w = n.split(" ")[0];
  return [...vals.filter(v => nw(v).includes(w)), ...vals.filter(v => !nw(v).includes(w))]
    .slice(0, 3)
    .map(v => ({ v, ic: g.ic }));
};
export const finds = (X: Needs, k: string, q: string) => {
  prep(X);
  const g = X.groups.find(y => y.id === k) || none,
    nq = nrm(q.trim()),
    all = g.list?.length
      ? g.list.map(x => x.v)
      : (g.opts || []).map(o => String(o[0])).concat(X.real ? [] : g.sug || []);
  const ranked: [string, number, number][] = all.map((v, i) => [v, rank({ v }, nq), i]);
  const hit = nq
    ? ranked
        .filter(a => a[1] >= 0)
        .sort((a, b) => a[1] - b[1] || a[2] - b[2])
        .map(a => a[0])
    : all;
  return { rows: hit.slice(0, nq ? 3 : 4), n: hit.length, of: all.length };
};
export const article = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");

/** the page a list was read from, and when */
export const srcTip = (g: SearchField) =>
  `${/linkedin\.com/.test(g.src?.page || "") ? `${APPSERVICE.searchHead} Help` : `The ${APPSERVICE.searchName} reference`}, read 4 December 2026`;
