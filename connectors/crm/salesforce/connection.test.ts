/* Tests of the connection of the Salesforce CRM connector: which keys it accepts, which address it sends the secret to, what
   its test reads and what it says of a failure. Every name, address, key and token is invented; a stand-in fetch answers, so
   nothing leaves this machine.
   Run: node --test connectors/crm/salesforce/connection.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codeOf } from "../../../server/connectors/errors.ts";
import { connectTestOutput } from "../../../server/connectors/contracts/_shapes.ts";
import { instanceOf } from "./address.ts";
import { createSalesforce, type Own } from "./index.ts";
import { checkShapes } from "./live-check/shapes.ts";

/* a login inside an address reads as an e-mail to the scan for private data, so its sign is put in here */
const AT = "@";

const HOST = "invented-agency.example.test";
const ADDRESS = `https://${HOST}`;
const CLIENT_ID = "invented-client-id-3MVGinvented";
const SECRET = "invented-client-secret-77AB";
const PAIR = `${CLIENT_ID}|${SECRET}`;
const KEY = `${ADDRESS}|${PAIR}`;
const TOKEN = "invented-access-token-not-a-real-one";
const { replies: RECORDED, live: LIVE } = JSON.parse(
  readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8")
);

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

/* ---- what the test reads, and what it says ---- */

const refusal = (status: number, errorCode: string): Reply => ({
  status,
  body: [{ message: "a sentence that quotes Ysolde Vantreck", errorCode }]
});
const CONTACT = "SELECT Id, Name, Title, Email, Account.Name, MailingCity, MailingCountry FROM Contact LIMIT 1";
const LEAD = "SELECT Id, Name, Title, Email, Company, City, Country FROM Lead LIMIT 1";
const ACCOUNT = "SELECT Id, Name, Website FROM Account LIMIT 1";
const OPPORTUNITY =
  "SELECT Id, Name, AccountId, Account.Name, IsClosed, IsWon, CreatedDate, Owner.Name, Description FROM Opportunity LIMIT 1";
const ORGANIZATION = "SELECT Name, IsSandbox, OrganizationType FROM Organization LIMIT 1";
const describeOf = (object: string) => `/services/data/v68.0/sobjects/${object}/describe`;
/** The description of an object that shows these fields; "AccountId>Account" is a link to an Account named so. */
const shows = (...fields: string[]): Reply => ({
  status: 200,
  body: {
    fields: fields.map(f => {
      const [name, relationshipName = null] = f.split(">");
      return { name, relationshipName, referenceTo: relationshipName ? [relationshipName] : [], label: "a label" };
    })
  }
});
const CONTACT_FIELDS = ["Id", "Name", "Title", "Email", "AccountId>Account", "MailingCity", "MailingCountry"];

/** The test of a typed key, on a Salesforce that answers these; anything not named is an empty page. */
async function testOf(
  answers: { [asked: string]: Reply | null } = {},
  { own = {}, address = ADDRESS, token }: { own?: Own; address?: string; token?: () => Reply | null } = {}
) {
  const s = salesforce({ token, data: asked => (asked in answers ? answers[asked] : rows()) });
  const c = createSalesforce({ own, fetch: s.fetch, testHosts: [HOST] });
  const answer = connectTestOutput.parse(await c.connect.test({ key: `${address}|${PAIR}` }));
  return { answer, asked: s.asked, needsKey: await c.connect.needsKey() };
}

test("the test reads people, clients and needs with the fields of the copy, then the account; no row is no failure", async () => {
  const { answer, asked, needsKey } = await testOf();
  assert.deepEqual(asked, ["token", CONTACT, ACCOUNT, OPPORTUNITY, ORGANIZATION, describeOf("Contact")]);
  assert.deepEqual(answer, { state: "connected", account: HOST });
  assert.equal(needsKey, false, "the key is kept");
  const withLeads = await testOf({}, { own: { lead_people: true } });
  assert.deepEqual(withLeads.asked, [
    "token",
    CONTACT,
    ACCOUNT,
    OPPORTUNITY,
    LEAD,
    ORGANIZATION,
    describeOf("Contact"),
    describeOf("Lead")
  ]);
});

