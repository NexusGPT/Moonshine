/* The pieces of a sentence: what the sentence service read in it (/api/v3/autocomplete), or the page's own reading when that service reads
   nothing, then what the person changed. One vocabulary with the reading of a search (searches/read-sentence.ts), so the box and the criteria never disagree. */
import type { BoxAnswer, BoxPiece } from "../../../../src/screen-types-search.ts";
import type { ReadNeedAnswer } from "../../../../src/screen-types.ts";
import { O01X } from "../data.ts";
import { readSentence } from "../searches/read-sentence.ts";
import { AppStore } from "../store.ts";
import { EX, M, OV } from "./state.ts";
import type { Det, DetSpan, Piece } from "./types.ts";

type Fields = NonNullable<BoxAnswer["fields"]>;
/** what the service answered for the sentence in the box, or null */
const svcOf = (s: string): Fields | null => (M.svc && s === M.q && M.svc.fields?.length ? M.svc.fields : null);

export const DET: Det[] = [
  [
    "Location",
    "map-pin",
    /\b(belgium|brussels|antwerp|ghent|li[eè]ge|flanders|wallonia|luxembourg|netherlands|france)\b/gi
  ],
  [
    "Job title",
    "briefcase",
    /\b((?:[a-z&]+ ){0,3}(?:managers?|engineers?|controllers?|buyers?|analysts?|advisors?|planners?|directors?))\b/gi,
    1
  ],
  ["Years of experience", "clock", /\b(\d+\s*(?:\+|to\s*\d+)?\s*(?:years|yrs))\b/gi],
  ["Industry", "factory", /\b(infrastructure|energy|rail|construction|pharma|retail|utilities|grid|banking)\b/gi],
  ["Languages", "languages", /\b(french|dutch|english|german)\b/gi],
  ["Skills", "wrench", /\b(fidic|nec|primavera|claims handling|negotiation|public procurement|sap|ms project)\b/gi]
];
/** SAMPLE: what can be added for a field a file does not hold */
export const ADD: { [label: string]: string[] } = {
  Location: ["Belgium", "Brussels"],
  "Job title": ["contract managers"],
  "Years of experience": ["5+ years"],
  Industry: ["infrastructure", "rail"],
  Languages: ["French", "Dutch"],
  Skills: ["FIDIC", "NEC", "claims handling"]
};
export const FROM: { [key: string]: string } = {
  Location: "loc",
  "Job title": "titles",
  "Years of experience": "years",
  Industry: "ind",
  Languages: "lang",
  Skills: "skills"
};
export const spans = (s: string) => {
  const out: DetSpan[] = [];
  DET.forEach(([, , re, max], i) => {
    for (const m of [...s.matchAll(re)].filter(x => x[0]).slice(0, max))
      out.push({ i, a: m.index, b: m.index + m[0].length, v: m[0].trim() });
  });
  out.sort((x, y) => x.a - y.a || y.b - x.b);
  const keep = [];
  let end = 0;
  for (const x of out)
    if (x.a >= end) {
      keep.push(x);
      end = x.b;
    }
  return keep;
};
export const RID: { [key: string]: string } = {
  Location: "loc",
  "Job title": "titles",
  "Years of experience": "years",
  Industry: "ind",
  Languages: "lang",
  Skills: "skills"
};
const saidIds = (s: string) => {
  if (!String(s || "").trim()) return null;
  try {
    return new Set(
      readSentence(O01X, s)
        .filter(c => c.inc?.length)
        .map(c => c.id)
    );
  } catch {
    return null;
  }
};
const FAMS: { [key: string]: string[] } = {
  role: ["titles", "func", "emp"],
  company: ["comp", "pastco", "csize", "ctype", "ind"],
  edu: ["school", "degree", "field", "grad"],
  place: ["loc", "zip", "work"],
  skill: ["skills", "lang", "plang"],
  time: ["years", "yrsco", "yrspos", "level", "seen"]
};
const famOf = (id: string) => Object.keys(FAMS).find(f => FAMS[f].includes(id)) || "other";
export const REG = () => {
  const X = O01X;
  return X ? X.groups.map(g => ({ key: g.id, label: g.l, ic: g.ic, fam: famOf(g.id) })) : [];
};
export const nw = (t: unknown) =>
  String(t || "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export const keyOf = (t: string | undefined) => {
  const n = nw(t),
    r = REG();
  if (!n) return "key";
  const six: { [key: string]: string } = {
    location: "loc",
    "job title": "titles",
    "years of experience": "years",
    industry: "ind",
    languages: "lang",
    skills: "skills"
  };
  if (six[n]) return six[n];
  const sg = (x: string) => x.replace(/ies$/, "y").replace(/s$/, ""),
    hit =
      r.find(x => x.key === n) ||
      r.find(x => sg(nw(x.label)) === sg(n)) ||
      r.find(x => sg(nw(x.label)).includes(sg(n)) || sg(n).includes(sg(nw(x.label))));
  return hit ? hit.key : "key";
};
const svcSpans = (s: string, f: Fields | null) => {
  if (!f) return null;
  const lo = String(s).toLowerCase();
  const out: BoxPiece[] = [];
  f.forEach(x => {
    const a = lo.indexOf(String(x.text).toLowerCase());
    if (a >= 0)
      out.push({
        key: keyOf(x.type || x.field),
        a,
        b: a + x.text.length,
        src: "svc",
        unsure: x.unsure === true ? (keyOf(x.type || x.field) === "years" ? "years" : "field") : ""
      });
  });
  return out;
};
const localSpans = (s: string) => {
  s = String(s || "");
  if (!s.trim()) return [];
  const lo = s.toLowerCase();
  const out: BoxPiece[] = [];
  try {
    if (O01X)
      for (const c of readSentence(O01X, s))
        for (const v of c.inc || []) {
          const a = lo.indexOf(String(v).toLowerCase());
          if (v && a >= 0) out.push({ key: c.id, a, b: a + String(v).length, src: "local", unsure: "" });
        }
  } catch (e) {
    console.info("[app search] local reading: " + e);
  }
  for (const x of spans(s)) out.push({ key: RID[DET[x.i][0]], a: x.a, b: x.b, src: "local", unsure: "" });
  return out;
};
export const marksOf = (s: string, own = svcOf(s)) => {
  const keep: BoxPiece[] = [];
  for (const x of (svcSpans(s, own) || localSpans(s)).sort((x, y) => y.b - y.a - (x.b - x.a)))
    if (!keep.some(y => x.a < y.b && x.b > y.a)) keep.push(x);
  return keep.sort((x, y) => x.a - y.a);
};
export const read = (s: string): [label: string, icon: string, found: boolean][] => {
  const sv = svcOf(s),
    ks = new Set(sv ? marksOf(s).map(x => x.key) : []);
  const ids = saidIds(s),
    sp = ids ? null : spans(s);
  return DET.map(([l, icn], i) => [
    l,
    icn,
    ks.has(RID[l]) || (ids ? ids.has(RID[l]) : !!String(s || "").trim() && (sp ?? []).some(x => x.i === i))
  ]);
};
export const foundOf = (s: string) =>
  read(s)
    .filter(x => x[2])
    .map(x => x[0]);
