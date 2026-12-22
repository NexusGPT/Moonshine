// and the `photo` field of the People rows and the person detail, through the real router over HTTP; the fairness rule on the AI and score
// bodies. Invented people and invented pictures only (a plain coloured square made here). A scratch database made and dropped by the test.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "./tests/scratch-db.mjs";
import { ensureCrmCopy, ensureState, STATE_SQL } from "./schema.ts";
import { createAppRouter } from "../router.ts";
import * as PP from "./person-photos.ts";
import { scorePersonInput, writeMessageInput } from "../routes/v3/_ai-map.ts";
import { reasonsInput } from "../routes/v3/ai-reasons.ts";
import { judgeProfile } from "../jobs/search-score/judge.ts";
import { FACTORS } from "../../../src/contracts/base.ts";
import { crmToProfile } from "../jobs/search-score/sources.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, "..");
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-photos" };
const BASE = "/api/v3/copy";
const DAY = "2026-12-06";
const cap = captureConsole();
const savedMode = process.env.CRM_MODE;
/** @type {import("./tests/scratch-db.mjs").Scratch} */
let scratch;
/** @type {import("./schema.ts").Database} */
let db;
/** @type {http.Server} */
let server;
/** @type {string} */
let base;
/** @type {string} */
let root;

/* ---- invented people: [id, first, last, removed] ---- */
/** @type {[string, string, string, boolean?][]} */
const PEOPLE = [
  ["candidate:8101", "Quillan", "Ostergaard"],
  ["candidate:8102", "Maribeth", "Vantongeren"],
  ["resource:8103", "Corwin", "Haldane-Pryce"],
  ["candidate:8104", "Ysolde", "Brackenbury", true]
];
const NAMES = ["Quillan", "Ostergaard", "Maribeth", "Vantongeren", "Corwin", "Haldane", "Ysolde", "Brackenbury"];

/* ---- invented pictures: a plain coloured square ---- */
function crc32(buf) {
  let c,
    crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4),
    crc = Buffer.alloc(4),
    td = Buffer.concat([Buffer.from(type, "latin1"), data]);
  len.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
/** A PNG square of `side` pixels of one colour [r, g, b]. */
function square(side, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(side, 0);
  ihdr.writeUInt32BE(side, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc(side * (1 + side * 3));
  for (let y = 0; y < side; y++) {
    const o = y * (1 + side * 3);
    for (let x = 0; x < side; x++) {
      raw[o + 1 + x * 3] = r;
      raw[o + 2 + x * 3] = g;
      raw[o + 3 + x * 3] = b;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}
/** A JPEG-headed invented picture (start marker, a JFIF segment, filler, end marker). */
const jpegLike = (n, fill) =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
    Buffer.from("JFIF\0", "latin1"),
    Buffer.alloc(n, fill),
    Buffer.from([0xff, 0xd9])
  ]);
const sha = b => createHash("sha256").update(b).digest("hex");
const RED = square(16, [200, 40, 40]),
  BLUE = jpegLike(3000, 7);

async function addPeople() {
  for (const [id, first, last, removed] of PEOPLE) {
    const [kind, n] = id.split(":");
    await db.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, name_search, removed_at, crm_created_at) values ($1, $2, $3, $4, $5, lower($4 || ' ' || $5), $6, now())",
      [id, kind, n, first, last, removed ? "2026-12-01T00:00:00Z" : null]
    );
  }
}
const photoRows = async () => {
  /** @type {import("../db/database.ts").Rows<{ key: string, v: string }>} */
  const { rows } = await db.query(
    "select key, value::text as v from app_state where left(key, 21) = '@server/person-photo.' order by key"
  );
  return rows;
};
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
const stampReads = () => cap.lines.filter(l => l.startsWith("[sql]") && l.includes("as photo from app_state")).length;

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await ensureState(db); /* as the server start does (prepareTables) */
  root = fs.mkdtempSync(path.join(os.tmpdir(), "person-photos-root-"));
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
  PP.forgetStamps(db);
  cap.lines.length = 0;
});

