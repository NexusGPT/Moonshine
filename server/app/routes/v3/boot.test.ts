/*
   Real router (this route folder and the settings folder), real HTTP, a scratch database zz_boot_<pid>_<hex> (created, migrated, dropped
   at the end). Invented callers only. Each part is compared with what its own route answers to the same caller, through the same router:
   the state part with GET /api/v3/state, `crm` with GET /api/v3/crm, `signin` with GET /api/screens/signin.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/routes/v3/boot.test.ts */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import type { Rows } from "../../db/database.ts";
import { createDatabase } from "../../db/index.ts";
import { createAppRouter } from "../../router.ts";
import { portOf } from "../../../port-of.ts";
import { LIVE_VAR, liveSends } from "../../../connectors/live-sends.ts";
import { currentConnectors } from "../../../connectors/registry.ts";
import { loadSettings } from "../../../settings/load.ts";
import { forgetDescribed } from "./boot.ts";
import { ADMINS_VAR } from "./connections.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.ts");
const PERSON = {
  "x-vibe-auth-via": "session",
  "x-vibe-user-id": "u-invented-boot",
  "x-vibe-user-email": "ines.vandaal@example.test"
};
let S: Awaited<ReturnType<typeof scratch>>;

async function scratch() {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) throw new Error("DATABASE_URL is not set: postgres://app@127.0.0.1:54329/app_test");
  if (!["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname))
    throw new Error("tests run on the local Postgres only");
  const name = `zz_boot_${process.pid}_${randomBytes(3).toString("hex")}`,
    u = new URL(adminUrl);
  u.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database "${name}"`);
  await admin.end();
  const m = spawnSync(process.execPath, [MIGRATE, "up"], {
    env: { ...process.env, DATABASE_URL: u.toString() },
    encoding: "utf8"
  });
  if (m.status !== 0) throw new Error(`migrations failed: ${m.stderr}`);
  const db = createDatabase({ connectionString: u.toString(), applicationName: "app-boot-test" });
  const router = await createAppRouter({ db, twin: false, roots: [HERE, path.resolve(HERE, "../settings")] });
  const server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  return {
    db,
    router,
    base: `http://127.0.0.1:${portOf(server)}`,
    async drop() {
      await new Promise(r => {
        server.closeAllConnections();
        server.close(r);
      });
      await db.close();
      const a = new pg.Client({ connectionString: adminUrl });
      await a.connect();
      await a.query(`drop database if exists "${name}" with (force)`);
      await a.end();
    }
  };
}
const get = async (p, headers = {}) => {
  const r = await fetch(S.base + p, { headers });
  return { status: r.status, body: await r.json(), sql: r.headers.get("x-app-sql") };
};
/** Records the keys of the app_state rows every statement reads, when `match` takes them, until the caller puts the query back. */
const spyKeys = (match: (key: string) => boolean) => {
  const seen: string[] = [];
  const query = S.db.query;
  S.db.query = async <R>(text: string, params?: unknown[]): Promise<Rows<R>> => {
    const r = await query<R>(text, params);
    for (const row of r.rows)
      if (typeof row === "object" && row !== null && "key" in row && typeof row.key === "string" && match(row.key))
        seen.push(row.key);
    return r;
  };
  return seen;
};
const put = (key, value, q = "") =>
  fetch(`${S.base}/api/v3/state/${key}${q}`, {
    method: "PUT",
    headers: { ...PERSON, "content-type": "application/json" },
    body: JSON.stringify({ value })
  });
const table = async () => (await S.db.query("select to_regclass('app_state') is not null as there")).rows[0].there;
const noAt = b => {
  const o = JSON.parse(JSON.stringify(b));
  delete o.at;
  return o;
}; /* the signin envelope carries the time of the answer */
const stateOf = b => {
  const { crm, signin, status, person, ...rest } = b;
  void crm;
  void signin;
  void status;
  void person;
  return rest;
};

before(async () => {
  delete process.env.CRM_MODE;
  S = await scratch();
  assert.deepEqual(
    S.router.report().failed.filter(f => /boot/.test(f.file)),
    [],
    "boot.ts loads"
  );
});
after(async () => {
  if (S) await S.drop();
});

test("B1 no table app_state: the boot answers no document and creates no table (the state route does create it)", async () => {
  await S.db.query("drop table if exists app_state");
  assert.equal(await table(), false);
  const b = await get("/api/v3/boot", PERSON);
  assert.equal(b.status, 200);
  assert.deepEqual([b.body.status, b.body.docs, b.body.at], [200, {}, {}]);
  assert.equal(await table(), false, "the boot created no table");
  assert.equal((await get("/api/v3/state", PERSON)).status, 200);
  assert.equal(await table(), true, "the state route creates it (the old start paid that statement)");
});

