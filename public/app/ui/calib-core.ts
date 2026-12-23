/*
   Used by the round of the Criteria screen (screen-criteria.ts) and by the Calibration step of New need (screen-newneed.ts).
   No AI, no network, no random. A person is read through the caller's `read(person, criterion) -> { v }` (0 to 10) and
   `counts(person, criterion)` (the value that counts, data.ts cnts); the caller decides what a person's value is.
     O01CALIB.pairs(read, scored, people)   every two people who differ in opposite directions on two scored criteria, widest first:
                                            [[gap, a, b], ...]; none: [[0, people[0], people[1]]]
     O01CALIB.why(read, scored, win, lose)   the criteria on which the chosen person reads 2 or more above the other (a Set of ids)
     O01CALIB.learn(w, scored, counts, win, lose, why, no)   the weights after one pick: toward what the chosen person has more of,
                                            each at least 5 before the total is brought back to 100 (the last criterion takes the rest) */
import type { Person, Criterion } from "../../../src/screen-types.ts";
export type CalibRead = (person: Person, criterion: Criterion) => { v: number };
export type CalibWeights = { [criterionId: string]: number };
export type Calib = {
  pairs(read: CalibRead, scored: Criterion[], top: Person[]): [number, Person, Person][];
  why(read: CalibRead, scored: Criterion[], win: Person, lose: Person): Set<string>;
  learn(
    w0: CalibWeights,
    scored: Criterion[],
    counts: (person: Person, criterion: Criterion) => number,
    win: Person,
    lose: Person,
    yes?: Set<string> | null,
    no?: Set<string> | null
  ): CalibWeights;
};
export let O01CALIB: Calib;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    /* A pair is two people who differ in opposite directions on two scored criteria: the choice then says which criterion weighs more. */
    function pairs(read: CalibRead, scored: Criterion[], top: Person[]): [number, Person, Person][] {
      const out: [number, Person, Person][] = [];
      for (let a = 0; a < top.length; a++)
        for (let b = a + 1; b < top.length; b++) {
          const d = scored.map(c => read(top[a], c).v - read(top[b], c).v),
            up = Math.max(...d),
            dn = Math.min(...d);
          if (up > 0 && dn < 0) out.push([Math.min(up, -dn), top[a], top[b]]);
        }
      return out.length ? out.sort((x, y) => y[0] - x[0]) : [[0, top[0], top[1]]];
    }
    function why(read: CalibRead, scored: Criterion[], win: Person, lose: Person) {
      const s = new Set<string>();
      scored.forEach(c => {
        if (read(win, c).v - read(lose, c).v >= 2) s.add(c.id);
      });
      return s;
    }
    /* The weights move toward what the chosen person has more of, then they are brought back to a total of 100. No language model. */
    function learn(
      w0: CalibWeights,
      scored: Criterion[],
      counts: (person: Person, criterion: Criterion) => number,
      win: Person,
      lose: Person,
      yes?: Set<string> | null,
      no?: Set<string> | null
    ) {
      const w: CalibWeights = {},
        out: CalibWeights = {};
      scored.forEach(c => {
        w[c.id] = Math.max(
          5,
          w0[c.id] +
            0.35 * (counts(win, c) - counts(lose, c)) +
            (yes && yes.has(c.id) ? 1 : 0) +
            (no && no.has(c.id) ? 0.5 : 0)
        );
      });
      const s = scored.reduce((x, c) => x + w[c.id], 0);
      let acc = 0;
      scored.forEach((c, i) => {
        const v = i === scored.length - 1 ? 100 - acc : Math.round((w[c.id] * 100) / s);
        out[c.id] = v;
        acc += v;
      });
      return out;
    }
    O01CALIB = { pairs, why, learn };
  })();
}
