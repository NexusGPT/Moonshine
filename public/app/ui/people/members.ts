/* The people the app holds: which needs each one is in and how far, where they came from, and what this page keeps about them.
   In the sample, who is in which need, the scores there, the sources and the CRM records are invented values. */
import { APP } from "../../_kit/app.ts";
import type { App, Member, Need, Needs, Person } from "../../../../src/screen-types.ts";
import { isFromFile } from "../copy-ids.ts";
import { O01CLOCK } from "../data.ts";
import { dayTime, lastContact } from "../last-contact.ts";
import { messagesWith } from "../replies-waiting.ts";
import { O01NEEDPPL } from "../screen-need.ts";
import { O01SEQ } from "../screen-sequences.ts";
import { shared } from "../shared.ts";
import { AppStore } from "../store.ts";
import { APPSERVICE, APPWORDS } from "../words.ts";
import type { Model } from "../table/model.ts";
import type { Added, Memory, MyDoc, NewPerson, Place, Removal, Row } from "./types.ts";

let XX: Needs | undefined;
export const data = (K: App): Needs => {
  if (XX) return XX;
  if (!shared.O01) throw new Error("the needs are not loaded");
  XX = shared.O01(K);
  return XX;
};
/** the six stage names of the settings; a step is kept as its number 0 to 5 */
export const steps = () => APPWORDS.stages;
export const isReal = (K: App) => !!data(K).real;
/** the table reads the copy of the CRM (copy.ts sets it); without one it lists the app's own people */
export const mode = { copy: false };
/** the table on screen, made by state.ts: another one takes its place when the copy starts or stops to answer */
export const page: { T: Model<Row> | null } = { T: null };
export const table = () => {
  if (!page.T) throw new Error("the People table is not made yet");
  return page.T;
};
/** the People page is the one on screen */
export const shown = () => document.body.dataset.cur === "o01-people";
/** keeps what changed and draws the page again, or the page of the person that asked it; another screen is left as it is */
export function again() {
  keep(APP);
  if (shown() || document.body.dataset.cur === "o01-person") APP.redraw();
}

/* ---- the memory of the page ---- */

const noForm = (): NewPerson => ({ src: "", name: "", title: "", company: "", city: "", link: "" });
export const Q: Memory = {
  last: "",
  open: null,
  sheet: null,
  show: null,
  M: null,
  removed: new Map(),
  crm: new Set(),
  seq: new Set(),
  add: { ids: [], to: 1, st: 1 },
  dup: { i: 0, pick: {}, done: new Set() },
  rm: [],
  np: noForm(),
  saved: ""
};
export const newForm = (from: Partial<NewPerson> = {}) => (Q.np = { ...noForm(), ...from });
/** only the state "loaded" reads and writes the database: the drawn states stay as drawn */
export const mine = (): MyDoc =>
  AppStore.get("ui.people", { person: null, w: null, removed: {}, crm: [], seq: [], dups: {} }, 1);
/** the place of the person a line stands for: "7-n2" is the seventh person under need 2 */
export const placeOf = (id: number | string) => (typeof id === "number" ? id : Number(String(id).split("-")[0]));
/** the open person when the app holds them; a line that is only in the copy has no place */
export const openPlace = () => (Q.open == null || String(Q.open).includes(":") ? null : placeOf(Q.open));
const byId = (K: App, id: string | number) => K.P.findIndex(p => p.id === id);

export function load(K: App) {
  const my = mine(),
    places = (ids: (string | number)[]) => ids.map(id => byId(K, id)).filter(i => i > -1);
  Q.removed = new Map(
    Object.entries(my.removed || {})
      .map(([id, r]): [number, Removal] => [byId(K, id), r])
      .filter(([i]) => i > -1)
  );
  Q.crm = new Set(places(my.crm || []));
  Q.seq = new Set(places(my.seq || []));
  Q.dup.done = new Set(places(Object.keys(my.dups || {})));
  Q.open = my.person == null ? null : (places([my.person])[0] ?? null);
}
function keep(K: App) {
  if (Q.last !== "loaded") return;
  const my = mine(),
    id = (i: number) => K.P[i]?.id,
    at = openPlace();
  my.person = at == null ? null : (id(at) ?? null);
  my.removed = Object.fromEntries([...Q.removed].map(([i, r]) => [id(i), r]).filter(([i]) => i));
  my.crm = [...Q.crm].map(id).filter(Boolean);
  my.seq = [...Q.seq].map(id).filter(Boolean);
  my.view = page.T?.state.view;
  const now = JSON.stringify(my);
  if (now === Q.saved) return;
  Q.saved = now;
  AppStore.save("ui.people");
}

/** The people of the app change their places in `change`: what this page holds by place is found again by id. */
export function replaced(K: App, change: () => void) {
  const { open } = Q;
  keep(K);
  change();
  if (Q.last === "loaded") load(K);
  /* a line of the copy is open by its own key, which no change of places touches */
  if (String(open).includes(":")) Q.open = open;
  Q.M = null;
}

