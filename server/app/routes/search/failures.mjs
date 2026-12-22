/* GET /api/screens/failures?path=<broken link>&needId=<locked need>
   The six failure cards, quick links, the closest need to a broken link, the locked need and its
   access request (usecases/search/read-failures.mjs). */

/** @import { Ctx } from "../../router.mjs" */
import { idSchema } from "../../../../src/contracts/index.mjs";
import { failuresReadSchema } from "../../../../src/contracts/screens/api-search.mjs";
import { readFailures } from "../../usecases/search/read-failures.mjs";
import { signedInMember, screenRead } from "./_screen.mjs";

export const MAX_PATH = 500;

async function handler(/** @type {Ctx} */ ctx) {
  const memberId = await signedInMember(ctx);
  if (!memberId) return undefined;
  const path = ctx.query.get("path");
  if (path !== null && path.length > MAX_PATH) ctx.fail("invalid", `path holds at most ${MAX_PATH} characters`, "path");
  const needId = ctx.query.get("needId");
  if (needId !== null && !idSchema.safeParse(needId).success) ctx.fail("invalid", "needId names a need", "needId");
  return screenRead(ctx, "failures", failuresReadSchema, await readFailures({ db: ctx.db, memberId, path, needId }));
}

export const routes = [{ method: "GET", path: "/api/screens/failures", handler }];
