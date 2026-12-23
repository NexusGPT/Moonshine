/* Contract tests of the sequences part, against the REAL router over HTTP (a free port) on a scratch
   database `zz_api_sequences_<pid>_<hex>` (created, migrated, seeded with state J18 before each test, dropped).
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/sequences/tests/*.test.ts'
   AI: the step write-message through server/ai/step.ts runStep with api-outreach's invented runner (every value invented).
   Unipile: never called; outboundSendCount() must stay 0 and no message row is written by this part. */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../../../db/index.ts";
import { createAppRouter } from "../../../router.ts";
import { loadState } from "../../../seed/index.ts";
import { outboundSendCount } from "../../../../../connectors/messaging/unipile/lib/index.ts";
import { startWriteMessageDouble } from "../../outreach/tests/_write-message-double.ts";
import { enrolOnSend, stopOnReply, DEFAULT_SEQUENCE } from "../index.ts";
import {
  sequencesReadSchema,
  sequenceReadSchema,
  sequencePeopleReadSchema,
  followupsReadSchema
} from "../../../../../src/contracts/screens/api-sequences.ts";
import { writeMessageInputSchema } from "../../../../../src/contracts/screens/api-outreach.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROUTES = path.resolve(HERE, "../../../routes/sequences");
const MIGRATE = path.resolve(HERE, "../../../migrations/run.ts");
const freePort = () =>
  new Promise((ok, no) => {
    const s = net.createServer();
    s.once("error", no);
    s.listen(0, "127.0.0.1", () => {
      const a = s.address();
      const port = typeof a === "object" && a ? a.port : 0;
      s.close(() => ok(port));
    });
  }); /* a port free now, chosen by the system: two runs at once never share one */
const PORT = await freePort();
const LENA = "member-lena";
const RUBEN = "member-ruben";
const SEQ = "seq-hollisant";
const NEED = "need-hollisant";
const P = { matheo: "test-person-01", ines: "test-person-03", pj: "test-person-04", tibo: "test-person-10" };
const SECRET = `invented-tick-secret-${randomBytes(4).toString("hex")}`;
const DAY = 86_400_000;

let adminUrl;
let scratch;
let db;
let server;
let base;
let nexus;

