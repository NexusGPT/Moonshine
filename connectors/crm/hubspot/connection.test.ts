/* Tests of HubSpot's connection test: it passes once all the copy needs was read, names each permission that was not
   given, and tells a wrong key, a wait and no answer apart. Every name, number and key is invented; nothing is called.
   Run: node --test connectors/crm/hubspot/connection.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { connectTestOutput } from "../../../server/connectors/contracts/_shapes.ts";
import { createHubspot } from "./index.ts";

const KEY = "invented-pat-eu1-0000-connection-test-key"; /* invented, key-shaped */

const CONTACTS = "/crm/objects/2026-09/contacts";
const COMPANIES = "/crm/objects/2026-09/companies";
const DEALS = "/crm/objects/2026-09/deals";
const PIPELINES = "/crm/pipelines/2026-09/deals";
const OWNERS = "/crm/owners/2026-09";
const ACCOUNT = "/account-info/2026-09/details";

/* the reads of the test, in their order, each with the permission it needs */
const READS: [path: string, scope: string][] = [
  [CONTACTS, "crm.objects.contacts.read"],
  [COMPANIES, "crm.objects.companies.read"],
  [DEALS, "crm.objects.deals.read"],
  [PIPELINES, "crm.objects.deals.read"],
  [OWNERS, "crm.objects.owners.read"]
];
const SCOPES = [...new Set(READS.map(([, scope]) => scope))];

type Reply = { status: number; body?: object | null; headers?: Record<string, string> };

const ok = (body: object): Reply => ({ status: 200, body });
const WRONG_KEY: Reply = {
  status: 401,
  body: { status: "error", message: "Invented: no such key.", category: "INVALID_AUTHENTICATION" }
};
/* HubSpot lists every permission that would do for the address, the one that is missing among them */
const ALTERNATIVES = [
  "crm.objects.companies.read",
  "automation",
  "crm.pipelines.orders.read",
  "crm.objects.deals.write"
];
const NO_PERMISSION: Reply = {
  status: 403,
  body: {
    status: "error",
    message: `Invented: one of these is required: ${ALTERNATIVES.join(", ")}`,
    category: "MISSING_SCOPES",
    errors: [{ message: "Invented.", context: { requiredGranularScopes: ALTERNATIVES } }]
  }
};
const BUSY: Reply = {
  status: 429,
  body: { status: "error", message: "Invented limit.", errorType: "RATE_LIMIT", policyName: "TEN_SECONDLY_ROLLING" }
};
const DETAILS = {
  portalId: 4400123,
  portalName: "Brivane Group",
  accountType: "STANDARD",
  timeZone: "Europe/Brussels",
  companyCurrency: "EUR"
};

/** An account where all can be read, but for the replies given by path. */
function account(given: { [path: string]: Reply | "no answer" } = {}) {
  const seen: { method: string; path: string; query: { [name: string]: string } }[] = [];
  const replies: { [path: string]: Reply | "no answer" } = {
    [CONTACTS]: ok({ results: [{ id: "51001", properties: { firstname: "Ysolde" } }] }),
    [COMPANIES]: ok({ results: [{ id: "61001", properties: { name: "Brivane Group" } }] }),
    [DEALS]: ok({ results: [{ id: "81001", properties: { dealname: "Site engineer" } }] }),
    [PIPELINES]: ok({ results: [{ id: "default" }] }),
    [OWNERS]: ok({ results: [{ id: "91001" }] }),
    [ACCOUNT]: ok(DETAILS),
    ...given
  };
  const fetch = async (address: string | URL, init: RequestInit) => {
    const url = new URL(address);
    seen.push({ method: init.method ?? "GET", path: url.pathname, query: Object.fromEntries(url.searchParams) });
    const reply = replies[url.pathname];
    if (reply === undefined || reply === "no answer") throw new Error("no network");
    return new Response(JSON.stringify(reply.body ?? null), { status: reply.status, headers: reply.headers });
  };
  return { fetch, seen, paths: () => seen.map(s => s.path) };
}

/** The answer of the test on that account, held to the shape the server parses it with. */
async function answerOf(given: { [path: string]: Reply | "no answer" } = {}) {
  const a = account(given);
  const answer = await createHubspot({ fetch: a.fetch }).connect.test({ key: KEY });
  assert.deepEqual(connectTestOutput.parse(answer), answer);
  return { answer, asked: a.paths(), seen: a.seen };
}

