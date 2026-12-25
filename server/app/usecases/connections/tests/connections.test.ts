/* Contract tests of the connections part, against the real router over HTTP on a scratch database.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/connections/tests/*.test.ts'
   DATABASE_URL only names the server: the tests write to their own scratch database. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { connectSigninReadSchema } from "../../../../../src/contracts/screens/api-connections.ts";
import { actionResultSchema } from "../../../../../src/contracts/index.ts";
import { MAILS_READ_ROUTE } from "../../../../../connectors/messaging/unipile/lib/constants.ts";
import { deps } from "../../../routes/connections/_deps.ts";
import { loadSettings } from "../../../../settings/load.ts";
import { KEYS_DOC } from "../connector-keys.ts";
import { seal } from "../../../adapters/providers/store.ts";
import { signToken, testConnection, CONNECTIONS } from "../index.ts";
import { startHarness, CONFIGURED, KEY, SECRET } from "./_harness.ts";

let h;
const LENA = "member-lena";
const count = async (sql, p: string[] = []) => (await h.rows(sql, p))[0].n;
const events = id => count("select count(*)::int as n from connection_event where connection_id = $1", [id]);

/** Lena's three rows on the double's invented accounts, connected, not sample. */
async function wireLenaToDouble() {
  const ids = { li: "acc-li-ok", rec: "acc-li-seat", out: "acc-ol-creds" };
  for (const [k, acc] of Object.entries(ids)) {
    await h.db.query(
      "update connection set provider_account_id = $2, state = 'connected', sample = false, last_test_at = null where id = $1",
      [`conn-${LENA}-${k}`, acc]
    );
  }
}

