// node --test client-id.test.mjs : the record route of one client reads the ids the copy itself gives (company:<the CRM's id>), and nothing else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseClientKey } from "../requests.mjs";

const key = id => parseClientKey(new URLSearchParams({ id }));

test("a client's id as the copy gives it is read: a number, or the CRM's own word", () => {
  assert.deepEqual(key("company:7700123"), { id: "7700123" });
  assert.deepEqual(key("company:client-brivane"), { id: "client-brivane" });
  assert.deepEqual(key("company:Lumenhal_2.east"), { id: "Lumenhal_2.east" });
  assert.deepEqual(key("company:" + "a".repeat(80)), { id: "a".repeat(80) });
});

test("any other id is refused as `id`", () => {
  for (const id of [
    "",
    "company:",
    "7700123",
    "client-brivane",
    "candidate:12",
    "company:-x",
    "company:a b",
    "company:a/b",
    "company:a'b",
    "company:" + "a".repeat(81),
    "company:client-brivane\n"
  ]) {
    assert.throws(
      () => key(id),
      e => e instanceof Error && "field" in e && e.field === "id",
      JSON.stringify(id)
    );
  }
});
