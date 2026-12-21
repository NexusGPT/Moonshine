/* The body helpers of the routes (server/app/routes/_body.mjs): bodyOf turns a schema's first issue into `invalid`
   with its message and field; objectOf reads a missing body as {}. Then each route's body schema refuses what the
   route's hand check refused before it (AGENTS.md rule 7), in the same words and on the same field: the tables hold
   the old refusals, read through bodyOf as the routes read them (parseWith for the CRM copy's reads, whose gates log
   the field). */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { bodyOf, objectOf } from "./_body.mjs";
import { parseWith, Invalid } from "../crm-copy/read/common.mjs";
import { readSearchBodySchema } from "./v3/ai-read-search.mjs";
import { writeSearchBodySchema } from "./v3/ai-write-search.mjs";
import { writeFormulaBodySchema } from "./v3/ai-write-formula.mjs";
import { judgeBodySchema } from "./v3/ai-judge.mjs";
import { reasonsBodySchema } from "./v3/_ai-reasons-body.mjs";
import { inboxBodySchema } from "./v3/ai-inbox.mjs";
import { readNeedBodySchema, scorePersonBodySchema, writeMessageBodySchema } from "./v3/ai.mjs";
import { keyBodySchema, defaultBodySchema } from "./v3/connections.mjs";
import { signInReportSchema, statusReportSchema } from "./connections/callbacks.mjs";
import { crmWriteBodySchema } from "./v3/crm-write.mjs";
import { peopleReadBodySchema } from "./v3/crm.mjs";
import { fileTextBodySchema } from "./v3/crm-copy.mjs";
import { matchBodySchema } from "./v3/copy-match.mjs";
import { checkBodySchema, listBodySchema, decideBodySchema } from "../crm-copy/doubles.mjs";
import { peopleBodySchema, openRequestsBodySchema } from "../crm-copy/read/requests.mjs";
import { similarEstimateBodySchema, similarRunBodySchema } from "./v3/similar.mjs";
import * as run from "./v3/_people-search-bodies.mjs";
import { personFullBodySchema } from "./v3/person-full.mjs";
import { sentenceBodySchema, suggestBodySchema } from "./v3/autocomplete.mjs";
import { stateBodySchema } from "./v3/state.mjs";
import { clockBodySchema } from "./test-hooks/hooks.mjs";

class Refused extends Error {
  /** @param {string} code @param {string} message @param {string | null | undefined} field */
  constructor(code, message, field) {
    super(message);
    this.code = code;
    this.field = field;
  }
}
/** A route's ctx for a body: fail throws Refused. @param {unknown} body */
const ctxOf = body => ({
  readJson: async () => body,
  /** @param {string} code @param {string} message @param {string | null} [field] @returns {never} */
  fail: (code, message, field) => {
    throw new Refused(code, message, field);
  }
});
/** The refusal bodyOf gives a body: [code, message, field], or null when the schema takes it.
    @param {import("zod").ZodType} schema @param {unknown} body */
const refusal = async (schema, body) => {
  try {
    await bodyOf(ctxOf(body), schema);
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    return [e.code, e.message, e.field];
  }
  return null;
};
/** The refusal parseWith gives a body: [message, field], or null. @param {import("zod").ZodType} schema @param {unknown} body */
function copyRefusal(schema, body) {
  try {
    parseWith(schema, body);
    return null;
  } catch (e) {
    if (!(e instanceof Invalid)) throw e;
    return [e.message, e.field];
  }
}

test("bodyOf answers the parsed body, or fails invalid with the schema's message and the field it names", async () => {
  const S = z.object({ name: z.string({ error: "name is a text" }) });
  assert.deepEqual(await bodyOf(ctxOf({ name: "Ada" }), S), { name: "Ada" });
  assert.deepEqual(await refusal(S, { name: 7 }), ["invalid", "name is a text", "name"]);
  const N = z.object({
    need: z.object({ title: z.string({ error: "a title" }), list: z.array(z.string({ error: "a text" })) })
  });
  assert.deepEqual(await refusal(N, { need: { title: 1, list: [] } }), ["invalid", "a title", "need.title"]);
  assert.deepEqual(
    await refusal(N, { need: { title: "t", list: ["a", 2] } }),
    ["invalid", "a text", "need.list"],
    "the field stops at the list"
  );
  const K = z.strictObject({ key: z.string().optional() }, { error: "send the key alone" });
  assert.deepEqual(
    await refusal(K, { key: "k", url: "x", at: 1 }),
    ["invalid", "send the key alone", "url"],
    "an unknown key names itself"
  );
});

