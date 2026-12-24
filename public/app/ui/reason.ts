/* Why a person was selected or skipped: the reasons kept for each need, and the changes they propose to its criteria. reason/line.tsx is the
   line a reason is written on, reason/ask.tsx the window with one line per person.
   Kept through AppStore under "choices.<need>.<n>", 50 a document; in the sample they stay in memory and nothing is sent.
   A reason holds one criterion or three typed characters: save() refuses less. */
import type { App, Need, Needs, Person } from "../../../src/screen-types.ts";
export type Reason = { good: string[]; weak: string[]; new: string[]; text: string };
export type SnapCrit = { id: string; name: string; kind: string; w: number | null; text: string };
export type Snapshot = {
  crit: SnapCrit[];
  read: { [criterionId: string]: { v: number | string | null | undefined; status: string } };
  score: number | null;
  person: Partial<Person>;
};
export type Choice = {
  id: string;
  person: string | number;
  name: string;
  kind: string;
  reason: Reason;
  by: { id: string; name: string };
  at: string;
  was: Snapshot;
};
export type AiText = { id: string; level?: string; add?: string; why?: string; from?: string[] };
export type AiAdded = { name: string; text?: string; why?: string; from?: string[] };
export type AiState = { state: string; texts: AiText[]; added: AiAdded[]; sample?: boolean };
export type NeedRef = Need | string;
export type WeightLine = {
  key: string;
  id: string;
  name: string;
  from: number;
  to: number;
  good: number;
  weak: number;
  why: string;
};
export type TextLine = {
  key: string;
  id: string;
  name: string;
  level: string | undefined;
  add: string | undefined;
  why: string | undefined;
  from: string[];
};
export type AddedLine = {
  key: string;
  name: string;
  kind: string;
  text: string | undefined;
  why: string | undefined;
  from: string[];
};
export type Proposals = {
  n: number;
  reasons: number;
  state: string;
  sample: boolean;
  weights: WeightLine[];
  texts: TextLine[];
  added: AddedLine[];
};
/** what one line, or the window, answers for a person */
export type Said = { person: Person; reason: Reason };
/** a need of the picker of the window, and whether the people are already in it */
export type Pick = { n: Need; in: boolean };
import { APP } from "../_kit/app.ts";
import { O01X } from "./data.ts";
import { O01NEED, O01NEEDPPL } from "./screen-need.ts";
import { O01TEAM } from "./screen-team.ts";
import { AppStore } from "./store.ts";
import { plural } from "./words.ts";

const PER = 50,
  off = () => !AppStore || AppStore.off,
  mem: { [needKey: string]: Choice[] } = {},
  ai: { [needKey: string]: AiState } = {},
  dec: { [needKey: string]: string[] } = {},
  timers: { [needKey: string]: ReturnType<typeof setTimeout> } = {},
  heard = new Set<(kind: string, needKey: string) => void>();

/** nothing said yet */
export const blank = (): Reason => ({ good: [], weak: [], new: [], text: "" });
const valid = (r: Reason | null | undefined) =>
  !!r && (r.good.length + r.weak.length + r.new.length > 0 || r.text.trim().length >= 3);
const nkey = (need: NeedRef) => (typeof need === "string" ? need : O01NEED.key(need));
const san = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "need";
const needOf = (need: NeedRef) =>
  typeof need === "string" ? (O01X.needs.find(n => nkey(n) === need) ?? O01X.open) : need;
/** The criteria of a need and their weights. How a person reads against them is known for the open need alone. */
export function criteriaOf(need: NeedRef) {
  const n = needOf(need),
    m = O01X.model;
  return n === O01X.open
    ? { crit: m.crit, w: m.S.w, read: m.read }
    : { crit: n ? O01X.critOf(n) : [], w: n?.cr?.S.w ?? {}, read: null };
}

/* ---- the store ---- */

