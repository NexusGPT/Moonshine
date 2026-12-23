// node --test one-request.test.ts : GET /api/v3/copy/request?id=opportunity:<n>, one request of a client with its text, read from the copy only
// The rules on a small scratch copy of invented clients and requests; equality and speed on the world of 25,000 invented people.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "../../tests/scratch-db.ts";
import { createFakeCrm } from "../../tests/fake-crm.ts";
import { ensureCrmCopy } from "../../schema.ts";
import { plain } from "../../common.ts";
import { enterWorld, WORLD } from "./_world.ts";
import { call, BASE, SHAPES, assertShape, allKeys, refused, timed, checkSpeed } from "./_call.ts";
import { crmConnectorUrl } from "../../../../../src/contracts/crm-connector.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { wireCrmExecute } = await import(crmConnectorUrl("lib/select.ts"));
const cap = captureConsole();
let world: Awaited<ReturnType<typeof enterWorld>>;
let db: import("../../schema.ts").Database;
let scratch: import("../../tests/scratch-db.ts").Scratch;
let small: import("../../schema.ts").Database;
before(async () => {
  world = await enterWorld();
  db = world.db;
  scratch = await makeScratch();
  small = scratch.db;
  process.env.CRM_MODE = "real";
});
after(async () => {
  cap.restore();
  wireCrmExecute(null);
  delete process.env.CRM_MODE;
  if (world) await world.leave();
  if (scratch) await scratch.drop();
});

const one = (database, id) =>
  call(database, "GET", `${BASE}/request`, { query: id === undefined ? "" : `id=${encodeURIComponent(id)}` });
const list = (database, body) => call(database, "POST", `${BASE}/requests`, { body });
const counting = database => {
  const seen: string[] = [];
  return {
    seen,
    query: (text, params) => {
      seen.push(String(text));
      return database.query(text, params);
    },
    transaction: fn => database.transaction(fn)
  };
};
const ADDED = ["textFrom", "startDate", "endDate", "closingDate"];
const DETAIL_KEYS = [...SHAPES.requestDetail, ...ADDED.filter(k => !SHAPES.requestDetail.includes(k))];
const DETAIL = ["text", "expertise", "activities", "tools", ...ADDED];
const lineOf = d => Object.fromEntries(Object.entries(d).filter(([k]) => !DETAIL.includes(k)));

