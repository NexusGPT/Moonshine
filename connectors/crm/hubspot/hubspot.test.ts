/* Tests of the HubSpot CRM connector (connectors/crm/hubspot/): the mapping and the paging on its recorded invented replies
   (no key, no network), then each error answer and the key on a fetch given in the test (no network either).
   Run: node --test connectors/crm/hubspot/hubspot.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { protectedPaths } from "../../../server/connectors/protected.ts";
import contract, { person, need, client } from "../../../server/connectors/contracts/crm.ts";
import create, { createHubspot, namesOf, plainText } from "./index.ts";

const noCall = () => {
  throw new Error("the connector called out");
};
const hubspot = (own?) => createHubspot({ fetch: noCall, own });
const INVENTED_KEY = "invented-pat-na1-0000-hubspot-test-key"; /* invented, key-shaped */
const isError = code => e => e instanceof Error && "code" in e && e.name === "ConnectorError" && e.code === code;

/** Every page of a listing, from the first to the one whose next is null. */
type Item = { id: string; state?: string };
async function allPages(fn: (a: { after?: string }) => Promise<{ items: Item[]; next: string | null }>) {
  const items: Item[] = [];
  let after: string | undefined;
  for (let i = 0; i < 10; i++) {
    const r = await fn(after ? { after } : {});
    items.push(...r.items);
    if (!r.next) return items;
    after = r.next;
  }
  throw new Error("more than 10 pages");
}

test("a contact is a person: name, job title, company, city and country, e-mail, notes as history", async () => {
  const p = await hubspot().getPerson({ id: "51001" });
  assert.equal(person.safeParse(p).success, true);
  assert.deepEqual(p, {
    id: "51001",
    name: "Maelis Drovanek",
    headline: "Freight planner",
    email: "maelis.drovanek@example.test",
    location: "Antwerp, Belgium",
    skills: [],
    positions: [{ title: "Freight planner", company: "Tindrabel Freight", from: null, to: null }],
    history: [
      { at: "2026-11-12T09:30", kind: "note", text: "Invented call: open to a planner role." },
      { at: "2026-10-20T15:00", kind: "note", text: "Invented note: met at an invented fair & asked for news." }
    ],
    noEmail: true
  });
});

test("a contact who unsubscribed from all e-mail says so, and one HubSpot says nothing of is unknown", async () => {
  const said = [
    { hs_email_optout: "true" },
    { hs_email_optout: "false" },
    { hs_email_optout: "" },
    { hs_email_optout: null },
    {}
  ];
  const f = fakeFetch(200, { results: said.map((properties, i) => ({ id: String(i + 1), properties })) });
  const c = createHubspot({ key: INVENTED_KEY, fetch: f });
  assert.deepEqual(
    (await c.listPeople({})).items.map(p => p.noEmail),
    [true, false, false, false, null]
  );
  assert.equal(
    new URL(f.seen[0].url).searchParams.get("properties"),
    "firstname,lastname,email,jobtitle,company,city,country,hs_email_optout",
    "and nothing else is asked for"
  );
  assert.equal((await hubspot().getPerson({ id: "51001" })).noEmail, true);
});

test("a contact with no name is named by its e-mail; empty fields are null", async () => {
  const p = await hubspot().getPerson({ id: "51007" });
  assert.equal(p.name, "pell.hasterwick@example.test");
  assert.equal(p.headline, null);
  assert.equal(p.location, null);
  assert.deepEqual(p.positions, []);
});

test("people, companies and deals are read a page at a time with HubSpot's paging.next.after", async () => {
  const c = hubspot();
  const first = await c.listPeople({});
  assert.equal(first.items.length, 4);
  assert.equal(first.next, "51005");
  const second = await c.listPeople({ after: first.next });
  assert.equal(second.items.length, 3);
  assert.equal(second.next, null);
  assert.equal((await allPages(a => c.listClients(a))).length, 4);
  assert.equal((await allPages(a => c.listNeeds({ state: "all", ...a }))).length, 5);
});