const docKey = (id: string, n: number) => `choices.${san(id)}.${n}`;
function load(id: string) {
  if (mem[id]) return mem[id];
  const out: Choice[] = [];
  if (!off())
    for (let n = 0; n < 200; n++) {
      const d: Choice[] = AppStore.get(docKey(id, n), [], 1);
      out.push(...d);
      if (d.length < PER) break;
    }
  mem[id] = out;
  return out;
}
function persist(id: string, c: Choice) {
  if (off()) return;
  const key = docKey(id, Math.floor((load(id).length - 1) / PER)),
    d: Choice[] = AppStore.get(key, [], 1);
  if (!d.some(x => x.id === c.id)) d.push(c);
  AppStore.save(key);
}
/** the proposals already answered */
function decided(id: string) {
  dec[id] ??= off() ? [] : AppStore.get(`choices.${san(id)}.dec`, [], 1);
  return dec[id];
}
function emit(kind: string, id: string) {
  for (const hear of [...heard])
    try {
      hear(kind, id);
    } catch (e) {
      console.error(e);
    }
}

/** what the app knew when the choice was made */
function snapshot(need: NeedRef, p: Person | undefined): Snapshot {
  const { crit, w, read } = criteriaOf(need),
    person: Partial<Person> = p ? JSON.parse(JSON.stringify(p)) : {},
    was: Snapshot["read"] = {};
  delete person.picture;
  delete person.img;
  if (p && read)
    for (const c of crit) {
      const { v, status } = read(p, c);
      was[c.id] = { v, status };
    }
  return {
    crit: crit.map(c => ({
      id: c.id,
      name: c.name,
      kind: c.must ? "must" : c.type || "scored",
      w: c.must ? null : w[c.id] || 0,
      text: c.def || ""
    })),
    read: was,
    score: read && p ? p.score : null,
    person
  };
}
const placeOf = (p: Person) => p.id ?? APP.idx(p);
function save(need: NeedRef, person: Person | string, kind: string, reason: Reason) {
  if (!valid(reason)) throw new Error("A choice needs a reason");
  const id = nkey(need),
    p = typeof person === "object" ? person : APP.P.find(x => x.id === person);
  const c: Choice = {
    id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    person: p ? placeOf(p) : String(person),
    name: p ? p.short || p.name : "",
    kind,
    reason: { good: [...reason.good], weak: [...reason.weak], new: [...reason.new], text: reason.text.trim() },
    by: { id: AppStore?.me?.()?.userId || "", name: O01TEAM?.me?.()?.n || APP.H?.member || "Someone" },
    at: new Date().toISOString(),
    was: snapshot(need, p)
  };
  load(id).push(c);
  persist(id, c);
  emit("choice", id);
  askSoon(id);
  return c;
}

/* ---- what the reasons propose ---- */

/* Whether the answers are the sample's: known from the last answer, else from the connections, asked once. */
let sample: boolean | null = null,
  asked = false;
function sampleAnswers() {
  if (!asked && !off() && sample == null) {
    asked = true;
    fetch("/api/v3/connections")
      .then(r => (r.ok ? r.json() : null))
      .then((j: { cards?: { kind?: string; name?: string }[] } | null) => {
        const c = j?.cards?.find(x => x?.kind === "ai-steps");
        if (c) sample ??= c.name === "canned";
      })
      .catch(e => console.info("[app reasons] connections: " + e));
  }
  return sample === true;
}
/** the words go to the server once after a save, never while someone types */
function askSoon(id: string) {
  if (off()) return;
  clearTimeout(timers[id]);
  timers[id] = setTimeout(async () => {
    const n = needOf(id),
      list = load(id);
    if (!n || !list.length) return;
    ai[id] = { ...(ai[id] ?? { texts: [], added: [] }), state: "asking" };
    emit("proposals", id);
    const none = (state: string): AiState => ({ state, texts: [], added: [] });
    try {
      const r = await fetch("/api/v3/ai-reasons", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          need: {
            title: n.need,
            criteria: criteriaOf(n).crit.map(c => ({
              id: c.id,
              name: c.name,
              kind: c.must ? "must" : "nice",
              text: c.def || "",
              levels: []
            }))
          },
          reasons: list.map(c => ({ kind: c.kind, ...c.reason }))
        })
      });
      const j = r.ok ? await r.json() : null;
      if (j && j.available !== false) sample = j.sample === true;
      ai[id] = !j
        ? none("failed")
        : j.available === false
          ? none("none")
          : {
              state: "ready",
              texts: Array.isArray(j.texts) ? j.texts : [],
              added: Array.isArray(j.added) ? j.added : [],
              sample: j.sample === true
            };
    } catch {
      ai[id] = none("failed");
    }
    emit("proposals", id);
  }, 600);
}

