/* The sequences job (server/app/schedule/sequences.mjs) on the documents as the pages store them ({ v, d }), held in memory:
   the job's select and its versioned update of app_state (docs.mjs), no database. The messaging connector is a stub that
   writes down each send. Invented data only.
   Run: node --test server/app/schedule/sequences.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { runSequences } from "./sequences.mjs";

const WEDNESDAY = new Date("2026-12-09T11:03:00Z"); /* 12:03 in Brussels */
const SATURDAY = new Date("2026-12-12T11:03:00Z");

function memoryDb(docs) {
  const rows = new Map(Object.entries(docs).map(([key, value]) => [key, { value, at: "0" }]));
  let n = 0;
  return {
    doc: (key) => rows.get(key)?.value,
    async query(sql, [key, value, , at] = []) {
      if (/^select value, updated_at/.test(sql)) return { rows: rows.has(key) ? [structuredClone(rows.get(key))] : [] };
      if (/^update app_state/.test(sql)) {
        if (rows.get(key)?.at !== at) return { rowCount: 0 };
        rows.set(key, { value: JSON.parse(value), at: String(++n) });
        return { rowCount: 1 };
      }
      return { rows: [] };
    },
  };
}

/* A sequence of two e-mails for one person with an address, stored as the Sequences screen stores it. */
const world = (seq = {}, more = {}) => memoryDb({
  "x.sequences": { v: 1, d: {
    list: [{ id: "s1", name: "Planners", need: null, state: "active", sent: 0, steps: [{ ch: "out", d: 0, b: "Hello {first}, a planner role.", subj: "A planner role" }, { ch: "out", d: 4, b: "{first}, a follow-up." }], ...seq }],
    enrolled: { s1: ["roster-1"] }, runs: {}, tests: [] } },
  data: { v: 1, d: { people: [{ id: "roster-1", firstName: "Ysolde", email: "ysolde.vantreck@example.test", positions: [{ company: "Brivane", title: "Planner" }] }] } },
  ...more,
});
const messaging = (answer = () => ({ id: "m-1", state: "dry-run" }), ids = ["email", "network"]) => {
  const sends = [];
  return { sends, channels: async () => ids.map((id) => ({ id, label: id })), send: async (input) => { sends.push(input); return answer(input); } };
};
const run = (db, m, now = WEDNESDAY) => runSequences({ db, messaging: m, now });
const runOf = (db) => db.doc("x.sequences").d.runs.s1["roster-1"];

test("the job reads the screen's { v, d } document: step 1 goes as a dry run, is recorded, and a dry run is not counted as sent", async () => {
  const db = world(), m = messaging();
  const out = await run(db, m);
  assert.equal(out.ok, true, out.note);
  assert.deepEqual(m.sends, [{ channel: "email", to: "ysolde.vantreck@example.test", text: "Hello Ysolde, a planner role." }]);
  assert.equal(db.doc("x.sequences").v, 1, "written back in the envelope it was read in");
  assert.deepEqual(runOf(db).steps[0], { ch: "out", at: "12:03", on: WEDNESDAY.toISOString(), dry: true, by: "timer" });
  assert.equal(db.doc("x.sequences").d.list[0].sent, 0);
  const later = await run(db, m, new Date("2026-12-14T09:03:00Z"));
  assert.equal(m.sends.length, 1, "step 2 never follows a step 1 that went as a dry run only");
  assert.match(later.note, /1 held/);
  assert.equal(runOf(db).held, "step 1 did not go for real");
});

test("Weekdays only: nothing on Saturday; the Monday after, step 1 goes", async () => {
  const db = world(), m = messaging();
  assert.match((await run(db, m, SATURDAY)).note, /0 steps due/);
  assert.equal(m.sends.length, 0);
  await run(db, m, new Date("2026-12-14T11:03:00Z"));
  assert.equal(m.sends.length, 1);
});

test("Ask me before each send on: nothing goes, the step waits with its reason", async () => {
  const db = world({ rules: [true, true, true, true] }), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "waiting for approval: the rule \"Ask me before each send\" is on");
  assert.deepEqual(runOf(db).steps, {});
});

test("a {variable} with no value holds the step: nothing is sent with a variable taken out", async () => {
  const db = world({ steps: [{ ch: "out", d: 0, b: "Hello {first}, a role in {sector}." }] }), m = messaging();
  await run(db, m);
  assert.equal(m.sends.length, 0);
  assert.equal(runOf(db).held, "no value for {sector}");
});

test("a channel the connector does not offer holds the step: no other channel instead", async () => {
  const db = world({ steps: [{ ch: "msg", d: 0, b: "Hello {first}." }] }), m = messaging(undefined, ["email"]);
  await run(db, m);
  assert.equal(m.sends.length, 0, "no e-mail instead of the network message");
  assert.equal(runOf(db).held, "the messaging connector offers no channel for msg steps");
});

test("a need closed, or known by its place only, holds the step", async () => {
  const needs = { "x.needs": { v: "1.1", d: [{ uid: "n-1", need: "Planner", state: "closed" }] } };
  for (const [seq, why] of [[{ need: 0, needId: "n-1" }, "its need is closed"], [{ need: 0 }, "its need is not linked for certain: make the sequence again"]]) {
    const db = world(seq, needs), m = messaging();
    await run(db, m);
    assert.equal(m.sends.length, 0);
    assert.equal(runOf(db).held, why);
  }
});

test("a send that throws marks the step failed, and the next tick sends nothing", async () => {
  const db = world(), m = messaging(() => { throw new Error("the service did not answer"); });
  const out = await run(db, m);
  assert.equal(out.ok, false);
  assert.equal(runOf(db).steps[0].failed, "the service did not answer");
  await run(db, m);
  assert.equal(m.sends.length, 1, "never sent a second time");
});

test("a real send counts as sent", async () => {
  const db = world(), m = messaging(() => ({ id: "m-1", state: "sent" }));
  await run(db, m);
  assert.equal(runOf(db).steps[0].dry, false);
  assert.equal(db.doc("x.sequences").d.list[0].sent, 1);
});
