/* Tests of the runner's own parts. Run: node --test journeys/lib/lib.test.ts
   No browser, no database: the parts that need them are shown by the self-test specs. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, lstatSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { parseStepId, stepTitle, signedWords } from "./journey.ts";
import { allocator, keyOfSpec, loadRanges } from "./ids.ts";
import { summarizeSqlErrors, tableOf, sqlErrorLines } from "./sql-errors.ts";
import { makeRepoCopy } from "./repo-copy.ts";
import { findSpecs, partOf } from "../run.ts";
import { scratchName, assertLocal } from "./scratch-db.ts";
import { aiStandIn, serviceStandIn, BLOCKED_PORTS } from "./stand-ins.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const made: string[] = [];
const tmp = () => {
  const d = mkdtempSync(path.join(tmpdir(), "journeys-lib-"));
  made.push(d);
  return d;
};
test.after(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

test("a step id is <journey>#<number>", () => {
  assert.deepEqual(parseStepId("J3#4"), { journey: "J3", number: 4 });
  assert.deepEqual(parseStepId("crm-door#1"), { journey: "crm-door", number: 1 });
  for (const bad of ["J3.4", "3#4", "J3#", "J3#x", "", "J3#4 words"])
    assert.throws(() => parseStepId(bad), /not <journey>#<number>/, bad);
});

test("the words of a step come from the signed list, and given words win", () => {
  assert.equal(stepTitle("J3#4", "runs git push now"), "J3#4 runs git push now");
  const words = signedWords();
  assert.ok(words.size > 100, `read ${words.size} signed steps`);
  assert.equal(stepTitle("J3#4"), "J3#4 runs git push");
  assert.throws(() => stepTitle("SELF#9"), /no words/);
});

test("record numbers: in range, once each, in order, never past the range", () => {
  const dir = tmp();
  const file = path.join(dir, "ids.json");
  writeFileSync(file, JSON.stringify({ ranges: { A: { from: 10, to: 12 }, B: { from: 20, to: 21 } } }));
  const a = allocator("A", { file, usedLog: null, stateDir: null });
  assert.deepEqual(a.take(3), [10, 11, 12]);
  assert.throws(() => a.next(), /used up/);
  const b = allocator("B", { file, usedLog: null, stateDir: null });
  assert.equal(b.next(), 20);
  assert.throws(() => allocator("C", { file, usedLog: null, stateDir: null }), /no range for "C"/);
});

test("a restarted worker goes on where the last one stopped (state folder)", () => {
  const dir = tmp();
  const file = path.join(dir, "ids.json");
  writeFileSync(file, JSON.stringify({ ranges: { A: { from: 10, to: 19 } } }));
  const used = path.join(dir, "used.jsonl");
  const first = allocator("A", { file, usedLog: used, stateDir: dir });
  assert.deepEqual(first.take(2), [10, 11]);
  const second = allocator("A", { file, usedLog: used, stateDir: dir });
  assert.equal(second.next(), 12);
  assert.equal(readFileSync(used, "utf8").trim().split("\n").length, 3);
});

test("the range key of a spec file", () => {
  assert.equal(keyOfSpec("/r/journeys/specs/J7.spec.ts"), "J7");
  assert.equal(keyOfSpec("/r/journeys/seams/crm-door.spec.ts"), "seam:crm-door");
  assert.equal(keyOfSpec("/r/journeys/lib/self-test/fails.spec.ts"), "SELF");
});

test("ids.json: every journey and every seam has a range of its own, none overlaps", () => {
  const ranges = loadRanges().sort((x, y) => x.from - y.from);
  for (let i = 1; i < ranges.length; i += 1)
    assert.ok(ranges[i].from > ranges[i - 1].to, `${ranges[i - 1].key} and ${ranges[i].key}`);
});

function idsCheck(file, extra: string[] = []) {
  return spawnSync(process.execPath, [path.join(here, "ids-check.ts"), "--file", file, ...extra], {
    encoding: "utf8"
  });
}

test("ids-check passes the real file and fails an overlap and a repeated key", () => {
  const ok = idsCheck(path.join(here, "..", "ids.json"));
  assert.equal(ok.status, 0, ok.stdout);
  assert.match(ok.stdout.trim().split("\n").at(-1) ?? "", /^ids-check: \d+ ranges, 0 duplicates$/);
  const dir = tmp();
  const overlap = path.join(dir, "overlap.json");
  writeFileSync(
    overlap,
    JSON.stringify({ ranges: { A: { from: 1, to: 10 }, B: { from: 10, to: 20 } }, seams: {} }, null, 2)
  );
  const r1 = idsCheck(overlap);
  assert.equal(r1.status, 1);
  assert.match(r1.stdout.trim().split("\n").at(-1) ?? "", /1 duplicates$/);
  const repeated = path.join(dir, "repeated.json");
  writeFileSync(
    repeated,
    '{\n  "ranges": {\n    "A": { "from": 1, "to": 2 },\n    "A": { "from": 5, "to": 6 }\n  },\n  "seams": {}\n}\n'
  );
  const r2 = idsCheck(repeated);
  assert.equal(r2.status, 1);
  assert.match(r2.stdout, /duplicate key "A"/);
});

test("ids-check --used finds a number handed out twice", () => {
  const dir = tmp();
  const used = path.join(dir, "used.jsonl");
  writeFileSync(used, '{"key":"J1","n":1010000}\n{"key":"J1","n":1010001}\n{"key":"J2","n":1010001}\n');
  const r = idsCheck(path.join(here, "..", "ids.json"), ["--used", used]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /number 1010001 .* twice/);
  assert.match(r.stdout, /outside its range/);
});

test("SQL errors are grouped by the table the statement names", () => {
  assert.equal(tableOf("insert into need_member (a) values ($1)"), "need_member");
  assert.equal(tableOf("UPDATE app_state SET value = $1"), "app_state");
  assert.equal(tableOf("select 1"), "(none named)");
  const log = [
    "[server] up",
    "[sql] req=a n=1 ms=1.0 ok select * from app_state where key = $1",
    "[sql] req=a n=2 ms=1.0 error:42P01 select * from crm_person where id = $1",
    "[sql] req=b n=1 ms=1.0 error:42P01 select count(*) from crm_person",
    "[sql] req=c n=1 ms=1.0 error:23505 insert into app_state (key) values ($1)"
  ].join("\n");
  const s = summarizeSqlErrors(log);
  assert.equal(s.statements, 4);
  assert.equal(s.errors, 3);
  assert.equal(s.byTable.crm_person.count, 2);
  assert.deepEqual(s.byTable.crm_person.codes, { "error:42P01": 2 });
  assert.equal(s.byTable.app_state.count, 1);
  assert.match(sqlErrorLines(s).join("\n"), /crm_person: 2 \(error:42P01 x2\)/);
  assert.deepEqual(sqlErrorLines(summarizeSqlErrors("")), ["sql: 0 statements, 0 errors"]);
});

test("a statement cut before its table takes the table from the database's own message, in any language", () => {
  const cut =
    "[sql] req=x n=1 ms=1.3 error:42P01 select b.id, b.identity, b.name, b.unit, m.role as membership_role, t.sample as team_sam…";
  const french = summarizeSqlErrors(`${cut}\n[db] internal: 42P01 la relation « member » n'existe pas`);
  assert.deepEqual(Object.keys(french.byTable), ["member"]);
  const english = summarizeSqlErrors(`${cut}\n[db] internal: 42P01 relation "member" does not exist`);
  assert.deepEqual(Object.keys(english.byTable), ["member"]);
  const unnamed = summarizeSqlErrors(`${cut.replace("42P01", "23505")}\n[db] internal: 23505 duplicate key`);
  assert.deepEqual(Object.keys(unnamed.byTable), ["(none named)"]);
});

test("the repository copy leaves out .git, .env files and node_modules, and takes the built screens along", () => {
  const src = tmp();
  mkdirSync(path.join(src, ".git"));
  mkdirSync(path.join(src, "dist", "app"), { recursive: true });
  mkdirSync(path.join(src, "server"));
  mkdirSync(path.join(src, "node_modules", "x"), { recursive: true });
  writeFileSync(path.join(src, ".env"), "A=1");
  writeFileSync(path.join(src, ".env.local"), "A=1");
  writeFileSync(path.join(src, ".env.example"), "A=");
  writeFileSync(path.join(src, "server", "server.ts"), "x");
  writeFileSync(path.join(src, "dist", "app", "p.txt"), "p");
  const dest = path.join(tmp(), "copy");
  makeRepoCopy(dest, { source: src });
  assert.ok(existsSync(path.join(dest, "server", "server.ts")));
  assert.ok(existsSync(path.join(dest, ".env.example")));
  for (const gone of [".git", ".env", ".env.local"]) assert.ok(!existsSync(path.join(dest, gone)), gone);
  assert.ok(lstatSync(path.join(dest, "node_modules")).isSymbolicLink());
  assert.ok(existsSync(path.join(dest, "dist", "app", "p.txt")));
  assert.throws(() => makeRepoCopy(dest, { source: src }), /not empty/);
});

test("the runner finds the spec files of both folders, a journey by number, a folder, a file", () => {
  const repo = tmp();
  for (const f of ["specs/J1.spec.ts", "specs/J2.spec.ts", "specs/README.md", "seams/s1.spec.ts", "other/x.spec.ts"]) {
    mkdirSync(path.dirname(path.join(repo, "journeys", f)), { recursive: true });
    writeFileSync(path.join(repo, "journeys", f), "");
  }
  const names = list => list.map(f => path.relative(path.join(repo, "journeys"), f));
  assert.deepEqual(names(findSpecs([], repo)), ["specs/J1.spec.ts", "specs/J2.spec.ts", "seams/s1.spec.ts"]);
  assert.deepEqual(names(findSpecs(["J2"], repo)), ["specs/J2.spec.ts"]);
  assert.deepEqual(names(findSpecs([path.join(repo, "journeys", "other")], repo)), ["other/x.spec.ts"]);
  assert.throws(() => findSpecs(["J9"], repo), /no such journey/);
  assert.throws(() => findSpecs([path.join(repo, "journeys", "specs", "README.md")], repo), /not a \*\.spec\.ts/);
});

test("the stand-ins listen on 127.0.0.1, refuse without the key, stop and start on the same address", async () => {
  const ai = await aiStandIn({
    key: "invented-key-unit",
    model: "invented-model-unit",
    answers: { "read-need": { title: "Invented title" } }
  });
  const ask = key =>
    fetch(`${ai.url}/v1/chat/completions`, {
      method: "POST",
      headers: key ? { authorization: `Bearer ${key}` } : {},
      body: JSON.stringify({ messages: [{ role: "user", content: "read-need" }] })
    });
  assert.equal((await ask(null)).status, 401);
  const ok = await (await ask("invented-key-unit")).json();
  assert.deepEqual(JSON.parse(ok.choices[0].message.content), { title: "Invented title" });
  assert.equal(new URL(ai.url).hostname, "127.0.0.1");
  assert.ok(!BLOCKED_PORTS.has(Number(new URL(ai.url).port)));
  await ai.stop();
  const m = await serviceStandIn("messaging");
  assert.equal((await fetch(`${m.url}/status`)).status, 200);
  await m.stop();
  await assert.rejects(fetch(`${m.url}/status`));
  await m.start();
  assert.equal((await fetch(`${m.url}/status`)).status, 200);
  await m.stop();
  await assert.rejects(serviceStandIn("invented-kind"), /no stand-in of kind "invented-kind"/);
});

test("a test's scratch database is named after the runner's process and a tag", () => {
  const before = process.env.JOURNEYS_RUNNER_PID;
  process.env.JOURNEYS_RUNNER_PID = "4242";
  try {
    assert.match(scratchName("ms_scratch_har_", "c1-T0ab"), /^ms_scratch_har_\d{12}_4242_c1t0ab$/);
  } finally {
    if (before === undefined) delete process.env.JOURNEYS_RUNNER_PID;
    else process.env.JOURNEYS_RUNNER_PID = before;
  }
});

test("plant.doc's versions are read from the page's own source, and follow when the page's version changes", async () => {
  const { pageVersions } = await import("./plant.ts");
  assert.equal(typeof pageVersions, "function", "plant.ts exports pageVersions");
  const real = pageVersions();
  assert.equal(real.get("x.needs"), `1.${real.dataVersion}`);
  assert.equal(real.get("data"), real.dataVersion);
  assert.equal(real.get("x.team"), 1);
  // a copy of the page's source with another version constant: the versions follow
  const root = tmp();
  const pub = path.join(here, "..", "..", "public");
  const { cpSync } = await import("node:fs");
  cpSync(pub, path.join(root, "public"), { recursive: true });
  const f = path.join(root, "public", "app", "_data", "data.ts");
  writeFileSync(f, readFileSync(f, "utf8").replace(/\bDATA_VERSION\s*=\s*\d+/, "DATA_VERSION = 7"));
  const moved = pageVersions(root);
  assert.equal(moved.dataVersion, 7);
  assert.equal(moved.get("x.needs"), "1.7");
  assert.equal(moved.get("data"), 7);
});

test("a scratch database name has the prefix, and only this machine is reached", () => {
  assert.match(scratchName("ms_scratch_har_"), /^ms_scratch_har_\d{12}_\d+$/);
  assert.throws(() => scratchName("Bad-Prefix"), /prefix/);
  assert.doesNotThrow(() => assertLocal("postgres://u@127.0.0.1:5432/x"));
  assert.throws(() => assertLocal("postgres://u@db.example.com:5432/x"), /not this machine/);
  assert.throws(() => assertLocal("not a url"), /not a valid URL/);
});

test("plant reads the people document's shape from the page's data file, a module that main.ts starts", async () => {
  const { pageDataShape } = await import("./plant.ts");
  const D = pageDataShape();
  for (const part of ["note", "need", "criteria", "people"]) assert.ok(part in D, `the data file's ${part}`);
  assert.ok(Array.isArray(D.people) && D.people.length > 0, "the page's people");
});

test("--part: the parts together run every file once, and a wrong part is refused", () => {
  const files = ["a", "b", "c", "d", "e"];
  const parts = ["1/3", "2/3", "3/3"].map(p => partOf(files, ["--passing", "--part", p]));
  assert.deepEqual(parts.flat().sort(), files);
  assert.deepEqual(partOf(files, ["--passing"]), files);
  for (const p of ["0/3", "4/3", "x", undefined]) assert.throws(() => partOf(files, ["--part", p ?? ""]));
});
