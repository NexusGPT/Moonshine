// saveClientLogo and its refusals; GET /api/v3/copy/logo and /copy/logos/kept through the real router over HTTP; the loader script.
// Invented clients and names only; every picture is a few bytes with a true header, made here. A scratch database made and dropped by the
// test (tests/scratch-db.ts); nothing reaches a network but the local Postgres.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "../files/scratch-db.ts";
import { ensureCrmCopy, STATE_SQL } from "../crm-copy/schema.ts";
import { createAppRouter } from "../router.ts";
import * as CL from "./client-logos.ts";
import { loadClientLogos } from "../../../scripts/load-client-logos.ts";
import { portOf } from "../../port-of.ts";
const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, "../../..");
const LOADER = path.join(REPO, "scripts/load-client-logos.ts");
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-logos" };
const SIGNED_OUT: { [name: string]: string }[] = [{}, { "x-vibe-auth-via": "session" }];
const DAY = "2026-12-06";
const cap = captureConsole();
const savedMode = process.env.CRM_MODE;
let scratch, db, server, base, root, tmp, shape0;

/* ---- tiny invented pictures, each with a true header ---- */
const u16be = n => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
};
const u16le = n => {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
};
const u32be = n => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
const u32le = n => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
const u24le = n => Buffer.from([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff]);
const A = s => Buffer.from(s, "latin1");
const PIC = {
  png: (w, tail = 0) =>
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      u32be(13),
      A("IHDR"),
      u32be(w),
      u32be(w),
      Buffer.from([8, 6, 0, 0, 0]),
      u32be(0x1234),
      Buffer.alloc(tail)
    ]),
  gif: w => Buffer.concat([A("GIF89a"), u16le(w), u16le(w), Buffer.from([0, 0, 0])]),
  jpg: w =>
    Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      u16be(16),
      A("JFIF\0"),
      Buffer.from([1, 1, 0, 0, 1, 0, 1, 0, 0]),
      Buffer.from([0xff, 0xc0]),
      u16be(17),
      Buffer.from([8]),
      u16be(w),
      u16be(w),
      Buffer.from([3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])
    ]),
  webpX: w =>
    Buffer.concat([A("RIFF"), u32le(22), A("WEBP"), A("VP8X"), u32le(10), Buffer.alloc(4), u24le(w - 1), u24le(w - 1)]),
  webpL: w =>
    Buffer.concat([
      A("RIFF"),
      u32le(20),
      A("WEBP"),
      A("VP8L"),
      u32le(5),
      Buffer.from([0x2f, (w - 1) & 0xff, ((w - 1) >> 8) & 0x3f, 0, 0]),
      Buffer.alloc(5)
    ]),
  webp8: w =>
    Buffer.concat([
      A("RIFF"),
      u32le(22),
      A("WEBP"),
      A("VP8 "),
      u32le(10),
      Buffer.from([0, 0, 0, 0x9d, 0x01, 0x2a]),
      u16le(w),
      u16le(w)
    ]),
  ico: w =>
    Buffer.concat([
      Buffer.from([0, 0, 1, 0]),
      u16le(1),
      Buffer.from([w >= 256 ? 0 : w, w >= 256 ? 0 : w, 0, 0]),
      u16le(1),
      u16le(32),
      u32le(40),
      u32le(22)
    ])
};
const typeOf = k => (k.startsWith("webp") ? "webp" : k);

/* ---- the database and the router ---- */
async function addClients(rows) {
  for (const [id, name, removed] of rows)
    await db.query("insert into crm_company (crm_id, name, name_search, removed_at) values ($1, $2, lower($2), $3)", [
      id,
      name,
      removed ? "2026-12-01T00:00:00Z" : null
    ]);
}
const logoRows = async () =>
  (
    await db.query(
      "select key, value, updated_at::text as at, updated_by from app_state where left(key, 12) = 'client-logo.' order by key"
    )
  ).rows;
const schemaShape = async () =>
  (
    await db.query(
      "select table_name, column_name, data_type from information_schema.columns where table_schema = 'public' order by 1, 2"
    )
  ).rows;
