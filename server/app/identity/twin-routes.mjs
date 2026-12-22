/* The three test-twin routes (docs/CONTRACT.md "Test twin"), registered with twin: true, so
   without APP_TWIN=1 the router answers 404 for them. With APP_TWIN=1 on a request that
   came through the edge (x-vibe-auth-via present), each answers 404 as if absent.

   createTwinRoutes({ importSeed }) takes the seed module loader by injection (tests pass a fake);
   the route file passes the real lazy import of server/app/seed/index.mjs. */

/** @import { Ctx } from "../router.mjs" */
/** @import { Database } from "../db/database.mjs" */
import {
  twinSignInRequestSchema,
  twinSignInResponseSchema,
  twinResetRequestSchema,
  twinResetResponseSchema
} from "../../../src/contracts/index.mjs";
import { ApiError } from "../router.mjs";
import { faultOf } from "../db/database.mjs";
import { TWIN_PATHS, ACCESS_MEMBER, ACCESS_NO_ACCESS, SEED_MODULE } from "./constants.mjs";
import { twinOnHostedBuild } from "./caller.mjs";
import { loadTwinIdentities, findTwinIdentity } from "./twin-identities.mjs";
import { twinSessionCookie } from "./twin-session.mjs";
import { readPersonByIdentity } from "./person-query.mjs";

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** @param {Ctx} ctx @param {import("zod").ZodType} schema @param {unknown} body */
function parseBody(ctx, schema, body) {
  const r = schema.safeParse(body);
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  ctx.fail("invalid", issue.message, issue.path.length ? issue.path.join(".") : null);
}

/** Answers 404 exactly like an unregistered route when the test switch is on a hosted build. */
function guard(/** @type {Ctx} */ ctx) {
  if (twinOnHostedBuild(ctx)) {
    console.error(`[identity] req=${ctx.requestId} twin route hidden: request came through the edge`);
    ctx.fail("not-found", `no route for ${ctx.req.method} ${ctx.url.pathname}`);
  }
}

/** The real loader: a lazy import, so a missing seed part answers 503 instead of failing the boot. */
export const importSeedModule = () => import(new URL(SEED_MODULE, import.meta.url).href);

/** @param {{ importSeed: () => Promise<{ loadState?: (name: string, deps: { db: Database }) => unknown }> }} deps */
export function createTwinRoutes({ importSeed }) {
  async function identities(/** @type {Ctx} */ ctx) {
    guard(ctx);
    return loadTwinIdentities();
  }

  async function signIn(/** @type {Ctx} */ ctx) {
    guard(ctx);
    const { identity } = parseBody(ctx, twinSignInRequestSchema, await ctx.readJson());
    const person = await findTwinIdentity(identity);
    if (!person) ctx.fail("invalid", `no test identity ${JSON.stringify(identity)} in the fixture`, "identity");
    let memberId = null;
    if (person.inGroup) {
      const { member } = await readPersonByIdentity(ctx.db, person.id);
      if (!member)
        ctx.fail(
          "not-found",
          `no member row with Nexus identity ${person.id}: load a state with POST ${TWIN_PATHS.reset} first`,
          "identity"
        );
      memberId = member.id;
    }
    const body = twinSignInResponseSchema.parse({
      identity: person.id,
      access: person.inGroup ? ACCESS_MEMBER : ACCESS_NO_ACCESS,
      memberId
    });
    ctx.res.setHeader("set-cookie", twinSessionCookie(person.id));
    return body;
  }

  async function reset(/** @type {Ctx} */ ctx) {
    guard(ctx);
    const { state } = parseBody(ctx, twinResetRequestSchema, await ctx.readJson());
    let mod;
    try {
      mod = await importSeed();
    } catch (e) {
      console.error(
        `[identity] req=${ctx.requestId} seed module not loaded: ${faultOf(e).code ?? "-"} ${faultOf(e).message}`
      );
      throw new ApiError(
        "unavailable",
        `the seed part cannot be loaded (server/app/seed/index.mjs): ${faultOf(e).message}`
      );
    }
    if (typeof mod?.loadState !== "function") {
      throw new ApiError("unavailable", "the seed part exports no loadState function (server/app/seed/index.mjs)");
    }
    await mod.loadState(state, { db: ctx.db });
    return twinResetResponseSchema.parse({ state, at: nowIso() });
  }

  return [
    { method: "GET", path: TWIN_PATHS.identities, handler: identities, twin: true },
    { method: "POST", path: TWIN_PATHS.signIn, handler: signIn, twin: true },
    { method: "POST", path: TWIN_PATHS.reset, handler: reset, twin: true }
  ];
}