test("an object that cannot be read is named as a right, and the others are still asked", async () => {
  const one = await testOf({ [ACCOUNT]: refusal(400, "INVALID_TYPE") });
  assert.deepEqual(one.answer, {
    state: "failed",
    code: "refused",
    reason: "Missing: Account: Read",
    missing: ["Account: Read"],
    read: ["Contact: Read", "Opportunity: Read"]
  });
  assert.deepEqual(one.asked, ["token", CONTACT, ACCOUNT, OPPORTUNITY], "no account is asked for a test that failed");
  assert.equal(one.needsKey, true, "the key is not kept");

  const all = await testOf({
    [CONTACT]: refusal(400, "INVALID_TYPE"),
    [ACCOUNT]: refusal(400, "INVALID_TYPE"),
    [OPPORTUNITY]: refusal(400, "INVALID_TYPE")
  });
  assert.deepEqual("missing" in all.answer && all.answer.missing, [
    "Contact: Read",
    "Account: Read",
    "Opportunity: Read"
  ]);
  assert.deepEqual("reason" in all.answer && all.answer.reason, "Missing: Contact: Read, +2");
  const custom = await testOf(
    { [CONTACT.replace("Contact", "Candidate__c")]: refusal(400, "INVALID_TYPE") },
    { own: { person_object: "Candidate__c" } }
  );
  assert.deepEqual("missing" in custom.answer && custom.answer.missing, ["Candidate__c: Read"]);
});

test("a hidden field is named by its object and its name; when none can be named, the object is", async () => {
  const hidden = refusal(400, "INVALID_FIELD");
  const without = (...names: string[]) => shows(...CONTACT_FIELDS.filter(f => !names.includes(f)));
  const missing = async (answers: { [asked: string]: Reply | null }) => {
    const { answer } = await testOf(answers);
    return "missing" in answer ? answer.missing : answer;
  };
  const about = describeOf("Contact");
  assert.deepEqual(await missing({ [CONTACT]: hidden, [about]: without("Title") }), ["Contact: Title"]);
  assert.deepEqual(await missing({ [CONTACT]: hidden, [about]: without("Title", "AccountId>Account") }), [
    "Contact: Title",
    "Contact: Account.Name"
  ]);
  assert.deepEqual(await missing({ [CONTACT]: hidden, [about]: without() }), ["Contact: Read"], "no difference");
  assert.deepEqual(await missing({ [CONTACT]: hidden, [about]: refusal(404, "NOT_FOUND") }), ["Contact: Read"]);
  assert.deepEqual(await missing({ [CONTACT]: hidden, [about]: { status: 200, body: { odd: 1 } } }), ["Contact: Read"]);
});

test("a contact refused only for the name of an account that cannot be read names the account alone", async () => {
  const noAccount = { [CONTACT]: refusal(400, "INVALID_FIELD"), [ACCOUNT]: refusal(400, "INVALID_TYPE") };
  for (const fields of [CONTACT_FIELDS, CONTACT_FIELDS.filter(f => f !== "AccountId>Account")]) {
    const { answer } = await testOf({ ...noAccount, [describeOf("Contact")]: shows(...fields) });
    assert.deepEqual("missing" in answer && [answer.missing, answer.read], [["Account: Read"], ["Opportunity: Read"]]);
  }
});

test("a token refused marks the box or the step Salesforce names, and nothing when it names none", async () => {
  const NO_USER = "no client credentials user enabled";
  const cases: [number, unknown, string | undefined][] = [
    [400, { error: "invalid_client_id", error_description: "client identifier invalid" }, "id"],
    [400, { error: "invalid_client", error_description: "invalid client credentials" }, "secret"],
    [401, { error: "invalid_client", error_description: "invalid client credentials" }, "secret"],
    [400, { error: "invalid_grant", error_description: NO_USER }, "run-as"],
    [400, { error: "invalid_grant", error_description: "request not supported on this domain" }, "address"],
    [400, { error: "invalid_grant", error_description: "an invented sentence" }, undefined],
    [400, { error: "invalid_grant" }, undefined],
    [400, { error: "invented_word", error_description: NO_USER }, undefined],
    [403, { error: "invalid_client" }, undefined],
    [400, [{ errorCode: "invalid_client" }], undefined],
    [400, "a page", undefined],
    [401, null, undefined]
  ];
  for (const [status, body, mark] of cases) {
    const { answer, asked } = await testOf({}, { token: () => ({ status, body }) });
    const said = JSON.stringify(body);
    assert.equal(answer.state, "failed", said);
    assert.equal("code" in answer && answer.code, "refused", said);
    assert.equal("mark" in answer ? answer.mark : undefined, mark, said);
    assert.equal("missing" in answer, false, said);
    assert.deepEqual(asked, ["token"], said);
  }
});

/** The names of the fields of an answer, in one order. */
const fieldsOf = (o: object) => Object.keys(o).sort();

