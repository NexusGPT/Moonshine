// over HTTP, the matching rule and the loader script. Invented people and invented files only (a few bytes with a true header, made here).
// A scratch database made and dropped by the test (tests/scratch-db.mjs); nothing reaches a network but the local Postgres.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "./scratch-db.mjs";
import { ensureCrmCopy, STATE_SQL } from "../crm-copy/schema.mjs";
import { createAppRouter } from "../router.mjs";
import * as PF from "./person-files.mjs";
import { loadPersonFiles } from "../../../scripts/load-person-files.mjs";
import { portOf } from "../../port-of.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const LOADER = path.resolve(here, "../../../scripts/load-person-files.mjs");
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-files" };
/** @type {{ [name: string]: string }[]} */
const SIGNED_OUT = [{}, { "x-vibe-auth-via": "session" }];
const BASE = "/api/v3/copy";
const cap = captureConsole();
const savedMode = process.env.CRM_MODE;
let scratch, db, server, base, root, tmp;

/* ---- invented people: [id, first, last, removed, emails, linkedin] ---- */
/** @type {[string, string, string, boolean, string[]?, string?][]} */
const PEOPLE = [
  ["candidate:7101", "Élodie", "Marchetti-Vaux", false, ["Elodie.MV@invented.test"]],
  ["candidate:7102", "Tobias", "Quernstrom", false, [], "https://www.linkedin.com/in/tobias-quernstrom-77/"],
  ["candidate:7103", "Sam", "Twinley", false, ["shared.desk@invented.test"]],
  ["resource:7104", "Sam", "Twinley", false, ["shared.desk@invented.test", "sam.tw@invented.test"]],
  ["candidate:7105", "Ines", "Halloran", true, ["ines.h@invented.test"]],
  ["candidate:7106", "Al", "Bo", false, []],
  ["candidate:7107", "Noé", "Lindqvist-Aarde", false, []],
  ["resource:7110", "Oskar", "Brindlemoor", false, ["oskar.b@invented.test"]]
];
const NAMES = [
  "Élodie",
  "Elodie",
  "Marchetti",
  "Vaux",
  "Tobias",
  "Quernstrom",
  "Twinley",
  "Halloran",
  "Lindqvist",
  "Brindlemoor",
  "Nobody",
  "invented.test",
  "tobias-quernstrom"
];
/* ---- invented files, each with a true header ---- */
const FILE = {
  pdf: (n, seed = 1) => Buffer.concat([Buffer.from("%PDF-1.4\n"), randomFill(n, seed), Buffer.from("\n%%EOF\n")]),
  docx: (n, seed = 2) => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), randomFill(n, seed)]),
  doc: (n, seed = 3) =>
    Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), randomFill(n, seed)]),
  pptx: (n, seed = 4) => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), randomFill(n, seed)])
};
/* ---- real tiny files: a one-page PDF with a line of text, a docx and a pptx made with node's zlib ---- */
function realPdf(line) {
  const stream = `BT /F1 12 Tf 72 720 Td (${line.replace(/[\\()]/g, c => "\\" + c)}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  let out = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => {
    offs.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(
    `${out}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
    "latin1"
  );
}
function realOffice(target, part, xml) {
  /* a zip holding one deflated XML part, made with node's zlib (no system tool) */
  const name = Buffer.from(part),
    data = Buffer.from(xml),
    packed = zlib.deflateRawSync(data),
    crc = zlib.crc32(data);
  const head = (sig, size) => {
    const b = Buffer.alloc(size);
    b.writeUInt32LE(sig, 0);
    return b;
  };
  const local = head(0x04034b50, 30);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = head(0x02014b50, 46);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(name.length, 28);
  const cdAt = local.length + name.length + packed.length,
    cdSize = central.length + name.length;
  const end = head(0x06054b50, 22);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(cdSize, 12);
  end.writeUInt32LE(cdAt, 16);
  fs.writeFileSync(target, Buffer.concat([local, name, packed, central, name, end]));
}
function randomFill(n, seed) {
  /* the same bytes for the same seed, so a test can make one file twice */
  const out = Buffer.alloc(n);
  let x = (seed * 2654435761) % 4294967296 || 1;
  for (let i = 0; i < n; i++) {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    out[i] = x & 0xff;
  }
  return out;
}
const sha16 = b => createHash("sha256").update(b).digest("hex").slice(0, 16);

