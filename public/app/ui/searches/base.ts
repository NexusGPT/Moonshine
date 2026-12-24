import type { Model, RState } from "./types.ts";
import type { App, Needs, Person, PersonPrivate, SearchRec } from "../../../../src/screen-types.ts";
import { O01SNAME } from "../data.ts";
import { shared } from "../shared.ts";
import { AppStore } from "../store.ts";
import { APPWORDS } from "../words.ts";

export const RUNS = (v: unknown) =>
  AppStore && typeof AppStore.listOf === "function"
    ? AppStore.listOf(v, "x.searches", Array.isArray)
    : Array.isArray(v)
      ? v.filter(Array.isArray)
      : [];
let XX: Needs | undefined;
export const data = (K: App) => {
  if (!XX) {
    if (!shared.O01) throw new Error("the needs document is not built yet");
    XX = shared.O01(K);
  }
  return XX;
};
export const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
  STONE = ["mute", "ink", "sky", "warn", "good", "info"];
export const EV = {
  met: ["Met", "good", "check"],
  probable: ["Likely", "info", "equal"],
  not_stated: ["To check", "warn", "circle-help"],
  not_met: ["Not met", "bad", "x"]
};
export const yn = (r: { status: string }) =>
    r.status === "not_met" ? "No" : r.status === "not_stated" ? "Unsure" : "Yes",
  pc = (v: number) => Math.round(v * 100);
export const sub = (K: App) => K.P.find(p => K.stage(p) === "Interview");
export const pst = (K: App, p: Person) => {
  const s = K.stage(p);
  return p === sub(K)
    ? 5
    : s === "Interview"
      ? 4
      : s === APPWORDS.KEY.replied
        ? 3
        : s === APPWORDS.KEY.contacted
          ? 2
          : s === "Kept"
            ? 1
            : 0;
};
export const ST = () => AppStore;
export const sc = (K: App, p: Person) =>
  p.pdl ? (p.computed && Number.isFinite(p.score) && data(K).critOK() ? p.score : null) : data(K).scoreOf(p);
export const PDL: Person[] = [];
export const PRIV: Map<string, PersonPrivate> = new Map();
export const privOf = (p: Person) => (p?.id && PRIV.get(p.id)) || null;
/* a person's place comes from a map of the list (PDL for the people of a paid search, K.P for the others), made again when the list
   changes or a person is not where the map says */
const PXC: WeakMap<Person[], { n: number; m: Map<Person, number> }> = new WeakMap();
export const at = (L: Person[], p: Person) => {
  let e = PXC.get(L);
  if (!e || e.n !== L.length) {
    e = { n: L.length, m: new Map(L.map((q, i) => [q, i])) };
    PXC.set(L, e);
  }
  let i = e.m.get(p);
  if (i !== undefined && L[i] === p) return i;
  e = { n: L.length, m: new Map(L.map((q, j) => [q, j])) };
  PXC.set(L, e);
  i = e.m.get(p);
  return i === undefined ? -1 : i;
};
export const pid = (K: App, p: Person) => (p?.pdl ? -1 - at(PDL, p) : at(K.P, p));
export const per = (K: App, i: number) => (i < 0 ? PDL[-1 - i] : K.P[i]);
export const noPDL = () => !!AppStore?.off || new URLSearchParams(location.search).get("nopdl") === "1";
export const str = (v: unknown) => (v == null ? "" : String(v).trim());
export const yr = (v: unknown) => {
  const m = str(v).match(/\d{4}/);
  return m ? +m[0] : null;
};
export const nf = (v: unknown) => Number(v || 0).toLocaleString("en-US"),
  pl = (v: unknown, a: string, b: string) => `${nf(v)} ${Number(v) === 1 ? a : b}`;
export const svcId = (p: Partial<Person>) => str(p?.id).replace(/^pdl-/, "");
export const itemOf = (K: App, S: SearchRec) => (S?.at != null ? data(K).searches[S.at] : null);
export const okOf = (K: App, S: SearchRec) => {
  const it = itemOf(K, S);
  return !it || !!data(K).searchOK(it);
};
type UiSearches = { added: string[]; hide?: string[]; later?: { [key: string]: boolean } };
export const MY = () => ST().get("ui.searches", (): UiSearches => ({ added: [] }), 1);
export const low = (s: unknown) => String(s == null ? "" : s).toLowerCase();
export const has = (s: unknown, v: unknown) => low(s).includes(low(v).replace(/"/g, "").trim());
export const pos = (p: Person) => p.positions || [];
export const clock = () => new Date().toISOString();
export const R: RState = {
  last: "",
  sel: null,
  person: null,
  sched: null,
  draft: null,
  chg: 0,
  added: new Set(),
  run: null,
  busy: new Set(),
  wdRun: new Set(),
  wdSim: {},
  loosen: new Set()
};
/** the name of a search as every screen writes it */
export const nameOf = (S: SearchRec) => String((O01SNAME ? O01SNAME(S) : S.name) || "Search");
/** the person who is open, or none */
export const personOf = (K: App) => (R.person == null ? null : (per(K, R.person) ?? null));
export const still = () => document.documentElement.classList.contains("still");
/** the searches as they were read, until one is added */
export const HELD: { m?: Model } = {};
/** true while the page of the searches, or a search open in its need, is on screen */
export const HERE = { on: false };
export const shown = () => HERE.on;
/** draws the page again */
export const again = (K: App) => K.redraw();