/** whole numbers in the proportions of `raw` that add up to `total`; what is left over goes to the largest rests */
function shares(raw: number[], total: number) {
  const sum = raw.reduce((a, b) => a + b, 0) || 1,
    exact = raw.map(v => (v * total) / sum),
    out = exact.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  for (const i of exact.map((_, i) => i).sort((a, b) => exact[b] - out[b] - (exact[a] - out[a])))
    if (left-- > 0) out[i]++;
  return out;
}
/* The weight rule: a reason names a criterion by picking it or by a word of its name (4 letters or more, a final "s" aside), once per
   reason. Named good in a Select or weak in a Skip, the criterion decided the choice: STEP points; named the other way, half a step
   back. The weights are put back to 100 and the one criterion that moves most, by 3 points or more, is proposed. */
const STEP = 10;
const stems = (t: string | undefined) =>
  new Set(
    String(t || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter(w => w.length >= 4)
      .map(w => w.replace(/s$/, ""))
  );
function weightLines(need: NeedRef, list: Choice[]): WeightLine[] {
  const { crit, w } = criteriaOf(need),
    count = crit
      .filter(c => !c.must)
      .map(c => {
        const names = stems(c.name),
          o = { c, good: 0, weak: 0, move: 0 };
        for (const { kind, reason: r } of list) {
          const yes = kind === "yes",
            good = r.good.includes(c.id),
            weak = r.weak.includes(c.id),
            said = !good && !weak && [...stems(r.text)].some(x => names.has(x));
          if (good || (said && yes)) {
            o.good++;
            o.move += yes ? STEP : -STEP / 2;
          }
          if (weak || (said && !yes)) {
            o.weak++;
            o.move += kind === "no" ? STEP : -STEP / 2;
          }
        }
        return o;
      }),
    to = shares(
      count.map(o => Math.max(5, (w[o.c.id] || 0) + o.move)),
      100
    );
  return count
    .map(({ c, good, weak }, i) => ({
      key: `w:${c.id}:${list.length}`,
      id: c.id,
      name: c.name,
      from: w[c.id] || 0,
      to: to[i],
      good,
      weak,
      why:
        good + weak
          ? `Named good in ${good} ${good === 1 ? "reason" : "reasons"}, weak in ${weak}`
          : "Never named in a reason"
    }))
    .filter(x => Math.abs(x.to - x.from) >= 3)
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))
    .slice(0, 1);
}
function proposals(need: NeedRef): Proposals {
  const id = nkey(need),
    list = load(id),
    done = new Set(decided(id)),
    { crit } = criteriaOf(id),
    a = ai[id] ?? { state: "none", texts: [], added: [] },
    key = (t: string, o: { id?: string; name?: string }, i: number) => `${t}:${o.id || o.name || i}:${list.length}`;
  return {
    n: list.length,
    reasons: list.filter(c => valid(c.reason)).length,
    state: a.state,
    /* said only beside an answer that shows */
    sample: a.state === "ready" && a.sample === true && a.texts.length + a.added.length > 0,
    weights: weightLines(id, list).filter(w => !done.has(w.key)),
    texts: a.texts
      .map((t, i) => ({
        key: key("t", t, i),
        id: t.id,
        name: crit.find(x => x.id === t.id)?.name || t.id,
        level: t.level,
        add: t.add,
        why: t.why,
        from: t.from || []
      }))
      .filter(t => !done.has(t.key)),
    added: a.added
      .map((t, i) => ({
        key: key("a", t, i),
        name: t.name,
        kind: "nice",
        text: t.text,
        why: t.why,
        from: t.from || []
      }))
      .filter(t => !done.has(t.key))
  };
}
function decide(need: NeedRef, key: string, accept: boolean) {
  const id = nkey(need),
    p = proposals(id),
    { model: m } = O01X,
    w = p.weights.find(o => o.key === key),
    t = p.texts.find(o => o.key === key),
    a = p.added.find(o => o.key === key),
    keep = () => {
      O01X.save("model");
      if (!off()) O01X.save("data");
    };
  if (!w && !t && !a) return false;
  if (accept && w) {
    /* the others share the rest in their own proportions */
    const rest = m.crit.filter(c => !c.must && c.id !== w.id),
      to = shares(
        rest.map(c => m.S.w[c.id] || 0),
        100 - w.to
      );
    m.S.w[w.id] = w.to;
    rest.forEach((c, i) => {
      m.S.w[c.id] = to[i];
    });
    m.apply();
    keep();
  } else if (accept && t) {
    const c = m.crit.find(k => k.id === t.id);
    if (c) {
      c.def = `${c.def || ""} ${t.add || ""}`.trim();
      keep();
    }
  } else if (accept && a) O01X.addCrit([{ name: a.name, source: (a.text || "").trim() || a.name, must: false }]);
  if (!decided(id).includes(key)) decided(id).push(key);
  if (!off()) AppStore.save(`choices.${san(id)}.dec`);
  emit("proposals", id);
  return true;
}

