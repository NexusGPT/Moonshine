// node --test open-requests.test.ts : POST /api/v3/copy/requests, the open requests (CRM "opportunities") of every client, read from the copy only.
// The rules on a small scratch copy of invented clients and requests (planted here, each case named); the values and the speed on the world of 25,000 invented people.
// The oracles are plain SQL over the stored lines, or the one-client read (GET .../client), never the code under test.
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
import { OPEN_OPPORTUNITY_STATES } from "../../../../../src/contracts/crm-connector.ts";
import { enterWorld, WORLD } from "./_world.ts";
import { call, BASE, SHAPES, assertShape, allKeys, refused, timed, checkSpeed } from "./_call.ts";
import { crmConnectorUrl } from "../../../../../src/contracts/crm-connector.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
process.env.APP_PDL_LIVE_FILE = "/nonexistent/switch";
process.env.APP_PDL_KEY_FILE = "/nonexistent/pdl";
{
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, ...r) => {
    const h = new URL(String(u && u.url ? u.url : u)).hostname;
    if (h !== "127.0.0.1") throw new Error(`no address outside 127.0.0.1 in this test: ${h}`);
    return realFetch(u, ...r);
  };
}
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

const requests = (database, body) => call(database, "POST", `${BASE}/requests`, { body });
const ids = a => a.requests.map(r => r.id);
const OPEN = `(${OPEN_OPPORTUNITY_STATES.join(",")})`;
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

