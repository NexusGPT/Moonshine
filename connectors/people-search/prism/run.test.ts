/* A run of the core (server/app/routes/v3/people-run.ts) and the scheduled searches job (server/app/schedule/searches.ts) on
   this connector, counted where the money goes: at the stand-in of the service (recorded/stand-in.ts with S.pool: invented
   rows answered as the service does, every row returned charged, in S.charged). The connector's search() and searchCriteria()
   are planted in the core's one door under the fixture's name (server/app/found/people-connector.ts plantForTests), so a run
   reads its pages through searchCriteria(), as the app does, and the scheduled job through search(); a new connector made
   between two pages is a restart. On a real Postgres: a scratch database of this file (server/app/found/_harness.ts), dropped at the end.
   Nothing leaves this machine: any address but 127.0.0.1 throws. Invented people only.
   Run: node --test connectors/people-search/prism/run.test.ts */

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { fileURLToPath } from "node:url";
import create, { KEY_VAR, BASE_VAR, KEY_FILE_VAR, PAGE_VAR } from "./index.ts";
import { startStandIn } from "./recorded/stand-in.ts";
import { scratch } from "../../../server/app/found/_harness.ts";
import { ConnectorError, type ErrorCode } from "../../../server/connectors/errors.ts";
import { ApiError } from "../../../server/app/router.ts";
import { forgetSettings } from "../../../server/settings/load.ts";
import * as DOOR from "../../../server/app/found/people-connector.ts";
import * as RUN from "../../../server/app/routes/v3/people-run.ts";
import * as SIM from "../../../server/app/routes/v3/similar.ts";
import { ceilingOf } from "../../../server/app/similar/levels.ts";
import { createDatabase } from "../../../server/app/db/index.ts";
import { runSearches, searchInput } from "../../../server/app/schedule/searches.ts";

