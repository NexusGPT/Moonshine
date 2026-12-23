// node --test logos.test.ts : the logos of the clients of the CRM copy (lane copy-logos).
// Every reader here is a FAKE: no test reaches a web site, a name service or any outside address. Clients, names and domains are invented.
// The scratch database is made and dropped by the test (scratch-db.ts); the app's own database is never opened.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeScratch, captureConsole } from "./scratch-db.ts";
import { createDatabase } from "../../db/index.ts";
import { ensureCrmCopy } from "../schema.ts";
import { TEST_HOST } from "../../db/test-server.ts";

const logos = await import(
  new URL("../../logos/logos.ts", import.meta.url).href
); /* part A moved logos.ts to server/app/logos/ */
const here = path.dirname(fileURLToPath(import.meta.url));
const cap = captureConsole();
let scratch: import("./scratch-db.ts").Scratch;
let db: import("../schema.ts").Database;

before(async () => {
  scratch = await makeScratch();
  db = scratch.db;
  await ensureCrmCopy(db);
});
after(async () => {
  cap.restore();
  if (scratch) await scratch.drop();
});
beforeEach(async () => {
  await scratch.empty();
  await db.query("drop table if exists app_state");
  cap.lines.length = 0;
});

const D1 = "2026-12-06T10:00:00Z";
const at = iso => () => new Date(iso);
const plusDays = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString();

/** rows: [crmId, name, domain, removed?] */
async function addClients(rows) {
  for (const [id, name, domain, removed] of rows) {
    await db.query(
      "insert into crm_company (crm_id, name, name_search, domain, removed_at) values ($1, $2, lower($2), $3, $4)",
      [id, name, domain, removed ? "2026-12-01T00:00:00Z" : null]
    );
  }
}
const kept = async () =>
  Object.fromEntries((await db.query("select key, value from app_state order by key")).rows.map(r => [r.key, r.value]));

/** A reader that answers from a table: a hit, null (no icon) or "throw". It records every domain asked. */
function reader(answers) {
  const calls: string[] = [];
  const read = async domain => {
    calls.push(domain);
    const a = answers[domain];
    if (a === "throw") throw new Error("the fake site did not answer");
    return a ? { type: "image/png", body: Buffer.from("x") } : null;
  };
  return { read, calls };
}
const HIT = true;
const finish = async (database = db) => {
  await logos.whenDone(database);
};
async function runOnce(read, now, database = db) {
  const s = await logos.startReading(database, { read, now });
  await finish(database);
  return s;
}
const until = async (fn, what) => {
  for (let i = 0; i < 400; i++) {
    if (fn()) return;
    await new Promise(r => setTimeout(r, 5));
  }
  assert.fail(`waited too long for ${what}`);
};

test("1 only clients with a domain are asked, each domain once: two clients with one domain share the answer; a removed client and a blank domain are not asked", async () => {
  await addClients([
    ["1", "Quillon Garrowick Ltd", "kelvorix.example"],
    ["2", "Dramuth Brothers", "kelvorix.example"],
    ["3", "Tenfolk Works", "tenfolk.example"],
    ["4", "No Domain Co", null],
    ["5", "Blank Domain Co", "   "],
    ["6", "Removed Firm", "gone.example", true],
    ["7", "Upper Case Firm", "TENFOLK.example "]
  ]);
  const r = reader({ "kelvorix.example": HIT, "tenfolk.example": null });
  const s = await runOnce(r.read, at(D1));
  assert.equal(s.started, true);
  assert.equal(s.total, 2, "two domains to ask");
  assert.deepEqual(
    [...r.calls].sort(),
    ["kelvorix.example", "tenfolk.example"],
    "each domain once, the removed client's domain never"
  );
});