test("a query searches HubSpot's contacts", async () => {
  const r = await hubspot().listPeople({ query: "ounsley" });
  assert.deepEqual(
    r.items.map(p => p.name),
    ["Mirabeth Ounsley"]
  );
  assert.equal(r.next, null);
});

test("a company is a client: name, domain as site, own from the setting", async () => {
  const items = await allPages(a => hubspot({ own_company_ids: "61003" }).listClients(a));
  assert.ok(items.every(x => client.safeParse(x).success));
  assert.deepEqual(
    items.find(x => x.id === "61003"),
    { id: "61003", name: "Tindrabel Freight", site: "tindrabel.example.test", own: true }
  );
  assert.deepEqual(
    items.find(x => x.id === "61002"),
    { id: "61002", name: "Quessmoor Labs", site: null, own: false }
  );
});

test("a deal is a need: name, its company, its stage as state, its owner's name, created day", async () => {
  const c = hubspot();
  const n = await c.getNeed({ id: "81001" });
  assert.equal(need.safeParse(n).success, true);
  assert.deepEqual(n, {
    id: "81001",
    title: "Freight planner",
    client: { id: "61003", name: "Tindrabel Freight" },
    state: "open",
    openedOn: "2026-11-02",
    owner: "Ysolde Vantreck",
    description: "Invented need: plans road and rail freight."
  });
  assert.equal((await c.getNeed({ id: "81002" })).state, "won");
  const all = await allPages(a => c.listNeeds({ state: "all", ...a }));
  assert.deepEqual(
    all.map(x => [x.id, x.state]),
    [
      ["81001", "open"],
      ["81002", "won"],
      ["81003", "open"],
      ["81004", "lost"],
      ["81005", "open"]
    ]
  );
});

test("open needs: every open deal when no pipeline is set; the pipeline setting keeps its deals only", async () => {
  const open = await allPages(a => hubspot().listNeeds({ state: "open", ...a }));
  assert.deepEqual(
    open.map(x => x.id),
    ["81001", "81003", "81005"]
  );
  const c = hubspot({ pipeline: "77001" });
  const inPipe = await allPages(a => c.listNeeds(a));
  assert.deepEqual(
    inPipe.map(x => x.id),
    ["81005"]
  );
  await assert.rejects(c.getNeed({ id: "81001" }), isError("not-found"));
});

test("the settings override the table's names and the stages", async () => {
  const n = namesOf({ person_job_title: "role_title", won_stages: "s1, s2", page_size: 500 });
  assert.equal(n.person_job_title, "role_title");
  assert.equal(n.person_first_name, "firstname");
  assert.deepEqual(n.won, ["s1", "s2"]);
  assert.equal(n.pageSize, 100);
  const c = hubspot({ person_job_title: "role_title" });
  assert.equal((await c.getPerson({ id: "51001" })).headline, null);
  assert.equal((await hubspot({ won_stages: "appointmentscheduled" }).getNeed({ id: "81001" })).state, "won");
});

test("a note's HTML body comes back as plain text", () => {
  assert.equal(plainText("<p>One<br>two &amp; <b>three</b></p>"), "One two & three");
});

test("an unknown id throws the typed not-found error", async () => {
  await assert.rejects(hubspot().getPerson({ id: "no-such-person" }), isError("not-found"));
  await assert.rejects(hubspot().getNeed({ id: "no-such-need" }), isError("not-found"));
  await assert.rejects(hubspot().listPeople({ query: 5 }), isError("invalid"));
});

test("no answer carries gender, birth date or age, and no function the contract does not name is answered", async () => {
  const c = hubspot();
  const people = await allPages(a => c.listPeople(a));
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
  const names = Object.keys(c).filter(k => typeof c[k] === "function");
  assert.deepEqual(
    names.filter(k => !(k in contract.functions) && k !== "mode"),
    []
  );
  assert.ok(!("views" in c));
  assert.ok(!("writeCandidate" in c));
});

