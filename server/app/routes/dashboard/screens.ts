/* The four screen reads of Dashboard A "Flow". Thin: parse the query, call the use case.
   GET /api/screens/dash-a          ?scope=me|team|all
   GET /api/screens/dash-a-drill    ?scope=&figure=stage:<Stage>|kept|waiting|need:<id>
   GET /api/screens/dash-a-build    ?scope=&measure=&split=<need|member|stage|none>&chart=
   GET /api/screens/dash-a-review   ?scope=&session=<review id>&figure=<as the drill> */

import type { Ctx } from "../../router.ts";
import {
  dashAReadSchema,
  dashADrillReadSchema,
  dashABuildReadSchema,
  dashAReviewReadSchema,
  DASH_FIGURE_RE
} from "../../../../src/contracts/screens/api-dashboard.ts";
import { readDashA } from "../../usecases/dashboard/read-dash-a.ts";
import { readDashADrill } from "../../usecases/dashboard/read-dash-a-drill.ts";
import { readDashABuild } from "../../usecases/dashboard/read-dash-a-build.ts";
import { readDashAReview } from "../../usecases/dashboard/read-dash-a-review.ts";
import { screenRoute } from "./_screen.ts";

function figureOf(ctx: Ctx, required: true): string;
function figureOf(ctx: Ctx, required: boolean): string | null;
function figureOf(ctx: Ctx, required: boolean) {
  const figure = ctx.query.get("figure");
  if (figure === null && !required) return null;
  if (!figure || !DASH_FIGURE_RE.test(figure))
    ctx.fail("invalid", "figure must be stage:<Stage>, kept, waiting or need:<id>", "figure");
  return figure;
}

const pickOf = (ctx: Ctx) => {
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