async function addPeople() {
  for (const [id, first, last, removed, emails = [], linkedin = null] of PEOPLE) {
    const [kind, n] = id.split(":");
    await db.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, removed_at, emails, linkedin_url) values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)",
      [id, kind, n, first, last, removed ? "2026-12-01T00:00:00Z" : null, JSON.stringify(emails), linkedin]
    );
  }
}
const fileRows = async () =>
  (
    await db.query(
      "select key, length(value::text) as len from app_state where left(key, 20) = '@server/person-file.' order by key"
    )
  ).rows;
/** @param {string} p @param {{ [name: string]: string }} [headers] */
const get = async (p, headers = PERSON) => {
  const r = await fetch(base + p, { headers });
  const body = Buffer.from(await r.arrayBuffer());
  const type = r.headers.get("content-type") || "";
  return {
    status: r.status,
    type,
    headers: r.headers,
    sql: r.headers.get("x-app-sql"),
    body,
    json: type.startsWith("application/json") ? JSON.parse(body.toString("utf8")) : null
  };
};
const mode = m => {
  if (m === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = m;
};

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await db.query(STATE_SQL);
  root = fs.mkdtempSync(path.join(os.tmpdir(), "person-files-root-"));
  fs.symlinkSync(path.join(here, "../routes/v3/crm-copy.mjs"), path.join(root, "crm-copy.mjs"));
  const router = await createAppRouter({ db, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "crm-copy.mjs loads");
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "person-files-in-"));
});
after(async () => {
  cap.restore();
  mode(savedMode);
  if (server) await new Promise(r => server.close(() => r(undefined)).closeAllConnections());
  for (const d of [root, tmp]) if (d) fs.rmSync(d, { recursive: true, force: true });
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

/* ---------------- A1: a stored file comes back byte for byte ---------------- */
test("A1 a stored file comes back byte for byte through the file route, in pieces under 1 MB when it is over one piece, with its type and name", async () => {
  const big = FILE.pdf(1300000),
    small = FILE.docx(5000),
    old = FILE.doc(3000);
  const name = 'CV Élodie "Marchetti" final.pdf';
  assert.deepEqual(await PF.savePersonFile(db, { person: "candidate:7101", name, bytes: big, at: "2026-11-03" }), {
    ok: true,
    id: sha16(big),
    stored: true
  });
  assert.deepEqual(
    await PF.savePersonFile(db, {
      person: "candidate:7101",
      name: "Notes Elodie.docx",
      bytes: small,
      at: "2026-12-01"
    }),
    { ok: true, id: sha16(small), stored: true }
  );
  assert.deepEqual(
    await PF.savePersonFile(db, { person: "candidate:7102", name: "Quernstrom.DOC", bytes: old, at: "2026-10-01" }),
    { ok: true, id: sha16(old), stored: true }
  );
  const rows = await fileRows();
  const mine = rows.filter(r => r.key.startsWith(`@server/person-file.${sha16(big)}`));
  assert.deepEqual(
    mine.map(r => r.key),
    [`@server/person-file.${sha16(big)}`, ...[0, 1, 2].map(k => `@server/person-file.${sha16(big)}.p${k}`)],
    "the record and 3 pieces"
  );
  for (const r of rows) assert.ok(r.len < 1000000, `${r.key} is ${r.len} characters, over 1 MB`);
  const rec = (await db.query("select value from app_state where key = $1", [`@server/person-file.${sha16(big)}`]))
    .rows[0].value;
  assert.deepEqual(rec, {
    person: "candidate:7101",
    name,
    type: "pdf",
    size: big.length,
    sha: createHash("sha256").update(big).digest("hex"),
    at: "2026-11-03",
    pieces: 3
  });

  const a = await get(`${BASE}/person/file?id=${sha16(big)}`);
  assert.equal(a.status, 200);
  assert.ok(a.body.equals(big), "the bytes come back as stored");
  assert.deepEqual(
    [a.type, a.headers.get("content-length"), a.headers.get("cache-control"), a.sql],
    ["application/pdf", String(big.length), "private, max-age=86400", "1"]
  );
  assert.equal(
    a.headers.get("content-disposition"),
    "inline; filename=\"CV Elodie _Marchetti_ final.pdf\"; filename*=UTF-8''CV%20%C3%89lodie%20%22Marchetti%22%20final.pdf"
  );
  const b = await get(`${BASE}/person/file?id=${sha16(small)}`);
  assert.ok(b.body.equals(small));
  assert.deepEqual(
    [b.type, b.headers.get("content-disposition")],
    [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "inline; filename=\"Notes Elodie.docx\"; filename*=UTF-8''Notes%20Elodie.docx"
    ]
  );
  const c = await get(`${BASE}/person/file?id=${sha16(old)}`);
  assert.deepEqual([c.body.equals(old), c.type], [true, "application/msword"]);

  const none = await get(`${BASE}/person/file?id=0123456789abcdef`);
  assert.deepEqual([none.status, none.json.error.code], [404, "not-found"]);
  for (const bad of ["", "XYZ", "0123456789ABCDEF", "0123456789abcde", `${sha16(big)}.p0`]) {
    const r = await get(`${BASE}/person/file?id=${encodeURIComponent(bad)}`);
    assert.deepEqual(
      [r.status, r.json.error.code, r.json.error.field],
      [400, "invalid", "id"],
      `id ${JSON.stringify(bad)}`
    );
  }
  await db.query("delete from app_state where key = $1", [`@server/person-file.${sha16(big)}.p1`]);
  const broken = await get(`${BASE}/person/file?id=${sha16(big)}`);
  assert.equal(broken.status, 500, "a file missing a piece is never answered half");
});

/* ---------------- A2: the list route ---------------- */
test("A2 the list route answers a person's files newest first, in ONE statement; no file, an unknown person, sample mode: { files: [] }", async () => {
  const f1 = FILE.pdf(2000, 11),
    f2 = FILE.docx(2000, 12),
    f3 = FILE.pdf(900000, 13),
    other = FILE.pdf(2000, 14);
  await PF.savePersonFile(db, { person: "candidate:7101", name: "cv_4410_1.pdf", bytes: f1, at: "2025-03-09" });
  await PF.savePersonFile(db, {
    person: "candidate:7101",
    name: "cf_4410_2.pptx",
    bytes: FILE.pptx(2000, 15),
    at: "2026-12-01"
  });
  await PF.savePersonFile(db, { person: "candidate:7101", name: "notes.docx", bytes: f2, at: "2026-11-03" });
  await PF.savePersonFile(db, { person: "candidate:7101", name: "CV_4410_3.pdf", bytes: f3, at: "2026-11-03" });
  await PF.savePersonFile(db, { person: "resource:7104", name: "Sam.pdf", bytes: other, at: "2026-12-05" });
  const a = await get(`${BASE}/person/files?person=candidate:7101`);
  assert.equal(a.status, 200);
  const p4 = FILE.pptx(2000, 15);
  assert.deepEqual(a.json, {
    files: [
      {
        id: sha16(p4),
        name: "cf_4410_2.pptx",
        type: "pptx",
        size: p4.length,
        at: "2026-12-01",
        label: "Competence file"
      },
      { id: sha16(f3), name: "CV_4410_3.pdf", type: "pdf", size: f3.length, at: "2026-11-03", label: "CV" },
      { id: sha16(f2), name: "notes.docx", type: "docx", size: f2.length, at: "2026-11-03", label: "File" },
      { id: sha16(f1), name: "cv_4410_1.pdf", type: "pdf", size: f1.length, at: "2025-03-09", label: "CV" }
    ]
  });
  assert.equal(
    (await get(`${BASE}/person/file?id=${sha16(p4)}`)).type,
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  );
  assert.equal(a.sql, "1", "one statement");
  for (const p of ["candidate:7102", "candidate:999999", "candidate:7104"]) {
    const r = await get(`${BASE}/person/files?person=${p}`);
    assert.deepEqual([r.status, r.json, r.sql], [200, { files: [] }, "1"], p);
  }
  for (const bad of ["", "7101", "company:1", "candidate:", "candidate:x", "candidate:1;drop"]) {
    const r = await get(`${BASE}/person/files?person=${encodeURIComponent(bad)}`);
    assert.deepEqual(
      [r.status, r.json.error.code, r.json.error.field],
      [400, "invalid", "person"],
      `person ${JSON.stringify(bad)}`
    );
  }
  const realList = (await get(`${BASE}/person/files?person=candidate:7101`)).json;
  mode(undefined);
  /* The agreement, point 3: the copy is read whatever CRM_MODE says. Before, with no CRM setting: { files: [] } and 404. Now as in real mode. */
  assert.deepEqual(
    (await get(`${BASE}/person/files?person=candidate:7101`)).json,
    realList,
    "no CRM setting: the files as in real mode"
  );
  assert.equal(
    (await get(`${BASE}/person/file?id=${sha16(f1)}`)).status,
    200,
    "no CRM setting: the file as in real mode"
  );
});

/* ---------------- A3: the matching rule ---------------- */
const indexOfPeople = () =>
  PF.matchIndex(
    PEOPLE.filter(p => !p[3]).map(([id, firstName, lastName, , emails = [], linkedinUrl = null]) => ({
      id,
      firstName,
      lastName,
      emails,
      linkedinUrl
    }))
  );
test("A3 the matching rule on the file's text: an email of one person; an email of two; a LinkedIn address; a name in the first 60 words; a short name; no text", () => {
  const index = indexOfPeople(),
    filler = n => Array.from({ length: n }, (_, i) => `word${"abcdefghij"[i % 10]}`).join(" ");
  /** @type {[string | null, { person?: string, by?: string, reason?: string }, string][]} */
  const cases = [
    [
      "Consultant profile\nContact: elodie.mv@INVENTED.test, +99 000",
      { person: "candidate:7101", by: "email" },
      "an email of one person (any case)"
    ],
    ["Write to shared.desk@invented.test", { reason: "several" }, "an email of two people"],
    [
      "Write to shared.desk@invented.test or sam.tw@invented.test",
      { reason: "several" },
      "two addresses, two people: never a guess"
    ],
    ["elodie.mv@invented.test and oskar.b@invented.test", { reason: "several" }, "the addresses of two people"],
    [
      "Profile: https://www.linkedin.com/in/Tobias-Quernstrom-77 ",
      { person: "candidate:7102", by: "linkedin" },
      "a LinkedIn address"
    ],
    [
      "shared.desk@invented.test then linkedin.com/in/tobias-quernstrom-77",
      { person: "candidate:7102", by: "linkedin" },
      "the email names two people, the LinkedIn address one"
    ],
    [
      "CURRICULUM VITAE\nMARCHETTI-VAUX Élodie\nProject lead",
      { person: "candidate:7101", by: "name" },
      "a name, last name first, capitals and accents"
    ],
    [
      "Dossier de compétences — Noe Lindqvist Aarde, ingénieure",
      { person: "candidate:7107", by: "name" },
      "a name, accents removed"
    ],
    [`${filler(58)} Tobias Quernstrom`, { person: "candidate:7102", by: "name" }, "a name ending at word 60"],
    [`${filler(59)} Tobias Quernstrom`, { reason: "no-person" }, "a name after word 60 is not read"],
    ["Tobias and later Quernstrom", { reason: "no-person" }, "first and last name not next to each other"],
    ["Sam Twinley, consultant", { reason: "several" }, "a name of two people"],
    ["Al Bo, analyst", { reason: "no-person" }, "a name of fewer than 7 letters is never used"],
    [
      "oskar.b@invented.test — Tobias Quernstrom",
      { person: "resource:7110", by: "email" },
      "the email wins over a name"
    ],
    ["ines.h@invented.test Ines Halloran", { reason: "no-person" }, "a removed person is not in the index"],
    ["", { reason: "no-text" }, "an empty text"],
    ["  \n ", { reason: "no-text" }, "blanks only"],
    [null, { reason: "no-text" }, "no text"]
  ];
  for (const [text, want, why] of cases) assert.deepEqual(PF.matchText(text, index), want, why);
  assert.deepEqual(
    [PF.labelOf("cv_1203_1.pdf"), PF.labelOf("CF_88_2.pptx"), PF.labelOf("other.pdf")],
    ["CV", "Competence file", "File"]
  );
});

/* ---------------- A4: the loader ---------------- */
/* An invented folder and the text of each file (the fake reader): name -> text; undefined: the reader gives nothing. */
const TEXTS = {
  "cv_9001_1.pdf": "CV\nelodie.mv@invented.test" /* matched.email, candidate:7101 */,
  "cv_9002_1.docx": "see linkedin.com/in/tobias-quernstrom-77" /* matched.linkedin, candidate:7102 */,
  "cf_9003_1.pptx": "Competence file Quernstrom Tobias senior" /* matched.name, candidate:7102 */,
  "cv_9004_1.pdf": "Contact oskar.b@invented.test" /* matched.email, resource:7110, kept before the run: already */,
  "cv_9005_1.pdf": "Nobody we know, nobody@invented.test" /* unmatched.no-person */,
  "cv_9006_1.pdf": "Write to shared.desk@invented.test" /* unmatched.several */,
  "cv_9007_1.pdf": undefined /* unmatched.no-text */
};
const BYTES = {
  "cv_9001_1.pdf": FILE.pdf(3000, 41),
  "cv_9002_1.docx": FILE.docx(3000, 42),
  "cf_9003_1.pptx": FILE.pptx(3000, 43),
  "cv_9004_1.pdf": FILE.pdf(3000, 44),
  "cv_9005_1.pdf": FILE.pdf(3000, 45),
  "cv_9006_1.pdf": FILE.pdf(3000, 46),
  "cv_9007_1.pdf": FILE.pdf(3000, 47)
};
function inventFolder() {
  const dir = fs.mkdtempSync(path.join(tmp, "folder-"));
  const put = (rel, bytes, day) => {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, bytes);
    if (day) fs.utimesSync(p, new Date(day), new Date(day));
  };
  for (const [n, b] of Object.entries(BYTES))
    put(n.startsWith("cf_") ? path.join("team", n) : n, b, "2026-11-03T10:00:00Z");
  put("notes.txt", Buffer.from("elodie.mv@invented.test"));
  put("cv_9008_1.pdf", Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(PF.MAX_BYTES - 8)]));
  put(".DS_Store", Buffer.from("x"));
  put("__MACOSX/._cv_9001_1.pdf", Buffer.from("x"));
  return dir;
}
const fakeText = async full => {
  const t = TEXTS[path.basename(full)];
  if (t === undefined && !Object.hasOwn(TEXTS, path.basename(full))) throw new Error("not a file of the test");
  return t ?? null;
};
const sizeOf = (...names) => names.reduce((n, k) => n + BYTES[k].length, 0);
const WANT = {
  files: 9,
  matched: 4,
  "matched.email": 2,
  "matched.linkedin": 1,
  "matched.name": 1,
  stored: 3,
  already: 1,
  "bytes.stored": sizeOf("cv_9001_1.pdf", "cv_9002_1.docx", "cf_9003_1.pptx"),
  "unmatched.no-text": 1,
  "unmatched.no-person": 1,
  "unmatched.several": 1,
  "skipped.type": 1,
  "skipped.too-big": 1,
  "skipped.only": 0,
  "stopped.limit": 0
};
const line = (counts, dry) =>
  `[load-person-files]${dry ? " dry=1" : ""} ${Object.entries(counts)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ")}`;