/** A fetch that answers one status and body, and keeps each request it saw. */
function fakeFetch(status, body) {
  const seen: { url: string; init: { method: string; headers: { authorization: string } } }[] = [];
  const fn = async (url, init) => {
    seen.push({ url: String(url), init });
    return { status, json: async () => body };
  };
  fn.seen = seen;
  return fn;
}

test("HubSpot's error answers map to the contract's errors", async () => {
  const cases = [
    [
      401,
      {
        status: "error",
        message: "Authentication credentials not found.",
        correlationId: "invented-1",
        category: "INVALID_AUTHENTICATION"
      },
      "refused"
    ],
    [
      403,
      {
        status: "error",
        message: "This app hasn't been granted all required scopes.",
        correlationId: "invented-2",
        category: "MISSING_SCOPES"
      },
      "refused"
    ],
    [
      404,
      { status: "error", message: "Object not found.", correlationId: "invented-3", category: "OBJECT_NOT_FOUND" },
      "not-found"
    ],
    [
      429,
      {
        status: "error",
        message: "You have reached your daily limit.",
        errorType: "RATE_LIMIT",
        correlationId: "invented-4",
        policyName: "DAILY",
        requestId: "invented-4r"
      },
      "rate-limited"
    ],
    [
      400,
      { status: "error", message: "Invalid input.", correlationId: "invented-5", category: "VALIDATION_ERROR" },
      "invalid"
    ],
    [502, { status: "error", message: "Bad gateway.", correlationId: "invented-6" }, "unavailable"]
  ];
  for (const [status, body, code] of cases) {
    const c = createHubspot({ key: INVENTED_KEY, fetch: fakeFetch(status, body) });
    await assert.rejects(c.listClients({}), isError(code), `status ${status}`);
  }
  const down = createHubspot({
    key: INVENTED_KEY,
    fetch: async () => {
      throw new Error("no network");
    }
  });
  await assert.rejects(down.getNeed({ id: "81001" }), isError("unavailable"));
  const refused = await createHubspot({ key: INVENTED_KEY, fetch: fakeFetch(401, cases[0][1]) }).connect.test({});
  assert.equal(refused.state, "failed");
});

test("live, the key goes in the Authorization header only and the paging cursor is passed as after", async () => {
  const f = fakeFetch(200, {
    results: [],
    paging: { next: { after: "61009", link: "https://api.hubapi.com/crm/objects/2026-09/companies?after=61009" } }
  });
  const c = createHubspot({ key: INVENTED_KEY, fetch: f });
  assert.equal(c.mode(), "live");
  assert.deepEqual(await c.listClients({ after: "61005" }), { items: [], next: "61009" });
  const { url, init } = f.seen[0];
  assert.equal(new URL(url).origin, "https://api.hubapi.com");
  assert.equal(new URL(url).pathname, "/crm/objects/2026-09/companies");
  assert.equal(new URL(url).searchParams.get("after"), "61005");
  assert.equal(init.method, "GET");
  assert.equal(init.headers.authorization, `Bearer ${INVENTED_KEY}`);
  assert.ok(!url.includes(INVENTED_KEY));
});

test("the key never leaves: not in an error, a test answer, an answer or the log", async () => {
  const lines: string[] = [];
  const keep = { log: console.log, error: console.error, warn: console.warn };
  console.log = console.error = console.warn = (...a) => lines.push(a.join(" "));
  try {
    for (const status of [401, 403, 429, 500]) {
      const c = createHubspot({
        key: INVENTED_KEY,
        fetch: fakeFetch(status, { status: "error", message: `bad key ${INVENTED_KEY}`, category: INVENTED_KEY })
      });
      const e = await c.listPeople({}).catch(x => x);
      assert.ok(!String(e.message).includes(INVENTED_KEY) && !JSON.stringify(e).includes(INVENTED_KEY));
      assert.ok(!JSON.stringify(await c.connect.test({ key: INVENTED_KEY })).includes(INVENTED_KEY));
    }
    const ok = createHubspot({
      key: INVENTED_KEY,
      fetch: fakeFetch(200, { id: "51001", properties: { firstname: "Maelis" } })
    });
    assert.ok(!JSON.stringify(await ok.getPerson({ id: "51001" })).includes(INVENTED_KEY));
    assert.ok(!JSON.stringify(ok).includes(INVENTED_KEY));
  } finally {
    Object.assign(console, keep);
  }
  assert.ok(!lines.join("\n").includes(INVENTED_KEY));
});