const get = async (p: string, headers: { [name: string]: string } = PERSON) => {
  const r = await fetch(base + p, { headers });
  const body = Buffer.from(await r.arrayBuffer());
  const type = r.headers.get("content-type") || "";
  return {
    status: r.status,
    type,
    cache: r.headers.get("cache-control"),
    sql: r.headers.get("x-app-sql"),
    body,
    json: type.startsWith("application/json") ? JSON.parse(body.toString("utf8")) : null
  };
};
const makeState = () =>
  db.query(
    STATE_SQL
  ); /* the schema's own maker runs once per database object: after a drop the test makes the table itself */
const mode = m => {
  if (m === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = m;
};

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await makeState();
  shape0 = await schemaShape(); /* the tables and columns before any save: the copy's eight tables and app_state */
  root = fs.mkdtempSync(path.join(os.tmpdir(), "client-logos-root-"));
  fs.symlinkSync(path.join(here, "../routes/v3/crm-copy.ts"), path.join(root, "crm-copy.ts"));
  const router = await createAppRouter({ db, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "crm-copy.ts loads");
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "client-logos-files-"));
});
after(async () => {
  cap.restore();
  mode(savedMode);
  if (server)
    await new Promise(r => {
      server.closeAllConnections();
      server.close(() => r(undefined));
    });
  for (const d of [root, tmp]) if (d) fs.rmSync(d, { recursive: true, force: true });
  if (scratch) await scratch.drop();
});
beforeEach(async () => {
  mode("real");
  await scratch.empty();
  await makeState();
  await db.query("delete from app_state");
  cap.lines.length = 0;
});

/* ---------------- bar 1: saveClientLogo ---------------- */
test("S1 a picture is kept as ONE row client-logo.<crm id> { t, b, w, via, at }; a second save of another picture replaces it; the same picture again keeps the row", async () => {
  await addClients([["7700123", "Quillon Garrowick Ltd"]]);
  const first = PIC.png(64);
  assert.deepEqual(await CL.saveClientLogo(db, "7700123", { type: "png", bytes: first, via: "page", at: DAY }), {
    ok: true,
    changed: true
  });
  let rows = await logoRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].key, "client-logo.7700123");
  assert.deepEqual(rows[0].value, { t: "png", b: first.toString("base64"), w: 64, via: "page", at: DAY });
  assert.equal(rows[0].updatedBy, "client-logos");
  const second = PIC.gif(48);
  assert.deepEqual(
    await CL.saveClientLogo(db, "7700123", { type: "gif", bytes: second, via: "site", at: "2026-12-07" }),
    { ok: true, changed: true }
  );
  rows = await logoRows();
  assert.equal(rows.length, 1, "one row per client");
  assert.deepEqual(
    rows[0].value,
    { t: "gif", b: second.toString("base64"), w: 48, via: "site", at: "2026-12-07" },
    "the second save replaced the first"
  );
  const same = await CL.saveClientLogo(db, "7700123", { type: "gif", bytes: second, via: "site", at: "2026-12-20" });
  assert.deepEqual(same, { ok: true, changed: false }, "the same picture: nothing to change");
  const after = await logoRows();
  assert.deepEqual(after, rows, "the row is byte-equal, its at and its updated_at kept (its address stays valid)");
});