const keepBefore = () =>
  PF.savePersonFile(db, {
    person: "resource:7110",
    name: "cv_9004_1.pdf",
    bytes: BYTES["cv_9004_1.pdf"],
    at: "2026-11-03"
  });

test("A4 the loader on an invented folder with a fake text reader: the counts, --dry stores nothing, --only, --limit-mb, a second run", async () => {
  const dir = inventFolder();
  await keepBefore();
  const before = await fileRows();
  const dry = await loadPersonFiles({ db, folder: dir, dry: true, textOf: fakeText });
  assert.deepEqual(dry.counts, WANT);
  assert.deepEqual(await fileRows(), before, "--dry stores nothing");
  const only = await loadPersonFiles({
    db,
    folder: dir,
    dry: true,
    textOf: fakeText,
    only: new Set(["candidate:7101", "candidate:9999"])
  });
  assert.deepEqual(
    only.counts,
    { ...WANT, stored: 1, already: 0, "bytes.stored": sizeOf("cv_9001_1.pdf"), "skipped.only": 3 },
    "--only: the other people's files are not stored"
  );
  const limited = await loadPersonFiles({ db, folder: dir, textOf: fakeText, limitBytes: 1, workers: 1 });
  assert.deepEqual(
    [limited.counts.stored, limited.counts["bytes.stored"], limited.counts["stopped.limit"]],
    [1, sizeOf("cv_9001_1.pdf"), 1],
    "--limit-mb: the run stops once the limit is reached"
  );
  assert.ok(limited.counts.files < WANT.files, "no file is read after the stop");
  assert.equal((await fileRows()).length - before.length, 2, "one file stored: its record and its one piece");
  const r = await loadPersonFiles({ db, folder: dir, textOf: fakeText });
  assert.deepEqual(
    r.counts,
    { ...WANT, stored: 2, already: 2, "bytes.stored": sizeOf("cv_9002_1.docx", "cf_9003_1.pptx") },
    "the run after: the file stored by the limited run is already kept"
  );
  assert.deepEqual(r.unmatched, [
    ["no-person", "cv_9005_1.pdf"],
    ["several", "cv_9006_1.pdf"],
    ["no-text", "cv_9007_1.pdf"]
  ]);
  const files = (await get(`${BASE}/person/files?person=candidate:7102`)).json.files;
  assert.deepEqual(
    files.map(f => [f.name, f.type, f.label, f.at]),
    [
      ["cf_9003_1.pptx", "pptx", "Competence file", "2026-11-03"],
      ["cv_9002_1.docx", "docx", "CV", "2026-11-03"]
    ]
  );
  assert.deepEqual(
    (await loadPersonFiles({ db, folder: dir, textOf: fakeText })).counts,
    { ...WANT, stored: 0, already: 4, "bytes.stored": 0 },
    "a third run keeps what is kept"
  );
});

