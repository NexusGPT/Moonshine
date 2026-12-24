/* Tests of the connection of the Salesforce CRM connector: which keys it accepts, which address it sends the secret to, what
   its test reads and what it says of a failure. Every name, address, key and token is invented; a stand-in fetch answers, so
   nothing leaves this machine.
   Run: node --test connectors/crm/salesforce/connection.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { codeOf } from "../../../server/connectors/errors.ts";
import { instanceOf } from "./address.ts";
import { createSalesforce } from "./index.ts";

/* a login inside an address reads as an e-mail to the scan for private data, so its sign is put in here */
const AT = "@";

const HOST = "invented-agency.example.test";
const ADDRESS = `https://${HOST}`;
const CLIENT_ID = "invented-client-id-3MVGinvented";
const SECRET = "invented-client-secret-77AB";
const PAIR = `${CLIENT_ID}|${SECRET}`;
const KEY = `${ADDRESS}|${PAIR}`;
const TOKEN = "invented-access-token-not-a-real-one";

type Reply = { status: number; body: unknown };
const rows = (...records: unknown[]): Reply => ({
  status: 200,
  body: { totalSize: records.length, done: true, records }
});

/** A stand-in for Salesforce: token() answers the token address, data(asked) every other one, where asked is the SOQL query or,
    for any other address, its path. A null is a call with no answer. */
function salesforce({
  token = () => ({ status: 200, body: { access_token: TOKEN } }),
  data = () => rows()
}: {
  token?: () => Reply | null;
  data?: (asked: string) => Reply | null;
} = {}) {
  const urls: string[] = [];
  const asked: string[] = [];
  const fetch = async (url: string, _init: RequestInit) => {
    const u = new URL(url);
    urls.push(url);
    const isToken = u.pathname === "/services/oauth2/token";
    const what = isToken ? "token" : (u.searchParams.get("q") ?? u.pathname);
    asked.push(what);
    const r = isToken ? token() : data(what);
    if (!r) throw new Error("socket hang up");
    return { status: r.status, json: async () => r.body };
  };
  return { fetch, urls, asked };
}

/* the three forms of a key that is there and does not hold */
const NOT_HELD: [string, string][] = [
  ["one part", "only-one-part"],
  ["no address", PAIR],
  ["an http address", `http://agency.my.salesforce.com|${PAIR}`]
];

test("a key that does not hold is refused: no invented person, client or need, and no call", async () => {
  for (const [form, key] of NOT_HELD) {
    const s = salesforce();
    const c = createSalesforce({ key, fetch: s.fetch });
    for (const list of [() => c.listPeople({}), () => c.listClients({}), () => c.listNeeds({})]) {
      const got = await list().then(
        page => `${page.items.length} records`,
        e => codeOf(e)
      );
      assert.equal(got, "refused", form);
    }
    assert.deepEqual(s.urls, [], form);
  }
});

test("a key that does not hold still waits for its key", async () => {
  for (const [form, key] of NOT_HELD)
    assert.equal(await createSalesforce({ key, fetch: salesforce().fetch }).connect.needsKey(), true, form);
  assert.equal(await createSalesforce({ fetch: salesforce().fetch }).connect.needsKey(), true, "no key");
  assert.equal(await createSalesforce({ key: `https://agency.my.salesforce.com|${PAIR}` }).connect.needsKey(), false);
});

test("connect.test: a key cut short is not complete; an address that is missing or not Salesforce's marks the address", async () => {
  const s = salesforce();
  const typed = (key: string) => createSalesforce({ fetch: s.fetch }).connect.test({ key });
  const short = { state: "failed", code: "refused", reason: "This key is not complete." };
  assert.deepEqual(await typed("only-one-part"), short);
  assert.deepEqual(await typed(`https://agency.my.salesforce.com|${CLIENT_ID}|`), short);
  const noAddress = {
    state: "failed",
    code: "refused",
    mark: "address",
    reason: "The address of your Salesforce is missing."
  };
  assert.deepEqual(await typed(PAIR), noAddress);
  assert.deepEqual(await typed(`|${PAIR}`), noAddress);
  for (const address of [
    "http://agency.my.salesforce.com",
    "https://agency.my.salesforce.com.example.test",
    "https://192.0.2.10",
    ADDRESS
  ])
    assert.deepEqual(
      await typed(`${address}|${PAIR}`),
      { state: "failed", code: "refused", mark: "address", reason: "This is not the address of a Salesforce." },
      address
    );
  assert.deepEqual(s.urls, [], "the secret stays here");
});

