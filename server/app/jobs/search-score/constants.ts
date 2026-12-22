/* The numbers of the search job. */

export const MAX_PARALLEL = 4;

/** One judge-profile call waits at most this long; past it the profile is kept as not scored (T3). Mine. */
export const JUDGE_TIMEOUT_MS = 60_000;

/** The time zone of the "this calendar month" warning (ranking question 7, option b). */
export const TIME_ZONE = "Europe/Brussels";

/** The reason line of a profile the judge task could not score: this prefix, then the real reason. */
export const NOT_SCORED_PREFIX = "Not scored: ";

/** The People screen, the one screen a written person changes (record.changed). */
export const PEOPLE_SCREENS = ["people"];