/* The loader reads text with what the repository ships (pdfjs-dist, node's zlib), and the test makes its office files with zlib: no system tool. */
test("A4 the loader as a command, with the readers the repository ships on real tiny files: the printed line, --dry, --unmatched to its file only, --only, --limit-mb, wrong command lines", async () => {
  const dir = fs.mkdtempSync(path.join(tmp, "real-"));
  fs.writeFileSync(path.join(dir, "cv_9101_1.pdf"), realPdf("Curriculum vitae - contact Elodie.MV@invented.test"));
  realOffice(
    path.join(dir, "cv_9102_1.docx"),
    "word/document.xml",
    '<?xml version="1.0"?><w:document xmlns:w="w"><w:body><w:p><w:r><w:t>Profile linkedin.com/in/tobias-</w:t></w:r><w:r><w:t>quernstrom-77</w:t></w:r></w:p></w:body></w:document>'
  );
  realOffice(
    path.join(dir, "cf_9103_1.pptx"),
    "ppt/slides/slide1.xml",
    '<?xml version="1.0"?><p:sld xmlns:p="p" xmlns:a="a"><a:p><a:r><a:t>Competence file</a:t></a:r></a:p><a:p><a:r><a:t>Lindqvist-Aarde No&#233;</a:t></a:r></a:p></p:sld>'
  );
  fs.writeFileSync(path.join(dir, "cv_9104_1.pdf"), realPdf("Nobody Known, analyst"));
  fs.writeFileSync(path.join(dir, "cv_9105_1.pdf"), FILE.pdf(3000, 51)); /* a PDF header and noise: no text */
  const env = { ...process.env, DATABASE_URL: scratch.url };
  const want = {
    files: 5,
    matched: 3,
    "matched.email": 1,
    "matched.linkedin": 1,
    "matched.name": 1,
    stored: 3,
    already: 0,
    "bytes.stored": ["cv_9101_1.pdf", "cv_9102_1.docx", "cf_9103_1.pptx"].reduce(
      (n, f) => n + fs.statSync(path.join(dir, f)).size,
      0
    ),
    "unmatched.no-text": 1,
    "unmatched.no-person": 1,
    "unmatched.several": 0,
    "skipped.type": 0,
    "skipped.too-big": 0,
    "skipped.only": 0,
    "stopped.limit": 0
  };
  const before = await fileRows(),
    unmatchedFile = path.join(tmp, "unmatched.txt"),
    onlyFile = path.join(tmp, "only.txt");
  const d = spawnSync(process.execPath, [LOADER, dir, "--dry"], { env, encoding: "utf8" });
  assert.deepEqual([d.status, d.stdout, d.stderr], [0, line(want, true) + "\n", ""]);
  assert.deepEqual(await fileRows(), before, "--dry stores nothing");
  fs.writeFileSync(onlyFile, "candidate:7107\n\nresource:7110\n");
  const o = spawnSync(
    process.execPath,
    [LOADER, dir, "--only", onlyFile, "--limit-mb", "50", "--unmatched", unmatchedFile],
    { env, encoding: "utf8" }
  );
  assert.deepEqual(
    [o.status, o.stdout, o.stderr],
    [
      0,
      line(
        { ...want, stored: 1, "bytes.stored": fs.statSync(path.join(dir, "cf_9103_1.pptx")).size, "skipped.only": 2 },
        false
      ) + "\n",
      ""
    ]
  );
  assert.equal(fs.readFileSync(unmatchedFile, "utf8"), "no-person\tcv_9104_1.pdf\nno-text\tcv_9105_1.pdf\n");
  const r = spawnSync(process.execPath, [LOADER, dir], { env, encoding: "utf8" });
  assert.deepEqual(
    [r.status, r.stdout, r.stderr],
    [
      0,
      line(
        {
          ...want,
          stored: 2,
          already: 1,
          "bytes.stored": want["bytes.stored"] - fs.statSync(path.join(dir, "cf_9103_1.pptx")).size
        },
        false
      ) + "\n",
      ""
    ]
  );
  for (const out of [d.stdout, o.stdout, r.stdout])
    for (const n of [...NAMES, "cv_", "cf_", ".pdf", "@"]) assert.ok(!out.includes(n), `the output holds "${n}"`);
  assert.deepEqual(
    (await get(`${BASE}/person/files?person=candidate:7101`)).json.files.map(f => [f.name, f.label]),
    [["cv_9101_1.pdf", "CV"]]
  );
  assert.ok(
    (
      await get(`${BASE}/person/file?id=${(await get(`${BASE}/person/files?person=candidate:7107`)).json.files[0].id}`)
    ).body.equals(fs.readFileSync(path.join(dir, "cf_9103_1.pptx")))
  );
  /** @type {[string[], string][]} */
  const refused = [
    [[], "no folder"],
    [[dir, "--unmatched"], "--unmatched with no file"],
    [[dir, "--limit-mb", "0"], "--limit-mb 0"],
    [[dir, "--limit-mb", "x"], "--limit-mb x"],
    [[dir, "--only", path.join(tmp, "missing.txt")], "--only file missing"],
    [[path.join(dir, "missing")], "no such folder"],
    [[dir, "--other"], "an unknown option"]
  ];
  for (const [args, why] of refused) {
    assert.equal(spawnSync(process.execPath, [LOADER, ...args], { env, encoding: "utf8" }).status, 2, why);
  }
  fs.writeFileSync(onlyFile, "candidate:7107\nElodie\n");
  assert.equal(
    spawnSync(process.execPath, [LOADER, dir, "--only", onlyFile], { env, encoding: "utf8" }).status,
    2,
    "--only with a line that is not a person key"
  );
  assert.equal(
    spawnSync(process.execPath, [LOADER, dir], { env: { ...env, DATABASE_URL: "" }, encoding: "utf8" }).status,
    2,
    "no database"
  );
});

