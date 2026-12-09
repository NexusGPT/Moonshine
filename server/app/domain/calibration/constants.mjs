// The constants of the calibration rules. Each value lives here once; the handoff

export const PAIR_COUNT = 10;

/** No person appears in more than this many of the PAIR_COUNT pairs, when enough people exist. */
export const MAX_PAIRS_PER_PERSON = 4;

/** Below this many people, every pair is returned (and the result says so). */
export const MIN_PEOPLE_FOR_CHOICE = 5;

/** Pairs added to the queue by one answer `unsure`. */
export const EXTRA_PAIRS_PER_UNSURE = 2;

/** At most this many pairs are added by `unsure` answers in one round. */
export const MAX_EXTRA_PAIRS = 6;

/** Below this many usable answers (pick `a` or `b`), no fit runs and the levels stay. */
export const MIN_ANSWERS_TO_FIT = 4;

/** A factor mark runs 0 to 4; differences are divided by this, as the score formula does. */
export const MARK_MAX = 4;

/** Scaled weight (largest = 1) at or above which a factor is Critical. */
export const CRITICAL_FROM = 0.75;

/** Scaled weight at or above which a factor is Important. */
export const IMPORTANT_FROM = 0.4;

/** Scaled weight at or above which a factor is Minor; below it, Ignored. */
export const MINOR_FROM = 0.1;

/** Gradient steps of the logistic fit (fixed, so the fit is deterministic). */
export const FIT_STEPS = 3000;

/** Step size of each gradient step. */
export const FIT_RATE = 0.5;

/** Ridge penalty on the weights; keeps them finite when the answers separate perfectly. */
export const FIT_L2 = 0.001;
