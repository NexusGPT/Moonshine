// shown files, through the real router over HTTP. Invented records, names, employers and schools only. A scratch database made and
// dropped by the test (tests/scratch-db.ts); nothing reaches a network but the local Postgres.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "./scratch-db.ts";
import { ensureCrmCopy, ensureState } from "../crm-copy/schema.ts";
import { createAppRouter } from "../router.ts";
import * as CV from "./person-cv.ts";
import { portOf } from "../../port-of.ts";
const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, "..");
const SHAPES = JSON.parse(
  fs.readFileSync(path.resolve(APP, "../../journeys/seed-drives/fixtures/copy-shapes.json"), "utf8")
);
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-cv" };
const SIGNED_OUT: { [name: string]: string }[] = [{}, { "x-vibe-auth-via": "session" }];
const ROUTE = "/api/v3/copy/person/cv";
const cap = captureConsole();
const savedMode = process.env.CRM_MODE;
let scratch, db, server, base, root;

const P = "candidate:8201",
  OTHER = "candidate:8202";
const id = n => `${"a".repeat(15)}${n}`; /* 16 hex characters */
const EXP = n => ({
  role: ` Invented role ${n} `,
  org: `Quillmoor Systems ${n}`,
  start: "2019-03",
  end: n === 1 ? "" : "2021",
  place: "Inventown",
  text: `  Planned invented work ${n}.  `,
  tools: ["oldtool"],
  environment: "old env"
});
/* the stored records: [file id, the file record's person (null: no file record), the CV record's person, the CV record] */
export type Stored = [string, string | null, string, { person: string; name: string; [field: string]: unknown }];
const RECORDS: Stored[] = [
  [
    id(1),
    P,
    P,
    {
      person: P,
      file: id(1),
      name: "cv_8201_1.pdf",
      at: "2026-12-06",
      model: "m",
      lang: "fr",
      role: " Invented planner ",
      experiences: [EXP(1), EXP(2)],
      degrees: [{ title: "Invented Master", school: "Ecole Imaginaire", year: 2015 }],
      certifications: [{ title: "Invented Cert", details: "details are left out" }],
      languages: [
        { language: "French", level: "Native" },
        { language: "", level: "" }
      ],
      tools: [{ tool: "Invented Tool", level: "high" }, "not an object"],
      expertises: ["old"],
      environment: "old"
    }
  ],
  [
    id(2),
    P,
    P,
    {
      person: P,
      file: id(2),
      name: "cf_8201_2.pptx",
      lang: "en",
      role: "Invented consultant",
      experiences: [EXP(1), EXP(2), EXP(3)]
    }
  ],
  [id(3), `hold:${P}`, P, { person: P, name: "cv_hidden.pdf", experiences: [EXP(9)] }],
  [id(4), null, P, { person: P, name: "cv_no_file.pdf", experiences: [EXP(9)] }],
  [id(5), OTHER, P, { person: P, name: "cv_other_person.pdf", experiences: [EXP(9)] }],
  [id(6), P, OTHER, { person: OTHER, name: "cv_record_of_another.pdf", experiences: [EXP(9)] }]
];
const NAMES = ["Quillmoor", "Ecole Imaginaire", "Invented planner", "cv_8201_1", "cf_8201_2", "Inventown"];

async function put(key, value) {
  await db.query("insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'person-cv-test')", [
    key,
    JSON.stringify(value)
  ]);
}
async function plant(
  records: Stored[] = RECORDS,
  list: string[] = [...RECORDS.map(r => r[0]), "not-hex", `${id(1)}.p0`, id(1)]
) {
  for (const [fid, filePerson, , record] of records) {
    if (filePerson)
      await put(`@server/person-file.${fid}`, {
        person: filePerson,
        name: record.name,
        type: "pdf",
        size: 10,
        sha: "0".repeat(64),
        at: "2026-12-06",
        pieces: 1
      });
    await put(`@server/person-cv.${fid}`, record);
  }
  await put(`@server/person-cvs.${P}`, { files: list, at: "2026-12-06" });
  await put(`@server/person-file.${id(1)}.p0`, { d: "JVBERi0=" });
  await put(`@server/person-photo.${P}.d`, { d: "iVBORw0=" });
}
const get = async (q: string, headers: { [name: string]: string } = PERSON) => {
  const r = await fetch(`${base}${ROUTE}${q}`, { headers });
  const text = await r.text();
  return { status: r.status, sql: r.headers.get("x-app-sql"), text, json: JSON.parse(text) };
};
const mode = m => {
  if (m === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = m;
};

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
  await ensureState(db);
  root = fs.mkdtempSync(path.join(os.tmpdir(), "person-cv-root-"));
  fs.symlinkSync(path.join(APP, "routes/v3/crm-copy.ts"), path.join(root, "crm-copy.ts"));
  const router = await createAppRouter({ db, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "crm-copy.ts loads");
  server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
  await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
  base = `http://127.0.0.1:${portOf(server)}`;
});
after(async () => {
  cap.restore();
  mode(savedMode);
  if (server)
    await new Promise(r => {
      server.closeAllConnections();
      server.close(() => r(undefined));
    });
  if (root) fs.rmSync(root, { recursive: true, force: true });
  if (scratch) await scratch.drop();
});
beforeEach(async () => {
  mode("real");
  await db.query("delete from app_state");
  cap.lines.length = 0;
});

