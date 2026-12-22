/* GET /api/screens/feedback?draftId=<id>
   Toast rules, the stopped-account banners, the changes waiting for keep or undo, and the confirm box of
   one draft (usecases/search/read-feedback.mjs). */

/** @import { Ctx } from "../../router.mjs" */
import { idSchema } from "../../../../src/contracts/index.mjs";
import { feedbackReadSchema } from "../../../../src/contracts/screens/api-search.mjs";
import { readFeedback } from "../../usecases/search/read-feedback.mjs";
import { signedInMember, screenRead } from "./_screen.mjs";

async function handler(/** @type {Ctx} */ ctx) {
  const memberId = await signedInMember(ctx);
  if (!memberId) return undefined;
  const draftId = ctx.query.get("draftId");
  if (draftId !== null && !idSchema.safeParse(draftId).success) ctx.fail("invalid", "draftId names a draft", "draftId");
  return screenRead(ctx, "feedback", feedbackReadSchema, await readFeedback({ db: ctx.db, memberId, draftId }));
}

export const routes = [{ method: "GET", path: "/api/screens/feedback", handler }];
