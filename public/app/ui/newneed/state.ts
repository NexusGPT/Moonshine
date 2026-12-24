/* What a new need holds from the button "New need" to its first search, the draft kept while the person types, and the need of before that
   is offered again. The other files of this folder change it; newneed.tsx draws it. */
import type { Need, Needs } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { O01X } from "../data.ts";
import { DRAFT } from "../shared.ts";
import { AppStore } from "../store.ts";
import type { Draft, Kept, State } from "./types.ts";

/** the page itself was loaded on this screen (screen-newneed.ts): a reload, so the draft comes back at once */
export const LOADED = { here: false };
export const STEPS = [
  { id: "start", label: "Client", icon: "building-2" },
  { id: "jd", label: "Job description", icon: "file-text" },
  { id: "criteria", label: "Criteria", icon: "list-checks" },
  { id: "calibrate", label: "Calibration", icon: "scale" },
  { id: "schedule", label: "Schedule", icon: "calendar-clock" },
  { id: "done", label: "First search", icon: "play" }
];
export const stepOf = (id: string) =>
  Math.max(
    0,
    STEPS.findIndex(s => s.id === id)
  );
export const real = () => O01X?.real === true;
export const shown = () => document.body.dataset.cur === "o01-newneed";

const kept = (): Kept => ({
  max: 0,
  client: null,
  team: null,
  pool: false,
  teams: {},
  req: null,
  reqObj: null,
  boId: null,
  place: null,
  reqNoText: false,
  carry: null,
  tab: "crm",
  jd: "",
  typed: false,
  spare: null,
  file: false,
  tpl: null,
  title: "",
  titled: false,
  ai: null,
  aiSample: false,
  fpres: null,
  ac: [],
  w: {},
  wby: null,
  drafted: false,
  dtouch: false,
  calls: [],
  followUps: [],
  extra: "",
  srch: null,
  srchFor: null,
  snull: false,
  rsnap: null,
  sSample: false,
  sv: "manual",
  smore: false,
  boolTxt: null,
  sq: "",
  sbrief: null,
  sqFor: null,
  pick: null,
  cal: "now",
  src: new Set(["LinkedIn", "CRM"]),
  first: "now",
  rep: true,
  n: 1,
  unit: "day",
  days: new Set([1, 2, 3, 4, 5]),
  time: "07:00",
  until: "close",
  closes: ""
});
const fresh = (): State => ({
  ...kept(),
  q: "",
  picked: null,
  reading: false,
  writing: false,
  autoRead: null,
  tw: null,
  twq: "",
  pq: "",
  pbrief: null,
  undo: null,
  wline: "",
  offer: null,
  created: false,
  saving: false,
  madeAt: null,
  frun: null
});
export const S: State = fresh();
/** counts the needs started: an answer that comes back for the one before is dropped */
let started = 0;
/** starts from nothing */
export function restart() {
  started++;
  wrote = "";
  Object.assign(S, fresh());
}
/** `const same = asked()` before an await: false once another need was started */
export const asked = () => {
  const was = started;
  return () => was === started;
};

/** the CRM request the need is made from */
export const request = (X: Needs) => (X.real ? S.reqObj : S.req == null ? null : (X.crm[S.req] ?? null));
export const named = () => !!(S.title.trim() || S.carry || request(O01X));

/** another text of the job, from a request, a file or a ready-made one: a typed one it replaces is kept beside it */
export function putText(text: string) {
  if (S.typed && S.jd.trim() && S.jd !== text) S.spare = { text: S.jd, crm: false };
  Object.assign(S, { jd: text, typed: false, followUps: [], fpres: null, ai: null, aiSample: false });
}

/* ---- the draft: in the database, the person's own ---- */

