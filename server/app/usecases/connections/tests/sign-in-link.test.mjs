/* A LinkedIn sign-in through the messaging connector's own sign-in link (request-sign-in.mjs), on an in-memory stand-in of
   the connection tables: no database, no Unipile variable, no callback. Invented data only.
   Run: node --test server/app/usecases/connections/tests/sign-in-link.test.mjs */

/** @import { Database, Rows } from "../../../db/database.mjs" */
/** @typedef {{ id: string, memberId: string, provider: string, product: string, messagingAccountId: string | null, state: string }} ConnectionRow */
/** @typedef {{ name?: string, code?: string, message: string }} Thrown */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectorError } from "../../../../connectors/errors.mjs";
import { requestSignIn, apiErrorOf, readConnectSignin, signsInItself } from "../index.mjs";
import { PENDING_KEY } from "../request-sign-in.mjs";
import { runMessagingEvents } from "../../../schedule/messaging-events.mjs";

const NOW = new Date("2026-12-19T12:00:00Z");
const LINK = { id: "cnl_1", url: "https://example.com/connect/cnl_1", expiresAt: "2026-12-19T12:30:00Z" };

/** The connection rows and events, in memory, answering the statements of the sign-in and of the state report, and the
    app_state rows (the kept sign-in links, the events job's cursor). */
/** @param {ConnectionRow[]} [rows] */
function tables(rows = []) {
  /** @type {{ connectionId: string, kind: string }[]} */
  const events = [];
  /** @type {Map<string, { [key: string]: unknown }>} */
  const state = new Map();
  /**
   * @template R
   * @overload
   * @param {string} sql
   * @param {unknown[]} [p]
   * @returns {Promise<Rows<R>>}
   */
  /** @param {string} sql @param {string[]} [p] @returns {Promise<{ rows?: object[], rowCount?: number }>} */
  const query = async (sql, p = []) => {
    if (sql.trimStart().startsWith("create table if not exists app_state")) return { rows: [] };
    if (sql.startsWith("select value, updated_at::text as at from app_state where key"))
      return { rows: state.has(p[0]) ? [{ value: structuredClone(state.get(p[0])), at: "x" }] : [] };
    if (sql.startsWith("insert into app_state")) {
      state.set(
        p[0],
        /app_state\.value \|\| excluded\.value/.test(sql)
          ? { ...state.get(p[0]), ...JSON.parse(p[1]) }
          : JSON.parse(p[1])
      );
      return { rowCount: 1 };
    }
    if (sql.startsWith("update app_state set value = value - $2::text")) {
      const v = state.get(p[0]);
      if (v) delete v[p[1]];
      return { rowCount: v ? 1 : 0 };
    }
    if (sql.startsWith("select * from connection where provider_account_id"))
      return { rows: rows.filter(r => r.messagingAccountId === p[0]).map(r => ({ ...r })) };
    if (sql.startsWith("select * from connection where member_id"))
      return { rows: rows.filter(r => r.memberId === p[0]).map(r => ({ ...r })) };
    if (sql.startsWith("select * from connection where id"))
      return { rows: rows.filter(r => r.id === p[0]).map(r => ({ ...r })) };
    if (sql.startsWith("insert into connection (")) {
      /** @type {ConnectionRow} */
      const r = {
        id: p[0],
        memberId: p[1],
        provider: p[2],
        product: p[3],
        messagingAccountId: null,
        state: "not connected"
      };
      rows.push(r);
      return { rows: [{ ...r }] };
    }
    if (sql.startsWith("update connection set state")) {
      const r = rows.find(x => x.id === p[0]);
      assert.ok(r);
      Object.assign(r, { state: p[1], messagingAccountId: p[2] ?? r.messagingAccountId });
      return { rowCount: 1 };
    }
    if (sql.startsWith("insert into connection_event")) {
      events.push({ connectionId: p[1], kind: p[2] });
      return { rowCount: 1 };
    }
    throw new Error(`a statement the stand-in does not know: ${sql}`);
  };
  /** @type {Database["transaction"]} */
  const transaction = fn => fn({ query });
  return { configured: true, query, transaction, close: async () => {}, rows, events, state };
}

