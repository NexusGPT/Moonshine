/* Answers of an odd shape the connector has always worked with: null fields, a cursor that is a number, unknown fields and a row that is no record. Invented data; every request is
   answered here.
   Run: node --test connectors/people-search/renidly/odd-answers.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import create from "./index.mjs";
import { profile } from "./lib/client.mjs";
import { mapSearchRow } from "./lib/map.mjs";

/** @type {(url: URL) => unknown} */
let answer = () => ({});
globalThis.fetch = async (/** @type {string | URL | Request} */ url) =>
  new Response(JSON.stringify(answer(new URL(String(url)))), { status: 200 });

const connector = () =>
  create({
    settings: {},
    env: { APP_RENIDLY_KEY_FILE: "/nonexistent/key", APP_RENIDLY_API_KEY: "invented", APP_RENIDLY_LIVE: "1" }
  });

test("odd rows are skipped and a cursor that is no text ends the search, as it always did", async () => {
  answer = () => ({
    success: 1,
    data: [{ id: "r1", first_name: "Ines", geo: null, languages: [null] }, null, { id: 5, handle: "h5" }, "x"],
    pagination: { next_cursor: 12, has_more: true, extra: 1 }
  });
  const c = await connector();
  const out = await c.search({ sections: {}, keywords: "planner" });
  assert.deepEqual(
    out.people.map(p => [p.id, p.name]),
    [
      ["r1", "Ines"],
      ["h5", "(no name)"]
    ]
  );
  assert.equal(out.next, null);
  answer = () => ({ data: [{ id: "r1" }], pagination: null });
  assert.equal((await c.search({ sections: {}, keywords: "planner" })).next, null);
});

test("the whole record is handed on, unknown fields and numbers included", async () => {
  const record = { id: 9, unknown: { deep: [1, null] }, full_positions: null };
  answer = () => ({ success: true, data: record });
  const r = await profile("invented", { id: "9" }, { record: async () => {} });
  assert.ok(r.ok);
  assert.deepEqual(r.record, record);
  assert.deepEqual(mapSearchRow(record).raw, record);
});
