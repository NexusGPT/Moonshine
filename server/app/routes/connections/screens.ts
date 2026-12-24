/* The four screen reads of connected accounts (thin: identity, one use case, the envelope). */

import type { Ctx } from "../../router.ts";
import { PRODUCTS } from "../../../../src/contracts/index.ts";
import {
  connectionsReadSchema,
  connectSigninReadSchema,
  connectionsTeamReadSchema,
  connectionHistoryReadSchema
} from "../../../../src/contracts/screens/api-connections.ts";
import {
  readConnections,
  readConnectSignin,
  readConnectionsTeam,
  readConnectionHistory,
  signsInItself
} from "../../usecases/connections/index.ts";
import { deps, envOf } from "./_deps.ts";
import { requireMember, isoNow } from "./_http.ts";

/** The drawing's short account names (`&a=li|rec|ol`) and the product names. */
const SHORT: { [short: string]: string | undefined } = {
  li: "LinkedIn",
  rec: "LinkedIn Recruiter",
  ol: "Outlook",
  sn: "LinkedIn"
};
function productOf(ctx: Ctx, fallback: (typeof PRODUCTS)[number]) {
  const raw = ctx.query.get("product") ?? ctx.query.get("a");
  if (raw === null) return fallback;
  const asked = SHORT[raw] ?? raw;
  const product = PRODUCTS.find(p => p === asked);
  if (!product) ctx.fail("invalid", `Unknown account "${raw}"; known: ${PRODUCTS.join(", ")}`, "product");
  return product;
}

const envelope = (schema: import("zod").ZodType, screen: string, data: unknown) =>
  schema.parse({ screen, at: isoNow(deps.now()), data });

export const routes = [
  {
    method: "GET",
    path: "/api/screens/connections",
    handler: async (ctx: Ctx) => {
      const me = await requireMember(ctx);
      if (!me) return;
      const own = signsInItself(await deps.messaging());
      return envelope(
        connectionsReadSchema,
        "connections",
        await readConnections(ctx.db, { memberId: me.member.id, env: await envOf(ctx.db), own })
      );
    }
  },
  {
    method: "GET",
    path: "/api/screens/connect-signin",
    handler: async (ctx: Ctx) => {
      const me = await requireMember(ctx);
      if (!me) return;
      const product = productOf(ctx, "LinkedIn");
      const own = product === "LinkedIn" && signsInItself(await deps.messaging());
      return envelope(
        connectSigninReadSchema,
        "connect-signin",
        await readConnectSignin(ctx.db, { memberId: me.member.id, product, env: await envOf(ctx.db), own })
      );
    }
  },
  {
    method: "GET",
    path: "/api/screens/connections-team",
    handler: async (ctx: Ctx) => {
      const me = await requireMember(ctx);
      if (!me) return;
      const own = signsInItself(await deps.messaging());
      const data = await readConnectionsTeam(ctx.db, {
        memberId: me.member.id,
        teamId: me.team?.id ?? null,
        env: await envOf(ctx.db),
        own
      });
      return envelope(connectionsTeamReadSchema, "connections-team", data);
    }
  },
  {
    method: "GET",
    path: "/api/screens/connection-history",
    handler: async (ctx: Ctx) => {
      const me = await requireMember(ctx);
      if (!me) return;
      const connectionId = ctx.query.get("connection");
      const product = productOf(ctx, "LinkedIn Recruiter");
      const data = await readConnectionHistory(ctx.db, {
        memberId: me.member.id,
        teamId: me.team?.id ?? null,
        connectionId,
        product,
        now: deps.now()
      });
      if (!data) return ctx.fail("not-found", "No such account in your team", "connection");
      return envelope(connectionHistoryReadSchema, "connection-history", data);
    }
  }
];
