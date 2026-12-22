// Invented people and invented emails at example.com only.
// A scratch database made and dropped by the test (tests/scratch-db.mjs); nothing reaches a network but the local Postgres.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "./tests/scratch-db.mjs";
import { ensureCrmCopy } from "./schema.mjs";
import { createAppRouter } from "../router.mjs";
import { TEAM_TYPES, TEAM_MAX_STEPS } from "../../../src/contracts/crm-connector.mjs";
import * as CT from "./team.mjs";
import { TEST_HOST } from "../db/test-server.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, "..");
const SHAPES = JSON.parse(
  fs.readFileSync(path.resolve(APP, "../../journeys/seed-drives/fixtures/copy-shapes.json"), "utf8")
);
const SEED = path.join(here, "tests/seed-team-dev.mjs");
const PERSON = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-invented-team" };
const ROUTE = "/api/v3/copy/team";
const cap = captureConsole();
const savedMode = process.env.CRM_MODE;
/** @type {import("./tests/scratch-db.mjs").Scratch} */
let scratch;
/** @type {import("./schema.mjs").Database} */
let db;
/** @type {http.Server} */
let server;
/** @type {string} */
let base;
/** @type {string} */
let root;
const TYPE = Object.fromEntries(TEAM_TYPES.map(({ type, role }) => [role, type]));

/* ---- invented people: [crm id, first, last, role or a type number, manager, emails, removed, kind] ---- */
const D = (n, f, l, m = null, e = []) => [n, f, l, "director", m, e];
const S = (n, f, l, m, e = []) => [n, f, l, "senior_member", m, e];
const B = (n, f, l, m, e = []) => [n, f, l, "member", m, e];
const CHAIN = Array.from({ length: TEAM_MAX_STEPS + 1 }, (_, i) =>
  B(String(401 + i), "Chainy", `Linkward${String(i).padStart(2, "0")}`, i === TEAM_MAX_STEPS ? "101" : String(402 + i))
);
const PEOPLE = [
  D("102", "Bastien", "Quorral"),
  D("101", "Delphine", "Arkwright"),
  D("103", "Odile", "Zanetti"),
  S("202", "Tomas", "Ashgrove", "102"),
  S("201", "Selma", "Brightwater", "101"),
  B("301", "Ines", "Corvellan", "201", ["shared.desk@example.com"]),
  B("302", "Hugo", "Corvellan", "202", ["Shared.Desk@example.com"]),
  B("303", "Lea", "Dunmore", "101", ["other@example.com", " Member.Three@Example.com "]),
  B("304", "Maud", "Eskerrow", "999"),
  B("305", "Remi", "Fallowfield", "306"),
  B("306", "Sara", "Glenmarsh", "305"),
  B("307", "Theo", "Hollowmere", null),
  B("308", "Ugo", "Ironwell", "308"),
  ...CHAIN,
  ["501", "Victor", "Juniperhall", 1, "101"],
  ["502", "Wanda", "Kestrelby", "member", "201", [], true],
  ["601", "Xena", "Lockwardine", "director", null, [], false, "candidate"]
];
const NAMES = [
  "Bastien",
  "Quorral",
  "Delphine",
  "Arkwright",
  "Selma",
  "Brightwater",
  "Corvellan",
  "Dunmore",
  "Victor",
  "Juniperhall"
];

async function addPeople(rows = PEOPLE) {
  for (const [n, first, last, role, manager, emails = [], removed = false, kind = "resource"] of rows) {
    await db.query(
      `insert into crm_person (id, kind, crm_id, first_name, last_name, type_of, main_manager_id, emails, removed_at, name_search, synced_at)
      values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, lower($4 || ' ' || $5), $10)`,
      [
        `${kind}:${n}`,
        kind,
        n,
        first,
        last,
        typeof role === "number" ? role : TYPE[role],
        manager,
        JSON.stringify(emails),
        removed ? "2026-12-01T00:00:00Z" : null,
        `2026-12-0${n === "202" ? 6 : 5}T08:00:00Z`
      ]
    );
  }
}
/** @param {{ [name: string]: string }} [headers] */
const get = async (headers = PERSON) => {
  const r = await fetch(base + ROUTE, { headers });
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
  root = fs.mkdtempSync(path.join(os.tmpdir(), "copy-team-root-"));
  fs.symlinkSync(path.join(APP, "routes/v3/crm-copy.mjs"), path.join(root, "crm-copy.mjs"));
  const router = await createAppRouter({ db, twin: false, roots: [root] });
  assert.deepEqual(router.report().failed, [], "crm-copy.mjs loads");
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
  cap.lines.length = 0;
});