test("S2 each refusal writes nothing and returns its reason", async () => {
  await addClients([
    ["7700123", "Quillon Garrowick Ltd"],
    ["7700124", "Dramuth Brothers", true]
  ]);
  const ok = { type: "png", bytes: PIC.png(64), via: "page", at: DAY };
  const cases: [string, string | number, { type?: unknown; bytes?: unknown; via?: unknown; at?: unknown }, string][] = [
    ["type bmp", "7700123", { ...ok, type: "bmp" }, "type"],
    ["type svg", "7700123", { ...ok, type: "svg" }, "type"],
    ["type jpeg (the kept name is jpg)", "7700123", { ...ok, type: "jpeg" }, "type"],
    ["no type", "7700123", { ...ok, type: undefined }, "type"],
    ["png bytes as gif", "7700123", { ...ok, type: "gif" }, "signature"],
    ["gif bytes as png", "7700123", { ...ok, bytes: PIC.gif(64) }, "signature"],
    ["jpg bytes as webp", "7700123", { ...ok, type: "webp", bytes: PIC.jpg(64) }, "signature"],
    ["ico bytes as jpg", "7700123", { ...ok, type: "jpg", bytes: PIC.ico(64) }, "signature"],
    [
      "a cursor as ico",
      "7700123",
      { ...ok, type: "ico", bytes: Buffer.concat([Buffer.from([0, 0, 2, 0]), PIC.ico(64).subarray(4)]) },
      "signature"
    ],
    ["not a buffer", "7700123", { ...ok, bytes: "iVBORw0KGgo=" }, "signature"],
    ["60,001 bytes", "7700123", { ...ok, bytes: PIC.png(64, 60001 - PIC.png(64).length) }, "too-big"],
    ["png 31 wide", "7700123", { ...ok, bytes: PIC.png(31) }, "too-narrow"],
    ["gif 16 wide", "7700123", { ...ok, type: "gif", bytes: PIC.gif(16) }, "too-narrow"],
    ["jpg 31 wide", "7700123", { ...ok, type: "jpg", bytes: PIC.jpg(31) }, "too-narrow"],
    ["webp VP8X 31 wide", "7700123", { ...ok, type: "webp", bytes: PIC.webpX(31) }, "too-narrow"],
    ["webp VP8L 20 wide", "7700123", { ...ok, type: "webp", bytes: PIC.webpL(20) }, "too-narrow"],
    ["webp VP8 16 wide", "7700123", { ...ok, type: "webp", bytes: PIC.webp8(16) }, "too-narrow"],
    ["ico 16 wide", "7700123", { ...ok, type: "ico", bytes: PIC.ico(16) }, "too-narrow"],
    ["png header cut", "7700123", { ...ok, bytes: PIC.png(64).subarray(0, 12) }, "no-width"],
    ["jpg with no frame", "7700123", { ...ok, type: "jpg", bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) }, "no-width"],
    ["a client the copy does not hold", "7799999", ok, "no-client"],
    ["a removed client", "7700124", ok, "no-client"],
    ["id company:7700123", "company:7700123", ok, "bad-id"],
    ["id with a dot", "77.1", ok, "bad-id"],
    ["id a number", 7700123, ok, "bad-id"],
    ["via other", "7700123", { ...ok, via: "guess" }, "via"],
    ["at not a day", "7700123", { ...ok, at: "6 Dec" }, "at"]
  ];
  for (const [label, id, pic, reason] of cases) {
    assert.deepEqual(await CL.saveClientLogo(db, id, pic), { ok: false, reason }, label);
    assert.deepEqual(await CL.saveClientLogo(db, id, pic, { dry: true }), { ok: false, reason }, `${label} (dry)`);
  }
  assert.deepEqual(await logoRows(), [], "no row was written");
  assert.deepEqual([...new Set(cases.map(c => c[3]))].sort(), [...CL.REASONS].sort(), "every reason is exercised");
});

test("S3 the width is read from each type's own header; 32 pixels is enough; 60,000 bytes is enough", async () => {
  await addClients([["7700123", "Quillon Garrowick Ltd"]]);
  for (const k of Object.keys(PIC)) {
    for (const w of [32, 33, 200]) assert.equal(CL.widthOf(typeOf(k), PIC[k](w)), w, `${k} ${w}`);
    assert.deepEqual(
      await CL.saveClientLogo(db, "7700123", { type: typeOf(k), bytes: PIC[k](32), via: "site", at: DAY }),
      { ok: true, changed: true },
      `${k} 32 wide is kept`
    );
  }
  assert.equal(CL.widthOf("ico", PIC.ico(256)), 256, "an ico width byte 0 means 256");
  const full = PIC.png(64, 60000 - PIC.png(64).length);
  assert.equal(full.length, 60000);
  assert.deepEqual(await CL.saveClientLogo(db, "7700123", { type: "png", bytes: full, via: "page", at: DAY }), {
    ok: true,
    changed: true
  });
});