test("the recorded replies have the fields Salesforce answered on a test account", () => {
  assert.deepEqual(fieldsOf(LIVE.token.body), [
    "access_token",
    "id",
    "instance_url",
    "issued_at",
    "scope",
    "signature",
    "token_type"
  ]);
  for (const name of ["tokenRefused", "tokenUnknownKey", "tokenNoRunAs"]) {
    assert.equal(LIVE[name].status, 400, name);
    assert.deepEqual(fieldsOf(LIVE[name].body), ["error", "error_description"], name);
  }
  for (const [name, status] of Object.entries({ objectUnread: 400, notFound: 404 })) {
    assert.equal(LIVE[name].status, status, name);
    assert.deepEqual(LIVE[name].body.map(fieldsOf), [["errorCode", "message"]], name);
  }
  const queries = Object.entries<{ body: { done: boolean } }>(RECORDED).filter(([asked]) => asked.includes("/query"));
  for (const [asked, { body }] of queries)
    assert.deepEqual(fieldsOf(body), ["done", ...(body.done ? [] : ["nextRecordsUrl"]), "records", "totalSize"], asked);
});

test("the three mistakes made on a test account each point at their own place", async () => {
  for (const [name, mark] of [
    ["tokenRefused", "secret"],
    ["tokenUnknownKey", "id"],
    ["tokenNoRunAs", "run-as"]
  ]) {
    const { answer } = await testOf({}, { token: () => LIVE[name] });
    assert.deepEqual("mark" in answer && [answer.code, answer.mark], ["refused", mark], name);
  }
});

test("a Run As user who may read nothing has the three rights named, and no field is asked about", async () => {
  const { answer, asked } = await testOf({
    [CONTACT]: LIVE.objectUnread,
    [ACCOUNT]: LIVE.objectUnread,
    [OPPORTUNITY]: LIVE.objectUnread,
    [describeOf("Contact")]: LIVE.notFound
  });
  assert.deepEqual("missing" in answer && [answer.missing, answer.read], [
    ["Contact: Read", "Account: Read", "Opportunity: Read"],
    []
  ]);
  assert.deepEqual(asked, ["token", CONTACT, ACCOUNT, OPPORTUNITY]);
});

test("a token refused, a limit or no answer ends the test and is the failure told, whatever was missing before", async () => {
  const ends: [reply: Reply | null, code: string | undefined, mark?: string][] = [
    [refusal(403, "REQUEST_LIMIT_EXCEEDED"), "rate-limited"],
    [refusal(401, "INVALID_SESSION_ID"), "refused"],
    [refusal(403, "INVENTED_UNKNOWN_CODE"), "refused"],
    [refusal(503, "SERVER_UNAVAILABLE"), "unavailable"],
    [null, "unavailable"],
    [{ status: 200, body: "a page" }, "unavailable"],
    [refusal(400, "MALFORMED_QUERY"), "invalid"],
    [refusal(403, "API_DISABLED_FOR_ORG"), undefined, "no-api"],
    [refusal(404, "NOT_FOUND"), undefined]
  ];
  const lacks = { [CONTACT]: refusal(400, "INVALID_TYPE") };
  for (const [reply, want, mark] of ends) {
    const { answer, asked } = await testOf({ ...lacks, [ACCOUNT]: reply });
    const { reason, ...facts } = { reason: "", ...answer };
    const told = { state: "failed", ...(want ? { code: want } : {}), ...(mark ? { mark } : {}) };
    assert.deepEqual(facts, told, String(want));
    assert.ok(reason);
    assert.ok(!asked.includes(OPPORTUNITY), "nothing is asked after it");
  }
  const later = await testOf({
    [CONTACT]: refusal(400, "INVALID_FIELD"),
    [describeOf("Contact")]: refusal(403, "REQUEST_LIMIT_EXCEEDED")
  });
  assert.equal("code" in later.answer && later.answer.code, "rate-limited");
});

