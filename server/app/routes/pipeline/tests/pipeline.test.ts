/* Contract tests of the api-pipeline part, against the real router on a scratch database seeded with
   journey states J5, J21, J27 and J1 (each test loads its own state).
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/routes/pipeline/**\/*.test.ts' */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { STAGES } from "../../../../../src/contracts/base.ts";
import {
  pipelineReadSchema,
  pipelineListReadSchema,
  weeklyReviewReadSchema,
  candidateCrmReadSchema,
  homeReadSchema,
  STAGE_KEYS
} from "../../../../../src/contracts/screens/api-pipeline.ts";
import { readPipeline } from "../../../usecases/pipeline/read-pipeline.ts";
import { readHome } from "../../../usecases/pipeline/read-home.ts";
import { undoCrmRecord } from "../../../usecases/pipeline/undo-crm-record.ts";
import { MARK } from "../../../usecases/setup/start.ts";
import { createCrmSampleAdapter } from "../../../../../connectors/crm/sample/lib/index.ts";
import { scratch, serve, call, spyEvents, counting } from "./_harness.ts";

const LENA = "member-lena";
const HELENE = "partner-helene";
const NEED = "need-hollisant";
const P = {
  matheo: "test-person-01",
  ines: "test-person-03",
  pieterJan: "test-person-04",
  casper: "test-person-06",
  silvan: "test-person-08",
  noor: "test-person-11"
};
const entryOf = person => `pe-${NEED}-${person}`;

let s;
let srv;
const get = (who, p) => call(srv.base, who, "GET", p);
const post = (who, action, body) => call(srv.base, who, "POST", `/api/actions/${action}`, body);
const entry = async id =>
  (await s.db.query("select stage, stage_dates, interview_at, notes from pipeline_entry where id = $1", [id])).rows[0];
const meOf = async (memberId: string, role: "member" | "partner" = "member", teamId: string = "team-harbour") => ({
  member: { id: memberId, nexusIdentity: `nexus-${memberId}`, name: memberId, unit: null, sample: true },
  role,
  team: { id: teamId, name: "Harbour", entityId: "entity-test", partnerId: null, sample: true },
  access: "test"
});
const cardNames = col => col.cards.map(c => c.personId);

