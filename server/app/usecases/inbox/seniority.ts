/* The seniority tag of an application (signed choice 6). */
import { SENIOR_FROM_YEARS, MEDIOR_FROM_YEARS } from "./constants.ts";

export function seniorityFor(years: number | null): "Senior" | "Medior" | "Junior" {
  if (typeof years !== "number" || !Number.isFinite(years) || years < 0) return "Junior";
  if (years >= SENIOR_FROM_YEARS) return "Senior";
  if (years >= MEDIOR_FROM_YEARS) return "Medior";
  return "Junior";
}
