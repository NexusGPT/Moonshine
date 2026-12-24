/* The weights of the scored criteria of a need. They total 100: one that moves makes the others share the rest, in proportion. */
import type { Criterion, ScoreModel } from "../../../../src/screen-types.ts";

/** the part of the score model that holds the weights */
export type Weighed = Pick<ScoreModel, "S" | "crit" | "scored" | "musts">;

const of = (m: Weighed, c: Criterion) => m.S.w[c.id] || 0;
export const total = (m: Weighed) => m.scored.reduce((sum, c) => sum + of(m, c), 0);
/** the part of the match a criterion decides, in percent: data.ts divides the score by the total, so this is what counts */
export const share = (m: Weighed, c: Criterion) => (of(m, c) * 100) / (total(m) || 1);

/** gives `room` to `list` in proportion to the weights they have, evenly when none has any; the last one takes what the rounding leaves */
export function spread(w: { [criterionId: string]: number }, list: { id: string }[], room: number) {
  const was = list.reduce((sum, c) => sum + (w[c.id] || 0), 0);
  let given = 0;
  list.forEach((c, i) => {
    const part = was ? (w[c.id] || 0) / was : 1 / list.length;
    w[c.id] = Math.max(0, i === list.length - 1 ? room - given : Math.round(room * part));
    given += w[c.id];
  });
}
const even = (m: Weighed) => {
  if (total(m)) spread(m.S.w, m.scored, 100);
};
export function setWeight(m: Weighed, c: Criterion, to: number) {
  spread(
    m.S.w,
    m.scored.filter(x => x !== c),
    100 - to
  );
  m.S.w[c.id] = to;
  m.S.from = "hand";
}

const take = <T>(list: T[], one: T) => {
  const i = list.indexOf(one);
  if (i >= 0) list.splice(i, 1);
};
/* one of the need's own keeps a weight of 0, so the other screens still count it as nothing */
const weigh0 = (m: Weighed, c: Criterion) => {
  if (c.isNew) delete m.S.w[c.id];
  else m.S.w[c.id] = 0;
  even(m);
};
export function drop(m: Weighed, c: Criterion) {
  for (const list of [m.crit, m.scored, m.musts]) take(list, c);
  if (!c.must) weigh0(m, c);
}
/** must-have or scored: it changes list, and a scored one takes the weight given */
export function setKind(m: Weighed, c: Criterion, must: boolean, weight: number) {
  if (!!c.must === must) return;
  take(must ? m.scored : m.musts, c);
  (must ? m.musts : m.scored).push(c);
  if (must) {
    c.must = true;
    weigh0(m, c);
  } else {
    delete c.must;
    m.S.w[c.id] = 0;
    setWeight(m, c, weight);
  }
}
