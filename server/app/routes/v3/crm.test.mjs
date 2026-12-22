// node --test server/app/routes/v3/crm.test.mjs : the CRM read routes (docs/CRM-MAP.md) against the FAKE CRM
// tool of adapters/crm/v3/tests/fake-v3.mjs (no network, no database). Every value is invented.
import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { ApiError, ERROR_STATUS } from "../../router.ts";
import { routes } from "./crm.ts";
import { wireCrmExecute } from "../../../../src/contracts/crm-connector.ts";
import { detailCache, readPerson, readNeed } from "../../../../src/contracts/crm-connector.ts";
import { yearsTotal, positionsOf, languageLevel, experienceOf } from "../../../../src/contracts/crm-connector.ts";
import { crmConnectorUrl } from "../../../../src/contracts/crm-connector.ts";
const { startFakeV3, EMAIL, PHONE, FREE_TEXT } = await import(crmConnectorUrl("lib/v3/tests/fake-v3.mjs"));
const { startFakeTeam } = await import(crmConnectorUrl("lib/v3/tests/fake-team.mjs"));

const BASE = "/api/v3/crm";
let fake;
const env = { ...process.env };

/* the answer as a page gets it: each check reads the fields of its own route */
const asSent = answer => answer;
/**
 * `email`: the email of the caller's session (the edge header); `query`: extra query fields.
 * @param {string} method
 * @param {string} sub
 * @param {{ body?: unknown, id?: string, signedIn?: boolean, email?: string, query?: { [field: string]: string } }} [o]
 */
async function call(method, sub, { body, id, signedIn = true, email, query } = {}) {
  const path = sub ? `${BASE}/${sub}` : BASE;
  const route = routes.find(r => r.method === method && r.path === path);
  assert.ok(route, `no route ${method} ${path}`);
  const headers = signedIn
    ? {
        "x-vibe-auth-via": "session",
        "x-vibe-user-id": "invented-user",
        ...(email === undefined ? {} : { "x-vibe-user-email": email })
      }
    : {};
  const qs = new URLSearchParams(id === undefined ? "" : `id=${encodeURIComponent(id)}`);
  for (const [k, v] of Object.entries(query ?? {})) qs.set(k, v);
  const ctx = {
    requestId: "test-req",
    twin: false,
    params: {},
    req: { headers },
    query: qs,
    readJson: async () => body,
    /** @param {import("../../router.ts").ErrorCode} code @param {string} message @param {string | null} [field] */
    fail: (code, message, field = null) => {
      throw new ApiError(code, message, field);
    }
  };
  const logs = [];
  const keep = { error: console.error, log: console.log, warn: console.warn, info: console.info };
  for (const k of Object.keys(keep))
    console[k] = (...a) => {
      logs.push(a.map(String).join(" "));
    };
  try {
    return { status: 200, body: asSent(await route.handler(ctx)), logs };
  } catch (e) {
    if (!(e instanceof ApiError))
      return { status: 500, body: { error: { code: "internal", message: String(e?.message ?? e) } }, logs };
    return {
      status: ERROR_STATUS[e.code],
      body: { error: { code: e.code, message: e.message, field: e.field } },
      logs
    };
  } finally {
    Object.assign(console, keep);
  }
}
const ok = r => {
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.available, true, JSON.stringify(r.body));
  return r.body;
};