export const SN: { [key: string]: string } = {
  titles: "Job title",
  loc: "Place",
  skills: "Skill",
  comp: "Company",
  years: "Years",
  ind: "Industry",
  level: "Level",
  func: "Function",
  yrsco: "Years in the company",
  yrspos: "Years in the role",
  lang: "Language",
  emp: "Contract type",
  work: "Office or remote",
  zip: "Postcode",
  pastco: "Past companies",
  csize: "Company size",
  ctype: "Company type",
  school: "School",
  degree: "Degree",
  field: "Field of study",
  grad: "Graduation year",
  key: "Keyword"
};
export const F21 = Object.keys(SN).filter(k => k !== "key");
export const SIX = [
  ["titles", "Job title"],
  ["loc", "Place"],
  ["years", "Years"],
  ["lang", "Languages"],
  ["skills", "Skills"],
  ["ind", "Industry"]
];
export const wordOf = (k: string) => (SIX.find(w => w[0] === k) || [])[1] || SN[k] || fld(k).name;
export const YW: { [key: string]: string } = {
  years: "Years of experience",
  yrsco: "Years in the company",
  yrspos: "Years in the role"
};
export const fld = (k: string) => {
  const r = REG().find(y => y.key === k) || { key: "key", label: "Keywords", ic: "text-search", fam: "other" };
  return { ...r, name: SN[k] || r.label };
};
export const wordAt = (s: string, t: string) => {
  const m = new RegExp(
    "(^|[^\\p{L}\\p{N}])(" + String(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?=$|[^\\p{L}\\p{N}])",
    "iu"
  ).exec(s);
  return m ? m.index + m[1].length : -1;
};
export const piecesOf = (s: string, own?: Fields | null): Piece[] => {
  s = String(s || "");
  if (!s.trim()) return [];
  const o = OV();
  let out = marksOf(s, own ?? svcOf(s)).map(x => ({ ...x }));
  o.force.forEach(f => {
    const a = wordAt(s, f.t);
    if (a < 0) return;
    const p = { key: f.k, a, b: a + f.t.length, src: "pick" };
    out = out.filter(y => !(p.a < y.b && p.b > y.a));
    out.push(p);
  });
  return out
    .sort((x, y) => x.a - y.a)
    .map(x => {
      const t = s.slice(x.a, x.b),
        v = o.ov[t.toLowerCase()] || {};
      if (v.rm) return null;
      const key = v.k || x.key;
      return { ...x, key, t, excl: EX().has(t.toLowerCase()), unsure: v.keep || v.k ? "" : x.unsure || "" };
    })
    .filter(x => x !== null);
};

const FIELDS_OF_AI: { [label: string]: string } = {
  Location: "location",
  "Job title": "jobTitles",
  "Years of experience": "years",
  Industry: "industries",
  Languages: "languages",
  Skills: "skills"
};
const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v != null && v !== "" && v !== 0);

/** A file or a pasted text: the AI says which of the six fields it holds. Until it answers, and when it does not in 40 s, the page's own reading shows. */
export function readNeed(text: string, done: () => void) {
  const key = text.slice(0, 200) + text.length;
  if (M.ai && M.ai.key === key && !M.ai.local) return;
  const mine = { key, found: foundOf(text), off: false, wait: true };
  M.ai = mine;
  const end = (found: string[] | null, sample = false) => {
    if (M.ai !== mine) return;
    clearTimeout(late);
    M.ai = { key, found: found ?? mine.found, off: !found, sample };
    done();
  };
  const late = setTimeout(() => end(null), 40000);
  AppStore.ai("read-need", { text }).then(
    (j: ReadNeedAnswer | null) => {
      const f = j?.fields || {};
      end(
        DET.map(d => d[0]).filter(l => filled(f[FIELDS_OF_AI[l]])),
        j?.sample === true
      );
    },
    () => end(null)
  );
}
