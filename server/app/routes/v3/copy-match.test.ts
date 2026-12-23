// node --test server/app/routes/v3/copy-match.test.ts : POST /api/v3/copy/match on a scratch database of invented people
// (app_match_scratch_<pid>, made from MATCH_ADMIN_URL's server, default postgres://app@127.0.0.1:54329/postgres, and dropped at the end).
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { createDatabase } from "../../db/index.ts";
import { ensureCrmCopy, ensureState } from "../../crm-copy/schema.ts";
import { ApiError } from "../../router.ts";
import type { Ctx } from "../../router.ts";
import type { Database } from "../../db/database.ts";
import { routes, RETRY_MS, TOO_LITTLE_MEMORY } from "./copy-match.ts";
import { indexFor, forgetIndex, buildMatchIndex, useGuard } from "../../match/store.ts";

const ADMIN =
  process.env.MATCH_ADMIN_URL ??
  (process.env.DATABASE_URL || "postgres://app@127.0.0.1:54329/app_test").replace(/\/[^/]*$/, "/postgres");
const NAME = `app_match_scratch_${process.pid}`;
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" };
let db: Database, raw: Database | undefined;
const statements: string[] = [];

/** The answer as the page reads it (JSON). */
const call = async (body: unknown, headers: { [name: string]: string } = PERSON) => {
  const req = Object.assign(new IncomingMessage(new Socket()), { method: "POST", headers });
  const ctx: Ctx = {
    req,
    url: new URL("http://x/api/v3/copy/match"),
    res: new ServerResponse(req),
    requestId: "t",
    twin: false,
    params: {},
    query: new URLSearchParams(""),
    db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  return JSON.parse(JSON.stringify(await routes[0].handler(ctx)));
};
const refused = async fn => {
  try {
    await fn();
  } catch (e) {
    return e instanceof ApiError ? `${e.code}:${e.field ?? ""}` : "other:" + e.message;
  }
  return "answered";
};
async function ready(body) {
  let a = await call(body);
  const t = Date.now();
  while (a.building && Date.now() - t < 30000) {
    await new Promise(r => setTimeout(r, 50));
    a = await call(body);
  }
  return a;
}

const NEED = {
  title: "Planificateur de chantier",
  text: "Planificateur: Primavera, planning de chantiers.",
  date: "2024-07-20T00:00:00Z",
  companyId: "7",
  spec: { output: { keywords: [{ concept: "Planning", fr: ["planification"], nl: ["planning"], en: ["planner"] }] } },
  limit: 50
};

before(async () => {
  process.env.CRM_MODE = "real";
  const a = new pg.Client({ connectionString: ADMIN });
  await a.connect();
  try {
    await a.query(`create database ${NAME}`);
  } finally {
    await a.end();
  }
  const made = createDatabase({
    connectionString: ADMIN.replace(/\/[^/]*$/, `/${NAME}`),
    applicationName: "copy-match-test"
  });
  raw = made;
  await ensureCrmCopy(made);
  await ensureState(made);
  const P = [
    ["candidate", "1", "Planificateur de chantier", "Primavera", null, false],
    ["candidate", "2", "Boulanger", "pain", null, false],
    ["resource", "3", "Project planner", "planning", null, false],
    ["candidate", "4", "Planificateur", "planning", "2024-01-01", false],
    ["candidate", "5", "Planificateur senior", "Primavera, planning", null, true],
    ["candidate", "6", "Projectleider", "planning", null, false]
  ];
  for (const [kind, n, title, skills, removed, dnc] of P)
    await made.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, title, skills, removed_at, do_not_contact, crm_created_at, name_search) values ($1, $2, $3, 'Invented', $4, $5, $6, $7, $8, '2022-01-01', 'invented')",
      [`${kind}:${n}`, kind, n, `Person${n}`, title, skills, removed, dnc]
    );
  // a shown CV for candidate:6 (its list, its file record and the CV record name it); a hidden CV for candidate:2 (the file record says hold)
  const st = (k, v) => made.query("insert into app_state (key, value) values ($1, $2)", [k, JSON.stringify(v)]);
  await st("@server/person-cvs.candidate:6", { files: ["aaaaaaaaaaaaaaaa"] });
  await st("@server/person-file.aaaaaaaaaaaaaaaa", { person: "candidate:6", name: "cv.pdf" });
  await st("@server/person-cv.aaaaaaaaaaaaaaaa", {
    person: "candidate:6",
    role: "Planner",
    experiences: [{ role: "Planificateur", org: "Invented works", text: "Primavera" }]
  });
  await st("@server/person-cvs.candidate:2", { files: ["bbbbbbbbbbbbbbbb"] });
  await st("@server/person-file.bbbbbbbbbbbbbbbb", { person: "hold:candidate:2", name: "cv.pdf" });
  await st("@server/person-cv.bbbbbbbbbbbbbbbb", { person: "candidate:2", role: "Planner" });
  await made.query("insert into crm_opportunity (crm_id, title, company_id) values ('90', 'Invented need', '7')");
  await made.query(
    "insert into crm_positioning (crm_id, person_id, opportunity_id, crm_created_at) values ('p1', 'candidate:1', '90', '2024-03-01')"
  );
  await made.query(
    "insert into crm_action (crm_id, about_kind, about_id, action_date) values ('a1', 'candidate', '1', '2024-07-01')"
  );
  await made.query(
    "insert into crm_sync_run (id, kind, state, heartbeat_at) values ('r1', 'first', 'done', '2024-08-01')"
  );
  db = {
    query: <R>(t: string, p?: unknown[]) => {
      statements.push(t);
      return made.query<R>(t, p);
    },
    configured: made.configured,
    transaction: made.transaction,
    close: made.close
  };
});
after(async () => {
  if (raw) await raw.close();
  const a = new pg.Client({ connectionString: ADMIN });
  await a.connect();
  try {
    await a.query(`drop database if exists ${NAME} with (force)`);
  } finally {
    await a.end();
  }
});

