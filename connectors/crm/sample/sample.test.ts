/* Tests of the sample CRM connector (connectors/crm/sample/): the kind's contract tests, the 10 people of
   sample/roster.json, the pages, the needs of the clients, the history, the five views, the interview record kept
   in memory, connect.test and the Connect window (in jsdom, with the kit). Every value here is invented.
   No database, no network: the connector reads the files of data/ and sample/roster.json.
   Run: node --test connectors/crm/sample/sample.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { runContract } from "../../../server/connectors/contract-tests/run.ts";
import { protectedPaths } from "../../../server/connectors/protected.ts";
import crmContract from "../../../server/connectors/contracts/crm.ts";
import create, { createSample } from "./index.ts";
import { el } from "../../../server/page-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const ROSTER = JSON.parse(readFileSync(path.join(ROOT, "sample/roster.json"), "utf8")).people;
const TODAY = () => new Date("2026-12-09T09:00:00Z");
const ids = list => list.map(x => x.id).sort();
const rejectsCode = (p, code) =>
  assert.rejects(p, e => {
    assert.ok(e instanceof Error && "code" in e);
    assert.equal(e.code, code, e.message);
    return true;
  });

test("the kind's contract tests all pass, the Connect window included", async () => {
  const results = await runContract("crm", "sample");
  assert.deepEqual(
    results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`),
    []
  );
  for (const t of [
    "loads",
    "listNeeds",
    "getNeed",
    "listPeople",
    "getPerson",
    "listClients",
    "views",
    "viewPeople",
    "not-found",
    "private-part",
    "connect-test",
    "connect-window",
    "window-calls"
  ]) {
    assert.ok(
      results.some(r => r.test === t),
      `test ${t} ran`
    );
  }
});

test("the default export is the registry's create function; it answers the connector with a label", async () => {
  assert.equal(typeof create, "function");
  const c = await create({ settings: null, env: {}, db: null });
  assert.equal(c.label, "Sample clients");
});

test("listPeople answers the 10 people of sample/roster.json, with their names, headlines, e-mails and places", async () => {
  const c = createSample({ now: TODAY });
  const { items, next } = await c.listPeople({});
  assert.equal(next, null);
  assert.deepEqual(ids(items), ids(ROSTER));
  for (const r of ROSTER) {
    const p = items.find(x => x.id === r.id);
    assert.ok(p != null);
    assert.deepEqual([p.name, p.headline, p.email, p.location], [r.name, r.headline, r.email, r.location]);
    assert.equal(p.positions[0].company, r.company, `${r.id}: the current job is at the roster's company`);
  }
});

test("listPeople pages with next and after, and query filters by name without case or accents", async () => {
  const c = createSample({ now: TODAY, pageSize: 3 });
  const seen: {
    history: { at: string; kind: string; text: string }[];
    id: string;
    name: string;
    headline: string | null;
    email: string | null;
    location: string | null;
    skills: string[];
    positions: { title: string; company: string | null; from: string | null; to: string | null }[];
  }[] = [];
  let after;
  let pages = 0;
  do {
    const out = await c.listPeople(after ? { after } : {});
    assert.ok(out.items.length <= 3);
    seen.push(...out.items);
    after = out.next ?? undefined;
    pages += 1;
  } while (after);
  assert.equal(pages, 4);
  assert.deepEqual(ids(seen), ids(ROSTER));
  assert.deepEqual(ids((await c.listPeople({ query: "  CORWIN " })).items), ["roster-2"]);
  assert.deepEqual(ids((await c.listPeople({ query: "Liéra" })).items), []);
  assert.deepEqual(ids((await c.listPeople({ query: "líora penhallow" })).items), ["roster-7"]);
  await rejectsCode(c.listPeople({ after: "not-a-cursor" }), "invalid");
});

test("listNeeds answers the open needs by default and every need with state all; each client is one of listClients", async () => {
  const c = createSample({ now: TODAY });
  const open = (await c.listNeeds({})).items;
  const all = (await c.listNeeds({ state: "all" })).items;
  assert.ok(open.length >= 3 && open.every(n => n.state === "open"));
  assert.ok(all.length > open.length && all.some(n => n.state === "won") && all.some(n => n.state === "lost"));
  const clients = (await c.listClients({})).items;
  for (const n of all)
    assert.ok(
      clients.some(k => k.id === n.client.id && k.name === n.client.name),
      `${n.id}: client ${n.client.id}`
    );
  assert.ok(clients.some(k => k.own) && clients.some(k => !k.own));
  assert.deepEqual(await c.getNeed({ id: all[0].id }), all[0]);
  await rejectsCode(c.getNeed({ id: "no-such-need" }), "not-found");
  await rejectsCode(c.listNeeds({ state: "half" }), "invalid");
});

test("getPerson carries the CRM history: positionings and actions, newest first; an unknown id is not-found", async () => {
  const c = createSample({ now: TODAY });
  const p = await c.getPerson({ id: "roster-1" });
  assert.ok(p.history.length >= 2);
  assert.ok(p.history.some(h => h.kind === "positioning") && p.history.some(h => h.kind === "call"));
  for (let i = 1; i < p.history.length; i += 1) assert.ok(p.history[i - 1].at >= p.history[i].at, "newest first");
  await rejectsCode(c.getPerson({ id: "no-such-person" }), "not-found");
  await rejectsCode(c.getPerson({}), "invalid");
});

test("views() answers the five views of question 28, and viewPeople narrows the people of each on a given day", async () => {
  const c = createSample({ now: TODAY });
  assert.deepEqual(
    (await c.views({})).map(v => v.label),
    ["Consultants", "On the bench", "Free within 60 days", "In a need", "Not contacted"]
  );
  const of = async id => ids((await c.viewPeople({ id })).items);
  assert.deepEqual(await of("consultants"), ["roster-1", "roster-2", "roster-3", "roster-4", "roster-5", "roster-6"]);
  assert.deepEqual(await of("bench"), ["roster-1", "roster-2"]);
  assert.deepEqual(await of("free-60"), ["roster-3", "roster-4"]);
  assert.deepEqual(await of("in-need"), ["roster-1", "roster-3", "roster-7"]);
  assert.deepEqual(await of("not-contacted"), ["roster-10", "roster-4", "roster-5", "roster-6", "roster-8"]);
  await rejectsCode(c.viewPeople({ id: "no-such-view" }), "not-found");
  // A later day: the bench grows, the window of 60 days moves.
  const later = createSample({ now: () => new Date("2027-01-26T09:00:00Z") });
  assert.deepEqual(ids((await later.viewPeople({ id: "bench" })).items), [
    "roster-1",
    "roster-2",
    "roster-3",
    "roster-4"
  ]);
  assert.deepEqual(ids((await later.viewPeople({ id: "free-60" })).items), ["roster-5"]);
});

test("writeInterviewRecord keeps the record in memory: getPerson shows it, another instance does not, undo inside 5 minutes only", async () => {
  let clock = Date.parse("2026-12-09T10:00:00Z");
  const c = createSample({ now: () => new Date(clock) });
  const w = await c.writeInterviewRecord({
    personId: "roster-2",
    needId: "need-brivane-1",
    notes: "  Invented notes: steady, ready in January.  "
  });
  assert.deepEqual(Object.keys(w).sort(), ["recordId", "recordedAt", "sample"]);
  assert.equal(w.sample, true);
  assert.equal(w.recordedAt, "2026-12-09T10:00:00.000Z");
  const h = (await c.getPerson({ id: "roster-2" })).history[0];
  assert.deepEqual(h, { at: w.recordedAt, kind: "interview", text: "Invented notes: steady, ready in January." });
  const other = createSample({ now: () => new Date(clock) });
  assert.ok(
    !(await other.getPerson({ id: "roster-2" })).history.some(x => x.kind === "interview"),
    "nothing is written to a file"
  );
  clock += 5 * 60_000;
  assert.deepEqual(await c.undoRecord(w.recordId), { ok: true });
  assert.ok(!(await c.getPerson({ id: "roster-2" })).history.some(x => x.kind === "interview"));
  const again = await c.undoRecord(w.recordId);
  assert.ok(again.error);
  assert.equal(again.error.code, "not-found");
  const late = await c.writeInterviewRecord({ personId: "roster-2", needId: "need-brivane-1", notes: "Kept." });
  clock += 5 * 60_000 + 1000;
  const tooLate = await c.undoRecord(late.recordId);
  assert.ok(tooLate.error);
  assert.equal(tooLate.error.code, "refused");
  await rejectsCode(
    c.writeInterviewRecord({ personId: "roster-2", needId: "need-brivane-1", notes: "   " }),
    "invalid"
  );
  await rejectsCode(
    c.writeInterviewRecord({ personId: "no-such-person", needId: "need-brivane-1", notes: "x" }),
    "not-found"
  );
  await rejectsCode(c.writeInterviewRecord({ personId: "roster-2", needId: "no-such-need", notes: "x" }), "not-found");
});

test("connect.test answers connected when the files read, failed with a reason when they do not", async () => {
  assert.deepEqual(await createSample({ now: TODAY }).connect.test(), { state: "connected" });
  const broken = createSample({ now: TODAY, dataDir: path.join(HERE, "no-such-folder") });
  const r = await broken.connect.test();
  assert.equal(r.state, "failed");
  assert.ok(r.reason != null);
  assert.match(r.reason, /sample files/);
  await rejectsCode(broken.listPeople({}), "unavailable");
});

test("the data files are invented: e-mails on example.test, no protected field, no picture", () => {
  const dir = path.join(HERE, "data");
  const files = readdirSync(dir).filter(n => n.endsWith(".json"));
  assert.deepEqual(files.sort(), ["actions.json", "clients.json", "people.json", "positionings.json"]);
  for (const f of files) {
    const json = JSON.parse(readFileSync(path.join(dir, f), "utf8"));
    assert.deepEqual(protectedPaths(json), [], f);
    const text = JSON.stringify(json);
    for (const m of text.matchAll(/[\w.+-]+@([\w.-]+)/g)) assert.equal(m[1], "example.test", `${f}: ${m[0]}`);
    assert.ok(!/"(picture|photo|avatar|image)"/i.test(text), `${f} has a picture field`);
  }
});

test("every answer has the contract's shape, and no answer carries a protected part", async () => {
  const c = createSample({ now: TODAY });
  const F = crmContract.functions;
  const people = (await c.listPeople({})).items;
  for (const p of people) assert.ok(F.getPerson.output.safeParse(await c.getPerson({ id: p.id })).success, p.id);
  for (const v of await c.views({})) {
    const out = await c.viewPeople({ id: v.id });
    assert.ok(F.listPeople.output.safeParse(out).success, v.id);
    assert.deepEqual(protectedPaths(out), []);
  }
  assert.ok(F.listNeeds.output.safeParse(await c.listNeeds({ state: "all" })).success);
});

/* The Connect window, mounted in jsdom with the kit of public/app/_kit/connect-kit.js. */
async function mountWindow(answer) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  dom.window.eval(readFileSync(path.join(ROOT, "public/app/_kit/connect-kit.js"), "utf8"));
  const prev = globalThis.document;
  globalThis.document = dom.window.document;
  const mod = await import(pathToFileURL(path.join(HERE, "connect-window.js")).href);
  const done: unknown[] = [];
  const calls: [string, unknown][] = [];
  dom.window.fetch = async (url, init) => {
    calls.push([String(url).split("/").pop() ?? "", JSON.parse(String(init?.body))]);
    return Response.json(answer);
  };
  const frame = dom.window.ConnectKit.open(mod, {
    kind: "crm",
    name: "sample",
    state: { state: "not-connected", last4: null },
    brand: { name: "Moonshine", colour: "#123456", accent: "#654321" },
    done: a => done.push({ ...a })
  });
  return {
    dom,
    frame,
    done,
    calls,
    restore: () => {
      globalThis.document = prev;
    }
  };
}