describe("api-connections", () => {
  before(async () => {
    h = await startHarness();
  });
  after(async () => {
    const left = await h.close();
    assert.equal(left, 0, "a scratch database was left behind");
  });

  describe("Unipile not configured: sample accounts, sign-in unavailable", () => {
    before(async () => {
      await h.load("J7");
      deps.env = {};
    });

    it("connect-signin: sign in again on the stopped Recruiter line", async () => {
      const r = await h.call("GET", "/api/screens/connect-signin?a=rec");
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.sql, "2");
      const d = connectSigninReadSchema.parse(r.body).data;
      assert.deepEqual(
        [d.product, d.provider, d.kind, d.state, d.stoppedAt],
        ["LinkedIn Recruiter", "LinkedIn", "reconnect", "stopped", "2026-12-03T08:12:00.000Z"]
      );
    });

    it("connect-connection answers unavailable with the missing variable's name and writes nothing", async () => {
      const before = await count("select count(*)::int as n from connection");
      const r = await h.call("POST", "/api/actions/connect-connection", { body: { product: "LinkedIn" } });
      assert.equal(r.status, 503);
      assert.equal(r.body.ok, false);
      assert.equal(r.body.error.code, "unavailable");
      assert.match(r.body.error.message, /APP_UNIPILE_DSN/);
      assert.equal(await count("select count(*)::int as n from connection"), before);
      assert.equal(h.double.requests.length, 0);
    });
  });

  describe("Unipile not configured, a messaging connector that signs members in itself: their real row shows", () => {
    const was = deps.messaging;
    before(async () => {
      await h.load("J7");
      deps.env = {};
      deps.messaging = async () => ({
        signInLink: async () => ({}),
        readSignInLink: async () => ({ state: "pending", accountId: null })
      });
      await h.db.query(
        "update connection set sample = false, state = 'connected', provider_account_id = 'acc_invented_li' where id = $1",
        [`conn-${LENA}-li`]
      );
    });
    after(() => {
      deps.messaging = was;
    });

    it("connect-signin: the member's own LinkedIn row reads connected", async () => {
      const r = await h.call("GET", "/api/screens/connect-signin?a=li");
      assert.equal(connectSigninReadSchema.parse(r.body).data.state, "connected");
    });
  });

  describe("sign-in with the address and the key typed on Connections, and nothing of Unipile on the server", () => {
    before(async () => {
      await h.load("J6");
      loadSettings().connectors.messaging = "unipile";
      const APP_KEYS_SECRET = Buffer.alloc(32, 7).toString("base64");
      deps.env = { APP_KEYS_SECRET, APP_PUBLIC_URL: CONFIGURED.APP_PUBLIC_URL };
      const id = "messaging/unipile",
        typed = [CONFIGURED.APP_UNIPILE_DSN, KEY].map(encodeURIComponent).join("|");
      await h.db.query("insert into app_state (key, value) values ($1, $2::jsonb)", [
        KEYS_DOC,
        JSON.stringify({ [id]: { box: seal(Buffer.alloc(32, 7), id, typed) } })
      ]);
    });
    after(() => {
      loadSettings().connectors.messaging = "dry-run";
      return h.db.query("delete from app_state where key = $1", [KEYS_DOC]);
    });

    it("a member signs in, and the callback connects their account", async () => {
      const r = await h.call("POST", "/api/actions/connect-connection", { body: { product: "LinkedIn" } });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const sent = h.double.requests.find(q => q.line === "POST /api/v1/hosted/accounts/link");
      const back = new URL(sent.body.notify_url);
      const done = await h.call("POST", back.pathname + back.search, {
        person: null,
        body: { status: "CREATION_SUCCESS", account_id: "acc-li-ok", name: LENA }
      });
      assert.equal(done.status, 200, JSON.stringify(done.body));
      const test = await deps.lastSelfTest;
      assert.ok(test && typeof test === "object" && "kind" in test);
      assert.equal(test.kind, "test passed");
      const mine = await h.call("GET", "/api/screens/connect-signin?a=li");
      assert.equal(mine.body.data.state, "connected");
    });
  });

  describe("sign-in: link, callback, the test that runs by itself", () => {
    before(async () => {
      await h.load("J6");
      deps.env = { ...CONFIGURED };
    });

    it("connect-connection returns a sign-in link whose callback names the account and is signed", async () => {
      const r = await h.call("POST", "/api/actions/connect-connection", { body: { product: "LinkedIn" } });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const res = actionResultSchema.parse(r.body);
      assert.ok(res.ok);
      const link = res.changes.find(c => c.field === "signInLink");
      assert.ok(link);
      const after = link.after;
      assert.ok(typeof after === "object" && after !== null && !Array.isArray(after));
      assert.match(String(after.url), /^https:\/\//);
      const sent = h.double.requests.find(q => q.line === "POST /api/v1/hosted/accounts/link");
      assert.equal(sent.body.name, LENA);
      assert.equal(
        sent.body.notify_url,
        `http://app.invented.test${CONNECTIONS.NOTIFY_PATH}?c=conn-member-lena-li&t=${signToken("notify", "conn-member-lena-li", CONFIGURED)}`
      );
    });

    it("the sign-in callback connects the line, writes one event, publishes once, then a test line", async () => {
      const id = "conn-member-lena-li";
      const before = await events(id);
      h.published.length = 0;
      const t = signToken("notify", id, CONFIGURED);
      const r = await h.call("POST", `${CONNECTIONS.NOTIFY_PATH}?c=${id}&t=${t}`, {
        person: null,
        body: { status: "CREATION_SUCCESS", account_id: "acc-li-ok", name: LENA }
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const [row] = await h.rows("select state, provider_account_id, last_sync_at from connection where id = $1", [id]);
      assert.deepEqual(
        [row.state, row.messagingAccountId, row.lastSyncAt],
        ["connected", "acc-li-ok", "2026-12-03T14:42:00.000Z"]
      );
      assert.equal(
        await count("select count(*)::int as n from connection_event where connection_id = $1 and kind = 'connected'", [
          id
        ]),
        before + 1
      );
      await deps.lastSelfTest;
      // One publish for the report, then one for the test line that ran by itself.
      assert.deepEqual(
        h.published.map(p => [p.to, p.event, p.payload.state]),
        [
          [LENA, "connection.changed", "connected"],
          [LENA, "connection.changed", "connected"]
        ]
      );
      const [test] = await h.rows(
        "select kind, detail from connection_event where connection_id = $1 and kind like 'test%'",
        [id]
      );
      assert.equal(test.kind, "test passed");
      assert.equal(test.detail.reads[0].what, "own profile");
    });

    it("a callback with a wrong token or another member's name changes nothing", async () => {
      const id = "conn-member-lena-out";
      const before = await events(id);
      const bad = await h.call("POST", `${CONNECTIONS.NOTIFY_PATH}?c=${id}&t=forged`, {
        person: null,
        body: { status: "CREATION_SUCCESS", account_id: "acc-ol-creds", name: LENA }
      });
      assert.equal(bad.status, 403);
      const t = signToken("notify", id, CONFIGURED);
      const other = await h.call("POST", `${CONNECTIONS.NOTIFY_PATH}?c=${id}&t=${t}`, {
        person: null,
        body: { status: "CREATION_SUCCESS", account_id: "acc-ol-creds", name: "member-ruben" }
      });
      assert.equal(other.status, 403);
      const [row] = await h.rows("select state from connection where id = $1", [id]);
      assert.equal(row.state, "not connected");
      assert.equal(await events(id), before);
    });
  });

  describe("a state report writes the connection and one event and publishes it", () => {
    before(async () => {
      await h.load("J7");
      deps.env = { ...CONFIGURED };
      await wireLenaToDouble();
    });

    it("CREDENTIALS stops the account, one stopped event, one publish; the same report again writes nothing", async () => {
      const t = signToken("status", "account-status", CONFIGURED);
      const body = { AccountStatus: { account_id: "acc-ol-creds", account_type: "OUTLOOK", message: "CREDENTIALS" } };
      const id = `conn-${LENA}-out`;
      const before = await events(id);
      h.published.length = 0;
      const r = await h.call("POST", `${CONNECTIONS.STATUS_PATH}?t=${t}`, { person: null, body });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const [row] = await h.rows("select state from connection where id = $1", [id]);
      assert.equal(row.state, "stopped");
      assert.equal(await events(id), before + 1);
      const [ev] = await h.rows(
        "select kind, reason from connection_event where connection_id = $1 order by at desc, id desc limit 1",
        [id]
      );
      assert.deepEqual([ev.kind, ev.reason.startsWith("CREDENTIALS")], ["stopped", true]);
      assert.deepEqual(
        h.published.map(p => [p.to, p.payload.connectionId, p.payload.state]),
        [[LENA, id, "stopped"]]
      );
      const again = await h.call("POST", `${CONNECTIONS.STATUS_PATH}?t=${t}`, { person: null, body });
      assert.equal(again.status, 200);
      assert.equal(await events(id), before + 1);
      assert.equal(h.published.length, 1);
      const forged = await h.call("POST", `${CONNECTIONS.STATUS_PATH}?t=nope`, { person: null, body });
      assert.equal(forged.status, 403);
    });
  });

  /** The test the sign-in callback starts by itself, on one account of Lena. */
  const runTest = (connectionId: string) =>
    testConnection(
      h.db,
      { memberId: LENA, connectionId, now: deps.now(), env: deps.env },
      { unipile: deps.unipile, publish: deps.publish }
    );

  describe("Test runs one read per product and writes a test line", () => {
    before(async () => {
      await h.load("J7");
      deps.env = { ...CONFIGURED };
      await wireLenaToDouble();
    });

    const cases = [
      ["li", "GET /api/v1/accounts/acc-li-ok", "own profile"],
      ["rec", "POST /api/v1/linkedin/search", "1 Recruiter search"],
      ["out", `GET ${MAILS_READ_ROUTE}`, "5 newest mails"]
    ];
    for (const [k, line, what] of cases) {
      it(`${what}: exactly one read (${line}) and one test line`, async () => {
        const id = `conn-${LENA}-${k}`;
        const before = await count(
          "select count(*)::int as n from connection_event where connection_id = $1 and kind like 'test%'",
          [id]
        );
        h.double.requests.length = 0;
        h.published.length = 0;
        await runTest(id);
        assert.deepEqual(
          h.double.requests.map(q => q.line),
          [line]
        );
        const tests = await h.rows(
          "select kind, detail, at from connection_event where connection_id = $1 and kind like 'test%' order by at desc, id desc",
          [id]
        );
        assert.equal(tests.length, before + 1);
        assert.deepEqual(
          [tests[0].kind, tests[0].detail.reads.length, tests[0].detail.reads[0].what],
          ["test passed", 1, what]
        );
        const [row] = await h.rows("select last_test_at from connection where id = $1", [id]);
        assert.equal(row.lastTestAt, "2026-12-03T14:42:00.000Z");
        assert.equal(h.published.length, 1);
      });
    }

    it("a colleague's account is refused before any read (Moonshine never uses a colleague's seat)", async () => {
      h.double.requests.length = 0;
      await assert.rejects(runTest("conn-member-ruben-rec"), { code: "forbidden" });
      assert.equal(h.double.requests.length, 0);
    });
  });

  describe("no route stores or returns a password", () => {
    it("the connection table has no secret column; no answer or log line holds a password key, the key, the secret or the link", async () => {
      const cols = (
        await h.rows("select column_name from information_schema.columns where table_name = 'connection'")
      ).map(r => r.columnName);
      assert.ok(cols.length > 0);
      assert.ok(!cols.some(c => /pass|secret|cookie|token|key/i.test(c)), cols.join(","));
      const secretKey = /"(password|passwd|secret|cookie|token|apiKey|api_key)"\s*:/i;
      assert.ok(h.bodies.length > 0, "the answers of the tests above were collected");
      for (const b of h.bodies) {
        assert.ok(!secretKey.test(b), `an answer carries a secret key: ${b.slice(0, 200)}`);
        assert.ok(!b.includes(KEY) && !b.includes(SECRET), "an answer carries the key or the secret");
      }
      for (const line of h.logs) {
        assert.ok(!line.includes(KEY) && !line.includes(SECRET), "a log line carries the key or the secret");
        assert.ok(!/account\.unipile\.com\//.test(line), "a log line carries the sign-in link");
      }
    });
  });
});
