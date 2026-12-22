/* The controller shape of every team action (thin): partner check with the reason a member reads,
   strict input check, the use case in ONE transaction, then the stream events AFTER the commit,
   then the ActionResult of docs/CONTRACT.md. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { Queryable } from "../../db/database.mjs" */
/** What a team use case answers: what changed, who to tell, and the parts a member reads once.
    @typedef {{ changes: { record: string, id: string }[], touched: string[], events?: { to: string, event: { event: string, payload: object } }[],
      undoId?: string | null, once?: unknown, afterCommit?: () => Promise<unknown>, afterCommitFailed?: string }} Out */
import { ACTIONS, actionResultSchema } from "../../../../src/contracts/index.mjs";
import { TEAM_LANE_ACTIONS } from "../../../../src/contracts/screens/api-team.mjs";
import { requireRole } from "../../identity/index.mjs";
import { publish } from "../../stream/index.mjs";
import { nowIso } from "../../usecases/team/write.mjs";
import { faultOf } from "../../db/database.mjs";

const ALL = { ...TEAM_LANE_ACTIONS, ...ACTIONS };
/** What each action's input format reads, by the action's name.
    @typedef {{ [N in keyof typeof ALL]: import("zod").output<(typeof ALL)[N]["input"]> }} Inputs */
/** Every action of the team lane, by name: the contract's own entry first.
    @type {{ [N in keyof Inputs]: { permission?: string | null, screens: readonly string[], input: import("zod").ZodType<Inputs[N]> } }} */
const SPECS = ALL;

/** The reasons a member reads when refused, per partner-only group. */
/** @type {{ [permission: string]: string | undefined }} */
export const PARTNER_REASONS = {
  "edit-team": "Only a partner changes the team.",
  "manage-rules-of-contact": "Only a partner changes rules."
};

/** @template {keyof Inputs} N @param {N} name the action name
    @param {(args: { tx: Queryable, me: import("../../identity/person.mjs").MemberPerson, input: Inputs[N], at: string }) => Promise<Out>} run the use case */
export function actionRoute(name, run) {
  const spec = SPECS[name];
  if (!spec) throw new Error(`team actions: unknown action ${name}`);
  return {
    method: "POST",
    path: `/api/actions/${name}`,
    handler: async (/** @type {Ctx} */ ctx) => {
      const me = await requireRole(ctx, "partner", spec.permission ? PARTNER_REASONS[spec.permission] : undefined);
      if (!me) return undefined;
      const parsed = spec.input.safeParse(await ctx.readJson());
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = issue.path.length ? String(issue.path[0]) : null;
        ctx.fail("invalid", `${issue.path.join(".") || "input"}: ${issue.message}`, field);
      }
      const at = nowIso();
      const out = await ctx.db.transaction(tx => run({ tx, me, input: parsed.data, at }));
      const screens = [...spec.screens];
      const events = [...(out.events ?? [])];
      for (const to of new Set([me.member.id, ...out.touched])) {
        for (const c of out.changes.slice(0, 1))
          events.push({ to, event: { event: "record.changed", payload: { record: c.record, id: c.id, screens } } });
      }
      for (const e of events) {
        try {
          publish(e.to, e.event);
        } catch (err) {
          console.error(`[app:team] ${name}: event ${e.event.event} to ${e.to} not published: ${faultOf(err).message}`);
        }
      }
      /** @type {{ ok: boolean, action: string, at: string, changes: unknown, undoId: string | null, screens: string[], once?: unknown }} */
      const result = { ok: true, action: name, at, changes: out.changes, undoId: out.undoId ?? null, screens };
      /* Hardening. ONE named part may be passed into the answer: once, the part meant to be shown once
         (only add-member with an e-mail returns one: the invitation code). Nothing else of a use case's output is passed.
         afterCommit: what a use case does once its transaction is committed (remove-member: the sign-in connector ends the
         sessions); its result is not passed into the answer. */
      if (out.once) result.once = out.once;
      if (typeof out.afterCommit === "function") {
        try {
          await out.afterCommit();
        } catch (err) {
          /* Never a silent success: the change is committed, the step after it failed. Logged with its code, answered in words. */
          console.error(
            `[app:team] ${name}: the step after the commit failed: ${faultOf(err).code ?? faultOf(err).name ?? "error"}`
          );
          ctx.fail(
            "unavailable",
            out.afterCommitFailed ?? "The change is saved, but the step after it failed: try again."
          );
        }
      }
      if (Object.hasOwn(ACTIONS, name)) actionResultSchema.parse(result);
      return result;
    }
  };
}
