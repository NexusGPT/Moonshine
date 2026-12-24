/* Contract tests of the search job, on a scratch database `zz_job-search-score_<pid>_<hex>` this file creates,
   migrates, seeds (state J1 + one invented need) and drops. No outside call: the judge is the AI step judge-profile run
   by server/ai/step.ts runStep, with the invented judge of _fixture-judge.ts or the canned runner of the settings.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/jobs/search-score/tests/search-job.test.ts */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { createDatabase } from "../../../db/index.ts";
import { loadState } from "../../../seed/index.ts";
import { createAppRouter } from "../../../router.ts";
import { judgeStep } from "./_fixture-judge.ts";
import { rankNeed } from "../../../domain/ranking/rank-need.ts";
import { orderPeople, markCounts } from "../../../domain/ranking/order.ts";
import { RULES, RULE_REASONS } from "../../../domain/ranking/constants.ts";
import { startSearchJob, launchJob, resumeOpenJobs, createSteps } from "../index.ts";
import { loadNeedContext } from "../need-context.ts";
import { samplePeople } from "../sources.ts";
import { TIME_ZONE } from "../constants.ts";
import { MARK } from "../../../usecases/setup/start.ts";
import { portOf } from "../../../../port-of.ts";
const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATE = join(HERE, "../../../migrations/run.ts");
const CHILD = join(HERE, "_child-run.ts");
const NOW = new Date("2026-12-03T10:00:00Z");
const judge = judgeStep({ delayMs: 150 });
type Published = {
  to: string;
  event: string;
  payload: { screens: string[]; id: string; profilesDone: number };
  t: number;
};
type Posted = {
  status: number | undefined;
  body: { ok: boolean; action: string; changes: { id: string; before: unknown }[]; error: { field: string } };
  ms: number;
};
let routerPort;

let adminUrl, scratchName, scratchUrl, db, server;
let member, otherMember; // { id, nexusIdentity }
let needSeq = 0;

const count = async (sql, params: string[] = []) => Number((await db.query(sql, params)).rows[0].n);

/** A fresh invented need of `member` with the three criteria of the J1 kind, unit = a CRM bench unit. */
async function newNeed() {
  needSeq += 1;
  const id = `need-jss-${needSeq}-${randomBytes(2).toString("hex")}`;
  const unit =
    (await db.query("select unit from crm_record where kind = 'consultant' and unit is not null order by id limit 1"))
      .rows[0]?.unit ?? null;
  await db.query(
    "insert into need (id, client_text, client_id, unit, owner_member_id, deadline, status, decider, created_at, sample) values ($1, $2, null, $3, $4, null, 'open', null, $5, true)",
    [
      id,
      "Contract & Claim Manager\nFive years in contract or claim management, a master.",
      unit,
      member.id,
      NOW.toISOString()
    ]
  );
  const crit = [
    [`${id}-c1`, "5 years in contract or claim management", "must-have", "experience"],
    [`${id}-c2`, "Master, technical, commercial or legal, or equivalent", "must-have", "studies"],
    [`${id}-c3`, "infrastructure projects", "nice-to-have", null]
  ];
  for (const [cid, text, priority, factor] of crit) {
    await db.query(
      "insert into criterion (id, need_id, text, priority, factor, origin, quote, confirmed_by_client, sample) values ($1, $2, $3, $4, $5, 'stated', null, false, true)",
      [cid, id, text, priority, factor]
    );
  }
  return id;
}

async function waitJob(jobId, { timeoutMs = 60_000 } = {}) {
  const t0 = Date.now();
  for (;;) {
    const r = (await db.query("select status, profiles_done, failure_reason from search_job where id = $1", [jobId]))
      .rows[0];
    if (r && (r.status === "done" || r.status === "failed")) return r;
    if (Date.now() - t0 > timeoutMs) throw new Error(`job ${jobId} still ${r?.status} after ${timeoutMs} ms`);
    await new Promise(res => setTimeout(res, 50));
  }
}

function spyPublish() {
  const events: Published[] = [];
  const fn = (to, e) => events.push({ to, ...e, t: Date.now() });
  return { fn, events };
}

function post(path, body, person) {
  return new Promise<Posted>((resolve, reject) => {
    const data = JSON.stringify(body);
    const t0 = performance.now();
    const req = http.request(
      {
        host: "127.0.0.1",
        port: routerPort,
        path,
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-app-test-person": person,
          "content-length": Buffer.byteLength(data)
        }
      },
      res => {
        const chunks: Buffer[] = [];
        res.on("data", c => chunks.push(c));
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            body: JSON.parse(Buffer.concat(chunks).toString("utf8")),
            ms: performance.now() - t0
          })
        );
      }
    );
    req.on("error", reject);
    req.end(data);
  });
}