const exp = n => ({
  role: `Invented role ${n}`,
  org: `Quillmoor Systems ${n}`,
  start: "2019-03",
  end: n === 1 ? "" : "2021",
  place: "Inventown",
  text: `Planned invented work ${n}.`
});

test("A1 a person with two records gets both, best first, in the CvRecord shape exactly: old fields left out, texts trimmed, limits applied; logs hold codes and counts", async () => {
  await plant();
  const a = await get(`?person=${P}`);
  assert.equal(a.status, 200);
  assert.deepEqual(a.json, {
    records: [
      {
        file: id(2),
        name: "cf_8201_2.pptx",
        lang: "en",
        role: "Invented consultant",
        experiences: [exp(1), exp(2), exp(3)],
        degrees: [],
        certifications: [],
        languages: [],
        tools: []
      },
      {
        file: id(1),
        name: "cv_8201_1.pdf",
        lang: "fr",
        role: "Invented planner",
        experiences: [exp(1), exp(2)],
        degrees: [{ title: "Invented Master", school: "Ecole Imaginaire", year: "2015" }],
        certifications: [{ title: "Invented Cert" }],
        languages: [{ language: "French", level: "Native" }],
        tools: [{ tool: "Invented Tool" }]
      }
    ]
  });
  for (const k of ["environment", "expertises", "details", "model", "person", '"at"'])
    assert.ok(!a.text.includes(k), `the answer holds ${k}`);
  /* the limits */
  await db.query("delete from app_state");
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  await plant(
    [
      [
        id(7),
        P,
        P,
        {
          person: P,
          name: "cv_long.pdf",
          experiences: many(45, i => ({ role: `R${i}`, org: "O", text: "x".repeat(2500) })),
          degrees: many(25, i => ({ title: `D${i}` })),
          certifications: many(35, i => ({ title: `C${i}` })),
          languages: many(25, i => ({ language: `L${i}` })),
          tools: many(70, i => ({ tool: `T${i}` }))
        }
      ]
    ],
    [id(7)]
  );
  const r = (await get(`?person=${P}`)).json.records[0];
  assert.deepEqual(
    [
      r.experiences.length,
      r.degrees.length,
      r.certifications.length,
      r.languages.length,
      r.tools.length,
      r.experiences[0].text.length
    ],
    [40, 20, 30, 20, 60, 2000]
  );
  assert.deepEqual(
    r.experiences[39],
    { role: "R39", org: "O", start: "", end: "", place: "", text: "x".repeat(2000) },
    'a missing text is ""'
  );
  const mine = cap.lines.filter(l => l.startsWith("[person-cv]"));
  assert.ok(mine.length >= 2);
  for (const l of mine) assert.match(l, /^\[person-cv\] cv: [a-z-]+( [a-zA-Z]+=\d+)*$/, l);
  for (const n of NAMES) assert.ok(!cap.lines.join("\n").includes(n), `a log line holds "${n}"`);
});

test("A2 a person with no record gets { records: [] } with 200; so does a person whose list names no shown file; sample mode asks nothing", async () => {
  await plant();
  assert.deepEqual((await get(`?person=${OTHER}`)).json, { records: [] }, "no list key");
  await db.query("delete from app_state");
  await plant(
    RECORDS.slice(2),
    RECORDS.slice(2).map(r => r[0])
  );
  const a = await get(`?person=${P}`);
  assert.deepEqual([a.status, a.json], [200, { records: [] }], "every record of the list is left out");
  await db.query('update app_state set value = \'{"files": "not a list"}\' where key = $1', [
    `@server/person-cvs.${P}`
  ]);
  assert.deepEqual((await get(`?person=${P}`)).json, { records: [] }, "a list that is not a list");
  mode(undefined);
  assert.deepEqual((await get(`?person=${P}`)).json, { records: [] }, "sample mode");
});

test("A3 a record whose file is hidden (hold:), has no file record, sits under another person, or names another person is left out", async () => {
  await plant();
  const files = (await get(`?person=${P}`)).json.records.map(r => r.file);
  assert.deepEqual(files, [id(2), id(1)]);
  for (const [fid, why] of [
    [id(3), "hidden"],
    [id(4), "no file record"],
    [id(5), "under another person"],
    [id(6), "the record of another person"]
  ])
    assert.ok(!files.includes(fid), why);
  assert.deepEqual(
    (await get(`?person=${OTHER}`)).json.records,
    [],
    "the other person has no list: nothing, even though a file sits under them"
  );
});

