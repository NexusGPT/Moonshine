/* Answers of an odd shape the connector has always worked with: ids as numbers, null fields, unknown fields and a row that is no record in the middle of a list. Invented data; every request is
   answered here.
   Run: node --test connectors/people-search/pdl/odd-answers.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import create from "./index.mjs";

/** @type {(url: URL) => unknown} */
let answer = () => ({});
globalThis.fetch = async (/** @type {string | URL | Request} */ url) =>
  new Response(JSON.stringify(answer(new URL(String(url)))), { status: 200 });

const connector = () =>
  create({
    env: {
      APP_PDL_LIVE: "1",
      APP_PDL_KEY: "invented",
      APP_PDL_KEY_FILE: "/nonexistent/key",
      APP_PDL_BASE: "http://127.0.0.1:9/v5",
      APP_PDL_PAGE_SIZE: "2"
    }
  });

test("a record whose id is a number is a person, and is read again with no second call", async () => {
  let calls = 0;
  answer = () => {
    calls++;
    return {
      data: [
        { id: 41, full_name: "ines vandaal", languages: [{ name: "dutch", proficiency: 5 }, null], extra: 1 },
        null,
        { id: null },
        {
          id: "b",
          skills: ["a", { name: "b" }, null, 3],
          experience: [null, { title: { name: "planner" }, company: null }]
        }
      ],
      total: "9",
      scroll_token: 5
    };
  };
  const c = connector();
  const out = await c.search({ sections: {}, keywords: "planner" });
  assert.deepEqual(
    out.people.map(p => [p.id, p.name, p.skills, p.positions.map(x => x.title), p.languages]),
    [
      ["41", "Ines Vandaal", [], [], [{ name: "Dutch", level: "native or bilingual" }]],
      ["b", "No name", ["a", "b"], ["Planner"], []]
    ]
  );
  assert.deepEqual([out.total, out.next], [null, null]);
  assert.equal((await c.getProfile({ id: "41" })).name, "Ines Vandaal");
  assert.equal(calls, 1);
});