test("B2 a signed-in person: the three parts equal what the three routes answer", async () => {
  assert.equal((await put("data", { v: 1, d: { people: [] } })).status, 200);
  assert.equal((await put("x.people-raw.r1", { v: 1, d: { big: true } })).status, 200);
  assert.equal((await put("ui.need", { v: 1, d: { open: 2 } }, "?scope=t1")).status, 200);
  for (const q of ["", "?skip=x.people-raw.,needdoc-f.", "?scope=t1", "?scope=t1&skip=ui."]) {
    const [b, s, m, w] = await Promise.all([
      get("/api/v3/boot" + q, PERSON),
      get("/api/v3/state" + q, PERSON),
      get("/api/v3/crm", PERSON),
      get("/api/screens/signin", PERSON)
    ]);
    assert.equal(b.status, 200, q);
    assert.equal(b.body.status, s.status, `state status ${q}`);
    assert.deepEqual(stateOf(b.body), s.body, `state part ${q}`);
    assert.deepEqual(b.body.crm, { status: m.status, body: m.body }, `crm part ${q}`);
    assert.deepEqual(
      { status: b.body.signin.status, body: noAt(b.body.signin.body) },
      { status: w.status, body: noAt(w.body) },
      `signin part ${q}`
    );
  }
  const b = await get("/api/v3/boot?skip=x.people-raw.", PERSON);
  assert.ok("data" in b.body.docs && !("x.people-raw.r1" in b.body.docs), "skip leaves the prefix out");
  assert.deepEqual(b.body.me, { userId: "u-invented-boot", email: "ines.vandaal@example.test" });
  assert.equal(b.body.person.status, 200, "the person part answers a signed-in person");
  assert.deepEqual(
    Object.keys(b.body.person.body).sort(),
    ["memberId", "name", "role", "team"],
    "the person part holds the member id, the name, the role and the team name"
  );
});

test("B3 who may read: a signed-out caller gets each part's own refusal, never a document", async () => {
  const [b, s, m, w] = await Promise.all([
    get("/api/v3/boot"),
    get("/api/v3/state"),
    get("/api/v3/crm"),
    get("/api/screens/signin")
  ]);
  assert.equal(b.status, 200, "the boot answers; its parts carry the refusals");
  assert.deepEqual([b.body.status, s.status], [401, 401]);
  assert.deepEqual(stateOf(b.body), s.body, "the state part is the state route's refusal");
  assert.ok(!("docs" in b.body) && !("me" in b.body), "no document, no person");
  assert.deepEqual(b.body.crm, { status: m.status, body: m.body });
  assert.equal(m.status, 401);
  assert.deepEqual(
    { status: b.body.signin.status, body: noAt(b.body.signin.body) },
    { status: w.status, body: noAt(w.body) }
  );
  assert.equal(w.status, 200, "signin answers every caller");
});

test("B4 a wrong scope or skip is refused as the state route refuses it", async () => {
  for (const q of ["?scope=BAD!", "?skip=" + "a,".repeat(11) + "a"]) {
    const [b, s] = await Promise.all([get("/api/v3/boot" + q, PERSON), get("/api/v3/state" + q, PERSON)]);
    assert.deepEqual([b.status, b.body], [s.status, s.body], q);
    assert.equal(b.status, 400);
  }
});

/* ---- 6 Dec, lane client-logos-server: the logo loader's rows "client-logo.<id>" (crm-copy/client-logos.ts) never reach a page start ---- */
const LOGO = {
  t: "png",
  b: Buffer.from("invented picture bytes").toString("base64"),
  w: 64,
  via: "page",
  at: "2026-12-06"
};
const logoKeys = b =>
  [...Object.keys(b.docs ?? {}), ...Object.keys(b.at ?? {})].filter(k => k.startsWith("client-logo."));
async function withLogoRows(fn) {
  await S.db.query(
    "create table if not exists app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
  );
  const keys = ["client-logo.7700123", "client-logo.9", "@t9/client-logo.7700125", "@t9/ui.need"];
  for (const k of keys)
    await S.db.query(
      "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'client-logos') on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(k.endsWith("ui.need") ? { v: 1, d: {} } : LOGO)]
    );
  try {
    await fn();
  } finally {
    await S.db.query("delete from app_state where key = any($1::text[])", [keys]);
  }
}

