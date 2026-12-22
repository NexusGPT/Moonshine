/* The outside caller's address POST /api/schedule/<job> (routes/schedule/jobs.mjs) through the real router over HTTP
   (port 0, the port read back), on the fixture settings' connectors and a scratch database. Every value is invented.
   Run: node --test server/app/routes/schedule/schedule.test.mjs */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createAppRouter } from "../../router.mjs";
import { forgetConnectors } from "../../../connectors/registry.mjs";
import { scratchDatabase, putDoc, getDoc } from "../../schedule/tests/_scratch.mjs";
import { setScheduleClockForTests } from "./jobs.mjs";
import { portOf } from "../../../port-of.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SECRET = `invented-schedule-secret-${randomBytes(4).toString("hex")}`;
const NOW = new Date(2026, 11, 9, 12, 3);
const SEQ_NOW = new Date(
  "2026-12-09T11:03:00Z"
); /* 12:03 in Brussels: the send window of the sequences is Brussels time */
const DAYS = n => new Date(NOW.getTime() - n * 864e5).toISOString();
const SEQUENCES = () => ({
  list: [
    {
      id: "s1",
      name: "Planners, first touch",
      need: null,
      owner: "user-1",
      state: "active",
      sent: 1,
      steps: [
        { ch: "out", d: 0, b: "Hello {first}.", subj: "" },
        { ch: "out", d: 4, b: "{first}, a short follow-up.", subj: "" }
      ]
    }
  ],
  enrolled: { s1: ["roster-1"] },
  runs: {
    s1: {
      "roster-1": {
        steps: {
          0: {
            ch: "out",
            at: "15:42",
            on: DAYS(5),
            dry: false,
            channel: "email",
            to: "ysolde.vantreck@example.test",
            account: "acc-invented-1"
          }
        }
      }
    }
  },
  tests: []
});

const MEMBER_SQL =
  "insert into member (id, identity, identity_kind, name, unit, sample) values ('member-1', 'user-1', 'local', 'Ines Vandaal', null, false)"; /* the sequences' owner, invented */
let scratch, server, base, saved;

const call = (job, headers = {}, method = "POST") =>
  fetch(`${base}/api/schedule/${job}`, { method, headers }).then(async r => ({
    status: r.status,
    body: await r.json()
  }));

describe("POST /api/schedule/<job>", () => {
  before(async () => {
    saved = { settings: process.env.MOONSHINE_SETTINGS, secret: process.env.APP_TICK_SECRET };
    process.env.MOONSHINE_SETTINGS = "server/connectors/fixtures/settings.yaml";
    forgetConnectors();
    setScheduleClockForTests(() => NOW);
    scratch = await scratchDatabase();
    await scratch.db.query(MEMBER_SQL);
    const router = await createAppRouter({ db: scratch.db, roots: [HERE] });
    assert.equal(router.report().failed.length, 0, JSON.stringify(router.report().failed));
    server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
    base = `http://127.0.0.1:${portOf(server)}`;
  });
  after(async () => {
    await new Promise(r => server.close(() => r(undefined)));
    if (scratch) await scratch.drop();
    setScheduleClockForTests(null);
    forgetConnectors();
    for (const [k, v] of [
      ["MOONSHINE_SETTINGS", saved.settings],
      ["APP_TICK_SECRET", saved.secret]
    ])
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  beforeEach(async () => {
    process.env.APP_TICK_SECRET = SECRET;
    await putDoc(scratch.db, "x.sequences", SEQUENCES());
    await putDoc(scratch.db, "data", {
      v: 1,
      d: {
        people: [
          {
            id: "roster-1",
            firstName: "Ysolde",
            email: "ysolde.vantreck@example.test",
            linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck"
          }
        ]
      }
    });
  });

  it("without the secret, or with a wrong one, each of the three jobs answers 401 and runs nothing", async () => {
    for (const job of ["crm-copy", "searches", "sequences"]) {
      for (const headers of [{}, { "x-app-tick-secret": "invented-wrong-secret" }, { "x-app-tick-secret": "" }]) {
        const r = await call(job, headers);
        assert.equal(r.status, 401, `${job} ${JSON.stringify(headers)}`);
        assert.equal(r.body.error.code, "unauthenticated");
      }
    }
    assert.deepEqual((await getDoc(scratch.db, "x.sequences")).value, SEQUENCES());
  });

  it("with no secret set on the server: 503, naming the variable, never its value", async () => {
    delete process.env.APP_TICK_SECRET;
    const r = await call("sequences", { "x-app-tick-secret": SECRET });
    assert.equal(r.status, 503);
    assert.equal(r.body.error.code, "unavailable");
    assert.match(r.body.error.message, /APP_TICK_SECRET/);
    assert.ok(!JSON.stringify(r.body).includes(SECRET));
  });

  it("with the secret, sequences writes one dry-run send and moves the enrolment, as the timer does", async () => {
    setScheduleClockForTests(() => SEQ_NOW);
    try {
      const r = await call("sequences", { "x-app-tick-secret": SECRET });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.job, "sequences");
      assert.equal(r.body.ok, true);
      assert.match(r.body.note, /1 step due: 1 dry run, 0 sent/);
      const D = (await getDoc(scratch.db, "x.sequences")).value,
        rec = D.runs.s1["roster-1"].steps[1];
      assert.equal(rec.dry, true);
      assert.equal(rec.on, SEQ_NOW.toISOString());
      assert.equal(D.list[0].sent, 1, "a dry run is not counted as sent");
      const again = await call("sequences", { "x-app-tick-secret": SECRET });
      assert.match(again.body.note, /0 steps due/);
    } finally {
      setScheduleClockForTests(() => NOW);
    }
  });

  it("with the secret, searches and crm-copy run", async () => {
    await putDoc(scratch.db, "x.searches", [
      {
        name: "Planners at noon",
        src: "People search",
        f: { rep: "day", n: 1, at: "12:00" },
        at: DAYS(1),
        state: "Scheduled",
        fields: { key: { inc: ["planner"] } }
      }
    ]);
    const s = await call("searches", { "x-app-tick-secret": SECRET });
    assert.equal(s.status, 200);
    assert.equal(s.body.ok, true);
    assert.deepEqual((await getDoc(scratch.db, "x.searches")).value[0].ids, ["ps-1"]);
    const c = await call("crm-copy", { "x-app-tick-secret": SECRET });
    assert.equal(c.status, 200);
    assert.equal(c.body.ok, true);
  });

  it("an unknown job answers 404; a GET is no address", async () => {
    const r = await call("no-such-job", { "x-app-tick-secret": SECRET });
    assert.equal(r.status, 404);
    assert.equal(r.body.error.code, "not-found");
    const g = await call("sequences", { "x-app-tick-secret": SECRET }, "GET");
    assert.equal(g.status, 404);
  });
});