test("the test reads one record of all the copy needs, with the copy's own fields, then asks whose account it is", async () => {
  const { seen } = await answerOf();
  assert.deepEqual(
    seen.map(s => `${s.method} ${s.path}`),
    [...READS.map(([path]) => path), ACCOUNT].map(path => `GET ${path}`)
  );
  assert.ok(seen.length <= 8, `${seen.length} calls`);

  const copy = account();
  const c = createHubspot({ key: KEY, fetch: copy.fetch });
  await c.listPeople({});
  await c.listClients({});
  await c.listNeeds({}).catch(() => null); /* the stages are not in this stand-in, the list is */
  for (const path of [CONTACTS, COMPANIES, DEALS]) {
    const tested = seen.find(s => s.path === path)?.query;
    const copied = copy.seen.find(s => s.path === path)?.query;
    assert.deepEqual(tested, { ...copied, limit: "1" }, path);
  }
  assert.equal(seen.find(s => s.path === DEALS)?.query.associations, "companies");
  assert.equal(seen.find(s => s.path === OWNERS)?.query.limit, "1");
});

test("a permission that was not given is named, and the reading goes on to the others", async () => {
  for (const [path, scope] of READS) {
    const { answer, asked } = await answerOf({ [path]: NO_PERMISSION });
    assert.ok(answer.state === "failed", path);
    assert.equal(answer.code, "refused", path);
    assert.deepEqual(answer.missing, [scope], path);
    assert.deepEqual(
      answer.read,
      SCOPES.filter(s => s !== scope),
      path
    );
    assert.deepEqual(
      asked,
      READS.map(([p]) => p),
      "all is read, and the account is not asked"
    );
  }
});

test("every permission that was not given is named, in the order the steps show them", async () => {
  const { answer } = await answerOf({ [OWNERS]: NO_PERMISSION, [COMPANIES]: NO_PERMISSION });
  assert.ok(answer.state === "failed");
  assert.deepEqual(answer.missing, ["crm.objects.companies.read", "crm.objects.owners.read"]);
  assert.deepEqual(answer.read, ["crm.objects.contacts.read", "crm.objects.deals.read"]);
  const none = await answerOf(Object.fromEntries(READS.map(([path]) => [path, NO_PERMISSION])));
  assert.ok(none.answer.state === "failed");
  assert.deepEqual(none.answer.missing, SCOPES);
  assert.deepEqual(none.answer.read, []);
});

test("the permissions HubSpot's error lists are never told, only the one of the read", async () => {
  const { answer } = await answerOf({ [COMPANIES]: NO_PERMISSION });
  assert.ok(answer.state === "failed");
  assert.deepEqual(answer.missing, ["crm.objects.companies.read"]);
  const told = ALTERNATIVES.filter(scope => JSON.stringify(answer).includes(scope));
  assert.deepEqual(told, ["crm.objects.companies.read"]);
});

test("a wrong key ends the test at once, and names no permission", async () => {
  const first = await answerOf({ [CONTACTS]: WRONG_KEY });
  assert.ok(first.answer.state === "failed");
  assert.equal(first.answer.code, "refused");
  assert.ok(!("missing" in first.answer) && !("read" in first.answer));
  assert.deepEqual(first.asked, [CONTACTS]);

  const later = await answerOf({ [COMPANIES]: NO_PERMISSION, [DEALS]: WRONG_KEY });
  assert.deepEqual(later.answer, first.answer, "what was missing before is not told");
  assert.deepEqual(later.asked, [CONTACTS, COMPANIES, DEALS]);
});

test("too many requests ends the test, whatever was missing before, with the wait when HubSpot names one", async () => {
  const { answer, asked } = await answerOf({ [COMPANIES]: NO_PERMISSION, [DEALS]: BUSY });
  assert.ok(answer.state === "failed");
  assert.equal(answer.code, "rate-limited");
  assert.ok(!("missing" in answer) && !("retryAfter" in answer));
  assert.deepEqual(asked, [CONTACTS, COMPANIES, DEALS]);

  const wait = async (status: number, header: string) => {
    const r = await answerOf({ [CONTACTS]: { ...BUSY, status, headers: { "retry-after": header } } });
    assert.ok(r.answer.state === "failed");
    return [r.answer.code, r.answer.retryAfter];
  };
  assert.deepEqual(await wait(429, "42"), ["rate-limited", 42]);
  assert.deepEqual(await wait(477, "600"), ["unavailable", 600]);
  for (const unusable of ["0", "-5", "soon", "864000"])
    assert.deepEqual(await wait(429, unusable), ["rate-limited", undefined], unusable);
});

test("an error of HubSpot's own and no answer at all are unavailable", async () => {
  for (const status of [500, 502, 423, 477]) {
    const { answer, asked } = await answerOf({ [COMPANIES]: { status, body: { status: "error" } } });
    assert.ok(answer.state === "failed");
    assert.equal(answer.code, "unavailable", `status ${status}`);
    assert.ok(!("retryAfter" in answer) && !("missing" in answer));
    assert.deepEqual(asked, [CONTACTS, COMPANIES]);
  }
  const { answer } = await answerOf({ [CONTACTS]: "no answer" });
  assert.ok(answer.state === "failed");
  assert.equal(answer.code, "unavailable");
});

