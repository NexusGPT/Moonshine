// Routes: the two calibration actions. Thin: scope, input check with the contract, use case, answer, then the event.
import { ACTIONS, parseActionInput } from "../../../../src/contracts/index.mjs";
import { publish } from "../../stream/index.mjs";
import { savePairAnswer, CalibrationRefusal } from "../../usecases/calibration/save-pair-answer.mjs";
import { setFactorLevel } from "../../usecases/calibration/set-factor-level.mjs";
import { calibrationScope } from "./_scope.mjs";

const isoNow = (/** @type {Date} */ d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * @typedef {import("./_scope.mjs").Ctx} Ctx
 * @typedef {{ changes: import("../../../../src/contracts/types.ts").Change[], fitted?: boolean }} Result
 */

/**
 * @template {'save-pair-answer' | 'set-factor-level'} N
 * @param {N} name
 * @param {(db: Ctx["db"], args: { scope: { memberId: string, role: string, teamId: string | null }, input: import("../../../../src/contracts/types.ts").ActionInput<N>, now: Date }) => Promise<Result>} run
 * @param {(result: Result) => string[]} extraScreens screens whose read changed beyond the catalogue's list
 */
const actionRoute = (name, run, extraScreens) => async (/** @type {Ctx} */ ctx) => {
  const scope = await calibrationScope(ctx);
  if (!scope) return undefined;
  const parsed = parseActionInput(name, await ctx.readJson());
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    ctx.fail("invalid", issue?.message || "invalid input", issue?.path?.length ? String(issue.path[0]) : null);
  }
  const now = new Date();
  let result;
  try {
    result = await run(ctx.db, { scope, input: parsed.data, now });
  } catch (err) {
    if (err instanceof CalibrationRefusal) ctx.fail(err.code, err.message, err.field);
    throw err;
  }
  const screens = [...new Set([...ACTIONS[name].screens, ...extraScreens(result)])];
  for (const c of result.changes.filter(x => x.record !== "score")) {
    try {
      publish(scope.memberId, { event: "record.changed", payload: { record: c.record, id: c.id, screens } });
    } catch (err) {
      console.error(
        `[calibration] ${name}: event not published for ${c.record} ${c.id}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
  return { ok: true, action: name, at: isoNow(now), changes: result.changes, undoId: null, screens };
};

export const routes = [
  {
    method: "POST",
    path: "/api/actions/save-pair-answer",
    handler: actionRoute("save-pair-answer", savePairAnswer, r => (r.fitted ? ["calibration-results", "people"] : []))
  },
  {
    method: "POST",
    path: "/api/actions/set-factor-level",
    handler: actionRoute("set-factor-level", setFactorLevel, () => [])
  }
];