test("a connected account shows its name and whether it is a test account; the answer about it decides nothing", async () => {
  const org = (record: object) => ({ [ORGANIZATION]: rows({ attributes: { type: "Organization" }, ...record }) });
  const of = async (answers: { [asked: string]: Reply | null }, address?: string) =>
    (await testOf(answers, address ? { address } : {})).answer;
  const Name = "Brivane Group";
  assert.deepEqual(await of(org({ Name, IsSandbox: true, OrganizationType: "Enterprise Edition" })), {
    state: "connected",
    account: Name,
    testAccount: true
  });
  assert.deepEqual(await of(org({ Name, IsSandbox: false, OrganizationType: "Developer Edition" })), {
    state: "connected",
    account: Name,
    testAccount: true
  });
  assert.deepEqual(await of(org({ Name, IsSandbox: false, OrganizationType: "Enterprise Edition" })), {
    state: "connected",
    account: Name
  });
  for (const reply of [refusal(400, "INVALID_TYPE"), refusal(403, "REQUEST_LIMIT_EXCEEDED"), null, rows({ Name: 7 })]) {
    const none = { [ORGANIZATION]: reply };
    assert.deepEqual(await of(none, "https://agency.my.salesforce.com"), {
      state: "connected",
      account: "agency.my.salesforce.com"
    });
    for (const host of ["agency--uat.sandbox.my.salesforce.com", "agency-dev-ed.develop.my.salesforce.com"])
      assert.deepEqual(await of(none, `https://${host}`), { state: "connected", account: host, testAccount: true });
  }
  const long = await of(org({ Name: `${"n".repeat(119)}\u{1F600}`, IsSandbox: false }));
  assert.equal(
    "account" in long && long.account,
    "n".repeat(119),
    "cut to the 120 characters of a card, never in a sign"
  );
});

test("an e-mail opt-out Salesforce hides is named and the key still passes; what cannot be read is not called hidden", async () => {
  const OPT_OUT = "HasOptedOutOfEmail";
  const contact = describeOf("Contact"),
    lead = describeOf("Lead");
  const shown = shows(...CONTACT_FIELDS, OPT_OUT, "DoNotCall"),
    without = shows(...CONTACT_FIELDS);
  const of = async (answers: { [asked: string]: Reply | null }, own?: Own) => {
    const { answer, needsKey } = await testOf(answers, { own });
    assert.deepEqual([answer.state, needsKey], ["connected", false], "the key is kept");
    return "hidden" in answer ? answer.hidden : "not said";
  };
  assert.deepEqual(await of({ [contact]: without }), ["Email Opt Out"]);
  assert.equal(await of({ [contact]: shown }), "not said");
  assert.equal(await of({ [contact]: shows(...CONTACT_FIELDS, OPT_OUT) }), "not said", "Do Not Call blocks nothing");
  const unread = [
    refusal(404, "NOT_FOUND"),
    refusal(403, "REQUEST_LIMIT_EXCEEDED"),
    refusal(503, "SERVER_UNAVAILABLE"),
    { status: 200, body: { odd: 1 } },
    null
  ];
  for (const reply of unread) assert.equal(await of({ [contact]: reply }), "not said", JSON.stringify(reply));

  const people = { lead_people: true };
  assert.deepEqual(await of({ [contact]: shown, [lead]: without }, people), ["Email Opt Out"]);
  assert.deepEqual(await of({ [contact]: without, [lead]: without }, people), ["Email Opt Out"], "said once");
  assert.deepEqual(await of({ [contact]: null, [lead]: without }, people), ["Email Opt Out"]);
  assert.equal(await of({ [contact]: shown, [lead]: shown }, people), "not said");
  assert.equal(await of({ [contact]: shown, [lead]: without }), "not said", "Leads are not read");
});

test("a failed test of a typed key leaves the key in use and its token as they were, even while it runs", async () => {
  const sent: string[] = [];
  let release = () => {};
  const held = new Promise<void>(go => {
    release = go;
  });
  const fetch = async (url: string, init: RequestInit) => {
    const u = new URL(url);
    const other = u.hostname.startsWith("other");
    if (u.pathname === "/services/oauth2/token")
      return { status: 200, json: async () => ({ access_token: other ? "two" : "one" }) };
    sent.push(`${other ? "other" : "agency"} ${new Headers(init.headers).get("authorization")}`);
    if (other) await held;
    const r = other ? refusal(403, "INVENTED_UNKNOWN_CODE") : rows();
    return { status: r.status, json: async () => r.body };
  };
  const c = createSalesforce({ key: `https://agency.my.salesforce.com|${PAIR}`, fetch });
  await c.listClients({});
  const running = c.connect.test({ key: `https://other.my.salesforce.com|${PAIR}` });
  await new Promise(done => setImmediate(done));
  await c.listClients({});
  release();
  assert.equal((await running).state, "failed");
  await c.listClients({});
  assert.deepEqual(sent, ["agency Bearer one", "other Bearer two", "agency Bearer one", "agency Bearer one"]);
});

test("the test of the key in use signs in again: a token given before proves nothing", async () => {
  let refused = false;
  const s = salesforce({
    token: () =>
      refused ? { status: 401, body: { error: "invalid_client" } } : { status: 200, body: { access_token: TOKEN } }
  });
  const c = createSalesforce({ key: KEY, fetch: s.fetch, testHosts: [HOST] });
  assert.equal((await c.connect.test({})).state, "connected");
  refused = true;
  const again = await c.connect.test({});
  assert.deepEqual([again.state, "mark" in again && again.mark], ["failed", "secret"]);
});