test("B5 the state and boot answers never carry a client-logo key, in any scope and whatever skip says; the statement reads none of their rows", async () => {
  await withLogoRows(async () => {
    const query = S.db.query,
      seen = spyKeys(key => key.includes("client-logo."));
    try {
      for (const q of [
        "",
        "?skip=x.",
        "?skip=client-logo.",
        "?skip=client",
        "?scope=t9",
        "?scope=t9&skip=ui.",
        "?scope=t9&skip=client-logo."
      ]) {
        for (const route of ["/api/v3/state", "/api/v3/boot"]) {
          const r = await get(route + q, PERSON);
          assert.equal(r.status, 200, `${route}${q}`);
          assert.deepEqual(logoKeys(r.body), [], `${route}${q} carries a client-logo key`);
          assert.ok(!JSON.stringify(r.body).includes(LOGO.b), `${route}${q} carries picture bytes`);
        }
      }
      const scoped = await get("/api/v3/state?scope=t9", PERSON);
      assert.ok("ui.need" in scoped.body.docs, "the scope's other documents are still answered");
    } finally {
      S.db.query = query;
    }
    assert.deepEqual(seen, [], "no client-logo row was read by a statement");
  });
});

test("B7 the state and boot answers never carry a none mark of the logo lookup, in any scope and whatever skip says; both routes refuse the scope server (400, field scope); no statement reads a mark", async () => {
  const { NONE_PREFIX } = await import("../../logos/logo-find.ts");
  await S.db.query(
    "create table if not exists app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
  );
  const MARK = { r: "none", why: "no-match", at: "2026-12-06" };
  const keys = [NONE_PREFIX + "7700123", NONE_PREFIX + "9", "@server/ui.other", "@t9/ui.other", "@t9/ui.need"];
  for (const k of keys)
    await S.db.query(
      "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'logo-find') on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(k.includes("ui.") ? { v: 1, d: {} } : MARK)]
    );
  const query = S.db.query,
    seen = spyKeys(key => key.startsWith(NONE_PREFIX));
  try {
    for (const q of [
      "",
      "?skip=x.",
      "?scope=t9",
      "?scope=t9&skip=ui.",
      "?scope=t9&skip=client-logo.",
      "?scope=server",
      "?scope=server&skip=ui.",
      "?scope=server&skip=client-logo."
    ]) {
      for (const route of ["/api/v3/state", "/api/v3/boot"]) {
        const r = await get(route + q, PERSON);
        if (q.startsWith("?scope=server")) {
          assert.deepEqual(
            [r.status, r.body.error && r.body.error.field, r.body.docs],
            [400, "scope", undefined],
            `${route}${q}`
          );
          continue;
        }
        assert.equal(r.status, 200, `${route}${q}`);
        const ks = [...Object.keys(r.body.docs ?? {}), ...Object.keys(r.body.at ?? {})];
        assert.deepEqual(
          ks.filter(k => k.includes("client-logo.") || k.includes(".none.")),
          [],
          `${route}${q} carries a none mark`
        );
        assert.ok(!JSON.stringify(r.body).includes("no-match"), `${route}${q} carries a mark's value`);
      }
    }
    assert.ok(
      "ui.other" in (await get("/api/v3/state?scope=t9", PERSON)).body.docs,
      "another scope's documents are still answered"
    );
    const one = await get(`/api/v3/state/${NONE_PREFIX.slice("@server/".length)}7700123?scope=server`, PERSON);
    assert.equal(one.status, 403, "the one-key read refuses a mark's key (the loader-only check comes first)");
    const other = await get("/api/v3/state/ui.other?scope=server", PERSON);
    assert.deepEqual(
      [other.status, other.body.error.field, other.body.value],
      [400, "scope", undefined],
      "the one-key read refuses the scope server"
    );
    const before = (
      await S.db.query("select value, updated_at::text as at from app_state where key = '@server/ui.other'")
    ).rows[0];
    const w = await fetch(`${S.base}/api/v3/state/ui.other?scope=server`, {
      method: "PUT",
      headers: { ...PERSON, "content-type": "application/json" },
      body: JSON.stringify({ value: { v: 9, d: { written: true } } })
    });
    assert.deepEqual(
      [w.status, (await w.json()).error.field],
      [400, "scope"],
      "a write in the scope server is refused"
    );
    assert.deepEqual(
      (await S.db.query("select value, updated_at::text as at from app_state where key = '@server/ui.other'")).rows[0],
      before,
      "the server's document is unchanged"
    );
  } finally {
    S.db.query = query;
    await S.db.query("delete from app_state where key = any($1::text[])", [keys]);
  }
  assert.deepEqual(seen, [], "no none mark was read by a statement");
});

