/* A lock is held on ANOTHER connection of the scratch database, as the backfill holds it.
   F1 (P2a, P2b) one wait per request; F2 (P3a) "Get full info" answered from the pay-once store waits at most 2 s; F3 (P1) the similar run's
   document holds nothing of the store; F4 the order (the store after today's write) and the People Data Labs page through its route.
   renidly is the repo's fake on 127.0.0.1; People Data Labs and the similar tool are fakes in fetch; no other address. Invented people and keys.*/
import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";
import { scratch, runNode, BACKFILL } from "./_harness.mjs";
import { applyFoundSchema } from "./schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const V3 = path.join(HERE, "../routes/v3");
const { ApiError } = await import(pathToFileURL(path.join(HERE, "../router.mjs")).href);
const RUN = await import(pathToFileURL(path.join(V3, "people-run.mjs")).href);
const PS = await import(pathToFileURL(path.join(V3, "people-search.mjs")).href);
const PF = await import(pathToFileURL(path.join(V3, "person-full.mjs")).href);
const SIM = await import(pathToFileURL(path.join(V3, "similar.mjs")).href);
const FIX = path.join(HERE, "../../../connectors/people-search/renidly/lib/fixtures");
const { startFake, row, record } = await import(pathToFileURL(path.join(FIX, "fake-renidly.mjs")).href);
const MIGRATE = path.resolve(HERE, "../migrations/run.mjs");
const DOOR = await import(pathToFileURL(path.join(HERE, "people-connector.mjs")).href);
const { forgetSettings } = await import(pathToFileURL(path.join(HERE, "../../settings/load.mjs")).href);
const FIXTURE_SETTINGS = path.join(HERE, "../../connectors/fixtures/settings.yaml");
const STORE_LOCK = 726650078;

let S, F, db, realFetch, dir;
const ENV = [
  "MOONSHINE_SETTINGS",
  "APP_PEOPLE_VENDOR",
  "APP_RENIDLY_BASE",
  "APP_RENIDLY_KEY_FILE",
  "APP_RENIDLY_API_KEY",
  "APP_PDL_LIVE",
  "APP_PDL_LIVE_FILE",
  "APP_PDL_KEY_FILE",
  "APP_PDL_KEY",
  "APP_PDL_RUN_PAGES",
  "APP_LINKDAPI_TOOL_ID",
  "APP_LINKDAPI_CREDENTIAL_ID",
  "CRM_RELAY_API_KEY",
  "CRM_RELAY_BASE_URL",
  "CRM_RELAY_KEY_FILE"
];
const saved = {};
const ROUTES = [...PS.routes, ...RUN.routes, ...PF.routes, ...SIM.routes];
const call = async (method, p, body, { params = {}, query = "", on = db } = {}) => {
  const r = ROUTES.find(x => x.method === method && x.path === p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  return r.handler({
    req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-r6" } },
    res: {},
    requestId: "r6",
    twin: false,
    params,
    query: new URLSearchParams(query),
    db: on,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  });
};
const R = "/api/v3/people-search/run",
  P = "/api/v3/people-search/person";
const CAL = {
  fields: { titles: { inc: ["Software Engineer"] }, loc: { inc: ["Belgium"] }, key: { inc: ["startup"] } }
};
const LI = i => "https://www.linkedin.com/in/inv-handle-" + i;
const conn = async () => {
  const c = new pg.Client({ connectionString: S.url });
  await c.connect();
  return c;
};
/** Runs fn while another connection holds `hold` inside its own open transaction, released after HOLD_MS at the latest (as a backfill
    ends): a route that waits without limit then answers after HOLD_MS instead of never. Returns [result, ms]. */
const HOLD_MS = 6000;
async function whileHeld(hold, fn) {
  const other = await conn();
  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    try {
      await other.query("rollback");
    } catch {
      /* ended */
    }
  };
  try {
    await other.query("begin");
    await hold(other);
    const timer = setTimeout(release, HOLD_MS);
    const t0 = Date.now();
    const r = await fn();
    const ms = Date.now() - t0;
    clearTimeout(timer);
    return [r, ms];
  } finally {
    await release();
    await other.end();
  }
}
const storeLock = c => c.query("select pg_advisory_xact_lock($1)", [STORE_LOCK]);

describe("found store round 7", () => {
  before(async () => {
    for (const k of ENV) saved[k] = process.env[k];
    S = await scratch("round7", { found: true });
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: S.url },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    db = S.db;
    F = await startFake();
    realFetch = globalThis.fetch;
  });
  after(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    forgetSettings();
    DOOR.plantForTests();
    if (F) await F.stop();
    if (S) await S.drop();
  });
  beforeEach(() => {
    F.calls.length = 0;
    for (const k of ENV) delete process.env[k];
    forgetSettings();
    DOOR.plantForTests();
    dir = mkdtempSync(path.join(os.tmpdir(), "app-r7-"));
    writeFileSync(path.join(dir, "paid.live"), "");
    Object.assign(process.env, {
      APP_PEOPLE_VENDOR: "renidly",
      APP_RENIDLY_BASE: F.base,
      APP_RENIDLY_KEY_FILE: path.join(FIX, "invented-renidly.key"),
      APP_PDL_LIVE_FILE: path.join(dir, "paid.live"),
      APP_PDL_KEY_FILE: path.join(FIX, "no-such-pdl-key"),
      APP_PDL_RUN_PAGES: "1"
    });
    globalThis.fetch = async (url, init) => {
      if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return realFetch(url, init);
      throw new Error("an outside call in a test: refused");
    };
    F.listFor = q => (q.summary === "startup" ? Array.from({ length: 200 }, (_, i) => row(i)) : []);
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    rmSync(dir, { recursive: true, force: true });
  });

  it("G1 (P6) a tick over three running runs of one caller through the connector door, the store's lock held, answers near 2 s, not 6 s; every run gets its people and its documents", async () => {
    process.env.MOONSHINE_SETTINGS = FIXTURE_SETTINGS;
    forgetSettings();
    DOOR.forgetConnectorCalls();
    const person = n => ({
      id: "inv-r7-" + n,
      name: "Invented Seven " + n,
      headline: null,
      location: null,
      url: "https://www.linkedin.com/in/inv-r7-" + n,
      positions: [],
      education: [],
      skills: [],
      languages: []
    });
    DOOR.plantForTests("fixture", "search", async ({ page }) => ({
      people: [person(page * 2 - 1), person(page * 2)],
      total: 1000,
      next: page + 1
    }));
    const started = [];
    for (let k = 0; k < 3; k++) started.push(await call("POST", R, { criteria: CAL, max: 200 }));
    assert.deepEqual(
      started.map(a => a.status),
      ["running", "running", "running"]
    );
    const searches0 = DOOR.connectorCalls("fixture", "search");
    const [r, ms] = await whileHeld(storeLock, () => call("POST", "/api/v3/people-search/tick", {}));
    assert.equal(r.runs.length, 3);
    for (const x of r.runs) assert.ok(x.added > 0, "each run got its people");
    assert.equal(
      DOOR.connectorCalls("fixture", "search") - searches0,
      3 * RUN.RUN_PAGES,
      "RUN_PAGES search calls per run, as without the store"
    );
    for (const a of started) {
      const docs = (
        await db.query("select key from app_state where key ~ $1", [
          "^" + RUN.RUN_PREFIX.replace(/[.]/g, "\\.") + a.runId + "\\.p[0-9]+$"
        ])
      ).rows;
      assert.equal(docs.length, 2, "two page documents: the start's and the tick's");
    }
    assert.ok(ms < 3500, `the tick answered in ${ms} ms`);
  });
});
