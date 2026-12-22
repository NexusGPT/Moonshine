// node --test server/app/routes/v3/crm-soon.test.mjs : the "free soon" consultants of POST /api/v3/crm/people
// (kind "soon" and "bench-soon", docs/CRM-MAP.md section 9) against a FAKED CRM tool `execute` (no network, no
// database). Every name, id and date is invented.
import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { ApiError, ERROR_STATUS } from "../../router.mjs";
/** @import { Ctx } from "../../router.mjs" */
import { routes } from "./crm.mjs";
import { wireCrmExecute } from "../../../../src/contracts/crm-connector.mjs";
import { readPeople } from "../../../../src/contracts/crm-connector.mjs";

const PATH = "/api/v3/crm/people";
const env = { ...process.env };
const NOW = new Date("2026-12-04T12:00:00Z");

/** A CRM resource row, every value invented. @param {number} id @param {number} state @param {{ [key: string]: unknown }} [a] */
const res = (id, state, a = {}) => ({
  id: String(id),
  type: "resource",
  attributes: {
    firstName: `Inventa${id}`,
    lastName: `Person${id}`,
    state,
    title: "",
    availability: "",
    realAvailability: "",
    creationDate: "2025-01-01T09:00:00+0100",
    skills: "",
    tools: [],
    languages: [],
    socialNetworks: [],
    experience: -1,
    ...a
  },
  relationships: {}
});

/** What the faked tool reads of a search. @typedef {{ resourceStates?: number, maxResults: number, page: number, keywords?: string, sort?: string, order?: string }} SearchInput */
/** A faked CRM tool: searchResources answers the rows of the asked state, page by page (maxResults a page). */
/** @param {{ mission?: ReturnType<typeof res>[], bench?: ReturnType<typeof res>[], meta?: boolean }} [o] */
function fakeTool({ mission = [], bench = [], meta = true } = {}) {
  /** @type {{ action: string, input: SearchInput }[]} */
  const calls = [];
  async function execute(/** @type {string} */ action, /** @type {SearchInput} */ input) {
    calls.push({ action, input: structuredClone(input) });
    if (action !== "searchResources") return { errors: [{ status: "400" }] };
    const rows = input.resourceStates === 2 ? mission : input.resourceStates === 1 ? bench : [];
    const size = input.maxResults;
    const from = (input.page - 1) * size;
    return {
      ...(meta ? { meta: { totals: { rows: rows.length } } } : { meta: {} }),
      data: rows.slice(from, from + size),
      included: []
    };
  }
  return { calls, execute };
}

const deps = (tool, now = NOW) => ({ execute: tool.execute, now: () => now });

/** "YYYY-MM-DD" of a day counted from 2026-12-04. */
const day = n => new Date(Date.UTC(2026, 11, 4 + n)).toISOString().slice(0, 10);

const refuseDb = async () => {
  throw new Error("the CRM people route reads no database");
};
/** @param {unknown} body */
async function call(body) {
  const route = routes.find(r => r.method === "POST" && r.path === PATH);
  assert.ok(route, `no route POST ${PATH}`);
  const req = Object.assign(new IncomingMessage(new Socket()), {
    headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "invented-user" }
  });
  /** @type {Ctx} */
  const ctx = {
    req,
    res: new ServerResponse(req),
    url: new URL(`http://x${PATH}`),
    db: { configured: false, query: refuseDb, transaction: refuseDb, close: refuseDb },
    requestId: "test-req",
    twin: false,
    params: {},
    query: new URLSearchParams(""),
    json: () => {},
    readJson: async () => body,
    fail: (code, message, field = null) => {
      throw new ApiError(code, message, field);
    }
  };
  /** @type {string[]} */
  const logs = [];
  const keep = { error: console.error, log: console.log };
  console.error = (...a) => logs.push(a.map(String).join(" "));
  console.log = console.error;
  try {
    return { status: 200, body: JSON.parse(JSON.stringify(await route.handler(ctx))), logs };
  } catch (e) {
    if (!(e instanceof ApiError)) return { status: 500, body: { error: { message: String(e?.message ?? e) } }, logs };
    return {
      status: ERROR_STATUS[e.code],
      body: { error: { code: e.code, message: e.message, field: e.field } },
      logs
    };
  } finally {
    Object.assign(console, keep);
  }
}

