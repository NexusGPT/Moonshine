/* One person at a time: would you shortlist them, and what mattered. These decisions never enter the formula of the pairs (engine.ts);
   a reason says what mattered, not whether the person passed that criterion. */
import type { Config, Criterion, Profile, Review, Weights } from "./types.ts";

export const VERDICTS = [
  ["yes", "Yes"],
  ["no", "No"],
  ["unsure", "Unsure"]
] as const;
export const verdictSaid = (v: string) => VERDICTS.find(([id]) => id === v)?.[1] ?? v;
const key = (p: Profile) => String(p.reviewId ?? p.id);

/** One small change of the weights, only for a reason given at least twice and more often than any other. */
export function propose(criteria: Criterion[], reviews: Pick<Review, "verdict" | "reasons">[]) {
  const tally = criteria.map(c => reviews.filter(r => r.verdict !== "unsure" && r.reasons.includes(c.name)).length),
    most = Math.max(0, ...tally);
  if (most < 2 || tally.filter(n => n === most).length !== 1) return null;
  const i = tally.indexOf(most),
    total = criteria.reduce((sum, c) => sum + c.w0, 0),
    rest = total - criteria[i].w0;
  if (total !== 100 || rest < 5 || !criteria[i].w0) return null;
  let sum = 0,
    assigned = 0;
  const weights: Weights = Object.fromEntries(
    criteria.map((c, j) => {
      if (j === i) return [c.id, c.w0 + 5];
      sum += c.w0;
      const next = Math.round((sum * (rest - 5)) / rest),
        value = next - assigned;
      assigned = next;
      return [c.id, value];
    })
  );
  return { name: criteria[i].name, count: most, weights };
}

export type Single = ReturnType<typeof createReview>;
export function createReview(cfg: Config, redraw: () => void) {
  const { criteria, musts, people } = cfg,
    byId = new Map(people.map(p => [key(p), p])),
    start = cfg.applied ?? 0;
  let records = [...(cfg.reviews ?? [])],
    queue = [...byId.values()].filter(p => !records.some(r => r.id === key(p))),
    weights: Weights = Object.fromEntries(criteria.map(c => [c.id, c.w0])),
    applied = start;
  /** the decision being made */
  const now = { verdict: "", reasons: new Set<string>(), note: "" },
    /** what the screen shows: the summary of the decisions, the names, and the line that asks to save or clear first */
    view = { summary: !queue.length, blind: true, warn: false };
  const pending = () => !!(now.verdict || now.reasons.size || now.note.trim()),
    seen = () => records.filter(r => byId.has(r.id)),
    /* the decisions no accepted suggestion has used */
    fresh = () => records.slice(applied).filter(r => byId.has(r.id)),
    suggestion = () =>
      propose(
        criteria.map(c => ({ ...c, w0: weights[c.id] })),
        fresh()
      );
  const set = (r?: Review) => {
    now.verdict = r?.verdict ?? "";
    now.reasons = new Set(r?.reasons);
    now.note = r?.note ?? "";
    view.warn = false;
  };
  /** what would lose the decision being made waits until it is saved or cleared */
  const free = () => {
    view.warn = pending();
    if (view.warn) redraw();
    return !view.warn;
  };
  const show = (summary: boolean) => {
    if (summary && !free()) return;
    view.summary = summary;
    redraw();
  };
  return {
    now,
    view,
    pending,
    free,
    seen,
    fresh,
    suggestion,
    show,
    total: byId.size,
    options: [...musts, ...criteria].map(c => c.name),
    person: () => queue.at(0),
    label: () => `Candidate ${seen().length + 1}`,
    left: () => queue.length,
    weights: () => weights,
    used: () => applied > 0,
    /** two at a time needs two people, two criteria, and weights that have not moved since */
    canCompare: () => criteria.length > 1 && byId.size > 1 && applied === start,
    verdict(v: string) {
      now.verdict = v;
      redraw();
    },
    reason(name: string) {
      if (!now.reasons.delete(name)) now.reasons.add(name);
      redraw();
    },
    note(text: string) {
      now.note = text;
      redraw();
    },
    names() {
      view.blind = !view.blind;
      redraw();
    },
    clear() {
      set();
      redraw();
    },
    save() {
      const p = queue.at(0);
      if (!p || !now.verdict) return;
      const { verdict, reasons, note } = now;
      records = [
        ...records,
        { id: key(p), label: `Candidate ${seen().length + 1}`, verdict, reasons: [...reasons], note: note.trim() }
      ];
      queue = queue.slice(1);
      set();
      view.summary = !queue.length;
      cfg.onReview?.([...records], null);
      redraw();
    },
    undo() {
      if (!free()) return;
      const last = fresh().at(-1),
        back = last && byId.get(last.id);
      if (!back) return;
      records = records.filter(r => r !== last);
      queue = [back, ...queue];
      set(last);
      view.summary = false;
      cfg.onReview?.([...records], null);
      redraw();
    },
    apply() {
      const s = suggestion();
      if (!s) return;
      weights = s.weights;
      applied = records.length;
      cfg.onReview?.([...records], weights);
      redraw();
    }
  };
}