/* ---------------- bar 2: the picture route ---------------- */
test("P1 GET /copy/logo?client=company:<n> answers the picture, its type and the long cache line, in ONE statement", async () => {
  await addClients([
    ["7700123", "Quillon Garrowick Ltd"],
    ["7700125", "Tenfolk Works"]
  ]);
  const png = PIC.png(64),
    jpg = PIC.jpg(40);
  await CL.saveClientLogo(db, "7700123", { type: "png", bytes: png, via: "page", at: DAY });
  await CL.saveClientLogo(db, "7700125", { type: "jpg", bytes: jpg, via: "site", at: DAY });
  const served: [string, Buffer, string][] = [
    ["7700123", png, "image/png"],
    ["7700125", jpg, "image/jpeg"]
  ];
  for (const [id, bytes, type] of served) {
    const r = await get(`/api/v3/copy/logo?client=company:${id}`);
    assert.equal(r.status, 200);
    assert.equal(r.type, type);
    assert.equal(r.cache, "private, max-age=2592000, immutable");
    assert.ok(r.body.equals(bytes), "the same bytes");
    assert.equal(r.sql, "1", "ONE statement");
  }
  const app = await get("/api/v3/copy/logo?client=company:7700123", { "x-vibe-auth-via": "app-token" });
  assert.equal(app.status, 200, "the app's own token reads, as on the other copy routes");
});

test("P2 none kept: 404 { error: { code: not-found } } in ONE statement; a malformed id: 400 with no statement; no table: 404; callers as the other copy routes; sample mode: 404 with no statement", async () => {
  await addClients([["7700123", "Quillon Garrowick Ltd"]]);
  const none = await get("/api/v3/copy/logo?client=company:7700123");
  assert.equal(none.status, 404);
  assert.equal(none.json.error.code, "not-found");
  assert.equal(typeof none.json.error.message, "string");
  assert.equal(none.sql, "1");
  const named = await get("/api/v3/copy/logo?client=company:001INVENTED0000001");
  assert.deepEqual([named.status, named.sql], [404, "1"], "an id with letters is looked up");
  for (const q of [
    "client=7700123",
    "client=company:x.y",
    "client=company:",
    `client=company:${"1".repeat(41)}`,
    "client=",
    "",
    "client=candidate:7700123"
  ]) {
    const r = await get(`/api/v3/copy/logo?${q}`);
    assert.deepEqual([r.status, r.json.error.code, r.json.error.field, r.sql], [400, "invalid", "client", "0"], q);
  }
  for (const h of SIGNED_OUT) assert.equal((await get("/api/v3/copy/logo?client=company:7700123", h)).status, 401);
  await db.query("drop table app_state");
  try {
    const r = await get("/api/v3/copy/logo?client=company:7700123");
    assert.deepEqual([r.status, r.json.error.code], [404, "not-found"], "no table yet: not found");
    assert.equal((await db.query("select to_regclass('app_state') as t")).rows[0].t, null, "no table made");
  } finally {
    await makeState();
  }
  mode(undefined);
  await CL.saveClientLogo(db, "7700123", { type: "png", bytes: PIC.png(64), via: "page", at: DAY });
  const s = await get("/api/v3/copy/logo?client=company:7700123");
  /* The agreement, point 3: the copy is read whatever CRM_MODE says. Before, with no CRM setting: 404 with no query. Now as in real mode: the kept picture, ONE statement. */
  assert.deepEqual([s.status, s.sql], [200, "1"], "no CRM setting: the kept logo as in real mode");
});