/** A messaging connector with its own sign-in link; `states` are the answers of readSignInLink, in order. */
/** @param {(Error | { state: string, accountId: string | null })[]} states */
function connector(states) {
  /** @type {[string, unknown][]} */
  const asked = [];
  return {
    asked,
    signInLink: async (/** @type {{ member: string, accountId?: string }} */ input) => {
      asked.push(["link", input]);
      return LINK;
    },
    readSignInLink: async (/** @type {{ id: string }} */ input) => {
      asked.push(["read", input]);
      const s = states.shift();
      if (s instanceof Error) throw s;
      assert.ok(s);
      return s;
    }
  };
}

const unipile = {
  requestSignInLink: async () => {
    throw new Error("Unipile was asked");
  }
};
const ports = (c, published = []) => ({
  unipile,
  publish: (to, ev) => published.push([to, ev]),
  messaging: async () => c,
  wait: async () => {}
});

test("a first LinkedIn sign-in: the connector's link with no Unipile variable and no callback; once used, the row holds the account and is connected", async () => {
  const db = tables(),
    published = [];
  const c = connector([
    { state: "pending", accountId: null },
    new ConnectorError("unavailable"),
    { state: "used", accountId: "acc_7" }
  ]);
  const r = await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    ports(c, published)
  );
  assert.deepEqual(r.link, { url: LINK.url, expiresAt: LINK.expiresAt, kind: "create", product: "LinkedIn" });
  assert.equal(r.created, true);
  assert.deepEqual(c.asked[0], ["link", { member: "member-lena" }]);
  await r.watched;
  assert.equal(c.asked.filter(([k]) => k === "read").length, 3, "a read that failed is read again");
  assert.deepEqual(
    db.rows.map(x => [x.memberId, x.state, x.messagingAccountId]),
    [["member-lena", "connected", "acc_7"]]
  );
  assert.deepEqual(db.events, [{ connectionId: r.connectionId, kind: "connected" }]);
  assert.deepEqual(
    published.map(([to, ev]) => [to, ev.payload.state]),
    [
      ["member-lena", "not connected"],
      ["member-lena", "connected"]
    ]
  );
});

test("a sign-in again names the row's account; an expired link leaves the row as it was", async () => {
  const db = tables([
    {
      id: "conn-1",
      memberId: "member-lena",
      provider: "linkedin",
      product: "LinkedIn",
      messagingAccountId: "acc_7",
      state: "stopped"
    }
  ]);
  const c = connector([{ state: "expired", accountId: null }]);
  const r = await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    ports(c)
  );
  assert.equal(r.link.kind, "reconnect");
  assert.deepEqual(c.asked[0], ["link", { member: "member-lena", accountId: "acc_7" }]);
  assert.equal(await r.watched, null);
  assert.deepEqual([db.rows[0].state, db.events.length], ["stopped", 0]);
});

test("the link is read until it expires, never after", async () => {
  const c = connector(Array.from({ length: 1000 }, () => ({ state: "pending", accountId: null })));
  const r = await requestSignIn(
    tables(),
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    ports(c)
  );
  await r.watched;
  assert.equal(c.asked.filter(([k]) => k === "read").length, (30 * 60) / 5 + 1);
});

/* a server that stops while the member signs in: the watch of the link never reads it */
const restart = (c, published = []) => ({ ...ports(c, published), wait: () => new Promise(() => {}) });
const row = db => db.rows.map(x => [x.memberId, x.state, x.messagingAccountId]);

test("a restart mid-sign-in: the link is kept on the server, and the events job's next run reads it and connects the member", async () => {
  const db = tables(),
    published = [];
  const r = await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    restart(connector([]))
  );
  assert.deepEqual(Object.keys(db.state.get(PENDING_KEY) ?? {}), [LINK.id], "the link's id is kept, not its address");
  assert.equal(JSON.stringify(db.state.get(PENDING_KEY)).includes(LINK.url), false);
  const after = connector([{ state: "used", accountId: "acc_7" }]);
  const out = await runMessagingEvents({
    db,
    messaging: { ...after, events: async () => ({ events: [], after: null, more: false }) },
    publish: (to, ev) => published.push([to, ev]),
    now: NOW
  });
  assert.match(out.note, /1 accounts changed/);
  assert.deepEqual(row(db), [["member-lena", "connected", "acc_7"]]);
  assert.deepEqual(db.state.get(PENDING_KEY), {}, "a used link is no longer kept");
  assert.equal(r.connectionId, db.rows[0].id);
});

