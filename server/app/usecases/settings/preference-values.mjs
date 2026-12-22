/* The preference values a screen shows: the stored row, or the defaults when the person has none.
   A stored alert map may name only some kinds: a kind it does not name reads as its default (on). */

/** @import { Preference } from "../../../../src/contracts/types.ts" */
import { DEFAULT_PREFERENCE } from "./constants.mjs";

/** The preference columns of a read row (the stored values are null when the person has no preference row).
    @typedef {Pick<Preference, "signature" | "language" | "sendingHours" | "weeklyTargets" | "alerts" | "quietHours"> & { preferenceId: string | null, preferenceSample: boolean }} PreferenceRow */

/** @param {PreferenceRow} row */
export function preferenceValues(row) {
  if (!row.preferenceId) {
    return {
      ...DEFAULT_PREFERENCE,
      sendingHours: { ...DEFAULT_PREFERENCE.sendingHours },
      weeklyTargets: { ...DEFAULT_PREFERENCE.weeklyTargets },
      alerts: { ...DEFAULT_PREFERENCE.alerts },
      saved: false,
      sample: false
    };
  }
  return {
    signature: row.signature,
    language: row.language,
    sendingHours: row.sendingHours,
    weeklyTargets: row.weeklyTargets,
    alerts: { ...DEFAULT_PREFERENCE.alerts, ...row.alerts },
    quietHours: row.quietHours ?? null,
    saved: true,
    sample: row.preferenceSample
  };
}
