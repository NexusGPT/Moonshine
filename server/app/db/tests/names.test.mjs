/* Column <-> wire names (server/app/db/names.mjs) against EVERY field of the contract's
   record schemas (src/contracts): camel -> snake -> camel must give the field back. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { RECORD_SCHEMAS, TECHNICAL_SCHEMAS } from "../../../../src/contracts/index.mjs";
import { camelKey, snakeKey, rowToWire, wireToColumns } from "../names.mjs";

/** Field keys of a zod schema, through unions and wrappers. */
function keysOf(schema) {
  const def = schema?._def;
  if (!def) return [];
  if (schema.shape) return Object.keys(schema.shape);
  if (def.options) return [...(def.options.values?.() ?? def.options)].flatMap(keysOf);
  return keysOf(def.schema ?? def.innerType ?? def.left ?? null).concat(def.right ? keysOf(def.right) : []);
}

const fields = new Set(Object.values({ ...RECORD_SCHEMAS, ...TECHNICAL_SCHEMAS }).flatMap(keysOf));

test("the contract has fields to check", () => {
  assert.ok(fields.size > 100, `only ${fields.size} fields found`);
});

test("every contract field survives camel -> snake -> camel", () => {
  const broken = [...fields].filter(k => camelKey(snakeKey(k)) !== k);
  assert.deepEqual(broken, []);
});

test("the contract's own examples", () => {
  assert.equal(snakeKey("ownerMemberId"), "owner_member_id");
  assert.equal(camelKey("owner_member_id"), "ownerMemberId");
  assert.equal(snakeKey("personAId"), "person_a_id");
  assert.equal(camelKey("person_a_id"), "personAId");
});

test("a message's provider_message_id is read back as providerMessageId, a field that names no vendor", () => {
  assert.equal(camelKey("provider_message_id"), "providerMessageId");
  assert.equal(snakeKey("providerMessageId"), "provider_message_id");
  assert.ok(fields.has("providerMessageId"), "the contract's message has the field providerMessageId");
  assert.deepEqual(
    [...fields].filter(k => /unipile/i.test(k) && k !== "unipileAccountId"),
    []
  );
});

test("rows and wire objects rename top-level keys only", () => {
  assert.deepEqual(rowToWire({ owner_member_id: "b1", weekly_targets: { interview_count: 5 } }), {
    ownerMemberId: "b1",
    weeklyTargets: { interview_count: 5 }
  });
  assert.deepEqual(wireToColumns({ needId: "n1", sample: true }), {
    columns: ["need_id", "sample"],
    values: ["n1", true]
  });
});
