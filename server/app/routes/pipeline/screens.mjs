/* The five screen reads of the pipeline part. Thin: parse the query, call the use case.
   GET /api/screens/pipeline         ?scope=me|team|all &needId=
   GET /api/screens/pipeline-list    ?scope= &needId= &filter=stuck
   GET /api/screens/weekly-review    ?scope= &session=<review session id>
   GET /api/screens/candidate-crm  ?personId= &needId=   (both required)
   GET /api/screens/home */

/** @import { Ctx } from "../../router.mjs" */
import {
  pipelineReadSchema,
  pipelineListReadSchema,
  weeklyReviewReadSchema,
  candidateCrmReadSchema,
  homeReadSchema
} from "../../../../src/contracts/screens/api-pipeline.mjs";
import { readPipeline } from "../../usecases/pipeline/read-pipeline.mjs";
import { readPipelineList } from "../../usecases/pipeline/read-pipeline-list.mjs";
import { readWeeklyReview } from "../../usecases/pipeline/read-weekly-review.mjs";
import { readCandidateCrm } from "../../usecases/pipeline/read-candidate-crm.mjs";
import { readHome } from "../../usecases/pipeline/read-home.mjs";
import { screenRoute, scopeOf } from "./_screen.mjs";

const required = (/** @type {Ctx} */ ctx, /** @type {string} */ name) => {
  const v = ctx.query.get(name);
  if (!v) ctx.fail("invalid", `${name} is required`, name);
  return v;
};

const filterOf = (/** @type {Ctx} */ ctx) => {
  const f = ctx.query.get("filter");
  if (f !== null && f !== "stuck") ctx.fail("invalid", "filter must be stuck", "filter");
  return f;
};

export const routes = [
  screenRoute("pipeline", pipelineReadSchema, a =>
    readPipeline({ ...a, scope: scopeOf(a.ctx, a.me), needId: a.ctx.query.get("needId") })
  ),
  screenRoute("pipeline-list", pipelineListReadSchema, a =>
    readPipelineList({ ...a, scope: scopeOf(a.ctx, a.me), needId: a.ctx.query.get("needId"), filter: filterOf(a.ctx) })
  ),
  screenRoute("weekly-review", weeklyReviewReadSchema, a =>
    readWeeklyReview({ ...a, scope: scopeOf(a.ctx, a.me), sessionId: a.ctx.query.get("session") })
  ),
  screenRoute("candidate-crm", candidateCrmReadSchema, a =>
    readCandidateCrm({ ...a, personId: required(a.ctx, "personId"), needId: required(a.ctx, "needId") })
  ),
  screenRoute("home", homeReadSchema, a => readHome(a))
];
