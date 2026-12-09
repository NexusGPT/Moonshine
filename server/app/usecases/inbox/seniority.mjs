/* The seniority tag of an application (signed choice 6). */
import { SENIOR_FROM_YEARS, MEDIOR_FROM_YEARS } from "./constants.mjs";

/** @param {number | null} years @returns {"Senior" | "Medior" | "Junior"} */
export function seniorityFor(years) {
  if (typeof years !== "number" || !Number.isFinite(years) || years < 0) return "Junior";
  if (years >= SENIOR_FROM_YEARS) return "Senior";
  if (years >= MEDIOR_FROM_YEARS) return "Medior";
  return "Junior";
}
