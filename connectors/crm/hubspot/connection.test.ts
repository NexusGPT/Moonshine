/* Tests of HubSpot's connection test: it passes once all the copy needs was read, names each permission that was not
   given, and tells a wrong key, a wait and no answer apart. Every name, number and key is invented; nothing is called.
   Run: node --test connectors/crm/hubspot/connection.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connectTestOutput } from "../../../server/connectors/contracts/_shapes.ts";
import { createHubspot } from "./index.ts";
import { checkShapes } from "./live-check/shapes.ts";

const KEY = "invented-pat-eu1-0000-connection-test-key"; /* invented, key-shaped */

const CONTACTS = "/crm/objects/2026-09/contacts";
const COMPANIES = "/crm/objects/2026-09/companies";
const DEALS = "/crm/objects/2026-09/deals";
const PIPELINES = "/crm/pipelines/2026-09/deals";
const OWNERS = "/crm/owners/2026-09";
const LISTS = "/crm/lists/2026-09";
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
/* the fields of both refusals are those HubSpot sent on a test account; their texts are invented */
const WRONG_KEY: Reply = {
  status: 401,
  body: {
    status: "error",
    message: "Invented: no such key.",
    correlationId: "invented-0000-401",
    category: "INVALID_AUTHENTICATION"
  }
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
    correlationId: "invented-0000-403",
    errors: [{ message: "Invented.", context: { requiredGranularScopes: ALTERNATIVES } }],
    links: { scopes: "https://example.test/scopes" },
    category: "MISSING_SCOPES"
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

/* HubSpot takes a few minutes to apply a permission, and answers both ways meanwhile: the deals can be read while their
   pipelines are refused, though both need the same permission. */
const won = { id: "81001", properties: { dealname: "Site engineer", pipeline: "77001", dealstage: "77003" } };
const STAGES = `${PIPELINES}/77001/stages`;
const DEALS_ANSWERED: { [path: string]: Reply } = {
  [DEALS]: ok({ results: [won] }),
  [`${DEALS}/81001`]: ok(won),
  [PIPELINES]: ok({ results: [{ id: "77001" }] }),
  [STAGES]: ok({ results: [{ id: "77003", metadata: { isClosed: "true", probability: "1.0" } }] })
};

test("deals whose stages are refused are not told as open: the reading is refused and names the permission", async () => {
  for (const path of [PIPELINES, STAGES]) {
    const c = createHubspot({ key: KEY, fetch: account({ ...DEALS_ANSWERED, [path]: NO_PERMISSION }).fetch });
    for (const ask of [() => c.listNeeds({ state: "open" }), () => c.getNeed({ id: "81001" })]) {
      const e = await ask().then(
        answer => assert.fail(`${path}: it answered ${JSON.stringify(answer)}`),
        e => e
      );
      assert.equal(e.code, "refused", path);
      assert.deepEqual(e.missing, ["crm.objects.deals.read"], path);
    }
  }
});

test("stages that could not be read are asked for again at the next reading, and kept once read", async () => {
  for (const failed of [NO_PERMISSION, BUSY, { status: 500, body: { status: "error" } }]) {
    const settling = account({ ...DEALS_ANSWERED, [PIPELINES]: failed });
    const settled = account(DEALS_ANSWERED);
    let now = settling;
    const c = createHubspot({ key: KEY, fetch: (address, init) => now.fetch(address, init) });
    await c.listNeeds({ state: "all" }).catch(() => null);
    now = settled;
    for (let i = 0; i < 2; i++)
      assert.deepEqual(
        (await c.listNeeds({ state: "all" })).items.map(n => n.state),
        ["won"],
        `status ${failed.status}`
      );
    assert.equal(settled.paths().filter(path => path === PIPELINES).length, 1);
  }
});

/** The names of the fields of an answer, in one order. */
const fieldsOf = (o: object) => Object.keys(o).sort();
const fields = (names: string) => names.split(" ").sort();

test("the recorded replies have the fields HubSpot answered on a test account", () => {
  const { replies } = JSON.parse(readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8"));
  const records = (path: string) =>
    Object.keys(replies)
      .filter(k => k.startsWith(`GET ${path}`) && replies[k].status === 200)
      .flatMap(k => replies[k].body.results ?? [replies[k].body]);
  const own: [path: string, properties: string][] = [
    /* hs_email_optout is from the documentation: no account has answered it yet */
    [
      CONTACTS,
      "city company country createdate email firstname hs_email_optout hs_object_id jobtitle lastmodifieddate lastname"
    ],
    [COMPANIES, "createdate domain hs_lastmodifieddate hs_object_id name"],
    [DEALS, "createdate dealname dealstage description hs_lastmodifieddate hs_object_id hubspot_owner_id pipeline"]
  ];
  for (const [path, properties] of own) {
    assert.ok(records(path).length > 1, path);
    for (const record of records(path)) {
      const { associations, ...rest } = record;
      assert.deepEqual(
        fieldsOf(rest),
        fields("id properties createdAt updatedAt archived url"),
        `${path} ${record.id}`
      );
      assert.deepEqual(fieldsOf(record.properties), fields(properties), `${path} ${record.id}`);
      if (associations && path === DEALS)
        for (const company of associations.companies.results) assert.deepEqual(fieldsOf(company), ["id", "type"]);
    }
  }
  const pipelines = replies[`GET ${PIPELINES}`].body.results;
  for (const pipeline of pipelines) {
    assert.deepEqual(fieldsOf(pipeline), fields("id label displayOrder stages createdAt updatedAt archived"));
    assert.deepEqual(pipeline.stages, replies[`GET ${PIPELINES}/${pipeline.id}/stages`].body.results);
    for (const stage of pipeline.stages) {
      assert.deepEqual(
        fieldsOf(stage),
        fields("id label displayOrder metadata createdAt updatedAt writePermissions archived")
      );
      assert.deepEqual([typeof stage.metadata.isClosed, typeof stage.metadata.probability], ["string", "string"]);
    }
  }
  for (const owner of records(OWNERS))
    assert.deepEqual(
      fieldsOf(owner),
      fields("id email type firstName lastName userId userIdIncludingInactive createdAt updatedAt archived")
    );
  assert.deepEqual(
    fieldsOf(replies[`GET ${ACCOUNT}`].body),
    fields(
      "portalId accountType timeZone companyCurrency additionalCurrencies utcOffset utcOffsetMilliseconds portalName createdAt uiDomain dataHostingLocation"
    )
  );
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

/* The check a person runs with a real key (live-check/shapes.ts): what it prints is pasted elsewhere, so it must hold no
   value of the account. */

const LIVE = {
  contact: {
    id: "51001",
    properties: { firstname: "Ysolde", lastname: "Vantreck", email: "ysolde.vantreck@example.test", jobtitle: null },
    createdAt: "2026-02-03T08:15:00.000Z",
    archived: false,
    associations: { notes: { results: [{ id: "71001", type: "contact_to_note" }] } }
  },
  note: {
    id: "71001",
    properties: { hs_note_body: "<p>Invented talk.</p>", hs_timestamp: "2026-11-12T09:30:00.000Z" }
  },
  company: { id: "61001", properties: { name: "Brivane Group", domain: "brivane.example.test" } },
  deal: {
    id: "81001",
    properties: { dealname: "Invented planner", dealstage: "77002", hubspot_owner_id: "91001" },
    associations: { companies: { results: [{ id: "61001", type: "deal_to_company" }] } }
  },
  pipeline: { id: "77001", label: "Invented renewals" },
  stage: { id: "77002", label: "Invented talks", metadata: { probability: "0.5" } },
  list: {
    listId: "31001",
    name: "Invented renewals list",
    processingStatus: "COMPLETE",
    additionalProperties: { hs_list_size: "734" }
  },
  owner: { id: "91001", email: "corwin.halbeck@example.test", firstName: "Corwin", lastName: "Halbeck", userId: 92001 }
};
const LIVE_READS: { [path: string]: Reply } = {
  [CONTACTS]: ok({ results: [LIVE.contact], paging: { next: { after: "51999" } } }),
  [`${CONTACTS}/search`]: ok({ total: 734, results: [LIVE.contact] }),
  [`${CONTACTS}/51001`]: ok(LIVE.contact),
  "/crm/objects/2026-09/notes/batch/read": ok({ status: "COMPLETE", results: [LIVE.note] }),
  [`${LISTS}/search`]: ok({ lists: [LIVE.list], hasMore: false, offset: 1 }),
  [`${LISTS}/31001`]: ok({ list: LIVE.list }),
  [`${LISTS}/31001/memberships`]: ok({ results: [{ recordId: "51001" }] }),
  [`${CONTACTS}/batch/read`]: ok({ status: "COMPLETE", results: [LIVE.contact] }),
  [COMPANIES]: ok({ results: [LIVE.company] }),
  [`${COMPANIES}/61001`]: ok(LIVE.company),
  [DEALS]: ok({ results: [LIVE.deal] }),
  [`${DEALS}/81001`]: ok(LIVE.deal),
  "/crm/objects/2026-09/0-3": ok({ results: [LIVE.deal] }),
  [PIPELINES]: ok({ results: [LIVE.pipeline] }),
  [`${PIPELINES}/77001/stages`]: ok({ results: [LIVE.stage] }),
  [OWNERS]: ok({ results: [LIVE.owner] }),
  [`${OWNERS}/91001`]: ok(LIVE.owner)
};

/** What the check prints on that account. */
async function printed(given: { [path: string]: Reply | "no answer" } = {}, key = KEY) {
  const lines: string[] = [];
  const a = account({ ...LIVE_READS, ...given });
  const r = await checkShapes({
    env: { MOONSHINE_KEY_CRM_HUBSPOT: key },
    fetch: a.fetch,
    say: line => lines.push(line)
  });
  assert.equal(r.ran, true);
  return { lines, text: lines.join("\n"), seen: a.seen };
}

/** Every value held by an answer, as text. */
const valuesOf = (v: unknown): string[] =>
  typeof v === "object" && v !== null ? Object.values(v).flatMap(valuesOf) : v === null ? [] : [String(v)];

test("the live check calls nothing without a key, and says so", async () => {
  const a = account();
  const lines: string[] = [];
  assert.deepEqual(await checkShapes({ env: {}, fetch: a.fetch, say: line => lines.push(line) }), { ran: false });
  assert.deepEqual(a.seen, []);
  assert.match(lines.join("\n"), /^not run: .*MOONSHINE_KEY_CRM_HUBSPOT/);
});

test("the live check prints each read once: its address without the ids, its status, its fields and their types", async () => {
  const { lines } = await printed();
  const reads = lines.filter(l => /^(GET|POST) /.test(l));
  const addresses = new Set(reads.map(l => l.split(" ").slice(0, 3).join(" ")));
  assert.deepEqual(
    [...addresses].sort(),
    [
      `GET ${ACCOUNT} 200`,
      `GET ${OWNERS} 200`,
      `GET ${OWNERS}/… 200`,
      `GET ${PIPELINES} 200`,
      `GET ${PIPELINES}/…/stages 200`,
      `GET ${CONTACTS} 200`,
      `GET ${CONTACTS}/… 200`,
      `GET ${COMPANIES} 200`,
      `GET ${COMPANIES}/… 200`,
      `GET ${DEALS} 200`,
      `GET ${DEALS}/… 200`,
      "GET /crm/objects/2026-09/0-3 200",
      `GET ${LISTS}/… 200`,
      `GET ${LISTS}/…/memberships 200`,
      `POST ${LISTS}/search 200`,
      `POST ${CONTACTS}/batch/read 200`,
      `POST ${CONTACTS}/search 200`,
      "POST /crm/objects/2026-09/notes/batch/read 200"
    ].sort()
  );
  assert.equal(new Set(reads).size, reads.length, "no line comes twice");
  const deals = reads.find(l => l.startsWith(`GET ${DEALS} `));
  assert.match(deals ?? "", /associations: \{ companies: \{ results: \[\{ id: text, type: text \}\] \} \}/);
  assert.match(lines.join("\n"), /portalId: number/);
  assert.match(lines.join("\n"), /a need has its client: yes/);
  assert.match(lines.join("\n"), /the lists say how many they hold: yes/);
});

test("the live check prints no value of the account, and never the key", async () => {
  const { text } = await printed();
  const values = [...Object.values(LIVE_READS).map(r => r.body), DETAILS].flatMap(valuesOf).filter(v => v.length > 1);
  assert.ok(values.includes("Vantreck") && values.includes("4400123") && values.includes("Brivane Group"));
  assert.deepEqual(
    values.filter(v => v !== "true" && v !== "false" && text.includes(v)),
    []
  );
  assert.ok(!text.includes(KEY));

  /* a body keyed by its values gives none away, and a name that is the key drops the line */
  const keyed = await printed({
    [CONTACTS]: ok({ "ysolde.vantreck@example.test": 1, "51001": 2, "Ysolde Vantreck": 3 })
  });
  assert.match(keyed.text, new RegExp(`GET ${CONTACTS} 200 \\{ …: number \\}`));
  for (const v of ["ysolde", "Ysolde", "51001"]) assert.ok(!keyed.text.includes(v), v);
  const short = "invented-short-key"; /* short enough to pass for a field's name */
  const named = await printed({ [CONTACTS]: ok({ [short]: 4 }) }, short);
  assert.ok(!named.text.includes(short));
  assert.match(named.text, /a line was left out/);
});

test("the live check says how a refusal looks: the fields, HubSpot's own word, the names of the limit's headers", async () => {
  const headers = { "x-hubspot-ratelimit-daily": "250000", "retry-after": "61", "x-invented": "17" };
  const refused = await printed({ [DEALS]: { ...NO_PERMISSION, headers } });
  const line = refused.lines.find(l => l.startsWith(`GET ${DEALS} 403`)) ?? "";
  assert.match(line, /category MISSING_SCOPES/);
  assert.match(line, /requiredGranularScopes: \[text\]/);
  assert.match(line, /headers: retry-after, x-hubspot-ratelimit-daily$/);
  for (const v of ["250000", "61", "Invented", "automation"]) assert.ok(!line.includes(v), v);
  assert.match(refused.text, /missing crm\.objects\.deals\.read/);
  assert.ok(
    refused.seen.some(s => s.path === OWNERS),
    "the other reads go on"
  );

  const leaking = await printed({ [CONTACTS]: { status: 401, body: { category: KEY, errorType: "ysolde" } } });
  assert.ok(!leaking.text.includes(KEY) && !leaking.text.includes("ysolde"));
});

test("the live check stops at a wrong key and at a limit, and writes nothing", async () => {
  for (const reply of [WRONG_KEY, BUSY]) {
    const { seen, text } = await printed({ [CONTACTS]: reply });
    assert.equal(seen.length, 1, `status ${reply.status}`);
    assert.match(text, new RegExp(`GET ${CONTACTS} ${reply.status}`));
  }
  const { seen } = await printed();
  assert.deepEqual(
    [...new Set(seen.filter(s => s.method !== "GET").map(s => `${s.method} ${s.path}`))].sort(),
    [
      `POST ${CONTACTS}/batch/read`,
      `POST ${CONTACTS}/search`,
      `POST ${LISTS}/search`,
      "POST /crm/objects/2026-09/notes/batch/read"
    ].sort()
  );
});
