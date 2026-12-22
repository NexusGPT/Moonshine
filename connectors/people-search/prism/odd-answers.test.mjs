/* Answers of an odd shape the connector has always worked with: null fields, unknown fields and a row that is no record in the middle of a list. Invented data; every request is
   answered here.
   Run: node --test connectors/people-search/prism/odd-answers.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import create from "./index.mjs";

/** @type {(url: URL) => unknown} */
let answer = () => ({});
globalThis.fetch = async (/** @type {string | URL | Request} */ url) =>
  new Response(JSON.stringify(answer(new URL(String(url)))), { status: 200 });

const connector = () =>
  create({
    settings: {},
    env: {
      APP_PRISM_BASE: "http://127.0.0.1:9",
      APP_PRISM_KEY_FILE: "/nonexistent/key",
      APP_PRISM_API_KEY: "invented",
      APP_PRISM_LIVE: "1"
    }
  });
const ID = ["00000000", "0000", "4000", "9000", "000000000001"].join("-");

test("a page with odd rows gives the people it holds, and the same next page", async () => {
  answer = () => ({
    id: ID,
    status: "done",
    extra: { deep: 1 },
    results: [
      {
        id: "per_1",
        name: null,
        match_score: "90",
        experience: [null, { title: "Planner", start_date: 2020 }],
        skills: [1, "x"]
      },
      null,
      "text",
      { id: 7, name: "No text id" },
      { id: "per_2", name: "Invented Two", photo_url: null, total_experience_years: "5", languages: [null, "Dutch"] }
    ],
    removed: [null, { requirement: "titles: a", not_met: 2, not_shown: null }, { requirement: 5, not_met: 1 }]
  });
  const c = await connector();
  const out = await c.search({ sections: {}, keywords: "planner" });
  assert.deepEqual(
    out.people.map(p => [
      p.id,
      p.name,
      p.positions.map(x => [x.title, x.from]),
      p.skills,
      p.languages.length,
      p.totalYears
    ]),
    [
      ["per_1", "(no name)", [["Planner", null]], ["x"], 0, undefined],
      ["per_2", "Invented Two", [], [], 1, undefined]
    ]
  );
  assert.equal(out.next, ID);
});

test("a contact whose parts are null or no text reads as not found", async () => {
  answer = () => ({ email: null, phone: 32470000000, person_id: "per_1" });
  const c = await connector();
  assert.deepEqual(await c.contact({ id: `per_${"a".repeat(24)}` }), { email: null, phone: null });
});
