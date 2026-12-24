/* What the Criteria page of a need holds and does: its criteria and their weights, the window that changes one, and the calibration.
   The AI reads each person against the words written here (data.ts, verdicts.ts); this page writes no reading itself. */
import type { App, CalibReview, Criterion, Need, Needs, Person, ScoreModel } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { createCalibration, type Calibration } from "../calib/calib.ts";
import { byScore, profileOf } from "../calib/person.ts";
import type { Profile } from "../calib/types.ts";
import { O01X } from "../data.ts";
import { dayFull } from "../need-dates.ts";
import { O01NEEDCRIT, O01NEEDPPL } from "../screen-need.ts";
import { sourceOf } from "../newneed/weights.ts";
import { shared } from "../shared.ts";
import { drop, setKind, setWeight } from "./weights.ts";
import { W, openOne, openWords, type Host } from "./window.ts";

type Page = {
  need: Need | null;
  /** the need's criteria as data.ts gave them, before the edits that are kept in X.spec */
  base: Criterion[];
  /** the line that is open */
  open: string;
  /** the person of the example */
  person: string | number | null;
  /** what the last change did */
  note: string;
  calib: { of: Calibration; key: string; used: boolean } | null;
  /** the arguments of the address that were read, so that a click is not undone by the next drawing */
  read: { p: string; crit: string; cwq: string };
  /** the search that led here */
  back: string;
};
export const C: Page = {
  need: null,
  base: [],
  open: "",
  person: null,
  note: "",
  calib: null,
  read: { p: "", crit: "", cwq: "" },
  back: ""
};
export const shown = () => document.body.dataset.cur === "o01-criteria";
const again = () => APP.redraw();

export const peopleOf = (K: App, X: Needs) => byScore(K, O01NEEDPPL.of(X.open).people);

/* ---- what is kept: the weights in X.model; the words in X.spec, a criterion of the need under its id, one a person added in _add, the
   ids removed in _rm ---- */

const copy = <T>(o: T): T => JSON.parse(JSON.stringify(o));
function keep(X: Needs) {
  const { crit } = X.model;
  for (const c of C.base) {
    if (!crit.includes(c)) continue;
    const e = X.spec[c.id],
      kept = e && !Array.isArray(e) ? e : undefined;
    if (c.edited) X.spec[c.id] = { ...kept, my: { name: c.name, must: !!c.must, def: c.def, edited: true } };
    else if (kept) delete kept.my;
  }
  X.spec._add = X.critAdded().map(copy);
  if (X.critSample()) X.spec._rm = C.base.filter(c => !crit.includes(c)).map(c => c.id);
  X.model.apply();
  X.save("model");
  X.save("spec");
}
/** the kept words over the criteria of data.ts, once for each need */
function restore(X: Needs) {
  const m = X.model;
  C.base = [...m.crit];
  for (const c of C.base) {
    const e = X.spec[c.id],
      my = e && !Array.isArray(e) ? e.my : undefined;
    if (!my) continue;
    Object.assign(c, { name: my.name || c.name, def: my.def || c.def, edited: true });
    const must = my.must ?? m.musts.includes(c);
    if (must === m.musts.includes(c)) continue;
    /* the weights were kept with this change made: only the lists follow */
    const [from, to] = must ? [m.scored, m.musts] : [m.musts, m.scored];
    from.splice(from.indexOf(c), 1);
    to.push(c);
    if (must) c.must = true;
    else {
      delete c.must;
      m.S.w[c.id] ??= 10;
    }
  }
  if (X.critSample())
    for (const id of X.spec._rm ?? []) {
      const c = C.base.find(b => b.id === id);
      if (c && m.crit.includes(c)) drop(m, c);
    }
  m.apply();
}

/* ---- the window ---- */

const host: Host = {
  redraw: again,
  add(c) {
    const m = O01X.model,
      one: Criterion = {
        id: O01X.critNewId(),
        name: c.name,
        def: c.desc,
        type: "Your criterion",
        ic: c.must ? "shield-check" : "pen-line",
        isNew: true
      };
    if (c.must) one.must = true;
    m.crit.push(one);
    (c.must ? m.musts : m.scored).push(one);
    if (!c.must) setWeight(m, one, c.w);
    C.note = `“${c.name}” is added.`;
    keep(O01X);
    return "";
  },
  change(d) {
    const m = O01X.model,
      c = m.crit.find(x => x.id === d.id);
    /* a colleague removed it meanwhile: what was written comes back as a new one */
    if (!c) return void host.add(d);
    c.name = d.name;
    c.def = d.desc;
    if (!c.isNew) c.edited = true;
    setKind(m, c, d.must, d.w);
    if (!c.must && d.w !== m.S.w[c.id]) setWeight(m, c, d.w);
    C.note = `“${c.name}” is saved.`;
    keep(O01X);
  },
  remove(id) {
    const m = O01X.model,
      c = m.crit.find(x => x.id === id);
    if (!c) return;
    if (!c.must && m.scored.length < 2) {
      C.note = "A need keeps at least one scored criterion.";
      return;
    }
    drop(m, c);
    C.note = `“${c.name}” is removed from this need.`;
    keep(O01X);
  }
};
export { host };
export const editOne = (m: ScoreModel, c: Criterion) =>
  openOne(host, { id: c.id, name: c.name, desc: c.def || "", must: !!c.must, w: c.must ? 15 : m.S.w[c.id] || 0 });
export function openLine(id: string) {
  C.open = C.open === id ? "" : id;
  again();
}

/* ---- the score of one person ---- */

