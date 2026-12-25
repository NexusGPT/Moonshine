// and the `linkedin` + `linkedinFrom` of every copy route that answers a person's link (POST /copy/people, GET /copy/person, POST /copy/doubles),
// through the real router over HTTP; the statement shapes and plans; the import rule (display only); the speed of the People page on 25,000
// invented people. Invented people, links and file names only. A scratch database made and dropped by the test.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "./tests/scratch-db.ts";
import { createDatabase } from "../db/index.ts";
import { ensureCrmCopy, ensureState, STATE_SQL } from "./schema.ts";
import { createAppRouter } from "../router.ts";
import * as PL from "./person-linkedin.ts";
import { readPeople } from "./read/people.ts";
import { parsePeople } from "./read/requests.ts";
import { viewFilters } from "./read/people-sql.ts";
import { SHAPES, assertShape, checkSpeed, timed } from "./read/tests/_call.ts";
import { TEST_HOST } from "../db/test-server.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, "..");
const SERVER = path.resolve(APP, "..");
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-linkedin" };
const BASE = "/api/v3/copy";
const DAY = "2026-12-07";
const FILE = "0123456789abcdef",
  FILE2 = "fedcba9876543210";
const cap = captureConsole();
const savedMode = process.env.CRM_MODE;
let scratch: import("./tests/scratch-db.ts").Scratch;
let db: import("./schema.ts").Database;
let server: http.Server;
let base: string;
let root: string;

/* ---- invented people: [id, first, last, CRM's own link, removed] ---- */
const LI = slug => `https://www.linkedin.com/in/${slug}`;
const PEOPLE: [string, string, string, string | null, boolean?][] = [
  [
    "candidate:8301",
    "Orsolya",
    "Quenneville",
    LI("orsolya-quenneville-crm")
  ] /* CRM has one; a file link is stored too (L2) */,
  ["candidate:8302", "Tamsin", "Wolstenholme", null] /* CRM has none; a file link is stored (L3) */,
  ["resource:8303", "Benedek", "Arkwright-Ferro", null] /* neither (L4) */,
  ["candidate:8304", "Ilsabet", "Marchetti-Oyelaran", LI("ilsabet-crm-only")] /* CRM only */,
  ["candidate:8305", "Peregrine", "Saltonstall", null, true] /* removed */
];
const NAMES = [
  "Orsolya",
  "Quenneville",
  "Tamsin",
  "Wolstenholme",
  "Benedek",
  "Arkwright",
  "Ilsabet",
  "Marchetti",
  "Peregrine",
  "Saltonstall"
];
const FILE_A = LI("orsolya-q-from-cv"),
  FILE_B = LI("tamsin-wolstenholme-4b21");