test("a caller with no sign-in is refused", async () => {
  assert.equal(await refused(() => call(NEED, {})), "unauthenticated:");
});

/* The page and server agreement, point 3. Before: with no CRM setting { available: false, reason: "...sample mode..." } and no statement.
   Now: the copy is matched as in real mode. */
test("no CRM setting: the match reads the copy as in real mode (never the sample-mode answer)", async () => {
  const real = await call(NEED);
  process.env.CRM_MODE = "";
  try {
    const a = await call(NEED);
    assert.equal(a.mode, "real");
    assert.equal(a.available, true);
    assert.doesNotMatch(JSON.stringify(a), /sample mode/);
    assert.equal(real.mode, "real");
  } finally {
    process.env.CRM_MODE = "real";
  }
});

test("a body that breaks the shape is refused with the field's name", async () => {
  assert.equal(await refused(() => call({ ...NEED, title: "" })), "invalid:title");
  assert.equal(await refused(() => call({ ...NEED, title: "x".repeat(301) })), "invalid:title");
  assert.equal(await refused(() => call({ ...NEED, limit: 0 })), "invalid:limit");
  assert.equal(await refused(() => call({ ...NEED, kind: "employee" })), "invalid:kind");
  assert.equal(await refused(() => call({ ...NEED, date: "not a date" })), "invalid:date");
  assert.equal(await refused(() => call({ ...NEED, withCv: "yes" })), "invalid:withCv");
  assert.equal(
    await refused(() => call({ ...NEED, exceptIds: Array.from({ length: 501 }, (_, k) => `candidate:${k}`) })),
    "invalid:exceptIds"
  );
});

test("the building answer at once, then the ready answer; removed never answered; do not contact answered with its mark", async () => {
  forgetIndex();
  const first = await call(NEED);
  assert.deepEqual(first, { mode: "real", available: true, building: true, retryAfterMs: RETRY_MS });
  const a = await ready(NEED);
  assert.equal(a.building, false);
  assert.equal(a.indexed.people, 5, "the removed person is not indexed");
  assert.equal(a.total, 5);
  const ids = a.people.map(p => p.id);
  assert.ok(!ids.includes("candidate:4"), "removed: never answered");
  assert.equal(
    a.people.find(p => p.id === "candidate:5")?.doNotContact,
    true,
    "do not contact: answered with its mark"
  );
  assert.deepEqual(
    a.people.map(p => p.rank),
    ids.map((_, k) => k + 1)
  );
  for (const p of a.people) {
    assert.ok(Array.isArray(p.reasons) && p.reasons.length <= 3);
    for (const k of ["birthDate", "gender", "age", "photo", "picture"]) assert.ok(!(k in p), k);
  }
  assert.ok(
    statements.every(s => /^\s*(select|with)\b/i.test(s)),
    "every statement is a read"
  );
});

test("withCv keeps only people with a SHOWN CV record; exceptIds leaves people out", async () => {
  const a = await ready({ ...NEED, withCv: true });
  assert.deepEqual(
    a.people.map(p => p.id),
    ["candidate:6"]
  );
  assert.equal(a.people[0].hasCv, true);
  assert.equal(a.indexed.withCv, 1);
  const b = await ready({ ...NEED, exceptIds: ["candidate:1", "candidate:6"] });
  assert.equal(b.total, 3);
  assert.ok(!b.people.some(p => p.id === "candidate:1" || p.id === "candidate:6"));
});

test("two asks at once make one build", async () => {
  forgetIndex();
  let builds = 0;
  const build = (d, o) => {
    builds++;
    return buildMatchIndex(d, { ...o, log: () => {} });
  };
  const [x, y] = await Promise.all([indexFor(db, { build }), indexFor(db, { build })]);
  assert.ok(x.building && y.building);
  assert.equal(builds, 1);
  const z = await indexFor(db, { build, wait: true });
  assert.ok(z.ready);
  assert.equal(builds, 1);
});

test("N1 the default index reads no CV text: only who has a shown CV; withCv still works", async () => {
  forgetIndex();
  const from = statements.length;
  const a = await ready({ ...NEED, withCv: true });
  assert.deepEqual(
    a.people.map(p => p.id),
    ["candidate:6"]
  );
  const mine = statements.slice(from).filter(t => /person-cv\./.test(t));
  assert.equal(mine.length, 1, "one CV statement");
  assert.ok(!/experiences|'role'|degrees|certifications/.test(mine[0]), "it selects no CV text");
  const X = await indexFor(db, { wait: true });
  assert.ok(X.ready);
  assert.equal(
    X.ready.I.F.c.len.reduce((x, y) => x + y, 0),
    0,
    "no CV word in the index"
  );
  assert.deepEqual(X.ready.settings, { cvChars: 0, joinedFields: [] });
});

test("N3 the memory guard refused: the route answers not available with the reason and builds nothing", async () => {
  forgetIndex();
  let built = false;
  useGuard(() => ({ ok: false, rss: 400 * 1048576, gain: 150 * 1048576, limit: 512 * 1048576 }));
  try {
    const from = statements.length,
      a = await call(NEED);
    assert.deepEqual(a, { mode: "real", available: false, reason: TOO_LITTLE_MEMORY });
    built = statements.slice(from).some(t => /from crm_person p where p.removed_at is null/.test(t));
    assert.equal(built, false, "no build statement");
  } finally {
    useGuard(null);
    forgetIndex();
  }
});