/* ---------------- bar 3: the kept list ---------------- */
test("K1 GET /copy/logos/kept: [[clientId, at, name]] for each client not removed with a kept picture, in ONE statement; [] without a table; sample mode", async () => {
  await addClients([
    ["7700123", "Quillon Garrowick Ltd"],
    ["7700125", "Tenfolk Works"],
    ["9", "Dramuth Brothers"],
    ["7700124", "Removed Firm", true],
    ["7700126", "No Logo Firm"]
  ]);
  for (const id of ["7700123", "7700125", "9"])
    await CL.saveClientLogo(db, id, {
      type: "png",
      bytes: PIC.png(64),
      via: "page",
      at: id === "9" ? "2026-12-07" : DAY
    });
  await db.query(
    "insert into app_state (key, value) values ('client-logo.7700124', $1::jsonb), ('client-logo.7799999', $1::jsonb)",
    [JSON.stringify({ t: "png", b: "", w: 64, via: "page", at: DAY })]
  ); /* a client removed after its save, and one the copy no longer holds */
  const r = await get("/api/v3/copy/logos/kept");
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, {
    mode: "real",
    available: true,
    kept: [
      ["company:9", "2026-12-07", "Dramuth Brothers"],
      ["company:7700123", DAY, "Quillon Garrowick Ltd"],
      ["company:7700125", DAY, "Tenfolk Works"]
    ]
  });
  assert.equal(r.sql, "1", "ONE statement");
  assert.equal((await get("/api/v3/copy/logos/kept", { "x-vibe-auth-via": "app-token" })).status, 200);
  for (const h of SIGNED_OUT) assert.equal((await get("/api/v3/copy/logos/kept", h)).status, 401);
  await db.query("drop table app_state");
  try {
    const n = await get("/api/v3/copy/logos/kept");
    assert.deepEqual([n.status, n.json], [200, { mode: "real", available: true, kept: [] }], "no table: kept []");
    assert.equal((await db.query("select to_regclass('app_state') as t")).rows[0].t, null, "no table made");
  } finally {
    await makeState();
  }
  mode(undefined);
  const s = await get("/api/v3/copy/logos/kept");
  /* The agreement, point 3: the copy is read whatever CRM_MODE says. Before, with no CRM setting: available false, [] and no query. Now as in real mode: available, ONE statement. */
  assert.deepEqual(
    [s.status, s.json.available, s.sql],
    [200, true, "1"],
    "no CRM setting: the kept list as in real mode"
  );
});

/* ---------------- bar 5: the loader ---------------- */
function folderWith(files: { [name: string]: Buffer }) {
  const d = fs.mkdtempSync(path.join(tmp, "pics-"));
  for (const [name, bytes] of Object.entries(files)) fs.writeFileSync(path.join(d, name), bytes);
  return d;
}
const RESULTS = [
  { id: "7700123", via: "page", ext: "png" },
  { id: "7700125", via: "site", ext: "jpeg" },
  { id: 9, via: "page", ext: "webp" },
  { id: "7700126", via: "none", ext: null },
  { id: "7700127", via: "failed" },
  { id: "7700128", via: "page", ext: "png" } /* no file */,
  { id: "7700129", via: "site", ext: "png" } /* 16 wide */,
  { id: "7700124", via: "page", ext: "png" } /* a removed client */,
  { id: "../7700123", via: "page", ext: "png" },
  { id: "7700123", via: "page", ext: "../png" } /* never another file */,
  { id: "7700130", via: "page", ext: "bmp" }
];
const RESULTS_TEXT = RESULTS.map(l => JSON.stringify(l)).join("\n") + "\nnot json\n\n";
const FILES = {
  "7700123.png": PIC.png(64),
  "7700125.jpeg": PIC.jpg(48),
  "9.webp": PIC.webpX(40),
  "7700129.png": PIC.png(16),
  "7700124.png": PIC.png(64),
  "7700130.bmp": A("BM....")
};
const WANT = {
  lines: 12,
  skipped: 1,
  none: 1,
  "bad-line": 3,
  "no-file": 1,
  kept: 3,
  same: 0,
  "refused.bad-id": 0,
  "refused.type": 1,
  "refused.via": 0,
  "refused.at": 0,
  "refused.too-big": 0,
  "refused.signature": 0,
  "refused.no-width": 0,
  "refused.too-narrow": 1,
  "refused.no-client": 1
};
const LOADER_CLIENTS = [
  ["7700123", "Quillon Garrowick Ltd"],
  ["7700125", "Tenfolk Works"],
  ["9", "Dramuth Brothers"],
  ["7700124", "Removed Firm", true],
  ["7700126", "No Logo Firm"],
  ["7700128", "Lost File Firm"],
  ["7700129", "Tiny Icon Firm"],
  ["7700130", "Bitmap Firm"]
];

