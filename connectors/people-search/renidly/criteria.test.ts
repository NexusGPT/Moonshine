/* searchCriteria() of the renidly connector: the plan of lib/plan.ts read by the rules of lib/run.ts, on a stand-in on 127.0.0.1
   (recorded/stand-in.ts) whose answers each test writes in the provider's shape from the recorded invented people. Nothing leaves
   this machine: any other address throws.
   Run: node --test connectors/people-search/renidly/criteria.test.ts */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import contract from "../../../server/connectors/contracts/people-search.ts";
import create, { KEY_VAR, BASE_VAR, KEY_FILE_VAR, PAGE } from "./index.ts";
import { startStandIn } from "./recorded/stand-in.ts";
import { renidlyBudget } from "./lib/run.ts";
import { renidlyPlan } from "./lib/plan.ts";

{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

const KEY = ["invented", "renidly", "criteria", "k3y", "5512"].join("-");
const S = await startStandIn();
after(() => S.stop());
const ON = { [KEY_FILE_VAR]: new URL("./no-such-renidly-key-file", import.meta.url).pathname };
const live = (extra = {}) => create({ settings: {}, env: { [KEY_VAR]: KEY, [BASE_VAR]: S.base, ...ON, ...extra } });

/* the recorded invented people, each made a row with its own id and handle and the words the test needs */
const ROWS = [...S.recorded("people-search-page1.json").data, ...S.recorded("people-search-page2.json").data];
const row = (n, over = {}) => ({
  ...structuredClone(ROWS[n % ROWS.length]),
  id: `rn-inv-c${n}`,
  handle: `inv-c${n}`,
  url: `https://www.linkedin.com/in/inv-c${n}`,
  languages: [],
  ...over
});
const pageOf = (rows: unknown[], cursor: string | null = null) => ({
  status: 200,
  body: {
    success: true,
    statusCode: 200,
    message: "OK",
    errors: null,
    data: rows,
    pagination: { limit: PAGE, has_more: !!cursor, next_cursor: cursor }
  }
});
const criteria = (over = {}) => ({
  titles: ["Planner"],
  skills: [],
  locations: [],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null,
  ...over
});
const shaped = out =>
  assert.equal(contract.functions.searchCriteria.output.safeParse(out).success, true, JSON.stringify(out));
const searches = () => S.calls.filter(c => c.path.endsWith("/people/search")).map(c => c.q);

test("the plan's queries are read in order, by page and by cursor; a person is taken once; notSearched is the plan's", async () => {
  const c = await live(),
    crit = criteria({ titles: ["Planner", "Site manager"], companies: ["Brivane"] });
  S.calls.length = 0;
  S.script.push(
    pageOf([row(1), row(2)], "c2"),
    pageOf([row(3)]),
    pageOf([row(1), row(4, { id: "rn-inv-other", handle: "inv-c2" }), row(5)])
  );
  const p1 = await c.searchCriteria({ criteria: crit, page: 1 });
  shaped(p1);
  assert.deepEqual([p1.people.map(p => p.id), p1.next, p1.total], [["rn-inv-c1", "rn-inv-c2"], 2, null]);
  assert.deepEqual(p1.notSearched, [
    { id: "comp", label: "Companies", values: ["Brivane"], reason: renidlyPlan(crit).notSearched[0].reason }
  ]);
  const p2 = await c.searchCriteria({ criteria: crit, page: 2 });
  assert.deepEqual([p2.people.map(p => p.id), p2.next], [["rn-inv-c3"], 3]);
  const p3 = await c.searchCriteria({ criteria: crit, page: 3 });
  assert.deepEqual(
    [p3.people.map(p => p.id), p3.next],
    [["rn-inv-c5"], null],
    "the same id, and the same handle under another id, are not taken again"
  );
  const q = searches();
  assert.deepEqual(
    q.map(x => [x.title, x.current_only, x.cursor ?? null, x.limit]),
    [
      ["Planner", "true", null, String(PAGE)],
      ["Planner", "true", "c2", String(PAGE)],
      ["Site manager", "true", null, String(PAGE)]
    ]
  );
  assert.equal(
    q.some(x => "company" in x || "companies" in x),
    false,
    "a criterion the plan does not search is not sent"
  );
  for (const p of [...p1.people, ...p2.people, ...p3.people])
    assert.equal(JSON.stringify(p).includes("pics.invalid"), false);
});

test("the after-checks: a row is kept only with a word of each other keyword group and each other language; the rest is counted in filtered", async () => {
  const c = await live();
  const crit = criteria({
    languages: ["Dutch", "English"],
    fields: { key: { inc: ["scheduling", "cobalt"], exc: [], range: null, groups: [["scheduling"], ["cobalt"]] } }
  });
  assert.deepEqual(renidlyPlan(crit).after, { groups: [["cobalt"]], languages: ["English"], exclude: [] });
  S.calls.length = 0;
  S.script.push(
    pageOf([
      row(10, { headline: "Planner of cobalt works", languages: [{ name: "English", proficiency: "" }] }) /* kept */,
      row(11, { headline: "Planner", summary: "Site planning" }) /* no word of the group */,
      row(12, { headline: "Cobalt planner", languages: [{ name: "Dutch", proficiency: "" }] }) /* no English */,
      row(13, { headline: "Cobalt planner", languages: [] }) /* languages unknown: kept */
    ])
  );
  const r = await c.searchCriteria({ criteria: crit });
  shaped(r);
  assert.deepEqual(
    [r.people.map(p => p.id), r.filtered, r.next],
    [["rn-inv-c10", "rn-inv-c13"], 2, 2],
    "the query of the word's other form is left for page 2"
  );
  assert.deepEqual(
    searches().map(x => [x.speaks_language, x.summary]),
    [["Dutch", "scheduling"]]
  );
});

test("a page reads on while its calls keep nobody, and stops at the budget of calls lib/run.ts counts (renidlyBudget of the people asked)", async () => {
  const c = await live(),
    crit = criteria({
      fields: { key: { inc: ["scheduling", "cobalt"], exc: [], range: null, groups: [["scheduling"], ["cobalt"]] } }
    });
  const budget = renidlyBudget(PAGE);
  S.calls.length = 0;
  for (let i = 0; i < budget + 3; i++)
    S.script.push(
      pageOf([row(20 + 2 * i, { headline: "Planner" }), row(21 + 2 * i, { headline: "Planner" })], `n${i + 1}`)
    );
  const r = await c.searchCriteria({ criteria: crit });
  shaped(r);
  assert.deepEqual([r.people, r.next, r.filtered, searches().length], [[], null, 2 * budget, budget]);
  assert.deepEqual(
    searches()
      .map(x => x.cursor ?? null)
      .slice(0, 3),
    [null, "n1", "n2"],
    "the first query is read on by its cursor"
  );
  S.script.length = 0;
});

test("a page that keeps somebody ends with that call; the next page goes on with the calls left in the budget", async () => {
  const c = await live(),
    crit = criteria({
      fields: { key: { inc: ["scheduling", "cobalt"], exc: [], range: null, groups: [["scheduling"], ["cobalt"]] } }
    });
  S.calls.length = 0;
  S.script.push(
    pageOf([row(40, { headline: "Planner" })], "m1"),
    pageOf([row(41, { headline: "Cobalt planner" })], "m2"),
    pageOf([row(42, { headline: "Cobalt planner" })])
  );
  const p1 = await c.searchCriteria({ criteria: crit });
  assert.deepEqual([p1.people.map(p => p.id), p1.filtered, p1.next, searches().length], [["rn-inv-c41"], 1, 2, 2]);
  const p2 = await c.searchCriteria({ criteria: crit, page: 2 });
  assert.deepEqual([p2.people.map(p => p.id), p2.filtered, p2.next, searches().length], [["rn-inv-c42"], 0, 3, 3]);
  assert.deepEqual(
    searches().map(x => [x.summary, x.cursor ?? null]),
    [
      ["scheduling", null],
      ["scheduling", "m1"],
      ["scheduling", "m2"]
    ]
  );
});

test("the key is search()'s: without one nothing is asked; a page not reached and a criteria set with nothing to search are refused", async () => {
  S.calls.length = 0;
  const none = await create({ settings: {}, env: { [BASE_VAR]: S.base, ...ON } });
  await assert.rejects(none.searchCriteria({ criteria: criteria() }), { code: "not-connected" });
  assert.equal(S.calls.length, 0);
  const c = await live();
  await assert.rejects(c.searchCriteria({ criteria: criteria({ titles: ["Never asked"] }), page: 2 }), {
    code: "invalid"
  });
  await assert.rejects(c.searchCriteria({ criteria: criteria({ titles: [] }) }), { code: "invalid" });
  assert.equal(S.calls.length, 0);
  await c.searchCriteria({ criteria: criteria() });
  assert.equal(S.calls[S.calls.length - 1].key, KEY, "the environment's key in the header, as search() sends it");
});

test("a failed call keeps the page as it was: the same page asked again reads from the same place", async () => {
  const c = await live(),
    crit = criteria({ titles: ["Cost engineer"] });
  S.script.push(pageOf([row(50)], "f2"));
  await c.searchCriteria({ criteria: crit });
  S.calls.length = 0;
  S.script.push({ status: 503, body: "busy" }, pageOf([row(51)]));
  await assert.rejects(c.searchCriteria({ criteria: crit, page: 2 }), { code: "unavailable" });
  const p2 = await c.searchCriteria({ criteria: crit, page: 2 });
  assert.deepEqual([p2.people.map(p => p.id), searches().map(x => x.cursor)], [["rn-inv-c51"], ["f2", "f2"]]);
});

test("a restarted server goes on from the page the search had reached, by its database", async () => {
  const rows = new Map<string, string>();
  const query: import("../../../server/app/db/database.ts").Queryable["query"] = async (sql, params = []) => {
    const key = String(params[0]);
    if (sql.startsWith("insert into app_state")) rows.set(key, String(params[1]));
    const held = sql.startsWith("select value from app_state") ? rows.get(key) : undefined;
    return held === undefined ? { rows: [], rowCount: 0 } : { rows: [JSON.parse(`{"value":${held}}`)], rowCount: 1 };
  };
  const db = { configured: true, query, transaction: async fn => fn({ query }), close: async () => {} };
  const started = () => create({ settings: {}, db, env: { [KEY_VAR]: KEY, [BASE_VAR]: S.base, ...ON } });
  const crit = criteria({ titles: ["Restarted planner"] });
  S.script.push(pageOf([row(60)], "r2"));
  await (await started()).searchCriteria({ criteria: crit });
  S.calls.length = 0;
  S.script.push(pageOf([row(60), row(61)]));
  const p2 = await (await started()).searchCriteria({ criteria: crit, page: 2 });
  assert.deepEqual([p2.people.map(p => p.id), searches().map(x => x.cursor)], [["rn-inv-c61"], ["r2"]]);
  assert.ok([...rows.keys()].every(k => /^@server\/renidly-page\.[0-9a-f]{64}$/.test(k)));
});