beforeEach(() => {
  process.env.CRM_MODE = "real";
});
afterEach(() => {
  wireCrmExecute(null);
  if (env.CRM_MODE === undefined) delete process.env.CRM_MODE;
  else process.env.CRM_MODE = env.CRM_MODE;
});

test("S1 soon: Mission consultants whose availability day lies from today to today plus withinDays, soonest first", async () => {
  const tool = fakeTool({
    mission: [
      res(11, 2, { realAvailability: day(30) }),
      res(12, 2, { realAvailability: day(0) }), // today: kept
      res(13, 2, { realAvailability: day(60) }), // the last day: kept
      res(14, 2, { realAvailability: day(61) }), // one day after: left out
      res(15, 2, { realAvailability: day(-1) }),
      res(16, 2, { realAvailability: "", availability: `${day(5)}T00:00:00+0100` }), // no real availability: the planned one
      res(17, 2, { realAvailability: day(90), availability: day(2) }) // the real availability wins, as on the PersonLine
    ]
  });
  const a = await readPeople(deps(tool), { kind: "soon", q: null, page: 1, withinDays: 60 });
  assert.deepEqual(
    a.people.map(p => [p.id, p.availability]),
    [
      ["resource:15", day(-1)],
      ["resource:12", day(0)],
      ["resource:16", day(5)],
      ["resource:11", day(30)],
      ["resource:13", day(60)]
    ]
  );
  for (const p of a.people) assert.deepEqual([p.kind, p.state], ["consultant", { code: 2, label: "Mission" }]);
  assert.equal(a.total, 5);
  assert.deepEqual(
    tool.calls.map(c => [c.action, c.input.resourceStates]),
    [["searchResources", 2]]
  );
  const b = await readPeople(deps(tool), { kind: "soon", q: "planner", page: 1, withinDays: 1 });
  assert.deepEqual(
    b.people.map(p => p.id),
    ["resource:15", "resource:12"],
    "withinDays 1: the overdue line, then today and tomorrow only"
  );
  const lastCall = tool.calls.at(-1);
  assert.ok(lastCall);
  assert.equal(lastCall.input.keywords, "planner", "q goes as CRM keywords");
  assert.deepEqual(
    [b.window, a.window],
    [
      { from: day(0), to: day(1) },
      { from: day(0), to: day(60) }
    ]
  );
});

test("S1 soon: today is the day in Brussels (23:30 UTC on 4 Dec is 5 Dec)", async () => {
  const tool = fakeTool({
    mission: [
      res(21, 2, { realAvailability: day(0) }),
      res(22, 2, { realAvailability: day(1) }),
      res(23, 2, { realAvailability: day(2) }),
      res(24, 2, { realAvailability: day(3) })
    ]
  });
  const a = await readPeople(deps(tool, new Date("2026-12-04T23:30:00Z")), {
    kind: "soon",
    q: null,
    page: 1,
    withinDays: 1
  });
  assert.deepEqual(
    a.people.map(p => [p.id, p.overdue]),
    [
      ["resource:21", true],
      ["resource:22", false],
      ["resource:23", false]
    ],
    "4 Dec is past, 5 and 6 Dec are in the window"
  );
});

test("S1 route: kind soon, withinDays defaults to 60, the answer says the window and the counts", async () => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date());
  const plus = n => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const tool = fakeTool({
    mission: [
      res(31, 2, { realAvailability: plus(60) }),
      res(32, 2, { realAvailability: plus(61) }),
      res(33, 2, { realAvailability: plus(3) })
    ]
  });
  wireCrmExecute(tool.execute);
  const r = await call({ kind: "soon" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(Object.keys(r.body).sort(), [
    "available",
    "complete",
    "mode",
    "people",
    "scanned",
    "total",
    "undated",
    "window",
    "withinDays"
  ]);
  assert.deepEqual(
    [r.body.mode, r.body.available, r.body.withinDays, r.body.total, r.body.scanned, r.body.undated, r.body.complete],
    ["real", true, 60, 2, 3, 0, true]
  );
  assert.deepEqual(
    r.body.people.map(p => p.id),
    ["resource:33", "resource:31"]
  );
  assert.deepEqual(r.body.window, { from: today, to: plus(60) });
});

