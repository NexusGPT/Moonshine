/* Screen reads of the pool: GET /api/screens/pool and /pool-merge. Thin: who calls, parse the
   query, one use case (one SQL statement), check the answer against the contract, send it.

   pool        ?source=<kind> (repeatable, empty = every source) &tab=all|bench|interviewed|sourced &q=<text>
   pool-merge  ?merge=<person merge id>  or  ?a=<kind>:<id>[&b=<kind>:<id>]  (kind person|crm), or nothing */

/** @import { Ctx } from "../../router.mjs" */
import { requireRole } from "../../identity/index.mjs";
import { SOURCE_KINDS } from "../../../../src/contracts/index.mjs";
import {
  poolReadSchema,
  poolMergeReadSchema,
  POOL_TABS,
  POOL_REF_KINDS
} from "../../../../src/contracts/screens/api-pool.mjs";
import { readPool } from "../../usecases/pool/read-pool.mjs";
import { readPoolMerge } from "../../usecases/pool/read-pool-merge.mjs";

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** @param {Ctx} ctx @param {import("zod").ZodType} schema @param {{ screen: string, at: string, data: unknown }} envelope */
function checked(ctx, schema, envelope) {
  const r = schema.safeParse(envelope);
  if (!r.success) {
    console.error(
      `[pool] ${envelope.screen} answer outside its contract: ${JSON.stringify(r.error.issues.slice(0, 3))}`
    );
    ctx.fail("internal", `the ${envelope.screen} read is outside its contract`);
  }
  return r.data;
}

function parseRef(/** @type {Ctx} */ ctx, /** @type {string | null} */ raw, /** @type {string} */ field) {
  if (raw === null) return null;
  const i = raw.indexOf(":");
  const kind = i > 0 ? raw.slice(0, i) : "";
  const id = i > 0 ? raw.slice(i + 1) : "";
  if (!POOL_REF_KINDS.some(k => k === kind) || !id)
    ctx.fail("invalid", `${field} must read person:<id> or crm:<id>`, field);
  return { kind, id };
}

async function poolRead(/** @type {Ctx} */ ctx) {
  const me = await requireRole(ctx, "member");
  if (!me) return;
  const sources = ctx.query.getAll("source");
  const unknown = sources.filter(s => !SOURCE_KINDS.some(k => k === s));
  if (unknown.length) ctx.fail("invalid", `unknown source: ${unknown.join(", ")}`, "source");
  const tab = ctx.query.get("tab") ?? "all";
  if (!POOL_TABS.some(t => t === tab)) ctx.fail("invalid", `tab must be one of ${POOL_TABS.join(", ")}`, "tab");
  const q = (ctx.query.get("q") ?? "").trim() || null;
  const data = await readPool(ctx.db, { memberId: me.member.id, sources: [...new Set(sources)], tab, q });
  return checked(ctx, poolReadSchema, { screen: "pool", at: nowIso(), data });
}

async function poolMergeRead(/** @type {Ctx} */ ctx) {
  const me = await requireRole(ctx, "member");
  if (!me) return;
  const mergeId = ctx.query.get("merge") || null;
  const a = parseRef(ctx, ctx.query.get("a"), "a");
  const b = parseRef(ctx, ctx.query.get("b"), "b");
  if (b && !a) ctx.fail("invalid", "b needs a", "a");
  const data = await readPoolMerge(ctx.db, { mergeId, a, b });
  return checked(ctx, poolMergeReadSchema, { screen: "pool-merge", at: nowIso(), data });
}

export const routes = [
  { method: "GET", path: "/api/screens/pool", handler: poolRead },
  { method: "GET", path: "/api/screens/pool-merge", handler: poolMergeRead }
];