/* ---------------- A1 ---------------- */
test("A1 a saved picture comes back byte for byte through the route, with its type, its etag and its cache line; 304 when the page has it", async () => {
  assert.deepEqual(
    await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, from: "0123456789abcdef", at: DAY }),
    { ok: true, stored: true }
  );
  const rows = await photoRows();
  assert.deepEqual(
    rows.map(r => r.key),
    ["@server/person-photo.candidate:8101", "@server/person-photo.candidate:8101.d"]
  );
  assert.deepEqual(JSON.parse(rows[0].v), {
    type: "png",
    size: RED.length,
    sha: sha(RED),
    at: DAY,
    from: "0123456789abcdef"
  });
  assert.deepEqual(JSON.parse(rows[1].v), { d: RED.toString("base64") });
  const a = await get(`${BASE}/person/photo?person=candidate:8101`);
  assert.equal(a.status, 200);
  assert.ok(a.body.equals(RED), "the bytes come back as saved");
  assert.deepEqual(
    [a.type, a.headers.get("content-length"), a.headers.get("etag"), a.headers.get("cache-control"), a.sql],
    ["image/png", String(RED.length), `"${sha(RED)}"`, "private, max-age=86400", "1"]
  );
  const again = await get(`${BASE}/person/photo?person=candidate:8101`, {
    ...PERSON,
    "if-none-match": `"${sha(RED)}"`
  });
  assert.deepEqual([again.status, again.body.length, again.headers.get("etag")], [304, 0, `"${sha(RED)}"`]);
  const none = await get(`${BASE}/person/photo?person=candidate:8102`);
  assert.deepEqual([none.status, none.json.error.code, none.json.error.field], [404, "not-found", "person"]);
  for (const bad of ["", "8101", "company:1", "candidate:", "candidate:x", "candidate:1.d"]) {
    const r = await get(`${BASE}/person/photo?person=${encodeURIComponent(bad)}`);
    assert.deepEqual(
      [r.status, r.json.error.code, r.json.error.field],
      [400, "invalid", "person"],
      `person ${JSON.stringify(bad)}`
    );
  }
  await db.query("update app_state set value = '{\"d\":\"AAAA\"}' where key = '@server/person-photo.candidate:8101.d'");
  assert.equal(
    (await get(`${BASE}/person/photo?person=candidate:8101`)).status,
    500,
    "bytes that do not match their sha are never answered"
  );
  mode(undefined);
  /* The agreement, point 3. Before: with no CRM setting 404 (no picture read). Now read as in real mode: the same broken bytes, the same 500. */
  assert.equal(
    (await get(`${BASE}/person/photo?person=candidate:8101`)).status,
    500,
    "no CRM setting reads the picture as real mode"
  );
});

/* ---------------- A2 ---------------- */
test("A2 the same bytes again: already; other bytes: replaced, one picture per person, and the route answers the new bytes", async () => {
  assert.deepEqual(await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, at: DAY }), {
    ok: true,
    stored: true
  });
  const first = await photoRows();
  assert.deepEqual(await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, at: "2026-12-07" }), {
    ok: true,
    already: true
  });
  assert.deepEqual(await photoRows(), first, "already: nothing written");
  assert.deepEqual(
    await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: BLUE, from: null, at: "2026-12-07" }),
    { ok: true, replaced: true }
  );
  const rows = await photoRows();
  assert.equal(rows.length, 2, "one picture per person");
  assert.deepEqual(JSON.parse(rows[0].v), {
    type: "jpeg",
    size: BLUE.length,
    sha: sha(BLUE),
    at: "2026-12-07",
    from: null
  });
  const a = await get(`${BASE}/person/photo?person=candidate:8101`);
  assert.deepEqual(
    [a.status, a.body.equals(BLUE), a.type, a.headers.get("etag")],
    [200, true, "image/jpeg", `"${sha(BLUE)}"`]
  );
});

