// The people-search, run, person and similar routes call the people-search connector of the settings: here the contracts' fixture
// connector (server/connectors/fixtures/people-search/, invented people in memory), named by server/connectors/fixtures/settings.yaml.
// A fake database stands for the state table. No outside call: any fetch throws. Invented people only.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
process.env.MOONSHINE_SETTINGS = path.join(here, "../../connectors/fixtures/settings.yaml");
globalThis.fetch = async () => {
  throw new Error("a test asked an outside address");
};
const V3 = path.join(here, "../routes/v3");
const { ApiError } = await import(pathToFileURL(path.join(here, "../router.ts")).href);
const PS = await import(pathToFileURL(path.join(V3, "people-search.ts")).href);
const RUN = await import(pathToFileURL(path.join(V3, "people-run.ts")).href);
const SIM = await import(pathToFileURL(path.join(V3, "similar.ts")).href);
const ROUTES = [...PS.routes, ...RUN.routes, ...SIM.routes];

/* the fake state table, and the answers of the contact rules' statements (`rule` decides per profile address) */
/** The six values of ALLOWED_SQL (similar.ts). */
export type RuleParams = [string | null, string[], string, string, boolean, string | null];
let rule: (params: RuleParams) => { [column: string]: boolean } = () => ({});
function fakeDb() {
  const rows = new Map(),
    asked: string[] = [];
  return {
    rows,
    asked,
    query: async (sql, params = []) => {
      const s = sql.replace(/\s+/g, " ").trim();
      asked.push(s);
      if (/^select value from app_state where key = \$1/.test(s))
        return { rows: rows.has(params[0]) ? [{ value: JSON.parse(rows.get(params[0])) }] : [] };
      if (/^select key, value from app_state where left\(key, length\(\$1\)\) = \$1/.test(s))
        return {
          rows: [...rows].filter(([k]) => k.startsWith(params[0])).map(([key, v]) => ({ key, value: JSON.parse(v) }))
        };
      if (/^insert into app_state/.test(s) && /excluded\.value/.test(s)) {
        rows.set(params[0], typeof params[1] === "string" ? params[1] : JSON.stringify(params[1]));
        return { rows: [] };
      }
      if (/^select to_regclass/.test(s)) return { rows: [{ crm: false, state: true }] };
      if (/^select exists/.test(s))
        return { rows: [{ ...rule([params[0], params[1], params[2], params[3], params[4], params[5]]) }] };
      /* the claim of a paid read (people-run.ts CLAIM_SQL, UNCLAIM_SQL): one holder a key */
      if (/^insert into app_state \(key, value\) values/.test(s) && /do nothing returning 1/.test(s)) {
        if (rows.has(params[0])) return { rows: [] };
        rows.set(params[0], JSON.stringify({ holder: params[1] }));
        return { rows: [{ "?column?": 1 }] };
      }
      /* a run goes on until it is stopped (people-run.ts goesOn) */
      if (/^update app_state .* <> 'stopped' returning 1$/.test(s)) return { rows: rows.has(params[0]) ? [{}] : [] };
      if (/^delete from app_state where key = \$1/.test(s)) {
        rows.delete(params[0]);
        return { rows: [] };
      }
      return { rows: [] }; /* the found store's statements: not this test's matter */
    }
  };
}
let db;
beforeEach(() => {
  db = fakeDb();
  rule = () => ({});
});
async function call(method, p, body?, { params = {}, query = "", user = "u-run" } = {}) {
  const r = ROUTES.find(x => x.method === method && x.path === p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  const ctx = {
    req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": user } },
    res: {},
    requestId: "r1",
    twin: false,
    params,
    query: new URLSearchParams(query),
    db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  };
  return r.handler(ctx);
}
const fails = code => e => e instanceof ApiError && e.code === code;
const PLANNER = { criteria: { fields: { titles: { inc: ["planner"] } } } };
const PLACE = { criteria: { fields: { loc: { inc: ["Antwerp"] } } } };

test("a search answers the fixture's people for its criteria, by the connector's name", async () => {
  const a = await call("POST", "/api/v3/people-search", PLANNER);
  assert.equal(a.source, "fixture");
  assert.equal(a.total, 1);
  assert.deepEqual(
    a.people.map(p => [p.id, p.name, p.title]),
    [["ps-1", "Saskia Ondervel", "Planner"]]
  );
  await assert.rejects(call("POST", "/api/v3/people-search", { criteria: {} }), fails("invalid"));
});

test("the status names the connector of the settings by its label; nothing is asked of a vendor setting", async () => {
  assert.deepEqual(await call("GET", "/api/v3/people-search/status"), {
    source: "fixture",
    label: "Fixture people search",
    live: true,
    cap: null
  });
});

test("a run finishes with the fixture's people; a read of it answers the same people; another person's run is not found", async () => {
  const a = await call("POST", "/api/v3/people-search/run", { ...PLACE, max: 50 });
  assert.equal(a.status, "done");
  assert.deepEqual(
    a.people.map(p => p.id),
    ["ps-1", "ps-2"]
  );
  assert.deepEqual(a.progress, { taken: 2, total: 2, done: true, pages: 1, found: 2, max: 50 });
  const b = await call("GET", "/api/v3/people-search/run/:id", null, { params: { id: a.runId } });
  assert.deepEqual([b.status, b.people.map(p => p.id), b.from], ["done", ["ps-1", "ps-2"], 0]);
  await assert.rejects(
    call("GET", "/api/v3/people-search/run/:id", null, { params: { id: a.runId }, user: "u-other" }),
    fails("not-found")
  );
});

test("a run leaves out the people of the need and stops at its max", async () => {
  const a = await call("POST", "/api/v3/people-search/run", { ...PLACE, exclude: ["ps-1"] });
  assert.deepEqual(
    a.people.map(p => p.id),
    ["ps-2"]
  );
  const b = await call("POST", "/api/v3/people-search/run", { ...PLACE, max: 1 });
  assert.deepEqual([b.status, b.people.length, b.progress.taken, b.progress.total], ["done", 1, 1, 1]);
});

test("stop and tick: a stopped run keeps its people; the tick goes on with no run left", async () => {
  const a = await call("POST", "/api/v3/people-search/run", PLANNER);
  const s = await call("POST", "/api/v3/people-search/run/stop", { runId: a.runId });
  assert.equal(s.people.length, 1);
  assert.deepEqual(await call("POST", "/api/v3/people-search/tick"), { runs: [] });
});

test("count answers the connector's total", async () => {
  assert.deepEqual(await call("POST", "/api/v3/people-search/count", PLANNER), { total: 1, ranked: true });
});

test("GET person/cost answers the connector's cost() of one profile, in its own unit word", async () => {
  assert.deepEqual(await call("GET", "/api/v3/people-search/person/cost"), {
    action: "profile",
    amount: 1,
    unit: "credits",
    label: "Fixture people search",
    contact: false,
    email: null,
    phone: null
  });
});

test("the full record of a person of a run is the connector's getProfile(); an id not in the run is not found", async () => {
  const a = await call("POST", "/api/v3/people-search/run", PLACE);
  const p = await call("POST", "/api/v3/people-search/person", { runId: a.runId, id: "ps-1" });
  assert.deepEqual(
    p.people.map(x => [x.id, x.education.length, x.languages]),
    [["ps-1", 1, ["English"]]]
  );
  assert.deepEqual(p.cost, { amount: 1, unit: "credits" });
  await assert.rejects(
    call("POST", "/api/v3/people-search/person", { runId: a.runId, id: "ps-9" }),
    fails("not-found")
  );
});

test("a similar run calls the connector's similar(); the contact rules of the team's reader drop a person", async () => {
  db.rows.set("x.team", JSON.stringify({ v: 1, d: { rules: { wait: 45 } } }));
  let asked: RuleParams | null = null;
  /* the client rule: ps-1 works at the invented Talmerei, a client of the app; the window of the last contact is the team's 45 days */
  rule = params => {
    asked = params;
    return { ownclient: params[1].includes("talmerei") && params[4] === false };
  };
  const t0 = Date.now();
  const a = await call("POST", "/api/v3/similar/run", { need: "need-1", seeds: [{ id: "ps-2" }], max: 10 });
  assert.equal(a.available, true);
  await SIM.whenDone(a.runId);
  const b = await call("GET", "/api/v3/similar/run/:id", null, { params: { id: a.runId } });
  assert.equal(b.status, "done");
  assert.deepEqual(b.people, []);
  assert.deepEqual(b.dropped, { rule: 1, known: 0 });
  assert.deepEqual(b.rules, { daysBetweenContacts: 45, contactOwnClientsPeople: false, from: "team" });
  assert.ok(asked);
  assert.ok(
    Math.abs(Date.parse(asked[3]) - (t0 - 45 * 86400000)) < 60000,
    "the days between contacts are the team's 45"
  );
  rule = () => ({});
  const c = await call("POST", "/api/v3/similar/run", { need: "need-1", seeds: [{ id: "ps-1" }], max: 10 });
  await SIM.whenDone(c.runId);
  const d = await call("GET", "/api/v3/similar/run/:id", null, { params: { id: c.runId } });
  assert.deepEqual(
    d.people.map(p => [p.id, p.seed]),
    [["ps-2", "ps-1"]]
  );
  const e = await call("POST", "/api/v3/similar/run", {
    need: "need-1",
    seeds: [{ id: "ps-1" }],
    max: 10,
    exclude: ["ps-2"]
  });
  await SIM.whenDone(e.runId);
  const f = await call("GET", "/api/v3/similar/run/:id", null, { params: { id: e.runId } });
  assert.deepEqual([f.people, f.dropped], [[], { rule: 0, known: 1 }]);
  await assert.rejects(call("POST", "/api/v3/similar/run", { need: "need-1", seeds: [], max: 10 }), fails("invalid"));
});

test("no route reads a setting of the environment or reaches a vendor's own files: only the connector door", () => {
  for (const f of ["people-search.ts", "people-run.ts", "similar.ts"]) {
    const src = readFileSync(path.join(V3, f), "utf8");
    assert.ok(!/process\.env/.test(src), `${f} reads process.env`);
    assert.ok(!/connectors\/people-search\//.test(src), `${f} imports a vendor folder`);
    assert.ok(!/adapters\/providers\/store\.ts/.test(src), `${f} reads the vendor choice`);
    assert.ok(!/\bfetch\(/.test(src), `${f} calls an address itself`);
    assert.match(src, /found\/people-connector\.ts/, `${f} goes through the door`);
  }
});
