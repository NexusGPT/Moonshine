/* The four screen reads of Dashboard A "Flow". Thin: parse the query, call the use case.
   GET /api/screens/dash-a          ?scope=me|team|all
   GET /api/screens/dash-a-drill    ?scope=&figure=stage:<Stage>|kept|waiting|need:<id>
   GET /api/screens/dash-a-build    ?scope=&measure=&split=<need|member|stage|none>&chart=
   GET /api/screens/dash-a-review   ?scope=&session=<review id>&figure=<as the drill> */

/** @import { Ctx } from "../../router.mjs" */
import {
  dashAReadSchema,
  dashADrillReadSchema,
  dashABuildReadSchema,
  dashAReviewReadSchema,
  DASH_FIGURE_RE
} from "../../../../src/contracts/screens/api-dashboard.mjs";
import { readDashA } from "../../usecases/dashboard/read-dash-a.mjs";
import { readDashADrill } from "../../usecases/dashboard/read-dash-a-drill.mjs";
import { readDashABuild } from "../../usecases/dashboard/read-dash-a-build.mjs";
import { readDashAReview } from "../../usecases/dashboard/read-dash-a-review.mjs";
import { screenRoute } from "./_screen.mjs";

/**
 * @overload
 * @param {Ctx} ctx
 * @param {true} required
 * @returns {string}
 */
/**
 * @overload
 * @param {Ctx} ctx
 * @param {boolean} required
 * @returns {string | null}
 */
/** @param {Ctx} ctx @param {boolean} required */
function figureOf(ctx, required) {
  const figure = ctx.query.get("figure");
  if (figure === null && !required) return null;
  if (!figure || !DASH_FIGURE_RE.test(figure))
    ctx.fail("invalid", "figure must be stage:<Stage>, kept, waiting or need:<id>", "figure");
  return figure;
}

const pickOf = (/** @type {Ctx} */ ctx) => {
  const measure = ctx.query.get("measure");
  if (!measure) return null;
  const split = ctx.query.get("split");
  return {
    measure,
    split: split === null ? undefined : split === "none" ? null : split,
    chart: ctx.query.get("chart") ?? undefined
  };
};

export const routes = [
  screenRoute("dash-a", dashAReadSchema, a => readDashA(a)),
  screenRoute("dash-a-drill", dashADrillReadSchema, a => readDashADrill({ ...a, figure: figureOf(a.ctx, true) })),
  screenRoute("dash-a-build", dashABuildReadSchema, a => readDashABuild({ ...a, pick: pickOf(a.ctx) })),
  screenRoute("dash-a-review", dashAReviewReadSchema, a =>
    readDashAReview({ ...a, sessionId: a.ctx.query.get("session"), figure: figureOf(a.ctx, false) })
  )
];
