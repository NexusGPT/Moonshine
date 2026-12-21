/* The body helpers of the routes (server/app/routes/_body.mjs): bodyOf turns a schema's first issue into `invalid`
   with its message and field; objectOf reads a missing body as {}. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { bodyOf, objectOf } from "./_body.mjs";

const ctxOf = body => ({
  readJson: async () => body,
  fail: (code, message, field) => {
    throw Object.assign(new Error(message), { code, field });
  }
});
const refusal = async (schema, body) => {
  try {
    await bodyOf(ctxOf(body), schema);
  } catch (e) {
    return [e.code, e.message, e.field];
  }
  return null;
};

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