test("B8 GET /api/v3/boot?scope=server is refused (400 invalid, field scope) before any read: no server document is answered; every other scope and no scope answer as before", async () => {
  await S.db.query(
    "create table if not exists app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
  );
  const RUN = { v: 2, status: "done", criteria: { invented: "boot-r3" } };
  const keys = ["@server/people-run.0000cccc-r3", "@server/similar-run.0000dddd-r3", "@t9/ui.need"];
  for (const k of keys)
    await S.db.query(
      "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'people-run') on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(k.startsWith("@t9") ? { v: 1, d: {} } : RUN)]
    );
  const statements: string[] = [],
    query = S.db.query;
  S.db.query = async <R>(text: string, params?: unknown[]) => {
    if (/app_state/.test(text)) statements.push(text);
    return query<R>(text, params);
  };
  try {
    for (const q of ["?scope=server", "?scope=server&skip=x.", "?skip=ui.&scope=server"]) {
      statements.length = 0;
      const r = await get("/api/v3/boot" + q, PERSON);
      assert.deepEqual(
        [r.status, r.body.error && r.body.error.code, r.body.error && r.body.error.field],
        [400, "invalid", "scope"],
        `${q}: ${JSON.stringify(r.body).slice(0, 300)}`
      );
      assert.ok(!JSON.stringify(r.body).includes("boot-r3"), `${q} answers a server document`);
      assert.deepEqual(statements, [], `${q}: no state statement ran`);
    }
    const t9 = await get("/api/v3/boot?scope=t9", PERSON);
    assert.equal(t9.status, 200);
    assert.deepEqual(Object.keys(t9.body.docs ?? {}), ["ui.need"]);
    const plain = await get("/api/v3/boot", PERSON);
    assert.equal(plain.status, 200);
    assert.ok(!JSON.stringify(plain.body).includes("boot-r3"), "no scope: no server document, as before");
  } finally {
    S.db.query = query;
    await S.db.query("delete from app_state where key = any($1::text[])", [keys]);
  }
});

/* A person's kept files ("@server/person-file.<id>" and its pieces ".p<k>", crm-copy/person-files.ts) never reach a page start. */
test("B9 a person-file key is answered by neither route: no scope and another scope never carry one; the scope server is refused (400 invalid, field scope) on the list, the boot, the one-key read and the write; no statement reads one", async () => {
  await S.db.query(
    "create table if not exists app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
  );
  const FILE = "@server/person-file.0123456789abcdef",
    PIECE = { d: "JVBERi0xLjQKaW52ZW50ZWQ=" };
  const REC = {
    person: "candidate:7101",
    name: "Invented Person CV.pdf",
    type: "pdf",
    size: 17,
    sha: "0".repeat(64),
    at: "2026-12-06",
    pieces: 1
  };
  const rows = [
    [FILE, REC],
    [FILE + ".p0", PIECE],
    ["@t9/ui.need", { v: 1, d: {} }]
  ];
  for (const [k, v] of rows)
    await S.db.query(
      "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'person-files') on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(v)]
    );
  const query = S.db.query,
    seen = spyKeys(key => key.includes("person-file."));
  const carries = body =>
    JSON.stringify(body).includes("person-file.") ||
    JSON.stringify(body).includes("Invented Person CV") ||
    JSON.stringify(body).includes(PIECE.d);
  try {
    for (const q of ["", "?skip=x.", "?skip=person-file.", "?scope=t9", "?scope=t9&skip=ui."]) {
      for (const route of ["/api/v3/state", "/api/v3/boot"]) {
        const r = await get(route + q, PERSON);
        assert.equal(r.status, 200, `${route}${q}`);
        assert.ok(!carries(r.body), `${route}${q} carries a person-file key, record or bytes`);
      }
    }
    assert.ok(
      "ui.need" in (await get("/api/v3/state?scope=t9", PERSON)).body.docs,
      "another scope's documents are still answered"
    );
    const refusedRead = [
      "/api/v3/state?scope=server",
      "/api/v3/boot?scope=server",
      "/api/v3/boot?skip=ui.&scope=server",
      "/api/v3/state/person-file.0123456789abcdef?scope=server",
      "/api/v3/state/person-file.0123456789abcdef.p0?scope=server"
    ];
    for (const p of refusedRead) {
      const r = await get(p, PERSON);
      assert.deepEqual(
        [r.status, r.body.error && r.body.error.code, r.body.error && r.body.error.field],
        [400, "invalid", "scope"],
        p
      );
      assert.ok(!carries(r.body), `${p} carries a person-file record or bytes`);
    }
    for (const p of [
      "/api/v3/state/person-file.0123456789abcdef",
      "/api/v3/state/person-file.0123456789abcdef?scope=t9"
    ]) {
      assert.equal((await get(p, PERSON)).status, 404, `${p}: no such normal or scoped document`);
    }
    const w = await put("person-file.0123456789abcdef", { overwritten: true }, "?scope=server");
    assert.equal(w.status, 400, "a write in the scope server is refused");
  } finally {
    S.db.query = query;
  }
  assert.deepEqual(
    (await S.db.query("select value from app_state where key = $1", [FILE])).rows[0].value,
    REC,
    "the record is unchanged"
  );
  await S.db.query("delete from app_state where key = any($1::text[])", [rows.map(r => r[0])]);
  assert.deepEqual(seen, [], "no person-file row was read by a statement");
});