test("S2 bench-soon: the bench first (newest first, as today), then the free-soon consultants", async () => {
  const tool = fakeTool({
    bench: [res(41, 1, { availability: "immediate" }), res(42, 1, { realAvailability: day(400) })],
    mission: [
      res(43, 2, { realAvailability: day(20) }),
      res(44, 2, { realAvailability: day(2) }),
      res(45, 2, { realAvailability: day(200) })
    ]
  });
  const a = await readPeople(deps(tool), { kind: "bench-soon", q: null, page: 1, withinDays: 60 });
  assert.deepEqual(
    a.people.map(p => [p.id, p.state.label]),
    [
      ["resource:41", "Bench"],
      ["resource:42", "Bench"],
      ["resource:44", "Mission"],
      ["resource:43", "Mission"]
    ]
  );
  assert.equal(a.total, 4);
  assert.deepEqual([a.scanned, a.complete, a.undated], [3, true, 0]);
  const bench = tool.calls.find(c => c.input.resourceStates === 1);
  assert.ok(bench);
  assert.deepEqual(
    [bench.input.sort, bench.input.order, bench.input.page, bench.input.maxResults],
    ["creationDate", "desc", 1, 50]
  );
  wireCrmExecute(tool.execute);
  const r = await call({ kind: "bench-soon", withinDays: 60 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(
    r.body.people.map(p => p.id),
    ["resource:41", "resource:42", "resource:44", "resource:43"]
  );
});

test("S3 a read of CRM stops at 10 calls of 50; scanned, complete and undated say what was read", async () => {
  const many = Array.from({ length: 1250 }, (_, i) =>
    res(1000 + i, 2, { realAvailability: i % 5 === 0 ? "to be confirmed" : day(i % 90) })
  );
  const big = fakeTool({ mission: many });
  const a = await readPeople(deps(big), { kind: "soon", q: null, page: 1, withinDays: 60 });
  assert.equal(big.calls.length, 10, "10 calls at most");
  assert.deepEqual(
    big.calls.map(c => [c.input.page, c.input.maxResults, c.input.resourceStates]),
    Array.from({ length: 10 }, (_, i) => [i + 1, 50, 2])
  );
  assert.deepEqual([a.scanned, a.complete, a.undated], [500, false, 100]);
  const small = fakeTool({ mission: many.slice(0, 120) });
  const b = await readPeople(deps(small), { kind: "soon", q: null, page: 1, withinDays: 60 });
  assert.deepEqual([small.calls.length, b.scanned, b.complete, b.undated], [3, 120, true, 24]);
  const exact = fakeTool({ mission: many.slice(0, 500) });
  const c = await readPeople(deps(exact), { kind: "soon", q: null, page: 1, withinDays: 60 });
  assert.deepEqual(
    [exact.calls.length, c.scanned, c.complete],
    [10, 500, true],
    "500 rows read in 10 calls is the whole list"
  );
  const noMeta = fakeTool({ mission: many.slice(0, 100), meta: false });
  const d = await readPeople(deps(noMeta), { kind: "soon", q: null, page: 1, withinDays: 60 });
  assert.deepEqual(
    [noMeta.calls.length, d.scanned, d.complete],
    [3, 100, true],
    "with no total, a short page ends the read"
  );
  const empty = fakeTool({ mission: [] });
  const e = await readPeople(deps(empty), { kind: "soon", q: null, page: 1, withinDays: 60 });
  assert.deepEqual([empty.calls.length, e.scanned, e.complete, e.total, e.people], [1, 0, true, 0, []]);
});

test("S3 a CRM failure on any page gives available false and no partial data", async () => {
  const many = Array.from({ length: 120 }, (_, i) => res(2000 + i, 2, { realAvailability: day(1) }));
  const tool = fakeTool({ mission: many });
  let n = 0;
  wireCrmExecute(async (a, i) => {
    n += 1;
    if (n === 2) return { errors: [{ status: "500" }] };
    return tool.execute(a, i);
  });
  const r = await call({ kind: "soon" });
  assert.deepEqual(r.body, { mode: "real", available: false, reason: "The CRM did not answer" });
  assert.ok(
    r.logs.every(l => !l.includes("Inventa")),
    "no record text in a log line"
  );
});

test("S4 page pages the kept list, 50 a page; total is the count of the kept list", async () => {
  const kept = Array.from({ length: 70 }, (_, i) => res(3000 + i, 2, { realAvailability: day(i % 40) }));
  const out = Array.from({ length: 30 }, (_, i) => res(4000 + i, 2, { realAvailability: day(100) }));
  const tool = fakeTool({ mission: [...kept, ...out] });
  const p1 = await readPeople(deps(tool), { kind: "soon", q: null, page: 1, withinDays: 60 });
  const p2 = await readPeople(deps(tool), { kind: "soon", q: null, page: 2, withinDays: 60 });
  const p3 = await readPeople(deps(tool), { kind: "soon", q: null, page: 3, withinDays: 60 });
  assert.deepEqual([p1.total, p1.people.length, p2.total, p2.people.length, p3.people.length], [70, 50, 70, 20, 0]);
  const days = [...p1.people, ...p2.people].map(p => p.availability);
  assert.deepEqual(days, [...days].sort(), "soonest first across pages");
  assert.equal(new Set([...p1.people, ...p2.people].map(p => p.id)).size, 70, "no line twice");
  assert.ok(
    tool.calls.every(c => c.input.page <= 10 && c.input.maxResults === 50),
    "page is not sent to CRM as is"
  );
});

test("S5 sample mode makes no call and answers as today; withinDays outside 1 to 365 or not whole is a 400", async () => {
  const tool = fakeTool({ mission: [res(51, 2, { realAvailability: day(1) })] });
  wireCrmExecute(tool.execute);
  process.env.CRM_MODE = "sample";
  for (const kind of ["soon", "bench-soon"]) {
    const r = await call({ kind, withinDays: 30 });
    assert.deepEqual([r.status, r.body], [200, { mode: "real", available: false, reason: "no CRM is connected" }]);
  }
  for (const bad of [0, 366, 1.5, "60", -3, true]) {
    for (const mode of ["sample", "real"]) {
      process.env.CRM_MODE = mode;
      const r = await call({ kind: "soon", withinDays: bad });
      assert.equal(r.status, 400, `${mode} ${JSON.stringify(bad)}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.error.field, "withinDays");
    }
  }
  assert.equal(tool.calls.length, 0, "no call to CRM");
  process.env.CRM_MODE = "real";
  for (const good of [1, 365]) assert.equal((await call({ kind: "bench-soon", withinDays: good })).status, 200);
});

test("Round 2: a Mission consultant whose availability day is past is kept with overdue true, before the future dates", async () => {
  const tool = fakeTool({
    bench: [res(61, 1, { availability: "immediate" })],
    mission: [
      res(62, 2, { realAvailability: day(10) }),
      res(63, 2, { realAvailability: day(-1) }), // yesterday: overdue
      res(64, 2, { realAvailability: day(0) }), // today: not overdue
      res(65, 2, { realAvailability: day(-400) }), // long past: overdue
      res(66, 2, { realAvailability: day(61) }), // after the window: left out
      res(67, 2, { realAvailability: "to be confirmed" }) // a text: undated, left out
    ]
  });
  const a = await readPeople(deps(tool), { kind: "soon", q: null, page: 1, withinDays: 60 });
  assert.deepEqual(
    a.people.map(p => [p.id, p.availability, p.overdue]),
    [
      ["resource:65", day(-400), true],
      ["resource:63", day(-1), true],
      ["resource:64", day(0), false],
      ["resource:62", day(10), false]
    ]
  );
  assert.deepEqual([a.total, a.scanned, a.undated], [4, 6, 1]);
  const b = await readPeople(deps(tool), { kind: "bench-soon", q: null, page: 1, withinDays: 60 });
  assert.deepEqual(
    b.people.map(p => [p.id, p.overdue]),
    [
      ["resource:61", false],
      ["resource:65", true],
      ["resource:63", true],
      ["resource:64", false],
      ["resource:62", false]
    ]
  );
  const old = await readPeople(deps(tool), { kind: "bench", q: null, page: 1 });
  assert.equal("overdue" in old.people[0], false, "kind bench keeps its line shape");
});
