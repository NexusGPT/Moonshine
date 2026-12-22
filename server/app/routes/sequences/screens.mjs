/* Screen reads of the sequences part: sequences, sequence, sequence-people, followups. Thin: who is calling
   (no statement for a group member), the ONE-statement read, the payload checked against its schema.
   No member row or no team in force → 403; a sequence that is not the caller's → 404. */

/** @import { Ctx } from "../../router.mjs" */
import {
  readSequences,
  readSequence,
  readSequencePeople,
  readFollowups,
  SAY
} from "../../usecases/sequences/index.mjs";
import {
  sequencesReadSchema,
  sequenceReadSchema,
  sequencePeopleReadSchema,
  followupsReadSchema
} from "../../../../src/contracts/screens/api-sequences.mjs";
import { screenCaller, envelope } from "./_http.mjs";

const sequenceId = (/** @type {Ctx} */ ctx) => ctx.query.get("id") || ctx.fail("invalid", SAY.noSequence, "id");

/** A page read: null (no member row) or a person with no team in force → 403 first sign-in. */
const page = (/** @type {Ctx} */ ctx, /** @type {{ teamId: unknown, payload: unknown } | null | undefined} */ read) =>
  read && read.teamId !== null ? read.payload : ctx.fail("forbidden", SAY.firstSignIn);

export const routes = [
  {
    method: "GET",
    path: "/api/screens/sequences",
    handler: async (/** @type {Ctx} */ ctx) => {
      const userId = await screenCaller(ctx);
      if (!userId) return undefined;
      return envelope(
        ctx,
        "sequences",
        sequencesReadSchema,
        page(ctx, await readSequences(ctx.db, { userId, now: new Date() }))
      );
    }
  },
  {
    method: "GET",
    path: "/api/screens/sequence",
    handler: async (/** @type {Ctx} */ ctx) => {
      const userId = await screenCaller(ctx);
      if (!userId) return undefined;
      const data = await readSequence(ctx.db, { userId, sequenceId: sequenceId(ctx) });
      return envelope(ctx, "sequence", sequenceReadSchema, data ?? ctx.fail("not-found", SAY.notYours, "id"));
    }
  },
  {
    method: "GET",
    path: "/api/screens/sequence-people",
    handler: async (/** @type {Ctx} */ ctx) => {
      const userId = await screenCaller(ctx);
      if (!userId) return undefined;
      const data = await readSequencePeople(ctx.db, { userId, sequenceId: sequenceId(ctx), now: new Date() });
      return envelope(
        ctx,
        "sequence-people",
        sequencePeopleReadSchema,
        data ?? ctx.fail("not-found", SAY.notYours, "id")
      );
    }
  },
  {
    method: "GET",
    path: "/api/screens/followups",
    handler: async (/** @type {Ctx} */ ctx) => {
      const userId = await screenCaller(ctx);
      if (!userId) return undefined;
      return envelope(
        ctx,
        "followups",
        followupsReadSchema,
        page(ctx, await readFollowups(ctx.db, { userId, now: new Date() }))
      );
    }
  }
];
