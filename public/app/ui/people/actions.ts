/* What a person does on the People page: add someone by hand, put people in a need, a sequence or the CRM, remove and restore them. */
import { APP } from "../../_kit/app.ts";
import type { App, CrmLine, Need, Person } from "../../../../src/screen-types.ts";
import { AppCrmWrite } from "../crm-write.ts";
import { O01CLOCK } from "../data.ts";
import { webLink } from "../dom.ts";
import { O01REASON } from "../reason.ts";
import { O01SEQ } from "../screen-sequences.ts";
import { TYPED, noDetails, shared } from "../shared.ts";
import { reached } from "../step-days.ts";
import { AppStore } from "../store.ts";
import { APPBRAND, APPSERVICE, plural } from "../words.ts";
import { CP, byRecord, forgetLinks } from "./copy.ts";
import {
  Q,
  again,
  data,
  idx,
  inCrm,
  isReal,
  members,
  mine,
  mode,
  ms,
  newForm,
  openNeeds,
  openPlace,
  page,
  placeOf,
  recordOf,
  table
} from "./members.ts";
import type { NewPerson } from "./types.ts";

export const NOWRITE = "Writing to the CRM is not on yet";
const people = (n: number) => plural(n, "person", "people");
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/* ---- the people added here ---- */

/** the stored copy is read first: a person another page added meanwhile is kept (one per id) */
async function saveAdded() {
  if (AppStore.off) return;
  const my = mine(),
    j: { docs?: { [key: string]: { v?: number; d?: { added?: Person[] } } } } | null = await fetch("/api/v3/state")
      .then(r => r.json())
      .catch(() => null),
    stored = j?.docs?.["ui.people"];
  for (const p of (stored?.v === 1 && stored.d?.added) || [])
    if (p?.id && !my.added?.some(x => x.id === p.id)) my.added = [...(my.added ?? []), p];
  Q.saved = "";
  AppStore.save("ui.people");
}
function added(p: Person) {
  const my = mine();
  my.added = [...(my.added ?? []).filter(x => x.id !== p.id), clone(p)];
  Q.M = null;
  forgetLinks();
  saveAdded();
}
/** when the page loads, before anything reads the people: those added here join them, once each */
export function joinAdded() {
  const all = shared.DATA?.people;
  if (!Array.isArray(all)) return;
  for (const p of mine().added ?? []) if (p?.id && !all.some(x => x.id === p.id)) all.push(clone(p));
}
/** the person a record of the CRM stands for; one the app does not hold yet joins it, as a need or a sequence asks */
export function personOf(K: App, id: string, full?: CrmLine | null): Person | null {
  const had = byRecord(K).get(id),
    line = full ?? CP.byId.get(id);
  if (had || !line) return had ?? null;
  const p = data(K).crm.add(line);
  if (p) added(p);
  return p;
}
/** the people of the ticked lines, once each */
export function ticked(K: App): Person[] {
  const found = [...table().state.tick].map(id =>
    String(id).includes(":") ? personOf(K, String(id)) : K.P[placeOf(id)]
  );
  return [...new Set(found)].filter(p => !!p);
}

