/* The page falls back to POST /api/v3/ai/read-search when `available` is false.
   A log line holds the route, an outcome code and counts: never the sentence, a keyword or a name. */

/** @import { Ctx } from "../../router.mjs" */
import { resolveCaller } from "../../identity/caller.mjs";
import { needSearch } from "./ai.mjs";
import { searchToFields } from "./_ai-search-fields.mjs";
import { z } from "zod";
import { bodyOf, objectOf } from "../_body.mjs";

export const SENTENCE_REQUIRED_GROUPS = 3;
/** The screen reads the number from the 400's message (screen.js readRun). */
export const WRITE_SENTENCE_MAX = 12000;
/** The time the step (write-keywords) may take (docs/CONSTANTS.md row 17). Tests shorten it. */
export const WRITE_SEARCH_TIMING = { timeoutMs: 40000 }; /* writer-wait W6: docs/CONSTANTS.md row 17 */
const LOG = "[app:v3-ai]";

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to use the AI");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

/** The body of write-search: the sentence, trimmed; 400 when it is not 1 to WRITE_SENTENCE_MAX characters after trim, with
    read-search's words. The message never quotes it. */
export const writeSearchBodySchema = z.preprocess(
  objectOf,
  z.object({
    sentence: z
      .string({ error: "sentence is required: a text of 1 to 1000 characters" })
      .refine(s => s.trim() !== "", { error: "sentence is required: a text of 1 to 1000 characters" })
      .refine(s => s.trim().length <= WRITE_SENTENCE_MAX, {
        error: `sentence is at most ${WRITE_SENTENCE_MAX} characters`
      })
      .transform(s => s.trim())
  })
);
/** @typedef {z.infer<typeof writeSearchBodySchema>} WriteSearchBody */

const off = (/** @type {string | null} */ reason) => ({ available: false, reason });

export const routes = [
  {
    method: "POST",
    path: "/api/v3/ai/write-search",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const { sentence } = await bodyOf(ctx, writeSearchBodySchema);
      const r = await needSearch(sentence, null, WRITE_SEARCH_TIMING.timeoutMs);
      if (r.reason) {
        console.error(`${LOG} req=${ctx.requestId} write-search: ${r.outcome} ms=${r.ms}`);
        return { ...off(r.reason), sample: false };
      }
      const fields = searchToFields(r.search, { required: SENTENCE_REQUIRED_GROUPS });
      const c = r.check;
      console.log(
        `${LOG} req=${ctx.requestId} write-search: ${r.outcome} fields=${Object.keys(fields).length} groups=${fields.key ? fields.key.groups.length : 0} ms=${r.ms} check=${c.outcome} dropped=${c.dropped} added=${c.added} ms=${c.ms}`
      );
      return {
        available: true,
        search: r.search,
        fields,
        notes: r.search ? r.search.notes : [],
        ms: r.ms,
        check: c,
        sample: r.sample
      };
    }
  }
];
