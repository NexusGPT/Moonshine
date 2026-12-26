/* A LinkedIn sign-in through the messaging connector's own sign-in link (request-sign-in.ts), on an in-memory stand-in of
   the connection tables: no database, no Unipile variable, no callback. Invented data only.
   Run: node --test server/app/usecases/connections/tests/sign-in-link.test.ts */

import type { Database, Rows } from "../../../db/database.ts";
export type ConnectionRow = {
  id: string;
  memberId: string;
  provider: string;
  product: string;
  messagingAccountId: string | null;
  state: string;
};
export type Thrown = { name?: string; code?: string; message: string };
import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectorError } from "../../../../connectors/errors.ts";
import { requestSignIn, apiErrorOf, readConnectSignin, signsInItself } from "../index.ts";
import { SIGN_IN_VARS } from "../constants.ts";
import { PENDING_KEY } from "../request-sign-in.ts";
import { runMessagingEvents } from "../../../schedule/messaging-events.ts";

const NOW = new Date("2026-12-19T12:00:00Z");
const LINK = { id: "cnl_1", url: "https://example.com/connect/cnl_1", expiresAt: "2026-12-19T12:30:00Z" };

/** The connection rows and events, in memory, answering the statements of the sign-in and of the state report, and the
    app_state rows (the kept sign-in links, the events job's cursor). */
