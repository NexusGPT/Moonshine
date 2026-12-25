/* Tests of the Salesforce CRM connector (connectors/crm/salesforce/) on its recorded invented replies, and on a fake
   fetch that answers the invented token and error bodies of recorded/replies.json: no network.
   Run: node --test connectors/crm/salesforce/salesforce.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { protectedPaths } from "../../../server/connectors/protected.ts";
import { person, need, client } from "../../../server/connectors/contracts/crm.ts";
import create, { createSalesforce, objectsOf, isoTime } from "./index.ts";

const LIVE = JSON.parse(readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8")).live;
const HOST = "invented-agency.example.test";
const ADDRESS = `https://${HOST}`;
const KEY = "invented-client-id-3MVGinvented|invented-client-secret-77AB";
const SECRET = "invented-client-secret-77AB";
const noCall = () => {
  throw new Error("the connector called out");
};
const sf = (own = {}) => createSalesforce({ fetch: noCall, own });

export type Reply = { status: number; body: unknown };

/** A fake fetch: the token address answers token(), every other address answers data(url) ({ status, body }). */
type Page = { done?: boolean; nextRecordsUrl?: string; records: unknown[]; totalSize: number };
function fakeFetch({
  token = () => LIVE.token,
  data = () => ({ status: 200, body: { totalSize: 0, done: true, records: [] } }),
  fields = () => shows()
}: {
  token?: () => Reply | Error;
  data?: (url: string) => Reply | Error;
  /** the description of an object: by default one that shows neither mark */
  fields?: () => Reply | Error;
} = {}) {
  const calls: { url: string; init: { method?: string; body?: string; headers?: { authorization?: string } } }[] = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const to = String(url);
    const r = to.endsWith("/oauth2/token") ? token() : to.endsWith("/describe") ? fields() : data(to);
    if (r instanceof Error) throw r;
    return { status: r.status, json: async () => r.body };
  };
  return { fetch, calls };
}
const shows = (...names: string[]): Reply => ({ status: 200, body: { fields: names.map(name => ({ name })) } });
const NONE: Reply = { status: 200, body: { totalSize: 0, done: true, records: [] } };
const live = (f, own = {}) => createSalesforce({ address: ADDRESS, key: KEY, own, fetch: f.fetch, testHosts: [HOST] });
const code = c => e => e instanceof Error && "code" in e && e.name === "ConnectorError" && e.code === c;

test("a Contact comes back as a person: name, title, account, mailing city and country, e-mail, Task and Event history", async () => {
  const p = await sf().getPerson({ id: "003INVENTED0000001" });
  assert.equal(person.safeParse(p).success, true);
  assert.equal(p.name, "Ysolde Vantreck");
  assert.equal(p.headline, "Plant manager");
  assert.equal(p.email, "ysolde.vantreck@example.test");
  assert.equal(p.location, "Antwerp, Belgium");
  assert.deepEqual(p.positions, [{ title: "Plant manager", company: "Brivane Group", from: null, to: null }]);
  assert.deepEqual(
    p.history.map(h => [h.at, h.kind]),
    [
      ["2025-11-12T10:00", "event"],
      ["2025-11-05T14:02", "task"],
      ["2025-11-03T09:30", "task"]
    ]
  );
  const bare = await sf().getPerson({ id: "003INVENTED0000003" });
  assert.deepEqual([bare.headline, bare.location, bare.positions, bare.history], [null, null, [], []]);
});