test("objectOf reads a body that is not an object as an empty object", () => {
  for (const raw of [null, undefined, [], "text", 3]) assert.deepEqual(objectOf(raw), {});
  assert.deepEqual(objectOf({ a: 1 }), { a: 1 });
});

const SENTENCE = "sentence is required: a text of 1 to 1000 characters";
const SEEDS = "give 1 to 5 seeds, each { id } of a person found by the people search";
const IDS = "give id, or ids: 1 to 50 ids of people of the run";

/** @type {Record<string, [import("zod").ZodType, unknown, string, string | null][]>} */
const groups = {
  ai: [
    [readSearchBodySchema, {}, SENTENCE, "sentence"],
    [readSearchBodySchema, { sentence: " " }, SENTENCE, "sentence"],
    [readSearchBodySchema, { sentence: "x".repeat(1001) }, "sentence is at most 1000 characters", "sentence"],
    [writeSearchBodySchema, { sentence: "x".repeat(12001) }, "sentence is at most 12000 characters", "sentence"],
    [writeFormulaBodySchema, {}, "text is required", "text"],
    [writeFormulaBodySchema, { text: "a", kind: "x" }, 'kind is "must", "nice" or null', "kind"],
    [judgeBodySchema, null, "the body is an object", null],
    [reasonsBodySchema, null, "the body is an object { need, reasons }", null],
    [reasonsBodySchema, {}, "need is an object { title, criteria }", "need"],
    [inboxBodySchema, { kind: "x" }, 'kind is "reply" or "application"', "kind"],
    [inboxBodySchema, { kind: "reply", reply: 3 }, "reply is a text (it may be empty)", "reply"],
    [readNeedBodySchema, {}, "text is required", "text"],
    [scorePersonBodySchema, {}, "person is required (an object)", "person"],
    [writeMessageBodySchema, { person: {}, language: "de" }, 'language is "en", "fr" or "nl"', "language"],
    [
      writeMessageBodySchema,
      { person: {}, need: "x".repeat(60001) },
      "need is at most 60000 characters as JSON",
      "need"
    ]
  ],
  connections: [
    [keyBodySchema, { key: " " }, "type the key", "key"],
    [keyBodySchema, { key: "a b" }, "a key is one word of at most 512 characters", "key"],
    [defaultBodySchema, { kind: "x", provider: "pdl" }, "only the people search has a default to choose", "kind"],
    [defaultBodySchema, { provider: "x" }, "the default of the people search is renidly or pdl", "provider"],
    [signInReportSchema, { status: "NOPE" }, "Unknown sign-in status NOPE", "status"],
    [signInReportSchema, { status: "RECONNECTED" }, "The sign-in report has no account id", "account_id"],
    [statusReportSchema, {}, "The status report has no account id", "account_id"],
    [statusReportSchema, { AccountStatus: { account_id: "a" } }, "The status report has no status", "message"]
  ],
  crm: [
    [crmWriteBodySchema, { kind: "note", person: 1 }, "person is an object with an id", "person"],
    [
      crmWriteBodySchema,
      { kind: "note", person: { id: "a" }, fields: {} },
      "fields is an object with at least one field",
      "fields"
    ],
    [
      crmWriteBodySchema,
      { kind: "note", person: { id: "a" }, fields: { "a b": 1 } },
      "a field key is 1 to 40 letters, digits or underscores",
      "fields"
    ],
    [
      crmWriteBodySchema,
      { kind: "note", person: { id: "a" }, fields: { a: 1 }, leftOut: ["a"] },
      "a field left out is not sent: a",
      "leftOut"
    ],
    [peopleReadBodySchema, { kind: "candidates", q: 3 }, "q is a text", "q"],
    [peopleReadBodySchema, { kind: "candidates", q: "x".repeat(201) }, "q is at most 200 characters", "q"],
    [fileTextBodySchema, { id: "zz" }, "id is the 16 hex characters of a kept file", "id"]
  ],
  "people search": [
    [run.searchBodySchema, { page: 0 }, "page is a whole number from 1", "page"],
    [run.searchBodySchema, { page: 1.5 }, "page is a whole number from 1", "page"],
    [run.runBodySchema, { max: 10001 }, "max is the most people this run takes: a whole number from 1 to 10000", "max"],
    [run.runPeopleBodySchema, {}, IDS, "ids"],
    [run.runPeopleBodySchema, { ids: ["a", ""] }, IDS, "ids"],
    [run.runPeopleBodySchema, { ids: Array(51).fill("a") }, IDS, "ids"],
    [run.runPersonBodySchema, { id: "" }, "give the id of one person of the run", "id"],
    [personFullBodySchema, { personId: "x".repeat(201) }, "give the id of the person: personId", "personId"],
    [similarEstimateBodySchema, {}, SEEDS, "seeds"],
    [similarEstimateBodySchema, { seeds: [{ id: "a" }], max: 0 }, "max must be a whole number from 1 to 500", "max"],
    [
      similarEstimateBodySchema,
      { seeds: [{ id: "a" }], max: 5, depth: 0 },
      "depth must be a whole number from 1 to 10",
      "depth"
    ],
    [
      similarEstimateBodySchema,
      { seeds: [{ id: "a" }], max: 5, filter: { countries: 3 } },
      "filter.countries must be a list of texts",
      "filter"
    ],
    [
      similarRunBodySchema,
      { seeds: [{ id: "a" }], max: 5 },
      "need must be the id of the need this search is for",
      "need"
    ],
    [
      similarRunBodySchema,
      { need: "n1", seeds: [{ id: "a" }], max: 5, exclude: 3 },
      "exclude must be a list of ids",
      "exclude"
    ]
  ],
  "typing, state and the test clock": [
    [sentenceBodySchema, { text: "   " }, "give the typed sentence as text", "text"],
    [sentenceBodySchema, { text: "x".repeat(501) }, "the sentence is longer than 500 characters", "text"],
    [suggestBodySchema, { field: " " }, "name the field being typed", "field"],
    [suggestBodySchema, { field: "f", text: 4 }, "give the typed text as text, up to 500 characters", "text"],
    [stateBodySchema, null, "value is required", "value"],
    [stateBodySchema, { value: 1, base: 3 }, "base is the version the page read: a text, or null", "base"],
    [clockBodySchema, { now: "nope" }, "the test clock: nope is not a time", "now"]
  ]
};