async function addPeople() {
  for (const [id, first, last, li, removed] of PEOPLE) {
    const [kind, n] = id.split(":");
    await db.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, name_search, linkedin_url, removed_at, crm_created_at) values ($1, $2, $3, $4, $5, lower($4 || ' ' || $5), $6, $7, now())",
      [id, kind, n, first, last, li, removed ? "2026-12-01T00:00:00Z" : null]
    );
  }
}
const linkRows = async () => {
  const { rows }: import("../db/database.ts").Rows<{ key: string; v: string }> = await db.query(
    "select key, value::text as v from app_state where left(key, 24) = '@server/person-linkedin.' order by key"
  );
  return rows;
};
const get = async (p, headers = PERSON) => {
  const r = await fetch(base + p, { headers });
  return { status: r.status, json: await r.json() };
};
const post = async (p, body, headers = PERSON) => {
  const r = await fetch(base + p, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  return { status: r.status, json: await r.json() };
};
const mode = m => {
  if (m === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = m;
};
const sqlLines = () => cap.lines.filter(l => l.startsWith("[sql]"));
const pick = o => (o ? [o.linkedin, o.linkedinFrom] : o);
const save = (person, url, extra = {}) =>
  PL.savePersonLinkedin(db, { person, url, from: FILE, name: "cv_invented.pdf", at: DAY, ...extra });

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await ensureState(db); /* as the server start does (prepareTables) */
  root = fs.mkdtempSync(path.join(os.tmpdir(), "person-linkedin-root-"));
  fs.symlinkSync(path.join(APP, "routes/v3/crm-copy.ts"), path.join(root, "crm-copy.ts"));
  const router = await createAppRouter({ db, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "crm-copy.ts loads");
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  const address = server.address();
  base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});
after(async () => {
  cap.restore();
  mode(savedMode);
  if (server)
    await new Promise(r => {
      server.closeAllConnections();
      server.close(r);
    });
  if (root) fs.rmSync(root, { recursive: true, force: true });
  if (scratch) await scratch.drop();
});
beforeEach(async () => {
  mode("real");
  await scratch.empty();
  await db.query(STATE_SQL);
  await db.query("delete from app_state");
  await addPeople();
  cap.lines.length = 0;
});

/* ---------------- L1 ---------------- */
test("L1 savePersonLinkedin keeps a valid link of a person of the copy; refuses an unknown person, a removed person and five bad links, each with its reason; dry writes nothing", async () => {
  assert.deepEqual(await save("candidate:8302", FILE_B), { ok: true, stored: true });
  const rows = await linkRows();
  assert.deepEqual(
    rows.map(r => r.key),
    ["@server/person-linkedin.candidate:8302"]
  );
  assert.deepEqual(JSON.parse(rows[0].v), { url: FILE_B, from: FILE, name: "cv_invented.pdf", at: DAY });
  assert.deepEqual(await save("candidate:8302", FILE_B, { at: "2026-12-08" }), { ok: true, already: true });
  assert.deepEqual(await linkRows(), rows, "already: nothing written");
  assert.deepEqual(await save("candidate:8302", LI("tamsin-w-other"), { from: FILE2 }), { ok: true, replaced: true });
  assert.deepEqual(
    JSON.parse((await linkRows())[0].v),
    { url: LI("tamsin-w-other"), from: FILE2, name: "cv_invented.pdf", at: DAY },
    "one link per person: the new one"
  );
  assert.equal((await linkRows()).length, 1);
  assert.deepEqual(
    await save("resource:8303", "https://www.linkedin.com/pub/benedek-arkwright-1b2c3"),
    { ok: true, stored: true },
    "a /pub/ link is kept"
  );
  await db.query("delete from app_state");

  const cases: [Parameters<typeof save>, string, string][] = [
    [["candidate:999999", FILE_B], "no-person", "a person not in the copy"],
    [["candidate:8305", FILE_B], "no-person", "a removed person"],
    [["company:1", FILE_B], "no-person", "not a person id"],
    [["candidate:8302", "http://www.linkedin.com/in/tamsin-wolstenholme"], "url", "http"],
    [["candidate:8302", "https://www.linkedin.invalid.example/in/tamsin-wolstenholme"], "url", "another host"],
    [["candidate:8302", "https://www.linkedin.com/company/invented-works"], "url", "a company page"],
    [["candidate:8302", "https://www.linkedin.com/in/tamsin-wolstenholme?trk=invented"], "url", "a link with a query"],
    [["candidate:8302", "https://www.linkedin.com/in/tw"], "url", "a 2-character slug"],
    [["candidate:8302", "https://linkedin.com/in/tamsin-wolstenholme"], "url", "no www"],
    [["candidate:8302", "https://www.linkedin.com/in/tamsin-wolstenholme/"], "url", "a trailing slash"],
    [["candidate:8302", FILE_B, { from: "not-a-file" }], "from", "a from that is not a file id"],
    [["candidate:8302", FILE_B, { name: "" }], "name", "an empty file name"],
    [["candidate:8302", FILE_B, { name: "x".repeat(301) }], "name", "a file name of 301 characters"],
    [["candidate:8302", FILE_B, { at: "7 Dec" }], "at", "a day that is not YYYY-MM-DD"]
  ];
  for (const [args, reason, label] of cases) assert.deepEqual(await save(...args), { ok: false, reason }, label);
  assert.deepEqual(await linkRows(), [], "a refusal writes nothing");

  assert.deepEqual(await save("candidate:8302", FILE_B, {}), { ok: true, stored: true });
  await db.query("delete from app_state");
  const dry = (person, url) =>
    PL.savePersonLinkedin(db, { person, url, from: FILE, name: "cv.pdf", at: DAY }, { dry: true });
  assert.deepEqual(await dry("candidate:8302", FILE_B), { ok: true, stored: true });
  assert.deepEqual(
    await dry("candidate:8305", FILE_B),
    { ok: false, reason: "no-person" },
    "dry checks the person too"
  );
  assert.deepEqual(await dry("candidate:8302", "https://www.linkedin.com/in/tw"), { ok: false, reason: "url" });
  assert.deepEqual(await linkRows(), [], "dry writes nothing");
  await save("candidate:8302", FILE_B);
  const kept = await linkRows();
  assert.deepEqual(await dry("candidate:8302", FILE_B), { ok: true, already: true });
  assert.deepEqual(await dry("candidate:8302", LI("tamsin-other")), { ok: true, replaced: true });
  assert.deepEqual(await linkRows(), kept, "dry replaces nothing");
});

/* ---------------- L2, L3, L4 on the People list ---------------- */
test("L2 L3 L4 the People list: CRM's own link wins with linkedinFrom crm even when a file link is stored; else the file link with linkedinFrom file; else null and null", async () => {
  await save("candidate:8301", FILE_A);
  await save("candidate:8302", FILE_B);
  const page = await post(`${BASE}/people`, { limit: 50 });
  assert.equal(page.status, 200);
  const byId = Object.fromEntries(page.json.people.map(p => [p.id, pick(p)]));
  assert.deepEqual(byId["candidate:8301"], [LI("orsolya-quenneville-crm"), "crm"], "L2: CRM's own link wins");
  assert.deepEqual(byId["candidate:8302"], [FILE_B, "file"], "L3: the file link when CRM has none");
  assert.deepEqual(byId["resource:8303"], [null, null], "L4: neither");
  assert.deepEqual(byId["candidate:8304"], [LI("ilsabet-crm-only"), "crm"], "CRM only");
  for (const p of page.json.people) {
    assertShape(assert, p, "personLine", `line ${p.id}`);
    const keys = Object.keys(p);
    assert.equal(keys[keys.indexOf("linkedin") + 1], "linkedinFrom", "linkedinFrom sits next to linkedin");
  }
  const one = await post(`${BASE}/people`, { q: "tamsin" });
  assert.deepEqual(one.json.people.map(pick), [[FILE_B, "file"]], "a find answers the file link too");
});

/* ---------------- L5 on the person's record and on the doubles' list ---------------- */
test("L5 the same three cases on GET /copy/person (the record and the side panel) and on POST /copy/doubles (the copy line of a pair)", async () => {
  await save("candidate:8301", FILE_A);
  await save("candidate:8302", FILE_B);
  const rec = async id => {
    const r = await get(`${BASE}/person?id=${id}`);
    assert.equal(r.status, 200);
    assertShape(assert, r.json.person, "person", `person ${id}`);
    return pick(r.json.person);
  };
  assert.deepEqual(await rec("candidate:8301"), [LI("orsolya-quenneville-crm"), "crm"], "record: CRM wins");
  assert.deepEqual(await rec("candidate:8302"), [FILE_B, "file"], "record: the file link");
  assert.deepEqual(await rec("resource:8303"), [null, null], "record: neither");
  const keys = Object.keys((await get(`${BASE}/person?id=candidate:8302`)).json.person);
  assert.equal(keys[keys.indexOf("linkedin") + 1], "linkedinFrom");

  /* three pairs waiting for a recruiter (the rows the doubles check writes), one per case */
  const pairOf = (id, h, i) => [
    `@server/crm-doubles.p.${h}.${id.replace(":", "-")}`,
    { copy: id, ref: `ref-${i}`, why: ["name", "employer"], at: `2026-12-07T10:0${i}:00.000Z`, keys: [h] }
  ];
  const pairs = [
    pairOf("candidate:8301", "a".repeat(24), 1),
    pairOf("candidate:8302", "b".repeat(24), 2),
    pairOf("resource:8303", "c".repeat(24), 3)
  ];
  for (const [k, v] of pairs)
    await db.query("insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 't')", [
      k,
      JSON.stringify(v)
    ]);
  const list = await post(`${BASE}/doubles`, { offset: 0, limit: 50 });
  assert.equal(list.status, 200);
  assert.deepEqual(
    list.json.pairs.map(p => [p.copy.id, ...pick(p.copy)]),
    [
      ["candidate:8301", LI("orsolya-quenneville-crm"), "crm"],
      ["candidate:8302", FILE_B, "file"],
      ["resource:8303", null, null]
    ],
    "doubles: the three cases, in the list's order"
  );
  for (const p of list.json.pairs) assertShape(assert, p.copy, "personLine", `pair ${p.copy.id}`);
  const second = await post(`${BASE}/doubles`, { offset: 1, limit: 1 });
  assert.deepEqual(
    second.json.pairs.map(p => [p.copy.id, ...pick(p.copy)]),
    [["candidate:8302", FILE_B, "file"]],
    "a cut page keeps its order and its link"
  );
});

/* ---------------- L6 ---------------- */
test("L6 no copy route filters or counts on 'has a LinkedIn link': the views, the facets and the find never read a link column", async () => {
  const req = parsePeople({});
  const v = viewFilters(req, { add: () => "$1" });
  assert.deepEqual(
    Object.keys(v),
    ["all", "consultants", "bench", "free60", "notcontacted"],
    "the views of the People list"
  );
  for (const [k, cond] of Object.entries(v)) assert.ok(!/linkedin/i.test(cond), `the view ${k} reads a link: ${cond}`);
  assert.equal(SHAPES.facets.join(","), "state?,skill?,town?,owner?", "the facets of the People list");
  for (const f of ["read/people-sql.ts", "read/requests.ts", "read/people.ts", "read/kept.ts"]) {
    assert.ok(
      !/linkedin/i.test(fs.readFileSync(path.join(here, f), "utf8").replace(/person-linkedin|withFileLink/g, "")),
      `${f} reads a LinkedIn column: a filter or a count on it must count the file link too`
    );
  }
});

/* ---------------- L7 ---------------- */
test("L7 ONE statement per save; the list's statement reads the stored link by its key, for the lines answered only (its text and its plan)", async () => {
  await save("candidate:8301", FILE_A); /* the table's own check ran once on this database object */
  cap.lines.length = 0;
  assert.deepEqual(await save("candidate:8302", FILE_B), { ok: true, stored: true });
  assert.equal(sqlLines().length, 1, `a save ran ${sqlLines().length} statements: ${sqlLines().join(" | ")}`);
  cap.lines.length = 0;
  assert.deepEqual(await save("candidate:8302", FILE_B), { ok: true, already: true });
  assert.deepEqual(await save("candidate:999999", FILE_B), { ok: false, reason: "no-person" });
  assert.equal(sqlLines().length, 2, "already and no-person: one statement each");
  cap.lines.length = 0;
  assert.deepEqual(await save("candidate:8302", "https://www.linkedin.com/in/tw"), { ok: false, reason: "url" });
  assert.equal(sqlLines().length, 0, "a bad link runs no statement");

  /* the page statement: captured as readPeople sends it, on a database object whose app_state is made */
  const seen: [string, unknown[] | undefined][] = [];
  const spy: import("../db/database.ts").Database = {
    ...db,
    query: (t, p) => {
      seen.push([String(t), p]);
      return db.query(t, p);
    },
    transaction: fn => db.transaction(fn)
  };
  await ensureState(spy);
  const out = await readPeople(spy, parsePeople({ sort: "name", offset: 1, limit: 2 }));
  assert.deepEqual(
    out.people.map(p => p.id),
    ["candidate:8304", "candidate:8301"],
    "the page: 2 lines from the second, by name"
  );
  const found = seen.find(([t]) => t.includes("linkedin_file"));
  assert.ok(found);
  const [text, params] = found;
  assert.match(
    text,
    /^select q\.\*, \(select lf\.value->>'url' from app_state lf where lf\.key = '@server\/person-linkedin\.' \|\| q\.id\) as linkedin_file from \(select .* limit \$\d+ offset \$\d+\) q$/s,
    "the link is looked up by key, outside the cut page"
  );
  assert.equal(
    seen.filter(([t]) => t.includes("person-linkedin")).length,
    1,
    "one statement of the page reads the stored links"
  );
  const plan = (await db.query(`explain (analyze, verbose, costs off, timing off, summary off) ${text}`, params)).rows
    .map(r => Object.values(r)[0])
    .join("\n");
  const sub = plan.slice(plan.indexOf("SubPlan"));
  assert.match(sub, /loops=2\)/, `the link is read for the 2 lines answered, not for the lines skipped:\n${plan}`);
});

