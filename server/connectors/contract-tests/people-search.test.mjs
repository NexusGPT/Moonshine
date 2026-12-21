/* The people-search contract tests (server/connectors/contracts/people-search.mjs) on the connector CONNECTOR names, else the fixture.
   Run: node --test server/connectors/contract-tests/people-search.test.mjs   (CONNECTOR=<name> for another connector)
   With the fixture, the optional searchCriteria() is also checked on a connector that has it (renidly on its recorded replies, and two
   small connectors written to a temporary folder: one that answers its shape, one that does not) and on one that lacks it (the fixture). */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { kindTests } from "./_kind-test.mjs";
import { runContract } from "./run.mjs";
import contract, { CRITERIA } from "../contracts/people-search.mjs";
import { criteriaOf } from "../../app/routes/v3/people-search.mjs";

kindTests("people-search", [
  ["people-search-wrong-shape", "search", "search() answered a wrong shape: expected"],
  ["people-search-refuses-section", "section-values", "section loc (Locations)"],
  ["people-search-private-part", "private-part", "getProfile() answered gender"]
]);

if (!process.env.CONNECTOR) {
  const TMP = mkdtempSync(path.join(os.tmpdir(), "ms-people-search-criteria-"));
  after(() => rmSync(TMP, { recursive: true, force: true }));
  /* a connector folder with search(), getProfile() and the given searchCriteria() body; invented people only */
  const folder = (name, answer) => {
    const dir = path.join(TMP, name);
    mkdirSync(dir);
    writeFileSync(
      path.join(dir, "index.mjs"),
      `const P = { id: "pc-1", name: "Saskia Ondervel", headline: "Invented planner", location: null, url: null, positions: [], education: [], skills: [], languages: [] };
export default {
  label: "Invented criteria search",
  connect: { test: async () => ({ state: "connected" }) },
  search: async () => ({ people: [P], total: 1, next: null }),
  getProfile: async ({ id }) => { if (id !== P.id) { const e = new Error("no"); e.name = "ConnectorError"; e.code = "not-found"; throw e; } return P; },
  searchCriteria: async ({ criteria }) => (${answer}),
};
`
    );
    return dir;
  };

  test("people-search: a connector without searchCriteria() (the fixture) passes, and searchCriteria is not tested on it", async () => {
    const results = await runContract("people-search", "fixture");
    assert.deepEqual(
      results.filter(r => !r.ok).map(r => r.test),
      []
    );
    assert.equal(
      results.some(r => r.test === "searchCriteria"),
      false
    );
    assert.equal(contract.functions.searchCriteria.required, false);
  });

  test("people-search: a connector with searchCriteria() that answers its shape passes it, notSearched and filtered included", async () => {
    const dir = folder(
      "good",
      `{ people: [P], total: null, next: 2, notSearched: [{ id: "comp", label: "Companies", values: criteria.titles, reason: "no filter for it" }], filtered: 3 }`
    );
    const results = await runContract("people-search", dir);
    assert.ok(
      results.some(r => r.test === "searchCriteria" && r.ok),
      JSON.stringify(results)
    );
    const plain = folder("plain", `{ people: [P], total: 1, next: null }`);
    assert.ok(
      (await runContract("people-search", plain)).some(r => r.test === "searchCriteria" && r.ok),
      "the two extra parts are optional"
    );
  });

  test("people-search: a searchCriteria() answer of a wrong shape fails searchCriteria with the contract's words", async () => {
    for (const [name, answer] of [
      ["neg", `{ people: [P], total: null, next: null, filtered: -1 }`],
      ["noreason", `{ people: [P], total: null, next: null, notSearched: [{ id: "comp", label: "Companies" }] }`],
      ["extra", `{ people: [P], total: null, next: null, rest: [] }`]
    ]) {
      const results = await runContract("people-search", folder(name, answer));
      const hit = results.find(r => r.test === "searchCriteria");
      assert.ok(
        hit && !hit.ok && hit.detail.includes("searchCriteria() answered a wrong shape: expected"),
        `${name}: ${JSON.stringify(hit)}`
      );
    }
  });

  test("people-search: a connector that reads a page text it never named as page 1 fails page-text", async () => {
    const hit = (
      await runContract("people-search", folder("pageless", `{ people: [P], total: null, next: null }`))
    ).find(r => r.test === "page-text");
    assert.ok(hit && !hit.ok && hit.detail.includes("a page text it never named"), JSON.stringify(hit));
  });

  test("people-search: the renidly connector on its recorded replies passes searchCriteria()", async () => {
    const results = await runContract("people-search", "renidly");
    assert.deepEqual(
      results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
      []
    );
    assert.ok(results.some(r => r.test === "searchCriteria" && r.ok));
  });

  test("people-search: the criteria as the search route cleans them are the input of searchCriteria()", () => {
    const { c } = criteriaOf({
      criteria: {
        titles: ["Planner"],
        locations: ["Ghent"],
        keywords: ["site"],
        yearsMin: 3,
        fields: {
          titles: { inc: ["Planner"], exc: ["Intern"], when: "past" },
          key: { inc: ["site"], groups: [["site", "works"], ["Dutch"]] },
          years: { range: [3, null] }
        }
      }
    });
    assert.equal(
      contract.functions.searchCriteria.input.safeParse({ criteria: c, page: 2 }).success,
      true,
      JSON.stringify(c)
    );
    assert.equal(contract.functions.searchCriteria.input.safeParse({ criteria: criteriaOf({}).c }).success, true);
    assert.equal(CRITERIA.safeParse({ ...c, age: 30 }).success, false, "a field the criteria do not name is refused");
  });
}