/* ---- the live check ---- */

test("the live check with no key calls nothing and says it did not run", async () => {
  const s = salesforce();
  const lines: string[] = [];
  assert.deepEqual(await checkShapes({ env: {}, fetch: s.fetch, say: l => lines.push(l) }), { ran: false });
  assert.match(lines.join("\n"), /^not run/);
  assert.deepEqual(s.urls, []);
});

test("the live check prints shapes, never a value: no name, address, key, token or sentence", async () => {
  const quote = `${PAIR} ${TOKEN} Ysolde Vantreck`;
  const secrets = [CLIENT_ID, SECRET, TOKEN, "Ysolde", "Vantreck", "Brivane", "agency", "example.test", "003INVENTED"];
  const contact = {
    attributes: { type: "Contact", url: "/services/data/v68.0/sobjects/Contact/003INVENTED0000001" },
    Id: "003INVENTED0000001",
    Name: "Ysolde Vantreck",
    Title: null,
    Account: { Name: "Brivane Group" },
    [`${TOKEN} as a name`]: 1
  };
  const org = { Name: "Brivane Group", IsSandbox: false, OrganizationType: "Developer Edition" };
  const passed = (asked: string): Reply => {
    if (asked === ORGANIZATION) return rows(org);
    return asked === describeOf("Contact") ? shows(...CONTACT_FIELDS) : rows(contact);
  };
  const tokenSays = (error: string, error_description: string) => () => ({
    status: 400,
    body: { error, error_description }
  });
  const run = async (
    given: Parameters<typeof salesforce>[0],
    address = "agency.lightning.force.com/lightning/page/home"
  ) => {
    const s = salesforce(given);
    const methods = new Set<string>();
    const lines: string[] = [];
    const fetch = (url: string, init: RequestInit) => {
      methods.add(`${init.method ?? "GET"}${url.endsWith("/services/oauth2/token") ? " token" : ""}`);
      return s.fetch(url, init);
    };
    const env = { MOONSHINE_KEY_CRM_SALESFORCE: `${address}|${PAIR}` };
    assert.deepEqual(await checkShapes({ env, fetch, say: l => lines.push(l) }), { ran: true });
    const out = lines.join("\n");
    for (const secret of secrets) assert.ok(!out.includes(secret), `${secret} in:\n${out}`);
    for (const m of methods) assert.ok(m === "GET" || m === "POST token", m);
    return out;
  };

  const good = await run({ data: passed });
  assert.match(good, /^address typed: Lightning form$/m);
  assert.match(good, /^POST \/services\/oauth2\/token -> 200 \{ access_token: text \}$/m);
  assert.match(good, /^GET \/services\/data\/v68\.0\/query \(query on Contact\) -> 200 .*Title: empty/m);
  assert.match(good, /^account: readable; edition written "Developer Edition": yes$/m);
  assert.match(good, /^Contact: fields of the copy its description does not show: none$/m);
  assert.match(good, /^Contact: HasOptedOutOfEmail can be read: no$/m);
  assert.match(good, /^a page of people: read$/m);
  assert.match(good, /^the test: connected; test account: yes$/m);

  const noUser = await run({ token: tokenSays("invalid_grant", "no client credentials user enabled") });
  assert.match(
    noUser,
    /-> 400 .*error invalid_grant, known sentence "no client credentials user enabled"; marks: run-as/
  );
  const other = await run({ token: tokenSays("invalid_grant", `the user ${quote} is inactive`) });
  assert.match(other, /another sentence, holding: user, .*inactive; marks: nothing/);
  assert.match(await run({ token: tokenSays(quote, quote) }), /error \(not a plain word\)/);
  assert.match(await run({ token: () => null }), /-> no answer/);
  assert.match(await run({}, "https://agency.example.test"), /^address typed: another form$/m);

  const noAccounts = await run({
    data: asked =>
      asked === ACCOUNT ? { status: 400, body: [{ message: quote, errorCode: "INVALID_TYPE" }] } : passed(asked)
  });
  assert.match(noAccounts, /\(query on Account\) -> 400 .*; errorCode INVALID_TYPE$/m);
  assert.match(
    noAccounts,
    /^the test: failed; code refused; marks nothing; missing Account: Read; read Contact: Read, Opp/m
  );
  assert.match(await run({ data: () => ({ status: 403, body: [{ message: quote, errorCode: quote }] }) }), /-> 403/);
});
