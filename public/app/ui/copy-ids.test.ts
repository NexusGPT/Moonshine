/* Which ids of the CRM copy a screen reads: a number, or the letters another CRM gives. Invented ids only. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { isClientId, isPersonId, isRequestId } from "./copy-ids.ts";

test("a screen reads the ids of every CRM, digits or letters, and nothing else", () => {
  for (const id of ["1", "003Ab00000InvAAA", "s2-51001", "need-brivane-1", "1".repeat(40)]) {
    assert.ok(isClientId(`company:${id}`) && isRequestId(`opportunity:${id}`), id);
    assert.ok(isPersonId(`candidate:${id}`) && isPersonId(`resource:${id}`), id);
  }
  for (const id of ["", "1/2", "1.2", "x y", "1".repeat(41)])
    assert.ok(!isClientId(`company:${id}`) && !isRequestId(`opportunity:${id}`) && !isPersonId(`candidate:${id}`), id);
  assert.ok(!isClientId("Client 12") && !isPersonId("company:1") && !isRequestId("1"));
});