async function call(
  method: string,
  route: string,
  {
    person = LENA,
    body,
    headers = {}
  }: { person?: string | null; body?: unknown; headers?: { [name: string]: string } } = {}
) {
  const res = await fetch(`${base}${route}`, {
    method,
    headers: {
      ...(person ? { "x-app-test-person": person } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: res.status, body: await res.json(), sql: res.headers.get("x-app-sql") };
}
const tickAt = (at: string, secret: string | null = SECRET) =>
  call("POST", "/api/actions/tick-sequence-enrolment", {
    person: null,
    body: { at },
    headers: secret === null ? {} : { "x-app-tick-secret": secret }
  });
const one = async (sql, params: string[] = []) => (await db.query(sql, params)).rows[0];
const count = async (sql, params: string[] = []) => Number((await one(sql, params)).n);
const soon = () => new Date(Date.now() + 60_000).toISOString().replace(/\.\d{3}Z$/, "Z");
const publish = () => call("POST", "/api/actions/publish-sequence", { body: { sequenceId: SEQ } });

describe("api-sequences", () => {
  before(async () => {
    assert.equal(process.env.APP_LIVE_SENDS, undefined, "APP_LIVE_SENDS must stay unset");
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl && ["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname), "local Postgres only");
    scratch = `zz_api_sequences_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(adminUrl);
    u.pathname = `/${scratch}`;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratch}"`);
    await admin.end();
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: u.toString() },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, m.stderr);
    db = createDatabase({ connectionString: u.toString(), applicationName: "app-sequences-test" });
    const router = await createAppRouter({ db, twin: true, roots: [ROUTES] });
    assert.equal(router.report().failed.length, 0, JSON.stringify(router.report().failed));
    server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(r => server.listen(PORT, "127.0.0.1", () => r(undefined)));
    base = `http://127.0.0.1:${PORT}`;
    nexus = await startWriteMessageDouble();
    Object.assign(process.env, { APP_TICK_SECRET: SECRET });
  });

  beforeEach(async () => {
    await loadState("J18", { db, now: new Date(), env: { APP_TWIN: "1" } });
    process.env.APP_TICK_SECRET = SECRET;
  });

  after(async () => {
    if (nexus) await nexus.close();
    if (server)
      await new Promise(r => {
        server.closeAllConnections();
        server.close(r);
      });
    if (db) await db.close();
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratch}" with (force)`);
    const left = await admin.query("select count(*)::int as n from pg_database where datname = $1", [scratch]);
    await admin.end();
    assert.equal(left.rows[0].n, 0, "a scratch database is left");
  });

  it("D1 the tick writes the drafts due and one alert each, and sends nothing", async () => {
    assert.equal((await publish()).status, 200);
    const messagesBefore = await count("select count(*) as n from message");
    const res = await tickAt(soon());
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const drafts = (
      await db.query(
        "select id, person_id, step, status, channel, text from message_draft where id like 'fu-%' order by person_id"
      )
    ).rows;
    assert.deepEqual(
      drafts.map(d => d.personId),
      [P.ines, P.pj],
      "one draft per person due; the person who replied gets none"
    );
    for (const d of drafts) {
      assert.equal(d.step, 2);
      assert.equal(d.status, "draft");
      assert.equal(d.channel, "LinkedIn");
      assert.ok(d.text.length > 0);
    }
    const alerts = (
      await db.query("select member_id, kind, target from alert where kind = 'follow-up due' order by id")
    ).rows;
    assert.equal(alerts.length, 2, "one alert per draft");
    assert.ok(alerts.every(a => a.memberId === LENA));
    assert.deepEqual(alerts.map(a => a.target.id).sort(), drafts.map(d => d.id).sort());
    assert.equal(await count("select count(*) as n from message"), messagesBefore, "the tick writes no message");
    assert.equal(outboundSendCount(), 0);
    // a repeat tick (the workflow retried) writes nothing more and asks the AI task nothing more
    const callsBefore = nexus.calls.length;
    assert.ok(callsBefore >= 2, "the first tick asked write-message once per person");
    const again = await tickAt(soon());
    assert.equal(again.status, 200);
    assert.equal(nexus.calls.length, callsBefore, "a repeat tick makes no write-message call");
    assert.equal(await count("select count(*) as n from message_draft where id like 'fu-%'"), 2);
    assert.equal(await count("select count(*) as n from alert where kind = 'follow-up due'"), 2);
    // the tick module never imports a send
    const src = readFileSync(path.resolve(HERE, "../tick.ts"), "utf8");
    assert.doesNotMatch(src, /adapters\/unipile|sendMessage|sendDrafts/);
  });

  it("T2 the tick sends the company of the person's open experience, null without one, and role and sector null", async () => {
    await db.query(
      "update person set experiences = (select coalesce(jsonb_agg(e || jsonb_build_object('endDate', '2024-06')), '[]'::jsonb) from jsonb_array_elements(experiences) e) where id = $1",
      [P.pj]
    );
    const openCompany = async id =>
      ((await one("select experiences from person where id = $1", [id])).experiences ?? []).find(
        e => e.endDate === null || e.endDate === undefined
      )?.company ?? null;
    const expected = await openCompany(P.ines);
    assert.ok(expected, "the seed gives Inès an open experience with a company");
    assert.equal(await openCompany(P.pj), null);
    assert.equal((await publish()).status, 200);
    const mark = nexus.calls.length;
    const res = await tickAt(soon());
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const bodies = nexus.calls.slice(mark).map(c => c.input);
    const bodyOf = async id => {
      const p = await one("select first_name, last_name from person where id = $1", [id]);
      const hits = bodies.filter(b => b?.person?.firstName === p.firstName && b?.person?.lastName === p.lastName);
      assert.equal(hits.length, 1, `one body for ${id}`);
      return hits[0];
    };
    const ines = await bodyOf(P.ines);
    const pj = await bodyOf(P.pj);
    assert.equal(ines.person.currentCompany, expected, "the open experience's company");
    assert.ok("currentCompany" in pj.person, "the key is sent when there is no open experience");
    assert.equal(pj.person.currentCompany, null);
    for (const b of [ines, pj]) {
      assert.equal(b.role, null);
      assert.equal(b.sector, null);
      assert.equal(writeMessageInputSchema.safeParse(b).success, true, JSON.stringify(b));
    }
  });

  it("D1b only the daily workflow may tick: secret unset 503, missing or wrong 401; a draft sequence ticks nothing", async () => {
    assert.equal((await tickAt(soon(), null)).status, 401);
    assert.equal((await tickAt(soon(), "wrong-secret")).status, 401);
    delete process.env.APP_TICK_SECRET;
    const unset = await tickAt(soon());
    assert.equal(unset.status, 503);
    assert.match(unset.body.error.message, /APP_TICK_SECRET/);
    process.env.APP_TICK_SECRET = SECRET;
    assert.equal((await tickAt(soon())).status, 200);
    assert.equal(
      await count("select count(*) as n from message_draft where id like 'fu-%'"),
      0,
      "the J18 sequence is a draft: nothing is due from it"
    );
  });

  it("D2 a reply stops the enrolment with the reason 'replied', and the tick writes nothing for that person", async () => {
    assert.equal((await publish()).status, 200);
    const other = await stopOnReply(db, { personId: P.ines, memberId: RUBEN });
    assert.equal(other.stopped.length, 0, "a reply on a colleague's account stops only that colleague's sequences");
    const out = await stopOnReply(db, { personId: P.ines, memberId: LENA });
    assert.deepEqual(
      out.stopped.map(s => s.id),
      [`${SEQ}-enr-${P.ines}`]
    );
    const e = await one("select stopped, next_due_at from sequence_enrolment where id = $1", [`${SEQ}-enr-${P.ines}`]);
    assert.equal(e.stopped, "replied");
    assert.equal(e.nextDueAt, null);
    await tickAt(soon());
    assert.equal(
      await count("select count(*) as n from message_draft where person_id = $1 and id like 'fu-%'", [P.ines]),
      0
    );
    assert.equal(
      await count("select count(*) as n from message_draft where person_id = $1 and id like 'fu-%'", [P.pj]),
      1
    );
    assert.equal(
      (await stopOnReply(db, { personId: P.ines, memberId: LENA })).stopped.length,
      0,
      "a repeat stops nothing more"
    );
  });

  it("D3 publish refuses a step with no text, then publishes once it has one", async () => {
    const save = text =>
      call("POST", "/api/actions/save-sequence-step", {
        body: {
          sequenceId: SEQ,
          number: 3,
          channel: "email",
          daysAfterPrevious: 7,
          text,
          stopRule: "Stops when the person replies"
        }
      });
    assert.equal((await save("")).status, 200);
    const refused = await publish();
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.code, "refused");
    assert.equal(refused.body.error.message, "Step 3 has no text. Fix it to publish.");
    assert.equal((await one("select status from sequence where id = $1", [SEQ])).status, "draft");
    const editor = await call("GET", `/api/screens/sequence?id=${SEQ}`);
    assert.equal(editor.body.data.canPublish, false);
    assert.equal(editor.body.data.problems[0].message, "Step 3 has no text. Fix it to publish.");
    assert.equal((await save("Hello {firstName}, a last note by mail about the role.")).status, 200);
    const ok = await publish();
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.deepEqual(ok.body.changes, [
      { record: "sequence", id: SEQ, field: "status", before: "draft", after: "published" }
    ]);
    const read = await call("GET", `/api/screens/sequence?id=${SEQ}`);
    assert.equal(read.body.data.sequence.status, "published");
    assert.equal(read.body.data.steps.length, 3);
    assert.equal(read.body.data.steps[2].channel, "email");
    assert.equal(read.body.data.steps[2].waitDays, 7);
    // a colleague cannot publish Lena's sequence
    assert.equal(
      (await call("POST", "/api/actions/publish-sequence", { person: RUBEN, body: { sequenceId: SEQ } })).status,
      404
    );
  });

  it("D4 each follow-up needs a click: the tick's drafts wait in Follow-ups due, none is sent", async () => {
    assert.equal((await publish()).status, 200);
    await tickAt(soon());
    const r = await call("GET", "/api/screens/followups");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const rows = r.body.data.rows;
    assert.equal(rows.length, 2);
    assert.ok(rows.every(x => x.needsClick === true && x.status === "draft" && x.step === 2));
    assert.deepEqual(rows.map(x => x.person.id).sort(), [P.ines, P.pj]);
    assert.equal(r.body.data.approveAllCount, 2);
    assert.equal(r.body.data.sent.length, 0, "nothing was sent without a click");
    assert.equal(await count("select count(*) as n from message_draft where id like 'fu-%' and status <> 'draft'"), 0);
  });

  it("D5 the default wait is 7 days and can be changed per sequence", async () => {
    assert.equal(DEFAULT_SEQUENCE.delayDays, 7);
    const sentAt = "2026-12-03T10:00:00Z";
    // a need with no sequence yet: the first send creates its sequence with the 7-day default
    await db.query(
      "insert into need (id, client_text, client_id, unit, owner_member_id, deadline, status, decider, created_at, sample) values ('need-zz-wait', 'Invented role', null, null, $1, null, 'open', null, now(), false)",
      [LENA]
    );
    const first = await enrolOnSend(db, { personId: P.tibo, needId: "need-zz-wait", step: 1, sentAt });
    assert.ok(first);
    assert.equal(first.created, true);
    assert.equal(
      (await one("select default_delay_days from sequence where id = $1", [first.sequenceId])).defaultDelayDays,
      7
    );
    assert.equal(first.enrolment.currentStep, 2);
    assert.ok(first.enrolment.nextDueAt);
    assert.equal(Date.parse(first.enrolment.nextDueAt) - Date.parse(sentAt), 7 * DAY);
    // the same sequence with its own wait of 10 days
    await db.query("update sequence set default_delay_days = 10 where id = $1", [first.sequenceId]);
    const ten = await enrolOnSend(db, { personId: P.matheo, needId: "need-zz-wait", step: 1, sentAt });
    assert.ok(ten);
    assert.ok(ten.enrolment.nextDueAt);
    assert.equal(Date.parse(ten.enrolment.nextDueAt) - Date.parse(sentAt), 10 * DAY);
    // a step's own days win over the default
    await db.query(
      "insert into sequence_step (id, sequence_id, number, channel, days_after_previous, text, stop_rule, sample) values ($1, $2, 2, 'LinkedIn', 4, 'Invented follow-up', null, false)",
      [`${first.sequenceId}-step-2`, first.sequenceId]
    );
    const four = await enrolOnSend(db, { personId: P.ines, needId: "need-zz-wait", step: 1, sentAt });
    assert.ok(four);
    assert.ok(four.enrolment.nextDueAt);
    assert.equal(Date.parse(four.enrolment.nextDueAt) - Date.parse(sentAt), 4 * DAY);
    // the last step sent: the enrolment is done
    const last = await enrolOnSend(db, { personId: P.ines, needId: "need-zz-wait", step: 2, sentAt });
    assert.ok(last);
    assert.equal(last.enrolment.stopped, "done");
    // a person who replied never restarts
    const replied = await enrolOnSend(db, { personId: P.matheo, needId: NEED, step: 1, sentAt });
    assert.ok(replied);
    assert.equal(replied.enrolment.stopped, "replied");
  });

  it("D6 the four screen reads, one SQL statement each, every payload in its schema", async () => {
    assert.equal((await publish()).status, 200);
    await tickAt(soon());
    const reads: [string, import("zod").ZodType][] = [
      ["/api/screens/sequences", sequencesReadSchema],
      [`/api/screens/sequence?id=${SEQ}`, sequenceReadSchema],
      [`/api/screens/sequence-people?id=${SEQ}`, sequencePeopleReadSchema],
      ["/api/screens/followups", followupsReadSchema]
    ];
    type Screen = {
      rows: {
        label: string;
        replyRate: { replied: number };
        person: { name: string };
        due: boolean;
        followUp?: { status: string };
        stopped: string;
        account?: { product: string };
      }[];
      dueToday: unknown[];
      steps: unknown[];
      sequence: { defaultDelayDays: number };
      stoppedCounts: { replied: number };
    };
    const out: Record<string, Screen> = {};
    for (const [route, schema] of reads) {
      const r = await call("GET", route);
      assert.equal(r.status, 200, `${route}: ${JSON.stringify(r.body)}`);
      assert.equal(r.sql, "1", `${route} runs one statement`);
      assert.ok(schema.safeParse(r.body).success, route);
      out[r.body.screen] = r.body.data;
    }
    assert.equal(out.sequences.rows[0].label, "Hollisant, 3 steps"); // the J18 sample sequence has 3 steps (signed J18.1)
    assert.equal(out.sequences.rows[0].replyRate.replied, 1);
    assert.equal(out.sequences.dueToday.length, 2);
    assert.equal(out.sequence.steps.length, 3);
    assert.equal(out.sequence.sequence.defaultDelayDays, 7);
    const people = out["sequence-people"];
    assert.ok(people.rows.some(x => x.person.name.startsWith("Inès") && x.due && x.followUp?.status === "draft"));
    assert.ok(people.rows.some(x => x.stopped === "replied"));
    assert.equal(people.stoppedCounts.replied, 1);
    assert.equal(out.followups.rows[0].account?.product, "LinkedIn");
    // another member: 404 on Lena's sequence, own empty list
    assert.equal((await call("GET", `/api/screens/sequence?id=${SEQ}`, { person: RUBEN })).status, 404);
    assert.equal((await call("GET", "/api/screens/sequences", { person: RUBEN })).body.data.rows.length, 0);
    assert.equal((await call("GET", "/api/screens/sequences", { person: null })).status, 401);
  });

  it("D7 at the end of the suite: 0 outbound send calls, no send import in this part", () => {
    assert.equal(outboundSendCount(), 0);
    const dir = path.resolve(HERE, "..");
    for (const f of readdirSync(dir).filter(x => /\.(ts|mjs)$/.test(x)))
      assert.doesNotMatch(readFileSync(path.join(dir, f), "utf8"), /adapters\/unipile/, f);
  });
});
