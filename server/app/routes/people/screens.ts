/* Screen reads of the People list and the candidate record: GET /api/screens/<id>. Thin: who calls,
   parse the query, one use case (ONE SQL statement), check the answer against the contract, send it.

   people, people-views          ?needId=<id> (absent: the caller's latest open need)
   people-board                  ?needId= &group=status|stage (default status)
   people-split                  ?needId= &personId= (absent: the best scored person)
   peek, candidate, candidate-experience, candidate-activity, candidate-notes   ?personId=<id> (required) &needId= */

import type { Ctx } from "../../router.ts";
import { requireRole } from "../../identity/index.ts";
import { ERROR_STATUS } from "../../../../src/contracts/index.ts";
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
} from "../../../../src/contracts/screens/api-people.ts";
import { readPeople } from "../../usecases/people/read-people.ts";
import { readPeopleBoard } from "../../usecases/people/read-people-board.ts";
import { readPeopleViews } from "../../usecases/people/read-people-views.ts";
import { readCandidate, readPeek, readPeopleSplit } from "../../usecases/people/read-candidate.ts";
import {
  readCandidateExperience,
  readCandidateActivity,
  readCandidateNotes
} from "../../usecases/people/read-candidate-tabs.ts";
import { PeopleRefusal } from "../../usecases/people/refusal.ts";

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const text = (ctx: Ctx, key: string) => (ctx.query.get(key) ?? "").trim() || null;

function screen(
  id: string,
  schema: import("zod").ZodType,
  read: (ctx: Ctx, args: { memberId: string; needId: string | null; personId: string | null }) => unknown,
  { needsPerson = false }: { needsPerson?: boolean } = {}
) {
  return {
    method: "GET",
    path: `/api/screens/${id}`,
    async handler(ctx: Ctx) {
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

function boardGroup(ctx: Ctx) {
  const asked = text(ctx, "group") ?? "status";
  const group = BOARD_GROUPS.find(g => g === asked);
  if (!group) ctx.fail("invalid", `group must be one of ${BOARD_GROUPS.join(", ")}`, "group");
  return group;
}

export const routes = [
  screen("people", peopleReadSchema, (ctx: Ctx, a) => readPeople(ctx.db, a)),
  screen("people-board", peopleBoardReadSchema, (ctx: Ctx, a) =>
    readPeopleBoard(ctx.db, { ...a, group: boardGroup(ctx) })
  ),
  screen("people-split", peopleSplitReadSchema, (ctx: Ctx, a) => readPeopleSplit(ctx.db, a)),
  screen("people-views", peopleViewsReadSchema, (ctx: Ctx, a) => readPeopleViews(ctx.db, a)),
  screen("peek", peekReadSchema, (ctx: Ctx, a) => readPeek(ctx.db, a), { needsPerson: true }),
  screen("candidate", candidateReadSchema, (ctx: Ctx, a) => readCandidate(ctx.db, a), {
    needsPerson: true
  }),
  screen("candidate-experience", candidateExperienceReadSchema, (ctx: Ctx, a) => readCandidateExperience(ctx.db, a), {
    needsPerson: true
  }),
  screen("candidate-activity", candidateActivityReadSchema, (ctx: Ctx, a) => readCandidateActivity(ctx.db, a), {
    needsPerson: true
  }),
  screen("candidate-notes", candidateNotesReadSchema, (ctx: Ctx, a) => readCandidateNotes(ctx.db, a), {
    needsPerson: true
  })
];
