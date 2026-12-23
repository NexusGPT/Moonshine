/* Tests of the sample people search (connectors/people-search/sample/): the kind's contract tests, the search over the
   invented roster (sample/roster.json + people.json), the full profile, similar people, the cost and the Connect
   window rendered in jsdom. Every person, company and school here is invented; nothing leaves this machine.
   Run: node --test connectors/people-search/sample/sample.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { SECTIONS } from "../../../server/connectors/contracts/people-search.ts";
import { protectedPaths } from "../../../server/connectors/protected.ts";
import { el } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(HERE, "connect-window.js");
const ROSTER = JSON.parse(readFileSync(path.join(ROOT, "sample/roster.json"), "utf8")).people;
const load = async () => (await import(pathToFileURL(path.join(HERE, "index.ts")).href)).default;
const listsOf = () => {
  const ctx: { window: { O01LISTS?: Window["O01LISTS"] } } = { window: {} };
  vm.runInNewContext(readFileSync(path.join(ROOT, "public/app/ui/lists.js"), "utf8"), ctx);
  return ctx.window.O01LISTS;
};

test("every contract test of the kind passes (section-values, connect-window and window-calls among them)", async () => {
  const results = await runContract("people-search", "sample");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  for (const t of [
    "loads",
    "search",
    "getProfile",
    "not-found",
    "cost",
    "similar",
    "private-part",
    "connect-test",
    "connect-window",
    "window-calls",
    "section-values",
    "inputs-lint"
  ]) {
    assert.ok(
      results.some(r => r.test === t),
      `the test ${t} ran`
    );
  }
});

test("the people are the invented roster: the same ids, names, headlines and places", async () => {
  const c = await load();
  const all = await c.search({ sections: {}, page: 1 });
  assert.equal(all.total, ROSTER.length);
  const ids: string[] = [];
  for (let page = 1; page; ) {
    const r = await c.search({ sections: {}, page });
    ids.push(...r.people.map(p => p.id));
    page = r.next;
  }
  assert.deepEqual(
    ids,
    ROSTER.map(p => p.id)
  );
  for (const r of ROSTER) {
    const p = await c.getProfile({ id: r.id });
    assert.equal(p.name, r.name);
    assert.equal(p.headline, r.headline);
    assert.equal(p.positions[0].company, r.company);
    assert.equal(p.positions[0].to, null, "the first position is the current one");
    assert.ok(p.location.startsWith(r.location), `${p.location} is in ${r.location}`);
    assert.equal(protectedPaths(p).length, 0);
    assert.ok(!("email" in p), "the search answers no e-mail");
  }
});

test("every value of every one of the seven sections answers people, and always the same people", async () => {
  const c = await load();
  const L = listsOf();
  assert.ok(L);
  for (const s of SECTIONS) {
    for (const { v } of L[s].values) {
      const a = await c.search({ sections: { [s]: [v] } });
      assert.ok(a.people.length > 0, `${s} = ${v} answered no people`);
      const b = await c.search({ sections: { [s]: [v] } });
      assert.deepEqual(
        b.people.map(p => p.id),
        a.people.map(p => p.id),
        `${s} = ${v} answered other people the second time`
      );
    }
  }
});

test("a value a person holds finds that person; two sections narrow, two values of one section widen", async () => {
  const c = await load();
  const ids = async (sections, keywords?) => (await c.search({ sections, keywords })).people.map(p => p.id);
  assert.ok((await ids({ loc: ["Antwerp Area, Belgium"] })).includes("roster-2"));
  assert.ok((await ids({ lang: ["Dutch"] })).includes("roster-1"));
  const civil = await ids({ ind: ["Civil Engineering"] });
  const both = await ids({ ind: ["Civil Engineering"], level: ["Manager"] });
  assert.ok(
    both.every(id => civil.includes(id)),
    "a second section never adds people"
  );
  const one = await ids({ level: ["Manager"] });
  const two = await ids({ level: ["Manager", "Senior"] });
  assert.ok(
    one.every(id => two.includes(id)) && two.length >= one.length,
    "a second value of a section never takes people away"
  );
});

test("a place the page's picker offers finds the people of that town", async () => {
  const c = await load();
  for (const [place, town] of [
    ["Ghent, Flemish Region", "Ghent"],
    ["Ghent Metropolitan Area", "Ghent"],
    ["Liège, Walloon Region", "Liege"]
  ]) {
    const { people } = await c.search({ sections: { loc: [place] } });
    assert.deepEqual([...new Set(people.map((p: { location: string }) => p.location))], [`${town}, Belgium`], place);
  }
});

test("keywords match the headline, the titles and the skills; a section or a value not in the lists is refused as invalid", async () => {
  const c = await load();
  const planners = (await c.search({ sections: {}, keywords: "planner" })).people.map(p => p.id);
  assert.ok(planners.includes("roster-1"), "the headline Planner");
  assert.ok(
    (await c.search({ sections: {}, keywords: "scheduling" })).people.some(p => p.id === "roster-1"),
    "a skill"
  );
  assert.equal((await c.search({ sections: {}, keywords: "astronaut" })).people.length, 0);
  await assert.rejects(c.search({ sections: { loc: ["Nowhere Area, Invented"] } }), {
    code: "invalid",
    message: /Locations/
  });
  await assert.rejects(c.search({ sections: { zip: ["1000"] } }), { code: "invalid" });
});

test("pages: next is the next page number, or null on the last page", async () => {
  const c = await load();
  const p1 = await c.search({ sections: {} });
  assert.equal(p1.next, 2);
  const p2 = await c.search({ sections: {}, page: 2 });
  assert.equal(p2.next, null);
  assert.ok(p2.people.every(p => !p1.people.some(q => q.id === p.id)));
  assert.deepEqual((await c.search({ sections: {}, page: 9 })).people, []);
});

test("getProfile and similar of an unknown id throw not-found; similar answers others, the closest first, never the person", async () => {
  const c = await load();
  await assert.rejects(c.getProfile({ id: "no-such-profile" }), { code: "not-found" });
  await assert.rejects(c.similar({ id: "no-such-profile" }), { code: "not-found" });
  const s = await c.similar({ id: "roster-1" });
  assert.ok(s.people.length >= 1 && s.people.length <= 5);
  assert.ok(!s.people.some(p => p.id === "roster-1"));
  assert.equal(s.people[0].id, "roster-6", "the other planner is the closest");
});

test("cost answers the cost per profile in the connector's own unit word; a search costs nothing", async () => {
  const c = await load();
  assert.deepEqual(await c.cost({ action: "profile" }), { amount: 1, unit: "credits" });
  assert.deepEqual(await c.cost({ action: "similar" }), { amount: 1, unit: "credits" });
  assert.deepEqual(await c.cost({ action: "search" }), { amount: 0, unit: "credits" });
  await assert.rejects(c.cost({ action: "everything" }), { code: "invalid" });
});

async function render(answer) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: { url: RequestInfo | URL; body: unknown }[] = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return Response.json(answer);
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  globalThis.document = dom.window.document;
  const mod = await import(pathToFileURL(WIN).href);
  const done: unknown[] = [];
  dom.window.ConnectKit.open(mod, {
    kind: "people-search",
    name: "sample",
    state: { state: "not-connected" },
    brand: { colour: "#336699" },
    done: a => done.push(a)
  });
  return { doc: dom.window.document, calls, done };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test("the Connect window: built from the kit, it names no route and asks for no key", () => {
  const src = readFileSync(WIN, "utf8");
  assert.doesNotMatch(src, /\/api\//);
  assert.doesNotMatch(src, /innerHTML|fetch\(/);
  assert.match(src, /kit\.frame\(/);
  assert.match(src, /kit\.testButton\(/);
});

test("the Connect window answers connected after a passing test, through its own route", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  assert.equal(doc.querySelector(".ck-key"), null, "no key box: the sample needs no key");
  assert.ok((el(doc, "[data-ck-veil]").getAttribute("style") ?? "").includes("backdrop-filter:blur"));
  el(doc, ".ck-test").click();
  await settle();
  assert.deepEqual(calls, [{ url: "/api/v3/connections/people-search/sample/test", body: {} }]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

test("the Connect window answers failed with the reason after a failing test", async () => {
  const { doc, done } = await render({ state: "failed", reason: "the invented roster could not be read" });
  el(doc, ".ck-test").click();
  await settle();
  assert.equal(
    el(doc, ".ck-state").textContent,
    "Not connected: the test failed: the invented roster could not be read"
  );
  assert.deepEqual(done, [{ result: "failed", reason: "the invented roster could not be read" }]);
});

test("the Connect window answers closed when it is closed", async () => {
  const { doc, done } = await render({ state: "connected" });
  el(doc, ".ck-close").click();
  assert.deepEqual(done, [{ result: "closed" }]);
});