/* ---------------- L9 ---------------- */
test("L9 display only: the store is imported only by the copy's read modules and routes; no module that sends, drafts, scores or searches reaches it", async () => {
  const files: string[] = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== "node_modules") walk(p);
      } else if (/\.(ts|m?js)$/.test(e.name) && !/\.test\.ts$/.test(e.name) && !/\/tests?\//.test(p)) files.push(p);
    }
  };
  walk(SERVER);
  const importsOf = new Map(
    files.map(f => {
      const src = fs.readFileSync(f, "utf8");
      const specs = [
        ...src.matchAll(
          /(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g
        )
      ].map(m => m[1] ?? m[2] ?? m[3]);
      return [f, specs.filter(s => s.startsWith(".")).map(s => path.resolve(path.dirname(f), s))];
    })
  );
  const target = path.join(here, "person-linkedin.ts");
  const reach = new Set([target]);
  const SIMILAR = path.join(APP, "routes/v3/similar.ts");
  for (let grew = true; grew; ) {
    grew = false;
    for (const [f, deps] of importsOf)
      if (!reach.has(f) && deps.some(d => reach.has(d) && d !== SIMILAR)) {
        reach.add(f);
        grew = true;
      }
  }
  reach.delete(target);
  const rel = [...reach].map(f => path.relative(APP, f)).sort();
  assert.deepEqual(
    rel,
    [
      "crm-copy/doubles.ts",
      "crm-copy/read/people.ts",
      "crm-copy/read/person-line.ts",
      "crm-copy/read/person.ts",
      "routes/v3/copy-match.ts",
      "routes/v3/crm-copy.ts",
      "routes/v3/import.ts",
      "routes/v3/similar.ts",
      /* the import compares names as the finder of duplicates does, and reads no address of the store */
      "usecases/import/add.ts",
      "usecases/import/check.ts"
    ],
    "only the copy's read modules and the copy's routes import the store, directly or through another module"
  );
  for (const f of rel.filter(x => x !== "routes/v3/similar.ts"))
    assert.ok(
      !/(unipile|outreach|sequence|campaign|chat|inbox|score|search|similar|judge|reasons|write-message|_ai-|ai\.ts|jobs\/)/.test(
        f
      ),
      `${f} sends, drafts, scores or searches`
    );
  const sim = fs.readFileSync(path.join(APP, "routes/v3/similar.ts"), "utf8");
  assert.match(
    sim,
    /^import \{ matchLinkSql \} from "\.\.\/\.\.\/crm-copy\/person-linkedin\.ts";/m,
    "similar.ts imports matchLinkSql alone"
  );
  assert.equal(sim.split("matchLinkSql(").length - 1, 1, "matchLinkSql is used once in similar.ts");
  const allowed = sim.slice(sim.indexOf("export const ALLOWED_SQL"), sim.indexOf("export async function contactRules"));
  assert.ok(allowed.includes("matchLinkSql("), "that one use is inside the rule of contact (ALLOWED_SQL)");
  // The two jobs that send a sequence's steps ask contactRules before each send, so a person on the do-not-contact
  // list is never written to. They get its yes or no only: never ALLOWED_SQL, never the module whole.
  const SENDERS = new Set(["schedule/sequences.ts", "schedule/sequence-campaigns.ts"]);
  for (const [f, deps] of importsOf) {
    if (f === SIMILAR || !deps.includes(SIMILAR)) continue;
    const rel = path.relative(APP, f);
    const names = [
      ...fs.readFileSync(f, "utf8").matchAll(/import\s*\{([^}]*)\}\s*from\s*["'][^"']*similar\.ts["']/g)
    ].flatMap(m => m[1].split(",").map(x => x.trim().split(/\s+as\s+/)[0]));
    const contactOk = SENDERS.has(rel) || !names.includes("contactRules");
    assert.ok(
      !names.includes("ALLOWED_SQL") &&
        contactOk &&
        !/import\s+\*\s+as\s+\w+\s+from\s*["'][^"']*similar\.ts/.test(fs.readFileSync(f, "utf8")),
      `${rel} imports the rule of contact: ${names.join(", ")}`
    );
  }
});