test("an Opportunity is a need (open, won, lost) and an Account a client; own: the account of the setting", async () => {
  const all = await sf().listNeeds({ state: "all" });
  const more = await sf().listNeeds({ state: "all", after: all.next });
  const needs = [...all.items, ...more.items];
  assert.ok(needs.every(n => need.safeParse(n).success));
  assert.deepEqual(
    needs.map(n => n.state),
    ["open", "open", "won", "lost"]
  );
  assert.deepEqual(needs[0], {
    id: "006INVENTED0000001",
    title: "Plant manager, Antwerp",
    client: { id: "001INVENTED0000001", name: "Brivane Group" },
    state: "open",
    openedOn: "2025-09-02",
    owner: "Liora Penhallow",
    description: "A plant manager for the Antwerp site, packaging lines."
  });
  assert.equal(needs[3].client, null);
  const open = await sf().listNeeds({});
  assert.deepEqual([open.items.map(n => n.state), open.next], [["open", "open"], null]);
  assert.deepEqual(
    (await sf({ needs_state: "all" }).listNeeds({})).items.length,
    2,
    "needs_state all: the first page of every need"
  );
  const clients = (await sf({ own_account_id: "001INVENTED0000002" }).listClients({})).items;
  assert.ok(clients.every(c => client.safeParse(c).success));
  assert.deepEqual(clients, [
    { id: "001INVENTED0000001", name: "Brivane Group", site: "https://brivane.example.test", own: false },
    { id: "001INVENTED0000002", name: "Sorrelune Systems", site: null, own: true }
  ]);
});

test("paging: the locator of nextRecordsUrl is the cursor; leads follow the contacts when lead_people is on", async () => {
  const one = await sf().listPeople({});
  assert.deepEqual([one.items.length, one.next], [3, "contact:01gINVENTED0000001-3"]);
  const two = await sf().listPeople({ after: one.next });
  assert.deepEqual([two.items.map(p => p.name), two.next], [["Tobiah Quellmar", "Saskia Ondervel"], null]);
  const withLeads = sf({ lead_people: true });
  const last = await withLeads.listPeople({ after: (await withLeads.listPeople({ after: one.next })).next });
  assert.deepEqual(
    [last.items.map(p => p.name), last.items[0].positions[0].company, last.next],
    [["Elric Mavendor"], "Lumenhal", null]
  );
  assert.equal((await withLeads.getPerson({ id: "00QINVENTED0000001" })).history[0].kind, "event");
  await assert.rejects(sf().listPeople({ after: "lead:" }), code("invalid"));
  await assert.rejects(sf().listClients({ after: "../sobjects" }), code("invalid"));
  assert.deepEqual(
    (await sf().listPeople({ query: "vantreck" })).items.map(p => p.id),
    ["003INVENTED0000001"]
  );

  const f = fakeFetch({
    data: url =>
      url.includes("/query/")
        ? { status: 200, body: { totalSize: 3, done: true, records: [] } }
        : {
            status: 200,
            body: {
              totalSize: 3,
              done: false,
              nextRecordsUrl: "/services/data/v68.0/query/01gINVENTEDLIVE-2",
              records: []
            }
          }
  });
  const c = live(f);
  assert.equal((await c.listClients({})).next, "01gINVENTEDLIVE-2");
  assert.equal((await c.listClients({ after: "01gINVENTEDLIVE-2" })).next, null);
  assert.equal(f.calls[f.calls.length - 1].url, `${ADDRESS}/services/data/v68.0/query/01gINVENTEDLIVE-2`);
});

test("a name query is a SOQL LIKE with the quote and the wildcards escaped", async () => {
  const f = fakeFetch();
  await live(f).listPeople({ query: "O'Brien 50%" });
  const soql = new URL(f.calls[f.calls.length - 1].url).searchParams.get("q");
  assert.equal(
    soql,
    "SELECT Id, Name, Title, Email, Account.Name, MailingCity, MailingCountry FROM Contact WHERE Name LIKE '%o\\'brien%' AND Name LIKE '%50%'"
  );
});

const MARKS = ["HasOptedOutOfEmail", "DoNotCall"];
const RECORD = { Id: "003INVENTED0000001", Name: "Ysolde Vantreck" };
const holds = (more: object): Reply => ({
  status: 200,
  body: { totalSize: 1, done: true, records: [{ ...RECORD, ...more }] }
});
/** the queries sent, as SOQL */
const asked = (f: ReturnType<typeof fakeFetch>) =>
  f.calls.flatMap(x => new URL(x.url).searchParams.get("q") ?? []).filter(q => !/FROM (Task|Event)/.test(q));
const marksOf = (p: { noEmail?: boolean | null; noCalls?: boolean | null }) => [p.noEmail, p.noCalls];