test("A4 ONE statement, by keys only: no scan of the table, and no key it makes can be a file piece or a picture's bytes", async () => {
  await plant();
  const a = await get(`?person=${P}`);
  assert.equal(a.sql, "1", "one statement");
  const sql = CV.CV_SQL.replace(/\s+/g, " ");
  const reads = sql.match(/app_state( \w+)?( on| where) [^ ]+ =/g) ?? [];
  assert.equal((sql.match(/app_state/g) ?? []).length, 3, "three reads of app_state");
  assert.deepEqual(
    reads,
    ["app_state where key =", "app_state fr on fr.key =", "app_state r on r.key ="],
    "each read of app_state is by its key"
  );
  assert.ok(sql.includes("where f.id ~ '^[0-9a-f]{16}$'"), "a file id is 16 hex characters before a key is made of it");
  assert.ok(!/like|left\(key|substr\(key/i.test(sql), "no prefix scan");
  const plan = await db.transaction(async tx => {
    await tx.query("set local enable_seqscan = off");
    return (await tx.query(`explain (costs off) ${CV.CV_SQL}`, [`@server/person-cvs.${P}`, P])).rows
      .map(r => Object.values(r)[0])
      .join("\n");
  });
  assert.ok(
    !/Seq Scan on app_state/.test(plan) && /Index Scan using app_state_pkey/.test(plan),
    `the plan reads by the key's index:\n${plan}`
  );
  const { rows } = await db.query(CV.CV_SQL, [`@server/person-cvs.${P}`, P]);
  assert.deepEqual(
    rows.map(r => r.file).sort(),
    [id(1), id(2)],
    "the piece and the picture rows, and the list's bad ids, give nothing"
  );
});

test("A5 who may call: no sign-in, or a session with no user id, is refused; a wrong person value answers 400 invalid person; the app's own token reads", async () => {
  await plant();
  for (const h of SIGNED_OUT) {
    const r = await get(`?person=${P}`, h);
    assert.deepEqual([r.status, r.json.error && r.json.error.code], [401, "unauthenticated"], JSON.stringify(h));
    assert.ok(!r.text.includes("Quillmoor"), "nothing of the record");
  }
  for (const bad of [
    "",
    "8201",
    "company:1",
    "candidate:",
    `candidate:${"x".repeat(41)}`,
    "candidate:a b",
    "candidate:é",
    `${P}.d`,
    "hold:candidate:8201"
  ]) {
    const r = await get(`?person=${encodeURIComponent(bad)}`);
    assert.deepEqual(
      [r.status, r.json.error.code, r.json.error.field],
      [400, "invalid", "person"],
      `person ${JSON.stringify(bad)}`
    );
  }
  assert.equal((await get(`?person=${P}`, { "x-vibe-auth-via": "app-token" })).status, 200);
});

test("A6 a text person id the CRM contract allows is read: 200, and no record here", async () => {
  await plant();
  const r = await get(`?person=${encodeURIComponent("resource:roster-1")}`);
  assert.deepEqual([r.status, r.json.records], [200, []]);
});

test("A7 fairness: only the copy's routes import the CV module, and no other server file names its keys", () => {
  const importers: string[] = [],
    namers: string[] = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (
        /\.(ts|mjs)$/.test(e.name) &&
        !/\.test\.ts$/.test(e.name) &&
        !p.includes(`${path.sep}tests${path.sep}`)
      ) {
        const src = fs.readFileSync(p, "utf8"),
          rel = path.relative(APP, p);
        if (src.includes("person-cv.ts")) importers.push(rel);
        if (rel !== "files/person-cv.ts" && /person-cvs?\./.test(src.replace(/person-cv\.ts/g, ""))) namers.push(rel);
      }
    }
  };
  walk(APP);
  assert.deepEqual(importers, ["routes/v3/crm-copy.ts"], "only the copy's routes import the CV module");
  assert.deepEqual(
    namers,
    /* erase.ts reads no CV: it deletes those of a person who is erased */
    ["crm-copy/erase.ts", "match/store.ts"],
    "one search names a CV key: the match of the firm's own database; no other score, search or AI file does"
  );
});

test("A8 the shapes file of the copy routes holds the route's answer and each part, and the answer has exactly those keys", async () => {
  await plant();
  assert.deepEqual(
    [SHAPES.cvAnswer, SHAPES.cvRecord],
    [["records"], ["file", "name", "lang", "role", "experiences", "degrees", "certifications", "languages", "tools"]]
  );
  const a = (await get(`?person=${P}`)).json;
  assert.deepEqual(Object.keys(a), SHAPES.cvAnswer);
  for (const r of a.records) {
    assert.deepEqual(Object.keys(r), SHAPES.cvRecord);
    for (const [list, shape] of [
      ["experiences", "cvExperience"],
      ["degrees", "cvDegree"],
      ["certifications", "cvCertification"],
      ["languages", "cvLanguage"],
      ["tools", "cvTool"]
    ]) {
      for (const x of r[list]) assert.deepEqual(Object.keys(x), SHAPES[shape], `${list} item`);
    }
  }
});