/* ---------------- L10 ---------------- */
test("L10 the shapes file names linkedinFrom next to linkedin on a People line and on the person", async () => {
  for (const s of ["personLine", "person"]) {
    const keys = SHAPES[s];
    assert.equal(keys[keys.indexOf("linkedin") + 1], "linkedinFrom?", `${s}: linkedinFrom follows linkedin`);
  }
});

/* ---------------- A log line holds no name and no link ---------------- */
test("L12 no log line holds a name or a link: routes, codes and counts only", async () => {
  await save("candidate:8301", FILE_A);
  await save("candidate:8302", FILE_B);
  await post(`${BASE}/people`, { limit: 50 });
  await get(`${BASE}/person?id=candidate:8302`);
  await post(`${BASE}/doubles`, {});
  const text = cap.lines.filter(l => !l.startsWith("[sql]")).join("\n");
  for (const n of [...NAMES, "linkedin.com", "tamsin-wolstenholme", "cv_invented"])
    assert.ok(!text.includes(n), `a log line holds "${n}"`);
  assert.ok(!sqlLines().join("\n").includes("tamsin"), "a statement line holds no value");
});

/* ---------------- L11 (own): the People page of 400 on 25,000 invented people with 5,000 file links ---------------- */
test("L11 speed: page 400 of 50 sorted by name, 25,000 invented people and 5,000 stored file links, within 120 ms (20 calls, the slowest but one); the plan reads app_state by its key 50 times", async () => {
  await db.query(`insert into crm_person (id, kind, crm_id, first_name, last_name, name_search, linkedin_url, crm_created_at, crm_updated_at)
    select 'candidate:' || (100000 + g), 'candidate', (100000 + g)::text, 'Inv' || g, 'Ented' || (g % 997), lower('inv' || g || ' ented' || (g % 997)),
      case when g % 40 = 0 then 'https://www.linkedin.com/in/inv-crm-' || g end, now(), now() - (g || ' minutes')::interval from generate_series(1, 25000) g`);
  await db.query(`insert into app_state (key, value, updated_by)
    select '@server/person-linkedin.candidate:' || (100000 + g), jsonb_build_object('url', 'https://www.linkedin.com/in/inv-file-' || g, 'from', '0123456789abcdef', 'name', 'cv_' || g || '.pdf', 'at', '2026-12-07'), 't'
    from generate_series(1, 25000, 5) g
    union all select '@server/person-photo.candidate:' || (100000 + g), '{"sha":"00000000"}'::jsonb, 't' from generate_series(1, 25000, 3) g`);
  await db.query("analyze crm_person");
  await db.query("analyze app_state");
  const body = { sort: "name", offset: 20000 };
  const first = await post(`${BASE}/people`, body);
  assert.equal(first.status, 200);
  assert.equal(first.json.people.length, 50);
  const from = first.json.people.map(p => p.linkedinFrom);
  assert.ok(from.includes("file") && from.includes(null), `the page holds file links and none: ${from.join(",")}`);
  const plain = (
    await db.query("select p.id from crm_person p order by p.name_search, p.id limit 50 offset 20000")
  ).rows.map(r => r.id);
  assert.deepEqual(
    first.json.people.map(p => p.id),
    plain,
    "the lines keep the page's order"
  );
  const t = await timed(() => post(`${BASE}/people`, body));
  checkSpeed(
    assert,
    `POST people with file links: page 400 of 50, sorted by name [best ${t.best.toFixed(1)}, worst ${t.worst.toFixed(1)}]`,
    t.p19,
    120
  );

  const spy: import("../db/database.ts").Database = {
    ...db,
    query: (q, p) => db.query(q, p),
    transaction: fn => db.transaction(fn)
  };
  const seen: [string, unknown[] | undefined][] = [];
  spy.query = (q, p) => {
    seen.push([String(q), p]);
    return db.query(q, p);
  };
  await ensureState(spy);
  await readPeople(spy, parsePeople(body));
  const found = seen.find(([q]) => q.includes("linkedin_file"));
  assert.ok(found);
  const [text, params] = found;
  const plan = (await db.query(`explain (analyze, verbose, costs off, timing off, summary off) ${text}`, params)).rows
    .map(r => Object.values(r)[0])
    .join("\n");
  const sub = plan.slice(plan.indexOf("SubPlan"));
  assert.match(
    sub,
    /Index Scan using app_state_pkey on public\.app_state lf \(actual rows=\d+ loops=50\)/,
    `the link is read by its key for the 50 lines answered, never a scan:\n${plan}`
  );
  assert.ok(!/Seq Scan on public\.app_state/.test(plan), `a scan of app_state:\n${plan}`);
});