test("L1 the loader keeps each found picture through saveClientLogo, counts every other line by reason, and a second run gives the same rows", async () => {
  await addClients(LOADER_CLIENTS);
  const folder = folderWith(FILES);
  assert.deepEqual(await loadClientLogos({ db, folder, results: RESULTS_TEXT, today: DAY }), WANT);
  const rows = await logoRows();
  assert.deepEqual(
    rows.map(r => [r.key, r.value.t, r.value.w, r.value.via, r.value.at]),
    [
      ["client-logo.7700123", "png", 64, "page", DAY],
      ["client-logo.7700125", "jpg", 48, "site", DAY],
      ["client-logo.9", "webp", 40, "page", DAY]
    ]
  );
  const again = await loadClientLogos({ db, folder, results: RESULTS_TEXT, today: "2026-12-08" });
  assert.deepEqual(again, { ...WANT, kept: 0, same: 3 }, "the second run, two days later: nothing changes");
  assert.deepEqual(await logoRows(), rows, "the same rows, byte for byte (value, at, updated_at)");
});

test("L1b a picture read from renidly's company record is kept: via \"renidly\" in saveClientLogo and in the loader's results file", async () => {
  await addClients([
    ["7700131", "Invented Vendor Logo Firm"],
    ["7700132", "Invented Vendor Logo Firm Two"]
  ]);
  assert.deepEqual(
    await CL.saveClientLogo(db, "7700131", { type: "jpg", bytes: PIC.jpg(48), via: "renidly", at: DAY }),
    { ok: true, changed: true }
  );
  const folder = folderWith({ "7700132.jpg": PIC.jpg(64) });
  const got = await loadClientLogos({
    db,
    folder,
    results: JSON.stringify({ id: "7700132", via: "renidly", ext: "jpg" }) + "\n",
    today: DAY
  });
  assert.equal(got.kept, 1, "the loader keeps a renidly line");
  assert.equal(got.skipped, 0, "it is not skipped");
  const rows = (await logoRows()).filter(r => /770013[12]$/.test(r.key));
  assert.deepEqual(
    rows.map(r => [r.key, r.value.t, r.value.w, r.value.via]),
    [
      ["client-logo.7700131", "jpg", 48, "renidly"],
      ["client-logo.7700132", "jpg", 64, "renidly"]
    ]
  );
});