/* ---- the small copy: every value invented ---- */
const C = { held: "81001", gone: "81002", absent: "81009" };
const R = {
  full: "83001",
  blank: "83002",
  removed: "83003",
  goneClient: "83004",
  noClient: "83005",
  won: "83006",
  unknown: "83999",
  criteria: "83010",
  both: "83011",
  blankBoth: "83012",
  goneContact: "83013",
  ghostContact: "83014",
  otherContact: "83015",
  dated: "83016"
};
const CRITERIA = "Invented criteria: five years of site work.\n\nA crane licence.";
const TEXT = "Invented need text.\n\nLine two: a senior role, three days on site.";
async function plantSmall() {
  await ensureCrmCopy(small);
  await small.query("truncate crm_positioning, crm_opportunity, crm_contact, crm_company, crm_person");
  for (const [id, name, removed] of [
    [C.held, "Invented Kettleby Works", false],
    [C.gone, "Invented Gone Works", true]
  ]) {
    await small.query("insert into crm_company (crm_id, name, name_search, removed_at) values ($1, $2, $3, $4)", [
      id,
      name,
      plain(name),
      removed ? "2026-11-01T00:00:00Z" : null
    ]);
  }
  await small.query(
    `insert into crm_contact (crm_id, company_id, first_name, last_name, role, department, email, phone, removed_at) values
    ('82001', $1, 'Ada', 'Invented', 'Invented Buyer', 'Équipe Cloud', 'ada@invented.invalid', '+99000001', null),
    ('82002', $1, 'Gone', 'Invented', 'Invented Lead', 'Équipe Gone', null, null, '2026-11-01T00:00:00Z'),
    ('82003', $2, 'Other', 'Invented', 'Invented Role', 'Équipe Other', null, null, null),
    ('82004', $1, 'Bo', null, '   ', '', null, null, null)`,
    [C.held, C.gone]
  );
  const req = (
    id,
    company,
    state,
    extra: {
      contact?: string;
      text?: string;
      expertise?: string;
      areas?: unknown[];
      tools?: unknown[];
      removed?: boolean;
    } = {}
  ) =>
    small.query(
      `insert into crm_opportunity (crm_id, company_id, state, title, reference, contact_id, crm_created_at, description, expertise_area, activity_areas, tools, removed_at)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12)`,
      [
        id,
        company,
        state,
        `Invented request ${id}`,
        `REF-${id}`,
        extra.contact ?? null,
        "2026-11-10T09:00:00Z",
        extra.text ?? null,
        extra.expertise ?? null,
        JSON.stringify(extra.areas ?? []),
        JSON.stringify(extra.tools ?? []),
        extra.removed ? "2026-11-20T00:00:00Z" : null
      ]
    );
  await req(R.full, C.held, 0, {
    contact: "82001",
    text: TEXT,
    expertise: "Invented Sector",
    areas: ["Area 1", "Area 2", "Area 1", "  ", 7],
    tools: [{ tool: "Kelvorix", level: 2 }, "Dramuth", { level: 1 }, " Kelvorix "]
  });
  await req(R.blank, C.held, 5, { text: "   \n ", expertise: "  " });
  await req(R.removed, C.held, 0, { text: "removed text", removed: true });
  await req(R.goneClient, C.gone, 0, { text: "text of a removed client" });
  await req(R.noClient, C.absent, 0, { text: "text of a client the copy does not hold" });
  await req(R.won, C.held, 1, { text: "a request already won" });
  /* the second text field, read from the stored full record; the record also carries the three fields that are never shown */
  const withRaw = async (id, extra, raw) => {
    await req(id, C.held, 0, extra);
    await small.query("update crm_opportunity set raw = $2::jsonb where crm_id = $1", [id, JSON.stringify(raw)]);
  };
  const info = criteria => ({
    information: {
      attributes: { criteria, dateOfBirth: "1888-01-01", civility: 1, thumbnail: "https://invented.invalid/pic.png" }
    }
  });
  await withRaw(R.criteria, { text: "  \n ", contact: "82004" }, info(CRITERIA));
  await withRaw(R.both, { text: "Invented description wins." }, info("criteria that is not shown"));
  await withRaw(R.blankBoth, {}, info("   "));
  await req(R.goneContact, C.held, 0, { contact: "82002" });
  await req(R.ghostContact, C.held, 0, { contact: "82999" });
  await req(R.otherContact, C.held, 0, { contact: "82003" });
  await req(R.dated, C.held, 0, { expertise: "Invented Expertise" });
  await small.query(
    "update crm_opportunity set place = 'Invented Town', start_date = '2027-01-10', end_date = '2027-06-30', answer_date = '2026-12-20', closing_date = '2027-01-02' where crm_id = $1",
    [R.dated]
  );
  await small.query(
    `insert into crm_positioning (crm_id, person_id, opportunity_id, state, removed_at) values
    ('84001', 'candidate:1', $1, 0, null), ('84002', 'candidate:2', $1, 3, null), ('84003', 'candidate:3', $1, 3, now())`,
    [R.full]
  );
}