/* A person's picture ("@server/person-photo.<kind>:<n>" and its bytes ".d", crm-copy/person-photos.ts) never
   reaches a page start; it lives under "@server/", which only the refused scope "server" could reach. */
test("B10 a person-photo key is answered by neither route: no scope and another scope never carry one; the scope server is refused on the list, the boot, the one-key read and the write; no statement reads one", async () => {
  await S.db.query(
    "create table if not exists app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
  );
  const META = "@server/person-photo.candidate:8101",
    BYTES = { d: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB" };
  const REC = { type: "png", size: 24, sha: "7d23964a".padEnd(64, "0"), at: "2026-12-06", from: null };
  const rows = [
    [META, REC],
    [META + ".d", BYTES],
    ["@t9/ui.need", { v: 1, d: {} }]
  ];
  for (const [k, v] of rows)
    await S.db.query(
      "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'person-photos') on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(v)]
    );
  const query = S.db.query,
    seen = spyKeys(key => key.includes("person-photo."));
  const carries = body => {
    const t = JSON.stringify(body);
    return t.includes("person-photo.") || t.includes(BYTES.d) || t.includes(REC.sha);
  };
  try {
    for (const q of ["", "?skip=x.", "?skip=person-photo.", "?scope=t9", "?scope=t9&skip=ui."]) {
      for (const route of ["/api/v3/state", "/api/v3/boot"]) {
        const r = await get(route + q, PERSON);
        assert.equal(r.status, 200, `${route}${q}`);
        assert.ok(!carries(r.body), `${route}${q} carries a person-photo key, record or bytes`);
      }
    }
    for (const p of [
      "/api/v3/state?scope=server",
      "/api/v3/boot?scope=server",
      "/api/v3/state/person-photo.candidate:8101?scope=server",
      "/api/v3/state/person-photo.candidate:8101.d?scope=server"
    ]) {
      const r = await get(p, PERSON);
      assert.ok(r.status === 400 && !carries(r.body), `${p} answered ${r.status}`);
    }
    const w = await put("person-photo.candidate:8101", { overwritten: true }, "?scope=server");
    assert.equal(w.status, 400, "a write in the scope server is refused");
  } finally {
    S.db.query = query;
  }
  assert.deepEqual(
    (await S.db.query("select value from app_state where key = $1", [META])).rows[0].value,
    REC,
    "the record is unchanged"
  );
  await S.db.query("delete from app_state where key = any($1::text[])", [rows.map(r => r[0])]);
  assert.deepEqual(seen, [], "no person-photo row was read by a statement");
});

/* A person's CV records ("@server/person-cv.<fileId>") and their list ("@server/person-cvs.<kind>:<n>",
   crm-copy/person-cv.ts) never reach a page start; they live under "@server/", which only the refused scope "server" could reach. */
test("B11 a person-cv or person-cvs key is answered by neither route: no scope and another scope never carry one; the scope server is refused on the list, the boot, the one-key read and the write; no statement reads one", async () => {
  await S.db.query(
    "create table if not exists app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
  );
  const CVK = "@server/person-cv.aaaaaaaaaaaaaaa1",
    LIST = "@server/person-cvs.candidate:8201";
  const REC = {
    person: "candidate:8201",
    file: "aaaaaaaaaaaaaaa1",
    name: "cv_8201_1.pdf",
    role: "Invented planner",
    experiences: [{ role: "Planner", org: "Quillmoor Systems" }]
  };
  const rows = [
    [CVK, REC],
    [LIST, { files: ["aaaaaaaaaaaaaaa1"], at: "2026-12-06" }],
    ["@t9/ui.need", { v: 1, d: {} }]
  ];
  for (const [k, v] of rows)
    await S.db.query(
      "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'person-cv') on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(v)]
    );
  const query = S.db.query,
    seen = spyKeys(key => key.includes("person-cv"));
  const carries = body => {
    const t = JSON.stringify(body);
    return t.includes("person-cv") || t.includes("Quillmoor") || t.includes("Invented planner");
  };
  try {
    for (const q of ["", "?skip=x.", "?skip=person-cv.", "?scope=t9", "?scope=t9&skip=ui."]) {
      for (const route of ["/api/v3/state", "/api/v3/boot"]) {
        const r = await get(route + q, PERSON);
        assert.equal(r.status, 200, `${route}${q}`);
        assert.ok(!carries(r.body), `${route}${q} carries a person-cv key or record`);
      }
    }
    for (const p of [
      "/api/v3/state?scope=server",
      "/api/v3/boot?scope=server",
      "/api/v3/state/person-cv.aaaaaaaaaaaaaaa1?scope=server",
      "/api/v3/state/person-cvs.candidate:8201?scope=server"
    ]) {
      const r = await get(p, PERSON);
      assert.ok(r.status === 400 && !carries(r.body), `${p} answered ${r.status}`);
    }
    assert.equal(
      (await put("person-cvs.candidate:8201", { files: [] }, "?scope=server")).status,
      400,
      "a write in the scope server is refused"
    );
  } finally {
    S.db.query = query;
  }
  assert.deepEqual(
    (await S.db.query("select value from app_state where key = $1", [CVK])).rows[0].value,
    REC,
    "the record is unchanged"
  );
  await S.db.query("delete from app_state where key = any($1::text[])", [rows.map(r => r[0])]);
  assert.deepEqual(seen, [], "no person-cv row was read by a statement");
});

/* A person's LinkedIn link read from their files ("@server/person-linkedin.<kind>:<n>", crm-copy/person-linkedin.ts)
   never reaches a page start; it lives under "@server/", which only the refused scope "server" could reach. */
test("B12 a person-linkedin key is answered by neither route: no scope and another scope never carry one; the scope server is refused on the list, the boot, the one-key read and the write; no statement reads one", async () => {
  await S.db.query(
    "create table if not exists app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
  );
  const KEY = "@server/person-linkedin.candidate:8301",
    REC = {
      url: "https://www.linkedin.com/in/orsolya-q-from-cv",
      from: "0123456789abcdef",
      name: "cv_invented_8301.pdf",
      at: "2026-12-07"
    };
  const rows = [
    [KEY, REC],
    ["@t9/ui.need", { v: 1, d: {} }]
  ];
  for (const [k, v] of rows)
    await S.db.query(
      "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'person-linkedin') on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(v)]
    );
  const query = S.db.query,
    seen = spyKeys(key => key.includes("person-linkedin."));
  const carries = body => {
    const t = JSON.stringify(body);
    return t.includes("person-linkedin") || t.includes("orsolya-q-from-cv") || t.includes("cv_invented_8301");
  };
  try {
    for (const q of ["", "?skip=x.", "?skip=person-linkedin.", "?scope=t9", "?scope=t9&skip=ui."]) {
      for (const route of ["/api/v3/state", "/api/v3/boot"]) {
        const r = await get(route + q, PERSON);
        assert.equal(r.status, 200, `${route}${q}`);
        assert.ok(!carries(r.body), `${route}${q} carries a person-linkedin key or record`);
      }
    }
    for (const p of [
      "/api/v3/state?scope=server",
      "/api/v3/boot?scope=server",
      "/api/v3/state/person-linkedin.candidate:8301?scope=server"
    ]) {
      const r = await get(p, PERSON);
      assert.ok(r.status === 400 && !carries(r.body), `${p} answered ${r.status}`);
    }
    assert.equal(
      (await put("person-linkedin.candidate:8301", { url: "https://www.linkedin.com/in/overwritten" }, "?scope=server"))
        .status,
      400,
      "a write in the scope server is refused"
    );
  } finally {
    S.db.query = query;
  }
  assert.deepEqual(
    (await S.db.query("select value from app_state where key = $1", [KEY])).rows[0].value,
    REC,
    "the record is unchanged"
  );
  await S.db.query("delete from app_state where key = any($1::text[])", [rows.map(r => r[0])]);
  assert.deepEqual(seen, [], "no person-linkedin row was read by a statement");
});

/* A stored file's text read by the file parser service ("@server/person-file-text.<fileId>",
   crm-copy/person-file-text.ts) never reaches a page start; it lives under "@server/", which only the refused scope "server" could reach. */
test("B13 a person-file-text key is answered by neither route: no scope and another scope never carry one; the scope server is refused on the list, the boot, the one-key read and the write; no statement reads one", async () => {
  await S.db.query(
    "create table if not exists app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by text)"
  );
  const KEY = "@server/person-file-text.0123456789abcdef";
  const REC = {
    file: "0123456789abcdef",
    person: "candidate:8401",
    at: "2026-12-07T10:00:00.000Z",
    format: "pdf",
    characters: 31,
    ocr: false,
    cut: false,
    text: "Invented text of Quillon Varga."
  };
  const rows = [
    [KEY, REC],
    ["@t9/ui.need", { v: 1, d: {} }]
  ];
  for (const [k, v] of rows)
    await S.db.query(
      "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'person-file-text') on conflict (key) do update set value = excluded.value",
      [k, JSON.stringify(v)]
    );
  const query = S.db.query,
    seen = spyKeys(key => key.includes("person-file-text."));
  const carries = body => {
    const t = JSON.stringify(body);
    return t.includes("person-file-text") || t.includes("Quillon Varga") || t.includes("candidate:8401");
  };
  try {
    for (const q of ["", "?skip=x.", "?skip=person-file-text.", "?scope=t9", "?scope=t9&skip=ui."]) {
      for (const route of ["/api/v3/state", "/api/v3/boot"]) {
        const r = await get(route + q, PERSON);
        assert.equal(r.status, 200, `${route}${q}`);
        assert.ok(!carries(r.body), `${route}${q} carries a person-file-text key or record`);
      }
    }
    for (const p of [
      "/api/v3/state?scope=server",
      "/api/v3/boot?scope=server",
      "/api/v3/state/person-file-text.0123456789abcdef?scope=server"
    ]) {
      const r = await get(p, PERSON);
      assert.ok(r.status === 400 && !carries(r.body), `${p} answered ${r.status}`);
    }
    assert.equal(
      (await put("person-file-text.0123456789abcdef", { text: "overwritten" }, "?scope=server")).status,
      400,
      "a write in the scope server is refused"
    );
  } finally {
    S.db.query = query;
  }
  assert.deepEqual(
    (await S.db.query("select value from app_state where key = $1", [KEY])).rows[0].value,
    REC,
    "the record is unchanged"
  );
  await S.db.query("delete from app_state where key = any($1::text[])", [rows.map(r => r[0])]);
  assert.deepEqual(seen, [], "no person-file-text row was read by a statement");
});

test("B6 the state route refuses to read or write a client-logo key (403 forbidden, nothing changes); no route deletes one", async () => {
  await withLogoRows(async () => {
    const before = (
      await S.db.query("select value, updated_at::text as at from app_state where key = 'client-logo.7700123'")
    ).rows[0];
    for (const q of ["", "?scope=t9"]) {
      const one = await get(`/api/v3/state/client-logo.7700123${q}`, PERSON);
      assert.equal(one.status, 403, `GET one${q} answered ${one.status}`);
      assert.deepEqual(
        [one.status, one.body.error.code, one.body.error.field],
        [403, "forbidden", "key"],
        `GET one${q}`
      );
      assert.ok(!JSON.stringify(one.body).includes(LOGO.b));
      for (const body of [
        { value: { t: "png" } },
        { value: { t: "png" }, base: null },
        { value: { t: "png" }, base: before.at }
      ]) {
        const w = await fetch(`${S.base}/api/v3/state/client-logo.7700123${q}`, {
          method: "PUT",
          headers: { ...PERSON, "content-type": "application/json" },
          body: JSON.stringify(body)
        });
        const wb = await w.json();
        assert.deepEqual([w.status, wb.error.code], [403, "forbidden"], `PUT${q} ${JSON.stringify(body)}`);
      }
      const n = await fetch(`${S.base}/api/v3/state/client-logo.12345${q}`, {
        method: "PUT",
        headers: { ...PERSON, "content-type": "application/json" },
        body: JSON.stringify({ value: { t: "png" } })
      });
      assert.equal(n.status, 403, "a new client-logo key is refused too");
      const del = await fetch(`${S.base}/api/v3/state/client-logo.7700123${q}`, { method: "DELETE", headers: PERSON });
      assert.ok(del.status >= 400, `DELETE${q} answered ${del.status}`);
    }
    assert.deepEqual(
      (await S.db.query("select value, updated_at::text as at from app_state where key = 'client-logo.7700123'"))
        .rows[0],
      before,
      "the row is unchanged"
    );
    assert.equal(
      (
        await S.db.query(
          "select count(*)::int as n from app_state where key in ('client-logo.12345', '@t9/client-logo.12345')"
        )
      ).rows[0].n,
      0,
      "no new row"
    );
    assert.equal((await get("/api/v3/state/data", PERSON)).status, 200, "another key is read as before");
  });
});

/* ---- the settings part: words, brand, connector labels, the CRM's views() and the messaging connector's channels(), from the fixture
   settings and the fixture connectors (server/connectors/fixtures/, invented data) ---- */
test("B14 GET /api/v3/boot?with=app answers words.roles, words.stages, brand.name, the connector labels, crm.views and messaging.channels from the settings and the fixture connectors; without with=app the answer has no app part", async () => {
  process.env.MOONSHINE_SETTINGS = "server/connectors/fixtures/settings.yaml";
  const b = await get("/api/v3/boot?with=app", PERSON);
  assert.equal(b.status, 200);
  const app = b.body.app;
  assert.deepEqual(app.words.roles, { recruiter: "Recruiter", lead: "Team lead" });
  assert.deepEqual(app.words.stages, ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]);
  assert.equal(app.brand.name, "Test Agency");
  assert.ok(
    !("chart" in app.brand),
    "no chart colour in the settings: none in the answer, the pages draw their own blue"
  );
  assert.deepEqual(app.connectors.crm, { name: "fixture", label: "Fixture CRM", state: "ready" });
  const { KINDS } = await import("../../../connectors/kinds.ts");
  assert.deepEqual(Object.keys(app.connectors).sort(), [...KINDS].sort());
  assert.deepEqual(app.crm.views, [
    { id: "all-people", label: "All people" },
    { id: "my-people", label: "My people" }
  ]);
  assert.deepEqual(app.messaging.channels, [
    { id: "email", label: "E-mail" },
    { id: "network", label: "Network" }
  ]);
  assert.deepEqual(
    stateOf({ ...b.body, app: undefined }).docs,
    (await get("/api/v3/state", PERSON)).body.docs,
    "the state part is the same as without it"
  );
  assert.ok(!("app" in (await get("/api/v3/boot", PERSON)).body), "no app part without with=app");
  const alone = await get("/api/v3/boot/app");
  assert.equal(alone.status, 200, "the settings part alone answers a signed-out caller");
  /* Before: the same part as with a session, views and channels included (two connector calls for anybody). Now, with no session: the
     settings' words, brand and the connectors' names and labels only, no view and no channel (no connector call); with a session: all. */
  assert.deepEqual(
    app.search,
    { defaultPlace: "", contact: false, feedback: false, typedPlaces: false },
    "no default place in the settings: a search with no place looks everywhere; the fixture people search gives no contact details"
  );
  /* no connectors' names either, nor what is skipped */
  const bare = { words: app.words, brand: app.brand };
  assert.deepEqual(alone.body, bare);
  const noOne = await get("/api/v3/boot?with=app");
  assert.deepEqual(noOne.body.app, bare, "boot?with=app with no session follows the same rule");
  assert.deepEqual((await get("/api/v3/boot/app", PERSON)).body, app, "with a session: the views and the channels too");
});

test("B15 real sending switched on Connections is in the next boot, not a minute later", async () => {
  const { messaging } = await currentConnectors(loadSettings());
  Object.assign(messaging.connector, { live: async () => ({ live: (await liveSends({ db: S.db, env: {} })).on }) });
  forgetDescribed();
  const kept = { admins: process.env[ADMINS_VAR], live: process.env[LIVE_VAR] };
  process.env[ADMINS_VAR] = PERSON["x-vibe-user-id"];
  delete process.env[LIVE_VAR];
  try {
    const live = async () => (await get("/api/v3/boot/app", PERSON)).body.messaging.live;
    assert.equal(await live(), false);
    const r = await fetch(`${S.base}/api/v3/connections/live-sends`, {
      method: "PUT",
      headers: { ...PERSON, "content-type": "application/json" },
      body: JSON.stringify({ on: true })
    });
    assert.equal(r.status, 200, await r.text());
    assert.equal(await live(), true);
  } finally {
    if (kept.admins === undefined) delete process.env[ADMINS_VAR];
    else process.env[ADMINS_VAR] = kept.admins;
    if (kept.live !== undefined) process.env[LIVE_VAR] = kept.live;
  }
});