/* ---------------- A3 ---------------- */
test("A3 refusals: a person not in the copy, a removed person, a PDF, 200,001 bytes; 200,000 bytes are kept; dry writes nothing", async () => {
  const big = n => Buffer.concat([RED.subarray(0, 8), Buffer.alloc(n - 8, 1)]);
  const cases = [
    [
      { person: "candidate:999999", bytes: RED, at: DAY },
      { ok: false, reason: "no-person" }
    ],
    [
      { person: "candidate:8104", bytes: RED, at: DAY },
      { ok: false, reason: "no-person" }
    ],
    [
      { person: "company:1", bytes: RED, at: DAY },
      { ok: false, reason: "no-person" }
    ],
    [
      { person: "candidate:8101", bytes: Buffer.from("%PDF-1.4\ninvented\n%%EOF\n"), at: DAY },
      { ok: false, reason: "type" }
    ],
    [
      { person: "candidate:8101", bytes: "not bytes", at: DAY },
      { ok: false, reason: "type" }
    ],
    [
      { person: "candidate:8101", bytes: big(200001), at: DAY },
      { ok: false, reason: "too-big" }
    ],
    [
      { person: "candidate:8101", bytes: RED, at: "6 Dec" },
      { ok: false, reason: "at" }
    ],
    [
      { person: "candidate:8101", bytes: RED, from: "x", at: DAY },
      { ok: false, reason: "from" }
    ]
  ];
  for (const [file, want] of cases)
    assert.deepEqual(
      await PP.savePersonPhoto(db, file),
      want,
      JSON.stringify({ ...file, bytes: Buffer.isBuffer(file.bytes) ? file.bytes.length : file.bytes })
    );
  assert.deepEqual(await photoRows(), [], "a refusal writes nothing");
  assert.deepEqual(await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, at: DAY }, { dry: true }), {
    ok: true,
    stored: true
  });
  assert.deepEqual(await PP.savePersonPhoto(db, { person: "candidate:999999", bytes: RED, at: DAY }, { dry: true }), {
    ok: false,
    reason: "no-person"
  });
  assert.deepEqual(await photoRows(), [], "dry writes nothing");
  await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, at: DAY });
  const kept = await photoRows();
  assert.deepEqual(await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, at: DAY }, { dry: true }), {
    ok: true,
    already: true
  });
  assert.deepEqual(await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: BLUE, at: DAY }, { dry: true }), {
    ok: true,
    replaced: true
  });
  assert.deepEqual(await photoRows(), kept, "dry replaces nothing");
  assert.deepEqual(
    await PP.savePersonPhoto(db, { person: "candidate:8102", bytes: big(200000), at: DAY }),
    { ok: true, stored: true },
    "200,000 bytes are kept"
  );
});

