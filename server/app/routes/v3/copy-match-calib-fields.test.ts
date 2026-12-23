// The Calibration step of New need (public/app/ui/screen-newneed.ts: calStart, calCopy, calRead, calCard, calSide) reads fields of
// three answers. This test builds ONE real answer of each with the routes' own code (POST copy/match, GET copy/person, GET copy/person/cv)
// on a scratch database of invented people (as copy-match.test.ts does), and checks every field the step reads is there with its type.
// CALIB_RENAME=<field> renames one expected field (the red check: a name that differs fails). Nothing is written to a real database.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import type { Database } from "../../db/database.ts";
import { createDatabase } from "../../db/index.ts";
import { ensureCrmCopy, ensureState } from "../../crm-copy/schema.ts";
import { ApiError } from "../../router.ts";
import { routes as MATCH } from "./copy-match.ts";
import { routes as COPY } from "./crm-copy.ts";

const ADMIN =
  process.env.MATCH_ADMIN_URL ??
  (process.env.DATABASE_URL || "postgres://app@127.0.0.1:54329/app_test").replace(/\/[^/]*$/, "/postgres");
const NAME = `app_calib_fields_${process.pid}`;
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" };
let db: Database;
const ctxOf = (method, url, body?) => ({
  req: { method, headers: PERSON },
  url: new URL("http://x" + url),
  res: {},
  requestId: "t",
  twin: false,
  params: {},
  query: new URL("http://x" + url).searchParams,
  db,
  readJson: async () => body,
  json: () => {},
  fail: (c, m, f = null) => {
    throw new ApiError(c, m, f);
  }
});
const route = (list, method, path) => list.find(r => r.method === method && r.path === path);

/* the fields the step reads, by answer: [name, type] ("string?" = a text or null, "object?" = an object or null) */
const R = process.env.CALIB_RENAME || "";
const ren = l => l.map(([f, t]) => [f === R ? f + "_renamed" : f, t]);
const MATCH_ANSWER = ren([
  ["available", "boolean"],
  ["building", "boolean"],
  ["people", "array"]
]);
const LINE = ren([
  ["id", "string"],
  ["hasCv", "boolean"],
  ["name", "string"],
  ["short", "string?"],
  ["title", "string?"],
  ["city", "string?"],
  ["country", "string?"],
  ["experience", "object?"],
  ["skills", "array"],
  ["languages", "array"]
]);
const DETAIL = ren([
  ["name", "string"],
  ["short", "string?"],
  ["title", "string?"],
  ["city", "string?"],
  ["country", "string?"],
  ["summary", "string?"],
  ["experience", "object?"],
  ["skills", "array"],
  ["languages", "array"],
  ["languageLevels", "array"],
  ["diplomas", "array"],
  ["positions", "array"]
]);
const CV_ANSWER = ren([["records", "array"]]);
const CV_RECORD = ren([
  ["name", "string?"],
  ["role", "string?"],
  ["experiences", "array"],
  ["degrees", "array"]
]);
const typeOk = (v, t) =>
  t === "array"
    ? Array.isArray(v)
    : t.endsWith("?")
      ? v === null || (t === "object?" ? typeof v === "object" && !Array.isArray(v) : typeof v === t.slice(0, -1))
      : typeof v === t;
const missing = (o, list) =>
  list
    .filter(([f, t]) => !(o && f in o && typeOk(o[f], t)))
    .map(([f, t]) => `${f}:${t}=${o && f in o ? JSON.stringify(o[f]) : "absent"}`);