test("Email Opt Out and Do Not Call are read for a contact and for a lead", async () => {
  const c = sf({ lead_people: true });
  const one = await c.listPeople({});
  assert.deepEqual(one.items.map(marksOf), [
    [false, false],
    [true, false],
    [false, false]
  ]);
  const two = await c.listPeople({ after: one.next });
  assert.deepEqual(marksOf(two.items[0]), [true, true], "the next page goes on with the first one's query");
  assert.deepEqual((await c.listPeople({ after: two.next })).items.map(marksOf), [[false, false]], "a lead");
  assert.deepEqual(marksOf(await c.getPerson({ id: "003INVENTED0000004" })), [true, true]);
});

test("a field the organisation hides is not asked for: the copy goes on and that mark is unknown", async () => {
  const f = fakeFetch({
    fields: () => shows("Id", "hasoptedoutofemail"),
    data: () => holds({ HasOptedOutOfEmail: true })
  });
  assert.deepEqual(marksOf((await live(f).listPeople({})).items[0]), [true, null]);
  assert.match(asked(f)[0], /MailingCountry, HasOptedOutOfEmail FROM Contact$/);
  for (const refusal of [LIVE.notFound, LIVE.forbidden]) {
    const g = fakeFetch({ fields: () => refusal, data: () => holds({}) });
    assert.deepEqual(marksOf((await live(g).listPeople({})).items[0]), [null, null], "the description is refused");
    assert.match(asked(g)[0], /MailingCountry FROM Contact$/);
  }
  assert.deepEqual((await live(fakeFetch()).connect.test({})).state, "connected", "the test does without them");
});

test('a description with no answer fails like a page: silence is not "nobody opted out"', async () => {
  const cases: [Reply | Error, string][] = [
    [new Error("socket hang up"), "unavailable"],
    [LIVE.serverDown, "unavailable"],
    [LIVE.limitExceeded, "rate-limited"],
    [{ status: 200, body: { odd: 1 } }, "unavailable"]
  ];
  for (const [answer, want] of cases) {
    const f = fakeFetch({ fields: () => answer });
    await assert.rejects(live(f).listPeople({}), code(want));
    assert.deepEqual(asked(f), [], "no person is read without it");
  }
});

test("a copy taken up in the middle of a list reads what each record holds, with no other question", async () => {
  const f = fakeFetch({ data: () => holds({ DoNotCall: true }) });
  const { items } = await live(f).listPeople({ after: "contact:01gINVENTEDLIVE-2" });
  assert.deepEqual(marksOf(items[0]), [null, true]);
  assert.ok(!f.calls.some(x => x.url.endsWith("/describe")));
});

test("one person asks for the description once, and again when a field was hidden since", async () => {
  let shown = MARKS;
  const f = fakeFetch({
    fields: () => shows(...shown),
    data: url =>
      shown.length < 2 && url.includes("DoNotCall")
        ? { status: 400, body: [{ errorCode: "INVALID_FIELD" }] }
        : holds({ HasOptedOutOfEmail: true })
  });
  const c = live(f, { history: false });
  const described = () => f.calls.filter(x => x.url.endsWith("/describe")).length;
  await c.getPerson({ id: RECORD.Id });
  await c.getPerson({ id: RECORD.Id });
  assert.equal(described(), 1);
  shown = ["HasOptedOutOfEmail"];
  assert.deepEqual(marksOf(await c.getPerson({ id: RECORD.Id })), [true, null]);
  assert.equal(described(), 2);
});

test("an unknown id throws not-found, live and recorded", async () => {
  await assert.rejects(sf().getPerson({ id: "no-such-person" }), code("not-found"));
  await assert.rejects(sf().getNeed({ id: "no-such-need" }), code("not-found"));
  await assert.rejects(live(fakeFetch()).getPerson({ id: "003INVENTED0000099" }), code("not-found"));
  await assert.rejects(live(fakeFetch()).getNeed({ id: "006INVENTED0000099" }), code("not-found"));
});