test("L2 --dry runs every check and writes nothing; the command line prints ONE line of counts, never a name, an id, a path or bytes", async () => {
  await addClients(LOADER_CLIENTS);
  const folder = folderWith(FILES);
  const resultsFile = path.join(folder, "results.jsonl");
  fs.writeFileSync(resultsFile, RESULTS_TEXT);
  const dry = await loadClientLogos({ db, folder, results: RESULTS_TEXT, dry: true, today: DAY });
  assert.deepEqual(dry, { ...WANT, kept: 3 }, "dry: the same counts as a real run");
  assert.deepEqual(await logoRows(), []);
  const env = { ...process.env, DATABASE_URL: scratch.url };
  const d = spawnSync(process.execPath, [LOADER, folder, resultsFile, "--dry"], { env, encoding: "utf8" });
  assert.equal(d.status, 0, d.stderr);
  assert.deepEqual(await logoRows(), [], "the command line with --dry wrote nothing");
  const r = spawnSync(process.execPath, [LOADER, folder, resultsFile], { env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal((await logoRows()).length, 3);
  const runs: [import("node:child_process").SpawnSyncReturns<string>, boolean][] = [
    [d, true],
    [r, false]
  ];
  for (const [out, dryRun] of runs) {
    const lines = out.stdout.split("\n").filter(Boolean);
    assert.equal(lines.length, 1, out.stdout);
    assert.match(lines[0], /^\[load-client-logos\]( [a-z.-]+=\d+)+$/, "counts only");
    assert.equal(lines[0].includes("dry=1"), dryRun);
    assert.ok(lines[0].includes(" kept=3 "), lines[0]);
    assert.equal(out.stderr, "");
    const all = out.stdout + out.stderr;
    for (const bad of ["770012", "Quillon", "Tenfolk", "Dramuth", folder, "iVBOR"])
      assert.ok(!all.includes(bad), `"${bad}" is printed`);
  }
  const usage = spawnSync(process.execPath, [LOADER, folder], { env, encoding: "utf8" });
  assert.equal(usage.status, 2);
  const noDb = spawnSync(process.execPath, [LOADER, folder, resultsFile], {
    env: { ...env, DATABASE_URL: "" },
    encoding: "utf8"
  });
  assert.equal(noDb.status, 2);
});

test("L3 the loader writes the none mark of each none line (earlier-search, today), only for a held client; --dry counts it and writes nothing", async () => {
  const { NONE_PREFIX } = await import("./logo-find.ts");
  await addClients(LOADER_CLIENTS);
  const marks = async () =>
    (await db.query("select key, value from app_state where left(key, length($1)) = $1 order by key", [NONE_PREFIX]))
      .rows;
  const text =
    RESULTS_TEXT +
    JSON.stringify({ id: "7799991", via: "none" }) +
    "\n" +
    JSON.stringify({ id: "7700124", via: "none" }) +
    "\n";
  const dry = await loadClientLogos({ db, folder: folderWith(FILES), results: text, dry: true, today: DAY });
  assert.deepEqual(
    [dry.none, dry["refused.no-client"]],
    [1, 3],
    "dry: the none line of a held client counted; an unknown and a removed one refused"
  );
  assert.deepEqual(await marks(), [], "dry writes no mark");
  const real = await loadClientLogos({ db, folder: folderWith(FILES), results: text, today: DAY });
  assert.deepEqual([real.none, real["refused.no-client"]], [1, 3]);
  assert.deepEqual(await marks(), [
    { key: NONE_PREFIX + "7700126", value: { r: "none", why: "earlier-search", at: DAY } }
  ]);
});

/* ---------------- bars 6 and 7: no table or column; no name, id or bytes in a log line ---------------- */
test("N1 saving, loading and both routes add no table and no column (compared with the shape before the first test)", async () => {
  assert.deepEqual(await schemaShape(), shape0, "no earlier test added a table or a column");
  await addClients(LOADER_CLIENTS);
  await loadClientLogos({ db, folder: folderWith(FILES), results: RESULTS_TEXT, today: DAY });
  await CL.saveClientLogo(db, "7700123", { type: "gif", bytes: PIC.gif(64), via: "site", at: DAY });
  await get("/api/v3/copy/logo?client=company:7700123");
  await get("/api/v3/copy/logos/kept");
  assert.deepEqual(await schemaShape(), shape0);
});

test("N2 no log line holds a client's name, an id or picture bytes; the route lines are a route, a code and numbers", async () => {
  await addClients(LOADER_CLIENTS);
  const pic = PIC.png(64, 40);
  await CL.saveClientLogo(db, "7700123", { type: "png", bytes: pic, via: "page", at: DAY });
  await loadClientLogos({ db, folder: folderWith(FILES), results: RESULTS_TEXT, today: DAY });
  for (const q of ["client=company:7700123", "client=company:7700126", "client=company:x", "client=7700125"])
    await get(`/api/v3/copy/logo?${q}`);
  await get("/api/v3/copy/logos/kept");
  const mine = cap.lines.filter(l => l.startsWith("[client-logos]"));
  assert.ok(mine.length >= 5, `${mine.length} route lines`);
  for (const l of mine) assert.match(l, /^\[client-logos\] (logo|kept): [a-z-]+( [a-zA-Z]+=\d+)*$/);
  const text = cap.lines.join("\n");
  for (const bad of [
    "Quillon",
    "Garrowick",
    "Tenfolk",
    "Dramuth",
    "7700123",
    "7700125",
    "7700126",
    pic.toString("base64").slice(0, 16),
    pic.toString("latin1").slice(16, 24)
  ])
    assert.ok(!text.includes(bad), `"${bad}" is in a log line`);
});

test("N3 client-logos.ts reaches no network: it imports only the statement counter and the id rules", () => {
  const src = fs.readFileSync(path.join(here, "client-logos.ts"), "utf8");
  assert.deepEqual(
    [...src.matchAll(/^\s*import\b(?! type\b)[^;]*?from\s+["']([^"']+)["']/gm)].map(m => m[1]),
    ["../db/sql-log.ts", "../crm-copy/record-ids.ts"]
  );
  assert.ok(!/\bfetch\s*\(|node:https?|node:net|node:dns|XMLHttpRequest|WebSocket/.test(src));
  const loader = fs.readFileSync(LOADER, "utf8");
  assert.ok(
    !/\bfetch\s*\(|node:https?|node:net|node:dns|XMLHttpRequest|WebSocket/.test(loader),
    "the loader calls no network but its database"
  );
});
