/* Tests of the real CRM adapter that the shared contract test does not hold. Fake CRM tool, invented
   values, no network, no database.
   Run: node --test server/app/adapters/crm/tests/real.test.mjs */

import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { startFakeCrm } from "./fake-crm.mjs";
import { createCrmAdapter, CrmAdapterError, MAX_ROWS } from "../index.ts";
import { createCrmPort, crmMode, decodeCrmRecordId, wireCrmExecute } from "../select.ts";
import { encodeRealRecordId } from "../record-id.ts";

const NOW = () => new Date("2026-12-03T10:00:00Z");
const CANARY = "CANARY-BODY-7f3e";
let fake;
let lines;
let saved;

const make = (over = {}) =>
  createCrmAdapter({
    execute: (a, i) => fake.execute(a, i),
    now: NOW,
    writes: true,
    units: { "Unit North": { perimeterPoles: 31 } },
    findNeed: async () => ({ id: "n" }),
    ...over
  });
async function rejectsCode(promise, code) {
  await assert.rejects(promise, e => e instanceof CrmAdapterError && e.code === code);
}

describe("real CRM adapter: beyond the contract", () => {
  beforeEach(() => {
    fake = startFakeCrm();
    lines = [];
    saved = { error: console.error, log: console.log, warn: console.warn, info: console.info };
    for (const k of Object.keys(saved)) console[k] = (...a) => lines.push(a.map(String).join(" "));
  });
  afterEach(() => {
    Object.assign(console, saved);
  });

  it("a write or an undo without writes: true makes 0 calls and answers unavailable", async () => {
    const crm = make({ writes: false });
    await rejectsCode(crm.writeInterviewRecord({ personId: "candidate:8", needId: "n", notes: "x" }), "unavailable");
    const id = encodeRealRecordId({ a: "5001", p: "candidate:8", at: "2026-12-03T10:00:00.000Z" });
    const u = await crm.undoRecord(id);
    assert.equal(u.ok, false);
    assert.equal(u.error.code, "unavailable");
    assert.equal(fake.calls.length, 0, `calls made: ${fake.calls.map(c => c.action).join(",")}`);
  });

  it("every search asks one page of at most 50 rows, whatever the caller wants", async () => {
    const crm = make();
    await crm.listBench({ unit: "Unit North" });
    await crm.listBench({ unit: "Unit South" });
    await crm.listPastCandidates({ text: "" });
    await crm.listPastCandidates({ text: "sander" });
    const searches = fake.calls.filter(c => c.action.startsWith("search"));
    assert.equal(searches.length, 4);
    for (const c of searches) {
      assert.ok(
        Number(c.input.maxResults) <= MAX_ROWS && Number(c.input.maxResults) >= 1,
        `maxResults ${c.input.maxResults}`
      );
      assert.equal(c.input.page, 1);
    }
    assert.equal(MAX_ROWS, 50);
    const empty = searches.find(c => c.action === "searchCandidates" && !("keywords" in c.input));
    assert.ok(empty, "an empty text sends no keywords");
  });

  it("an upstream error, a missing data or a broken row gives the adapter's error, never a row", async () => {
    const crm = make();
    fake.state.override.searchResources = { errors: [{ status: "500", detail: CANARY }] };
    await rejectsCode(crm.listBench({ unit: "Unit North" }), "unavailable");
    fake.state.override.searchCandidates = { meta: { totals: { rows: 1 } } };
    await rejectsCode(crm.listPastCandidates({ text: "" }), "internal");
    fake.state.override.searchCandidates = {
      meta: {},
      data: [{ id: "77", type: "candidate", attributes: { firstName: "", lastName: "" } }],
      included: []
    };
    await rejectsCode(crm.listPastCandidates({ text: "" }), "internal");
    fake.state.override.getCandidate = { errors: [{ status: "422", detail: CANARY }] };
    await rejectsCode(crm.getRecord("candidate:8"), "refused");
    const thrown = Object.assign(new Error(`transport broke ${CANARY}`), { code: "ECONNRESET" });
    fake.state.override.searchCandidates = thrown;
    await rejectsCode(crm.listPastCandidates({ text: "" }), "unavailable");
  });

  it("no log line holds an input or an answer body", async () => {
    const crm = make();
    fake.state.resources[0].attributes.firstName = CANARY;
    fake.state.override.searchResources = { errors: [{ status: "500", title: CANARY, detail: CANARY }] };
    await rejectsCode(crm.listBench({ unit: CANARY }), "unavailable");
    fake.state.override.searchCandidates = {
      meta: {},
      data: [{ id: "77", type: "candidate", attributes: { firstName: "", lastName: "", title: CANARY } }],
      included: []
    };
    await crm.listPastCandidates({ text: CANARY }).catch(() => {});
    fake.state.override.createAction = Object.assign(new Error(CANARY), { code: CANARY });
    await crm.writeInterviewRecord({ personId: "candidate:8", needId: "n", notes: `${CANARY} notes` }).catch(() => {});
    await make({ execute: null })
      .getRecord("candidate:8")
      .catch(() => {});
    assert.ok(lines.length >= 4, `log lines were written (${lines.length})`);
    for (const l of lines) assert.ok(!l.includes(CANARY), `a log line holds a body: ${l.replace(CANARY, "<canary>")}`);
  });

  it("an unknown id: the tool's not-found error and the older 404 result both read as no record", async () => {
    const crm = make();
    assert.equal(await crm.getRecord("candidate:424242"), null, "thrown not-found");
    fake.state.notFoundAs = "result";
    assert.equal(await crm.getRecord("candidate:424242"), null, "404 in the result");
    fake.state.notFoundAs = "throw";
    await rejectsCode(crm.writeInterviewRecord({ personId: "candidate:424242", needId: "n", notes: "x" }), "not-found");
    assert.equal(fake.calls.filter(c => c.action === "createAction").length, 0);
  });

  it("a refused tool call (the tool endpoint said 401 or 403) is unavailable with the fixed words", async () => {
    const crm = make();
    fake.state.override.searchResources = Object.assign(new Error(`HTTP 403 ${CANARY}`), { code: "refused" });
    await assert.rejects(
      crm.listBench({ unit: "Unit North" }),
      e =>
        e instanceof CrmAdapterError &&
        e.code === "unavailable" &&
        e.message === "CRM did not answer. Kept here, retry later."
    );
  });

  it("a missing setting is passed on with its own message (it names variables only); any other unavailable keeps the fixed words", async () => {
    const crm = make();
    for (const msg of [
      "The firm's CRM tool is not set up: set APP_FIRM_CRM_TOOL_ID",
      "The firm's Nexus is not set up: set CRM_RELAY_API_KEY"
    ]) {
      fake.state.override.searchCandidates = Object.assign(new Error(msg), { code: "unavailable" });
      await assert.rejects(
        crm.listPastCandidates({ text: "" }),
        e => e instanceof CrmAdapterError && e.code === "unavailable" && e.message === msg
      );
    }
    fake.state.override.searchCandidates = Object.assign(new Error(`socket closed ${CANARY}`), { code: "unavailable" });
    await assert.rejects(
      crm.listPastCandidates({ text: "" }),
      e =>
        e instanceof Error &&
        "code" in e &&
        e.code === "unavailable" &&
        e.message === "CRM did not answer. Kept here, retry later."
    );
    fake.state.override.searchCandidates = Object.assign(new Error(`The firm's CRM tool is not set up ${CANARY}`), {
      code: "internal"
    });
    await assert.rejects(
      crm.listPastCandidates({ text: "" }),
      e => e instanceof Error && "code" in e && e.code === "unavailable" && !e.message.includes(CANARY),
      "the prefix counts only on an unavailable error"
    );
    for (const l of lines) assert.ok(!l.includes(CANARY), "a log line holds an error text");
  });

  it("a resource and a candidate with the same CRM number never share an id", async () => {
    const crm = make();
    fake.state.resources.find(r => r.id === "7").attributes.state = 1;
    const bench = await crm.listBench({ unit: "Unit North" });
    const past = await crm.listPastCandidates({ text: "" });
    assert.ok(bench.some(p => p.id === "resource:7"));
    assert.ok(past.some(p => p.id === "candidate:7"));
    const resource7 = await crm.getRecord("resource:7");
    assert.ok(resource7);
    assert.equal(resource7.name, "Tobit Ramsgaard");
    const candidate7 = await crm.getRecord("candidate:7");
    assert.ok(candidate7);
    assert.equal(candidate7.name, "Lieke Ostervald");
    assert.equal(await crm.getRecord("7"), null, "a bare number is not a CRM record id");
  });

  it("an Moonshine person id is never sent to CRM", async () => {
    const crm = make();
    assert.equal(await crm.getRecord("person-app-1"), null);
    await rejectsCode(crm.writeInterviewRecord({ personId: "person-app-1", needId: "n", notes: "x" }), "not-found");
    assert.equal(fake.calls.length, 0);
  });

  it("the write sends one createAction with the interview type, the time and the notes, on that person", async () => {
    const crm = make();
    const w = await crm.writeInterviewRecord({ personId: "resource:101", needId: "n", notes: " Invented notes " });
    const create = fake.calls.filter(c => c.action === "createAction");
    assert.equal(create.length, 1);
    assert.deepEqual(create[0].input, {
      data: {
        type: "action",
        attributes: { typeOf: 4, startDate: w.recordedAt, text: "Invented notes" },
        relationships: { dependsOn: { data: { id: "101", type: "resource" } } }
      }
    });
    assert.equal(w.sample, false);
    assert.deepEqual(decodeCrmRecordId(w.recordId), { id: "resource:101", at: w.recordedAt });
  });

  it("the server setting: sample by default, real on 'real', and real with nothing wired answers unavailable", async () => {
    assert.equal(crmMode({}), "sample");
    assert.equal(crmMode({ CRM_MODE: "REAL" }), "real");
    assert.equal(crmMode({ CRM_MODE: "nonsense" }), "sample");
    wireCrmExecute(null);
    const port = createCrmPort({ env: { CRM_MODE: "real" } });
    await rejectsCode(port.listBench({ unit: "Unit North" }), "unavailable");
    await rejectsCode(port.writeInterviewRecord({ personId: "candidate:8", needId: "n", notes: "x" }), "unavailable");
    const db = {
      query: async () => ({ rows: [], rowCount: 0 }),
      transaction: async () => assert.fail("a read opens no transaction")
    };
    const sample = createCrmPort({ env: {}, db });
    assert.deepEqual(await sample.listBench({ unit: "X" }), [], "the sample adapter answers from the database");
  });
});