test("a restart mid-sign-in: the account event that names the link connects the member's row", async () => {
  const db = tables();
  await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    restart(connector([]))
  );
  const ev = /** @type {const} */ ({
    id: "evt_9",
    at: "2026-12-19T12:05:00.000Z",
    type: "account",
    accountId: "acc_7",
    state: "connected",
    reason: null,
    linkId: LINK.id
  });
  await runMessagingEvents({
    db,
    messaging: { events: async () => ({ events: [ev], after: "evt_9", more: false }) },
    publish: () => {},
    now: NOW
  });
  assert.deepEqual(row(db), [["member-lena", "connected", "acc_7"]]);
  assert.deepEqual(db.state.get(PENDING_KEY), {});
});

test("a restart mid-sign-in, then Connect pressed again: the used link gives the row its account first, so the new link signs that account in again, never a second one", async () => {
  const db = tables();
  await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    restart(connector([]))
  );
  const again = connector([{ state: "used", accountId: "acc_7" }]);
  const r = await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    restart(again)
  );
  assert.deepEqual(again.asked.slice(0, 2), [
    ["read", { id: LINK.id }],
    ["link", { member: "member-lena", accountId: "acc_7" }]
  ]);
  assert.equal(r.link.kind, "reconnect");
  assert.deepEqual(row(db), [["member-lena", "connected", "acc_7"]]);
});

test("a kept link that expired is let go, by the watch and by the job; one still pending stays", async () => {
  const db = tables();
  await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    restart(connector([]))
  );
  await runMessagingEvents({
    db,
    messaging: {
      ...connector([{ state: "pending", accountId: null }]),
      events: async () => ({ events: [], after: null, more: false })
    },
    now: NOW
  });
  assert.deepEqual(Object.keys(db.state.get(PENDING_KEY) ?? {}), [LINK.id]);
  await runMessagingEvents({
    db,
    messaging: {
      ...connector([{ state: "expired", accountId: null }]),
      events: async () => ({ events: [], after: null, more: false })
    },
    now: NOW
  });
  assert.deepEqual([db.state.get(PENDING_KEY), row(db)], [{}, [["member-lena", "not connected", null]]]);
  const r = await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", now: NOW, env: {} },
    ports(connector([{ state: "expired", accountId: null }]))
  );
  await r.watched;
  assert.deepEqual(db.state.get(PENDING_KEY), {});
});

test("a connector with no sign-in link, or another product: today's flow, which needs Unipile's variables", async () => {
  /** @type {[unknown, "LinkedIn" | "Outlook"][]} */
  const cases = [
    [{ send: async () => ({}) }, "LinkedIn"],
    [connector([]), "Outlook"]
  ];
  for (const [c, product] of cases) {
    await assert.rejects(
      requestSignIn(
        tables(),
        { memberId: "member-lena", product, origin: "http://localhost:8080", now: NOW, env: {} },
        ports(c)
      ),
      (/** @type {Thrown} */ e) => e.code === "unavailable" && /APP_UNIPILE_DSN/.test(e.message)
    );
  }
});

test("a connector's refusal reaches the action as the contract's error, in the kind's own words", async () => {
  assert.deepEqual(apiErrorOf(new ConnectorError("not-connected", "a raw word of the service")), {
    code: "unavailable",
    message: "the connector has no key or no sign-in yet: open Connections",
    field: null
  });
  assert.equal(apiErrorOf(new ConnectorError("refused"))?.code, "refused");
});

test("one button for both: the member's own row shows when the connector signs in itself, with no setting of Unipile", async () => {
  /** @type {unknown[][]} */
  const asked = [];
  /**
   * @template R
   * @overload
   * @param {string} sql
   * @param {unknown[]} [p]
   * @returns {Promise<Rows<R>>}
   */
  /** @param {string} sql @param {unknown[]} [p] @returns {Promise<{ rows: object[] }>} */
  const query = async (sql, p = []) => {
    asked.push(p);
    return {
      rows: [
        {
          id: "conn-1",
          state: "connected",
          messagingAccountId: "acc_7",
          sample: false,
          stopAt: null,
          stopReason: null
        }
      ]
    };
  };
  const db = { query };
  const d = await readConnectSignin(db, { memberId: "member-lena", product: "LinkedIn", env: {}, own: true });
  assert.deepEqual([asked[0][2], d.state, d.kind], [true, "connected", "reconnect"]);
  await readConnectSignin(db, { memberId: "member-lena", product: "LinkedIn", env: {} });
  assert.equal(asked[1][2], false, "without its own sign-in, only sample rows show until Unipile is set");
  assert.deepEqual(
    [signsInItself(connector([])), signsInItself({ send: async () => ({}) }), signsInItself(null)],
    [true, false, false]
  );
});