describe("search job", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl, "DATABASE_URL is not set: these tests need the local Postgres");
    assert.ok(["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname), "tests run on the local Postgres only");
    scratchName = `zz_job_search_score_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(adminUrl);
    u.pathname = `/${scratchName}`;
    scratchUrl = u.toString();
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratchName}"`);
    await admin.end();
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: scratchUrl },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    db = createDatabase({ connectionString: scratchUrl, applicationName: "app-search-job-test" });
    await loadState("J1", { db, now: NOW, env: { APP_TWIN: "1" } });
    /* the job finds the sample people of an installation that has the sample agency */
    await db.query("insert into app_state (key, value) values ($1, '{}'::jsonb)", [MARK]);
    const members = (
      await db.query(
        `select b.id, b.identity from member b where exists (select 1 from membership m where m.member_id = b.id and m.effective_from <= current_date) order by b.id limit 2`
      )
    ).rows;
    assert.equal(members.length, 2, "state J1 holds two members with a team");
    [member, otherMember] = members;
    const router = await createAppRouter({ db, twin: true });
    server = http.createServer((req, res) =>
      router.handle(req, res, new URL(req.url ?? "/", `http://127.0.0.1:${routerPort}`))
    );
    await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
    routerPort = portOf(server);
  });

  after(async () => {
    // Let every job end before the database goes.
    const open = db ? await count("select count(*)::int as n from search_job where status in ('queued','running')") : 0;
    if (open) await new Promise(r => setTimeout(r, 3000));
    if (server) await new Promise(r => server.close(() => r(undefined)));
    if (db) await db.close();
    if (!scratchName) return;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratchName}" with (force)`);
    const left = (await admin.query("select count(*)::int as n from pg_database where datname = $1", [scratchName]))
      .rows[0].n;
    await admin.end();
    assert.equal(left, 0, "the scratch database is dropped");
  });

  it("T1 start: answers in under 300 ms with a job id, one row; a second start returns the running job", async () => {
    const needId = await newNeed();
    const a = await post("/api/actions/start-search-job", { needId }, member.nexusIdentity);
    assert.equal(a.status, 200, JSON.stringify(a.body));
    assert.ok(a.ms < 300, `answered in ${a.ms.toFixed(1)} ms`);
    assert.equal(a.body.ok, true);
    assert.equal(a.body.action, "start-search-job");
    const jobId = a.body.changes[0].id;
    assert.match(jobId, /^sj-\d{13}-[0-9a-f]{8}$/);
    assert.equal(a.body.changes[0].before, null);
    assert.equal(await count("select count(*)::int as n from search_job where need_id = $1", [needId]), 1);
    const status = (await db.query("select status from search_job where id = $1", [jobId])).rows[0].status;
    assert.ok(["queued", "running"].includes(status), `the search runs after the answer (status ${status})`);
    const b = await post("/api/actions/start-search-job", { needId }, member.nexusIdentity);
    assert.equal(b.status, 200);
    assert.equal(b.body.changes[0].id, jobId, "the second start returns the running job");
    assert.equal(await count("select count(*)::int as n from search_job where need_id = $1", [needId]), 1);
    const end = await waitJob(jobId);
    assert.equal(end.status, "done");
    assert.ok(end.profilesDone > 0);
    console.log(`T1: answered in ${a.ms.toFixed(1)} ms; job ${jobId} done with ${end.profilesDone} profiles`);
  });

  it("T2 one by one: each person is written and published as scored, first event before the last score; only the starter gets events", async () => {
    const needId = await newNeed();
    let judged = 0;
    const steps = createSteps({
      runStep: async (...a: Parameters<typeof judge>) => {
        const o = await judge(...a);
        judged += 1;
        return o;
      },
      now: () => NOW
    });
    const spy = spyPublish();
    let judgedAtFirstEvent: number | null = null;
    const publish = (to, e) => {
      if (e.event === "record.changed" && judgedAtFirstEvent === null) judgedAtFirstEvent = judged;
      spy.fn(to, e);
    };
    const r = await startSearchJob({ db, memberId: member.id, input: { needId }, publish, steps, now: () => NOW });
    const end = await waitJob(r.changes[0].id);
    assert.equal(end.status, "done");
    const people = await count("select count(*)::int as n from evaluation where need_id = $1", [needId]);
    const changed = spy.events.filter(e => e.event === "record.changed");
    assert.equal(changed.length, people, "one record.changed per written person");
    assert.ok(people >= 8, `people written: ${people}`);
    assert.ok(
      judgedAtFirstEvent !== null && judgedAtFirstEvent < people,
      `first event after ${judgedAtFirstEvent} of ${people} judged`
    );
    for (const e of changed) assert.deepEqual(e.payload.screens, ["people"]);
    const ids = new Set((await db.query("select id from evaluation where need_id = $1", [needId])).rows.map(x => x.id));
    for (const e of changed) assert.ok(ids.has(e.payload.id), "the event names a written evaluation");
    assert.ok(
      spy.events.every(e => e.to === member.id),
      "every event goes to the starter"
    );
    assert.ok(!spy.events.some(e => e.to === otherMember.id), "another person gets none");
    const rowsOk = await count(
      `select count(*)::int as n from evaluation e join person p on p.id = e.person_id join source s on s.person_id = e.person_id
      where e.need_id = $1 and p.sample and e.sample`,
      [needId]
    );
    assert.ok(rowsOk >= people, "person, evaluation and source rows exist, sample = true");
    const progress = spy.events.filter(e => e.event === "search-job.progress").map(e => e.payload.profilesDone);
    assert.deepEqual(
      progress,
      [...progress].sort((x, y) => x - y),
      "profilesDone only grows"
    );
    console.log(`T2: ${people} people, first record.changed after ${judgedAtFirstEvent} judged`);
  });

  it("T3 one failure: the failed profile is kept with its reason, the others continue", async () => {
    const needId = await newNeed();
    const failing = "test-person-05";
    const fail = createSteps({
      runStep: async (name, input) => {
        if (input.profileLines.some(l => l.includes("FAILME")))
          throw new Error('the AI task "judge-profile" timed out after 60000 ms');
        return judge(name, input);
      },
      findPeople: async a =>
        (await samplePeople(a)).map(p =>
          p.key === failing ? { ...p, person: { ...p.person, headline: `${p.person.headline ?? ""} FAILME` } } : p
        ),
      now: () => NOW
    });
    const r = await startSearchJob({
      db,
      memberId: member.id,
      input: { needId },
      publish: () => {},
      steps: fail,
      now: () => NOW
    });
    const end = await waitJob(r.changes[0].id);
    assert.equal(end.status, "done");
    const total = (await samplePeople({ db, unit: (await loadNeedContext(db, needId)).unit, now: () => NOW })).length;
    assert.equal(
      await count("select count(*)::int as n from evaluation where need_id = $1", [needId]),
      total,
      "every profile is kept"
    );
    const f = (
      await db.query("select reason_line from evaluation where need_id = $1 and person_id = $2", [needId, failing])
    ).rows[0];
    assert.ok(f, "the failed profile is kept");
    assert.match(f.reasonLine, /^Not scored: .*timed out after 60000 ms/);
    assert.equal(
      await count("select count(*)::int as n from score where need_id = $1 and person_id = $2", [needId, failing]),
      0,
      "no score for it"
    );
    assert.ok(
      (await count("select count(*)::int as n from score where need_id = $1", [needId])) > 0,
      "the others are scored"
    );
  });

  it("T4 resume: a job whose process ended resumes from its row and writes no person twice", async () => {
    const needId = await newNeed();
    const r = await db.query(
      "insert into search_job (id, need_id, started_by, status, profiles_done, failure_reason, started_at, sample) values ($1, $2, $3, 'queued', 0, null, $4, true) returning id",
      [`sj-${Date.now()}-resume01`, needId, member.id, NOW.toISOString()]
    );
    const jobId = r.rows[0].id;
    const child = spawn(process.execPath, [CHILD, jobId], {
      env: { ...process.env, DATABASE_URL: scratchUrl },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let out = "";
    child.stdout.on("data", c => (out += c));
    child.stderr.on("data", c => (out += c));
    const t0 = Date.now();
    while ((await count("select count(*)::int as n from evaluation where need_id = $1", [needId])) < 3) {
      if (Date.now() - t0 > 30_000) {
        child.kill("SIGKILL");
        throw new Error(`child wrote < 3 people in 30 s: ${out}`);
      }
      await new Promise(res => setTimeout(res, 20));
    }
    child.kill("SIGKILL");
    await new Promise(res => child.once("exit", res));
    const before = await count("select count(*)::int as n from evaluation where need_id = $1", [needId]);
    assert.equal(
      (await db.query("select status from search_job where id = $1", [jobId])).rows[0].status,
      "running",
      "the ended process left the job running"
    );
    let judged = 0;
    const steps = createSteps({
      runStep: async (...a: Parameters<typeof judge>) => {
        judged += 1;
        return judge(...a);
      },
      now: () => NOW
    });
    const launched: string[] = await resumeOpenJobs({ db, publish: () => {}, steps });
    assert.ok(launched.includes(jobId));
    const end = await waitJob(jobId);
    assert.equal(end.status, "done");
    const total = await count("select count(*)::int as n from evaluation where need_id = $1", [needId]);
    assert.equal(judged, total - before, `the resume judged ${judged}; ${before} were already written of ${total}`);
    assert.equal(
      await count(
        "select count(*)::int as n from (select person_id, kind from source where person_id in (select person_id from evaluation where need_id = $1) group by person_id, kind having count(*) > 1) d",
        [needId]
      ),
      0,
      "no person has two source rows of one kind"
    );
    assert.equal(end.profilesDone, total);
    console.log(`T4: ${before} written before the kill, ${judged} judged on resume, ${total} in all`);
  });

  it("T5 rules: a person at a client is ruled out with the reason, never scored; a must-have not met is set aside", async () => {
    const needId = await newNeed();
    const ctx = await loadNeedContext(db, needId);
    const mustHave = ctx.criteria.find(c => c.priority === "must-have");
    assert.ok(mustHave);
    const contradicted = "test-person-03";
    const steps = createSteps({
      runStep: async (name, input) => {
        const o = await judge(name, input);
        if (!input.profileLines.some(l => l.includes("CONTRADICT"))) return o;
        assert.ok(o.output && typeof o.output === "object" && "marks" in o.output && Array.isArray(o.output.marks));
        return {
          ...o,
          output: {
            ...o.output,
            marks: o.output.marks.map(m =>
              m.criterionId === mustHave.id
                ? { criterionId: m.criterionId, status: "not met", profileLine: input.profileLines[0] }
                : m
            )
          }
        };
      },
      findPeople: async a =>
        (await samplePeople(a)).map(p =>
          p.key === contradicted
            ? { ...p, person: { ...p.person, headline: `${p.person.headline ?? ""} CONTRADICT` } }
            : p
        ),
      now: () => NOW
    });
    const r = await startSearchJob({
      db,
      memberId: member.id,
      input: { needId },
      publish: () => {},
      steps,
      now: () => NOW
    });
    assert.equal((await waitJob(r.changes[0].id)).status, "done");
    const outs = (
      await db.query("select person_id, rule, reason from ruled_out where need_id = $1 order by person_id", [needId])
    ).rows;
    const atClient = outs.filter(o => o.rule === RULES.atClient);
    assert.ok(atClient.length >= 1, "at least one person works at a client");
    for (const o of atClient) {
      assert.equal(o.reason, RULE_REASONS.atClient);
      assert.equal(
        await count("select count(*)::int as n from score where need_id = $1 and person_id = $2", [needId, o.personId]),
        0,
        "never scored as kept"
      );
    }
    const mh = outs.find(o => o.personId === contradicted);
    assert.ok(mh, "the contradicted must-have person is set aside");
    assert.equal(mh.rule, RULES.mustHave);
    assert.equal(mh.reason, RULE_REASONS.mustHave);
    assert.equal(
      await count("select count(*)::int as n from score where need_id = $1 and person_id = $2", [needId, contradicted]),
      0
    );
    console.log(`T5: ruled out ${outs.map(o => `${o.personId}=${o.rule}`).join(", ")}`);
  });

  it("T6 score: the stored score and order equal what the ranking part computes from the same marks", async () => {
    const needId = await newNeed();
    await db.query(
      "insert into factor_level (id, need_id, factor, importance, weight, set_by, sample) values ($1, $2, 'experience', 'Critical', 4, 'member', true), ($3, $2, 'location', 'Ignored', 0, 'member', true)",
      [`${needId}-fl1`, needId, `${needId}-fl2`]
    );
    const r = await startSearchJob({
      db,
      memberId: member.id,
      input: { needId },
      publish: () => {},
      steps: createSteps({ runStep: judge, now: () => NOW }),
      now: () => NOW
    });
    assert.equal((await waitJob(r.changes[0].id)).status, "done");
    const ctx = await loadNeedContext(db, needId);
    const evs = (
      await db.query(
        "select e.person_id, e.marks, e.factor_marks, p.experiences, p.notice from evaluation e join person p on p.id = e.person_id where e.need_id = $1 and e.reason_line not like 'Not scored:%'",
        [needId]
      )
    ).rows;
    const expected = rankNeed({
      people: evs.map(e => ({
        id: e.personId,
        experiences: e.experiences,
        notice: e.notice,
        marks: e.marks,
        factorMarks: e.factorMarks,
        messages: []
      })),
      criteria: ctx.criteria,
      factorLevels: ctx.factorLevels,
      clients: ctx.clients,
      broughtBack: ctx.broughtBack,
      viewerMemberId: member.id,
      now: NOW.toISOString(),
      timeZone: TIME_ZONE
    });
    const stored = new Map<string, number>(
      (await db.query("select person_id, value from score where need_id = $1", [needId])).rows.map(s => [
        s.personId,
        s.value
      ])
    );
    const withScore = expected.ranked.filter(x => x.score !== null);
    assert.ok(withScore.length >= 5, `scored people: ${withScore.length}`);
    for (const x of withScore) assert.equal(stored.get(x.personId), x.score, `score of ${x.personId}`);
    assert.equal(stored.size, withScore.length, "one score row per kept scored person, none else");
    const marksOf = new Map<string, { criterionId: string; status: string }[]>(evs.map(e => [e.personId, e.marks]));
    const storedOrder = orderPeople(
      expected.ranked.map(x => ({
        personId: x.personId,
        score: stored.get(x.personId) ?? null,
        ...markCounts({ criteria: ctx.criteria, marks: marksOf.get(x.personId) ?? [] })
      }))
    ).map(x => x.personId);
    assert.deepEqual(
      storedOrder,
      expected.ranked.map(x => x.personId),
      "the order of the written people is the ranking part's order"
    );
    console.log(`T6: ${withScore.length} scores equal; order ${storedOrder.slice(0, 4).join(", ")}...`);
  });

  it("T7 sample: a runner's sample answer marks the evaluation and the score sample, for people who are not samples", async () => {
    const needId = await newNeed();
    const steps = createSteps({
      runStep: judgeStep({ sample: true }),
      findPeople: async a => (await samplePeople(a)).map(p => ({ ...p, person: { ...p.person, sample: false } })),
      now: () => NOW
    });
    const r = await startSearchJob({
      db,
      memberId: member.id,
      input: { needId },
      publish: () => {},
      steps,
      now: () => NOW
    });
    assert.equal((await waitJob(r.changes[0].id)).status, "done");
    const people = await count("select count(*)::int as n from evaluation where need_id = $1", [needId]);
    assert.ok(people > 0);
    assert.equal(
      await count("select count(*)::int as n from evaluation where need_id = $1 and sample", [needId]),
      people,
      "every evaluation is a sample"
    );
    assert.equal(
      await count("select count(*)::int as n from score where need_id = $1 and not sample", [needId]),
      0,
      "no score is taken for the model's own"
    );
  });

  it("T8 the default steps run judge-profile through the runner the settings name: the canned runner's sample answer marks no criterion of this need", async () => {
    const needId = await newNeed();
    const r = await startSearchJob({
      db,
      memberId: member.id,
      input: { needId },
      publish: () => {},
      steps: createSteps({ now: () => NOW }),
      now: () => NOW
    });
    assert.equal((await waitJob(r.changes[0].id)).status, "done");
    const rows = (await db.query("select reason_line from evaluation where need_id = $1", [needId])).rows;
    assert.ok(rows.length > 0);
    for (const x of rows) assert.match(x.reasonLine, /^Not scored: the judge step /);
  });

  it("refuses an unknown need (404, field needId) and a needId that is not text (400)", async () => {
    const a = await post("/api/actions/start-search-job", { needId: "need-none" }, member.nexusIdentity);
    assert.equal(a.status, 404);
    assert.equal(a.body.ok, false);
    assert.equal(a.body.error.field, "needId");
    const bad = await post("/api/actions/start-search-job", { needId: 7 }, member.nexusIdentity);
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.field, "needId");
  });

  it("launchJob of a running job returns the same run", async () => {
    const needId = await newNeed();
    const r = await startSearchJob({
      db,
      memberId: member.id,
      input: { needId },
      publish: () => {},
      steps: createSteps({ runStep: judge, now: () => NOW }),
      now: () => NOW
    });
    const job = (
      await db.query("select id, need_id, started_by, status, profiles_done from search_job where id = $1", [
        r.changes[0].id
      ])
    ).rows[0];
    const p1 = launchJob({ db, job, publish: () => {}, steps: createSteps() });
    const p2 = launchJob({ db, job, publish: () => {}, steps: createSteps() });
    assert.equal(p1, p2);
    await waitJob(job.id);
  });
});
