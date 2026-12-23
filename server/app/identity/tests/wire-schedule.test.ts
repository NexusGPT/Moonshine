/* The outside caller's job addresses at the door (gate.ts): a request under /api/schedule/ goes to the scheduled-jobs
   connector's own handler (connectors/scheduled-jobs/caller) before the session rule and before the origin rule; the
   caller checks its own secret. A connector with no handler (the timer): the rules of a closed route, as before (a
   change from no page of the app: 403; signed out: 401), and nothing runs.
   In-process: the start's request handler over a real HTTP server on port 0, a stand-in router, a sign-in that counts
   every time it is asked. The secret is made at random for this run and never written down. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import { createRequestHandler } from "../gate.ts";
import { useSignIn } from "../signin.ts";
import createCaller, { SECRET_VAR, SECRET_HEADER } from "../../../../connectors/scheduled-jobs/caller/index.ts";
import createTimer from "../../../../connectors/scheduled-jobs/timer/index.ts";
import { portOf } from "../../../port-of.ts";
const SECRET = randomBytes(24).toString("hex");
const JOBS = ["crm-copy", "searches", "sequences"];
const servers: http.Server[] = [];
let asked = 0,
  routed = 0;
const ran: string[] = [];

const signIn = {
  personOf: async () => {
    asked += 1;
    return null;
  },
  sessionOf: async () => {
    asked += 1;
    return null;
  }
};
const app = {
  handle: (req, res) => {
    routed += 1;
    res.writeHead(200, { "content-type": "application/json" });
    res.end("{}");
  }
};

async function serve(scheduledJobs) {
  const handleApi = createRequestHandler({
    app,
    signIn,
    scheduledJobs,
    roots: [],
    productName: "Invented Product",
    env: { PORT: "1" }
  });
  const s = http.createServer((req, res) => handleApi(req, res, new URL(req.url ?? "/", "http://x")));
  await new Promise(ok => s.listen(0, "127.0.0.1", () => ok(undefined)));
  servers.push(s);
  return `http://127.0.0.1:${portOf(s)}`;
}

let callerBase, timerBase;
before(async () => {
  useSignIn(signIn, "spy");
  const caller = createCaller({ env: { [SECRET_VAR]: SECRET } });
  await caller.start({
    jobs: JOBS.map(name => ({ name, everyMinutes: 5 })),
    run: async name => {
      ran.push(name);
      return { ok: true };
    }
  });
  callerBase = await serve(caller);
  timerBase = await serve(createTimer({ env: {}, db: null }));
});
after(async () => {
  for (const s of servers) await new Promise(ok => s.close(() => ok(undefined)));
  useSignIn(null);
});

test("the right secret runs the job, with no session and without asking the sign-in", async () => {
  const r = await fetch(callerBase + "/api/schedule/searches", {
    method: "POST",
    headers: { [SECRET_HEADER]: SECRET }
  });
  assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual(await r.json(), { job: "searches", ok: true });
  assert.deepEqual(ran, ["searches"]);
  assert.equal(asked, 0, "the session rule was not asked");
  assert.equal(routed, 0, "the router was not asked");
});

test("a wrong or missing secret is refused and runs nothing; the sign-in is not asked", async () => {
  const wrong = await fetch(callerBase + "/api/schedule/crm-copy", {
    method: "POST",
    headers: { [SECRET_HEADER]: "invented-wrong-secret-0000" }
  });
  assert.equal(wrong.status, 401);
  assert.ok(!(await wrong.text()).includes(SECRET));
  const none = await fetch(callerBase + "/api/schedule/crm-copy", { method: "POST" });
  assert.equal(none.status, 401);
  const page = await fetch(callerBase + "/api/schedule/crm-copy", {
    method: "POST",
    headers: { [SECRET_HEADER]: SECRET, origin: "http://127.0.0.1:1" }
  });
  assert.equal(page.status, 403, "a page never starts a job");
  const get = await fetch(callerBase + "/api/schedule/crm-copy", { headers: { [SECRET_HEADER]: SECRET } });
  assert.equal(get.status, 405);
  assert.deepEqual(ran, ["searches"]);
  assert.equal(asked, 0);
});

test("a scheduled-jobs connector with no handler (the timer): the closed-route rules as before, nothing runs", async () => {
  const r = await fetch(timerBase + "/api/schedule/searches", { method: "POST", headers: { [SECRET_HEADER]: SECRET } });
  assert.equal(r.status, 403, "no page of the app: the origin rule");
  assert.equal(asked, 0);
  await fetch(timerBase + "/api/schedule/searches", {
    method: "POST",
    headers: { [SECRET_HEADER]: SECRET, origin: "http://127.0.0.1:1" }
  });
  assert.ok(asked > 0, "from the app's own page: the session rule is asked, as for every closed route");
  assert.deepEqual(ran, ["searches"], "no job ran");
});