beforeEach(() => {
  fake = startFakeV3();
  wireCrmExecute((a, i) => fake.execute(a, i));
  process.env.CRM_MODE = "real";
  detailCache.person.clear();
  detailCache.need.clear();
});
afterEach(() => {
  wireCrmExecute(null);
  if (env.CRM_MODE === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = env.CRM_MODE;
});

test("NeedLine: every field as the map says, open needs are Lead and Open, newest first; the need adds its text", async () => {
  const open = ok(await call("POST", "needs", { body: { state: "open" } }));
  assert.deepEqual(
    open.needs.map(n => n.id),
    ["opportunity:401", "opportunity:402"]
  );
  assert.equal(open.total, 2);
  assert.deepEqual(
    fake.calls.map(c => c.input.opportunityStates),
    [0, 5]
  );
  assert.deepEqual(open.needs[0], {
    id: "opportunity:401",
    title: "Invented need 401",
    reference: "AO-401",
    client: { id: "company:701", name: "Invented Client SA" },
    place: "Invented City",
    start: "2027-01-05",
    startText: null,
    received: "2026-12-01",
    state: { code: 0, label: "Lead" },
    open: true,
    manager: { name: "Mara Velthuis" }
  });
  assert.equal(open.needs[1].place, null);
  assert.equal(open.needs[1].start, null);
  assert.equal(open.needs[1].startText, null, "an empty start gives both null");
  assert.deepEqual(open.needs[1].state, { code: 5, label: "Open" });
  const all = ok(await call("POST", "needs", { body: { state: "all", page: 2 } }));
  assert.deepEqual(
    all.needs.map(n => n.id),
    ["opportunity:401", "opportunity:404", "opportunity:402", "opportunity:403"]
  );
  const go = all.needs[3];
  assert.equal(go.client, null);
  assert.equal(go.open, false);
  assert.deepEqual(go.state, { code: 1, label: "GO" });
  assert.equal(fake.calls.at(-1).input.page, 2);
  assert.deepEqual(
    [all.needs[1].start, all.needs[1].startText],
    [null, "Immediate"],
    "a start word: start null, startText the word, first letter upper case"
  );
  assert.deepEqual([go.start, go.startText], ["2026-12-15", null]);
  fake.override.searchOpportunities = {
    meta: { totals: { rows: 1 } },
    data: [
      {
        id: "499",
        type: "opportunity",
        attributes: { title: "x", state: 0, creationDate: "2026-12-02", startDate: `  ${"w".repeat(55)} ` },
        relationships: {}
      }
    ],
    included: []
  };
  const long = ok(await call("POST", "needs", { body: { state: "all" } })).needs[0];
  assert.deepEqual([long.start, long.startText], [null, `W${"w".repeat(39)}`], "startText is at most 40 characters");
  const one = ok(await call("GET", "need", { id: "opportunity:401" }));
  assert.equal(one.need.text, "Invented need description.\n\nInvented criteria.");
  assert.deepEqual({ ...one.need, text: undefined }, { ...open.needs[0], text: undefined });
  assert.equal(ok(await call("GET", "need", { id: "opportunity:402" })).need.text, null);
});

test("PersonLine: every field, for a candidate and a consultant", async () => {
  const c = ok(await call("POST", "people", { body: { kind: "candidates" } }));
  assert.equal(fake.calls[0].action, "searchCandidates");
  const p = c.people.find(x => x.id === "candidate:801");
  assert.deepEqual(p, {
    id: "candidate:801",
    kind: "candidate",
    name: "Joris Vandermeulen",
    short: "Joris V.",
    title: "Invented contract manager",
    city: "Invented Town",
    country: "Invented Country",
    experience: { code: 3, label: "6 to 10 years" },
    skills: ["Contracts", "Claims", "Tendering", "FIDIC", "SAP"],
    languages: ["French", "Dutch"],
    state: { code: 5, label: "Do not contact" },
    doNotContact: true,
    availability: "Immediate",
    linkedin: "https://www.linkedin.com/in/invented-person-801",
    since: "2026-11-15",
    owner: { name: "Mara Velthuis" }
  });
  const q = c.people.find(x => x.id === "candidate:802");
  assert.deepEqual(
    [q.title, q.city, q.experience, q.availability, q.linkedin, q.skills, q.doNotContact],
    [null, null, { code: -1, label: "not stated" }, null, null, [], false]
  );
  const b = ok(await call("POST", "people", { body: { kind: "bench", q: "saar" } }));
  assert.equal(fake.calls.at(-1).action, "searchResources");
  assert.equal(fake.calls.at(-1).input.resourceStates, 1);
  assert.equal(fake.calls.at(-1).input.keywords, "saar");
  assert.deepEqual(b.people, [
    {
      id: "resource:601",
      kind: "consultant",
      name: "Saar Doomernik",
      short: "Saar D.",
      title: "Invented consultant",
      city: null,
      country: null,
      experience: { code: 4, label: "> 10 years" },
      skills: ["Planning"],
      languages: ["English"],
      state: { code: 1, label: "Bench" },
      doNotContact: false,
      availability: "2027-01-15",
      linkedin: null,
      since: "2025-04-01",
      owner: { name: "Mara Velthuis" }
    }
  ]);
  await call("POST", "people", { body: { kind: "candidates", q: "claims manager" } });
  assert.equal(fake.calls.at(-1).input.keywords, "claims manager");
  assert.equal("keywordsType" in fake.calls.at(-1).input, false, "q goes as plain keywords, never as a full name");
  const all = ok(await call("POST", "people", { body: { kind: "bench" } }));
  assert.equal(all.people.find(x => x.id === "resource:602").availability, "immediate");
});

test("Person: summary, positions newest first, education, languages with levels, years_total, email, phone, inNeeds", async () => {
  const r = ok(await call("GET", "person", { id: "candidate:801" }));
  const p = r.person;
  assert.deepEqual(
    fake.calls.map(x => x.action),
    ["getCandidateInformation", "getCandidateTechnicalData"]
  );
  assert.equal(p.summary, "Invented summary of the profile.");
  assert.deepEqual(
    p.positions.map(x => [x.title, x.from, x.to]),
    [
      ["Invented contract manager", "2019", null],
      ["Invented claims lead", "2016-03", "2019-06"],
      ["Invented trainee", "2014-09-01", "2015-08-31"]
    ]
  );
  assert.deepEqual(p.positions[1], {
    title: "Invented claims lead",
    company: "Invented Rail SA",
    from: "2016-03",
    to: "2019-06",
    location: "Invented City",
    description: "Invented role text."
  });
  assert.deepEqual(p.education, [{ degree: "Invented Master of Law" }, { degree: "Invented training course" }]);
  assert.deepEqual(p.languages.slice(0, 2), [
    { name: "French", level: "NATIVE_OR_BILINGUAL" },
    { name: "Dutch", level: "LIMITED_WORKING" }
  ]);
  assert.ok(p.years_total >= 12, `years_total ${p.years_total}`);
  assert.equal(p.email, EMAIL);
  assert.equal(p.phone, PHONE);
  assert.equal(p.inNeeds, 2);
  assert.equal(p.doNotContact, true);
  assert.deepEqual(p.skills, ["Contracts", "Claims"]);
  const d = ok(await call("GET", "person", { id: "candidate:803" })).person;
  assert.equal(d.summary, "Invented description only.");
  assert.equal(d.years_total, 3);
  assert.equal(ok(await call("GET", "person", { id: "candidate:802" })).person.years_total, null);
  const res = ok(await call("GET", "person", { id: "resource:601" })).person;
  assert.equal(res.kind, "consultant");
  assert.equal(res.years_total, 10);
  assert.ok(fake.calls.some(x => x.action === "getResourceTechnicalData"));
});

test("HistoryLine: date, type with its label, text, mine false; newest first; at most 50", async () => {
  const h = ok(await call("GET", "history", { id: "candidate:801" })).history;
  assert.deepEqual(h, [
    { date: "2026-11-12", type: { code: 12, label: "1st Interview" }, text: "Invented interview note.", mine: false },
    { date: "2026-10-02", type: { code: 43, label: "Email" }, text: "Invented email note.", mine: false },
    { date: "2026-09-01", type: { code: 13, label: "Note" }, text: null, mine: false }
  ]);
  assert.deepEqual(ok(await call("GET", "history", { id: "resource:601" })).history[0].type, {
    code: 9,
    label: "Project follow-up"
  });
  const act = (id, typeOf, day) => ({
    id,
    type: "action",
    attributes: { startDate: `2026-08-${day}T10:00:00+0200`, typeOf, text: null },
    relationships: {}
  });
  fake.override.getResourceActions = {
    meta: {},
    data: [act("a1", 4, "05"), act("a2", 13, "04"), act("a3", 999, "03"), act("a4", 16, "02")],
    included: []
  };
  assert.deepEqual(
    ok(await call("GET", "history", { id: "resource:601" })).history.map(x => x.type),
    [
      { code: 4, label: "Note" },
      { code: 13, label: "Other" },
      { code: 999, label: "Other" },
      { code: 16, label: "GO" }
    ]
  );
  fake.override.getCandidateActions = {
    meta: {},
    data: [act("b1", 13, "05"), act("b2", 4, "04"), act("b3", 16, "03")],
    included: []
  };
  assert.deepEqual(
    ok(await call("GET", "history", { id: "candidate:801" })).history.map(x => x.type),
    [
      { code: 13, label: "Note" },
      { code: 4, label: "Other" },
      { code: 16, label: "Other" }
    ],
    "the labels come from the list of the person's kind"
  );
  const many = Array.from({ length: 70 }, (_, i) => ({
    id: `9${i}`,
    type: "action",
    attributes: { startDate: `2026-01-${String((i % 28) + 1).padStart(2, "0")}T10:00:00+0100`, typeOf: 13, text: "x" },
    relationships: {}
  }));
  fake.override.getCandidateActions = { meta: {}, data: many, included: [] };
  assert.equal(ok(await call("GET", "history", { id: "candidate:801" })).history.length, 50);
});

test("ClientLine: id, name, state, isClient, picture, area, town", async () => {
  const c = ok(await call("POST", "clients", { body: { q: "invented" } }));
  assert.equal(fake.calls[0].input.keywords, "invented");
  assert.deepEqual(c.clients, [
    {
      id: "company:701",
      name: "Invented Client SA",
      state: { code: 1, label: "Client" },
      isClient: true,
      picture: "https://example.invalid/logo-701.png",
      area: "Invented energy",
      town: "Invented Town"
    },
    {
      id: "company:702",
      name: "Invented Quillmere NV",
      state: { code: 0, label: "Prospect" },
      isClient: false,
      picture: null,
      area: null,
      town: null
    }
  ]);
  assert.equal(c.total, 2);
});

test("doNotContact is true for the state Do not contact only", async () => {
  const people = ok(await call("POST", "people", { body: { kind: "candidates" } })).people;
  assert.deepEqual(
    people.map(p => [p.id, p.doNotContact]),
    [
      ["candidate:801", true],
      ["candidate:802", false],
      ["candidate:803", false]
    ]
  );
});

test("an email, a phone or a record's free text never appears in a list answer, a log line or an error text", async () => {
  const lists = [
    await call("POST", "people", { body: { kind: "candidates" } }),
    await call("POST", "people", { body: { kind: "bench" } }),
    await call("POST", "clients", { body: {} }),
    await call("POST", "needs", { body: { state: "all" } })
  ];
  fake.override.searchCandidates = { errors: [{ status: "500", detail: `${EMAIL} ${PHONE}` }] };
  const failed = await call("POST", "people", { body: { kind: "candidates" } });
  fake.override.getCandidateInformation = Object.assign(new Error(`boom ${EMAIL}`), { code: PHONE });
  const failed2 = await call("GET", "person", { id: "candidate:801" });
  for (const r of [...lists, failed, failed2]) {
    const all = JSON.stringify(r.body) + r.logs.join("\n");
    for (const bad of [EMAIL, PHONE, FREE_TEXT])
      assert.ok(!all.includes(bad), `found a private value in ${JSON.stringify(r.body).slice(0, 80)}`);
  }
  assert.ok(failed.logs.length >= 1 && failed2.logs.length >= 1, "the failures were logged");
});

test("a list asks at most 50 rows and answers at most 50 lines", async () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    id: String(1000 + i),
    type: "company",
    attributes: { name: `Invented Company ${i}`, state: 0 },
    relationships: {}
  }));
  fake.override.searchCompanies = input => ({ meta: { totals: { rows: 60 } }, data: rows, included: [] });
  const c = ok(await call("POST", "clients", { body: { page: 3 } }));
  assert.equal(c.clients.length, 50);
  assert.equal(c.total, 60);
  await call("POST", "needs", { body: { state: "open" } });
  await call("POST", "people", { body: { kind: "candidates" } });
  for (const x of fake.calls.filter(y => y.action.startsWith("search")))
    assert.ok(x.input.maxResults <= 50 && x.input.maxResults >= 1, `${x.action} maxResults ${x.input.maxResults}`);
});