test("2 the answer (found, none, failed) and its day are kept in app_state; they survive a restart; a kept answer waits 30 days; a failed one is asked at the next run", async () => {
  await addClients([
    ["1", "Firm One", "found-one.example"],
    ["2", "Firm Two", "none-two.example"],
    ["3", "Firm Three", "failed-three.example"]
  ]);
  const first = reader({ "found-one.example": HIT, "none-two.example": null, "failed-three.example": "throw" });
  await runOnce(first.read, at(D1));
  assert.deepEqual(await kept(), {
    "copy-logo.failed-three.example": { r: "failed", at: "2026-12-06" },
    "copy-logo.found-one.example": { r: "found", at: "2026-12-06" },
    "copy-logo.none-two.example": { r: "none", at: "2026-12-06" }
  });

  /* a restart: a new database object, so no memory of the first run; the answers come from the table */
  const again = createDatabase({
    connectionString: `postgres://${TEST_HOST}/${scratch.name}`,
    applicationName: "logos-restart"
  });
  try {
    const second = reader({ "failed-three.example": HIT });
    await runOnce(second.read, at(plusDays(D1, 1)), again);
    assert.deepEqual(second.calls, ["failed-three.example"], "only the failed one is asked again, the next day");
    assert.deepEqual((await kept())["copy-logo.failed-three.example"], { r: "found", at: "2026-12-07" });

    const day29 = reader({});
    await runOnce(day29.read, at(plusDays(D1, 29)), again);
    assert.deepEqual(day29.calls, [], "a kept answer is not asked again before 30 days");

    const day30 = reader({ "found-one.example": "throw", "none-two.example": HIT });
    await runOnce(day30.read, at(plusDays(D1, 30)), again);
    assert.deepEqual(
      [...day30.calls].sort(),
      ["found-one.example", "none-two.example"],
      "at 30 days the two old answers are asked; the one of the next day (29 days old) is not"
    );
  } finally {
    await again.close();
  }
  const now = await kept();
  assert.deepEqual(
    now["copy-logo.found-one.example"],
    { r: "found", at: "2026-12-06" },
    "a failed new reading does not erase a logo already known"
  );
  assert.deepEqual(now["copy-logo.none-two.example"], { r: "found", at: "2027-01-05" });
});

test("3 at most 4 domains are asked at once; a stop request asks no new domain and ends the run within one domain", async () => {
  await addClients(
    Array.from({ length: 12 }, (_, i) => [
      String(i + 1),
      `Invented Firm ${i + 1}`,
      `site-${String(i + 1).padStart(2, "0")}.example`
    ])
  );
  const waiting: { domain: string; release: () => void }[] = [];
  let inflight = 0,
    max = 0;
  const read = domain =>
    new Promise(resolve => {
      inflight++;
      max = Math.max(max, inflight);
      waiting.push({
        domain,
        release: () => {
          inflight--;
          resolve(null);
        }
      });
    });
  try {
    const s = await logos.startReading(db, { read, now: at(D1) });
    assert.equal(s.started, true);
    await until(() => waiting.length === 4, "four reads in flight");
    await new Promise(r => setTimeout(r, 40));
    assert.equal(waiting.length, 4, "no fifth read before one ends");
    assert.equal(logos.readingState(db).running, true);
    assert.deepEqual(
      (await logos.startReading(db, { read, now: at(D1) })).reason,
      "already-running",
      "a second start while one runs is refused"
    );
    waiting[0].release();
    await until(() => waiting.length === 5, "the fifth read, after one ended");
    assert.equal(inflight, 4);
    assert.deepEqual(logos.stopReading(db), { stopping: true });
    for (const w of waiting) w.release();
    await finish();
    assert.equal(max, 4, "never more than 4 at once");
    assert.equal(waiting.length, 5, "no domain asked after the stop request");
    const st = logos.readingState(db);
    assert.deepEqual([st.running, st.state, st.asked, st.total], [false, "stopped", 5, 12]);
    assert.equal(Object.keys(await kept()).length, 5, "the five answers are kept");
    assert.deepEqual(logos.stopReading(db), { stopping: false }, "a stop with no run does nothing");
  } finally {
    logos.stopReading(db);
    for (const w of waiting) w.release();
    await finish();
  } /* a failed check must not leave a run that never ends */
});