/* ---- the questions ---- */

/** Asks why each person is selected or skipped; null when it is cancelled. `one` asks one reason for all, as past 50 people. */
async function ask(
  K: App,
  need: NeedRef,
  people: Person[],
  kind: "yes" | "no",
  o: { sub?: string; one?: boolean } = {}
): Promise<Said[] | null> {
  const n = needOf(need);
  if (!n) return null;
  const { openAsk } = await import("./reason/ask.tsx"),
    r = await openAsk(K, { kind, one: o.one, round: () => ({ need: n, people, sub: o.sub }) });
  return r && r.said;
}
/** the people whose newest choice on the need is not a yes */
function noYes(need: NeedRef, people: Person[]) {
  const last = new Map(load(nkey(need)).map(c => [String(c.person), c.kind]));
  return people.filter(p => last.get(String(placeOf(p))) !== "yes");
}
/** the needs that still look for people, those the people are already in first */
function openNeeds(X: Needs, people: Person[]): Pick[] {
  return X.needs
    .filter(n => X.needOpen(n) && !["paused", "filled"].includes(n.state))
    .map(n => {
      const held: Set<string | null> = new Set(O01NEEDPPL?.of(n).who);
      return { n, in: people.some(p => held.has(O01NEEDPPL.who(p))) };
    })
    .sort((a, b) => Number(b.in) - Number(a.in));
}
/** Asks for which open need, and why for those with no yes on it yet. With no open need nothing is asked; null when it is cancelled. */
async function askNeed(
  K: App,
  X: Needs,
  people: Person[],
  sub: (k: number, need: Need) => string
): Promise<{ need: Need | null; said: Said[] } | null> {
  const needs = openNeeds(X, people);
  if (!needs.length) return { need: null, said: [] };
  const { openAsk } = await import("./reason/ask.tsx"),
    r = await openAsk(K, {
      kind: "yes",
      needs,
      round: at => {
        const need = needs[at].n,
          left = noYes(need, people);
        return { need, people: left, sub: sub(left.length, need) };
      }
    });
  return r && { need: needs[r.at].n, said: r.said };
}
/** Asks as askNeed does before people go into a sequence, keeps each reason on the need, and says whether to go on. */
async function askSequence(K: App, X: Needs, people: Person[], name: string) {
  const r = await askNeed(K, X, people, (k, n) =>
    k
      ? `${plural(k, "person", "people")}, into the sequence ${name}`
      : `Every person has a reason on the need ${n.need}`
  );
  if (r?.need) for (const x of r.said) save(r.need, x.person, "yes", x.reason);
  return !!r;
}

export const O01REASON = {
  ask,
  askSequence,
  noYes,
  save,
  choices: (need: NeedRef) => [...load(nkey(need))],
  proposals,
  decide,
  valid,
  sampleAnswers,
  /** hears "choice" after a save and "proposals" when they change; returns what ends it */
  on(hear: (kind: string, needKey: string) => void) {
    heard.add(hear);
    return () => {
      heard.delete(hear);
    };
  }
};