test("no live CRM (CRM_MODE sample; real with nothing wired too): every route answers mode real, available false, 'no CRM is connected', and makes 0 calls (agreement points 1-2)", async () => {
  process.env.CRM_MODE = "sample";
  const status = await call("GET", "");
  assert.deepEqual(status.body, { mode: "real", available: false, reason: "no CRM is connected" });
  const answers = [
    await call("POST", "needs", { body: { state: "open" } }),
    await call("GET", "need", { id: "opportunity:401" }),
    await call("POST", "people", { body: { kind: "bench" } }),
    await call("GET", "person", { id: "candidate:801" }),
    await call("GET", "history", { id: "candidate:801" }),
    await call("POST", "clients", { body: {} })
  ];
  for (const a of answers)
    assert.deepEqual(
      [a.status, a.body.mode, a.body.available, Object.keys(a.body).sort().join()],
      [200, "real", false, "available,mode,reason"]
    );
  assert.equal(fake.calls.length, 0);
  process.env.CRM_MODE = "real";
  wireCrmExecute(null);
  const nw = await call("POST", "people", { body: { kind: "bench" } });
  assert.deepEqual(nw.body, { mode: "real", available: false, reason: "no CRM is connected" });
  assert.deepEqual((await call("GET", "")).body.available, false);
  assert.equal(fake.calls.length, 0);
});

