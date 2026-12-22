/* Accepted only when the header x-app-tick-secret equals the
   environment variable APP_TICK_SECRET, compared in constant time, read at call time, never logged.
   Unset → 503 naming the variable; missing or wrong → 401. Then the contract input { at } and the tick,
   which writes drafts and alerts and sends nothing. */

/** @import { Ctx } from "../../router.mjs" */
import { faultOf } from "../../db/database.mjs";
import { createHash, timingSafeEqual } from "node:crypto";
import { publish } from "../../stream/index.mjs";
import { tick, knownError, SAY, TICK_SECRET_HEADER, TICK_SECRET_VAR } from "../../usecases/sequences/index.mjs";
import { writeMessageStep } from "../../usecases/outreach/write-step.mjs";
import { readInput, refuse, stamp } from "./_http.mjs";
import { ACTIONS } from "../../../../src/contracts/index.mjs";

const NAME = "tick-sequence-enrolment";
const digest = (/** @type {string} */ v) => createHash("sha256").update(String(v)).digest();

/** Constant-time: both sides hashed to 32 bytes, so the length of the secret leaks nothing either. */
export function secretMatches(/** @type {unknown} */ given, /** @type {string} */ expected) {
  if (typeof given !== "string" || given === "") return false;
  return timingSafeEqual(digest(given), digest(expected));
}

async function handler(/** @type {Ctx} */ ctx) {
  const expected = process.env[TICK_SECRET_VAR];
  if (typeof expected !== "string" || expected.trim() === "")
    return refuse(ctx, NAME, { code: "unavailable", message: SAY.tickUnset, field: null });
  if (!secretMatches(ctx.req.headers[TICK_SECRET_HEADER], expected))
    return refuse(ctx, NAME, { code: "unauthenticated", message: SAY.tickRefused, field: null });
  const input = await readInput(ctx, NAME);
  if (!input) return undefined;
  try {
    const out = await tick(ctx.db, input, {
      writeMessage: i => writeMessageStep(i),
      publish,
      log: (/** @type {string} */ line) => console.error(`${line} req=${ctx.requestId}`)
    });
    const screens = [...ACTIONS[NAME].screens];
    for (const w of out.written) {
      try {
        publish(w.memberId, { event: "record.changed", payload: { record: "message-draft", id: w.draftId, screens } });
      } catch (e) {
        console.error(`[app:sequences] tick ${w.draftId} not published: ${faultOf(e).message}`);
      }
    }
    return { ok: true, action: NAME, at: stamp(), changes: out.changes, undoId: null, screens };
  } catch (err) {
    const known = knownError(err);
    if (!known) throw err;
    console.error(`[app:sequences] req=${ctx.requestId} ${NAME} ${known.code}: ${known.message}`);
    return refuse(ctx, NAME, known);
  }
}

export const routes = [{ method: "POST", path: "/api/actions/tick-sequence-enrolment", handler }];