test("4 the counts add up: found + none + unknown = clients with a domain; with a domain + without = clients not removed; a removed client is in none", async () => {
  await addClients([
    ["1", "Alpha Firm", "found.example"],
    ["2", "Alpha Twin", "found.example"],
    ["3", "Beta Firm", "none.example"],
    ["4", "Gamma Firm", "failed.example"],
    ["6", "Epsilon Firm", null],
    ["7", "Zeta Firm", ""],
    ["8", "Removed Firm", "found.example", true],
    ["9", "Removed Other", "gone.example", true]
  ]);
  const zero = await logos.readLogoCounts(db);
  assert.deepEqual(
    zero,
    { withDomain: 4, found: 0, none: 0, unknown: 4, noDomain: 2 },
    "before any reading, and with no table of answers: all unknown"
  );
  assert.equal(await tableMade(), false, "counting makes no table");
  const r = reader({ "found.example": HIT, "none.example": null, "failed.example": "throw" });
  await runOnce(r.read, at(D1));
  await addClients([["5", "Delta Firm", "never.example"]]); /* a client that came after the run: never asked */
  const c = await logos.readLogoCounts(db);
  assert.deepEqual(c, { withDomain: 5, found: 2, none: 1, unknown: 2, noDomain: 2 });
  assert.equal(c.found + c.none + c.unknown, c.withDomain);
  const {
    rows: [n]
  } = await db.query("select count(*) as n from crm_company where removed_at is null");
  assert.equal(c.withDomain + c.noDomain, n.n);
});
const tableMade = async () => (await db.query("select to_regclass('app_state') as t")).rows[0].t !== null;

test("5 a client line gains logo: true when found, false when none, null when unknown or without a domain", async () => {
  await addClients([
    ["1", "Alpha Firm", "found.example"],
    ["2", "Beta Firm", "none.example"],
    ["3", "Gamma Firm", "failed.example"],
    ["5", "Epsilon Firm", null],
    ["6", "Zeta Firm", "FOUND.example"]
  ]);
  const lines = [
    ["1", "found.example"],
    ["2", "none.example"],
    ["3", "failed.example"],
    ["4", "never.example"],
    ["5", null],
    ["6", "FOUND.example"]
  ].map(([id, domain]) => ({ id: `company:${id}`, domain, name: `x${id}` }));
  const before = await logos.markLogos(db, lines);
  assert.deepEqual(
    before.map(l => l.logo),
    [null, null, null, null, null, null],
    "no table of answers yet: all null, and no table made"
  );
  assert.equal(await tableMade(), false);
  await runOnce(reader({ "found.example": HIT, "none.example": null, "failed.example": "throw" }).read, at(D1));
  await addClients([["4", "Delta Firm", "never.example"]]); /* a client that came after the run: never asked */
  const marked = await logos.markLogos(db, lines);
  assert.deepEqual(
    marked.map(l => l.logo),
    [true, false, null, null, null, true]
  );
  assert.deepEqual(
    Object.keys(marked[0]),
    ["id", "domain", "name", "logo"],
    "the line keeps its keys and gains logo last"
  );
  assert.deepEqual(await logos.markLogos(db, []), []);
});

test("5 a long or odd domain gets a key of the right form: a hash of the domain, never a name", async () => {
  const long = `${"a".repeat(60)}.${"b".repeat(60)}.example`;
  await addClients([["1", "Long Domain Firm", long]]);
  await runOnce(reader({ [long]: HIT }).read, at(D1));
  const keys = Object.keys(await kept());
  assert.equal(keys.length, 1);
  assert.match(keys[0], /^copy-logo\.h[0-9a-f]{32}$/);
  assert.ok(keys[0].length <= 80, "a key of app_state is at most 80 characters");
  assert.deepEqual(
    await logos.readLogoCounts(db),
    { withDomain: 1, found: 1, none: 0, unknown: 0, noDomain: 0 },
    "the count finds the answer under the same key"
  );
  assert.equal((await logos.markLogos(db, [{ domain: long }]))[0].logo, true);
});