test("an unreadable CRM answer gives available false and no partial data", async () => {
  /** @type {[string, unknown, () => ReturnType<typeof call>][]} */
  const cases = [
    ["searchCandidates", { meta: {} }, () => call("POST", "people", { body: { kind: "candidates" } })],
    [
      "searchCandidates",
      {
        meta: {},
        data: [
          { id: "1", type: "candidate", attributes: { firstName: "Ok" } },
          { id: "2", type: "candidate" }
        ],
        included: []
      },
      () => call("POST", "people", { body: { kind: "candidates" } })
    ],
    [
      "searchOpportunities",
      { meta: {}, data: { not: "a list" } },
      () => call("POST", "needs", { body: { state: "all" } })
    ],
    [
      "getCandidateTechnicalData",
      { errors: [{ status: "500" }] },
      () => call("GET", "person", { id: "candidate:801" })
    ],
    ["getOpportunityInformation", { meta: {}, data: null }, () => call("GET", "need", { id: "opportunity:401" })],
    ["searchCompanies", new Error("transport"), () => call("POST", "clients", { body: {} })]
  ];
  for (const [action, answer, run] of cases) {
    fake.override[action] = answer;
    const r = await run();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(
      r.body,
      { mode: "real", available: false, reason: "The CRM did not answer" },
      `${action}: ${JSON.stringify(r.body)}`
    );
  }
});