function tables(rows: ConnectionRow[] = []) {
  const events: { connectionId: string; kind: string }[] = [];
  const state: Map<string, { [key: string]: unknown }> = new Map();
  function query<R>(sql: string, p?: unknown[]): Promise<Rows<R>>;
  async function query(sql: string, p: unknown[] = []): Promise<{ rows?: unknown[]; rowCount?: number }> {
    if (sql.trimStart().startsWith("create table if not exists app_state")) return { rows: [] };
    if (sql.startsWith("select value, updated_at::text as at from app_state where key"))
      return { rows: state.has(String(p[0])) ? [{ value: structuredClone(state.get(String(p[0]))), at: "x" }] : [] };
    if (sql.startsWith("insert into app_state")) {
      state.set(
        String(p[0]),
        /app_state\.value \|\| excluded\.value/.test(sql)
          ? { ...state.get(String(p[0])), ...JSON.parse(String(p[1])) }
          : JSON.parse(String(p[1]))
      );
      return { rowCount: 1 };
    }
    if (sql.startsWith("update app_state set value = value - $2::text")) {
      const v = state.get(String(p[0]));
      if (v) delete v[String(p[1])];
      return { rowCount: v ? 1 : 0 };
    }
    if (sql.startsWith("select * from connection where provider_account_id"))
      return { rows: rows.filter(r => r.messagingAccountId === p[0]).map(r => ({ ...r })) };
    if (sql.startsWith("select * from connection where member_id"))
      return { rows: rows.filter(r => r.memberId === p[0]).map(r => ({ ...r })) };
    if (sql.startsWith("select * from connection where id"))
      return { rows: rows.filter(r => r.id === p[0]).map(r => ({ ...r })) };
    if (sql.startsWith("insert into connection (")) {
      const r: ConnectionRow = {
        id: String(p[0]),
        memberId: String(p[1]),
        provider: String(p[2]),
        product: String(p[3]),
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
      events.push({ connectionId: String(p[1]), kind: String(p[2]) });
      return { rowCount: 1 };
    }
    throw new Error(`a statement the stand-in does not know: ${sql}`);
  }
  const transaction: Database["transaction"] = fn => fn({ query });
  return { configured: true, query, transaction, close: async () => {}, rows, events, state };
}

/** A messaging connector with its own sign-in link; `states` are the answers of readSignInLink, in order. */
function connector(states: (Error | { state: string; accountId: string | null })[]) {
  const asked: [string, unknown][] = [];
  return {
    asked,
    signInLink: async (input: { member: string; accountId?: string }) => {
      asked.push(["link", input]);
      return LINK;
    },
    readSignInLink: async (input: { id: string }) => {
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
type Published = [string, { payload: { state?: string } }][];
const ports = (c, published: Published = []) => ({
  unipile,
  publish: (to, ev) => published.push([to, ev]),
  messaging: async () => c,
  wait: async () => {}
});

test("a first LinkedIn sign-in: the connector's link with no Unipile variable and no callback; once used, the row holds the account and is connected", async () => {
  const db = tables(),
    published: Published = [];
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

test("an account the service no longer has (another team's key, or removed there) is signed in as a new one; any other refusal is told", async () => {
  const row = (): ConnectionRow => ({
    id: "conn-1",
    memberId: "member-lena",
    provider: "linkedin",
    product: "LinkedIn",
    messagingAccountId: "acc_old",
    state: "stopped"
  });
  const ask = {
    memberId: "member-lena",
    product: "LinkedIn",
    origin: "http://localhost:8080",
    now: NOW,
    env: {}
  } as const;
  const refusing = (e: ConnectorError) => {
    const c = connector([{ state: "used", accountId: "acc_new" }]);
    return {
      ...c,
      signInLink: async (input: { member: string; accountId?: string }) => {
        if (input.accountId) throw e;
        return c.signInLink(input);
      }
    };
  };
  const db = tables([row()]);
  const r = await requestSignIn(db, ask, ports(refusing(new ConnectorError("not-found"))));
  assert.equal(r.link.kind, "create");
  await r.watched;
  assert.deepEqual([db.rows[0].messagingAccountId, db.rows[0].state], ["acc_new", "connected"]);
  await assert.rejects(
    requestSignIn(tables([row()]), ask, ports(refusing(new ConnectorError("refused")))),
    (e: Thrown) => e.code === "refused"
  );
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
const restart = (c, published: Published = []) => ({ ...ports(c, published), wait: () => new Promise(() => {}) });
const row = db => db.rows.map(x => [x.memberId, x.state, x.messagingAccountId]);

test("a restart mid-sign-in: the link is kept on the server, and the events job's next run reads it and connects the member", async () => {
  const db = tables(),
    published: Published = [];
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
  const ev = {
    id: "evt_9",
    at: "2026-12-19T12:05:00.000Z",
    type: "account",
    accountId: "acc_7",
    state: "connected",
    reason: null,
    linkId: LINK.id
  } as const;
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
  const cases: [unknown, "LinkedIn" | "Outlook"][] = [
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
      (e: Thrown) => e.code === "unavailable" && /APP_UNIPILE_DSN/.test(e.message)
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
  const asked: unknown[][] = [];
  function query<R>(sql: string, p?: unknown[]): Promise<Rows<R>>;
  async function query(sql: string, p: unknown[] = []): Promise<{ rows: object[] }> {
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
  }
  const db = { query };
  const d = await readConnectSignin(db, { memberId: "member-lena", product: "LinkedIn", env: {}, own: true });
  assert.deepEqual([asked[0][2], d.state, d.kind], [true, "connected", "reconnect"]);
  await readConnectSignin(db, { memberId: "member-lena", product: "LinkedIn", env: {} });
  assert.equal(asked[1][2], false, "without its own sign-in, only sample rows show until Unipile is set");
  /* ready: Connect would open a sign-in page; the page draws no card without it */
  const ready = async (given: { own?: boolean; env?: NodeJS.Dict<string> }) =>
    (await readConnectSignin(db, { memberId: "member-lena", product: "LinkedIn", env: {}, ...given })).ready;
  const typed = Object.fromEntries(SIGN_IN_VARS.map(name => [name, "invented"]));
  assert.deepEqual([await ready({ own: true }), await ready({}), await ready({ env: typed })], [true, false, true]);
  assert.deepEqual(
    [signsInItself(connector([])), signsInItself({ send: async () => ({}) }), signsInItself(null)],
    [true, false, false]
  );
});

test("a sign-in the messaging service refuses says why, and one with no key says who types it; only a server without its settings is not set up", async () => {
  const said = async (fault: Error | null) => {
    const signInLink = async () => {
      throw fault;
    };
    const db = tables();
    return requestSignIn(
      db,
      { memberId: "member-lena", product: "LinkedIn", origin: "https://example.com", now: NOW, env: {} },
      {
        unipile: { requestSignInLink: async () => assert.fail("not asked") },
        publish: () => {},
        messaging: fault ? async () => ({ signInLink, readSignInLink: async () => ({ state: "pending" }) }) : null
      }
    ).then(
      () => assert.fail("a link came"),
      e => apiErrorOf(e)
    );
  };
  assert.deepEqual(await said(new ConnectorError("refused", "the team is full: remove an account there")), {
    code: "refused",
    message: "The sign-in could not start: the team is full: remove an account there.",
    field: null
  });
  assert.match((await said(new ConnectorError("not-connected", "APP_X")))?.message ?? "", /administrator types it/);
  const silent = await said(new ConnectorError("unavailable"));
  assert.deepEqual([silent?.code, silent?.field], ["unavailable", null]);
  assert.equal((await said(null))?.field, "setup");
});