test("A1 the directors, senior members and members come back with role, managerId and team; another type, a removed person and a candidate are absent; the contract's order", async () => {
  await addPeople();
  const a = await get();
  assert.equal(a.status, 200);
  const ids = a.json.people.map(p => p.id);
  assert.deepEqual(
    ids,
    [
      "resource:101",
      "resource:102",
      "resource:103",
      "resource:202",
      "resource:201",
      "resource:302",
      "resource:301",
      "resource:303",
      "resource:304",
      "resource:305",
      "resource:306",
      "resource:307",
      "resource:308",
      ...CHAIN.map(c => `resource:${c[0]}`)
    ],
    "directors, senior members, members; inside a role by last name, first name, id"
  );
  for (const gone of ["resource:501", "resource:502", "candidate:601"])
    assert.ok(!ids.includes(gone), `${gone} is answered`);
  const p = Object.fromEntries(a.json.people.map(x => [x.id, x]));
  assert.deepEqual(p["resource:301"], {
    id: "resource:301",
    firstName: "Ines",
    lastName: "Corvellan",
    role: "member",
    managerId: "resource:201",
    team: "resource:101",
    me: false
  });
  assert.deepEqual(
    [p["resource:101"].role, p["resource:101"].managerId, p["resource:101"].team],
    ["director", null, "resource:101"]
  );
  assert.deepEqual([p["resource:202"].role, p["resource:202"].team], ["senior_member", "resource:102"]);
  assert.deepEqual(
    [p["resource:307"].managerId, p["resource:308"].managerId],
    [null, null],
    "no manager, and a manager that is the person: null"
  );
  assert.equal(a.json.total, ids.length);
  assert.equal(a.json.at, "2026-12-06T08:00:00.000Z", "at: the newest synced_at of those rows");
});

test("A2 the walk: a chain up to a director; a loop, a manager outside the three lists and a chain over TEAM_MAX_STEPS give null; a director with nobody has members []", async () => {
  await addPeople();
  const a = (await get()).json,
    team = Object.fromEntries(a.people.map(x => [x.id, x.team]));
  assert.deepEqual(
    [team["resource:301"], team["resource:302"], team["resource:303"]],
    ["resource:101", "resource:102", "resource:101"],
    "Member under a senior under a director; member under a director"
  );
  assert.deepEqual(
    [team["resource:304"], team["resource:305"], team["resource:306"], team["resource:307"], team["resource:308"]],
    [null, null, null, null, null],
    "outside, loop, nobody, self"
  );
  assert.equal(team["resource:401"], null, `a chain of ${TEAM_MAX_STEPS + 1} managers is over TEAM_MAX_STEPS`);
  assert.equal(team["resource:402"], "resource:101", `a chain of ${TEAM_MAX_STEPS} managers reaches the director`);
  assert.deepEqual(
    a.teams.map(t => [t.id, t.partnerId, t.name]),
    [
      ["resource:101", "resource:101", "Delphine Arkwright"],
      ["resource:102", "resource:102", "Bastien Quorral"],
      ["resource:103", "resource:103", "Odile Zanetti"]
    ]
  );
  assert.deepEqual(
    a.teams[0].members,
    ["resource:201", "resource:301", "resource:303", ...CHAIN.slice(1).map(c => `resource:${c[0]}`)],
    "members in people order, the director excluded"
  );
  assert.deepEqual([a.teams[1].members, a.teams[2].members], [["resource:202", "resource:302"], []]);
});