/* ---------------- A4 ---------------- */
test("A4 the People rows and the person detail answer `photo` (8 characters of the sha, or null); the set is ONE statement kept a minute and read again after a save", async () => {
  await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, at: DAY });
  await PP.savePersonPhoto(db, { person: "resource:8103", bytes: BLUE, at: DAY });
  PP.forgetStamps(db);
  cap.lines.length = 0;
  const page = await post(`${BASE}/people`, { limit: 50 });
  assert.equal(page.status, 200);
  const byId = Object.fromEntries(page.json.people.map(p => [p.id, p.photo]));
  assert.deepEqual(byId, {
    "candidate:8101": sha(RED).slice(0, 8),
    "candidate:8102": null,
    "resource:8103": sha(BLUE).slice(0, 8),
    "candidate:8104": null
  });
  assert.equal(Object.keys(page.json.people[0]).at(-1), "photo", "photo is the line's last key");
  const one = await get(`${BASE}/person?id=candidate:8101`),
    other = await get(`${BASE}/person?id=candidate:8102`);
  assert.deepEqual(
    [one.json.person.photo, other.json.person.photo, Object.keys(one.json.person).at(-1)],
    [sha(RED).slice(0, 8), null, "photo"]
  );
  assert.equal(stampReads(), 1, "the set was read ONCE for a page and two details");
  await PP.savePersonPhoto(db, { person: "candidate:8102", bytes: square(8, [10, 160, 90]), at: DAY });
  const after = await post(`${BASE}/people`, { limit: 50 });
  assert.equal(
    after.json.people.find(p => p.id === "candidate:8102").photo,
    sha(square(8, [10, 160, 90])).slice(0, 8),
    "a save through this process is seen at once"
  );
  assert.equal(stampReads(), 2, "read again right after the save");
  const now = Date.now();
  await PP.photoStamps(db, now + 1000);
  assert.equal(stampReads(), 2, "within a minute: no new read");
  await PP.photoStamps(db, now + PP.STAMPS_MS + 5000);
  assert.equal(stampReads(), 3, "after a minute: read again");

  assert.deepEqual(
    await PP.photoStamps({
      query: async () => {
        throw new Error("no statement may run");
      }
    }),
    new Map(),
    "before the table is made on a database object: no statement, an empty set"
  );
  /* the statement never opens a ".d" record: its WHERE reads the key alone, and a ".d" key cannot match its shape */
  const where = PP.STAMPS_SQL.slice(PP.STAMPS_SQL.indexOf(" where ") + 7);
  assert.ok(!/value/.test(where), `the WHERE reads only the key: ${where}`);
  assert.match(where, /\[0-9\]\+\$'/, "the key must end with the digits of a person id");
  const plan = (await db.query(`explain (verbose, costs off) ${PP.STAMPS_SQL}`)).rows
    .map(r => Object.values(r)[0])
    .join("\n");
  const filter = plan
    .split("\n")
    .filter(l => /Filter:/.test(l))
    .join(" ");
  assert.ok(filter && !/value/.test(filter) && /key/.test(filter), `the plan's filter reads the key only: ${filter}`);
  await db.query(
    "insert into app_state (key, value, updated_by) values ('@server/person-photo.candidate:8102.d.x', '{\"sha\":\"ffffffffffff\"}', 't'), ('@server/person-photo.candidate:9.d', '{\"sha\":\"eeeeeeeeeeee\"}', 't')"
  );
  const { rows } = await db.query(PP.STAMPS_SQL);
  assert.deepEqual(
    rows.map(r => r.person).sort(),
    ["candidate:8101", "candidate:8102", "resource:8103"],
    "no .d key is a person"
  );
});

/* ---------------- A5 ---------------- */
test("A5 who may call: no sign-in, or a session with no user id, is refused; the app's own token reads", async () => {
  await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, at: DAY });
  /** @type {{ [name: string]: string }[]} */
  const refused = [{}, { "x-vibe-auth-via": "session" }];
  for (const h of refused) {
    const r = await get(`${BASE}/person/photo?person=candidate:8101`, h);
    assert.deepEqual([r.status, r.json && r.json.error.code], [401, "unauthenticated"], JSON.stringify(h));
    assert.ok(!r.body.includes(RED.subarray(8, 40)), "nothing of the picture");
  }
  assert.equal(
    (await get(`${BASE}/person/photo?person=candidate:8101`, { "x-vibe-auth-via": "app-token" })).status,
    200
  );
});

