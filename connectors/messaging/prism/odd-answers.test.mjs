/* Answers of an odd shape the connector has always worked with: ids and times as numbers, null fields, unknown fields, a row that
   is no record in the middle of a list. Invented data; every request is answered here.
   Run: node --test connectors/messaging/prism/odd-answers.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { prismCall } from "../../_lib/prism-client/call.mjs";
import create, { LIVE_VAR } from "./index.mjs";

const TO = "https://www.linkedin.com/in/ines-vandaal-invented";
/** @type {Record<string, unknown>} */
let answers = {};
/** @type {string[]} */
let asked = [];
globalThis.fetch = async (/** @type {string | URL | Request} */ url, /** @type {RequestInit | undefined} */ init) => {
  const at = `${init?.method} ${new URL(String(url)).pathname}`;
  asked.push(at);
  return new Response(JSON.stringify(answers[at] ?? { error: { code: "not_found" } }), {
    status: at in answers ? 200 : 404
  });
};
const connector = () =>
  create({
    settings: {},
    key: "invented-odd-key",
    env: { APP_PRISM_BASE: "http://127.0.0.1:9", APP_PRISM_KEY_FILE: "/nonexistent/key", [LIVE_VAR]: "on" }
  });
/** @param {Record<string, unknown>} table */
const given = table => {
  answers = table;
  asked = [];
};
const EV = { created_at: "2026-12-18T10:00:00.000Z", extra: { any: 1 } };

test("a reply whose account id is a number keeps it; a time that is no text falls back to the event's", async () => {
  given({
    "GET /events": {
      data: [null, { ...EV, id: "e1", type: "message.received", data: { thread_id: "t1", message_id: "m1" } }, "x", 7]
    },
    "GET /threads/t1": {
      account_id: 4711,
      participant: { name: null, person: null, profile_url: TO },
      last_message: { message_id: "m1", from: "them", at: 1734516000000, text: null }
    }
  });
  const { events, after } = await connector().events({});
  assert.equal(events.length, 1);
  assert.equal(after, "e1");
  const [e] = events;
  assert.ok(e.type === "reply");
  assert.deepEqual([String(e.accountId), e.at, e.text], ["4711", EV.created_at, ""]);
  assert.deepEqual(e.from, { name: null, profileUrl: TO });
});

test("threads: a time as a number is kept, a null last message reads the thread's own time, rows with no text id are left out", async () => {
  given({
    "GET /threads": {
      data: [
        { id: "t1", last_message: { at: 1734516000000, text: 42, from: "them" }, extra: 1 },
        null,
        { id: 5 },
        { id: "t2", last_message: null, updated_at: 1734516000001 }
      ]
    }
  });
  const { threads } = await connector().listThreads({});
  assert.deepEqual(
    threads.map(t => [t.id, t.with, String(t.last.at), t.last.from, String(t.last.text)]),
    [
      ["t1", "someone", "1734516000000", "them", "42"],
      ["t2", "someone", "1734516000001", "me", ""]
    ]
  );
});

test("a sign-in link's end as a number, daily limits as text, an account status that is no text", async () => {
  given({
    "POST /accounts/connect-links": { id: "l1", url: "https://example.test/l1", expires_at: 1734516000000 },
    "GET /accounts/a1": { id: "a1", status: 5, daily_limit: "20", message_daily_limit: 40 },
    "PATCH /accounts/a1": { daily_limit: "20", message_daily_limit: "40" }
  });
  const c = connector();
  assert.equal(String((await c.signInLink({ member: "m" })).expiresAt), "1734516000000");
  const limits = await c.setDailyLimits({ accountId: "a1", invitations: 20, messages: 40 });
  assert.deepEqual([Number(limits.invitations), Number(limits.messages)], [20, 40]);
  assert.ok(asked.includes("PATCH /accounts/a1"), "a limit as text is asked again as a number");
  await assert.rejects(c.send({ channel: "network", to: TO, text: "Invented.", account: "a1" }), {
    code: "not-connected",
    message: /\(5\)/
  });
});

test("people added with ids as numbers keep them; a row that is no record refuses the answer", async () => {
  const ask = { campaignId: "c1", people: [{ person: TO }] };
  given({
    "POST /campaigns/c1/people": { added: [{ id: 12, person: TO, extra: 1 }], skipped: [{ person: 9, reason: 3 }] }
  });
  const r = await connector().addPeople(ask);
  assert.ok("added" in r);
  assert.deepEqual([String(r.added[0].id), r.added[0].person], ["12", TO]);
  assert.deepEqual([String(r.skipped[0].person), String(r.skipped[0].reason)], ["9", "3"]);
  given({ "POST /campaigns/c1/people": { added: [{ id: "p1", person: TO }, null], skipped: [] } });
  await assert.rejects(connector().addPeople(ask));
});

test("lists: a campaign's people and metadata survive nulls and unknown fields; the shared call hands on the whole answer", async () => {
  given({
    "GET /campaigns/c1/people": { data: [null, { id: "p1", person: TO, status: null, step: null, created_at: 5 }, 3] },
    "GET /campaigns": { data: [null, { id: "c1", status: 2, metadata: { s: "1", n: 2, other: "kept" } }] }
  });
  const c = connector();
  assert.deepEqual((await c.listPeople({ campaignId: "c1" })).people, [
    { id: "p1", person: TO, active: false, done: 0, state: "going", reason: null, joinedAt: null }
  ]);
  assert.deepEqual((await c.findCampaigns({ metadata: { s: "1" } })).campaigns, [
    { id: "c1", status: "2", metadata: { s: "1", other: "kept" } }
  ]);
  const whole = { status: 1, unknown: { deep: [1] }, error: null };
  given({ "GET /x": whole });
  assert.deepEqual(await prismCall({ base: "http://127.0.0.1:9", key: "k", route: "/x" }), whole);
});
