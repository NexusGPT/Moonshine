// Routes: the two calibration actions. Thin: scope, input check with the contract, use case, answer, then the event.
import { ACTIONS, parseActionInput } from "../../../../src/contracts/index.ts";
import { publish } from "../../stream/index.ts";
import { savePairAnswer, CalibrationRefusal } from "../../usecases/calibration/save-pair-answer.ts";
import { setFactorLevel } from "../../usecases/calibration/set-factor-level.ts";
import { calibrationScope } from "./_scope.ts";

const isoNow = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

export type Ctx = import("./_scope.ts").Ctx;
export type Result = { changes: import("../../../../src/contracts/types.ts").Change[]; fitted?: boolean };

/** @param extraScreens screens whose read changed beyond the catalogue's list */
const actionRoute =
  <N extends "save-pair-answer" | "set-factor-level">(
    name: N,
    run: (
      db: Ctx["db"],
      args: {
        scope: { memberId: string; role: string; teamId: string | null };
        input: import("../../../../src/contracts/types.ts").ActionInput<N>;
        now: Date;
      }
    ) => Promise<Result>,
    extraScreens: (result: Result) => string[]
  ) =>
  async (ctx: Ctx) => {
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
