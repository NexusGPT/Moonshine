/* Screen reads of the People list and the candidate record: GET /api/screens/<id>. Thin: who calls,
   parse the query, one use case (ONE SQL statement), check the answer against the contract, send it.

   people, people-views          ?needId=<id> (absent: the caller's latest open need)
   people-board                  ?needId= &group=status|stage (default status)
   people-split                  ?needId= &personId= (absent: the best scored person)
   peek, candidate, candidate-experience, candidate-activity, candidate-notes   ?personId=<id> (required) &needId= */

/** @import { Ctx } from "../../router.mjs" */
import { requireRole } from "../../identity/index.mjs";
import { ERROR_STATUS } from "../../../../src/contracts/index.mjs";
import {
  peopleReadSchema,
  peopleBoardReadSchema,
  peopleSplitReadSchema,
  peopleViewsReadSchema,
  peekReadSchema,
  candidateReadSchema,
  candidateExperienceReadSchema,
  candidateActivityReadSchema,
  candidateNotesReadSchema,
  BOARD_GROUPS
} from "../../../../src/contracts/screens/api-people.mjs";
import { readPeople } from "../../usecases/people/read-people.mjs";
import { readPeopleBoard } from "../../usecases/people/read-people-board.mjs";
import { readPeopleViews } from "../../usecases/people/read-people-views.mjs";
import { readCandidate, readPeek, readPeopleSplit } from "../../usecases/people/read-candidate.mjs";
import {
  readCandidateExperience,
  readCandidateActivity,
  readCandidateNotes
} from "../../usecases/people/read-candidate-tabs.mjs";
import { PeopleRefusal } from "../../usecases/people/refusal.mjs";

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const text = (/** @type {Ctx} */ ctx, /** @type {string} */ key) => (ctx.query.get(key) ?? "").trim() || null;

/** @param {string} id @param {import("zod").ZodType} schema
    @param {(ctx: Ctx, args: { memberId: string, needId: string | null, personId: string | null }) => unknown} read @param {{ needsPerson?: boolean }} [options] */
function screen(id, schema, read, { needsPerson = false } = {}) {
  return {
    method: "GET",
    path: `/api/screens/${id}`,
    async handler(/** @type {Ctx} */ ctx) {
      const me = await requireRole(ctx, "member");
      if (!me) return;
      const personId = text(ctx, "personId");
      if (needsPerson && !personId) ctx.fail("invalid", "personId is required", "personId");
      let data;
      try {
        data = await read(ctx, { memberId: me.member.id, needId: text(ctx, "needId"), personId });
      } catch (e) {
        if (!(e instanceof PeopleRefusal)) throw e;
        ctx.json(ERROR_STATUS[e.code], { error: { code: e.code, message: e.message, field: e.field } });
        return;
      }
      const envelope = { screen: id, at: nowIso(), data };
      const r = schema.safeParse(envelope);
      if (!r.success) {
        console.error(`[people] ${id} answer outside its contract: ${JSON.stringify(r.error.issues.slice(0, 3))}`);
        ctx.fail("internal", `the ${id} read is outside its contract`);
      }
      return r.data;
    }
  };
}

function boardGroup(/** @type {Ctx} */ ctx) {
  const asked = text(ctx, "group") ?? "status";
  const group = BOARD_GROUPS.find(g => g === asked);
  if (!group) ctx.fail("invalid", `group must be one of ${BOARD_GROUPS.join(", ")}`, "group");
  return group;
}

export const routes = [
  screen("people", peopleReadSchema, (/** @type {Ctx} */ ctx, a) => readPeople(ctx.db, a)),
  screen("people-board", peopleBoardReadSchema, (/** @type {Ctx} */ ctx, a) =>
    readPeopleBoard(ctx.db, { ...a, group: boardGroup(ctx) })
  ),
  screen("people-split", peopleSplitReadSchema, (/** @type {Ctx} */ ctx, a) => readPeopleSplit(ctx.db, a)),
  screen("people-views", peopleViewsReadSchema, (/** @type {Ctx} */ ctx, a) => readPeopleViews(ctx.db, a)),
  screen("peek", peekReadSchema, (/** @type {Ctx} */ ctx, a) => readPeek(ctx.db, a), { needsPerson: true }),
  screen("candidate", candidateReadSchema, (/** @type {Ctx} */ ctx, a) => readCandidate(ctx.db, a), {
    needsPerson: true
  }),
  screen(
    "candidate-experience",
    candidateExperienceReadSchema,
    (/** @type {Ctx} */ ctx, a) => readCandidateExperience(ctx.db, a),
    {
      needsPerson: true
    }
  ),
  screen(
    "candidate-activity",
    candidateActivityReadSchema,
    (/** @type {Ctx} */ ctx, a) => readCandidateActivity(ctx.db, a),
    {
      needsPerson: true
    }
  ),
  screen("candidate-notes", candidateNotesReadSchema, (/** @type {Ctx} */ ctx, a) => readCandidateNotes(ctx.db, a), {
    needsPerson: true
  })
];