/* ---------------- A5: who may call ---------------- */
test("A5 who may call: no sign-in, or a session with no user id, is refused on both routes; the app's own token reads", async () => {
  const f = FILE.pdf(2000, 31);
  await PF.savePersonFile(db, { person: "candidate:7101", name: "Elodie.pdf", bytes: f, at: "2026-12-01" });
  for (const p of [`${BASE}/person/files?person=candidate:7101`, `${BASE}/person/file?id=${sha16(f)}`]) {
    for (const h of SIGNED_OUT) {
      const r = await get(p, h);
      assert.deepEqual([r.status, r.json && r.json.error.code], [401, "unauthenticated"], `${p} ${JSON.stringify(h)}`);
      assert.ok(
        !r.body.includes(f.subarray(0, 64)) && !r.body.toString("latin1").includes("Elodie"),
        "nothing of the file"
      );
    }
    assert.equal((await get(p, { "x-vibe-auth-via": "app-token" })).status, 200, `${p}: the app token reads`);
  }
});

/* ---------------- A7: the log lines ---------------- */
test("A7 no log line holds a person's name or a file name: ids, counts and codes only", async () => {
  const dir = inventFolder();
  await loadPersonFiles({ db, folder: dir, textOf: fakeText });
  for (const id of ["candidate:7101", "candidate:7102", "resource:7110"]) {
    const list = (await get(`${BASE}/person/files?person=${id}`)).json.files;
    for (const f of list) assert.equal((await get(`${BASE}/person/file?id=${f.id}`)).status, 200);
  }
  await get(`${BASE}/person/file?id=0123456789abcdef`);
  await get(`${BASE}/person/files?person=nobody`);
  const mine = cap.lines.filter(l => l.startsWith("[person-files]"));
  assert.ok(mine.length >= 6, `the routes logged ${mine.length} lines`);
  for (const l of mine) assert.match(l, /^\[person-files\] (files|file): [a-z-]+( [a-zA-Z]+=\d+)*$/, l);
  const text = cap.lines.join("\n");
  for (const n of [...NAMES, "cv_9", "cf_9", ".docx", ".pdf", ".pptx"])
    assert.ok(!text.includes(n), `a log line holds "${n}"`);
});