export const example = (K: App, X: Needs) => {
  const people = peopleOf(K, X);
  return people.find(p => p.id === C.person) ?? K.P.find(p => p.id === C.person) ?? people.at(0);
};
export function step(K: App, X: Needs, by: number) {
  const people = peopleOf(K, X),
    now = example(K, X),
    at = now ? people.indexOf(now) : -1;
  C.person = people.at((at + by) % people.length)?.id ?? null;
  again();
}

export function confirm(K: App, X: Needs) {
  X.confirmCrit();
  const unread = peopleOf(K, X).some(p => X.scoreOf(p) == null),
    next = X.noAi ? " Connect an AI on Connections to get the scores." : " The AI now reads the people of this need.";
  K.toast(`Criteria confirmed.${unread ? next : ""}`);
  again();
}

/* ---- the calibration ---- */

/** where the weights come from, in a sentence */
export function weightsFrom(X: Needs) {
  const { from } = X.model.S,
    day = dayFull(X.open?.calib?.at);
  if (from === "round") return `Weights from your calibration${day ? ` of ${day}` : ""}`;
  if (from === "hand") return "Weights set by hand";
  if (!X.open) return "";
  const was = sourceOf(X.open.client, X.open.clientTeam);
  return was.from === "none"
    ? "Starting weights, not calibrated"
    : `${was.title}. ${was.said.replace(/ with \d+ choices$/, "")}`;
}

function read(K: App, m: ScoreModel, p: Person): Profile {
  const one: Profile = {
    ...profileOf(K, p),
    reviewId: p.bo?.id || p.id || undefined,
    musts: {},
    proof: {},
    unread: m.score(p) == null
  };
  for (const c of m.crit) {
    const r = m.read(p, c);
    one.proof = { ...one.proof, [c.id]: r.pending || r.status === "not_stated" ? [] : [r.ev] };
    if (c.must) one.musts = { ...one.musts, [c.id]: r.status !== "not_met" };
    else one.scores[c.id] = r.v;
  }
  return one;
}
const keyOf = (X: Needs) => X.model.crit.map(c => [c.id, c.name, !!c.must].join()).join("|");
export function calibrate(K: App, X: Needs) {
  const m = X.model,
    n = X.open,
    scored = [...m.scored],
    weighed = scored.some(c => m.S.w[c.id]);
  if (!n) return;
  const apply = (weights: { [id: string]: number }) => {
    for (const c of scored) m.S.w[c.id] = weights[c.id] ?? 0;
    m.S.from = "round";
    if (C.calib) C.calib.used = true;
    m.apply();
    X.save("model");
  };
  const of = createCalibration(
    {
      people: peopleOf(K, X).map(p => read(K, m, p)),
      criteria: scored.map(c => ({ id: c.id, name: c.name, w0: weighed ? m.S.w[c.id] || 0 : 1 })),
      musts: m.musts.map(c => ({ id: c.id, name: c.name })),
      reviews: n.reviews,
      applied: n.reviewApplied,
      onReview(reviews: CalibReview[], weights) {
        n.reviews = reviews;
        if (weights) {
          n.reviewApplied = reviews.length;
          n.calib = { ...n.calib, at: new Date().toISOString() };
          apply(weights);
        }
        X.save("needs");
      },
      /* an answer alone changes nothing that is kept: only "Use these weights" does */
      onSave(list, _, applied) {
        if (!applied || !list.some(e => e.k !== "cannot")) return;
        n.calib = of.picks();
        apply(applied.weights);
        X.save("needs");
      }
    },
    again
  );
  C.calib = { of, key: keyOf(X), used: false };
}
export function stop(K: App) {
  if (!C.calib) return;
  if (C.calib.of.pending()) return K.toast("Save or clear your decision before moving on");
  K.toast(C.calib.used ? "New weights applied to the need" : "Calibration closed. The weights did not change.");
  C.calib = null;
  again();
}

/* ---- the page opens ---- */

/** a need whose criteria were never drafted nor written has none of its own */
export const hasOwn = (X: Needs) => !X.open || O01NEEDCRIT(X.open);

/** before each drawing: the need that is open, and what the address asks for */
export function enter(K: App) {
  if (!shared.O01) throw new Error("the needs are not loaded");
  const X = shared.O01(K);
  if (!X.open) return X;
  if (C.need !== X.open) {
    if (W.on?.host === host) W.on = null;
    Object.assign(C, { need: X.open, open: "", person: null, note: "", calib: null });
    restore(X);
  }
  const asked = new URLSearchParams(location.search),
    now = { p: K.arg("p") ?? "", crit: K.arg("crit") ?? "", cwq: asked.get("cwq") ?? "" },
    was = C.read;
  C.read = now;
  if (asked.get("view") === "o01-criteria") {
    const back = asked.get("back") ?? "";
    C.back = /^state=(confirm|one)&s=\d+$/.test(back) ? back : "";
  }
  if (now.p !== was.p) C.person = K.P.find(p => p.id === now.p)?.id ?? null;
  if (now.crit !== was.crit && X.model.crit.some(c => c.id === now.crit)) C.open = now.crit;
  if (now.cwq !== was.cwq) {
    if (now.cwq) openWords(host, now.cwq.slice(0, 2000));
    else if (W.on?.words) W.on = null;
  }
  /* "Calibrate" of another page asked for it a moment ago */
  if (Date.now() - (shared.O01CRGO ?? 0) < 5000) {
    shared.O01CRGO = 0;
    if (!C.calib && hasOwn(X)) calibrate(K, X);
  }
  /* a criterion was added or removed elsewhere: the answers were about other ones */
  if (C.calib && C.calib.key !== keyOf(X) && !C.calib.of.pending()) calibrate(K, X);
  return X;
}
/** the page is opened: what was said on the last visit is gone */
export function arrive() {
  C.note = "";
}
