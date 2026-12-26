/* Stop, and one paid run a press, for a people search and a similar search (routes/v3/people-run.ts, similar.ts), counted at the
   connector: the fixture's, its functions planted in the core's one door. On a real Postgres: a scratch database of this file
   (_harness.ts), dropped at the end. No outside call: any fetch throws. Invented people only.
   Run: node --test server/app/found/stop.test.ts */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { fileURLToPath } from "node:url";
import { scratch } from "./_harness.ts";
import { ApiError } from "../router.ts";
import { forgetSettings } from "../../settings/load.ts";
import * as DOOR from "./people-connector.ts";
import * as RUN from "../routes/v3/people-run.ts";
import * as SIM from "../routes/v3/similar.ts";

globalThis.fetch = async () => {
  throw new Error("a test asked an outside address");
};
const at = p => fileURLToPath(new URL(p, import.meta.url));
let S;
before(async () => {
  S = await scratch("stop", { found: false });
  const m = spawnSync(process.execPath, [at("../migrations/run.ts"), "up"], {
    env: { ...process.env, DATABASE_URL: S.url },
    encoding: "utf8"
  });
  assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
  process.env.MOONSHINE_SETTINGS = at("../../connectors/fixtures/settings.yaml");
  forgetSettings();
});
after(async () => {
  DOOR.plantForTests();
  if (S) await S.drop();
  delete process.env.MOONSHINE_SETTINGS;
  forgetSettings();
});
beforeEach(() => {
  DOOR.plantForTests();
  DOOR.forgetConnectorCalls();
});

async function call(method, p, body?, { params = {}, user = "u-stop" } = {}) {
  const r = [...RUN.routes, ...SIM.routes].find(x => x.method === method && x.path === p);
  assert.ok(r, `${method} ${p} is a route`);
  const req = new IncomingMessage(new Socket());
  req.headers = { "x-vibe-auth-via": "session", "x-vibe-user-id": user };
  const answer = await r.handler({
    req,
    res: new ServerResponse(req),
    url: new URL(`http://127.0.0.1${p}`),
    requestId: "stop",
    twin: false,
    params,
    query: new URLSearchParams(),
    db: S.db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  });
  return JSON.parse(JSON.stringify(answer ?? null)); /* as it arrives over HTTP */
}
const fails = code => e => e instanceof ApiError && e.code === code;
const person = id => ({
  id,
  name: "Invented Person",
  headline: null,
  location: null,
  url: null,
  positions: [],
  education: [],
  skills: [],
  languages: []
});
const goOn = runId => call("POST", "/api/v3/people-search/run", { runId });
/* RUN_PAGES pages of a run, a request each, as the open screen asks them: the last answer, with the people of all of them */
const pagesOf = async a => {
  for (let i = 1; i < RUN.RUN_PAGES && a.status === "running" && !a.waiting; i++) {
    const b = await goOn(a.runId);
    a = { ...b, people: [...a.people, ...b.people] };
  }
  return a;
};
const startRun = async extra =>
  pagesOf(
    await call("POST", "/api/v3/people-search/run", { criteria: { fields: { loc: { inc: ["Antwerp"] } } }, ...extra })
  );
const runAt = id => call("GET", "/api/v3/people-search/run/:id", null, { params: { id } });
const stop = (body, o?) => call("POST", "/api/v3/people-search/run/stop", body, o);
/* a page of search() that stops its own run while it is read, at page stopAt */
const stopping = (stopAt, body) => {
  const asked: number[] = [];
  DOOR.plantForTests("fixture", "search", async ({ page }) => {
    asked.push(page);
    if (page === stopAt) await stop(body());
    return { people: [person(`inv-stop-${page}`)], total: null, next: page + 1 };
  });
  return asked;
};
test("Stop while a page is read: no later page is asked, the page's people are kept, and the run stays stopped", async () => {
  let runId = "";
  const asked = stopping(7, () => ({ runId }));
  const a = await startRun({ max: 50 });
  runId = a.runId;
  assert.deepEqual([a.status, asked.length], ["running", RUN.RUN_PAGES]);
  const b = await pagesOf(await goOn(runId));
  assert.deepEqual([b.status, asked.at(-1)], ["stopped", 7]);
  const g = await runAt(runId);
  assert.deepEqual([g.status, g.progress.taken, g.people.length], ["stopped", 7, 7]);
  await goOn(runId);
  await call("POST", "/api/v3/people-search/tick", {});
  assert.equal(asked.length, 7, "nothing asked after it");
});

test("Stop in a run's first request, before any answer named the run: by the key of its press", async () => {
  const key = "stop-first-1",
    asked = stopping(2, () => ({ key }));
  const c = await startRun({ max: 50, key });
  assert.deepEqual([c.status, c.people.length, asked], ["stopped", 2, [1, 2]]);
  assert.equal((await runAt(c.runId)).status, "stopped");
  await assert.rejects(stop({ key }, { user: "u-other" }), fails("invalid"), "another person's key names no run");
});

/* a similar search of two seeds, held in its first call until go() */
const heldSimilar = extra => {
  let entered = () => {},
    go = () => {};
  const inCall = new Promise<void>(ok => {
      entered = ok;
    }),
    gate = new Promise<void>(ok => {
      go = ok;
    });
  DOOR.plantForTests("fixture", "similar", async () => {
    entered();
    await gate;
    return { people: [person("inv-simstop-1")] };
  });
  const press = () =>
    call("POST", "/api/v3/similar/run", {
      need: "need-stop",
      seeds: [{ id: "inv-seed-1" }, { id: "inv-seed-2" }],
      max: 10,
      ...extra
    });
  return { press, inCall, go: () => go() };
};
const simAt = (id, o = {}) => call("GET", "/api/v3/similar/run/:id", null, { params: { id }, ...o });

test("Stop ends a similar search after the call it is in: no later call, its people kept, and it stays stopped", async () => {
  const s = heldSimilar({}),
    a = await s.press();
  await s.inCall;
  await stop({ runId: a.runId });
  s.go();
  await SIM.whenDone(a.runId);
  const g = await simAt(a.runId);
  assert.deepEqual(
    [g.status, DOOR.connectorCalls("fixture", "similar"), g.people.map(p => p.id)],
    ["stopped", 1, ["inv-simstop-1"]]
  );
});

test("the same press of a similar search sent again answers the run it started, never a second paid one", async () => {
  const s = heldSimilar({ key: "similar-press-1" }),
    a = await s.press(),
    again = await s.press();
  s.go();
  await Promise.all([a, again].map(x => SIM.whenDone(x.runId)));
  assert.deepEqual([again.runId, DOOR.connectorCalls("fixture", "similar")], [a.runId, 2], "one call a seed");
});

test("a similar search is its owner's alone: another member neither reads nor stops it", async () => {
  const s = heldSimilar({}),
    a = await s.press();
  s.go();
  await SIM.whenDone(a.runId);
  await assert.rejects(stop({ runId: a.runId }, { user: "u-other" }), fails("not-found"));
  await assert.rejects(simAt(a.runId, { user: "u-other" }), fails("not-found"));
});