/* ---------------- A7: fairness ---------------- */
test("A7 fairness: no body the server sends to an AI task or to the score for a person holds a `photo` field or picture bytes", async () => {
  const b64 = RED.toString("base64"),
    stamp = sha(RED).slice(0, 8);
  const person = {
    id: "candidate:8101",
    name: "Quillan Ostergaard",
    firstName: "Quillan",
    lastName: "Ostergaard",
    headline: "Invented planner",
    summary: "Invented summary",
    location: "Inventown",
    positions: [{ title: "Planner", company: "Pellwick Corp", from: "2020", to: null, photo: stamp }],
    skills: ["Planning"],
    languages: [{ name: "English", level: "C1" }],
    photo: stamp,
    picture: b64,
    thumbnail: b64,
    image: { d: b64 }
  };
  const clean = (label, out) => {
    const text = JSON.stringify(out);
    assert.ok(
      !/"photo"|"picture"|"thumbnail"|"image"/.test(text),
      `${label}: a picture field is in the body: ${text.slice(0, 200)}`
    );
    assert.ok(
      !text.includes(b64.slice(0, 40)) && !text.includes(stamp),
      `${label}: picture bytes or its stamp are in the body`
    );
  };
  /** A body that also carries a picture stamp: the readers must leave it out. @template T @param {T} body */
  const withPhoto = body => ({ ...body, photo: stamp });
  clean(
    "score-person (judge-profile task, _ai-map.ts scorePersonInput)",
    scorePersonInput(
      withPhoto({ person, criteria: [{ name: "Planning", type: "hard" }], needTitle: "Invented need" }),
      DAY
    )
  );
  clean(
    "write-message (write-message task, _ai-map.ts writeMessageInput)",
    writeMessageInput(withPhoto({ person, need: { title: "Invented need" }, step: { intent: "first" } }), DAY)
  );
  clean(
    "reasons (reasons task, ai-reasons.ts reasonsInput)",
    reasonsInput(
      {
        need: { title: "Invented need", criteria: JSON.parse('[{"id":"c1","name":"Planning","kind":"skill"}]') },
        reasons: JSON.parse('[{"kind":"good","text":"plans well"}]'),
        person,
        photo: stamp
      },
      DAY
    )
  );
  let sent = null;
  await judgeProfile({
    runTask: async (task, input) => {
      sent = input;
      return {
        marks: [{ criterionId: "c1", status: "met", profileLine: "x" }],
        traits: [],
        factorMarks: FACTORS.map(f => ({ factor: f, mark: null, basisLine: null })),
        reasonLine: "x"
      };
    },
    ctx: {
      needTitle: "Invented need",
      criteria: [{ id: "c1", text: "Planning", priority: "must-have", factor: null }]
    },
    person: JSON.parse(JSON.stringify(person)) /* a wire person, foreign fields and all */,
    asOf: DAY
  });
  clean("search score (judge-profile task, jobs/search-score/judge.ts judgeProfile)", sent);
  clean(
    "search score source (jobs/search-score/sources.ts crmToProfile)",
    crmToProfile(withPhoto({ id: "candidate:8101", name: "Quillan Ostergaard", picture: b64 }), "candidate", DAY)
  );
  /* and the store itself is imported only by the copy's routes and the copy's people read */
  const importers = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (
        /\.(ts|mjs)$/.test(e.name) &&
        !/\.test\.mjs$/.test(e.name) &&
        fs.readFileSync(p, "utf8").includes("person-photos.ts")
      )
        importers.push(path.relative(APP, p));
    }
  };
  walk(APP);
  assert.deepEqual(
    importers.sort(),
    ["crm-copy/read/people.ts", "routes/v3/crm-copy.ts"],
    "only the copy's people read and the copy's routes import the picture store"
  );
});

/* ---------------- A8 ---------------- */
test("A8 no log line holds a name: ids, counts and codes only", async () => {
  await PP.savePersonPhoto(db, { person: "candidate:8101", bytes: RED, at: DAY });
  await get(`${BASE}/person/photo?person=candidate:8101`);
  await get(`${BASE}/person/photo?person=candidate:8102`);
  await get(`${BASE}/person/photo?person=x`);
  await post(`${BASE}/people`, { limit: 50 });
  await get(`${BASE}/person?id=candidate:8101`);
  const mine = cap.lines.filter(l => l.startsWith("[person-photos]"));
  assert.equal(mine.length, 3, `the route logged ${mine.length} lines`);
  for (const l of mine) assert.match(l, /^\[person-photos\] photo: [a-z-]+( [a-zA-Z]+=\d+)*$/, l);
  const text = cap.lines.join("\n");
  for (const n of [...NAMES, RED.toString("base64").slice(0, 24)])
    assert.ok(!text.includes(n), `a log line holds "${n}"`);
});
