/* A run of the core (server/app/routes/v3/people-run.mjs) and the scheduled searches job (server/app/schedule/searches.mjs) on
   this connector, counted where the money goes: at the stand-in of the service (recorded/stand-in.mjs with S.pool: invented
   rows answered as the service does, every row returned charged, in S.charged). The connector's search() and searchCriteria()
   are planted in the core's one door under the fixture's name (server/app/found/people-connector.mjs plantForTests), so a run
   reads its pages through searchCriteria(), as the app does, and the scheduled job through search(); a new connector made
   between two pages is a restart. On a real Postgres: a scratch database of this file (server/app/found/_harness.mjs), dropped at the end.
   Nothing leaves this machine: any address but 127.0.0.1 throws. Invented people only.
   Run: node --test connectors/people-search/prism/run.test.mjs */

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import create, { KEY_VAR, BASE_VAR, LIVE_VAR, KEY_FILE_VAR, PAGE_VAR } from "./index.mjs";
import { startStandIn } from "./recorded/stand-in.mjs";
import { scratch } from "../../../server/app/found/_harness.mjs";
import { ApiError } from "../../../server/app/router.mjs";
import { forgetSettings } from "../../../server/settings/load.mjs";
import * as DOOR from "../../../server/app/found/people-connector.mjs";
import * as RUN from "../../../server/app/routes/v3/people-run.mjs";
import { runSearches } from "../../../server/app/schedule/searches.mjs";

{ const real = globalThis.fetch; globalThis.fetch = async (url, init) => { if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init); throw new Error("a test asked an outside address"); }; }

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const KEY = ["invented", "prism", "run", "k3y", "0419"].join("-");
const S = await startStandIn();
/* the service's best people for any criteria, in order */
S.pool = Array.from({ length: 80 }, (_, n) => ({ id: `per_${(n + 1).toString(16).padStart(24, "0")}`, name: `Invented Pool ${n + 1}`, headline: "Invented planner",
  location: null, linkedin_url: null, experience: [], education: [], skills: [], languages: [] }));
const prism = (extra = {}) => create({ settings: {}, env: { [KEY_VAR]: KEY, [BASE_VAR]: S.base, [KEY_FILE_VAR]: path("./no-such-prism-key-file"), [LIVE_VAR]: "1", ...extra } });
/* a new connector in the core's door: nothing of an earlier one is left, as after a restart */
const plant = async (extra) => { const c = await prism(extra); DOOR.plantForTests("fixture", "search", c.search); DOOR.plantForTests("fixture", "searchCriteria", c.searchCriteria); };

let DB;
before(async () => {
  DB = await scratch("prism-run", { found: false });
  const m = spawnSync(process.execPath, [path("../../../server/app/migrations/run.mjs"), "up"], { env: { ...process.env, DATABASE_URL: DB.url }, encoding: "utf8" });
  assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
  process.env.MOONSHINE_SETTINGS = path("../../../server/connectors/fixtures/settings.yaml"); forgetSettings();
});
after(async () => { DOOR.plantForTests(); await S.stop(); if (DB) await DB.drop(); delete process.env.MOONSHINE_SETTINGS; forgetSettings(); });
beforeEach(async () => {
  S.calls.length = 0; S.charged.length = 0;
  await DB.db.query("delete from app_state where key like '@server/people%' or key = 'x.searches'");
  await plant();
});

async function call(method, p, body) {
  const r = RUN.routes.find((x) => x.method === method && x.path === p);
  return r.handler({ req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-prism-run" } }, res: {}, requestId: "prism-run", twin: false, params: {},
    query: new URLSearchParams(), db: DB.db, readJson: async () => body, json: () => {}, fail: (c, m, f = null) => { throw new ApiError(c, m, f); } });
}
const startRun = (extra) => call("POST", "/api/v3/people-search/run", { criteria: { fields: { loc: { inc: ["Antwerp"] } } }, ...extra });
const goOn = (runId) => call("POST", "/api/v3/people-search/run", { runId });
const kept = async (runId) => (await DB.db.query("select value from app_state where key = $1", [RUN.RUN_PREFIX + runId])).rows[0].value;
const posts = () => S.calls.filter((c) => c.method === "POST");
const ids = (from, to) => S.pool.slice(from, to).map((p) => p.id);

