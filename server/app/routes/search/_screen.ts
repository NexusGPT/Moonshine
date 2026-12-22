/* Helper of the search routes (not loaded as a route file: its name starts with "_").
   - signedInMember(ctx): the caller's member id, or answers 401/403 in the contract's shape.
   - screenRead(ctx, screen, schema, data): the envelope { screen, at, data }, checked against the
     lane's payload schema before it leaves; a payload outside the contract is a 500, logged with its fields. */

import type { Ctx } from "../../router.ts";
import { requirePerson } from "../../identity/index.ts";
import { productName } from "../../../settings/load.ts";

export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

export async function signedInMember(ctx: Ctx) {
  const me = await requirePerson(ctx);
  if (!me) return null;
  if (!me.member) ctx.fail("forbidden", `no access: you are not in the ${productName()} group`);
  return me.member.id;
}

export function screenRead(ctx: Ctx, screen: string, schema: import("zod").ZodType, data: unknown) {
  const body = { screen, at: nowIso(), data };
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ");
    console.error(`[api-search] req=${ctx.requestId} screen ${screen} payload outside the contract: ${fields}`);
    ctx.fail("internal", `the ${screen} read broke its contract`);
  }
  return parsed.data;
}