for (const [group, rows] of Object.entries(groups))
  describe(`the ${group} bodies`, () => {
    for (const [schema, body, message, field] of rows)
      test(`${JSON.stringify(body)?.slice(0, 60)} -> ${message}`, async () => {
        assert.deepEqual(await refusal(schema, body), ["invalid", message, field]);
      });
  });

describe("the CRM copy's bodies (parseWith)", () => {
  /** @type {[import("zod").ZodType, unknown, string, string][]} */
  const rows = [
    [checkBodySchema, { people: [] }, "people is a list of 1 to 200 searched people", "people"],
    [checkBodySchema, { people: [3] }, "each searched person is an object", "people"],
    [listBodySchema, { limit: 0 }, "limit is a whole number from 1 to 200", "limit"],
    [decideBodySchema, {}, "pair is the text of a pair of the list", "pair"],
    [peopleBodySchema, { kind: "x" }, 'kind is "candidate", "consultant"', "kind"],
    [openRequestsBodySchema, { client: "x" }, "client is company:<number>", "client"],
    [matchBodySchema, {}, "title is required", "title"]
  ];
  for (const [schema, body, message, field] of rows)
    test(`${JSON.stringify(body)} -> ${message}`, () => {
      assert.deepEqual(copyRefusal(schema, body), [message, field]);
    });
});

describe("what the bodies take", () => {
  test("a missing body reads as {} where the routes read it so", async () => {
    assert.equal(await refusal(clockBodySchema, null), null);
    assert.equal(await refusal(run.runStopBodySchema, null), null);
  });
  test("one id stands for ids, and the sentence is trimmed with its spaces made one", async () => {
    assert.deepEqual((await bodyOf(ctxOf({ id: "a", ids: ["b"] }), run.runPeopleBodySchema)).ids, ["a"]);
    assert.equal((await bodyOf(ctxOf({ text: "  a \n b " }), sentenceBodySchema)).text, "a b");
    assert.equal((await bodyOf(ctxOf({}), run.searchBodySchema)).page, 1);
    assert.equal((await bodyOf(ctxOf({}), run.runBodySchema)).max, null);
  });
});
