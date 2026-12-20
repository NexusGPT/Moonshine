/* A LinkedIn sign-in through the messaging connector's own sign-in link (request-sign-in.mjs), on an in-memory stand-in of
   the connection tables: no database, no Unipile variable, no callback. Invented data only.
   Run: node --test server/app/usecases/connections/tests/sign-in-link.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectorError } from "../../../../connectors/errors.mjs";
import { requestSignIn, apiErrorOf, readConnectSignin, signsInItself } from "../index.mjs";

const NOW = new Date("2026-12-19T12:00:00Z");
const LINK = { id: "cnl_1", url: "https://example.com/connect/cnl_1", expiresAt: "2026-12-19T12:30:00Z" };

/** The connection rows and events, in memory, answering the statements of the sign-in and of the state report. */
function tables(rows = []) {
  const events = [];
  const query = async (sql, p = []) => {
    if (sql.startsWith("select * from connection where member_id")) return { rows: rows.filter((r) => r.memberId === p[0]).map((r) => ({ ...r })) };
    if (sql.startsWith("select * from connection where id")) return { rows: rows.filter((r) => r.id === p[0]).map((r) => ({ ...r })) };
    if (sql.startsWith("insert into connection (")) {
      const r = { id: p[0], memberId: p[1], provider: p[2], product: p[3], messagingAccountId: null, state: "not connected" };
      rows.push(r);
      return { rows: [{ ...r }] };
    }
    if (sql.startsWith("update connection set state")) {
      const r = rows.find((x) => x.id === p[0]);
      Object.assign(r, { state: p[1], messagingAccountId: p[2] ?? r.messagingAccountId });
      return { rowCount: 1 };
    }
    if (sql.startsWith("insert into connection_event")) { events.push({ connectionId: p[1], kind: p[2] }); return { rowCount: 1 }; }
    throw new Error(`a statement the stand-in does not know: ${sql}`);
  };
  return { query, transaction: (fn) => fn({ query }), rows, events };
}

/** A messaging connector with its own sign-in link; `states` are the answers of readSignInLink, in order. */
function connector(states) {
  const asked = [];
  return {
    asked,
    signInLink: async (input) => { asked.push(["link", input]); return LINK; },
    readSignInLink: async (input) => { asked.push(["read", input]); const s = states.shift(); if (s instanceof Error) throw s; return s; },
  };
}

const unipile = { requestSignInLink: async () => { throw new Error("Unipile was asked"); } };
const ports = (c, published = []) => ({ unipile, publish: (to, ev) => published.push([to, ev]), messaging: async () => c, wait: async () => {} });

test("a first LinkedIn sign-in: the connector's link with no Unipile variable and no callback; once used, the row holds the account and is connected", async () => {
  const db = tables(), published = [];
  const c = connector([{ state: "pending", accountId: null }, new ConnectorError("unavailable"), { state: "used", accountId: "acc_7" }]);
  const r = await requestSignIn(db, { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} }, ports(c, published));
  assert.deepEqual(r.link, { url: LINK.url, expiresAt: LINK.expiresAt, kind: "create", product: "LinkedIn" });
  assert.equal(r.created, true);
  assert.deepEqual(c.asked[0], ["link", { member: "member-lena" }]);
  await r.watched;
  assert.equal(c.asked.filter(([k]) => k === "read").length, 3, "a read that failed is read again");
  assert.deepEqual(db.rows.map((x) => [x.memberId, x.state, x.messagingAccountId]), [["member-lena", "connected", "acc_7"]]);
  assert.deepEqual(db.events, [{ connectionId: r.connectionId, kind: "connected" }]);
  assert.deepEqual(published.map(([to, ev]) => [to, ev.payload.state]), [["member-lena", "not connected"], ["member-lena", "connected"]]);
});

test("a sign-in again names the row's account; an expired link leaves the row as it was", async () => {
  const db = tables([{ id: "conn-1", memberId: "member-lena", provider: "linkedin", product: "LinkedIn", messagingAccountId: "acc_7", state: "stopped" }]);
  const c = connector([{ state: "expired", accountId: null }]);
  const r = await requestSignIn(db, { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} }, ports(c));
  assert.equal(r.link.kind, "reconnect");
  assert.deepEqual(c.asked[0], ["link", { member: "member-lena", accountId: "acc_7" }]);
  assert.equal(await r.watched, null);
  assert.deepEqual([db.rows[0].state, db.events.length], ["stopped", 0]);
});

test("the link is read until it expires, never after", async () => {
  const c = connector(Array.from({ length: 1000 }, () => ({ state: "pending", accountId: null })));
  const r = await requestSignIn(tables(), { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} }, ports(c));
  await r.watched;
  assert.equal(c.asked.filter(([k]) => k === "read").length, 30 * 60 / 5 + 1);
});

test("a connector with no sign-in link, or another product: today's flow, which needs Unipile's variables", async () => {
  for (const [c, product] of [[{ send: async () => ({}) }, "LinkedIn"], [connector([]), "Outlook"]]) {
    await assert.rejects(requestSignIn(tables(), { memberId: "member-lena", product, origin: "http://localhost:8080", now: NOW, env: {} }, ports(c)),
      (e) => e.code === "unavailable" && /APP_UNIPILE_DSN/.test(e.message));
  }
});

test("a connector's refusal reaches the action as the contract's error, in the kind's own words", async () => {
  assert.deepEqual(apiErrorOf(new ConnectorError("not-connected", "a raw word of the service")),
    { code: "unavailable", message: "the connector has no key or no sign-in yet: open Connections", field: null });
  assert.equal(apiErrorOf(new ConnectorError("refused")).code, "refused");
});

test("one button for both: the member's own row shows when the connector signs in itself, with no setting of Unipile", async () => {
  const asked = [];
  const db = { query: async (sql, p) => { asked.push(p); return { rows: [{ id: "conn-1", state: "connected", messagingAccountId: "acc_7", sample: false, stopAt: null, stopReason: null }] }; } };
  const d = await readConnectSignin(db, { memberId: "member-lena", product: "LinkedIn", env: {}, own: true });
  assert.deepEqual([asked[0][2], d.state, d.kind], [true, "connected", "reconnect"]);
  await readConnectSignin(db, { memberId: "member-lena", product: "LinkedIn", env: {} });
  assert.equal(asked[1][2], false, "without its own sign-in, only sample rows show until Unipile is set");
  assert.deepEqual([signsInItself(connector([])), signsInItself({ send: async () => ({}) }), signsInItself(null)], [true, false, false]);
});