/* ---- what is worked out once per drawing ---- */

/** kept until the drawing ends (the next task): a cell never works out again what the line above it did */
function perDraw<T>(make: () => T) {
  let now: { v: T } | null = null;
  return () => {
    if (!now) {
      now = { v: make() };
      queueMicrotask(() => {
        now = null;
      });
    }
    return now.v;
  };
}
const places = perDraw(() => new Map(APP.P.map((p, i) => [p, i])));
export const idx = (K: App, p: Person) => places().get(p) ?? K.P.indexOf(p);
const ranks = perDraw(() => {
  const list = [...APP.P].sort((a, b) => (b.score || 0) - (a.score || 0));
  return {
    list,
    pos: new Map(list.map((p, i) => [p, i])),
    sent: APP.P.find(x => APP.stage(x) === "Interview")
  };
});
/** every person, the best score first */
export const ranked = () => [...ranks().list];
/** the same without the people removed here */
export const here = (K: App) => ranked().filter(p => !Q.removed.has(idx(K, p)));

/* ---- the needs of a person ---- */

/** the stage of a person of the sample in its first need */
function sampleStep(K: App, p: Person) {
  const s = K.stage(p),
    { KEY } = APPWORDS;
  if (p === ranks().sent) return 5;
  return s === "Interview" ? 4 : s === KEY.replied ? 3 : s === KEY.contacted ? 2 : s === "Kept" ? 1 : 0;
}
/** the sample puts everyone in its first need, contract managers also in "Bid Manager" and safety people in "HSE Advisor" */
function sampleMembers(K: App) {
  const { needs } = data(K),
    named = (t: string) => needs.findIndex(n => n.need === t),
    bid = named("Bid Manager"),
    hse = named("HSE Advisor");
  let k = 0;
  return new Map(
    K.P.map((p, i): [number, Place[]] => {
      if (!needs[0]) return [i, []];
      const title = String(p.positions?.[0]?.title || "").toLowerCase(),
        rank = ranks().pos.get(p) ?? 0,
        m: Place[] = [
          {
            n: 0,
            s: sampleStep(K, p),
            sc: p.score ?? null,
            t: 20 - rank,
            at: rank < 5 ? `Today ${O01CLOCK.todayAt(240)}` : "1 December"
          }
        ];
      if (hse > -1 && /safety|hse|prevention/.test(title)) m.push({ n: hse, s: 2, sc: 86, t: 8, at: "28 November" });
      else if (bid > -1 && /contract manager/.test(title) && k < 3) {
        const sc = p.score == null ? null : Math.min(94, p.score + 9 - k * 4);
        m.push({ n: bid, s: k === 0 ? 1 : 0, sc, t: 6 - k, at: "26 November" });
        k++;
      }
      return [i, m];
    })
  );
}
/** who is in which need: the people added to a need, and in real mode the people it lists */
export function members(K: App) {
  if (Q.M) return Q.M;
  const X = data(K),
    M: Map<number, Place[]> = X.real ? new Map(K.P.map((_, i) => [i, []])) : sampleMembers(K),
    who = O01NEEDPPL,
    put = (n: Need, p: Person, place: Pick<Place, "sc" | "t" | "at">) => {
      const m = M.get(K.P.indexOf(p));
      if (m && !m.some(x => x.n === n.i)) m.push({ n: n.i, s: who.step(n, p), ...place });
    },
    left = (n: Need, p: Person) => Array.isArray(n.gone) && n.gone.includes(who.who(p) ?? "");
  for (const n of X.needs) {
    (n.added || []).forEach((a: Added | null, j: number) => {
      const e = a && typeof a === "object" ? a : { id: a ?? undefined },
        p = e.id == null ? undefined : K.P.find(x => x && (x.id === e.id || who.who(x) === e.id));
      if (p && !left(n, p)) put(n, p, { sc: e.sc ?? null, t: 30 + j, at: e.at || "Today" });
    });
    if (X.real) for (const p of who.of(n).people || []) put(n, p, { sc: null, t: 20, at: "Today" });
  }
  Q.M = M;
  return M;
}
/** every need of a person, the newest first, closed ones too: their history. A score shows once the criteria of its need are confirmed. */
export function msAll(K: App, p: Person): Place[] {
  const X = data(K);
  return [...(members(K).get(idx(K, p)) || [])]
    .sort((a, b) => b.t - a.t)
    .map(m => (m.n === X.open?.i ? { ...m, sc: p.score ?? m.sc } : m))
    .map(m => (X.critOK(X.needs[m.n]) ? m : { ...m, sc: null, nc: true }));
}
const openPlaces = perDraw(
  () => new Set(data(APP).needs.flatMap((n: Need, i: number) => (data(APP).needOpen(n) ? [i] : [])))
);
const byPerson = perDraw(() => new Map<Person, Place[]>());
/** the open needs of a person: what goes on now */
export function ms(K: App, p: Person): Place[] {
  const had = byPerson().get(p);
  if (had) return had;
  const now = msAll(K, p).filter(m => openPlaces().has(m.n));
  byPerson().set(p, now);
  return now;
}
export const msShut = (K: App, p: Person) => msAll(K, p).filter(m => !openPlaces().has(m.n));
export const openNeeds = (K: App): Need[] =>
  data(K)
    .openNeeds()
    .map(x => x.n);
