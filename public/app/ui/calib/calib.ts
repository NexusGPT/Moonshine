/* The calibration of the weights, one for the Calibration step of a new need and for a need's own "Calibrate". It starts with one person at
   a time (review.ts); two at a time (pair.ts) is a click away, and comes first where pairs were answered before. */
import { createPair, type Two } from "./pair.ts";
import { createReview } from "./review.ts";
import type { Config, Stand } from "./types.ts";

export type Calibration = ReturnType<typeof createCalibration>;
export function createCalibration(cfg: Config, redraw: () => void) {
  const one = createReview(cfg, redraw);
  let pair: Two | null = cfg.saved?.length ? createPair(cfg, redraw) : null,
    comparing = !!pair;
  return {
    cfg,
    one,
    /** the pairs, while they are on screen */
    two: () => (comparing ? pair : null),
    compare() {
      if (!one.free()) return;
      pair ??= createPair(cfg, redraw);
      comparing = true;
      redraw();
    },
    single() {
      comparing = false;
      redraw();
    },
    later() {
      if (comparing || one.free()) cfg.onLater?.();
    },
    /** a decision on one person that is not saved yet */
    pending: () => !comparing && one.pending(),
    picks: () => pair?.picks(),
    stand(): Stand {
      if (!cfg.people.length) return { step: "empty" };
      if (comparing && pair) return { step: pair.step(), used: pair.V.used };
      return { step: one.view.summary ? "end" : "review", used: one.used() || one.view.summary };
    }
  };
}
