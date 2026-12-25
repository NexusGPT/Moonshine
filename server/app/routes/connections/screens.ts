/* The screen read of a member's own account (thin: identity, one use case, the envelope). */

import type { Ctx } from "../../router.ts";
import { PRODUCTS } from "../../../../src/contracts/index.ts";
import { connectSigninReadSchema } from "../../../../src/contracts/screens/api-connections.ts";
import { readConnectSignin, signsInItself } from "../../usecases/connections/index.ts";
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
    path: "/api/screens/connect-signin",
    handler: async (ctx: Ctx) => {
      const me = await requireMember(ctx);
      if (!me) return;
      const product = productOf(ctx, "LinkedIn");
      const messaging = product === "LinkedIn" ? await deps.messaging() : null;
      const own = signsInItself(messaging);
      return envelope(
        connectSigninReadSchema,
        "connect-signin",
        await readConnectSignin(ctx.db, {
          memberId: me.member.id,
          product,
          env: await envOf(ctx.db),
          own,
          restsUntil: messaging?.restsUntil
        })
      );
    }
  }
];
