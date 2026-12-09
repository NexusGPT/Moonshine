// The calibration rules, pure functions: no database, no network, no clock, no random number.
export * from './constants.mjs';
export { CalibrationInputError, toVector, distance } from './vector.mjs';
export { rankPairs, choosePairs } from './choose-pairs.mjs';
export { buildQueue } from './queue-pairs.mjs';
export { latestAnswers, pairKey } from './answers.mjs';
export { fitWeights } from './fit-weights.mjs';
export { levelForWeight, mapLevels } from './map-levels.mjs';
