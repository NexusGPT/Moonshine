/* The calibration of a new need: the weights learn from the person's own reviews and choices, and change only when a proposal is used. */
import type { App } from "../../../../src/screen-types.ts";
import type { NewNeedPick } from "../../../../src/screen-types-answers.ts";
import { createCalibration, type Calibration } from "../calib/calib.ts";
import type { Profile } from "../calib/types.ts";
import { finding, people } from "./matches.ts";
import { S, again, go, persist } from "./state.ts";

const blank = (): NewNeedPick => ({ list: [], at: 0, skip: 0, w0: null, done: false, skipped: false });
const pick = () => (S.pick ??= blank());
const scored = () => S.ac.filter(c => !c.must);

/** the weights as they were before the choices were used */
function before() {
  const R = pick();
  for (const [id, w] of Object.entries(R.w0 ?? {})) if (S.w[id] != null) S.w[id] = w;
  if (S.wby === "calib") S.wby = R.wby0 ?? null;
}
export function later() {
  const { reviews, applied } = pick();
  before();
  S.pick = { ...blank(), skipped: true, ...(reviews ? { reviews, applied } : {}) };
  S.cal = "later";
  held = null;
  go("schedule");
}

let held: { of: Calibration; key: string; pick: NewNeedPick } | null = null;
/** the people, criteria and weights a calibration was started with: with other ones it starts again, from the answers kept */
function keyOf(list: Profile[]) {
  const w0 = pick().w0 ?? S.w;
  return JSON.stringify([list.map(p => p.id), S.ac.map(c => [c.id, c.name, !!c.must, w0[c.id] || 0])]);
}
export function calibration(K: App) {
  const list = people(K),
    key = keyOf(list),
    R = pick();
  if (held && held.key === key && held.pick === R) return held.of;
  const w0 = R.w0 ?? S.w,
    weighed = scored().some(c => w0[c.id]),
    /* what this calibration writes itself is no reason to start it again */
    kept = () => {
      if (held) Object.assign(held, { key: keyOf(list), pick: pick() });
      persist();
    };
  const of = createCalibration(
    {
      people: list,
      criteria: scored().map(c => ({ id: c.id, name: c.name, w0: weighed ? w0[c.id] || 0 : 1 })),
      musts: S.ac.filter(c => c.must).map(c => ({ id: c.id, name: c.name })),
      saved: R.list,
      reviews: R.reviews,
      applied: R.applied,
      onReview(reviews, weights) {
        pick().reviews = reviews;
        if (weights) {
          pick().applied = reviews.length;
          Object.assign(S.w, weights);
          S.wby = "review";
        }
        kept();
      },
      onSave(pairs, _, applied) {
        const now = pick();
        now.w0 ??= { ...S.w };
        if (!("wby0" in now)) now.wby0 = S.wby;
        Object.assign(now, { list: pairs, at: pairs.length, skipped: false, done: false });
        if (S.cal === "later") S.cal = "now";
        if (applied && pairs.some(e => e.k !== "cannot")) {
          /* one the proposal left out stays among the criteria, at 0 */
          for (const c of scored()) S.w[c.id] = applied.weights[c.id] ?? 0;
          S.wby = "calib";
        } else if (!pairs.length) before();
        kept();
      },
      onLater: later
    },
    again
  );
  held = { of, key, pick: R };
  return of;
}
/** a decision that is not saved yet: the step is not left before it is */
export const undecided = () => !finding() && !!held?.of.pending();
/** people are being judged: the step's main button is the decision, not the next step */
export const judging = () => !finding() && !!held?.of.cfg.people.length && !held.of.stand().used;