test("the key comes from the environment the registry hands over, and a typed key Test accepted is kept", async () => {
  assert.equal(create({ env: {} }).mode(), "recorded");
  assert.equal(create({ env: { MOONSHINE_KEY_CRM_HUBSPOT: INVENTED_KEY } }).mode(), "live");
  const f = fakeFetch(200, { results: [] });
  const c = createHubspot({ fetch: f });
  assert.equal(c.mode(), "recorded");
  assert.deepEqual(await c.connect.test({ key: INVENTED_KEY }), { state: "connected" });
  assert.equal(c.mode(), "live");
  assert.equal(f.seen[0].init.headers.authorization, `Bearer ${INVENTED_KEY}`);
});

/* The corrections from HubSpot's documentation (saved pages: crm-check/docs-hubspot/). */

/** A fetch that answers by route: answer(method, path, body, url) -> [status, body]; keeps each request it saw. */
function routeFetch(answer) {
  const seen: { method: string; path: string; url: string; body: { inputs: { id: string }[] } }[] = [];
  const fn = async (url, init) => {
    const u = new URL(String(url));
    const body = init.body ? JSON.parse(init.body) : null;
    seen.push({ method: init.method, path: u.pathname, url: String(url), body });
    const [status, reply] = answer(init.method, u.pathname, body, u);
    return { status, json: async () => reply };
  };
  fn.seen = seen;
  return fn;
}

/* The 429 body of usage-guidelines.md: errorType RATE_LIMIT and policyName, no category. */
const RATE_LIMIT_BODY = policyName => ({
  status: "error",
  message: "You have reached your limit.",
  errorType: "RATE_LIMIT",
  correlationId: "invented-429",
  policyName,
  requestId: "invented-429r"
});

test("correction 1: a 429 as documented (errorType, no category) is rate-limited and its message names RATE_LIMIT", async () => {
  for (const policy of ["DAILY", "TEN_SECONDLY_ROLLING"]) {
    const c = createHubspot({ key: INVENTED_KEY, fetch: fakeFetch(429, RATE_LIMIT_BODY(policy)) });
    const e = await c.listClients({}).catch(x => x);
    assert.equal(e.code, "rate-limited", policy);
    assert.match(e.message, /^HubSpot answered 429 RATE_LIMIT$/, policy);
  }
});

