/* Screen reads of the need part: GET /api/screens/<id> for need, need-criteria, needs, need-page, client.
   Query: need ?clientId= (optional) · need-criteria and need-page ?needId= (absent: the latest open need the caller may see, own first, as People picks it) · needs ?scope=me|team|all (default team)
   · client ?clientId=. Each read: the identity statement, then ONE statement for the data. */

import type { Ctx } from "../../router.ts";
import { screen } from "./_http.ts";
import {
  needReadSchema,
  needCriteriaReadSchema,
  needsReadSchema,
  needPageReadSchema,
  clientReadSchema,
  NEEDS_SCOPES
} from "../../../../src/contracts/screens/api-need.ts";
import { readNeedScreen } from "../../usecases/need/read-need-screen.ts";
import { readNeedCriteriaScreen } from "../../usecases/need/read-need-criteria-screen.ts";
import { readNeedsScreen } from "../../usecases/need/read-needs-screen.ts";
import { readNeedPageScreen } from "../../usecases/need/read-need-page-screen.ts";
import { readClientScreen } from "../../usecases/need/read-client-screen.ts";

function requiredId(ctx: Ctx, name: string) {
  const value = (ctx.query.get(name) ?? "").trim();
  if (!value) ctx.fail("invalid", `${name}: the screen needs the query parameter ${name}`, name);
  return value;
}
const found = (ctx: Ctx, data: unknown, what: string, id: string | null, field: string) =>
  data ?? ctx.fail("not-found", `no ${what} has the id "${id}"`, field);
const optionalId = (ctx: Ctx, name: string) => (ctx.query.get(name) ?? "").trim() || null;
/** Absent needId: the latest open need the caller may see (own first); none -> not-found, field needId. */
const needFound = (ctx: Ctx, data: unknown, needId: string | null) =>
  needId === null
    ? (data ?? ctx.fail("not-found", "you have no open need", "needId"))
    : found(ctx, data, "need", needId, "needId");

export const routes = [
  {
    method: "GET",
    path: "/api/screens/need",
    handler: screen("need", needReadSchema, (ctx: Ctx, memberId) =>
      readNeedScreen({ db: ctx.db, memberId, clientId: (ctx.query.get("clientId") ?? "").trim() || null })
    )
  },
  {
    method: "GET",
    path: "/api/screens/need-criteria",
    handler: screen("need-criteria", needCriteriaReadSchema, async (ctx: Ctx, memberId) => {
      const needId = optionalId(ctx, "needId");
      return needFound(ctx, await readNeedCriteriaScreen({ db: ctx.db, needId, memberId }), needId);
    })
  },
  {
    method: "GET",
    path: "/api/screens/needs",
    handler: screen("needs", needsReadSchema, (ctx: Ctx, memberId) => {
      const asked = ctx.query.get("scope") ?? "team";
      const scope = NEEDS_SCOPES.find(s => s === asked);
      if (!scope) ctx.fail("invalid", `scope: one of ${NEEDS_SCOPES.join(", ")}`, "scope");
      return readNeedsScreen({ db: ctx.db, memberId, scope });
    })
  },
  {
    method: "GET",
    path: "/api/screens/need-page",
    handler: screen("need-page", needPageReadSchema, async (ctx: Ctx, memberId) => {
      const needId = optionalId(ctx, "needId");
      return needFound(ctx, await readNeedPageScreen({ db: ctx.db, needId, memberId }), needId);
    })
  },
  {
    method: "GET",
    path: "/api/screens/client",
    handler: screen("client", clientReadSchema, async (ctx: Ctx) => {
      const clientId = requiredId(ctx, "clientId");
      return found(ctx, await readClientScreen({ db: ctx.db, clientId }), "client", clientId, "clientId");
    })
  }
];