describe("api-pipeline", () => {
  before(async () => {
    s = await scratch();
    srv = await serve(s.db);
    assert.deepEqual(srv.report().failed, []);
  });
  after(async () => {
    if (srv) await srv.close();
    if (s) assert.equal(await s.drop(), 0, "a scratch database is left");
  });

  it("move: writes the stage and its date and publishes one pipeline-entry.moved event", async () => {
    await s.load("J5");
    const before = await get(LENA, "/api/screens/pipeline");
    assert.equal(before.body.data.interviews.label, "0 of 5");
    const at = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    const spy = spyEvents();
    const r = await post(LENA, "move-pipeline-entry", {
      entryId: entryOf(P.matheo),
      stage: "Interview",
      interviewAt: at
    });
    spy.off();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const row = await entry(entryOf(P.matheo));
    assert.equal(row.stage, "Interview");
    assert.equal(row.stageDates.Interview, r.body.at, "the stage date is the move's moment");
    assert.ok(row.stageDates.Sourced, "earlier stage dates stay");
    const moved = spy.seen.filter(e => e.event === "pipeline-entry.moved");
    assert.equal(moved.length, 1, "one moved event");
    assert.deepEqual(moved[0].payload, {
      entryId: entryOf(P.matheo),
      needId: NEED,
      personId: P.matheo,
      from: "Sourced",
      to: "Interview"
    });
    const after = await get(LENA, "/api/screens/pipeline");
    assert.equal(after.body.data.interviews.label, "1 of 5");
    assert.ok(cardNames(after.body.data.columns.find(c => c.stage === "Interview")).includes(P.matheo));
  });

  it("board: one query, seven columns in Moonshine's stage order, a kept person comes back under Sourced", async () => {
    await s.load("J5");
    const now = new Date().toISOString();
    await s.db.query(
      "insert into decision (id, need_id, person_id, member_id, kind, reason, at, sample) values ('dec-t-noor', $1, $2, $3, 'keep', null, $4, true)",
      [NEED, P.noor, LENA, now]
    );
    await s.db.query(
      "insert into pipeline_entry (id, person_id, need_id, member_id, stage, stage_dates, interview_at, notes, sample) values ('pe-t-noor', $1, $2, $3, 'Sourced', $4::jsonb, null, null, true)",
      [P.noor, NEED, LENA, JSON.stringify({ Sourced: now })]
    );
    const r = await get(LENA, "/api/screens/pipeline");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(pipelineReadSchema.safeParse(r.body).success, "shape ScreenRead<pipeline>");
    assert.equal(r.sql, 2, "identity's statement + ONE board statement");
    assert.deepEqual(
      r.body.data.columns.map(c => c.stage),
      [...STAGES]
    );
    assert.deepEqual(
      r.body.data.columns.map(c => c.key),
      STAGES.map(st => STAGE_KEYS[st])
    );
    assert.ok(r.body.data.columns.map(c => c.key).includes("in-the-crm"));
    assert.ok(cardNames(r.body.data.columns[0]).includes(P.noor), "the kept person stands under Sourced");
    const port = counting(s.db);
    await readPipeline({ db: port, me: await meOf(LENA), scope: "me", now: r.body.at, needId: null });
    assert.equal(port.n, 1, "the board read is one statement");
    const again = await get(LENA, "/api/screens/pipeline");
    assert.ok(r.ms < 800 && again.ms < 300, `speed ${r.ms} / ${again.ms} ms`);
  });

  it("weekly review: lists the entries with no move for 7 days; a Lost (skip with reason) counts as reviewed", async () => {
    await s.load("J21");
    const board = await get(LENA, "/api/screens/pipeline");
    assert.equal(board.body.data.stuck.label, "no move for 7 days: 3 people");
    const list = await get(LENA, "/api/screens/pipeline-list?filter=stuck");
    assert.ok(pipelineListReadSchema.safeParse(list.body).success);
    assert.equal(
      list.body.data.groups.reduce((n, g) => n + g.rows.length, 0),
      3
    );
    const r0 = await get(LENA, "/api/screens/weekly-review");
    assert.ok(weeklyReviewReadSchema.safeParse(r0.body).success, JSON.stringify(r0.body).slice(0, 300));
    assert.deepEqual(r0.body.data.queue.map(c => c.personId).sort(), [P.matheo, P.pieterJan, P.casper].sort());
    assert.equal(r0.body.data.progress.label, "0 of 3 reviewed");
    const started = new Date(Date.now() - 60_000).toISOString();
    await s.db.query(
      "insert into review_session (id, kind, scope, led_by, started_at, ended_at, people_covered, sample) values ('rs-t', 'weekly', 'me', $1, $2, null, 0, true)",
      [LENA, started]
    );
    await s.db.query(
      "insert into decision (id, need_id, person_id, member_id, kind, reason, at, sample) values ('dec-t-pj', $1, $2, $3, 'skip', 'No answer after three tries', now(), true)",
      [NEED, P.pieterJan, LENA]
    );
    const r1 = await get(LENA, "/api/screens/weekly-review?session=rs-t");
    assert.equal(r1.status, 200, JSON.stringify(r1.body));
    assert.equal(r1.body.data.progress.label, "1 of 3 reviewed");
    assert.deepEqual(
      r1.body.data.summary.map(l => [l.outcome, l.reason]),
      [["Lost", "No answer after three tries"]]
    );
    const after = await get(LENA, "/api/screens/pipeline");
    assert.ok(
      after.body.data.stopped.some(c => c.personId === P.pieterJan),
      "Lost stands in the stopped group"
    );
    assert.equal(after.body.data.stuck.count, 2);
  });

  it("a third presentation for one client request is refused with 'Ask the client for a third place'", async () => {
    await s.load("J21");
    const ok = await post(LENA, "move-pipeline-entry", { entryId: entryOf(P.matheo), stage: "Presented" });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const third = await post(LENA, "move-pipeline-entry", { entryId: entryOf(P.ines), stage: "Presented" });
    assert.equal(third.status, 422);
    assert.equal(third.body.error.code, "refused");
    assert.match(third.body.error.message, /Two profiles at most\. Ask the client for a third place/);
    assert.equal((await entry(entryOf(P.ines))).stage, "Contacted", "the refused card keeps its stage");
    const board = await get(LENA, "/api/screens/pipeline");
    assert.deepEqual(
      board.body.data.columns.map(c => c.stage),
      ["Sourced", "Contacted", "Replied", "Interview", "In the CRM", "Presented", "Accepted"]
    );
    assert.equal(board.body.data.needs[0].full, true);
  });

  it("CRM: notes stay in Moonshine and go to CRM through the sample adapter; after the record CRM wins; sample row; undo", async () => {
    await s.load("J21");
    const notes = "Strong on claims, Dutch to check";
    const r = await post(LENA, "write-crm-record", { personId: P.matheo, needId: NEED, notes });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.undoId, "the record id comes back as the undo id");
    const row = await entry(entryOf(P.matheo));
    assert.equal(row.notes, notes, "the notes stay in Moonshine");
    assert.equal(row.stage, "In the CRM");
    const br = (
      await s.db.query("select interview_notes, sample, recorded_at from crm_record where id = $1", [P.matheo])
    ).rows[0];
    assert.equal(br.interviewNotes, notes, "the notes went to CRM");
    assert.equal(br.sample, true, "the CRM record is a sample row");
    await s.db.query("update pipeline_entry set notes = 'edited later in Moonshine' where id = $1", [
      entryOf(P.matheo)
    ]);
    const read = await get(LENA, `/api/screens/candidate-crm?personId=${P.matheo}&needId=${NEED}`);
    assert.equal(read.status, 200, JSON.stringify(read.body));
    assert.ok(candidateCrmReadSchema.safeParse(read.body).success);
    assert.equal(read.body.data.notes.shown, notes, "after the record the CRM values win");
    assert.equal(read.body.data.notes.source, "crm");
    assert.match(read.body.data.crm.chip.label, /^In CRM .+ · sample$/);
    assert.ok(read.body.data.crm.undoUntil, "undo offered inside 5 minutes");
    const undo = await post(LENA, "undo-crm-record", { recordId: r.body.undoId });
    assert.equal(undo.status, 200, JSON.stringify(undo.body));
    assert.equal((await entry(entryOf(P.matheo))).stage, "Interview", "the card goes back to its stage");
    assert.equal(
      (await s.db.query("select count(*)::int as n from crm_record where id = $1", [P.matheo])).rows[0].n,
      0
    );
  });

  it("CRM: an undo after 5 minutes is refused and changes nothing", async () => {
    await s.load("J21");
    const r = await post(LENA, "write-crm-record", {
      personId: P.matheo,
      needId: NEED,
      notes: "Held one hour on Teams"
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const later = () => new Date(Date.now() + 6 * 60_000);
    await assert.rejects(
      undoCrmRecord({
        db: s.db,
        crm: createCrmSampleAdapter({ db: s.db, now: later }),
        me: await meOf(LENA),
        input: { recordId: r.body.undoId },
        log: { error() {} }
      }),
      (e: { code?: string; message: string }) => e.code === "refused" && /5 minutes/.test(e.message)
    );
    assert.equal((await entry(entryOf(P.matheo))).stage, "In the CRM");
  });

  it("CRM: with no CRM and no sample agency each action is refused and writes nothing; a real CRM never needs the mark", async t => {
    await s.load("J21");
    const mode = process.env.CRM_MODE;
    t.after(() => {
      if (mode === undefined) delete process.env.CRM_MODE;
      else process.env.CRM_MODE = mode;
    });
    delete process.env.CRM_MODE;
    await s.db.query("delete from app_state where key = $1", [MARK]);
    const stored = async () => [
      (await s.db.query("select * from pipeline_entry order by id")).rows,
      (await s.db.query("select * from crm_record order by id")).rows
    ];
    const before = await stored(),
      move = { entryId: entryOf(P.matheo), stage: "Replied" };
    for (const [action, body] of [
      ["move-pipeline-entry", move],
      ["write-crm-record", { personId: P.matheo, needId: NEED, notes: "Invented notes" }],
      ["undo-crm-record", { recordId: "invented-record" }]
    ]) {
      const r = await post(LENA, action, body);
      assert.equal(r.status, 422, `${action}: ${JSON.stringify(r.body)}`);
      assert.deepEqual(r.body.error, { code: "refused", message: "No CRM is connected", field: null });
    }
    assert.deepEqual(await stored(), before);
    process.env.CRM_MODE = "real";
    assert.equal((await post(LENA, "move-pipeline-entry", move)).status, 200);
  });

  it("the five screens answer ScreenRead<id>, each in one SQL query", async () => {
    await s.load("J21");
    const reads: [
      string,
      { safeParse: (value: unknown) => { success: boolean; error?: { issues?: unknown[] } } },
      string
    ][] = [
      ["pipeline", pipelineReadSchema, ""],
      ["pipeline-list", pipelineListReadSchema, ""],
      ["weekly-review", weeklyReviewReadSchema, ""],
      ["candidate-crm", candidateCrmReadSchema, `?personId=${P.matheo}&needId=${NEED}`],
      ["home", homeReadSchema, ""]
    ];
    for (const [id, schema, q] of reads) {
      const r = await get(LENA, `/api/screens/${id}${q}`);
      assert.equal(r.status, 200, `${id}: ${JSON.stringify(r.body)}`);
      const parsed = schema.safeParse(r.body);
      assert.ok(parsed.success, `${id}: ${JSON.stringify(parsed.error?.issues?.slice(0, 2))}`);
      assert.equal(r.sql, 2, `${id}: identity + ONE statement`);
      assert.ok(r.ms < 800, `${id} first read ${r.ms} ms`);
    }
  });

  it("home: every item in one query; the partner's team part; an item whose tables hold no row reads 0", async () => {
    await s.load("J27");
    const r = await get(HELENE, "/api/screens/home");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(homeReadSchema.safeParse(r.body).success);
    assert.equal(r.body.data.team.decisionsLabel, "6 decisions wait for the team");
    assert.equal(r.body.data.team.underPaceLabel, "1 member under the day's pace");
    assert.deepEqual(
      r.body.data.team.underPace.map(b => b.name),
      ["Ruben Oostkamp"]
    );
    const port = counting(s.db);
    await readHome({ db: port, me: await meOf(HELENE, "partner"), now: r.body.at });
    assert.equal(port.n, 1, "Home is one statement");
    await s.load("J1");
    const empty = await get(LENA, "/api/screens/home");
    assert.equal(empty.status, 200, JSON.stringify(empty.body));
    const d = empty.body.data;
    assert.equal(d.team, null, "a member has no team part");
    for (const [k, v] of [
      ["newPeople", d.newPeople.total],
      ["repliesWaiting", d.repliesWaiting],
      ["interviews", d.interviews.count],
      ["stuck", d.stuck],
      ["openNeeds", d.openNeeds],
      ["keptNotContacted", d.keptNotContacted],
      ["unreadAlerts", d.unreadAlerts]
    ]) {
      assert.strictEqual(v, 0, `${k} reads 0`);
    }
    assert.deepEqual(
      d.stageCounts.map(c => c.count),
      [0, 0, 0, 0, 0, 0, 0]
    );
    assert.equal(d.interviews.label, "0 of 5");
    assert.equal(d.me.firstName, "Lena");
  });
});