before(async () => {
  process.env.CRM_MODE = "real";
  const a = new pg.Client({ connectionString: ADMIN });
  await a.connect();
  try {
    await a.query(`create database ${NAME}`);
  } finally {
    await a.end();
  }
  db = createDatabase({
    connectionString: ADMIN.replace(/\/[^/]*$/, `/${NAME}`),
    applicationName: "calib-fields-test"
  });
  await ensureCrmCopy(db);
  await ensureState(db);
  for (const [n, title, skills] of [
    ["1", "Contract manager", "Contract management, FIDIC"],
    ["2", "Tender manager", "Tender writing"],
    ["3", "Rail planner", "Primavera, planning"]
  ])
    await db.query(
      "insert into crm_person (id, kind, crm_id, first_name, last_name, title, skills, town, country, languages, crm_created_at, name_search) values ($1, 'candidate', $2, 'Invented', $3, $4, $5, 'Ghent', 'Belgium', $6, '2022-01-01', 'invented')",
      [`candidate:${n}`, n, `Person${n}`, title, skills, JSON.stringify([{ language: "French", level: "3" }])]
    );
  const st = (k, v) => db.query("insert into app_state (key, value) values ($1, $2)", [k, JSON.stringify(v)]);
  await st("@server/person-cvs.candidate:1", { files: ["cccccccccccccccc"] });
  await st("@server/person-file.cccccccccccccccc", { person: "candidate:1", name: "cv_invented.pdf" });
  await st("@server/person-cv.cccccccccccccccc", {
    person: "candidate:1",
    name: "cv_invented.pdf",
    role: "Contract manager",
    experiences: [
      { role: "Contract manager", org: "Invented works", start: "2019", end: null, place: "Ghent", text: "contracts" }
    ],
    degrees: [{ title: "Master", school: "Invented University", year: "2009" }]
  });
  await db.query(
    "insert into crm_sync_run (id, kind, state, heartbeat_at) values ('r1', 'first', 'done', '2024-08-01')"
  );
});
after(async () => {
  if (db) await db.close();
  const a = new pg.Client({ connectionString: ADMIN });
  await a.connect();
  try {
    await a.query(`drop database if exists ${NAME} with (force)`);
  } finally {
    await a.end();
  }
});

test("R6 every field the Calibration step reads is in the real answers, with its type", async () => {
  const body = {
    title: "Contract manager",
    text: "Contract management on rail works",
    spec: null,
    date: "2026-12-08",
    companyId: null,
    managerId: null,
    withCv: false,
    limit: 12
  };
  const m = route(MATCH, "POST", "/api/v3/copy/match");
  let a = await m.handler(ctxOf("POST", "/api/v3/copy/match", body));
  const t0 = Date.now();
  while (a && a.building && Date.now() - t0 < 30000) {
    assert.equal(typeof a.retryAfterMs, "number", "building answers retryAfterMs");
    await new Promise(r => setTimeout(r, 50));
    a = await m.handler(ctxOf("POST", "/api/v3/copy/match", body));
  }
  assert.deepEqual(missing(a, MATCH_ANSWER), [], "copy/match answer");
  assert.ok(a.people.length >= 1, "at least one invented person answered");
  for (const l of a.people) assert.deepEqual(missing(l, LINE), [], `copy/match line ${l.id}`);
  const one = a.people.find(l => l.id === "candidate:1") || a.people[0];
  const p = await route(COPY, "GET", "/api/v3/copy/person").handler(
    ctxOf("GET", "/api/v3/copy/person?id=" + encodeURIComponent(one.id))
  );
  assert.deepEqual(missing(p && p.person, DETAIL), [], "copy/person .person");
  for (const x of p.person.positions)
    assert.ok(
      ["title", "company", "from", "to", "description"].every(f => f in x),
      "a position has title, company, from, to, description"
    );
  for (const x of p.person.languageLevels)
    assert.ok("name" in x && "level" in x, "a language level has name and level");
  const c = await route(COPY, "GET", "/api/v3/copy/person/cv").handler(
    ctxOf("GET", "/api/v3/copy/person/cv?person=candidate:1")
  );
  assert.deepEqual(missing(c, CV_ANSWER), [], "copy/person/cv answer");
  assert.ok(c.records.length >= 1, "the shown CV record of the invented person is answered");
  assert.deepEqual(missing(c.records[0], CV_RECORD), [], "a CV record");
  for (const x of c.records[0].experiences)
    assert.ok(
      ["role", "org", "start", "end", "place"].every(f => f in x),
      "a CV experience has role, org, start, end, place"
    );
  for (const x of c.records[0].degrees)
    assert.ok(
      ["title", "school", "year"].every(f => f in x),
      "a CV degree has title, school, year"
    );
  console.log(
    "R6 fields checked: match " +
      MATCH_ANSWER.length +
      ", line " +
      LINE.length +
      ", person " +
      DETAIL.length +
      ", cv " +
      (CV_ANSWER.length + CV_RECORD.length) +
      "; people answered " +
      a.people.length +
      "; hasCv of candidate:1 " +
      one.hasCv
  );
});