test("a read HubSpot does not know, by a wrong name in the settings, is not taken for a wrong key", async () => {
  for (const status of [400, 404]) {
    const { answer } = await answerOf({ [DEALS]: { status, body: { status: "error" } } });
    assert.ok(answer.state === "failed");
    assert.equal(answer.code, "invalid", `status ${status}`);
  }
});

test("a key that could never be sent, as the dots of a hidden key, is a wrong key", async () => {
  const a = account();
  const answer = await createHubspot({ fetch: a.fetch }).connect.test({ key: "••••••••" });
  assert.ok(answer.state === "failed");
  assert.equal(answer.code, "refused");
  assert.deepEqual(a.seen, []);
});

test("a connected account is told by its name, else by its number, and marked when it is a test account", async () => {
  const told = async (details: object) => (await answerOf({ [ACCOUNT]: ok({ ...DETAILS, ...details }) })).answer;
  assert.deepEqual(await told({}), { state: "connected", account: "Brivane Group" });
  for (const portalName of [undefined, null, "", "  "])
    assert.deepEqual(await told({ portalName }), { state: "connected", account: "Account 4400123" });
  for (const accountType of ["DEVELOPER_TEST", "SANDBOX"])
    assert.deepEqual(await told({ accountType }), {
      state: "connected",
      account: "Brivane Group",
      testAccount: true
    });
  assert.deepEqual(await told({ portalName: `${"B".repeat(119)}\u{1F3E2} Group` }), {
    state: "connected",
    account: "B".repeat(119)
  });
});

test("an account read that is refused, or answers another shape, leaves the name out and fails nothing", async () => {
  const replies: (Reply | "no answer")[] = [
    NO_PERMISSION,
    WRONG_KEY,
    BUSY,
    "no answer",
    ok({ portalId: "not a number", portalName: { text: "Brivane" } }),
    ok([]),
    { status: 200, body: null }
  ];
  for (const reply of replies) {
    const { answer } = await answerOf({ [ACCOUNT]: reply });
    assert.deepEqual(answer, { state: "connected" });
  }
});

test("an account with nobody in it yet is connected", async () => {
  const empty = ok({ results: [] });
  const { answer } = await answerOf(Object.fromEntries(READS.map(([path]) => [path, empty])));
  assert.equal(answer.state, "connected");
});

test("a typed key is kept only when all could be read", async () => {
  const refused = createHubspot({ fetch: account({ [COMPANIES]: NO_PERMISSION }).fetch });
  await refused.connect.test({ key: KEY });
  assert.equal(refused.mode(), "recorded");
  const kept = createHubspot({ fetch: account().fetch });
  await kept.connect.test({ key: KEY });
  assert.equal(kept.mode(), "live");
});

test("a read of the copy that is refused says which permission it needed; a wrong key names none", async () => {
  const error = (reply: Reply) =>
    createHubspot({ key: KEY, fetch: account({ [COMPANIES]: reply }).fetch })
      .listClients({})
      .then(
        () => assert.fail("it answered"),
        e => e
      );
  assert.deepEqual((await error(NO_PERMISSION)).missing, ["crm.objects.companies.read"]);
  assert.ok(!("missing" in (await error(WRONG_KEY))));
});

test("the key is in no answer, error or log line, with every part of the answer filled", async () => {
  const lines: string[] = [];
  const keep = { log: console.log, error: console.error, warn: console.warn };
  console.log = console.error = console.warn = (...a: unknown[]) => lines.push(a.join(" "));
  const leaking = (status: number): Reply => ({
    status,
    body: { status: "error", message: `Invented: ${KEY}`, category: KEY, errors: [{ context: { scopes: [KEY] } }] },
    headers: { "retry-after": "42" }
  });
  const answers: string[] = [];
  try {
    for (const status of [401, 403, 429, 477, 500]) {
      const given = { [COMPANIES]: leaking(status) };
      answers.push(JSON.stringify((await answerOf(given)).answer));
      const c = createHubspot({ key: KEY, fetch: account(given).fetch });
      const e = await c.listClients({}).catch(x => x);
      answers.push(`${e.message} ${e.stack} ${JSON.stringify(e)}`);
    }
    answers.push(JSON.stringify((await answerOf({ [ACCOUNT]: ok({ ...DETAILS, accountType: "SANDBOX" }) })).answer));
  } finally {
    Object.assign(console, keep);
  }
  const all = answers.join("\n");
  for (const part of ["missing", "read", "retryAfter", "account", "testAccount"])
    assert.ok(all.includes(`"${part}"`), `${part} was filled`);
  assert.ok(![all, ...lines].join("\n").includes(KEY));
});
