/* Port: the two numbers of signed choice 7, read once per request (no statement today).
   A partner can change both: the record that stores the change does not exist yet (handoff question 1).
   Until it does, this port answers the signed defaults; the reads pass the numbers into their one
   statement as parameters, so swapping this port changes no read. */
import { DEFAULT_LIMITS } from "./constants.ts";

export type Limits = { silenceCount: number; noBlockMonths: number };

export function readLimits(): Limits {
  return { ...DEFAULT_LIMITS };
}
