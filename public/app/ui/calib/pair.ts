/* Two people at a time: who would you call first, and why. The formula (engine.ts) learns the weights from the answers; no AI, no network. */
import { APPBRAND } from "../words.ts";
import { CalibError, createSession, score } from "./engine.ts";
import type { Answer, Config, Pair, Profile, Proposal, Quality, Result, Stand, Summary, Weights } from "./types.ts";

export type Two = ReturnType<typeof createPair>;
/** the two people on screen: which round it is, how many were not shown yet, and `plain` when they differ little */
type OnScreen = { ids: string[]; no: number; left: number; plain: boolean };

const answerOf = (e: Pair): Answer => {
  const ids = [e.a, e.b];
  if (e.k === "cannot") return { ids, cannotTell: true };
  const why = { reasons: e.reasons ?? [], other: e.other ?? "" };
  return e.k === "same" ? { ids, equal: true, ...why } : { ids, best: e.k === "A" ? e.a : e.b, ...why };
};
/** the proposals that need a hand in Criteria; the others are accepted or refused on the card */
export const NOTE: { [kind in Proposal["kind"]]?: string } = {
  must: "Change it in Criteria.",
  reading: "Change its wording in Criteria.",
  new: "Add it as a criterion in Criteria."
};

export function createPair(cfg: Config, redraw: () => void) {
  const { criteria, musts, people } = cfg,
    byId = new Map(people.map(p => [p.id, p])),
    session = createSession(criteria, musts, people),
    list: Pair[] = [];
  /** saved answers the formula refused, by its code: the calibration opens with the others */
  const refused: { a: string; b: string; code: string }[] = [];
  for (const e of cfg.saved ?? []) {
    if (!byId.has(e.a) || !byId.has(e.b)) continue;
    try {
      session.answer(answerOf(e));
      list.push({ ...e });
    } catch (err) {
      refused.push({ a: e.a, b: e.b, code: err instanceof CalibError ? err.code : "error" });
    }
  }
  const V: {
    step: "choose" | "why" | "changed";
    /** "a", "b" or "equal" */
    picked: string;
    reasons: string[];
    other: string;
    none: boolean;
    say: string;
    result: Result | null;
    before: Weights;
    /** go on to the next pair without showing what changed */
    skip: boolean;
    blind: boolean;
    set: OnScreen | null;
    /** nobody is left to compare */
    end: boolean;
    /** the card of what was learned, opened while people are left */
    learned: boolean;
    accepted: { [proposalId: string]: boolean };
    used: boolean;
    /** the candidate a phone shows */
    show: "a" | "b";
  } = {
    step: "choose",
    picked: "",
    reasons: [],
    other: "",
    none: false,
    say: "",
    result: null,
    before: {},
    skip: false,
    blind: true,
    set: null,
    end: false,
    learned: false,
    accepted: {},
    used: false,
    show: "a"
  };
  const weights = () => session.state().weights,
    left = () => {
      const seen = session.shown();
      return people.filter(p => !seen.has(p.id)).length;
    },
    fresh = () =>
      Object.assign(V, { step: "choose", picked: "", reasons: [], other: "", none: false, say: "", result: null });
  function draw() {
    fresh();
    const no = list.length + 1,
      rest = left(),
      ids = session.nextPair();
    V.set = ids ? { ids, no, left: rest, plain: false } : null;
    if (ids) return;
    /* no two people left trade one criterion against another: the best two not shown yet, those who meet every must-have first */
    const seen = session.shown(),
      w = weights(),
      open = people.filter(p => !seen.has(p.id)).sort((a, b) => score(b, w) - score(a, w) || (a.id > b.id ? 1 : -1)),
      full = open.filter(p => musts.every(m => p.musts?.[m.id] !== false)),
      two = (full.length > 1 ? full : open).slice(0, 2).map(p => p.id);
    V.end = two.length < 2;
    if (!V.end) V.set = { ids: two, no, left: rest, plain: true };
  }
  draw();
  const person = (side: 0 | 1): Profile | undefined => byId.get(V.set?.ids[side] ?? "");
  const nameOf = (side: 0 | 1) =>
    (!V.blind && person(side)?.name?.split(/\s+/)[0]) || (side ? "Candidate B" : "Candidate A");
  const save = () =>
    cfg.onSave?.(
      list.map(e => ({ ...e })),
      weights()
    );
  const keep = (k: string, more: Partial<Pair> = {}) => {
    if (!V.set) return;
    const [a, b] = V.set.ids,
      e = { a, b, k, ...more };
    V.before = weights();
    V.result = session.answer(answerOf(e));
    list.push(e);
    save();
  };
  const next = () => {
    draw();
    redraw();
  };
  /* one weight is proposed as accepted, unless the answers are no better than chance; the others only when the person says so */
  const taken = (p: Proposal, sm: Summary) => V.accepted[p.id] ?? (p.kind === "weight" && !sm.chance);
  const accepted = (sm: Summary) => sm.proposals.filter(p => !NOTE[p.kind] && taken(p, sm)).map(p => p.id);
  return {
    V,
    list,
    refused,
    people,
    weights,
    person,
    nameOf,
    left,
    taken,
    accepted,
    summary: session.summary,
    quality: (): Quality => session.state().quality,
    /** what the end card or the pair on screen says of where the calibration is */
    step: (): Stand["step"] => (people.length < 2 ? "empty" : V.end || V.learned ? "end" : V.step),
    /** what decided it: the criteria on which the two read apart come first */
    reasons() {
      const d = V.set && V.picked !== "equal" ? session.differs(V.set.ids) : [];
      return V.picked === "equal"
        ? []
        : [...criteria].sort((a, b) => Number(d.includes(b.id)) - Number(d.includes(a.id)));
    },
    /** the pairs with a choice, in the shape a need keeps */
    picks: () => ({
      picks: list.filter(e => e.k !== "cannot").map(({ a, b, k }) => ({ a, b, k })),
      w0: Object.fromEntries(criteria.map(c => [c.name, c.w0])),
      at: new Date().toISOString()
    }),
    choose(k: "a" | "b" | "equal") {
      if (V.step !== "choose" || !V.set) return;
      /* back and the same choice again: the reasons given are still there */
      if (V.picked !== k) Object.assign(V, { picked: k, reasons: [], other: "", none: false });
      Object.assign(V, { step: "why", say: "" }, k === "equal" ? {} : { show: k });
      redraw();
    },
    cannot() {
      if (V.step !== "choose") return;
      keep("cannot");
      next();
    },
    reason(id: string) {
      V.reasons = V.reasons.includes(id) ? V.reasons.filter(r => r !== id) : [...V.reasons, id];
      Object.assign(V, { none: false, say: "" });
      redraw();
    },
    other(text: string) {
      V.other = text;
      if (text.trim()) Object.assign(V, { none: false, say: "" });
      redraw();
    },
    none() {
      Object.assign(V, V.none ? { none: false } : { none: true, reasons: [], other: "", say: "" });
      redraw();
    },
    back() {
      V.step = "choose";
      redraw();
    },
    confirm() {
      if (V.step !== "why") return;
      if (!V.reasons.length && !V.other.trim() && !V.none) {
        V.say = "Pick a reason, or No particular reason.";
        return redraw();
      }
      keep(V.picked === "a" ? "A" : V.picked === "b" ? "B" : "same", {
        reasons: V.reasons,
        other: V.other.trim(),
        noReason: V.none
      });
      if (V.skip) return next();
      V.step = "changed";
      redraw();
    },
    next,
    skip() {
      V.skip = !V.skip;
      redraw();
    },
    undo() {
      const last = list.pop();
      if (!last) return;
      session.undo();
      save();
      fresh();
      Object.assign(V, {
        end: false,
        learned: false,
        used: false,
        set: { ids: [last.a, last.b], no: list.length + 1, left: left(), plain: false }
      });
      redraw();
    },
    names() {
      V.blind = !V.blind;
      redraw();
    },
    show(side: "a" | "b") {
      V.show = side;
      redraw();
    },
    learned(open: boolean) {
      V.learned = open;
      redraw();
    },
    accept(id: string, on: boolean) {
      V.accepted[id] = on;
      V.used = false;
      redraw();
    },
    use() {
      const res = session.apply(accepted(session.summary()));
      V.used = true;
      cfg.onSave?.(
        list.map(e => ({ ...e })),
        res.weights,
        res
      );
      redraw();
    },
    learnedSaid: () => `What ${APPBRAND?.name ?? "Moonshine"} learned`
  };
}