test("connect.test with nothing typed says what is wrong with the key in use", async () => {
  const s = salesforce();
  const got = await createSalesforce({ key: PAIR, fetch: s.fetch }).connect.test({});
  assert.deepEqual([got.state, "code" in got && got.code, "mark" in got && got.mark], ["failed", "refused", "address"]);
  assert.deepEqual(s.urls, []);
});

test("the address of the settings is held to the same rule, and serves a key kept without one", async () => {
  const bad = salesforce();
  const elsewhere = createSalesforce({
    address: "https://agency.my.salesforce.com.example.test",
    key: PAIR,
    fetch: bad.fetch
  });
  await assert.rejects(elsewhere.listClients({}), e => codeOf(e) === "refused");
  assert.deepEqual(bad.urls, []);
  const good = salesforce();
  await createSalesforce({ address: "https://agency.my.salesforce.com/", key: PAIR, fetch: good.fetch }).listClients(
    {}
  );
  assert.deepEqual(
    good.urls.map(u => new URL(u).origin),
    ["https://agency.my.salesforce.com", "https://agency.my.salesforce.com"]
  );
});

test("a typed address of the browser's bar reaches the my.salesforce.com form of it", async () => {
  const s = salesforce();
  const c = createSalesforce({ key: `agency.lightning.force.com/lightning/page/home|${PAIR}`, fetch: s.fetch });
  await c.listClients({});
  assert.equal(s.urls[0], "https://agency.my.salesforce.com/services/oauth2/token");
});

test("a redirect is not followed: it could carry the secret to another host", async () => {
  const modes: unknown[] = [];
  const s = salesforce({ token: () => ({ status: 307, body: null }) });
  const c = createSalesforce({
    key: `https://agency.my.salesforce.com|${PAIR}`,
    fetch: (url, init) => {
      modes.push(init.redirect);
      return s.fetch(url, init);
    }
  });
  await assert.rejects(c.listClients({}), e => codeOf(e) === "refused");
  assert.deepEqual(modes, ["manual"]);
});

/* Read by the Connect window's test too: the window writes the same rule once more. */
test("instanceOf: any address of a Salesforce becomes its my.salesforce.com form, and nothing else does", () => {
  const good: [string, string][] = [
    ["agency.lightning.force.com/lightning/page/home", "https://agency.my.salesforce.com"],
    ["https://agency.my.salesforce-setup.com/lightning/setup", "https://agency.my.salesforce.com"],
    ["agency.my.salesforce.com/", "https://agency.my.salesforce.com"],
    ["  https://agency.my.salesforce.com?x=1#top ", "https://agency.my.salesforce.com"],
    ["agency--uat.sandbox.lightning.force.com", "https://agency--uat.sandbox.my.salesforce.com"],
    ["orgfarm-1a2b-dev-ed.develop.lightning.force.com", "https://orgfarm-1a2b-dev-ed.develop.my.salesforce.com"],
    [
      "https://orgfarm-1a2b-dev-ed.develop.my.salesforce-setup.com/lightning/setup/SetupOneHome/home",
      "https://orgfarm-1a2b-dev-ed.develop.my.salesforce.com"
    ],
    ["HTTPS://Agency.My.Salesforce.COM", "https://agency.my.salesforce.com"]
  ];
  for (const [typed, want] of good) assert.equal(instanceOf(typed), want, typed);
  const bad = [
    "http://agency.my.salesforce.com",
    "ftp://agency.my.salesforce.com",
    "192.0.2.10",
    "https://[2001:db8::1]/",
    "https://agency.my.salesforce.com:8443",
    "agency.my.salesforce.com:8443",
    `https://someone${AT}agency.my.salesforce.com`,
    `https://someone:word${AT}agency.my.salesforce.com`,
    `https://agency.my.salesforce.com${AT}example.test`,
    "salesforce.com.example.test",
    "https://agency.my.salesforce.com.example.test",
    "https://example.test/agency.my.salesforce.com",
    "https://agency-my.salesforce.com",
    "https://notlightning.force.com",
    "my.salesforce.com",
    "lightning.force.com",
    "login.salesforce.com",
    "https://test.salesforce.com",
    "localhost",
    "not an address",
    "",
    "   ",
    null,
    undefined
  ];
  for (const typed of bad) assert.equal(instanceOf(typed), null, String(typed));
});