test("6 nothing is asked when the reader is not given; nothing is made", async () => {
  await addClients([["1", "Alpha Firm", "found.example"]]);
  for (const read of [null, undefined, "not a function"]) {
    const s = await logos.startReading(db, { read, now: at(D1) });
    assert.deepEqual([s.started, s.reason, s.running, s.total, s.asked], [false, "no-reader", false, 0, 0]);
  }
  assert.equal(await tableMade(), false);
  const none = await logos.startReading(db, { read: reader({}).read, now: at(D1) });
  assert.deepEqual([none.started, none.reason], [true, null], "a reader given: the run starts");
  await finish();
  await db.query("truncate crm_company");
  const empty = await logos.startReading(db, { read: reader({}).read, now: at(D1) });
  assert.deepEqual([empty.started, empty.reason, empty.total], [false, "nothing-to-ask", 0]);
});

test("6 the real reader's adapter asks the app's icon reader only for a plain public host name; a reserved ending is answered none without a call", async () => {
  const asked: string[] = [];
  const iconOf = async host => {
    asked.push(host);
    return { type: "image/png", body: Buffer.from("x") };
  };
  const cleanHost = (await import("../../routes/v3/icon.ts")).cleanHost;
  const read = logos.iconReader({ iconOf, cleanHost });
  assert.equal((await read("invented-firm.fr")) !== null, true);
  assert.equal(await read("invented.example"), null, "the reader refuses a reserved ending: no call");
  assert.equal(await read("10.0.0.1"), null, "no address");
  assert.equal(await read("not a host"), null);
  assert.deepEqual(asked, ["invented-firm.fr"]);
});

test("7 no log line and no kept key or value holds a client's name; a log line is a code and numbers", async () => {
  const names = ["Quillon Garrowick Ltd", "Dramuth Brothers", "Tenfolk Works"];
  await addClients([
    ["1", names[0], "kelvorix.example"],
    ["2", names[1], "failing.example"],
    ["3", names[2], "empty.example"],
    ["4", "Quiet Firm", null]
  ]);
  const r = reader({ "kelvorix.example": HIT, "failing.example": "throw", "empty.example": null });
  await runOnce(r.read, at(D1));
  await logos.readLogoCounts(db);
  const mine = cap.lines.filter(l => l.startsWith("[crm-copy-logos]"));
  assert.ok(mine.length >= 2, `the run logged ${mine.length} lines`);
  for (const l of mine) assert.match(l, /^\[crm-copy-logos\] [a-z-]+( [a-zA-Z]+=\d+)*$/, "a code and counts");
  const text = [cap.lines.join("\n"), JSON.stringify(await kept())].join("\n").toLowerCase();
  for (const n of [...names, "quillon", "zymurgeon", "dramuth", "tenfolk", "quiet firm"])
    assert.ok(!text.includes(n.toLowerCase()), `"${n}" is in a log line or a kept answer`);
  for (const k of Object.keys(await kept())) assert.match(k, /^copy-logo\.[a-z0-9.-]+$/);
});

test("8 the code asks no outside source: logos.ts imports nothing that reaches a network", async () => {
  const src = fs.readFileSync(path.join(here, "../../logos/logos.ts"), "utf8");
  const imports = [...src.matchAll(/^\s*import\b(?! type\b)[^;]*?from\s+["']([^"']+)["']/gm)].map(m => m[1]);
  assert.deepEqual(
    imports.filter(i => !/^node:crypto$/.test(i)),
    [],
    "only node:crypto is imported"
  );
  assert.ok(
    !/\bfetch\s*\(|node:https?|node:net|node:dns|XMLHttpRequest|WebSocket/.test(src),
    "no network call in the file"
  );
});
