// The Best matches of a "CRM" search (public/app/ui/screen-search-own.ts) read fields of ONE answer: POST /api/v3/copy/match.
// This test builds a real answer with the route's own handler on a scratch database of invented people (as copy-match-calib-fields.test.ts
// does) and checks every field the screen reads is there with its type, and that EVERY reason code the model can give (server/app/match/
// model.ts CODES) has a phrase in the screen's table or is listed there as left out on purpose.
// OWN_RENAME=<field> renames one expected field, OWN_CODE=<code> adds one code to the model's list (the red checks). Nothing is written to a
// real database.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import pg from "pg";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import type { Database } from "../../db/database.ts";
import { createDatabase } from "../../db/index.ts";
import { ensureCrmCopy, ensureState } from "../../crm-copy/schema.ts";
import { ApiError } from "../../router.ts";
import type { Ctx, Route } from "../../router.ts";
import { routes as MATCH } from "./copy-match.ts";
import { CODES } from "../../match/model.ts";
import { untypedText } from "../../../../scripts/lib/module-as-script.ts";

const ADMIN =
  process.env.MATCH_ADMIN_URL ??
  (process.env.DATABASE_URL || "postgres://app@127.0.0.1:54329/app_test").replace(/\/[^/]*$/, "/postgres");
const NAME = `app_own_fields_${process.pid}`;
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented" };
const SCREEN = new URL("../../../../public/app/ui/screen-search-own.ts", import.meta.url);
let db: Database;
const ctxOf = (body: unknown): Ctx => {
  const req = Object.assign(new IncomingMessage(new Socket()), { method: "POST", headers: PERSON });
  return {
    req,
    url: new URL("http://x/api/v3/copy/match"),
    res: new ServerResponse(req),
    requestId: "t",
    twin: false,
    params: {},
    query: new URLSearchParams(),
    db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
};
/** The answer of the route as the page reads it (JSON). */
const answerOf = async (route: Route, body: unknown) => JSON.parse(JSON.stringify(await route.handler(ctxOf(body))));

/* the fields the screen reads: [path, type] ("string?" = a text or null; "object?" = an object or null) */
const R = process.env.OWN_RENAME || "";
const ren = l => l.map(([f, t]) => [f === R ? f + "_renamed" : f, t]);
const ANSWER = ren([
  ["available", "boolean"],
  ["building", "boolean"],
  ["indexed.people", "number"],
  ["indexed.withCv", "number"],
  ["total", "number"],
  ["people", "array"]
]);
/* per person: what screen-search-own.ts reads (rank, hasCv, reasons) and what X.crm.toPerson (data.ts) reads of a line */
const PERSON_FIELDS = ren([
  ["id", "string"],
  ["rank", "number"],
  ["hasCv", "boolean"],
  ["reasons", "array"],
  ["name", "string"],
  ["short", "string?"],
  ["title", "string?"],
  ["city", "string?"],
  ["country", "string?"],
  ["kind", "string?"],
  ["state", "object?"],
  ["owner", "object?"],
  ["doNotContact", "boolean"],
  ["skills", "array"],
  ["languages", "array"],
  ["linkedin", "string?"],
  ["linkedinFrom", "string?"]
]);
const at = (o, path) => path.split(".").reduce((v, k) => (v && typeof v === "object" && k in v ? v[k] : undefined), o);
const has = (o, path) => {
  const ks = path.split("."),
    last = ks.pop(),
    par = ks.length ? at(o, ks.join(".")) : o;
  return !!par && typeof par === "object" && last in par;
};
const typeOk = (v, t) =>
  t === "array"
    ? Array.isArray(v)
    : t.endsWith("?")
      ? v === null ||
        v === undefined ||
        (t === "object?" ? typeof v === "object" && !Array.isArray(v) : typeof v === t.slice(0, -1))
      : typeof v === t;
const missing = (o, list) =>
  list
    .filter(([f, t]) => !(has(o, f) && typeOk(at(o, f), t)))
    .map(([f, t]) => `${f}:${t}=${has(o, f) ? JSON.stringify(at(o, f)) : "absent"}`);
/* the screen's table, read from its file: the keys of REASONS and the strings of LEFT_OUT */
function screenTable() {
  const src = untypedText(SCREEN),
    r = /const REASONS = \{([\s\S]*?)\};/.exec(src),
    l = /const LEFT_OUT = \[([^\]]*)\]/.exec(src);
  assert.ok(r && l, "screen-search-own.ts holds REASONS and LEFT_OUT");
  const phrases = Object.fromEntries([...r[1].matchAll(/(\w+):\s*"([^"]+)"/g)].map(m => [m[1], m[2]]));
  return { phrases, left: [...l[1].matchAll(/"(\w+)"/g)].map(m => m[1]) };
}

before(async () => {
  process.env.CRM_MODE = "real";
  const a = new pg.Client({ connectionString: ADMIN });
  await a.connect();
  try {
    await a.query(`create database ${NAME}`);
  } finally {
    await a.end();
  }
  db = createDatabase({ connectionString: ADMIN.replace(/\/[^/]*$/, `/${NAME}`), applicationName: "own-fields-test" });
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

test("R4 every field the Best matches screen reads is in the real answer of POST copy/match, with its type", async () => {
  const body = {
    title: "Contract manager",
    text: "Contract management on rail works",
    spec: {},
    date: "2026-12-08",
    withCv: false,
    kind: "candidate",
    limit: 50
  };
  const m = MATCH.find(r => r.method === "POST" && r.path === "/api/v3/copy/match");
  assert.ok(m);
  let a = await answerOf(m, body);
  const t0 = Date.now();
  let built = false;
  while (a && a.building && Date.now() - t0 < 30000) {
    built = true;
    assert.equal(typeof a.retryAfterMs, "number", "a building answer gives retryAfterMs");
    assert.equal(a.available, true);
    await new Promise(r => setTimeout(r, 50));
    a = await answerOf(m, body);
  }
  assert.deepEqual(missing(a, ANSWER), [], "copy/match answer");
  assert.ok(a.people.length >= 1, "at least one invented person answered");
  for (const l of a.people) {
    assert.deepEqual(missing(l, PERSON_FIELDS), [], `copy/match person ${l.id}`);
    assert.ok(
      l.reasons.every(c => typeof c === "string"),
      "reasons are codes"
    );
  }
  console.log(
    `R4 fields checked: answer ${ANSWER.length}, person ${PERSON_FIELDS.length}; people answered ${a.people.length}; a building answer seen first: ${built}`
  );
});

test("R4 every reason code the model can give has a phrase on the screen or is left out on purpose", () => {
  const codes = [...CODES, ...(process.env.OWN_CODE ? [process.env.OWN_CODE] : [])],
    { phrases, left } = screenTable();
  const lost = codes.filter(c => !(c in phrases) && !left.includes(c)),
    extra = Object.keys(phrases).filter(c => !codes.includes(c));
  assert.deepEqual(lost, [], "codes with no phrase and not left out");
  assert.deepEqual(extra, [], "phrases for codes the model does not give");
  for (const [c, t] of Object.entries(phrases))
    assert.ok(t.trim().split(/\s+/).length <= 4, `the phrase of ${c} has at most 4 words`);
  console.log(`R4 codes: ${codes.length}; with a phrase ${Object.keys(phrases).length}; left out ${left.length}`);
});