test("R2 one request: the keys of requestAnswer and requestDetail in order; the line's values equal the list's; the text, expertise, activities and tools as stored", async () => {
  await plantSmall();
  const a = await one(small, `opportunity:${R.full}`);
  assertShape(assert, a, "requestAnswer");
  assert.deepEqual(Object.keys(a), SHAPES.requestAnswer);
  assert.deepEqual([a.mode, a.available], ["real", true]);
  assert.deepEqual(
    Object.keys(a.request),
    DETAIL_KEYS,
    "the keys of requestDetail in that order, then the keys of this round"
  );
  assert.deepEqual(Object.keys(a.request.client), SHAPES["requestLine.client"]);
  assert.deepEqual(
    SHAPES.requestDetail.slice(0, SHAPES.requestLine.length),
    SHAPES.requestLine,
    "requestDetail starts with every key of requestLine"
  );
  const line = (await list(small, { open: false, limit: 200 })).requests.find(r => r.id === `opportunity:${R.full}`);
  assert.deepEqual(lineOf(a.request), line, "every key of the line has the list's value");
  assert.deepEqual(
    [a.request.text, a.request.expertise, a.request.activities, a.request.tools],
    [TEXT, "Invented Sector", ["Area 1", "Area 2"], ["Kelvorix", "Dramuth"]]
  );
  assert.deepEqual(
    [a.request.proposals, a.request.team, a.request.client.id],
    [2, "Équipe Cloud", `company:${C.held}`]
  );
  const forbidden = [
    "dateOfBirth",
    "civility",
    "thumbnail",
    "picture",
    "email",
    "phone",
    "raw",
    "information",
    "description"
  ];
  for (const k of allKeys(a)) assert.ok(!forbidden.includes(k), `the answer holds the key ${k}`);
});

test("R2 a blank description is text null; no expertise is null; no activities or tools are empty lists; a request of any state is answered", async () => {
  await plantSmall();
  const b = (await one(small, `opportunity:${R.blank}`)).request;
  assert.deepEqual([b.text, b.expertise, b.activities, b.tools], [null, null, [], []]);
  const w = (await one(small, `opportunity:${R.won}`)).request;
  assert.deepEqual([w.open, w.state.code, w.text], [false, 1, "a request already won"]);
});

test("R2 404 not-found with field id: a removed request, a request of a removed client, a request whose client the copy does not hold, an id the copy does not know", async () => {
  await plantSmall();
  for (const id of [R.removed, R.goneClient, R.noClient, R.unknown])
    assert.equal(await refused(() => one(small, `opportunity:${id}`)), "not-found:id", id);
});

test("R2 400 invalid with field id: a wrong id form", async () => {
  await plantSmall();
  for (const id of [
    undefined,
    "",
    R.full,
    "opportunity:",
    "opportunity:x.1",
    "company:81001",
    "opportunity:" + "1".repeat(41),
    ` opportunity:${R.full}`
  ])
    assert.equal(await refused(() => one(small, id)), "invalid:id", String(id));
});

/* The agreement, point 3. Before: with no CRM setting { available: false, reason } and no query. Now: read as in real mode. */
test("R2 sign-in as the list route; no CRM setting reads as in real mode (the copy with no table: the route tests, list ROUTES)", async () => {
  assert.equal(
    await refused(() => call(small, "GET", `${BASE}/request`, { headers: {}, query: `id=opportunity:${R.full}` })),
    "unauthenticated:"
  );
  const real = await one(counting(small), `opportunity:${R.full}`);
  delete process.env.CRM_MODE;
  try {
    const c = counting(small),
      a = await one(c, `opportunity:${R.full}`);
    assert.deepEqual(a, real);
    assert.doesNotMatch(JSON.stringify(a), /sample mode/);
    assert.ok(c.seen.every(t => /^\s*select/i.test(t)));
  } finally {
    process.env.CRM_MODE = "real";
  }
});

