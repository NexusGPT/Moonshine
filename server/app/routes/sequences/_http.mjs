/* Helpers of the sequences routes (the leading _ keeps the router off this file).
   screenCaller: the Nexus identity the read's one statement embeds (the identity part's query). A session
   person in the group: no statement. Any other caller: the identity part's requirePerson decides (the
   probe-door person → their member row's identity, as People reads them); no person → 401; outside the group → 403.
   envelope: { screen, at, data } checked against the lane's read schema before it leaves.
   action: the thin action wrapper (identity, contract input check, use case, events after the write). */

/** @import { Ctx, ErrorCode } from "../../router.mjs" */
/** @import { ActionNameKey } from "../../../../src/contracts/index.mjs" */
/** A refusal in the words of the action envelope. @typedef {{ code: ErrorCode, message: string, field: string | null }} Refusal */
import { resolveCaller, requirePerson, requireRole, ACCESS_NO_ACCESS } from "../../identity/index.mjs";
import { publish } from "../../stream/index.mjs";
import { ACTIONS, ERROR_STATUS, parseActionInput } from "../../../../src/contracts/index.mjs";
import { faultOf } from "../../db/database.mjs";
import { knownError, SAY } from "../../usecases/sequences/index.mjs";

export const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

export async function screenCaller(/** @type {Ctx} */ ctx) {
  const caller = await resolveCaller(ctx);
  if (caller.userId && caller.inGroup) return caller.userId;
  const me = await requirePerson(ctx);
  if (!me) return null;
  return me.access === ACCESS_NO_ACCESS || !me.member ? ctx.fail("forbidden", SAY.noAccess) : me.member.nexusIdentity;
}

/** @param {Ctx} ctx @param {string} screen @param {import("zod").ZodType} schema @param {unknown} data */
export function envelope(ctx, screen, schema, data) {
  const checked = schema.safeParse({ screen, at: stamp(), data });
  if (!checked.success) {
    const issue = checked.error.issues[0];
    console.error(
      `[app:sequences] req=${ctx.requestId} ${screen} payload outside its schema: ${issue.path.join(".")}: ${issue.message}`
    );
    return ctx.fail(
      "internal",
      `The ${screen} read is outside its contract: ${issue.path.join(".")}: ${issue.message}`
    );
  }
  return checked.data;
}

export const refuse = (/** @type {Ctx} */ ctx, /** @type {string} */ name, /** @type {Refusal} */ error) =>
  ctx.json(ERROR_STATUS[error.code] ?? 500, { ok: false, action: name, error });

/** Parse the body with the action's contract schema; answers 400 itself and returns null on a refusal. */
/** @template {ActionNameKey} N @param {Ctx} ctx @param {N} name */
export async function readInput(ctx, name) {
  let body;
  try {
    body = await ctx.readJson();
  } catch (e) {
    refuse(ctx, name, { code: "invalid", message: faultOf(e).message ?? "", field: null });
    return null;
  }
  const parsed = parseActionInput(name, body);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  refuse(ctx, name, {
    code: "invalid",
    message: `${issue.path.join(".") || "input"}: ${issue.message}`,
    field: issue.path[0] === undefined ? null : String(issue.path[0])
  });
  return null;
}

/** The ActionResult of a done action, after publishing record.changed for each record it changed. */
export function done(
  /** @type {ActionNameKey} */ name,
  /** @type {string} */ to,
  /** @type {{ record: string, id: string }[]} */ changes
) {
  const screens = [...ACTIONS[name].screens];
  const seen = new Set();
  for (const c of changes) {
    const key = `${c.record}|${c.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      publish(to, { event: "record.changed", payload: { record: c.record, id: c.id, screens } });
    } catch (e) {
      console.error(`[app:sequences] ${name} ${c.id} written but not published: ${faultOf(e).message}`);
    }
  }
  return { ok: true, action: name, at: stamp(), changes, undoId: null, screens };
}

/** An action a member (or a partner) runs from a click. */
/** @template {ActionNameKey} N @param {N} name
    @param {(db: import("../../db/database.mjs").Database, input: import("zod").output<(typeof ACTIONS)[N]["input"]>, who: { memberId: string }) => Promise<{ changes: { record: string, id: string }[] }>} run */
export function memberAction(name, run) {
  return async (/** @type {Ctx} */ ctx) => {
    const me = await requireRole(ctx, "member");
    if (!me) return undefined;
    const input = await readInput(ctx, name);
    if (!input) return undefined;
    try {
      const out = await run(ctx.db, input, { memberId: me.member.id });
      return done(name, me.member.id, out.changes);
    } catch (err) {
      const known = knownError(err);
      if (!known) throw err;
      console.error(`[app:sequences] req=${ctx.requestId} ${name} ${known.code}: ${known.message}`);
      return refuse(ctx, name, known);
    }
  };
}