test("each Salesforce error answer maps to the contract's error", async () => {
  const cases = [
    [LIVE.limitExceeded, "rate-limited"],
    [{ status: 429, body: null }, "rate-limited"],
    [LIVE.forbidden, "refused"],
    [LIVE.notFound, "not-found"],
    [LIVE.malformed, "invalid"],
    [LIVE.serverDown, "unavailable"],
    [{ status: 500, body: null }, "unavailable"],
    [new Error("socket hang up"), "unavailable"]
  ];
  for (const [answer, want] of cases)
    await assert.rejects(live(fakeFetch({ data: () => answer })).listClients({}), code(want), want);
  await assert.rejects(live(fakeFetch({ token: () => LIVE.tokenRefused })).listClients({}), code("refused"));
  await assert.rejects(live(fakeFetch({ token: () => new Error("no route") })).listClients({}), code("unavailable"));
});

test("totalSize is the whole count of the query on every page of a paged recorded answer (REST API guide, Query)", () => {
  const replies = JSON.parse(readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8")).replies;
  const firsts = Object.entries<{ body: Page }>(replies).filter(
    ([k, r]) => k.includes("/query?q=") && r.body?.done === false
  );
  assert.equal(firsts.length, 3, "three paged recorded queries: Contact, every Opportunity, Account");
  for (const [k, first] of firsts) {
    const pages: Page[] = [first.body];
    while (pages[pages.length - 1].done === false)
      pages.push(replies[`GET ${pages[pages.length - 1].nextRecordsUrl}`].body);
    const whole = pages.reduce((n, p) => n + p.records.length, 0);
    assert.deepEqual(
      pages.map(p => p.totalSize),
      pages.map(() => whole),
      k
    );
  }
});

test("only documented signs decide an error: the status, and REQUEST_LIMIT_EXCEEDED with 403; an unknown errorCode changes nothing", async () => {
  const unknown = status => ({ status, body: [{ message: "invented message", errorCode: "INVENTED_UNKNOWN_CODE" }] });
  const cases: [Reply, string][] = [
    [{ status: 403, body: [{ message: "invented message", errorCode: "REQUEST_LIMIT_EXCEEDED" }] }, "rate-limited"],
    [{ status: 429, body: null }, "rate-limited"],
    [unknown(403), "refused"],
    [unknown(400), "invalid"],
    [unknown(404), "not-found"],
    [unknown(409), "unavailable"],
    [unknown(500), "unavailable"],
    [{ status: 503, body: null }, "unavailable"],
    [{ status: 400, body: [{ message: "invented message", errorCode: "invalid_client" }] }, "invalid"]
  ];
  for (const [answer, want] of cases)
    await assert.rejects(
      live(fakeFetch({ data: () => answer })).listClients({}),
      code(want),
      `${answer.status} ${want}`
    );
});

test("a token refusal is told by the status of the token request, whatever its body", async () => {
  const bodies = [
    null,
    {},
    LIVE.tokenRefused.body,
    { error: "invented_unknown_code" },
    [{ errorCode: "INVENTED_UNKNOWN_CODE" }]
  ];
  for (const status of [400, 401, 403, 404]) {
    for (const body of bodies)
      await assert.rejects(
        live(fakeFetch({ token: () => ({ status, body }) })).listClients({}),
        code("refused"),
        `${status} ${JSON.stringify(body)}`
      );
  }
  await assert.rejects(
    live(fakeFetch({ token: () => ({ status: 429, body: null }) })).listClients({}),
    code("rate-limited")
  );
  for (const status of [500, 503])
    await assert.rejects(
      live(fakeFetch({ token: () => ({ status, body: null }) })).listClients({}),
      code("unavailable"),
      String(status)
    );
});

test("an ended session is told by status 401 alone, with any body", async () => {
  for (const body of [
    null,
    [{ message: "invented message", errorCode: "INVENTED_UNKNOWN_CODE" }],
    LIVE.sessionEnded.body
  ]) {
    let n = 0;
    const g = fakeFetch({
      data: () => (n++ === 0 ? { status: 401, body } : { status: 200, body: { totalSize: 0, done: true, records: [] } })
    });
    assert.deepEqual((await live(g).listClients({})).items, [], JSON.stringify(body));
    assert.equal(g.calls.filter(x => x.url.endsWith("/oauth2/token")).length, 2, JSON.stringify(body));
    await assert.rejects(
      live(fakeFetch({ data: () => ({ status: 401, body }) })).listClients({}),
      code("refused"),
      JSON.stringify(body)
    );
  }
});

test("the token is asked once and kept; an ended session signs in again once, then refuses", async () => {
  const f = fakeFetch();
  const c = live(f);
  await c.listClients({});
  await c.listNeeds({});
  assert.equal(f.calls.filter(x => x.url.endsWith("/oauth2/token")).length, 1);
  const tokenCall = f.calls[0];
  assert.equal(tokenCall.url, `${ADDRESS}/services/oauth2/token`);
  assert.equal(tokenCall.init.method, "POST");
  assert.deepEqual(Object.fromEntries(new URLSearchParams(tokenCall.init.body)), {
    grant_type: "client_credentials",
    client_id: "invented-client-id-3MVGinvented",
    client_secret: SECRET
  });
  assert.equal(f.calls[1].init.headers?.authorization, `Bearer ${LIVE.token.body.access_token}`);

  let n = 0;
  const g = fakeFetch({
    data: () => (n++ === 0 ? LIVE.sessionEnded : { status: 200, body: { totalSize: 0, done: true, records: [] } })
  });
  assert.deepEqual((await live(g).listClients({})).items, []);
  assert.equal(g.calls.filter(x => x.url.endsWith("/oauth2/token")).length, 2);
  await assert.rejects(live(fakeFetch({ data: () => LIVE.sessionEnded })).listClients({}), code("refused"));
});

test("the key never leaves: the secret goes only in the body of the token request, never in an answer, an error or a log", async () => {
  const said: string[] = [];
  const keep = { log: console.log, error: console.error, warn: console.warn };
  console.log = console.error = console.warn = (...a) => said.push(a.join(" "));
  try {
    const f = fakeFetch({
      data: url =>
        url.includes("Account") ? LIVE.limitExceeded : { status: 200, body: { totalSize: 0, done: true, records: [] } }
    });
    const c = live(f);
    const errors: string[] = [];
    for (const run of [() => c.listClients({}), () => c.listNeeds({}), () => c.getPerson({ id: "no-such-person" })]) {
      try {
        said.push(JSON.stringify(await run()));
      } catch (e) {
        errors.push(`${e.code} ${e.message} ${e.stack}`);
      }
    }
    /* every field a test may answer: code and mark, code alone, missing and read, account, testAccount and hidden. The bodies quote
       the key and the token back, as an error text of Salesforce may */
    const quote = `${KEY} ${LIVE.token.body.access_token}`;
    const org = { Name: "Brivane Group", IsSandbox: true, OrganizationType: quote };
    const answers = [
      fakeFetch({ token: () => ({ status: 401, body: { error: "invalid_client", error_description: quote } }) }),
      fakeFetch({ token: () => ({ status: 400, body: { error: quote, error_description: quote } }) }),
      fakeFetch({ data: () => ({ status: 403, body: [{ message: quote, errorCode: quote }] }) }),
      fakeFetch({ data: () => LIVE.limitExceeded }),
      fakeFetch({
        data: url =>
          url.includes("Website") ? { status: 400, body: [{ message: quote, errorCode: "INVALID_TYPE" }] } : NONE
      }),
      fakeFetch({ data: url => (url.includes("Organization") ? { status: 200, body: { records: [org] } } : NONE) })
    ];
    const fields = new Set<string>();
    for (const g of [...answers, f]) {
      const answer = await live(g).connect.test({ key: `${ADDRESS}|${KEY}` });
      for (const name of Object.keys(answer)) fields.add(name);
      said.push(JSON.stringify(answer));
    }
    assert.deepEqual([...fields].sort(), [
      "account",
      "code",
      "hidden",
      "mark",
      "missing",
      "read",
      "reason",
      "state",
      "testAccount"
    ]);
    const text = [...said, ...errors, JSON.stringify(c), c.mode()].join("\n");
    assert.ok(
      !text.includes(SECRET) &&
        !text.includes("invented-client-id-3MVGinvented") &&
        !text.includes(LIVE.token.body.access_token),
      "a key or a token in an answer, an error or a log"
    );
    for (const x of [...answers, f].flatMap(g => g.calls)) {
      assert.ok(!x.url.includes(SECRET), "the secret in an address");
      if (!x.url.endsWith("/oauth2/token"))
        assert.ok(
          !String(x.init.body ?? "").includes(SECRET) && !JSON.stringify(x.init.headers).includes(SECRET),
          "the secret beyond the token request"
        );
    }
  } finally {
    Object.assign(console, keep);
  }
});

test("connect.test: a typed key is tested and kept in memory", async () => {
  const f = fakeFetch();
  const c = createSalesforce({ fetch: f.fetch, testHosts: [HOST] });
  assert.equal(c.mode(), "recorded");
  assert.deepEqual(await c.connect.test({ key: `${ADDRESS}|${KEY}` }), {
    state: "connected",
    account: HOST,
    hidden: ["Email Opt Out"]
  });
  assert.equal(c.mode(), "live");
  await c.listClients({});
  assert.ok(f.calls[f.calls.length - 1].url.startsWith(`${ADDRESS}/services/data/v68.0/query?q=`));
  assert.deepEqual(await sf().connect.test({}), { state: "connected" }, "no key: the recorded replies answer");
});

test("the settings name other objects and fields; a birth date, a gender or an age is never read", async () => {
  const own = {
    person_object: "Candidate__c",
    person_title: "Job_Title__c",
    person_company: "Employer__r.Name",
    need_object: "Job__c"
  };
  const f = fakeFetch();
  await live(f, own).listPeople({});
  await live(f, own).listNeeds({});
  const soql = f.calls.filter(x => x.url.includes("query?q=")).map(x => new URL(x.url).searchParams.get("q"));
  assert.deepEqual(soql, [
    "SELECT Id, Name, Job_Title__c, Email, Employer__r.Name, MailingCity, MailingCountry FROM Candidate__c",
    "SELECT Id, Name, AccountId, Account.Name, IsClosed, IsWon, CreatedDate, Owner.Name, Description FROM Job__c WHERE IsClosed = false"
  ]);
  for (const bad of [{ person_title: "Birthdate" }, { person_city: "GenderIdentity" }, { lead_title: "Age__c" }])
    assert.throws(() => objectsOf(bad), /never reads/);
  for (const bad of [{ person_object: "Contact WHERE Id != null" }, { need_title: "Name, Birthdate" }])
    assert.throws(() => objectsOf(bad), /not a Salesforce object or field name/);
  assert.throws(() => createSalesforce({ own: { api_version: "latest" } }), /api_version/);
  const read = JSON.stringify(objectsOf({}));
  assert.ok(!/birth|gender|phone|\bage\b/i.test(read), "the table of objects names no protected field and no phone");
});

test("no answer carries gender, birth date or age", async () => {
  const c = sf({ lead_people: true });
  const one = await c.listPeople({});
  const two = await c.listPeople({ after: one.next });
  const three = await c.listPeople({ after: two.next });
  const people = [...one.items, ...two.items, ...three.items];
  assert.equal(people.length, 6);
  const answers = [
    people,
    ...(await Promise.all(people.map(p => c.getPerson({ id: p.id })))),
    await c.listNeeds({ state: "all" }),
    await c.listClients({})
  ];
  assert.deepEqual(
    answers.flatMap(a => protectedPaths(a)),
    []
  );
});

test("create(): the address of the settings, else of the environment; the key of the registry, else of the environment", async () => {
  const waits = (given: Parameters<typeof create>[0]) => create(given).connect.needsKey();
  const instance = "https://agency.my.salesforce.com";
  assert.equal(create({ env: {} }).mode(), "recorded");
  assert.equal(
    create({ env: { MOONSHINE_KEY_CRM_SALESFORCE: KEY } }).mode(),
    "live",
    "a key is never answered recorded"
  );
  assert.equal(await waits({ env: { MOONSHINE_KEY_CRM_SALESFORCE: KEY } }), true, "a key with no address");
  assert.equal(await waits({ own: { address: instance }, env: {}, key: KEY }), false);
  assert.equal(await waits({ env: { MOONSHINE_SALESFORCE_URL: instance, MOONSHINE_KEY_CRM_SALESFORCE: KEY } }), false);
  const own = { address: ADDRESS, testHosts: HOST };
  assert.equal(await waits({ own, env: {}, key: KEY }), true, "a setting names no other host");
  assert.equal(isoTime("2025-11-03T09:30:00.000+0100"), "2025-11-03T08:30");
});