test("R2 no call outside the database: a wired CRM is never called, every statement is a select, the file imports no adapter that calls out", async () => {
  await plantSmall();
  const fake = createFakeCrm({
    seed: 3,
    candidates: 1,
    resources: 1,
    companies: 1,
    contacts: 1,
    opportunities: 1,
    positionings: 1,
    actions: 1
  });
  fake.resetCalls();
  wireCrmExecute(fake.execute);
  const realFetch = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = async () => {
    fetched += 1;
    throw new Error("no network in this test");
  };
  try {
    const c = counting(small);
    await one(c, `opportunity:${R.full}`);
    await refused(() => one(c, `opportunity:${R.unknown}`));
    assert.ok(
      c.seen.length > 0 && c.seen.every(t => /^\s*select/i.test(t)),
      `a statement is not a select: ${c.seen.find(t => !/^\s*select/i.test(t))}`
    );
  } finally {
    globalThis.fetch = realFetch;
    wireCrmExecute(null);
  }
  assert.equal(fetched, 0);
  assert.equal(Object.keys(fake.calls).length, 0);
  const src = fs.readFileSync(path.join(here, "../one-request.ts"), "utf8");
  const from = [...src.matchAll(/from\s+"([^"]+)"/g)].map(m => m[1]);
  assert.ok(
    from.every(f =>
      [
        "./common.ts",
        "./open-requests.ts",
        "../../adapters/crm/v3/map-common.ts",
        "../common.ts",
        "../../../../src/contracts/crm-connector.ts"
      ].includes(f)
    ),
    `one-request.ts imports ${from.join(", ")}`
  );
  assert.ok(!/fetch\(|https?:|wiredCrmExecute|\.execute\(/.test(src));
});

test("R2 on the world: each request of the big client answers the list's line; the log names the route `request` and holds no text", async () => {
  const page = await list(db, { client: `company:${WORLD.bigClient}`, open: false, limit: 200 });
  assert.equal(page.requests.length, WORLD.bigNeeds);
  cap.lines.length = 0;
  for (const line of page.requests) {
    const d = (await one(db, line.id)).request;
    assert.deepEqual(lineOf(d), line, line.id);
    assert.ok(Array.isArray(d.activities) && Array.isArray(d.tools));
  }
  const mine = cap.lines.filter(l => l.startsWith("[crm-copy-read] request:"));
  assert.equal(mine.length, WORLD.bigNeeds);
  for (const l of mine) assert.match(l, /^\[crm-copy-read\] request: [a-z-]+( [a-zA-Z]+=\d+)*$/);
  assert.ok(!cap.lines.join("\n").toLowerCase().includes("planted need"), "a log line holds a request's title");
});

test("R2 speed on the world of 25,000 people: one request with its text, under 60 ms (20 calls, the slowest but one; the load is printed)", async () => {
  process.stderr.write(
    `SPEED machine: ${os.cpus().length} cpus, load average ${os
      .loadavg()
      .map(x => x.toFixed(1))
      .join(" ")} at the start\n`
  );
  const id = (await list(db, { open: false, limit: 1 })).requests[0].id,
    big = (await list(db, { client: `company:${WORLD.bigClient}`, limit: 1 })).requests[0].id;
  const run = async (label, limit, fn) => {
    await fn();
    const t = await timed(fn);
    checkSpeed(assert, `${label} [best ${t.best.toFixed(1)}, worst ${t.worst.toFixed(1)}]`, t.p19, limit);
  };
  await run("GET request (one, with its text)", 60, () => one(db, id));
  await run("GET request (one of the big client)", 60, () => one(db, big));
});

/* ---- round request-details: the contact, the second text field, the dates; on the small copy, every value invented ---- */
const columnsOf = async database =>
  (
    await database.query(
      "select table_name || '.' || column_name as c from information_schema.columns where table_schema = 'public' order by 1"
    )
  ).rows.map(r => r.c);
const ONE_STATEMENTS_TODAY = 3; /* measured on commit 29afd3a through the route: the copy-ready check, the request with its line, its proposals (no manager: no name query) */

test("B1 contact: { id, name, role, department } of a contact the copy holds and has not removed; null for a removed contact, a contact the copy does not hold, a contact of another client, no contact", async () => {
  await plantSmall();
  const c = async id => (await one(small, `opportunity:${id}`)).request.contact;
  const full = await c(R.full);
  assert.deepEqual(full, {
    id: "contact:82001",
    name: "Ada Invented",
    role: "Invented Buyer",
    department: "Équipe Cloud"
  });
  assert.deepEqual(Object.keys(full), ["id", "name", "role", "department"], "no email, no phone");
  assert.deepEqual(
    await c(R.criteria),
    { id: "contact:82004", name: "Bo", role: null, department: null },
    "a blank role and department are null"
  );
  for (const id of [R.goneContact, R.ghostContact, R.otherContact, R.blank])
    assert.equal(await c(id), null, `${id}: contact null`);
});

test("B2 text: the description when not blank (textFrom description); else the stored criteria when not blank (textFrom criteria); else null and null; nothing else of the stored record", async () => {
  await plantSmall();
  const t = async id => {
    const r = (await one(small, `opportunity:${id}`)).request;
    return [r.text, r.textFrom];
  };
  assert.deepEqual(await t(R.full), [TEXT, "description"]);
  assert.deepEqual(
    await t(R.both),
    ["Invented description wins.", "description"],
    "a description and a criteria: the description"
  );
  assert.deepEqual(await t(R.criteria), [CRITERIA, "criteria"], "a blank description: the criteria");
  assert.deepEqual(await t(R.blankBoth), [null, null], "both blank");
  assert.deepEqual(await t(R.blank), [null, null], "a blank description and no stored full record");
  const s = JSON.stringify(await one(small, `opportunity:${R.criteria}`));
  for (const bad of ["1888-01-01", "invented.invalid/pic", "civility", "dateOfBirth", "thumbnail"])
    assert.ok(!s.includes(bad), `the answer holds ${bad}`);
});

test("B3 expertise, reference, startDate, endDate, answerDue, closingDate and place as the copy holds them; null when CRM holds none", async () => {
  await plantSmall();
  const d = (await one(small, `opportunity:${R.dated}`)).request;
  const o = (
    await small.query(
      "select expertise_area, reference, start_date::text as s, end_date::text as e, answer_date::text as a, closing_date::text as c, place from crm_opportunity where crm_id = $1",
      [R.dated]
    )
  ).rows[0];
  const got = [d.expertise, d.reference, d.startDate, d.endDate, d.answerDue, d.closingDate, d.place];
  assert.deepEqual(got, [o.expertiseArea, o.reference, o.s, o.e, o.a, o.c, o.place], "the stored values");
  assert.deepEqual(got, [
    "Invented Expertise",
    `REF-${R.dated}`,
    "2027-01-10",
    "2027-06-30",
    "2026-12-20",
    "2027-01-02",
    "Invented Town"
  ]);
  const n = (await one(small, `opportunity:${R.ghostContact}`)).request;
  assert.deepEqual(
    [n.expertise, n.startDate, n.endDate, n.answerDue, n.closingDate, n.place],
    [null, null, null, null, null, null],
    "nothing held: null"
  );
});

test("B5 no table or column is added; every statement is a select; one request runs no more statements than on 29afd3a", async () => {
  await plantSmall();
  const before = await columnsOf(small);
  const c = counting(small);
  await one(c, `opportunity:${R.full}`);
  const oneCount = c.seen.length;
  for (const id of Object.values(R)) await refused(() => one(c, `opportunity:${id}`));
  await list(c, { open: false, limit: 200 });
  assert.ok(
    c.seen.every(t => /^\s*select/i.test(t)),
    `a statement is not a select: ${c.seen.find(t => !/^\s*select/i.test(t))}`
  );
  assert.deepEqual(await columnsOf(small), before, "the tables and columns of the copy are unchanged");
  process.stderr.write(
    `STATEMENTS GET request (one, with contact and text): ${oneCount} (on 29afd3a: ${ONE_STATEMENTS_TODAY})\n`
  );
  assert.ok(
    oneCount <= ONE_STATEMENTS_TODAY,
    `one request ran ${oneCount} statements, ${ONE_STATEMENTS_TODAY} on 29afd3a`
  );
});
