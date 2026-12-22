/* The typing suggestions of the Search start box: the core asks the typing-suggestions connector the settings name
   (moonshine.settings.yaml, connectors: typing-suggestions: <name>; contract server/connectors/contracts/typing-suggestions.mjs,
   guide docs/connectors/typing-suggestions.md). This file names no service: each one lives in connectors/typing-suggestions/<name>/.

   POST /api/v3/autocomplete
   body { text, identified?, session?, language? }
        text: the sentence as typed so far (1 to 500 characters); identified, session, language: what the previous answer of the
        same typing returned, and the browser's language, passed on to the connector.
   200  { source, live: true, available: true, fields: [ { field, type, text, unsure } ], identified: [ { type, value } ], session }
        when the connector reads sentences (its optional function readSentence()): field is one of the six fields of the box or
        null, text is a part of the sent sentence (the page marks it), unsure when the service asks to confirm it.
   200  { source, live: false, fields: [], identified: [] } when the connector reads no sentence ("off", the default): the page's
        own reader lights the fields (public/app/ui/screen.js `read`); no "did not answer" line.
   200  { source, live: false, available: false, reason, fields: [] } when the connector is not connected (no key): no call is
        made, and the page keeps its own reading.
   503  `unavailable` for a failure of the service: no answer in time or a refusal. The page then reads the sentence on the computer.

   POST /api/v3/autocomplete/suggest
   body { field, text } -> 200 { suggestions: [up to ten words] }: the connector's suggest() (the contract's function).
   400 `invalid` for a wrong input; 503 `unavailable` for a failure of the service.

   A POST: a call may start a paid outside call. Who may call: signed-in people, as the people search. No key reaches this
   file, an answer or the browser: the connector keeps it. The connector's own words are logged; a person reads ours. */

/** @import { Ctx } from "../../router.mjs" */
import { z } from "zod";
import { resolveCaller } from "../../identity/caller.mjs";
import { bodyOf, objectOf } from "../_body.mjs";
import { faultOf } from "../../db/database.mjs";
import { loadSettings } from "../../../settings/load.mjs";
import { currentConnectors } from "../../../connectors/registry.mjs";

const KIND = "typing-suggestions";
const TEXT_MAX = 500;
const LOG = "[app:v3-autocomplete]";

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read a search sentence");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
}

const connectorOf = async () => (await currentConnectors(loadSettings()))[KIND];

const SENTENCE = "give the typed sentence as text";
const LONG = `the sentence is longer than ${TEXT_MAX} characters`;
/** The body of a sentence: its text with each run of spaces made one, trimmed (1 to TEXT_MAX characters); what the previous
    answer returned (identified, session) and the browser's language pass on when they have their type, and are left out otherwise. */
export const sentenceBodySchema = z.preprocess(
  objectOf,
  z.looseObject({
    text: z
      .string({ error: SENTENCE })
      .transform(t => t.replace(/\s+/g, " ").trim())
      .pipe(z.string().min(1, { error: SENTENCE }).max(TEXT_MAX, { error: LONG })),
    identified: z.array(z.unknown()).catch([]),
    session: z.string().optional().catch(undefined),
    language: z.string().optional().catch(undefined)
  })
);
/** @typedef {z.infer<typeof sentenceBodySchema>} SentenceBody */
const FIELD = "name the field being typed";
const TEXT = `give the typed text as text, up to ${TEXT_MAX} characters`;
/** The body of a suggestion: the field being typed (trimmed, 1 to 40 characters) and its text (up to TEXT_MAX characters). */
export const suggestBodySchema = z.preprocess(
  objectOf,
  z.looseObject({
    field: z
      .string({ error: FIELD })
      .trim()
      .pipe(z.string().min(1, { error: FIELD }).max(40, { error: FIELD })),
    text: z.string({ error: TEXT }).max(TEXT_MAX, { error: TEXT })
  })
);
/** @typedef {z.infer<typeof suggestBodySchema>} SuggestBody */

/** A connector's failure -> the route's own words (its message goes to the log only). */
function failed(/** @type {Ctx} */ ctx, /** @type {unknown} */ e, /** @type {string} */ what) {
  const f = faultOf(e);
  if (f.name === "ApiError") throw e;
  if (f.code === "invalid") ctx.fail("invalid", `the typing suggestions refused the input: ${what}`);
  console.error(`${LOG} req=${ctx.requestId} ${f.code ?? "error"}: ${f.message ?? e}`);
  ctx.fail(
    "unavailable",
    `the typing suggestions could not ${what} (${f.code === "refused" ? "the service refused the key" : f.code === "rate-limited" ? "the service asks to wait" : "the service did not answer"}): the box reads the sentence on this computer`
  );
}

export const routes = [
  {
    method: "POST",
    path: "/api/v3/autocomplete",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const b = await bodyOf(ctx, sentenceBodySchema);
      const { name, connector } = await connectorOf();
      if (!("readSentence" in connector) || typeof connector.readSentence !== "function")
        return { source: name, live: false, fields: [], identified: [] };
      let r;
      try {
        r = await connector.readSentence({
          text: b.text,
          identified: b.identified,
          ...(b.session === undefined ? {} : { session: b.session }),
          ...(b.language === undefined ? {} : { language: b.language })
        });
      } catch (e) {
        if (faultOf(e).code === "not-connected")
          return { source: name, live: false, available: false, reason: faultOf(e).message, fields: [] };
        failed(ctx, e, "read the sentence");
      }
      return {
        source: r?.source ?? name,
        live: true,
        available: true,
        fields: Array.isArray(r?.fields) ? r.fields : [],
        identified: Array.isArray(r?.identified) ? r.identified : [],
        session: r?.session
      };
    }
  },
  {
    method: "POST",
    path: "/api/v3/autocomplete/suggest",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const { field, text } = await bodyOf(ctx, suggestBodySchema);
      const { connector } = await connectorOf();
      try {
        const r = await connector.suggest({ field, text });
        return {
          suggestions: Array.isArray(r?.suggestions)
            ? r.suggestions.filter(s => typeof s === "string" && s).slice(0, 10)
            : []
        };
      } catch (e) {
        failed(ctx, e, "suggest words");
      }
    }
  }
];