/* ---- the small copy: every value invented ---- */
const C = { facade: "71001", brass: "71002", gone: "71003", absent: "71009" };
const R = {
  java: "73001",
  data: "73002",
  go: "73003",
  lost: "73004",
  cloud: "73005",
  removed: "73006",
  goneClient: "73007",
  noClient: "73008",
  same: ["73010", "73011", "73012", "73013", "73014"]
};
const day = n => new Date(Date.parse("2026-11-20T10:00:00Z") - n * 86400000).toISOString();
async function plantSmall() {
  await ensureCrmCopy(small);
  await small.query("truncate crm_positioning, crm_opportunity, crm_contact, crm_company, crm_person");
  const company = (id, name, removed = false) =>
    small.query("insert into crm_company (crm_id, name, name_search, removed_at) values ($1, $2, $3, $4)", [
      id,
      name,
      plain(name),
      removed ? day(1) : null
    ]);
  await company(C.facade, "Invented Façade Works");
  await company(C.brass, "Invented Brassmoor Holdings");
  await company(C.gone, "Invented Gone Firm", true);
  await small.query(
    `insert into crm_contact (crm_id, company_id, first_name, last_name, role, department, email, removed_at) values
    ('72001', $1, 'Ines', 'Invented', 'Invented Analyst', 'Équipe Données', 'ines@invented.invalid', null), ('72002', $2, 'Otto', 'Invented', null, '', null, $3)`,
    [C.facade, C.brass, day(1)]
  );
  await small.query(
    "insert into crm_person (id, kind, crm_id, first_name, last_name, name_search) values ('resource:9', 'resource', '9', 'Invented', 'Manager', 'invented manager')"
  );
  const req = (
    id,
    company,
    state,
    title,
    reference,
    created,
    extra: { contact?: string; manager?: string; answer?: string; removed?: boolean } = {}
  ) =>
    small.query(
      `insert into crm_opportunity (crm_id, company_id, state, title, reference, crm_created_at, contact_id, main_manager_id, answer_date, removed_at)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        company,
        state,
        title,
        reference,
        created,
        extra.contact ?? null,
        extra.manager ?? null,
        extra.answer ?? null,
        extra.removed ? day(0) : null
      ]
    );
  await req(R.java, C.facade, 0, "Développeur Java senior", "REF-ALPHA", day(1), {
    contact: "72001",
    manager: "9",
    answer: "2027-01-05"
  });
  await req(R.data, C.facade, 5, "Data engineer", "REF-BETA", day(2), { contact: "72001", answer: "2026-12-20" });
  await req(R.go, C.facade, 1, "Chef de projet", "REF-GAMMA", day(3));
  await req(R.lost, C.brass, 2, "Analyste", null, day(4));
  await req(R.cloud, C.brass, 0, "Architecte cloud", "REF-DELTA", day(5), { contact: "72002", answer: "2027-02-01" });
  await req(R.removed, C.brass, 5, "Removed request", "REF-REMOVED", day(0), { removed: true });
  await req(R.goneClient, C.gone, 0, "Request of a removed client", "REF-GONE", day(0));
  await req(R.noClient, C.absent, 0, "Request of a client the copy does not hold", "REF-NOCLIENT", day(0));
  for (const id of R.same) await req(id, C.brass, 5, "Same title", "REF-SAME", day(6));
  await small.query(
    `insert into crm_positioning (crm_id, person_id, opportunity_id, state, removed_at) values
    ('74001', 'candidate:1', $1, 0, null), ('74002', 'candidate:2', $1, 2, null), ('74003', 'candidate:3', $1, 3, null), ('74004', 'candidate:4', $1, 3, now()), ('74005', 'candidate:5', $2, 4, null)`,
    [R.java, R.data]
  );
}

test("empty copy: the tables exist and hold nothing: available, total 0, no line (as the other read routes)", async () => {
  await ensureCrmCopy(small);
  const a = await requests(small, {});
  assertShape(assert, a, "requestsPage");
  assert.deepEqual([a.mode, a.available, a.total, a.offset, a.limit, a.requests], ["real", true, 0, 0, 50, []]);
});

/* The agreement, point 3. Before: with no CRM setting { available: false, reason } with no query. Now: read as in real mode. */
test("no CRM setting reads the requests as in real mode (never the sample-mode answer)", async () => {
  const real = await requests(counting(small), { q: "java" });
  delete process.env.CRM_MODE;
  try {
    const c = counting(small),
      a = await requests(c, { q: "java" });
    assert.equal(a.mode, real.mode);
    assert.deepEqual(Object.keys(a).sort(), Object.keys(real).sort());
    assert.doesNotMatch(JSON.stringify(a), /sample mode/);
    assert.ok(c.seen.every(t => /^\s*select/i.test(t)));
  } finally {
    process.env.CRM_MODE = "real";
  }
});

test("1 the page holds the keys of requestsPage; each line the keys of requestLine in that order; client the keys of requestLine.client", async () => {
  await plantSmall();
  const a = await requests(small, { open: false, limit: 200 });
  assertShape(assert, a, "requestsPage");
  assert.deepEqual(Object.keys(a), SHAPES.requestsPage, "the page's keys in the shapes file's order");
  assert.ok(typeof a.tookMs === "number" && a.tookMs >= 0);
  assert.ok(a.requests.length > 0);
  for (const r of a.requests) {
    assert.deepEqual(Object.keys(r), SHAPES.requestLine, `the keys of ${r.id}`);
    assert.deepEqual(Object.keys(r.client), SHAPES["requestLine.client"], `the client keys of ${r.id}`);
  }
  const java = a.requests.find(r => r.id === `opportunity:${R.java}`);
  assert.deepEqual(
    [
      java.reference,
      java.title,
      java.client,
      java.state,
      java.open,
      java.team,
      java.contact,
      java.manager,
      java.proposals
    ],
    [
      "REF-ALPHA",
      "Développeur Java senior",
      { id: `company:${C.facade}`, crmNumber: C.facade, name: "Invented Façade Works" },
      { code: 0, label: "Lead" },
      true,
      "Équipe Données",
      { id: "contact:72001", name: "Ines Invented", role: "Invented Analyst", department: "Équipe Données" },
      { id: "9", name: "Invented Manager" },
      3
    ]
  );
  assert.equal(
    Object.values<number>(java.byOutcome).reduce((s, n) => s + n, 0),
    3,
    "the removed proposal is not counted"
  );
  const forbidden = ["dateOfBirth", "civility", "thumbnail", "picture", "email", "phone", "raw", "description"];
  for (const k of allKeys(a)) assert.ok(!forbidden.includes(k), `a line holds the key ${k}`);
});

test("3 `open` is true by default: only the open states (Lead, Open); false lists every state", async () => {
  await plantSmall();
  const d = await requests(small, {});
  assert.deepEqual(new Set(ids(d)), new Set([R.java, R.data, R.cloud, ...R.same].map(i => `opportunity:${i}`)));
  assert.equal(d.total, 8);
  assert.ok(d.requests.every(r => r.open === true && OPEN_OPPORTUNITY_STATES.includes(r.state.code)));
  assert.deepEqual(ids(await requests(small, { open: true })), ids(d), "open: true is the default");
  const all = await requests(small, { open: false });
  assert.deepEqual(
    new Set(ids(all)),
    new Set([R.java, R.data, R.go, R.lost, R.cloud, ...R.same].map(i => `opportunity:${i}`))
  );
  assert.equal(all.total, 10);
});

test("5 a removed request, a request of a removed client and a request of a client the copy does not hold are never listed and never counted", async () => {
  await plantSmall();
  for (const body of [
    {},
    { open: false },
    { q: "request" },
    { open: false, q: "ref" },
    { client: `company:${C.gone}`, open: false },
    { open: false, sort: "title", limit: 200 }
  ]) {
    const a = await requests(small, body);
    for (const bad of [R.removed, R.goneClient, R.noClient])
      assert.ok(!ids(a).includes(`opportunity:${bad}`), `${bad} listed for ${JSON.stringify(body)}`);
    const shown = (await requests(small, { ...body, limit: 200, offset: 0 })).requests.length;
    assert.equal(a.total, shown, `total counts what is listed for ${JSON.stringify(body)}`);
  }
  assert.equal(
    (await requests(small, { client: `company:${C.gone}`, open: false })).total,
    0,
    "a removed client: nothing"
  );
  assert.equal((await requests(small, { q: "removed" })).total, 0, "the removed request is not found by its title");
});

test("3 `client` keeps one client's requests", async () => {
  await plantSmall();
  const a = await requests(small, { client: `company:${C.facade}`, open: false });
  assert.deepEqual(new Set(ids(a)), new Set([R.java, R.data, R.go].map(i => `opportunity:${i}`)));
  assert.ok(a.requests.every(r => r.client.id === `company:${C.facade}`));
  assert.equal(
    (await requests(small, { client: "company:99999999" })).total,
    0,
    "a client the copy does not hold: nothing"
  );
});

test("3 `q`: every word, no case, no accent, in the title, the reference, the client's name or the team", async () => {
  await plantSmall();
  const found = async (q, body = {}) =>
    ids(await requests(small, { open: false, ...body, q }))
      .map(i => i.replace("opportunity:", ""))
      .sort();
  assert.deepEqual(await found("developpeur"), [R.java], "the title, without its accent");
  assert.deepEqual(await found("DÉVELOPPEUR"), [R.java], "upper case and an accent in the find text");
  assert.deepEqual(await found("ref-beta"), [R.data], "the reference");
  assert.deepEqual(await found("alpha"), [R.java], "a part of the reference");
  assert.deepEqual(await found("facade"), [R.java, R.data, R.go].sort(), "the client's name, without its accent");
  assert.deepEqual(
    await found("donnees"),
    [R.java, R.data].sort(),
    "the team (the department of the request's contact)"
  );
  assert.deepEqual(await found("java facade"), [R.java], "two words in two fields");
  assert.deepEqual(await found("facade java"), [R.java], "words in any order");
  assert.deepEqual(await found("java brassmoor"), [], "every word must be found");
  assert.deepEqual(await found("brassmoor"), [R.lost, R.cloud, ...R.same].sort());
  assert.deepEqual(await found("stated"), [], "the words 'No team stated' are not a team");
  assert.deepEqual(await found("   "), await found(undefined), "a blank find text finds everything");
  const a = await requests(small, { q: "brassmoor", limit: 2 });
  assert.equal(a.total, 6, "total counts the whole find (open by default), not the page");
  assert.equal(a.requests.length, 2);
});

test("3 sort: received (default, newest first), title, client, answerDue; asc and desc; a stable last key so pages never repeat a line", async () => {
  await plantSmall();
  const order = async sql =>
    (
      await small.query(`select 'opportunity:' || o.crm_id as id from crm_opportunity o join crm_company c on c.crm_id = o.company_id and c.removed_at is null
    where o.removed_at is null and o.state in ${OPEN} order by ${sql}`)
    ).rows.map(r => r.id);
  assert.deepEqual(
    ids(await requests(small, {})),
    await order("o.crm_created_at desc nulls last, o.crm_id desc"),
    "default: received, newest first"
  );
  assert.deepEqual(
    ids(await requests(small, { sort: "received", dir: "asc" })),
    await order("o.crm_created_at asc nulls last, o.crm_id asc")
  );
  const t = await requests(small, { sort: "title" });
  assert.deepEqual(
    t.requests.map(r => r.title),
    ["Architecte cloud", "Data engineer", "Développeur Java senior", ...R.same.map(() => "Same title")],
    "title, a to z, no case, no accent"
  );
  assert.deepEqual(
    ids(await requests(small, { sort: "title", dir: "desc" })).slice(0, 5),
    R.same.map(i => `opportunity:${i}`).reverse(),
    "title z to a, ties by the last key reversed"
  );
  const c = await requests(small, { sort: "client", open: false });
  assert.deepEqual(
    c.requests.map(r => r.client.name),
    [...Array(7).fill("Invented Brassmoor Holdings"), ...Array(3).fill("Invented Façade Works")]
  );
  const due = await requests(small, { sort: "answerDue" });
  assert.deepEqual(
    due.requests.slice(0, 3).map(r => r.id),
    [R.data, R.java, R.cloud].map(i => `opportunity:${i}`),
    "answer due, soonest first, no date last"
  );
  assert.deepEqual(
    (await requests(small, { sort: "answerDue", dir: "desc" })).requests.slice(0, 3).map(r => r.id),
    [R.cloud, R.java, R.data].map(i => `opportunity:${i}`),
    "answer due, latest first, no date still last"
  );
  for (const sort of ["received", "title", "client", "answerDue"])
    for (const dir of ["asc", "desc"]) {
      const whole = ids(await requests(small, { sort, dir, open: false, limit: 200 }));
      const paged: string[] = [];
      for (let offset = 0; offset < whole.length + 1; offset++)
        paged.push(...ids(await requests(small, { sort, dir, open: false, limit: 1, offset })));
      assert.deepEqual(
        paged,
        whole,
        `${sort} ${dir}: a page of one line at a time gives the same order, no line twice`
      );
    }
});

test("4 total counts the whole result whatever the page; a page past the end is an empty list with the same total", async () => {
  await plantSmall();
  const first = await requests(small, { limit: 3 });
  assert.deepEqual([first.total, first.requests.length, first.offset, first.limit], [8, 3, 0, 3]);
  const past = await requests(small, { offset: 500, limit: 3 });
  assert.deepEqual([past.total, past.requests, past.offset], [8, [], 500]);
  const pastFind = await requests(small, { offset: 500, q: "brassmoor" });
  assert.deepEqual([pastFind.total, pastFind.requests], [6, []]);
});

test("R2 `exclude`: the requests named are neither listed nor counted; an id of a request not listed changes nothing; 500 entries are accepted", async () => {
  await plantSmall();
  const all = await requests(small, {});
  const ex = await requests(small, { exclude: [`opportunity:${R.java}`, `opportunity:${R.same[0]}`] });
  assert.ok(
    !ids(ex).includes(`opportunity:${R.java}`) && !ids(ex).includes(`opportunity:${R.same[0]}`),
    "an excluded request is listed"
  );
  assert.equal(ex.total, all.total - 2, "total leaves the excluded requests out");
  assert.deepEqual(
    ids(ex),
    ids(all).filter(i => ![`opportunity:${R.java}`, `opportunity:${R.same[0]}`].includes(i)),
    "the others keep their order"
  );
  const found = await requests(small, { q: "java", exclude: [`opportunity:${R.java}`] });
  assert.deepEqual([found.total, found.requests], [0, []], "exclude and q together");
  assert.equal(
    (await requests(small, { exclude: [`opportunity:${R.go}`, `opportunity:${R.removed}`, "opportunity:99999"] }))
      .total,
    all.total,
    "excluding a line not listed changes nothing"
  );
  const many = Array.from({ length: 499 }, (_, i) => `opportunity:${900000000 + i}`).concat(`opportunity:${R.data}`);
  const big = await requests(small, { exclude: many });
  assert.deepEqual([big.total, ids(big).includes(`opportunity:${R.data}`)], [all.total - 1, false], "500 entries");
  assert.equal(
    await refused(() => requests(small, { exclude: [...many, "opportunity:1"] })),
    "invalid:exclude",
    "501 entries"
  );
  for (const bad of [["73001"], ["opportunity:x/"], ["company:71001"], [5], "opportunity:73001", [null]])
    assert.equal(await refused(() => requests(small, { exclude: bad })), "invalid:exclude", JSON.stringify(bad));
  assert.deepEqual(ids(await requests(small, { exclude: [] })), ids(all), "an empty list excludes nothing");
});

test("7 the code makes no call outside the database: a wired CRM is never called; every statement is a select; the file imports no adapter that calls out", async () => {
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
    for (const body of [{}, { q: "java facade", open: false, sort: "client" }, { client: `company:${C.facade}` }])
      await requests(c, body);
    assert.ok(c.seen.length > 0);
    assert.ok(
      c.seen.every(t => /^\s*select/i.test(t)),
      `a statement is not a select: ${c.seen.find(t => !/^\s*select/i.test(t))}`
    );
  } finally {
    globalThis.fetch = realFetch;
    wireCrmExecute(null);
  }
  assert.equal(fetched, 0, "no network call");
  assert.equal(Object.keys(fake.calls).length, 0, "no call to CRM");
  const src = fs.readFileSync(path.join(here, "../open-requests.ts"), "utf8");
  const from = [...src.matchAll(/^import (?!type\b)[^;]*?from\s+"([^"]+)"/gm)].map(m => m[1]);
  assert.ok(
    from.every(f =>
      [
        "./common.ts",
        "./client.ts",
        "../../adapters/crm/v3/codes.ts",
        "../../adapters/crm/v3/map-common.ts",
        "../common.ts",
        "../../../../src/contracts/crm-connector.ts"
      ].includes(f)
    ),
    `open-requests.ts imports ${from.join(", ")}`
  );
  assert.ok(
    !/fetch\(|https?:|wiredCrmExecute|\.execute\(/.test(src),
    "open-requests.ts names a call outside the database"
  );
});

test("2 on the world: every key a line shares with clientNeed has the value the one-client read gives; client.id and client.crmNumber are those of its clientLine", async () => {
  const shared = SHAPES.requestLine.filter(k => SHAPES.clientNeed.includes(k));
  assert.deepEqual(shared, SHAPES.clientNeed, "every key of clientNeed is on a request line");
  const lines = new Map();
  for (let offset = 0; ; offset += 200) {
    const p = await call(db, "POST", `${BASE}/clients`, { body: { limit: 200, offset } });
    for (const c of p.clients) lines.set(c.id, c);
    if (p.clients.length < 200) break;
  }
  const pages = [
    await requests(db, {}),
    await requests(db, { client: `company:${WORLD.bigClient}`, open: false, limit: 200 }),
    await requests(db, { open: false, sort: "title", offset: 300, limit: 60 })
  ];
  assert.equal(pages[1].total, WORLD.bigNeeds, "every request of the big client");
  const clientReads = new Map(),
    contactsLeftOut: string[] = [];
  let compared = 0;
  for (const p of pages)
    for (const r of p.requests) {
      if (!clientReads.has(r.client.id))
        clientReads.set(r.client.id, await call(db, "GET", `${BASE}/client`, { query: `id=${r.client.id}` }));
      const one = clientReads.get(r.client.id);
      const need = one.needs.find(n => n.id === r.id);
      assert.ok(need, `${r.id} is not among the needs of ${r.client.id}`);
      for (const k of shared.filter(x => x !== "contact")) assert.deepEqual(r[k], need[k], `${r.id}: ${k}`);
      /* contact (round request-details): the line adds role and department and leaves out a removed contact; id and name are the client page's */
      if (r.contact)
        assert.deepEqual([r.contact.id, r.contact.name], [need.contact?.id, need.contact?.name], `${r.id}: contact`);
      else if (need.contact) contactsLeftOut.push(need.contact.id.replace("contact:", ""));
      const line = lines.get(r.client.id);
      assert.ok(line, `${r.client.id} has no client line`);
      assert.deepEqual([r.client.id, r.client.crmNumber, r.client.name], [line.id, line.crmNumber, line.name]);
      compared += 1;
    }
  assert.ok(compared >= 50 + 30 + 60, `compared ${compared} lines`);
  if (contactsLeftOut.length) {
    const held = (
      await db.query("select crm_id from crm_contact where crm_id = any($1::text[]) and removed_at is null", [
        contactsLeftOut
      ])
    ).rows;
    assert.deepEqual(held, [], "a line leaves out only a removed contact");
  }
});

test("3 5 on the world: the default total is the open requests of the clients the copy holds and has not removed; a removed client's requests are not listed", async () => {
  const want = (
    await db.query(
      `select count(*) as n from crm_opportunity o join crm_company c on c.crm_id = o.company_id and c.removed_at is null where o.removed_at is null and o.state in ${OPEN}`
    )
  ).rows[0].n;
  assert.equal((await requests(db, {})).total, want);
  const every = (
    await db.query(
      "select count(*) as n from crm_opportunity o join crm_company c on c.crm_id = o.company_id and c.removed_at is null where o.removed_at is null"
    )
  ).rows[0].n;
  assert.equal((await requests(db, { open: false })).total, every);
  assert.equal((await requests(db, { client: `company:${WORLD.removedClient}`, open: false })).total, 0);
  assert.ok(
    !ids(await requests(db, { open: false, q: "removed go", limit: 200 })).includes("opportunity:930009"),
    "the planted removed request"
  );
  const big = await requests(db, { q: "planted need", limit: 200 });
  assert.equal(
    big.total,
    (
      await db.query(
        `select count(*) as n from crm_opportunity where company_id = $1 and removed_at is null and state in ${OPEN}`,
        [WORLD.bigClient]
      )
    ).rows[0].n
  );
});

test("6 the log line names the route `requests`, a code and counts: no find text", async () => {
  cap.lines.length = 0;
  await requests(db, { q: "quillon zymurgeon" });
  await refused(() => requests(db, { q: "x".repeat(201) }));
  const mine = cap.lines.filter(l => l.startsWith("[crm-copy-read] requests:"));
  assert.equal(mine.length, 2, `lines: ${cap.lines.filter(l => l.startsWith("[crm-copy-read]")).join(" | ")}`);
  for (const l of mine) assert.match(l, /^\[crm-copy-read\] requests: [a-z-]+( [a-zA-Z]+=\d+)*$/);
  assert.ok(!cap.lines.join("\n").includes("quillon"));
});

test("8 speed on the world of 25,000 people: the first page and a two-word find, under 150 ms (20 calls, the slowest but one; the load is printed)", async () => {
  process.stderr.write(
    `SPEED machine: ${os.cpus().length} cpus, load average ${os
      .loadavg()
      .map(x => x.toFixed(1))
      .join(" ")} at the start\n`
  );
  const run = async (label, limit, fn) => {
    await fn();
    const t = await timed(fn);
    checkSpeed(assert, `${label} [best ${t.best.toFixed(1)}, worst ${t.worst.toFixed(1)}]`, t.p19, limit);
  };
  await run("POST requests: the first page", 150, () => requests(db, {}));
  await run("POST requests: a find of two words", 150, () => requests(db, { q: "planted need" }));
  await run("POST requests: every state, sorted by client, page 3", 150, () =>
    requests(db, { open: false, sort: "client", offset: 100 })
  );
});

/* ---- round request-details: the contact of each line, at no more statements ---- */
const LIST_STATEMENTS_TODAY = 5; /* measured on commit 29afd3a through the route: the copy-ready check, the page, the count, the proposals of the page, the managers' names */

test("B4 each line carries the request's contact { id, name, role, department }, null when removed or absent; the list runs no more statements than on 29afd3a", async () => {
  await plantSmall();
  const c = counting(small);
  const a = await requests(c, { open: false, limit: 200 });
  process.stderr.write(
    `STATEMENTS POST requests (200 lines, every state): ${c.seen.length} (on 29afd3a: ${LIST_STATEMENTS_TODAY})\n`
  );
  const byId = new Map<string, { contact: object | null; team: string }>(
    a.requests.map(r => [r.id.replace("opportunity:", ""), r])
  );
  const at = (id: string) => byId.get(id) ?? assert.fail(`no request ${id}`);
  const ines = { id: "contact:72001", name: "Ines Invented", role: "Invented Analyst", department: "Équipe Données" };
  assert.deepEqual([at(R.java).contact, at(R.data).contact], [ines, ines]);
  assert.deepEqual(Object.keys(at(R.java).contact ?? {}), ["id", "name", "role", "department"], "no email, no phone");
  assert.equal(at(R.cloud).contact, null, "a removed contact");
  assert.equal(at(R.go).contact, null, "no contact");
  assert.equal(at(R.cloud).team, "No team stated", "the team is unchanged");
  assert.ok(
    c.seen.length <= LIST_STATEMENTS_TODAY,
    `the list ran ${c.seen.length} statements, ${LIST_STATEMENTS_TODAY} on 29afd3a`
  );
  const one = await call(small, "GET", `${BASE}/request`, { query: `id=opportunity:${R.java}` });
  assert.deepEqual(one.request.contact, at(R.java).contact, "the one-request answer: the same contact");
});

/* Three invented requests: a text, spaces only, none. ---- */
test("N1 each line carries hasText: true with a description, false with spaces only, false with none; true with a criteria text only", async () => {
  await plantSmall();
  const add = (id, title, description, criteria) =>
    small.query(
      `insert into crm_opportunity (crm_id, company_id, state, title, reference, crm_created_at, description, raw)
    values ($1, $2, 0, $3, $4, $5, $6, $7)`,
      [
        id,
        C.facade,
        title,
        "REF-" + id,
        day(1),
        description,
        criteria == null ? "{}" : JSON.stringify({ information: { attributes: { criteria } } })
      ]
    );
  await add("73101", "Hastext with a text", "Invented job text.", null);
  await add("73102", "Hastext with spaces", "   \n  ", "  ");
  await add("73103", "Hastext with none", null, null);
  await add("73104", "Hastext with criteria", "", "Invented criteria text.");
  const a = await requests(small, { q: "hastext", open: false, limit: 50 });
  const by = Object.fromEntries(a.requests.map(r => [r.id.replace("opportunity:", ""), r.hasText]));
  assert.deepEqual(by, { 73101: true, 73102: false, 73103: false, 73104: true });
  const all = await requests(small, { open: false, limit: 200 });
  for (const r of all.requests) assert.equal(typeof r.hasText, "boolean", `hasText of ${r.id}`);
});