test("a missing setting of the firm's tool reaches the screen as the reason; a 404 of the tool gives available false", async () => {
  const msg = "The firm's CRM tool is not set up: set APP_FIRM_CRM_TOOL_ID";
  fake.override.searchCompanies = Object.assign(new Error(msg), { code: "unavailable" });
  assert.deepEqual((await call("POST", "clients", { body: {} })).body, { mode: "real", available: false, reason: msg });
  fake.override.searchCompanies = Object.assign(new Error("socket closed"), { code: "unavailable" });
  assert.deepEqual((await call("POST", "clients", { body: {} })).body, {
    mode: "real",
    available: false,
    reason: "The CRM did not answer"
  });
  fake.override.getCandidateInformation = Object.assign(new Error("Tool endpoint responded with HTTP 404"), {
    code: "not-found"
  });
  assert.deepEqual((await call("GET", "person", { id: "candidate:424242" })).body, {
    mode: "real",
    available: false,
    reason: "The CRM does not hold this record"
  });
});

test("years_total: the span of positions in whole years when one has a start, else the experience label's lower bound", () => {
  const now = Date.parse("2026-12-04T00:00:00Z");
  const pos = positionsOf({
    references: [
      { startYear: "2010", endYear: "2014" },
      { startDate: "2015-01-01", endDate: "2019-12-31" }
    ]
  });
  assert.equal(yearsTotal(pos, experienceOf(4), now), 9);
  assert.equal(yearsTotal(positionsOf({ references: [{ startDate: "2020-12-05", endDate: "" }] }), null, now), 5);
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(c => yearsTotal([], experienceOf(c), now)),
    [0, 1, 3, 6, 10]
  );
  assert.equal(yearsTotal([], experienceOf(-1), now), null);
  assert.equal(yearsTotal(positionsOf({ references: [{ title: "x" }] }), experienceOf(2), now), 3);
});

