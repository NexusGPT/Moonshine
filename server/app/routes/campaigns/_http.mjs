/* Helpers of the campaign routes (not a route file).
   nowOf(ctx): the clock. On the test twin ONLY (APP_TWIN=1), the header `x-app-test-now` (ISO) sets it, so
   the weekday and same-day rules are testable; everywhere else it is the real time.
   checked(): an answer outside its contract is a 500, never sent. */

/** @import { Ctx } from "../../router.mjs" */
export const TEST_NOW_HEADER = "x-app-test-now";

export function nowOf(/** @type {Ctx} */ ctx) {
  const raw = ctx.twin ? ctx.req.headers[TEST_NOW_HEADER] : undefined;
  if (typeof raw === "string" && raw.trim() !== "") {
    const d = new Date(raw.trim());
    if (Number.isNaN(d.getTime())) ctx.fail("invalid", `${TEST_NOW_HEADER} is not a time`, TEST_NOW_HEADER);
    return d;
  }
  return new Date();
}

export const isoSecond = (/** @type {Date} */ d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

/** @param {Ctx} ctx @param {import("zod").ZodType} schema @param {{ screen: string, at: string, data: unknown }} envelope */
export function checked(ctx, schema, envelope) {
  const r = schema.safeParse(envelope);
  if (!r.success) {
    console.error(
      `[app:campaigns] ${envelope.screen} answer outside its contract: ${JSON.stringify(r.error.issues.slice(0, 3))}`
    );
    ctx.fail("internal", `the ${envelope.screen} read is outside its contract`);
  }
  return r.data;
}