const store = (): { d: Draft | null } => AppStore.get("ui.newneed", { d: null }, 1);
function draftOf(): Draft {
  const d = Object.fromEntries(
    Object.keys(kept()).map(k => [k, k === "src" ? [...S.src] : k === "days" ? [...S.days] : Reflect.get(S, k)])
  );
  return JSON.parse(JSON.stringify(d));
}
/** a draft that is offered stays as it is until the person continues or discards it */
export function persist() {
  if (S.created || S.offer) return;
  store().d = draftOf();
  AppStore.save("ui.newneed");
  keepSearch();
}
export function restore() {
  const d = store().d;
  if (!d) return;
  const known = kept();
  for (const [k, v] of Object.entries(d)) if (k in known && v !== undefined) Reflect.set(S, k, v);
  S.src = new Set(d.src ?? known.src);
  S.days = new Set(d.days ?? known.days);
  S.offer = null;
  if (d.made) Object.assign(S, { created: true, madeAt: d.made.at, frun: d.made.frun?.busy ? null : d.made.frun });
}
/** the need is made: a reload on this screen shows its last step again; any other opening starts anew */
export function keepMade() {
  store().d = { ...draftOf(), made: { at: S.madeAt, frun: S.frun } };
  AppStore.save("ui.newneed");
}
export function clearDraft() {
  store().d = null;
  AppStore.save("ui.newneed");
}
/** the draft of before, when it holds something the person chose */
export function offered(): State["offer"] {
  const d = store().d;
  if (!d || d.made) return null;
  const has = d.title?.trim() || d.client || d.jd?.trim() || d.reqObj || d.boId || d.ac?.length || d.sq?.trim();
  return has ? { title: d.title?.trim() || "Untitled" } : null;
}

/* The search stands among the searches while it is written, marked as a draft of no need; the need made of it takes its place. */
let wrote = "";
export const draftAt = (X: Needs) => X.searches.findIndex(s => s?.draft === true && s.way === "newneed");
function keepSearch() {
  const X = O01X;
  if (!real() || !S.srch || !Array.isArray(X.searches)) return;
  const sig = JSON.stringify([S.srch, S.boolTxt]);
  if (sig === wrote) return;
  wrote = sig;
  const at = draftAt(X);
  X.searches[at < 0 ? X.searches.length : at] = {
    name: S.title.trim() || "New need",
    src: [...S.src].join(" and ") || "LinkedIn",
    ic: "search",
    ...DRAFT,
    way: "newneed",
    need: null,
    at: new Date().toISOString(),
    search: JSON.parse(JSON.stringify(S.srch)),
    ...(S.boolTxt == null ? {} : { bool: S.boolTxt })
  };
  X.save("searches");
  /* written at once: each save of the form would push it further */
  AppStore.flush().catch(() => {});
}

let quiet = false;
/** draws New need again, when it is still the page that is open */
export const draw = () => {
  if (!quiet && shown()) APP.redraw();
};
/** what is done while the page is being drawn: it asks for no other drawing */
export function quietly(change: () => void) {
  quiet = true;
  change();
  quiet = false;
}
/** keeps what was changed and draws it */
export function again() {
  persist();
  draw();
}
export function set(change: Partial<State>) {
  Object.assign(S, change);
  again();
}
export function go(step: string) {
  persist();
  APP.setState(step);
}

/* ---- the clients of the needs ---- */

export type Client = { name: string; domain?: string; tone?: string; needs: Need[]; teams: string[] };
export function clients(X: Needs): Client[] {
  const by = new Map<string, Client>();
  for (const n of X.needs) {
    let c = by.get(n.client);
    if (!c) {
      c = { name: n.client, domain: n.domain, tone: n.tone, needs: [], teams: [] };
      by.set(n.client, c);
    }
    c.needs.push(n);
    if (!c.teams.includes(n.clientTeam)) c.teams.push(n.clientTeam);
  }
  return [...by.values()];
}
export const clientOf = (X: Needs, name: string | null) => clients(X).find(c => c.name === name);
/** the teams of its needs, the ones typed here, and the one the CRM request names */
export const teamsOf = (X: Needs, name: string) =>
  [
    ...new Set([
      ...(clientOf(X, name)?.teams ?? []),
      ...(S.teams[name] ?? []),
      ...(S.reqObj?.c === name ? [S.reqObj.team] : [])
    ])
  ].filter(Boolean);
/** a team typed here, or named by a request, is kept with the need */
export function addTeam(X: Needs, client: string, team: string) {
  if (!teamsOf(X, client).includes(team)) S.teams[client] = [...(S.teams[client] ?? []), team];
}
