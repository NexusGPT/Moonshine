/* What the start of a search holds while the page is open, and what it keeps for the next visit (ui.search): the sentence of each need,
   the sources, the availability asked of the CRM and what a person changed on the pieces of the sentence. */
import type { BoxState, SearchUi } from "../../../../src/screen-types-search.ts";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { O01X } from "../data.ts";
import { O01NEED } from "../screen-need.ts";
import { shared } from "../shared.ts";
import { AppStore } from "../store.ts";
import { askedOf, sourceWords } from "../search-asked.ts";
import type { MState } from "./types.ts";

export const data = (K: App): Needs => {
  if (!shared.O01) throw new Error("Missing shared.O01");
  return shared.O01(K);
};

export const FILE = { name: "Need from the client.pdf", meta: "PDF · 2 pages", ic: "file-text" };
export const M: MState = {
  q: "Contract and claim managers in Belgium with 5+ years on infrastructure projects, French and Dutch",
  fq: "",
  file: null,
  src: new Set(["LinkedIn", "CRM"]),
  jd: "crm",
  grp: "titles",
  ff: "",
  sec: new Set(["main"]),
  bool: '("contract manager" OR "claim manager") AND (infrastructure OR rail OR energy) AND (French OR Dutch) NOT "account manager"'
};
export const B: BoxState = { menu: null, kf: -1, ring: null, done: null, undo: null, mi: 0 };
/** nothing open, nothing said under the box */
export const resetB = () =>
  Object.assign(B, {
    menu: null,
    kf: -1,
    ring: null,
    ringK: null,
    done: null,
    undo: null,
    mi: 0,
    items: [],
    av: false
  });
export const EX = () => {
  M.ex ||= new Set();
  return M.ex;
};
export const OV = () => {
  const r0 = SR();
  if (!r0.ov || typeof r0.ov !== "object") r0.ov = {};
  if (!Array.isArray(r0.force)) r0.force = [];
  const r = Object.assign(r0, { ov: r0.ov, force: r0.force });
  if (!M.ovClean) {
    M.ovClean = 1;
    let ch = 0;
    Object.keys(r.ov).forEach(k => {
      const v = r.ov[k];
      if (v?.excl) {
        delete v.excl;
        ch = 1;
        if (!Object.keys(v).length) delete r.ov[k];
      }
    });
    if (ch) AppStore.save("ui.search");
  }
  return r;
};
export const AV = () => {
  const r = SR();
  if (!r.avail || typeof r.avail !== "object") r.avail = { now: false, soon: false, days: 60 };
  return r.avail;
};
/** which people of the CRM are asked for; only a CRM read live says who is free, so a tick kept from one counts for nothing without it */
export const avKind = (X: Needs, a: { now: boolean; soon: boolean }) =>
  !X.crm.available || !(a.now || a.soon) ? "candidates" : !a.soon ? "bench" : a.now ? "bench-soon" : "soon";
export const avLabel = (a: { now: boolean; soon: boolean; days: number }) =>
  a.now && a.soon
    ? `Now or in ${a.days} days`
    : a.now
      ? "Available now"
      : a.soon
        ? `Free in ${a.days} days`
        : "Any time";
export const srcShare = () => (M.src.has("LinkedIn") ? 0.925 : 0) + (M.src.has("CRM") ? 0.075 : 0);
export const sources = () => [...M.src].join(" and ");
export const srcLabel = () => sourceWords([...M.src]);
/** where what is asked now goes: nothing runs while it is nowhere */
export const asked = () => askedOf(sources());
export const TRY = [
  "Claim managers in Brussels or Antwerp, 8+ years in rail or energy, FIDIC, Dutch",
  "Contract engineers in Belgium with 5 to 10 years in construction, French",
  "Senior contract managers who worked at a grid operator, Dutch and English"
];
export const WAYS: [string, string, string, string][] = [
  ["similar", "Find similar", "users", "From up to 5 profiles or a CV"],
  ["jd", "Job description", "file-text", "From CRM, pasted or uploaded"],
  ["boolean", "Boolean", "braces", "Write the expression yourself"],
  ["manual", "Select manually", "sliders-horizontal", "Every search criterion, one by one"]
];
export const COUNT: { [key: string]: number } = { similar: 860, jd: 1240, boolean: 1420 };
export const MST: { [key: string]: string } = {
    "m-range": "years",
    "m-options": "level",
    "m-keywords": "key",
    "m-spot": "spot",
    "m-ind": "ind",
    "m-loc": "loc",
    "m-lang": "lang",
    "m-live": "titles"
  },
  TAQ: { [key: string]: string } = { "m-ind": "eng", "m-loc": "", "m-live": "contract" },
  way = (st: string) => (MST[st] ? "manual" : st);
export const fmt = (n: number) => n.toLocaleString("en-US");
export const SR = (): SearchUi => AppStore.get("ui.search", { pick: null }, 1);
export const Q0 = M.q,
  /** the need the box is for: `at` a click asked for it, `keep` what is read stays (Full screen), `run` the reading starts once the page is open */
  DR: { for: string | null; at: number; shown?: string | null; keep?: boolean; run?: boolean } = { for: null, at: 0 };
export const sentenceOf = (k: string | null | undefined) => {
  const r = SR();
  return k ? String(r.byNeed?.[k] || "") : typeof r.q === "string" ? r.q : O01X?.real ? "" : Q0;
};
export const setDraft = (k: string | null | undefined, v: string) => {
  const r = SR();
  if (k) {
    r.byNeed = r.byNeed || {};
    if (String(v || "").trim()) r.byNeed[k] = String(v);
    else delete r.byNeed[k];
  } else r.q = String(v || "");
  AppStore.save("ui.search");
};
export const needKey = () => {
  const X = O01X;
  return X?.open && O01NEED ? O01NEED.key(X.open) : null;
};
export const forNeed = (X: Needs) => (DR.for && O01NEED ? X.needs.find(n => O01NEED.key(n) === DR.for) || null : null);
