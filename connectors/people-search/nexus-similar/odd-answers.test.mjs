/* Answers of an odd shape the connector has always worked with: dates as text, null fields, unknown fields and a row that is no record in the middle of a list. Invented data; every request is
   answered here.
   Run: node --test connectors/people-search/nexus-similar/odd-answers.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { nexusReason } from "../../_lib/nexus-client/errors.mjs";
import create from "./index.mjs";
import { createLinkdapi } from "./lib/index.mjs";

/** @type {(url: URL) => unknown} */
let answer = () => ({});
globalThis.fetch = async (/** @type {string | URL | Request} */ url) =>
  new Response(JSON.stringify(answer(new URL(String(url)))), { status: 200 });

const tool = (/** @type {unknown} */ data) => ({ data: { success: true, result: { success: true, data } } });
const connector = () =>
  create({
    env: {
      APP_LINKDAPI_TOOL_ID: "t",
      APP_LINKDAPI_CREDENTIAL_ID: "c",
      CRM_RELAY_API_KEY: "invented",
      CRM_RELAY_BASE_URL: "http://127.0.0.1:9"
    }
  });

test("odd rows of a search are skipped; a profile's dates may be text", async () => {
  answer = () =>
    tool({
      people: [{ urn: "u1", firstName: "Ines", lastName: null }, null, { urn: 5, firstName: "X" }, "x"],
      total: "3"
    });
  const c = connector();
  const out = await c.search({ sections: {}, keywords: "planner" });
  assert.deepEqual(
    out.people.map(p => [p.id, p.name]),
    [["u1", "Ines"]]
  );
  assert.deepEqual([out.total, out.next], [null, null]);
  answer = () =>
    tool({
      firstName: "Ines",
      geo: null,
      fullPositions: [null, { title: "Planner", start: { year: "2020", month: "3" }, end: null }],
      skills: ["a", { name: "b" }, null],
      languages: [null, "Dutch", { language: null, name: "French" }]
    });
  const p = await c.getProfile({ id: "u1" });
  assert.deepEqual(p.positions, [{ title: "Planner", company: null, from: "2020-03-01", to: null }]);
  assert.deepEqual(p.skills, ["a", "b"]);
  assert.deepEqual(
    p.languages.map(l => l.name),
    ["Dutch", "French"]
  );
});

test("a profile's unknown fields are handed on; a refusal that is a list is still named", async () => {
  const execute = async () => ({ success: true, data: { unknown: { deep: [1] }, n: 4 } });
  const rec = await createLinkdapi({ toolId: "t", credentialId: "c", execute }).enrich("u1");
  assert.deepEqual(rec, { unknown: { deep: [1] }, n: 4, entityId: "u1", handle: null });
  assert.equal(nexusReason({ error: ["one", "two"] }), '["one","two"]');
});