test("language levels: A1 and A2 elementary, B1 limited, B2 professional, C1 full professional, C2 native", () => {
  assert.deepEqual(
    [
      "scolaire",
      "intermediaire",
      "courant",
      "maternel",
      "c1fluent",
      "c2native",
      "B2 (Working proficiency)",
      "unknown",
      null
    ].map(languageLevel),
    [
      "ELEMENTARY",
      "ELEMENTARY",
      "LIMITED_WORKING",
      "PROFESSIONAL_WORKING",
      "FULL_PROFESSIONAL",
      "NATIVE_OR_BILINGUAL",
      "PROFESSIONAL_WORKING",
      null,
      null
    ]
  );
});

test("the detail reads are kept 5 minutes in memory, at most 200 entries", async () => {
  let t = Date.parse("2026-12-04T10:00:00Z");
  const deps = { execute: (a, i) => fake.execute(a, i), now: () => new Date(t) };
  await readPerson(deps, "candidate:801");
  await readNeed(deps, "opportunity:401");
  const n = fake.calls.length;
  await readPerson(deps, "candidate:801");
  await readNeed(deps, "opportunity:401");
  assert.equal(fake.calls.length, n, "a second read within 5 minutes makes no call");
  t += 5 * 60 * 1000 + 1;
  await readPerson(deps, "candidate:801");
  assert.equal(fake.calls.length, n + 2, "after 5 minutes the person is read again (2 calls)");
  for (let i = 0; i < 230; i += 1) detailCache.need.set(`x${i}`, { i }, t);
  assert.equal(detailCache.need.size, 200);
});

