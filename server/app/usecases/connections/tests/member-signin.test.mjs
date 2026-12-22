/* A member's own sign-in (request-sign-in.mjs): it is refused in plain words before any write when its callback could never
   reach this app, and the action takes no member from the page. On in-memory stand-ins: no database, no outside service.
   Invented data only.
   Run: node --test server/app/usecases/connections/tests/member-signin.test.mjs */

/** @import { Database, Rows } from "../../../db/database.mjs" */
/** @typedef {{ name?: string, code?: string, field?: string | null, message: string }} Thrown */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseActionInput } from "../../../../../src/contracts/index.mjs";
import { callbackUnreachable } from "../config.mjs";
import { requestSignIn } from "../index.mjs";

const SET = {
  APP_UNIPILE_DSN: "https://api.example.com:443",
  APP_UNIPILE_API_KEY: "invented",
  APP_UNIPILE_NOTIFY_SECRET: "invented"
};

test("the callback cannot reach this app from this machine or a private network, unless a public address is set", () => {
  for (const o of [
    "http://localhost:8080",
    "http://127.0.0.1:3000",
    "http://[::1]:8080",
    "http://192.168.1.20",
    "http://10.0.0.5:80",
    "http://172.20.0.2",
    "http://moonshine.local",
    "http://[fd12:3456:789a::1]:8080",
    "http://[fc00::5]",
    "http://[fe80::1]",
    "http://[FEBF::9]",
    "http://[::]"
  ]) {
    assert.equal(callbackUnreachable(o, {}), true, o);
    assert.equal(callbackUnreachable(o, { APP_PUBLIC_URL: "https://app.example.com" }), false, o);
  }
  for (const o of [
    "https://app.example.com",
    "http://172.32.0.1",
    "https://moonshine.example.org:8443",
    "http://[2001:db8::1]",
    "http://[fec0::1]",
    "http://[fc::1]"
  ])
    assert.equal(callbackUnreachable(o, {}), false, o);
});

test("a sign-in whose callback could never arrive is refused, field origin, before any statement or request", async () => {
  /** @type {Database} */
  const db = {
    configured: true,
    query: async () => {
      throw new Error("a statement was made");
    },
    transaction: async () => {
      throw new Error("a statement was made");
    },
    close: async () => {}
  };
  const unipile = {
    requestSignInLink: async () => {
      throw new Error("Unipile was asked");
    }
  };
  await assert.rejects(
    requestSignIn(
      db,
      { memberId: "member-lena", product: "LinkedIn", origin: "http://localhost:8080", env: SET },
      { unipile, publish() {} }
    ),
    (/** @type {Thrown} */ e) => e.code === "unavailable" && e.field === "origin" && /APP_PUBLIC_URL/.test(e.message)
  );
});

test("a request that came to a public host signs in as before: the callback names that host", async () => {
  /** @type {object[]} */
  const rows = [];
  /**
   * @template R
   * @overload
   * @param {string} sql
   * @param {unknown[]} [p]
   * @returns {Promise<Rows<R>>}
   */
  /** @param {string} sql @param {unknown[]} [p] @returns {Promise<{ rows: object[], rowCount?: number }>} */
  const query = async (sql, p = []) => {
    if (sql.startsWith("select * from connection where member_id")) return { rows: [...rows] };
    rows.push({
      id: p[0],
      memberId: p[1],
      provider: p[2],
      product: p[3],
      messagingAccountId: null,
      state: "not connected",
      sample: false
    });
    return { rows: [rows.at(-1)] };
  };
  /** @type {{ asked: Parameters<typeof import("../../../../../connectors/messaging/unipile/lib/hosted-link.mjs").requestSignInLink>[0] | null }} */
  const seen = { asked: null };
  const unipile = {
    requestSignInLink: async (/** @type {NonNullable<typeof seen.asked>} */ input) => {
      seen.asked = input;
      return {
        url: "https://example.com/hosted/invented",
        expiresAt: "2026-12-19T12:30:00Z",
        product: input.product,
        kind: /** @type {const} */ ("create")
      };
    }
  };
  /** @type {Database} */
  const db = { configured: true, query, transaction: fn => fn({ query }), close: async () => {} };
  const r = await requestSignIn(
    db,
    { memberId: "member-lena", product: "LinkedIn", origin: "https://moonshine.example.org", env: SET },
    { unipile, publish() {} }
  );
  assert.equal(r.link.url, "https://example.com/hosted/invented");
  const asked = seen.asked;
  assert.ok(asked);
  assert.ok(asked.notifyUrl);
  assert.match(asked.notifyUrl, /^https:\/\/moonshine\.example\.org\/api\/connections\/unipile-notify\?c=/);
  assert.equal(asked.memberId, "member-lena");
});

test("the sign-in action takes the product only: a member named by the page is refused", () => {
  assert.equal(parseActionInput("connect-connection", { product: "LinkedIn" }).success, true);
  assert.equal(
    parseActionInput("connect-connection", { product: "LinkedIn", memberId: "member-other" }).success,
    false
  );
});