test("A3 me: the session email in another case and with spaces marks one person; no session email marks nobody; two people with that email: the first by id; no @ in the answer", async () => {
  await addPeople();
  const meOf = async h => (await get(h)).json.people.filter(p => p.me).map(p => p.id);
  assert.deepEqual(await meOf({ ...PERSON, "x-vibe-user-email": "  member.three@example.COM " }), ["resource:303"]);
  assert.deepEqual(await meOf(PERSON), [], "no session email: nobody");
  assert.deepEqual(await meOf({ ...PERSON, "x-vibe-user-email": "nobody@example.com" }), []);
  assert.deepEqual(
    await meOf({ ...PERSON, "x-vibe-user-email": "shared.desk@example.com" }),
    ["resource:301"],
    "two people: the first by id"
  );
  assert.deepEqual(
    await meOf({ "x-vibe-auth-via": "app-token", "x-vibe-user-email": "member.three@example.com" }),
    [],
    "the app's own token is nobody"
  );
  const a = await get({ ...PERSON, "x-vibe-user-email": "member.three@example.com" });
  assert.ok(!a.text.includes("@"), "no email in the answer");
  for (const p of a.json.people)
    assert.deepEqual(Object.keys(p), ["id", "firstName", "lastName", "role", "managerId", "team", "me"]);
});

test("A4 an empty copy (no person of the three types) answers { people: [], teams: [], total: 0, at: null } with 200", async () => {
  await addPeople([["501", "Victor", "Juniperhall", 1, null]]);
  const a = await get();
  assert.deepEqual([a.status, a.json], [200, { people: [], teams: [], total: 0, at: null }]);
  mode(undefined);
  const s = await get();
  /* The agreement, point 3. Before: with no CRM setting { available: false } as the other copy routes. Now read as in real mode. */
  assert.deepEqual(
    [s.status, s.json],
    [200, { people: [], teams: [], total: 0, at: null }],
    "no CRM setting reads the copy as real mode"
  );
});

test("A5 who may call: no sign-in, or a session with no user id, is refused as the copy routes; the app's own token reads", async () => {
  await addPeople();
  /** @type {{ [name: string]: string }[]} */
  const refused = [{}, { "x-vibe-auth-via": "session" }];
  for (const h of refused) {
    const r = await get(h);
    assert.deepEqual([r.status, r.json.error && r.json.error.code], [401, "unauthenticated"], JSON.stringify(h));
    assert.ok(!r.text.includes("Arkwright"), "nothing of the team");
  }
  assert.equal((await get({ "x-vibe-auth-via": "app-token" })).status, 200);
});