test("the Connect window: Test answers connected, or failed with the reason; the close button answers closed", async () => {
  const ok = await mountWindow({ state: "connected" });
  try {
    const doc = ok.dom.window.document;
    assert.ok(doc.querySelector("[data-ck-veil]"), "the kit's frame darkens and blurs the page");
    assert.equal(doc.querySelectorAll("button.ck-test").length, 1, "one main button");
    assert.match(doc.body.textContent, /invented/i, "the window says the data is invented");
    el(doc, "button.ck-test").click();
    await new Promise(r => setTimeout(r, 10));
    assert.deepEqual(ok.calls, [["test", {}]]);
    assert.deepEqual(ok.done, [{ result: "connected" }]);
  } finally {
    ok.restore();
  }

  const bad = await mountWindow({ state: "failed", reason: "the sample files did not read" });
  try {
    el(bad.dom.window.document, "button.ck-test").click();
    await new Promise(r => setTimeout(r, 10));
    assert.deepEqual(bad.done, [{ result: "failed", reason: "the sample files did not read" }]);
  } finally {
    bad.restore();
  }

  const shut = await mountWindow({ state: "connected" });
  try {
    el(shut.dom.window.document, "button.ck-close").click();
    assert.deepEqual(shut.done, [{ result: "closed" }]);
  } finally {
    shut.restore();
  }
});