test("a run with 25 people already held asks the service to leave them out, and pays for none of them", async () => {
  const held = ids(0, 25); /* the service's 25 best for these criteria */
  const a = await startRun({ exclude: [...held, "crm-inv-7"], max: 10 });
  assert.deepEqual(posts()[0].body.exclude_person_ids, held, "the held people the service can name, left out before they are paid for");
  assert.deepEqual(S.charged.filter((x) => held.includes(x)), [], "none of the held people paid for");
  assert.deepEqual([a.status, a.people.length, a.people.some((p) => held.includes(p.id))], ["done", 10, false]);
});

test("the last page asks the service only for the room left: a run of 30 pays for 30", async () => {
  const a = await startRun({ max: 30 });
  assert.deepEqual(posts().map((c) => c.body.max_results), [25, 5]);
  assert.deepEqual([a.status, a.progress.taken, S.charged.length], ["done", 30, 30]);
});

test("a restart between pages: the run goes on with its own chain, from the cursor kept in its document", async () => {
  await plant({ [PAGE_VAR]: "2" });
  const a = await startRun({ max: 14 });
  assert.deepEqual([a.status, a.people.length], ["running", 2 * RUN.RUN_PAGES], "one request reads RUN_PAGES pages");
  const { next } = await kept(a.runId);
  await plant({ [PAGE_VAR]: "2" });
  S.calls.length = 0;
  const b = await goOn(a.runId);
  assert.equal(S.calls[0].path, `/api/v1/searches/${next}/more`, "more of the search of the page before");
  assert.deepEqual([b.status, b.progress.taken, b.error], ["done", 14, undefined]);
  assert.deepEqual([new Set([...a.people, ...b.people].map((p) => p.id)).size, S.charged.length], [14, 14], "nobody twice, nobody paid twice");
});

test("two runs of the same criteria each go on with their own chain: the first one's next page pays for nobody it holds", async () => {
  await plant({ [PAGE_VAR]: "2" });
  const held = ids(0, 10);
  const a = await startRun({ max: 14, exclude: held }); /* its chain leaves out the 10 held */
  const b = await startRun({ max: 14 }); /* the same criteria, nobody held: another chain */
  const mine = new Set([...held, ...a.people.map((p) => p.id)]), from = S.charged.length;
  const a2 = await goOn(a.runId);
  assert.deepEqual(S.charged.slice(from).filter((x) => mine.has(x)), [], "run A's next pages pay for nobody it holds or left out");
  assert.deepEqual([a2.status, a2.progress.taken], ["done", 14]);
  const b2 = await goOn(b.runId);
  assert.deepEqual([b2.status, new Set([...b.people, ...b2.people].map((p) => p.id)).size], ["done", 14]);
});

test("a scheduled search's next period asks the service for more of the period before, not its first page again; changed criteria start a new search", async () => {
  const item = { name: "Invented planners, every day at noon", src: "People search", f: { rep: "day", n: 1, at: "12:00" }, found: 0, fresh: 0, state: "Scheduled",
    at: new Date(2026, 11, 8, 9, 0).toISOString(), fields: { key: { inc: ["planner"], exc: [] } } };
  const put = (v) => DB.db.query("insert into app_state (key, value, updated_by) values ('x.searches', $1::jsonb, 'test') on conflict (key) do update set value = excluded.value", [JSON.stringify(v)]);
  /* each period with a new connector, as on a server restarted in between */
  const period = async (d) => {
    const r = await runSearches({ db: DB.db, peopleSearch: await prism(), now: new Date(2026, 11, 9 + d, 12, 3), periodMinutes: 5 });
    assert.equal(r.ok, true, r.note);
    return (await DB.db.query("select value from app_state where key = 'x.searches'")).rows[0].value[0];
  };
  await put([item]);
  const one = await period(0), two = await period(1);
  assert.deepEqual(posts().map((c) => c.path), ["/api/v1/searches", `/api/v1/searches/${one.cursor.next}/more`]);
  assert.deepEqual([one.found, two.found, new Set(S.charged).size, S.charged.length], [25, 25, 50, 50], "nobody paid twice");
  assert.deepEqual([two.fresh, two.cursor.next === one.cursor.next], [25, false]);
  await put([{ ...two, fields: { key: { inc: ["buyer"], exc: [] } } }]);
  await period(2);
  assert.equal(posts().at(-1).path, "/api/v1/searches", "new criteria: a new search");
});
