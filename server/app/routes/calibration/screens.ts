// Routes: the two screen reads of calibration. Thin: scope, use case, envelope.
import { readCalibration } from "../../usecases/calibration/read-calibration.ts";
import { readCalibrationResults } from "../../usecases/calibration/read-calibration-results.ts";
import { CAL_WORDS } from "../../usecases/calibration/constants.ts";
import { calibrationScope, needIdParam } from "./_scope.ts";

const screenRoute =
  <T>(
    screen: "calibration" | "calibration-results",
    read: (
      db: import("./_scope.ts").Ctx["db"],
      scope: { memberId: string; role: string; teamId: string | null; needId: string | null }
    ) => Promise<T | null>
  ) =>
  async (ctx: import("./_scope.ts").Ctx) => {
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