/** the best score over these places; null when none is known, nc when only unconfirmed criteria hold it back */
export function best(places: Place[]): Pick<Place, "sc" | "nc"> {
  const known = places.map(m => m.sc).filter(s => s != null);
  return known.length ? { sc: Math.max(...known) } : { sc: null, nc: places.some(m => m.nc) };
}
/** the furthest step in an open need */
export const furthest = (K: App, p: Person) => Math.max(0, ...ms(K, p).map(m => m.s));
/** the furthest step ever: a message sent stays sent when its need is closed */
export const furthestEver = (K: App, p: Person) => Math.max(0, ...msAll(K, p).map(m => m.s));

/* ---- what is known of a person ---- */

export const noContact = (K: App, p: Person) => !data(K).canContact(p);
export const longDay = (d: string | null | undefined) => {
  const t = d ? new Date(d) : null;
  return t && !Number.isNaN(+t)
    ? t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : "";
};
/** the number at the end of an id of the CRM: "candidate:12" is record 12, and so is "candidate:s2-12", the 12 of a later CRM
    (server/app/crm-copy/sources.ts) */
export const recordNo = (id: string | number | null | undefined) =>
  String(id || "")
    .split(":")
    .pop()
    ?.replace(/^s[1-9]\d*-/, "") || "";
const third = (p: Person) => (ranks().pos.get(p) ?? 0) % 3 === 1;
/** what the page holds is true: a signed-in person's data, or the copy of the CRM */
const known = (K: App) => isReal(K) || mode.copy;
export const inCrm = (K: App, p: Person) =>
  known(K) ? !!p.bo?.id && !isFromFile(p.bo.id) : third(p) || Q.crm.has(idx(K, p)) || msAll(K, p).some(m => m.s >= 5);
export type Source = "search" | "CRM" | "file" | "cv";
export function sourceOf(K: App, p: Person): Source {
  if (!known(K)) return third(p) ? "CRM" : ranks().pos.get(p) === 5 ? "cv" : "search";
  if (isFromFile(p.bo?.id)) return "file";
  if (p.src === "crm" || p.bo?.id) return "CRM";
  return p.source === "cv" || p.src === "cv" ? "cv" : "search";
}
/** the source of a line: the copy says its own, the app those of its people */
export const sourceOfRow = (K: App, r: Row): Source =>
  r.line?.fromFile ? "file" : r.line || !r.p ? "CRM" : sourceOf(K, r.p);
export const sources = (): { [s in Source]: { icon: string; label: string } } => ({
  search: {
    icon: "linkedin",
    label: APPSERVICE.searchHead === "People search" ? "People search" : `${APPSERVICE.searchHead} search`
  },
  CRM: { icon: "database", label: "CRM" },
  file: { icon: "file-up", label: "File" },
  cv: { icon: "file-text", label: "CV" }
});
export function ownerOf(K: App, p: Person): Member | { n: string } | null {
  if (isReal(K)) return p.bo?.owner?.name ? { n: p.bo.owner.name } : null;
  const own = data(K).needs[0]?.own || [];
  return own.length ? own[idx(K, p) % own.length] : null;
}
export const recordOf = (K: App, p: Person) => (known(K) ? recordNo(p.bo?.id) : `BND-${24113 + idx(K, p) * 137}`);
/** the last contact with a person: what, when, an icon; the sample's come from their furthest step */
export function lastOf(K: App, p: Person, s: number): { said: string; when: string; icon: string } {
  const none = { said: "No message yet", when: "", icon: "message-square" };
  if (isReal(K)) {
    const c = lastContact(O01SEQ?.runs?.(p.id) || [], messagesWith(K, idx(K, p)));
    return c ? { said: c.what, when: dayTime(c.at), icon: c.them ? "reply" : "send" } : none;
  }
  return [
    none,
    none,
    { said: "Invitation sent", when: `2 December, ${APPSERVICE.search}`, icon: "send" },
    { said: steps()[3], when: `Yesterday, ${APPSERVICE.search}`, icon: "reply" },
    { said: "Interview held", when: "2 December", icon: "reply" },
    { said: "Sent to the client", when: "3 December", icon: "reply" }
  ][s];
}
export const sequencesOf = (p: Person): { id: string; name: string }[] => O01SEQ?.of?.(p.id) || [];
export const inSequence = (K: App, p: Person) =>
  Q.seq.has(idx(K, p)) || (isReal(K) ? sequencesOf(p).length > 0 : furthestEver(K, p) >= 2);