test("A6 ONE statement, naming no raw_ column; no log line holds a name or an email", async () => {
  await addPeople();
  await get();
  const second = await get({ ...PERSON, "x-vibe-user-email": "member.three@example.com" });
  assert.equal(second.sql, "1", "one statement (the copy check is remembered after the first request)");
  assert.equal(
    cap.lines.filter(
      l => l.startsWith("[sql]") && l.includes("select p.id, p.first_name, p.last_name, p.type_of, p.main_manager_id")
    ).length,
    2,
    "the read is one statement a request"
  );
  assert.ok(!/raw_/.test(CT.TEAM_SQL), "the statement names no raw_ column");
  assert.ok(
    !/\bp\.emails\b\s*(,|from)/.test(CT.TEAM_SQL) && !/select[^(]*emails/.test(CT.TEAM_SQL.split("(")[0]),
    "no email column is selected"
  );
  const mine = cap.lines.filter(l => l.startsWith("[crm-copy-team]"));
  assert.ok(mine.length >= 2);
  for (const l of mine) assert.match(l, /^\[crm-copy-team\] team: [a-z-]+( [a-zA-Z]+=\d+)*$/, l);
  const text = cap.lines.join("\n");
  for (const n of [...NAMES, "@example.com", "member.three"])
    assert.ok(!text.toLowerCase().includes(n.toLowerCase()), `a log line holds "${n}"`);
});

test("A7 one source: the statement asks the types of TEAM_TYPES, and team.mjs holds no type number and no walk of its own", async () => {
  await addPeople();
  /** @type {unknown[]} */
  const asked = [];
  await CT.readCopyTeam({
    query: async (t, p = []) => {
      asked.push(p[0]);
      return db.query(t, p);
    }
  });
  assert.deepEqual(asked, [TEAM_TYPES.map(t => t.type)], "the types come from TEAM_TYPES");
  await scratch.empty();
  await addPeople([
    ["701", "Yann", "Marlowfield", 3, null],
    ["702", "Zoe", "Northbrook", 8, "701"],
    ["703", "Adel", "Oakhurst", 2, "702"],
    ["704", "Brune", "Pembervale", 1, "701"]
  ]);
  assert.deepEqual(
    (await get()).json.people.map(x => [x.id, x.role, x.team]),
    [
      ["resource:701", "director", "resource:701"],
      ["resource:702", "senior_member", "resource:701"],
      ["resource:703", "member", "resource:701"]
    ]
  );
  const src = fs.readFileSync(path.join(here, "team.mjs"), "utf8");
  assert.match(src, /import \{ TEAM_TYPES, partnerOf \} from "\.\.\/\.\.\/\.\.\/src\/contracts\/crm-connector\.mjs";/);
  assert.ok(!/function partnerOf|for \(let step/.test(src), "no second walk");
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.ok(
    !/\[\s*3\s*,\s*8\s*,\s*2\s*\]|type_of\s*(=|in)\s*\(?\s*\d/.test(code),
    "no type number written in team.mjs"
  );
  const crmFolder = fs
    .readdirSync(path.join(APP, "../../connectors/crm"))
    .find(n => n !== "sample" && !n.startsWith("."));
  assert.ok(crmFolder);
  const adapter = fs.readFileSync(path.join(APP, "../../connectors/crm", crmFolder, "lib/v3/team.mjs"), "utf8");
  assert.match(adapter, /export function partnerOf\(person, byId\)/, "the live read's walk is the one exported");
});

test("A8 the shapes file of the copy routes holds the route's answer, person and team, and the answer has exactly those keys", async () => {
  await addPeople();
  assert.deepEqual(
    [SHAPES.teamAnswer, SHAPES.teamPerson, SHAPES.teamTeam],
    [
      ["people", "teams", "total", "at"],
      ["id", "firstName", "lastName", "role", "managerId", "team", "me"],
      ["id", "partnerId", "name", "members"]
    ]
  );
  const a = (await get()).json;
  assert.deepEqual(Object.keys(a), SHAPES.teamAnswer);
  for (const p of a.people) assert.deepEqual(Object.keys(p), SHAPES.teamPerson);
  for (const t of a.teams) assert.deepEqual(Object.keys(t), SHAPES.teamTeam);
});

test("seed: the lead's seed script adds 3 directors, 7 senior members and 20 members with managers, changes no other row, and a second run changes nothing", async () => {
  await addPeople([D("101", "Delphine", "Arkwright"), ["501", "Victor", "Juniperhall", 1, null]]);
  const other = async () =>
    (
      await db.query(
        "select id, first_name, type_of, synced_at::text as s from crm_person where id not like 'resource:9900%' order by id"
      )
    ).rows;
  const seeded = async () => {
    /** @type {import("../db/database.mjs").Rows<{ id: string, e: string }>} the columns read below */
    const { rows } = await db.query(
      "select id, first_name, last_name, type_of, main_manager_id, emails::text as e, synced_at::text as s from crm_person where id like 'resource:9900%' order by id"
    );
    return rows;
  };
  const before = await other();
  const url = `postgres://${TEST_HOST}/${scratch.name}`;
  const one = spawnSync(process.execPath, [SEED, url], { encoding: "utf8" });
  assert.deepEqual(
    [one.status, one.stdout, one.stderr],
    [0, "[seed-team-dev] people=30 added=30 changed=0 same=0\n", ""]
  );
  const first = await seeded();
  const two = spawnSync(process.execPath, [SEED, url], { encoding: "utf8" });
  assert.deepEqual([two.status, two.stdout], [0, "[seed-team-dev] people=30 added=0 changed=0 same=30\n"]);
  assert.deepEqual(await seeded(), first, "a second run changes nothing");
  assert.deepEqual(await other(), before, "no other row changes");
  assert.deepEqual([first.length, first[0].id, first[first.length - 1].id], [30, "resource:990001", "resource:990030"]);
  const a = (await get()).json;
  const mine = a.people.filter(p => p.id.startsWith("resource:9900"));
  assert.deepEqual(
    ["director", "senior_member", "member"].map(r => mine.filter(p => p.role === r).length),
    [3, 7, 20]
  );
  assert.ok(
    mine.every(p => p.team !== null),
    "every seeded person reaches a director"
  );
  assert.deepEqual(
    a.teams.filter(t => t.id.startsWith("resource:9900")).map(t => [t.id, t.members.length]),
    [
      ["resource:990001", 11],
      ["resource:990002", 8],
      ["resource:990003", 8]
    ]
  );
  assert.ok(
    first.every(r => /@example\.com"\]$/.test(r.e)),
    "invented emails at example.com"
  );
  assert.equal(spawnSync(process.execPath, [SEED], { encoding: "utf8" }).status, 2, "no address: usage");
});
