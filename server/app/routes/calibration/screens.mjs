// Routes: the two screen reads of calibration. Thin: scope, use case, envelope.
import { readCalibration } from "../../usecases/calibration/read-calibration.mjs";
import { readCalibrationResults } from "../../usecases/calibration/read-calibration-results.mjs";
import { CAL_WORDS } from "../../usecases/calibration/constants.mjs";
import { calibrationScope, needIdParam } from "./_scope.mjs";

/**
 * @template T
 * @param {'calibration' | 'calibration-results'} screen
 * @param {(db: import("./_scope.mjs").Ctx["db"], scope: { memberId: string, role: string, teamId: string | null, needId: string | null }) => Promise<T | null>} read
 */
const screenRoute = (screen, read) => async (/** @type {import("./_scope.mjs").Ctx} */ ctx) => {
  const scope = await calibrationScope(ctx);
  if (!scope) return undefined;
  const data = await read(ctx.db, { ...scope, needId: needIdParam(ctx) });
  if (!data) ctx.fail("not-found", CAL_WORDS.noNeed, "needId");
  return { screen, at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"), data };
};

export const routes = [
  { method: "GET", path: "/api/screens/calibration", handler: screenRoute("calibration", readCalibration) },
  {
    method: "GET",
    path: "/api/screens/calibration-results",
    handler: screenRoute("calibration-results", readCalibrationResults)
  }
];