test("a caller must be signed in; a wrong body or id is a 400 with no call", async () => {
  assert.equal((await call("GET", "", { signedIn: false })).status, 401);
  assert.equal((await call("POST", "people", { body: { kind: "bench" }, signedIn: false })).status, 401);
  /** @type {[string, string, { body?: unknown, id?: string }, string][]} */
  const wrong = [
    ["POST", "needs", { body: { state: "mine" } }, "state"],
    ["POST", "people", { body: { kind: "everyone" } }, "kind"],
    ["POST", "clients", { body: { page: 0 } }, "page"],
    ["POST", "clients", { body: { q: "x".repeat(201) } }, "q"],
    ["GET", "person", { id: "7" }, "id"],
    ["GET", "need", { id: "candidate:7" }, "id"],
    ["GET", "history", {}, "id"]
  ];
  for (const [m, s, o, field] of wrong) {
    const r = await call(m, s, o);
    assert.equal(r.status, 400, `${s} ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error.field, field);
  }
  process.env.CRM_MODE = "sample";
  const s = await call("GET", "person", { id: "7" });
  assert.equal(s.status, 400, `a wrong id is a 400 in sample mode too: ${JSON.stringify(s.body)}`);
  assert.equal(fake.calls.length, 0);
});

// GET /team (docs/CRM-MAP.md section 10): the members, senior members and directors with who is under whom.
// The fake of fake-team.mjs answers searchResources by resourceTypes and page; every value is invented.

test("team: the people and the teams, with mode and available; the answer shape the screens read", async () => {
  const team = startFakeTeam();
  wireCrmExecute((a, i) => team.execute(a, i));
  const r = ok(await call("GET", "team"));
  assert.deepEqual(Object.keys(r).sort(), ["available", "mode", "people", "teams", "total"]);
  assert.equal(r.mode, "real");
  assert.equal(r.total, 126);
  assert.deepEqual(
    r.people.find(p => p.id === "resource:S4"),
    {
      id: "resource:S4",
      firstName: "Bart",
      lastName: "Eelen",
      role: "senior_member",
      managerId: "resource:S1",
      team: "resource:D1",
      me: false
    }
  );
  assert.deepEqual(
    r.teams.map(t => t.id),
    ["resource:D1", "resource:D2"]
  );
  const d1 = r.teams.find(t => t.id === "resource:D1");
  assert.deepEqual(
    { ...d1, members: d1.members.slice(0, 3) },
    {
      id: "resource:D1",
      partnerId: "resource:D1",
      name: "Ilse Aardewerk",
      members: ["resource:S1", "resource:S2", "resource:S4"]
    }
  );
  assert.ok(
    team.calls.every(c => c.action === "searchResources"),
    "reads only: searchResources and nothing else"
  );
});

test("team (d): CRM_MODE sample answers mode real, available false, and calls nothing even with a CRM wired", async () => {
  const team = startFakeTeam();
  wireCrmExecute((a, i) => team.execute(a, i));
  process.env.CRM_MODE = "sample";
  const r = await call("GET", "team");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { mode: "real", available: false, reason: "no CRM is connected" });
  assert.equal(team.calls.length + fake.calls.length, 0);
});

test("team (e): CRM not wired answers available false with the reason; CRM not answering too, with no partial data", async () => {
  wireCrmExecute(null);
  assert.deepEqual((await call("GET", "team")).body, { mode: "real", available: false, reason: "no CRM is connected" });
  assert.equal(fake.calls.length, 0);
  const team = startFakeTeam();
  wireCrmExecute((a, i) => team.execute(a, i));
  team.state.fail = { errors: [{ status: "503" }] };
  assert.deepEqual((await call("GET", "team")).body, {
    mode: "real",
    available: false,
    reason: "The CRM did not answer"
  });
  const msg = "The firm's CRM tool is not set up: set APP_FIRM_CRM_TOOL_ID";
  team.state.fail = Object.assign(new Error(msg), { code: "unavailable" });
  assert.deepEqual((await call("GET", "team")).body, { mode: "real", available: false, reason: msg });
});

test("team (f): a caller with no sign-in gets 401 and nothing is called", async () => {
  const team = startFakeTeam();
  wireCrmExecute((a, i) => team.execute(a, i));
  const r = await call("GET", "team", { signedIn: false });
  assert.equal(r.status, 401);
  assert.equal(team.calls.length, 0);
});

test("team (g): no log line holds a name or an email, on success or on a failure whose body carries them", async () => {
  const team = startFakeTeam();
  wireCrmExecute((a, i) => team.execute(a, i));
  const good = await call("GET", "team");
  const names = good.body.people.flatMap(p => [p.firstName, p.lastName]).filter(Boolean);
  assert.ok(names.length > 200, "the success answer held the invented names");
  team.state.fail = { errors: [{ status: "500", detail: "Ilse Aardewerk ilse.aardewerk@example.invalid" }] };
  const bad1 = await call("GET", "team");
  team.state.fail = Object.assign(new Error("boom Noor Brink noor.brink@example.invalid"), { code: "Noor Brink" });
  const bad2 = await call("GET", "team");
  const f = startFakeTeam();
  f.execute = (() => {
    const real = f.execute;
    let n = 0;
    return async (a, i) => (++n === 2 ? { meta: {}, data: [{ id: "Q1", type: "resource" }] } : real(a, i));
  })();
  wireCrmExecute((a, i) => f.execute(a, i));
  const bad3 = await call("GET", "team");
  for (const r of [bad1, bad2, bad3]) assert.equal(r.body.available, false, JSON.stringify(r.body));
  const logs = [good, bad1, bad2, bad3].flatMap(r => r.logs);
  assert.ok(bad1.logs.length >= 1 && bad2.logs.length >= 1 && bad3.logs.length >= 1, "the failures were logged");
  for (const line of logs) {
    for (const bad of [...names, "Ilse", "Aardewerk", "Noor", "Brink", "@example.invalid"])
      assert.ok(!line.includes(bad), `a log line holds a private value: ${line.slice(0, 120)}`);
  }
  for (const r of [bad1, bad2, bad3])
    assert.ok(!JSON.stringify(r.body).includes("example.invalid"), "no email in a failure answer");
});

// GET /team without emails (lane team-no-email): no email leaves the server; the server marks the signed-in person with `me`.
// The caller's email comes from the session (the edge header), never from the query or the body.
const S4_EMAIL = "bart.eelen@example.invalid";
const meIds = body => body.people.filter(p => p.me === true).map(p => p.id);

test("team (h): no person of the answer holds a key email, and the whole answer holds no @", async () => {
  const team = startFakeTeam();
  wireCrmExecute((a, i) => team.execute(a, i));
  const r = ok(await call("GET", "team", { email: S4_EMAIL }));
  assert.equal(r.people.length, 126);
  for (const p of r.people) {
    assert.ok(!Object.hasOwn(p, "email"), `${p.id} holds a key email`);
    assert.deepEqual(
      Object.keys(p),
      ["id", "firstName", "lastName", "role", "managerId", "team", "me"],
      `${p.id} keys`
    );
  }
  assert.ok(!JSON.stringify(r).includes("@"), "the serialized answer holds an @");
});

test("team (i): the caller's own line has me true, every other line me false; another case and spaces still match", async () => {
  const team = startFakeTeam();
  wireCrmExecute((a, i) => team.execute(a, i));
  const r = ok(await call("GET", "team", { email: S4_EMAIL }));
  assert.deepEqual(meIds(r), ["resource:S4"]);
  assert.ok(
    r.people.every(p => p.id === "resource:S4" || p.me === false),
    "every other person is me false"
  );
  const cased = ok(await call("GET", "team", { email: "  Bart.EELEN@Example.Invalid " }));
  assert.deepEqual(meIds(cased), ["resource:S4"], "the email of the session in another case and with spaces");
});

test("team (j): no session email, or an email CRM does not hold, gives nobody me; an email in the query is never read", async () => {
  const team = startFakeTeam();
  wireCrmExecute((a, i) => team.execute(a, i));
  const none = ok(await call("GET", "team"));
  assert.deepEqual(meIds(none), []);
  assert.ok(
    none.people.every(p => p.me === false),
    "me is false on every person, never missing"
  );
  assert.deepEqual(meIds(ok(await call("GET", "team", { email: "nobody.here@example.invalid" }))), []);
  assert.deepEqual(
    meIds(ok(await call("GET", "team", { query: { email: S4_EMAIL } }))),
    [],
    "the query is not the caller's identity"
  );
  assert.deepEqual(meIds(ok(await call("GET", "team", { email: "" }))), [], "an empty session email matches nobody");
});

test("team (k): two people of CRM with the caller's email: exactly one me, the first by id, and one log line with a count and no email", async () => {
  const { teamFixtures, teamRow } = await import(crmConnectorUrl("lib/v3/tests/fake-team.mjs"));
  const f = teamFixtures();
  f[2][10] = teamRow("B10", "Memberfirst10", "Memberlast10", 2, "S3", { email1: S4_EMAIL.toUpperCase() });
  f[2][11] = teamRow("B11", "Memberfirst11", "Memberlast11", 2, "S1", { email1: S4_EMAIL });
  const team = startFakeTeam(f);
  wireCrmExecute((a, i) => team.execute(a, i));
  const r = await call("GET", "team", { email: S4_EMAIL });
  const body = ok(r);
  assert.deepEqual(meIds(body), ["resource:B10"], "three hold it (S4, B10, B11): the first by id is marked");
  const dup = r.logs.filter(l => /share the caller's email/.test(l));
  assert.equal(dup.length, 1, `one log line says a duplicate exists: ${JSON.stringify(r.logs)}`);
  assert.match(dup[0], /team/);
  assert.match(dup[0], /\b3\b/);
  for (const l of r.logs) assert.ok(!l.includes("@") && !/bart|eelen/i.test(l), `a log line holds the email: ${l}`);
  assert.ok(!JSON.stringify(body).includes("@"));
});