test("correction 2: each recorded owner answer has the fields the documentation requires, type PERSON", async () => {
  const { readFileSync } = await import("node:fs");
  const replies = JSON.parse(readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8")).replies;
  const owners = Object.entries<{ body: { type: string } }>(replies).filter(([k]) =>
    k.startsWith("GET /crm/owners/2026-09/")
  );
  assert.equal(owners.length, 2);
  for (const [k, r] of owners) {
    for (const field of ["archived", "createdAt", "id", "type", "updatedAt"])
      assert.ok(field in r.body, `${k} ${field}`);
    assert.equal(r.body.type, "PERSON", k);
  }
});

/* Deal pipelines as pipelines-guide.md shows them: a stage's metadata.probability, "1.0" closed won, "0.0" closed lost. */
const stage = (id, label, probability, order) => ({
  id,
  label,
  displayOrder: order,
  metadata: { isClosed: String(probability === "1.0" || probability === "0.0"), probability },
  createdAt: "2026-01-05T09:00:00.000Z",
  updatedAt: "2026-01-05T09:00:00.000Z",
  archived: false
});
const PIPELINES = {
  results: [
    {
      id: "77001",
      label: "Invented renewals",
      displayOrder: 1,
      createdAt: "2026-01-05T09:00:00.000Z",
      updatedAt: "2026-01-05T09:00:00.000Z",
      archived: false
    }
  ]
};
const STAGES_77001 = {
  results: [
    stage("77002", "Invented open", "0.5", 0),
    stage("77003", "Invented won", "1.0", 1),
    stage("77004", "Invented lost", "0.0", 2)
  ]
};
const deal = (id, pipeline, dealstage) => ({
  id,
  properties: {
    dealname: `Invented deal ${id}`,
    pipeline,
    dealstage,
    createdate: "2026-08-01T08:00:00.000Z",
    hubspot_owner_id: null,
    description: null
  },
  createdAt: "2026-08-01T08:00:00.000Z",
  updatedAt: "2026-08-02T08:00:00.000Z",
  archived: false
});
const DEALS = {
  "81101": deal("81101", "77001", "77003"),
  "81102": deal("81102", "77001", "77004"),
  "81103": deal("81103", "77001", "77002"),
  "81104": deal("81104", "default", "closedwon")
};
function dealRoutes(pipelinesStatus = 200) {
  return routeFetch((method, p) => {
    if (p === "/crm/pipelines/2026-09/deals")
      return pipelinesStatus === 200
        ? [200, PIPELINES]
        : [
            pipelinesStatus,
            { status: "error", message: "Invented limit.", correlationId: "invented-p", errorType: "RATE_LIMIT" }
          ];
    if (p === "/crm/pipelines/2026-09/deals/77001/stages") return [200, STAGES_77001];
    const m = /^\/crm\/objects\/2026-09\/deals\/(\d+)$/.exec(p);
    if (m && DEALS[m[1]]) return [200, DEALS[m[1]]];
    if (p === "/crm/objects/2026-09/deals") return [200, { results: Object.values(DEALS) }];
    return [404, { status: "error", message: "Invented not found.", correlationId: "invented-n" }];
  });
}

/** HubSpot on any version of its API: answers by the family of the address and what follows the version. */
function anyVersion(
  owner: object = { id: "91001", firstName: "Ysolde", lastName: "Vantreck" },
  ownerStatus = 200,
  companyStatus = 200
) {
  const note = {
    id: "71001",
    properties: { hs_note_body: "Invented note.", hs_timestamp: "2026-11-01T09:00:00.000Z" }
  };
  const contact = {
    id: "51001",
    properties: { firstname: "Maelis" },
    associations: { notes: { results: [{ id: "71001" }] } }
  };
  const company = { id: "61001", properties: { name: "Vardelune Works" } };
  const need = {
    id: "81001",
    properties: { dealname: "Site engineer", dealstage: "77002", hubspot_owner_id: "91001" },
    associations: { companies: { results: [{ id: "61001" }] } }
  };
  return routeFetch((method, p) => {
    if (/\/owners\//.test(p)) return [ownerStatus, owner];
    if (/\/lists\//.test(p))
      return [200, { lists: [], list: { processingStatus: "COMPLETE" }, results: [{ recordId: "51001" }] }];
    if (companyStatus !== 200 && /\/companies\/61001/.test(p))
      return [companyStatus, { status: "error", message: "Invented.", correlationId: "invented-c" }];
    if (/\/stages$/.test(p)) return [200, STAGES_77001];
    if (/\/pipelines\//.test(p)) return [200, PIPELINES];
    const records = /\/contacts/.test(p) ? contact : /\/companies/.test(p) ? company : /\/deals/.test(p) ? need : note;
    return [200, method === "GET" && /\/\d+$/.test(p) ? records : { results: [records] }];
  });
}

test("every address carries the current API version, in its place of each family", async () => {
  const f = anyVersion();
  const c = createHubspot({ key: INVENTED_KEY, fetch: f });
  const walk = {
    listNeeds: [() => c.listNeeds({ state: "all" })],
    getNeed: [() => c.getNeed({ id: "81001" })],
    listPeople: [() => c.listPeople({}), () => c.listPeople({ query: "ounsley" })],
    getPerson: [() => c.getPerson({ id: "51001" })],
    listClients: [() => c.listClients({})],
    groups: [() => c.groups(), () => c.listPeople({ group: "31001" })]
  };
  assert.deepEqual(
    Object.keys(walk).sort(),
    Object.keys(contract.functions)
      .filter(name => name in c)
      .sort(),
    "every function of the contract the connector has is walked"
  );
  for (const calls of Object.values(walk)) for (const ask of calls) await ask();
  const paths = f.seen.map(s => s.path);
  assert.deepEqual(
    paths.filter(p => !/^\/crm\/(objects|owners|pipelines|lists)\/2026-09\//.test(p) || p.includes("/crm/v3/")),
    []
  );
  for (const family of ["objects", "owners", "pipelines", "lists"])
    assert.ok(
      paths.some(p => p.startsWith(`/crm/${family}/`)),
      `${family} was read`
    );
});

test("no recorded reply is of the old version, in its key or its link", async () => {
  const { readFileSync } = await import("node:fs");
  assert.doesNotMatch(readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8"), /\/crm\/v3\//);
});

test("an owner that is a queue has no name: the need stays, with owner null", async () => {
  const f = anyVersion({ id: "91001", type: "QUEUE", archived: false });
  const n = await createHubspot({ key: INVENTED_KEY, fetch: f }).getNeed({ id: "81001" });
  assert.deepEqual([n.id, n.owner], ["81001", null]);
});

test("an owner that could not be read never costs a need, and is asked again only when the failure may pass", async () => {
  for (const [status, asked] of [
    [403, 1],
    [404, 1],
    [429, 2],
    [500, 2]
  ]) {
    const f = anyVersion({ status: "error", message: "Invented refusal.", correlationId: "invented-o" }, status);
    const c = createHubspot({ key: INVENTED_KEY, fetch: f });
    for (let i = 0; i < 2; i++) {
      const { items } = await c.listNeeds({ state: "all" });
      assert.deepEqual(
        items.map(n => [n.id, n.owner]),
        [["81001", null]],
        `status ${status}`
      );
    }
    assert.equal(f.seen.filter(s => /\/owners\//.test(s.path)).length, asked, `status ${status}`);
  }
});

test("a deleted company never costs a need; one HubSpot is too busy for ends the reading, so no wrong name is copied", async () => {
  const { items } = await createHubspot({ key: INVENTED_KEY, fetch: anyVersion(undefined, 200, 404) }).listNeeds({
    state: "all"
  });
  assert.deepEqual(
    items.map(n => [n.id, n.client]),
    [["81001", { id: "61001", name: "company 61001" }]]
  );
  await assert.rejects(
    createHubspot({ key: INVENTED_KEY, fetch: anyVersion(undefined, 200, 429) }).listNeeds({ state: "all" }),
    isError("rate-limited")
  );
});

test("two readings of the needs at once ask for the pipelines once", async () => {
  const f = anyVersion();
  const c = createHubspot({ key: INVENTED_KEY, fetch: f });
  await Promise.all([c.listNeeds({}), c.listNeeds({})]);
  assert.equal(f.seen.filter(s => /\/pipelines\/.*deals$/.test(s.path)).length, 1);
  assert.equal(f.seen.filter(s => /\/stages$/.test(s.path)).length, 1);
});

test("the stages and the names are read anew for a later copy: HubSpot may have changed them since", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-24T05:00:00Z") });
  const f = anyVersion();
  const c = createHubspot({ key: INVENTED_KEY, fetch: f });
  const asked = (what: RegExp) => f.seen.filter(s => what.test(s.path)).length;
  const reads = () => [/\/stages$/, /\/companies\/61001$/, /\/owners\/.*\/91001$/].map(asked);
  await c.listNeeds({});
  await c.listNeeds({ after: "2" });
  assert.deepEqual(reads(), [1, 1, 1], "once for the pages of one copy");
  t.mock.timers.tick(24 * 60 * 60 * 1000);
  await c.listNeeds({ after: "3" });
  assert.deepEqual(reads(), [1, 1, 1], "a copy keeps to its end what it began with");
  await c.listNeeds({});
  assert.deepEqual(reads(), [2, 2, 2], "the copy of the next day");
});

test("correction 3: a deal's state comes from its stage's probability in the pipeline (1.0 won, 0.0 lost), numeric stage ids included", async () => {
  const f = dealRoutes();
  const c = createHubspot({ key: INVENTED_KEY, fetch: f });
  assert.equal((await c.getNeed({ id: "81101" })).state, "won");
  assert.equal((await c.getNeed({ id: "81102" })).state, "lost");
  assert.equal((await c.getNeed({ id: "81103" })).state, "open");
  const all = await c.listNeeds({ state: "all" });
  assert.deepEqual(
    all.items.map(x => [x.id, x.state]),
    [
      ["81101", "won"],
      ["81102", "lost"],
      ["81103", "open"],
      ["81104", "open"]
    ]
  );
  assert.deepEqual(
    (await c.listNeeds({ state: "open" })).items.map(x => x.id),
    ["81103", "81104"]
  );
  assert.equal(
    f.seen.filter(s => s.path === "/crm/pipelines/2026-09/deals").length,
    1,
    "the pipelines are read once per connector"
  );
  assert.equal(
    f.seen.filter(s => s.path === "/crm/pipelines/2026-09/deals/77001/stages").length,
    1,
    "each pipeline's stages are read once"
  );
  assert.ok(f.seen.filter(s => s.path.startsWith("/crm/pipelines/2026-09")).every(s => s.method === "GET"));
});

test("correction 3: when the pipelines read fails without a refusal, the default stage ids closedwon and closedlost are the fallback", async () => {
  const c = createHubspot({ key: INVENTED_KEY, fetch: dealRoutes(429) });
  assert.equal((await c.getNeed({ id: "81104" })).state, "won");
  assert.equal((await c.getNeed({ id: "81101" })).state, "open");
});

test("correction 3: the recorded replies hold the deal pipelines and their stages as the documentation shows them", async () => {
  const { readFileSync } = await import("node:fs");
  const replies = JSON.parse(readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8")).replies;
  const list = replies["GET /crm/pipelines/2026-09/deals"];
  assert.equal(list?.status, 200);
  for (const p of list.body.results) {
    const stages = replies[`GET /crm/pipelines/2026-09/deals/${p.id}/stages`];
    assert.equal(stages?.status, 200, p.id);
    for (const s of stages.body.results)
      assert.match(String(s.metadata?.probability), /^[01]\.\d+$/, `${p.id} ${s.id}`);
  }
});

test("correction 4: a person's notes are read in batches of at most 100 ids", async () => {
  const noteIds = Array.from({ length: 150 }, (_, i) => String(72001 + i));
  const f = routeFetch((method, p, body) => {
    if (p === "/crm/objects/2026-09/contacts/51001")
      return [
        200,
        {
          id: "51001",
          properties: { firstname: "Maelis", lastname: "Drovanek" },
          createdAt: "2026-02-03T08:15:00.000Z",
          updatedAt: "2026-11-20T10:02:00.000Z",
          archived: false,
          associations: { notes: { results: noteIds.map(id => ({ id, type: "contact_to_note" })) } }
        }
      ];
    if (p === "/crm/objects/2026-09/notes/batch/read")
      return [
        200,
        {
          status: "COMPLETE",
          results: body.inputs.map(({ id }) => ({
            id,
            properties: { hs_note_body: `<p>Invented note ${id}</p>`, hs_timestamp: "2026-11-01T09:00:00.000Z" },
            createdAt: "2026-11-01T09:00:00.000Z",
            updatedAt: "2026-11-01T09:00:00.000Z",
            archived: false
          })),
          startedAt: "2026-11-25T10:00:00.000Z",
          completedAt: "2026-11-25T10:00:00.120Z"
        }
      ];
    return [404, { status: "error", message: "Invented not found.", correlationId: "invented-n" }];
  });
  const p = await createHubspot({ key: INVENTED_KEY, fetch: f }).getPerson({ id: "51001" });
  const batches = f.seen.filter(s => s.path === "/crm/objects/2026-09/notes/batch/read");
  assert.deepEqual(
    batches.map(b => b.body.inputs.length),
    [100, 50]
  );
  assert.deepEqual(
    batches.flatMap(b => b.body.inputs.map(x => x.id)),
    noteIds
  );
  assert.equal(p.history.length, 150);
});

test("correction 5: only the first page of a contact's note associations is read, with no guessed route", async () => {
  const f = routeFetch((method, p, body) => {
    if (p === "/crm/objects/2026-09/contacts/51001")
      return [
        200,
        {
          id: "51001",
          properties: { firstname: "Maelis", lastname: "Drovanek" },
          createdAt: "2026-02-03T08:15:00.000Z",
          updatedAt: "2026-11-20T10:02:00.000Z",
          archived: false,
          associations: {
            notes: {
              results: [{ id: "71001", type: "contact_to_note" }],
              paging: { next: { after: "invented-cursor", link: "?after=invented-cursor" } }
            }
          }
        }
      ];
    if (p === "/crm/objects/2026-09/notes/batch/read")
      return [
        200,
        {
          status: "COMPLETE",
          results: body.inputs.map(({ id }) => ({
            id,
            properties: { hs_note_body: "<p>Invented note.</p>", hs_timestamp: "2026-11-01T09:00:00.000Z" }
          }))
        }
      ];
    return [404, { status: "error", message: "Invented not found.", correlationId: "invented-n" }];
  });
  const p = await createHubspot({ key: INVENTED_KEY, fetch: f }).getPerson({ id: "51001" });
  assert.equal(p.history.length, 1);
  assert.deepEqual(
    f.seen.map(s => `${s.method} ${s.path}`),
    ["GET /crm/objects/2026-09/contacts/51001", "POST /crm/objects/2026-09/notes/batch/read"]
  );
  const { readFileSync } = await import("node:fs");
  const readme = readFileSync(new URL("./README.md", import.meta.url), "utf8");
  assert.match(readme, /first page of the contact's note associations/);
});

test("correction 6: a 429 on the search route is rate-limited like any 429, and nothing retries", async () => {
  const f = fakeFetch(429, RATE_LIMIT_BODY("TEN_SECONDLY_ROLLING"));
  const e = await createHubspot({ key: INVENTED_KEY, fetch: f })
    .listPeople({ query: "ounsley" })
    .catch(x => x);
  assert.equal(e.code, "rate-limited");
  assert.match(e.message, /RATE_LIMIT/);
  assert.equal(f.seen.length, 1);
  assert.equal(new URL(f.seen[0].url).pathname, "/crm/objects/2026-09/contacts/search");
  assert.equal(f.seen[0].init.method, "POST");
});

test("correction 7: the README says what was checked against the documentation, and what was run on an account", async () => {
  const { readFileSync } = await import("node:fs");
  const readme = readFileSync(new URL("./README.md", import.meta.url), "utf8");
  assert.match(readme, /^## Checked against HubSpot's documentation on 24 December 2026$/m);
  assert.match(readme, /^## Run on a test account on 24 December 2026$/m);
  assert.doesNotMatch(readme, /Not yet run against a live/);
  assert.doesNotMatch(readme, /have not been checked/);
  assert.doesNotMatch(readme, /Documentation pages used: none/);
  for (const w of [
    "OBJECT_NOT_FOUND",
    "INVALID_AUTHENTICATION",
    "closedwon",
    "https://developers.hubspot.com/docs/api-reference/latest/crm/objects/contacts/guide.md",
    "https://developers.hubspot.com/docs/developer-tooling/platform/usage-guidelines.md"
  ])
    assert.ok(readme.includes(w), w);
});
