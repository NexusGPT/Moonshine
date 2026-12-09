// The constants of the calibration use cases. Each value lives here once; the handoff

/** Fewer people than this: the screen reads "Find more people first" and no answer is taken (J2.1, J23.1). */
export const MIN_PEOPLE_TO_CALIBRATE = 8;

/** Words the member reads, word for word from the journeys. */
export const CAL_WORDS = Object.freeze({
  findMore: 'Find more people first',
  noNeed: 'No need to calibrate: open a need first',
  notAQuestion: 'This pair is not one of the questions of this need',
  unknownPerson: 'This person is not on the list of this need',
});

/** Prefixes of the ids this part writes; the rest of an id is the time in ms, then random hex. */
export const ID_PREFIX = Object.freeze({ answer: 'pa', level: 'fl', score: 'sc' });