{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

const path = p => fileURLToPath(new URL(p, import.meta.url));
const KEY = ["invented", "prism", "run", "k3y", "0419"].join("-");
const S = await startStandIn();
/* the service's best people for any criteria, in order */
S.pool = Array.from({ length: 80 }, (_, n) => ({
  id: `per_${(n + 1).toString(16).padStart(24, "0")}`,
  name: `Invented Pool ${n + 1}`,
  headline: "Invented planner",
  location: null,
  linkedin_url: null,
  experience: [],
  education: [],
  skills: [],
  languages: []
}));
const prism = (extra = {}) =>
  create({
    settings: {},
    env: {
      [KEY_VAR]: KEY,
      [BASE_VAR]: S.base,
      [KEY_FILE_VAR]: path("./no-such-prism-key-file"),
      ...extra
    }
  });
/* a new connector in the core's door: nothing of an earlier one is left, as after a restart */
const plant = async (extra?) => {
  const c = await prism(extra);
  DOOR.plantForTests("fixture", "search", c.search);
  DOOR.plantForTests("fixture", "searchCriteria", c.searchCriteria);
  DOOR.plantForTests("fixture", "recountsLeftOut", c.recountsLeftOut);
};

let DB, JOBS;
before(async () => {
  DB = await scratch("prism-run", { found: false });
  const m = spawnSync(process.execPath, [path("../../../server/app/migrations/run.ts"), "up"], {
    env: { ...process.env, DATABASE_URL: DB.url },
    encoding: "utf8"
  });
  assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
  JOBS = createDatabase({ connectionString: DB.url }); /* the job writes in a transaction */
  process.env.MOONSHINE_SETTINGS = path("../../../server/connectors/fixtures/settings.yaml");
  forgetSettings();
});
after(async () => {
  DOOR.plantForTests();
  await S.stop();
  await JOBS?.close();
  if (DB) await DB.drop();
  delete process.env.MOONSHINE_SETTINGS;
  forgetSettings();
});
beforeEach(async () => {
  S.calls.length = 0;
  S.charged.length = 0;
  await DB.db.query(
    "delete from app_state where key like '@server/people%' or key like '@server/search-chain.%' or key = 'x.searches'"
  );
  await plant();
});

async function call(method, p, body?, params = {}) {
  const r = [...RUN.routes, ...SIM.routes].find(x => x.method === method && x.path === p);
  assert.ok(r, `${method} ${p} is a route`);
  const req = new IncomingMessage(new Socket());
  req.headers = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-prism-run" };
  const answer = await r.handler({
    req,
    res: new ServerResponse(req),
    url: new URL(`http://127.0.0.1${p}`),
    requestId: "prism-run",
    twin: false,
    params,
    query: new URLSearchParams(),
    db: DB.db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  });
  return JSON.parse(JSON.stringify(answer ?? null)); /* as it arrives over HTTP */
}
const start = extra =>
  call("POST", "/api/v3/people-search/run", { criteria: { fields: { loc: { inc: ["Antwerp"] } } }, ...extra });
const goOn = runId => call("POST", "/api/v3/people-search/run", { runId });
/* RUN_PAGES pages of a run, a request each, as the open screen asks them: the last answer, with the people of all of them */
const pagesOf = async a => {
  for (let i = 1; i < RUN.RUN_PAGES && a.status === "running" && !a.waiting; i++) {
    const b = await goOn(a.runId);
    a = { ...b, people: [...a.people, ...b.people] };
  }
  return a;
};
const startRun = async extra => pagesOf(await start(extra));
const kept = async runId =>
  (await DB.db.query("select value from app_state where key = $1", [RUN.RUN_PREFIX + runId])).rows[0].value;
const posts = () => S.calls.filter(c => c.method === "POST");
const ids = (from, to) => {
  assert.ok(S.pool);
  return S.pool.slice(from, to).map(p => p.id);
};

test("a run with 25 people already held asks the service to leave them out, and pays for none of them", async () => {
  const held = ids(0, 25); /* the service's 25 best for these criteria */
  const a = await startRun({ exclude: [...held, "crm-inv-7"], max: 10 });
  assert.deepEqual(
    posts()[0].body.exclude_person_ids,
    held,
    "the held people the service can name, left out before they are paid for"
  );
  assert.deepEqual(
    S.charged.filter(x => held.includes(x)),
    [],
    "none of the held people paid for"
  );
  assert.deepEqual([a.status, a.people.length, a.people.some(p => held.includes(p.id))], ["done", 10, false]);
});

test("the last page asks the service only for the room left: a run of 30 pays for 30", async () => {
  const a = await startRun({ max: 30 });
  assert.deepEqual(
    posts().map(c => c.body.max_results),
    [25, 5]
  );
  assert.deepEqual([a.status, a.progress.taken, S.charged.length], ["done", 30, 30]);
});

test("a run that reached its number says the service has more, and one read to its end does not", async () => {
  const a = await startRun({ max: 10 });
  assert.deepEqual([a.status, a.progress.found, a.progress.more], ["done", null, true]);
  let all = await call("POST", "/api/v3/people-search/run", { runId: a.runId, max: 1000 });
  while (all.status === "running") all = await goOn(a.runId);
  assert.deepEqual([all.status, all.progress.more], ["done", undefined]);
  assert.ok(all.progress.taken > 10);
});

test("people the checks left out are counted again on each page of the service, so a run says each of them once", async () => {
  const first = S.recorded("search-page1.json"),
    second = S.recorded("search-more.json");
  const removed = (n, shown) => [
    { requirement: "locations: Antwerp", not_met: n, not_shown: shown },
    { requirement: "languages: Dutch", not_met: 2, not_shown: 0 }
  ];
  S.script.push(
    { status: 200, body: { ...first, removed: removed(14, 3) } },
    { status: 200, body: { ...second, removed: removed(15, 3) } }
  );
  try {
    const a = await start({ max: 100 });
    assert.equal(a.progress.filtered, 17);
    const b = await goOn(a.runId);
    assert.equal(b.progress.filtered, 18);
    assert.deepEqual(
      b.progress.leftOutBy.map(x => [x.notMet, x.notShown]),
      [
        [15, 3],
        [2, 0]
      ]
    );
  } finally {
    S.script.length = 0;
  }
});

test("a run answers after its first page, so its people show while the next page is read", async () => {
  await plant({ [PAGE_VAR]: "2" });
  const a = await start({ max: 6 });
  assert.deepEqual([a.status, a.people.length, posts().length], ["running", 2, 1]);
  const b = await goOn(a.runId);
  assert.deepEqual([b.status, b.people.length, posts().length], ["running", 2, 2]);
  const t = await call("POST", "/api/v3/people-search/tick", {});
  assert.deepEqual([t.runs[0].status, t.runs[0].progress.taken], ["done", 6], "the tick still reads several");
});

test("a restart between pages: the run goes on with its own chain, from the cursor kept in its document", async () => {
  await plant({ [PAGE_VAR]: "2" });
  const a = await startRun({ max: 14 });
  assert.deepEqual([a.status, a.people.length], ["running", 2 * RUN.RUN_PAGES], "RUN_PAGES pages read");
  const { next } = await kept(a.runId);
  await plant({ [PAGE_VAR]: "2" });
  S.calls.length = 0;
  const b = await pagesOf(await goOn(a.runId));
  assert.equal(S.calls[0].path, `/api/v1/searches/${next}/more`, "more of the search of the page before");
  assert.deepEqual([b.status, b.progress.taken, b.error], ["done", 14, undefined]);
  assert.deepEqual(
    [new Set([...a.people, ...b.people].map(p => p.id)).size, S.charged.length],
    [14, 14],
    "nobody twice, nobody paid twice"
  );
});

test("two runs of the same criteria each go on with their own chain: the first one's next page pays for nobody it holds", async () => {
  await plant({ [PAGE_VAR]: "2" });
  const held = ids(0, 10);
  const a = await startRun({ max: 14, exclude: held }); /* its chain leaves out the 10 held */
  const b = await startRun({ max: 14 }); /* the same criteria, nobody held: another chain */
  const mine = new Set([...held, ...a.people.map(p => p.id)]),
    from = S.charged.length;
  const a2 = await pagesOf(await goOn(a.runId));
  assert.deepEqual(
    S.charged.slice(from).filter(x => mine.has(x)),
    [],
    "run A's next pages pay for nobody it holds or left out"
  );
  assert.deepEqual([a2.status, a2.progress.taken], ["done", 14]);
  const b2 = await pagesOf(await goOn(b.runId));
  assert.deepEqual([b2.status, new Set([...b.people, ...b2.people].map(p => p.id)).size], ["done", 14]);
});

test("a similar run pays for nobody it drops: the people it has seen and its place go to the service, never more than the room left, and the credit ceiling applies", async () => {
  const c = await prism();
  DOOR.plantForTests("fixture", "similar", c.similar);
  DOOR.plantForTests("fixture", "cost", c.cost);
  const pool = S.pool;
  assert.ok(pool);
  S.pool = pool.map((p, n) => ({
    ...p,
    location: n % 2 ? "Ghent, Flemish Region, Belgium" : "Ghent, Kentucky, United States"
  }));
  S.byPlace = true;
  try {
    const [seed, ...held] = ids(0, 6),
      filter = { countries: ["Belgium"], towns: ["Ghent"] };
    const est = await call("POST", "/api/v3/similar/estimate", { seeds: [{ id: seed }], depth: 2, max: 8 });
    assert.deepEqual(
      [est.ceiling, est.unit],
      [ceilingOf(8) * 25, "credits"],
      "the connector's cost: a call is at most a page of 25 people at 1 credit"
    );
    const a = await call("POST", "/api/v3/similar/run", {
      need: "need-inv-1",
      seeds: [{ id: seed }],
      depth: 2,
      max: 8,
      filter,
      exclude: held
    });
    await SIM.whenDone(a.runId);
    const b = await call("GET", "/api/v3/similar/run/:id", null, { id: a.runId });
    const asks = posts().filter(x => x.body?.like_person_ids);
    assert.ok(
      asks.length >= 1 && asks.every(x => x.body.requirements?.locations?.join("|") === "ghent, belgium"),
      "the place is asked of the service"
    );
    assert.ok(
      asks[0].body.exclude_person_ids.includes(seed) && held.every(x => asks[0].body.exclude_person_ids.includes(x)),
      "the seed and the held people are left out"
    );
    assert.ok(
      asks.every(x => x.body.max_results <= 8),
      "never more than the room left"
    );
    assert.equal(b.status, "done");
    assert.deepEqual(
      [b.people.length, b.dropped.place ?? 0, b.dropped.known],
      [8, 0, 0],
      "nobody dropped after being paid for"
    );
    assert.deepEqual([...new Set(S.charged)].sort(), b.people.map(p => p.id).sort(), "every person paid for is kept");
  } finally {
    S.pool = pool;
    S.byPlace = false;
  }
});

/* a scheduled search, run by the job at 12:03 on 9 December 2026 plus d days, each time with a new connector (a restart between) */
const ITEM = {
  name: "Invented planners, every day at noon",
  src: "People search",
  f: { rep: "day", n: 1, at: "12:00" },
  found: 0,
  fresh: 0,
  state: "Scheduled",
  need: 0,
  at: new Date(2026, 11, 8, 9, 0).toISOString(),
  fields: { key: { inc: ["planner"], exc: [] } }
};
const putSearches = v =>
  DB.db.query(
    "insert into app_state (key, value, updated_by) values ('x.searches', $1::jsonb, 'test'), ('x.needs', $2::jsonb, 'test') on conflict (key) do update set value = excluded.value",
    [JSON.stringify(v), JSON.stringify([{ need: "Invented planner", state: "running" }])]
  );
const chainDocs = async () =>
  (await DB.db.query("select value from app_state where key like '@server/search-chain.%'")).rows.map(r => r.value);
async function period(d, { minute = 3, ok = true } = {}) {
  const r = await runSearches({
    db: JOBS,
    peopleSearch: await prism(),
    now: new Date(2026, 11, 9 + d, 12, minute),
    periodMinutes: 5
  });
  assert.equal(r.ok, ok, r.note);
  return (await DB.db.query("select value from app_state where key = 'x.searches'")).rows[0].value[0];
}
const UNISSUED = ["00000000", "0000", "4000", "8000", "0000000000ff"].join(
  "-"
); /* a search id of the right shape that nobody was given */

test("a scheduled search's next period asks for more of the period before, not its first page again; new criteria start a new search that pays for nobody the search bought", async () => {
  await putSearches([ITEM]);
  const one = await period(0),
    [c1] = await chainDocs(),
    two = await period(1);
  assert.deepEqual(
    posts().map(c => c.path),
    ["/api/v1/searches", `/api/v1/searches/${c1.next}/more`]
  );
  assert.deepEqual([one.found, two.found, two.fresh], [25, 25, 25]);
  await putSearches([{ ...two, fields: { key: { inc: ["buyer"], exc: [] } } }]);
  const three = await period(2),
    last = posts().at(-1);
  assert.ok(last);
  assert.deepEqual(
    [last.path, last.body.exclude_person_ids],
    ["/api/v1/searches", ids(0, 50)],
    "new criteria: a new search, leaving out the 50 bought"
  );
  assert.deepEqual(
    [three.found, new Set(S.charged).size, S.charged.length],
    [25, 75, 75],
    "nobody paid twice over the three periods"
  );
});

test("a scheduled search whose answer was lost is asked again at the next tick with the same key and body, so it is paid once; the next period has its own key", async () => {
  await putSearches([ITEM]);
  S.script.push({ drop: true }, { drop: true });
  await period(0, { ok: false });
  await period(0, { minute: 8 });
  const [lost, , again] = posts();
  assert.deepEqual([again.idem, again.body], [lost.idem, lost.body]);
  await period(1);
  assert.notEqual(posts().at(-1)?.idem, lost.idem);
});

test("two runs of the job at once ask a due search once", async () => {
  await putSearches([ITEM]);
  S.script.push({ status: 200, body: S.recorded("search-page1.json"), delayMs: 200 });
  await Promise.all([period(0), period(0)]);
  assert.equal(posts().length, 1);
});

test("a cursor a caller writes on the search is never used: the job asks only cursors it keeps on the server", async () => {
  await putSearches([
    { ...ITEM, cursor: { of: JSON.stringify(searchInput(ITEM)), next: UNISSUED }, chain: { next: UNISSUED } }
  ]);
  await period(0);
  assert.deepEqual(
    posts().map(c => c.path),
    ["/api/v1/searches"]
  );
});

test("a cursor the service refuses for good (a search it does not know): that time fails once, the cursor is dropped, the next time starts a new search leaving out who the search bought", async () => {
  await putSearches([ITEM]);
  await period(0);
  await DB.db.query(
    "update app_state set value = jsonb_set(value, '{next}', to_jsonb($1::text)) where key like '@server/search-chain.%'",
    [UNISSUED]
  );
  const failed = await period(1, { ok: false });
  assert.deepEqual(
    [failed.state, failed.ranAt, (await chainDocs())[0].next],
    ["Failed", new Date(2026, 11, 10, 12, 0).toISOString(), null]
  );
  await period(1, { minute: 8 }); /* the timer's next tick of the same day: nothing is due */
  const again = await period(2);
  assert.deepEqual(
    posts().map(c => c.path),
    ["/api/v1/searches", `/api/v1/searches/${UNISSUED}/more`, "/api/v1/searches"],
    "the refused cursor is asked once, never again"
  );
  const lastPost = posts().at(-1);
  assert.ok(lastPost);
  assert.deepEqual(lastPost.body.exclude_person_ids, ids(0, 25));
  assert.deepEqual([again.state, new Set(S.charged).size, S.charged.length], ["Scheduled", 50, 50]);
});

test("a similar run with one language: the service filters by it before it charges, so nobody is paid for and then dropped as a language", async () => {
  const c = await prism();
  DOOR.plantForTests("fixture", "similar", c.similar);
  DOOR.plantForTests("fixture", "cost", c.cost);
  const pool = S.pool;
  assert.ok(pool);
  S.pool = pool.map((p, n) => ({ ...p, languages: n % 2 ? ["Dutch"] : ["English"] }));
  S.byLanguage = true;
  try {
    const [seed] = ids(0, 1);
    const a = await call("POST", "/api/v3/similar/run", {
      need: "need-inv-1",
      seeds: [{ id: seed }],
      depth: 1,
      max: 6,
      filter: { languages: ["Dutch"] }
    });
    await SIM.whenDone(a.runId);
    const b = await call("GET", "/api/v3/similar/run/:id", null, { id: a.runId });
    const asks = posts().filter(x => x.body?.like_person_ids);
    assert.ok(
      asks.length >= 1 &&
        asks.every(x => JSON.stringify(x.body.requirements?.languages) === JSON.stringify([{ language: "dutch" }])),
      "the language is asked of the service"
    );
    assert.deepEqual(
      [b.people.length, b.dropped.language ?? 0],
      [6, 0],
      "nobody dropped as a language after being paid for"
    );
    assert.deepEqual([...new Set(S.charged)].sort(), b.people.map(p => p.id).sort(), "every person paid for is kept");
  } finally {
    S.pool = pool;
    S.byLanguage = false;
  }
});

test("a similar run with more places than a search takes (each town with each country) is refused in words before anything is asked", async () => {
  const [seed] = ids(0, 1);
  const filter = {
    countries: ["Belgium", "France", "Spain", "Italy", "Germany", "Austria"],
    towns: ["Ghent", "Lyon", "Bilbao", "Turin", "Bonn"]
  };
  await assert.rejects(
    call("POST", "/api/v3/similar/run", { need: "need-inv-1", seeds: [{ id: seed }], depth: 1, max: 6, filter }),
    e => e instanceof ApiError && e.code === "invalid" && /25 or fewer/.test(e.message)
  );
  assert.equal(posts().length, 0);
});

test("a page whose search is still running when its reading fails stays the run's page: the next ask carries the same key, the service answers the same search, and it is paid once", async () => {
  const page = S.recorded("search-page1.json"),
    running = { ...page, status: "running", completed_at: null, credits_charged: null, results: null };
  S.script.push({ status: 202, body: running }, { drop: true }, { drop: true });
  const wait = RUN.WAIT.busyMs;
  RUN.WAIT.busyMs = 0;
  try {
    const a = await start({ max: 3 });
    assert.deepEqual([a.status, a.error], ["running", undefined], "a wait, not a failure");
    assert.equal(posts()[0].idem, `page-${a.runId}-0`, "the page's key is made of what the run's document keeps");
    S.script.push({ status: 200, body: page });
    const b = await goOn(a.runId);
    assert.deepEqual([b.status, b.progress.taken], ["done", 3]);
    const asks = posts();
    assert.equal(asks.length, 2);
    assert.equal(
      asks[0].idem,
      asks[1].idem,
      "the same key: the service answers the search it started, never a second one"
    );
  } finally {
    RUN.WAIT.busyMs = wait;
    S.script.length = 0;
  }
});

test("a page whose reading failed keeps its body for its retries: with max raised meanwhile, the retry asks the same size with the same key, so the service answers the same search", async () => {
  const page = S.recorded("search-page1.json"),
    running = { ...page, status: "running", completed_at: null, credits_charged: null, results: null };
  S.script.push({ status: 202, body: running }, { drop: true }, { drop: true });
  const wait = RUN.WAIT.busyMs;
  RUN.WAIT.busyMs = 0;
  try {
    const a = await start({ max: 3 });
    assert.equal(a.status, "running");
    S.script.push({ status: 200, body: page });
    await call("POST", "/api/v3/people-search/run", { runId: a.runId, max: 10 });
    const [p1, p2] = posts();
    assert.deepEqual(
      [p2.idem, p2.body],
      [p1.idem, p1.body],
      "the same key with the same body: never a key the service refuses as reused"
    );
    assert.equal((await kept(a.runId)).pageSize, undefined, "the page's size is let go once the page is read");
  } finally {
    RUN.WAIT.busyMs = wait;
    S.script.length = 0;
  }
});

test("a similar call whose search reading fails is asked again with the same key and body, its people kept and its credit counted once", async () => {
  const c = await prism();
  DOOR.plantForTests("fixture", "similar", c.similar);
  DOOR.plantForTests("fixture", "cost", c.cost);
  const sim = S.recorded("search-similar.json"),
    running = { ...sim, status: "running", completed_at: null, credits_charged: null, results: null };
  S.script.push({ status: 202, body: running }, { drop: true }, { drop: true }, { status: 200, body: sim });
  const retry = { ...SIM.SIMILAR_RETRY };
  if (SIM.SIMILAR_RETRY) SIM.SIMILAR_RETRY.waitMs = 0;
  try {
    const [seed] = ids(0, 1);
    const a = await call("POST", "/api/v3/similar/run", {
      need: "need-inv-1",
      seeds: [{ id: seed }],
      depth: 1,
      max: 6
    });
    await SIM.whenDone(a.runId);
    const b = await call("GET", "/api/v3/similar/run/:id", null, { id: a.runId });
    const asks = posts().filter(x => x.body?.like_person_ids);
    assert.equal(asks.length, 2, "asked again once");
    assert.deepEqual(
      [asks[1].idem, asks[1].body],
      [asks[0].idem, asks[0].body],
      "the same key and body: the service answers the search it started"
    );
    assert.equal(asks[0].idem, `similar-${a.runId}-1-${seed}`);
    assert.deepEqual(
      [b.people.length, b.seedsFailed, b.progress.answered, b.progress.credits],
      [sim.results.length, 0, 1, 25],
      "its people kept, one credit of a call counted"
    );
  } finally {
    if (SIM.SIMILAR_RETRY) Object.assign(SIM.SIMILAR_RETRY, retry);
    S.script.length = 0;
  }
});

test("a similar run keeps the people the service found for its places, wherever the place stands in their location, and no one else", async () => {
  const keeps = (place: string, location: string) =>
    SIM.failsFilter({ location }, { countries: [], towns: [place.toLowerCase()], languages: [] }) === null;
  const AUSTIN = "Austin, Texas, United States";
  for (const place of ["United States", "Austin", "Texas", "Austin, United States", "Austin Area, United States"])
    assert.ok(keeps(place, AUSTIN), place);
  assert.ok(keeps("Zürich", "Zurich, Switzerland"), "with or without its accents");
  assert.ok(keeps("Austria", "Austria"), "a location of one part");
  for (const place of ["Boston", "Austin, Canada", "United States, Austin", "Austria"])
    assert.ok(!keeps(place, AUSTIN), place);
  assert.ok(!keeps("Austin", ""), "no location");

  const c = await prism();
  DOOR.plantForTests("fixture", "similar", c.similar);
  DOOR.plantForTests("fixture", "cost", c.cost);
  const pool = S.pool;
  assert.ok(pool);
  S.pool = pool.map(p => ({ ...p, location: AUSTIN }));
  S.byPlace = true;
  try {
    const { runId } = await call("POST", "/api/v3/similar/run", {
      need: "need-inv-1",
      seeds: [{ id: ids(0, 1)[0] }],
      max: 5,
      filter: { towns: ["Austin Area, United States"] }
    });
    await SIM.whenDone(runId);
    const b = await call("GET", "/api/v3/similar/run/:id", null, { id: runId });
    assert.equal(b.people.length, 5, "everyone paid for is kept");
  } finally {
    S.pool = pool;
    S.byPlace = false;
  }
});

test('a similar run\'s language with its script ("Chinese - Simplified") keeps a person whose profile lists the language: the script cannot be checked, and is named', async () => {
  const filter = { countries: [], towns: [], languages: ["chinese - simplified"] };
  assert.equal(
    SIM.failsFilter({ languages: ["Chinese"] }, filter),
    null,
    "the language the service checked keeps them"
  );
  assert.equal(SIM.failsFilter({ languages: ["Dutch"] }, filter), "language");
  const c = await prism();
  DOOR.plantForTests("fixture", "similar", c.similar);
  DOOR.plantForTests("fixture", "cost", c.cost);
  const [seed] = ids(0, 1);
  const a = await call("POST", "/api/v3/similar/run", {
    need: "need-inv-1",
    seeds: [{ id: seed }],
    depth: 1,
    max: 3,
    filter: { languages: ["Chinese - Simplified"] }
  });
  await SIM.whenDone(a.runId);
  const b = await call("GET", "/api/v3/similar/run/:id", null, { id: a.runId });
  assert.ok(
    (b.notApplied || []).some(x => x.rule === "languageScript" && /not its script/.test(x.line)),
    "the script is named as not checked"
  );
});

test("a similar run that a refusal ends says why and keeps the people already found; one whose every call failed says why too", async () => {
  const c = await prism(),
    seeds = ids(0, 3).map(id => ({ id })),
    of = async similar => {
      DOOR.plantForTests("fixture", "similar", similar);
      DOOR.plantForTests("fixture", "cost", c.cost);
      const { runId } = await call("POST", "/api/v3/similar/run", { need: "need-inv-1", seeds, max: 100 });
      await SIM.whenDone(runId);
      return call("GET", "/api/v3/similar/run/:id", null, { id: runId });
    },
    refusal = (code: ErrorCode, message: string) => new ConnectorError(code, message);
  const found = [
    { id: "inv-found-1", name: "Invented Person", positions: [], education: [], skills: [], languages: [] }
  ];
  for (const [error, says] of [
    [refusal("refused", "the people search has no credits left for this"), /no credits left/],
    [refusal("refused", "the people search refused the key"), /refused this request/]
  ] as const) {
    let calls = 0;
    const b = await of(async () => {
      if (calls++) throw error;
      return { people: found };
    });
    assert.equal(b.status, "failed");
    assert.match(b.error, says);
    assert.equal(b.people.length, 1, "the person found before stays");
    assert.equal(calls, 2, "nothing is asked after the refusal");
  }
  const none = await of(async () => {
    throw refusal("invalid", "invented");
  });
  assert.deepEqual([none.status, none.people.length], ["failed", 0]);
  assert.match(none.error, /cannot read these criteria/);
  /* one seed that failed among others that answered: the run is done */
  let n = 0;
  const some = await of(async () => {
    if (!n++) throw refusal("not-found", "invented");
    return { people: found };
  });
  assert.deepEqual([some.status, some.seedsFailed, some.people.length], ["done", 1, 1]);
});

test("two requests advancing the same run at once (a continue and the tick): one holds the run's lease and asks the page, the other answers the run as it stands and asks nothing", async () => {
  const page = S.recorded("search-page1.json"),
    running = { ...page, status: "running", completed_at: null, credits_charged: null, results: null };
  S.script.push({ status: 202, body: running }, { drop: true }, { drop: true });
  const wait = RUN.WAIT.busyMs;
  RUN.WAIT.busyMs = 0;
  try {
    const a = await start({ max: 3 });
    assert.equal(a.status, "running");
    S.calls.length = 0;
    /* the service answers slowly, so the two requests overlap; the one refused with its key reused (as the service refuses a key whose
       body differs) would end the run failed */
    S.script.push(
      { status: 200, body: page, delayMs: 400 },
      { status: 409, body: { error: { code: "idempotency_key_reused", message: "invented" } } }
    );
    const [x, y] = await Promise.all([
      call("POST", "/api/v3/people-search/run", { runId: a.runId, max: 10 }),
      call("POST", "/api/v3/people-search/tick")
    ]);
    assert.equal(posts().filter(c => c.path === "/api/v1/searches").length, 1, "one request asked the page");
    const end = await kept(a.runId);
    assert.notEqual(end.status, "failed", "no failed run written over the other's progress");
    assert.equal(end.lease, undefined, "the lease is let go with the save");
    assert.ok([x.status, ...y.runs.map(r => r.status)].every(st => st !== "failed"));
  } finally {
    RUN.WAIT.busyMs = wait;
    S.script.length = 0;
  }
});

test("a similar call Prism took but whose readings all failed is counted toward the credit ceiling, said as paid but unread, and the next call that would pass the ceiling is not asked", async () => {
  const c = await prism();
  DOOR.plantForTests("fixture", "similar", c.similar);
  /* the price of a call (asked first) is 200 credits; the ceiling's basis (asked second) 25 a call: ceilingOf(1) = 12 calls, 300 credits,
     so one call of 200 fits and a second would pass it */
  let n = 0;
  DOOR.plantForTests("fixture", "cost", async () => ({ amount: n++ ? 25 : 200, unit: "credits" }));
  const sim = S.recorded("search-similar.json"),
    running = { ...sim, status: "running", completed_at: null, credits_charged: null, results: null };
  for (let i = 0; i < 3; i++) S.script.push({ status: 202, body: running }, { drop: true }, { drop: true });
  const retry = { ...SIM.SIMILAR_RETRY };
  SIM.SIMILAR_RETRY.waitMs = 0;
  try {
    const [s1, s2] = ids(0, 2);
    const a = await call("POST", "/api/v3/similar/run", {
      need: "need-inv-1",
      seeds: [{ id: s1 }, { id: s2 }],
      depth: 1,
      max: 1
    });
    await SIM.whenDone(a.runId);
    const b = await call("GET", "/api/v3/similar/run/:id", null, { id: a.runId });
    const asks = posts().filter(x => x.body?.like_person_ids);
    assert.ok(
      asks.length === 3 && asks.every(x => x.body.like_person_ids[0] === s1),
      "three asks of the first seed, none of the second"
    );
    assert.deepEqual([b.progress.credits, b.progress.paidUnread], [200, 1]);
    assert.match(b.note || "", /1 call was paid but its people could not be read/);
  } finally {
    Object.assign(SIM.SIMILAR_RETRY, retry);
    S.script.length = 0;
  }
});

test("the similar cost estimate refuses more places than a run takes, with the run's own words", async () => {
  const [seed] = ids(0, 1);
  const filter = {
    countries: ["Belgium", "France", "Spain", "Italy", "Germany", "Austria"],
    towns: ["Ghent", "Lyon", "Bilbao", "Turin", "Bonn"]
  };
  let runWords: string | null = null,
    estimateWords: string | null = null;
  try {
    await call("POST", "/api/v3/similar/run", { need: "need-inv-1", seeds: [{ id: seed }], depth: 1, max: 6, filter });
  } catch (e) {
    runWords = e.message;
  }
  try {
    await call("POST", "/api/v3/similar/estimate", { seeds: [{ id: seed }], depth: 1, max: 6, filter });
  } catch (e) {
    estimateWords = e instanceof ApiError && e.code === "invalid" ? e.message : `not refused: ${e.message}`;
  }
  assert.match(String(estimateWords), /25 or fewer/);
  assert.equal(estimateWords, runWords, "the same words as the run");
  const ok = await call("POST", "/api/v3/similar/estimate", {
    seeds: [{ id: seed }],
    depth: 1,
    max: 6,
    filter: { countries: ["Belgium"], towns: [] }
  });
  assert.ok(Number.isFinite(ok.ceiling), "25 places or fewer: the cost as before");
});