/** the sample fills the form with a person it makes up: its sources are not connected */
export const SAMPLES: { [source: string]: Omit<NewPerson, "src" | "link"> } = {
  linkedin: {
    name: "Lina Verbrugge",
    title: "Contract manager",
    company: "Brabant Rail Works",
    city: "Leuven, Belgium"
  },
  search: { name: "Tomas Delvaux", title: "Claims engineer", company: "Meuse Grid Services", city: "Namur, Belgium" },
  cv: {
    name: "Ines Marchal",
    title: "Contract administrator",
    company: "Scheldt Civil Works",
    city: "Antwerp, Belgium"
  }
};
export function openNew(from: string) {
  newForm(from === "cv" ? { ...SAMPLES.cv, src: "cv" } : {});
  Q.sheet = "new";
  again();
}
export function addPerson(K: App) {
  const f = Q.np,
    name = f.name.trim(),
    title = f.title.trim(),
    company = f.company.trim(),
    at = [title, company].filter(Boolean).join(" at ");
  if (!name) return K.toast("Type a name first");
  const link = webLink(f.link);
  if (f.link.trim() && !link) return K.toast("The link is not a web address");
  const p: Person = {
    ...noDetails(),
    id: `${TYPED}${Date.now().toString(36)}`,
    name,
    short: name,
    initials: name
      .split(/\s+/)
      .map(w => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase(),
    headline: at,
    current: at,
    location: f.city.trim(),
    linkedin: link,
    positions: title || company ? [{ title, company }] : [],
    source: f.src ? `sample ${f.src}` : "manual",
    kept: false,
    stage: "",
    rank: K.P.length + 1
  };
  K.D.people.push(p);
  p.score = data(K).model.score(p);
  added(p);
  newForm();
  Q.sheet = null;
  Q.open = idx(K, p);
  K.toast(`${name} added to People`);
  table().ask(true);
  again();
}

/* ---- into a need ---- */

export function openAdd(K: App, ps: Person[]) {
  const needs = openNeeds(K),
    free = needs.find(n => ps.some(p => !ms(K, p).some(m => m.n === n.i))) ?? needs[0];
  Q.add = { ids: ps.map(p => idx(K, p)), to: free?.i ?? -1, st: 1 };
  Q.sheet = "add";
  again();
}
export const inIt = (K: App, n: Need, ps: Person[]) => ps.filter(p => ms(K, p).some(m => m.n === n.i)).length;
/** a person joins with a reason: who has none on this need is asked "Why selected?" first, and Cancel adds nobody */
export async function addToNeed(K: App) {
  const { ids, to, st } = Q.add,
    X = data(K),
    n = X.needs[to],
    ps = ids.map(i => K.P[i]).filter(Boolean),
    fresh = n
      ? ps.filter(
          p =>
            !members(K)
              .get(idx(K, p))
              ?.some(m => m.n === n.i)
        )
      : [];
  Q.sheet = null;
  again();
  if (!n || !fresh.length) return;
  const ask = O01REASON.noYes(n, fresh);
  if (ask.length) {
    const said = await O01REASON.ask(K, n, ask, "yes", { sub: `${people(ask.length)}, into the need ${n.need}` });
    if (!said) return again();
    for (const r of said) O01REASON.save(n, r.person, "yes", r.reason);
  }
  const at = new Date().toISOString(),
    /* the step is kept on the person too, by the need's key, as the need page keeps it */
    key = String(n.id ?? X.needs.indexOf(n));
  n.added = n.added ?? [];
  for (const p of fresh) {
    n.added.push({ id: p.id, s: st, sc: null, at });
    p.o01st = { ...p.o01st, [key]: st };
    reached(p, key, st);
  }
  X.save("needs");
  X.save("data");
  Q.M = null;
  /* asked from the page of a person, the table may not be made yet */
  if (page.T) page.T.state.tick = new Set();
  K.toast(`${people(fresh.length)} added to ${n.need}. Not scored yet for this need`);
  again();
}

/* ---- into a sequence, into the CRM ---- */

/** the running sequence, else the first one; every send stays a dry run */
const sequence = () => {
  const all = O01SEQ?.all() ?? [];
  return all.find(s => /run/i.test(s.state)) ?? all[0];
};
export async function addToSequence(K: App, ps: Person[]) {
  const X = data(K),
    can = ps.filter(p => X.canContact(p)),
    s = sequence();
  if (can.length < ps.length) K.toast(`${people(ps.length - can.length)} marked Do not contact left out`);
  if (!can.length) return again();
  if (!s) return K.toast("There is no sequence yet");
  const go = () => {
    const n = O01SEQ.enroll(
        s.id,
        can.map(p => p.id)
      ),
      there = can.every(p => O01SEQ.of(p.id).some(x => x.id === s.id));
    if (!n && !there) return K.toast("They could not be added to the sequence");
    for (const p of can) Q.seq.add(idx(K, p));
    table().state.tick = new Set();
    K.toast(
      `Not sent: dry run. ${people(can.length)} would start ${s.name} from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}`
    );
  };
  /* the reasons are asked first for those who have none */
  if (await O01REASON.askSequence(K, X, can, s.name)) go();
  again();
}
/** the write panel shows what it would write for one person at a time; the next one opens when it is closed */
function writeEach(ps: Person[]) {
  const [p, ...rest] = ps;
  if (!p) return;
  AppCrmWrite.open(p);
  const wait = setInterval(() => {
    if (AppCrmWrite.isOpen()) return;
    clearInterval(wait);
    writeEach(rest);
  }, 300);
}
export function addToCrm(K: App, ps: Person[]) {
  const fresh = ps.filter(p => !inCrm(K, p)),
    there = ps.length - fresh.length;
  table().state.tick = new Set();
  if (there) K.toast(`${people(there)} already in the CRM left out`);
  if (mode.copy) writeEach(fresh);
  else if (!isReal(K)) {
    for (const p of fresh) Q.crm.add(idx(K, p));
    K.toast(
      fresh.length === 1
        ? `Sample: ${K.first(fresh[0])} would be added to the CRM as record ${recordOf(K, fresh[0])}`
        : `Sample: ${plural(fresh.length, "record")} would be created in the CRM`
    );
  }
  again();
}

/* ---- out of the list, and back ---- */

/** with the copy, a person of the CRM stays: no record of the CRM is removed from here. Nor is one of an import, which goes whole */
export function askRemove(K: App, ps: Person[]) {
  const ours = mode.copy ? ps.filter(p => !p.bo?.id) : ps,
    there = mode.copy ? ps.filter(p => inCrm(K, p)).length : 0,
    ofFile = ps.length - ours.length - there;
  if (ofFile) K.toast(`${people(ofFile)} from a file stay: an import is undone whole, on its day`);
  if (there) K.toast(`${people(there)} of the CRM stay: ${APPBRAND.name} removes no record of the CRM`);
  if (ours.length) {
    Q.rm = ours.map(p => idx(K, p));
    Q.sheet = "rm";
  }
  again();
}
export function remove(K: App) {
  const by = K.H?.member || "you",
    open = openPlace();
  for (const i of Q.rm) Q.removed.set(i, { why: "Removed by you", by, at: "today", left: 30 });
  if (open != null && Q.rm.includes(open)) Q.open = null;
  K.toast(`${people(Q.rm.length)} removed. Restore from Removed`);
  Q.rm = [];
  Q.sheet = null;
  table().state.tick = new Set();
  table().ask(true);
  again();
}
/** one person back, or all of them */
export function restore(i?: number) {
  const n = Q.removed.size;
  if (i == null) Q.removed = new Map();
  else Q.removed.delete(i);
  APP.toast(i == null ? `${people(n)} restored` : `${APP.P[i].short} restored, back in every need`);
  table().ask(true);
  again();
}