const hide = (id, person) =>
  db.query(
    "update app_state set value = case when $2::text is null then value - 'person' else jsonb_set(value, '{person}', to_jsonb($2::text)) end where key = $1",
    [PF.PREFIX + id, person]
  );
const watchStatements = async fn => {
  const seen = [],
    query = db.query;
  db.query = async (text, params) => {
    seen.push([String(text), params]);
    return query.call(db, text, params);
  };
  try {
    return [await fn(), seen];
  } finally {
    db.query = query;
  }
};

test("R1 the file route answers a hidden file exactly as an unknown file, in ONE statement that never reads a piece of it", async () => {
  const f = FILE.pdf(1300000, 61),
    id = sha16(f); /* 3 pieces */
  await PF.savePersonFile(db, {
    person: "candidate:7101",
    name: "CV Élodie Marchetti-Vaux.pdf",
    bytes: f,
    at: "2026-12-07"
  });
  const unknown = await get(`${BASE}/person/file?id=0123456789abcdef`);
  assert.deepEqual([unknown.status, unknown.json.error.code, unknown.json.error.field], [404, "not-found", "id"]);
  for (const person of [
    "hold:candidate:7101",
    "hold:",
    "candidate:7101 ",
    "Candidate:7101",
    "company:7101",
    "",
    null
  ]) {
    await hide(id, person);
    const [r, seen] = await watchStatements(() => get(`${BASE}/person/file?id=${id}`));
    assert.deepEqual(
      [r.status, r.json],
      [unknown.status, unknown.json],
      `person ${JSON.stringify(person)}: the same answer as an unknown file`
    );
    assert.ok(!r.body.includes(f.subarray(0, 64)), "no byte of the file");
    assert.equal(r.sql, "1", "one statement");
    const reads = seen.filter(([t]) => /app_state/.test(t));
    assert.equal(reads.length, 1);
    const plan = (
      await db.query(`explain (analyze, costs off, timing off, summary off) ${reads[0][0]}`, reads[0][1])
    ).rows
      .map(x => Object.values(x)[0])
      .join("\n");
    const sub = plan
      .slice(plan.indexOf("SubPlan"))
      .split("\n")
      .slice(1)
      .filter(l => /\(actual|\(never executed\)/.test(l));
    assert.ok(plan.includes("SubPlan") && sub.length > 0, `the statement reads the pieces in a sub-plan:\n${plan}`);
    assert.deepEqual(
      sub.filter(l => !l.includes("(never executed)")),
      [],
      `every node that reads the pieces is never executed for a hidden file:\n${plan}`
    );
  }
  assert.ok(
    !cap.lines
      .filter(l => !l.startsWith("[sql]"))
      .join("\n")
      .includes("Marchetti"),
    "no log line holds the name"
  );
});

test("R2 a shown file is served as before: its bytes, its type, its name line, in ONE statement that reads its pieces", async () => {
  const f = FILE.pdf(1300000, 62),
    id = sha16(f);
  await PF.savePersonFile(db, {
    person: "candidate:7101",
    name: 'CV Élodie "Marchetti" final.pdf',
    bytes: f,
    at: "2026-12-07"
  });
  await hide(id, "hold:candidate:7101");
  assert.equal((await get(`${BASE}/person/file?id=${id}`)).status, 404);
  await hide(id, "candidate:7101"); /* shown again */
  const a = await get(`${BASE}/person/file?id=${id}`);
  assert.equal(a.status, 200);
  assert.ok(a.body.equals(f), "the bytes come back as stored");
  assert.deepEqual(
    [a.type, a.headers.get("content-length"), a.headers.get("cache-control"), a.sql],
    ["application/pdf", String(f.length), "private, max-age=86400", "1"]
  );
  assert.equal(
    a.headers.get("content-disposition"),
    "inline; filename=\"CV Elodie _Marchetti_ final.pdf\"; filename*=UTF-8''CV%20%C3%89lodie%20%22Marchetti%22%20final.pdf"
  );
  const r = await get(`${BASE}/person/file?id=${id}`, { "x-vibe-auth-via": "app-token" });
  assert.ok(r.status === 200 && r.body.equals(f), "the app's own token reads a shown file");
  assert.deepEqual(
    [
      PF.isShownPerson("candidate:7101"),
      PF.isShownPerson("resource:1"),
      PF.isShownPerson("hold:candidate:7101"),
      PF.isShownPerson(null)
    ],
    [true, true, false, false]
  );
});

test("R3 the files list leaves a hidden file out; the shown ones stay, newest first", async () => {
  const shown = FILE.pdf(2000, 63),
    hidden = FILE.docx(2000, 64);
  await PF.savePersonFile(db, { person: "candidate:7101", name: "cv_7101_shown.pdf", bytes: shown, at: "2026-11-01" });
  await PF.savePersonFile(db, {
    person: "candidate:7101",
    name: "cv_7101_hidden.docx",
    bytes: hidden,
    at: "2026-12-01"
  });
  assert.deepEqual(
    (await get(`${BASE}/person/files?person=candidate:7101`)).json.files.map(x => x.id),
    [sha16(hidden), sha16(shown)],
    "both shown first"
  );
  await hide(sha16(hidden), "hold:candidate:7101");
  const a = await get(`${BASE}/person/files?person=candidate:7101`);
  assert.deepEqual(
    [a.status, a.json.files.map(x => x.id), a.sql],
    [200, [sha16(shown)], "1"],
    "the hidden file is left out"
  );
  for (const p of ["candidate:7101", "hold:candidate:7101"])
    assert.ok(
      !JSON.stringify((await get(`${BASE}/person/files?person=${encodeURIComponent(p)}`)).json).includes(
        "cv_7101_hidden"
      ),
      p
    );
});