test("K1 a dry run on a database without app_state never throws: it answers the same shapes as a real save, and makes no table", async () => {
  const other = createDatabase({
    connectionString: `postgres://${TEST_HOST}/${scratch.name}`,
    applicationName: "person-linkedin-k1"
  });
  try {
    await db.query("drop table app_state");
    const dry = (person, extra = {}) =>
      PL.savePersonLinkedin(
        other,
        { person, url: FILE_B, from: FILE, name: "cv_invented.pdf", at: DAY, ...extra },
        { dry: true }
      );
    assert.deepEqual(await dry("candidate:8302"), { ok: true, stored: true }, "a person of the copy: as a first save");
    assert.deepEqual(await dry("candidate:999999"), { ok: false, reason: "no-person" }, "a person not in the copy");
    assert.deepEqual(await dry("candidate:8305"), { ok: false, reason: "no-person" }, "a removed person");
    assert.deepEqual(await dry("candidate:8302", { url: "https://www.linkedin.com/in/tw" }), {
      ok: false,
      reason: "url"
    });
    assert.deepEqual(await dry("candidate:8302", { at: "2026-02-31" }), { ok: false, reason: "at" });
    assert.equal((await db.query("select to_regclass('app_state') as t")).rows[0].t, null, "a dry run makes no table");
  } finally {
    await other.close();
    await db.query(STATE_SQL);
  }
});

test("K2 an impossible day is refused with reason at, dry or not; a real day (29 February of a leap year included) is kept as given", async () => {
  for (const at of ["2026-02-31", "2026-04-31", "2026-02-29", "2026-06-31", "2026-13-01", "2026-00-10", "2026-12-00"]) {
    assert.deepEqual(await save("candidate:8302", FILE_B, { at }), { ok: false, reason: "at" }, at);
    assert.deepEqual(
      await PL.savePersonLinkedin(
        db,
        { person: "candidate:8302", url: FILE_B, from: FILE, name: "cv.pdf", at },
        { dry: true }
      ),
      { ok: false, reason: "at" },
      `${at} (dry)`
    );
  }
  assert.deepEqual(await linkRows(), [], "nothing kept");
  assert.deepEqual(await save("candidate:8302", FILE_B, { at: "2028-02-29" }), { ok: true, stored: true });
  assert.equal(JSON.parse((await linkRows())[0].v).at, "2028-02-29");
  assert.deepEqual(await save("candidate:8301", FILE_A, { at: "2026-04-30" }), { ok: true, stored: true });
});
