/* Contract tests of api-calibration against the real router, real HTTP and a scratch database.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/calibration/tests/*.test.mjs' */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { FACTORS, LEVELS } from "../../../../../src/contracts/index.mjs";
import {
  calibrationReadSchema,
  calibrationResultsReadSchema
} from "../../../../../src/contracts/screens/api-calibration.mjs";
import { scratch, loadNeed, serve, call, ruleOfThumb, NEED, SMALL_NEED, LENA } from "./_fixture.mjs";

let s;
let srv;
const screen = (id, q = `?needId=${NEED}`, as) => call(srv.base, "GET", `/api/screens/${id}${q}`, { as });
const answer = (body, as) =>
  call(srv.base, "POST", "/api/actions/save-pair-answer", { body: { needId: NEED, ...body }, as });
const setLevel = (factor, importance) =>
  call(srv.base, "POST", "/api/actions/set-factor-level", { body: { needId: NEED, factor, importance } });
const orderOf = async () =>
  (await s.db.query("select person_id from score where need_id = $1 order by value desc, person_id", [NEED])).rows.map(
    r => r.personId
  );
const levelRows = async () =>
  (await s.db.query("select factor, importance, set_by from factor_level where need_id = $1 order by factor", [NEED]))
    .rows;

/** Answer the current question with `pick` (or the rule of thumb); returns the action answer. */
async function answerCurrent(pick) {
  const r = await screen("calibration");
  const cur = r.body.data.current;
  assert.ok(cur, `no current question: ${JSON.stringify(r.body.data.counter)}`);
  return answer({
    personAId: cur.personAId,
    personBId: cur.personBId,
    pick: pick ?? ruleOfThumb(cur.personAId, cur.personBId)
  });
}
async function seedScoresWithNoLevel() {
  const { recomputeScores } = await import("../recompute-scores.mjs");
  const { readNeedData } = await import("../read-need-data.mjs");
  const data = await readNeedData(s.db, { memberId: LENA, role: "member", teamId: null, needId: NEED });
  assert.ok(data);
  await s.db.transaction(tx =>
    recomputeScores(tx, { needId: NEED, people: data.people, scores: [], levels: [], now: new Date() })
  );
}

describe("api-calibration", () => {
  before(async () => {
    s = await scratch();
    srv = await serve(s.db);
  });
  after(async () => {
    if (srv) await srv.close();
    if (s) await s.drop();
  });

  it("C1 serves calibration in one SQL query, in its contract shape, question 1 of 10", async () => {
    await loadNeed(s.db);
    const r = await screen("calibration");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(
      calibrationReadSchema.safeParse(r.body).success,
      JSON.stringify(calibrationReadSchema.safeParse(r.body).error?.issues?.slice(0, 2))
    );
    assert.equal(r.sql, "2", "one statement for the person (identity), one for the screen");
    const d = r.body.data;
    assert.equal(d.state, "question");
    assert.deepEqual([d.counter.number, d.counter.total, d.progress.answered, d.progress.needed], [1, 10, 0, 10]);
    assert.ok(
      d.current && d.people.some(p => p.person.id === d.current.personAId),
      "the current pair carries both people"
    );
    assert.equal(d.people.find(p => p.person.id === d.current.personAId).factorMarks.length, 8);
    const noId = await screen("calibration", "");
    assert.equal(noId.body.data.need.id, NEED, "no needId: the caller's latest open need");
  });

  it("C2 each answer writes one pair_answer row (need, A, B, pick or unsure, who); unsure adds a question", async () => {
    const first = (await screen("calibration")).body.data.current;
    const r = await answer({ personAId: first.personAId, personBId: first.personBId, pick: "unsure" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const rows = (await s.db.query("select need_id, person_a_id, person_b_id, pick, member_id from pair_answer")).rows;
    assert.deepEqual(rows, [
      { needId: NEED, personAId: first.personAId, personBId: first.personBId, pick: "unsure", memberId: LENA }
    ]);
    const d = (await screen("calibration")).body.data;
    assert.deepEqual(
      [d.counter.number, d.counter.total, d.progress.answered, d.unsureCount],
      [2, 11, 0, 1],
      "unsure counts apart and adds one question"
    );
    assert.deepEqual(
      [d.pairs[0].pick, d.pairs[1].pick],
      ["unsure", null],
      "the unsure pair is kept apart; the next pair is asked"
    );
    const again = await answer({
      personAId: first.personAId,
      personBId: first.personBId,
      pick: ruleOfThumb(first.personAId, first.personBId)
    });
    assert.equal(again.status, 200);
    assert.equal(
      Number((await s.db.query("select count(*)::int as n from pair_answer")).rows[0].n),
      2,
      "one row per answer"
    );
  });

  it("C3 10 answers give 8 factor levels; scores are recomputed and the order changes", async () => {
    await seedScoresWithNoLevel();
    const orderBefore = await orderOf();
    assert.equal(orderBefore.length, 12);
    let last;
    for (let k = 0; k < 20; k += 1) {
      const d = (await screen("calibration")).body.data;
      if (d.state === "done") break;
      last = await answerCurrent();
      assert.equal(last.status, 200, JSON.stringify(last.body));
    }
    const d = (await screen("calibration")).body.data;
    assert.equal(d.state, "done");
    assert.deepEqual([d.progress.answered, d.progress.needed], [10, 10], "10 of 10 answered");
    assert.ok(last);
    assert.ok(last.body.screens.includes("people") && last.body.changes.some(c => c.record === "score"));
    const rows = await levelRows();
    assert.equal(rows.length, 8, `8 factor levels: ${JSON.stringify(rows)}`);
    for (const r of rows) {
      assert.ok(LEVELS.includes(r.importance));
      assert.equal(r.setBy, "model");
    }
    const orderAfter = await orderOf();
    assert.equal(orderAfter.length, 12);
    assert.notDeepEqual(orderAfter, orderBefore, "the list order changes for the fixture");
    const ev = (
      await s.db.query("select count(*)::int as n from evaluation where computed_at <> '2026-12-03T10:00:00Z'")
    ).rows[0].n;
    assert.equal(Number(ev), 0, "a calibration never touches evaluation");
  });

  it("C4 serves calibration-results in one SQL query with 8 factors, agreement and who moves", async () => {
    const r = await screen("calibration-results");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const parsed = calibrationResultsReadSchema.safeParse(r.body);
    assert.ok(parsed.success, JSON.stringify(parsed.error?.issues?.slice(0, 2)));
    assert.equal(r.sql, "2");
    const d = r.body.data;
    assert.deepEqual(
      d.factors.map(f => f.factor),
      [...FACTORS]
    );
    assert.equal(d.fit, "fitted");
    assert.equal(d.agreement.of, 10);
    assert.ok(d.movedCount > 0 && d.moves.length === 12);
  });

  it("C5 a level set by hand is stored as set by the member, survives a new fit, and moves the order", async () => {
    const before = await orderOf();
    const fitted = (await levelRows()).find(r => r.factor === "studies").importance;
    const target = fitted === "Critical" ? "Ignored" : "Critical";
    const r = await setLevel("studies", target);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(
      (await levelRows()).find(x => x.factor === "studies"),
      { factor: "studies", importance: target, setBy: "member" }
    );
    assert.notDeepEqual(await orderOf(), before, "the hand level re-ranks the list");
    const res = (await screen("calibration-results")).body.data.factors.find(f => f.factor === "studies");
    assert.deepEqual([res.importance, res.setBy, res.answersSaid], [target, "member", fitted]);
    // a new fit: answer an asked pair the other way (the round is done, so the levels are fitted again)
    const asked = (await screen("calibration")).body.data.pairs.find(p => p.pick === "a" || p.pick === "b");
    const re = await answer({
      personAId: asked.personAId,
      personBId: asked.personBId,
      pick: asked.pick === "a" ? "b" : "a"
    });
    assert.equal(re.status, 200);
    assert.ok(re.body.screens.includes("calibration-results"), "the answer ran a new fit");
    assert.deepEqual(
      (await levelRows()).find(x => x.factor === "studies"),
      { factor: "studies", importance: target, setBy: "member" }
    );
  });

  it("C6 scope: another member and another team see no need; a partner of the team does; bad input is refused", async () => {
    assert.equal((await screen("calibration", `?needId=${NEED}`, "member-ruben")).status, 404);
    assert.equal((await screen("calibration-results", `?needId=${NEED}`, "member-joris")).status, 404);
    assert.equal(
      (await answer({ personAId: `${NEED}-p00`, personBId: `${NEED}-p01`, pick: "a" }, "member-ruben")).status,
      404
    );
    assert.equal((await screen("calibration", `?needId=${NEED}`, "partner-helene")).status, 200);
    assert.equal(
      (await call(srv.base, "GET", `/api/screens/calibration?needId=${NEED}`, { as: "outsider-kasper" })).status,
      403
    );
    const bad = await answer({ personAId: `${NEED}-p00`, personBId: `${NEED}-p01`, pick: "maybe" });
    assert.deepEqual([bad.status, bad.body.error.code, bad.body.error.field], [400, "invalid", "pick"]);
    const unknown = await answer({ personAId: `${NEED}-p00`, personBId: "nobody", pick: "a" });
    assert.deepEqual([unknown.status, unknown.body.error.code], [422, "refused"]);
  });

  it("C7 under 8 people: a practice round of profiles written from the need; answers count, practice people get no score", async () => {
    await loadNeed(s.db, { need: SMALL_NEED, count: 6, reset: false });
    const read = async () => (await screen("calibration", `?needId=${SMALL_NEED}`)).body.data;
    let d = await read();
    assert.equal(
      calibrationReadSchema.safeParse((await screen("calibration", `?needId=${SMALL_NEED}`)).body).success,
      true
    );
    assert.deepEqual([d.state, d.peopleCount, d.peopleNeeded, d.practice], ["question", 6, 8, true]);
    assert.ok(d.current.personAId.startsWith("pp-") && d.current.personBId.startsWith("pp-"));
    // the same need always gets the same round
    assert.deepEqual((await read()).current, d.current);
    // a real person of the need is not a question of the practice round
    const real = await call(srv.base, "POST", "/api/actions/save-pair-answer", {
      body: { needId: SMALL_NEED, personAId: `${SMALL_NEED}-p00`, personBId: `${SMALL_NEED}-p01`, pick: "a" }
    });
    assert.equal(real.status, 422);
    for (let k = 0; k < 10; k += 1) {
      d = await read();
      const r = await call(srv.base, "POST", "/api/actions/save-pair-answer", {
        body: { needId: SMALL_NEED, ...d.current, pick: k % 2 ? "a" : "b" }
      });
      assert.equal(r.status, 200);
    }
    d = await read();
    assert.deepEqual([d.state, d.progress.answered, d.practice], ["done", 10, true]);
    const practiceScores = await s.db.query(
      "select count(*)::int as n from score where need_id = $1 and person_id like 'pp-%'",
      [SMALL_NEED]
    );
    assert.equal(practiceScores.rows[0].n, 0);
    const results = (await screen("calibration-results", `?needId=${SMALL_NEED}`)).body.data;
    assert.ok(results.moves.every(m => !m.person.id.startsWith("pp-")));
  });

  it('C8 J23 path: 8 picks, 2 unsure ("of 12", 8 of 10 answered), 2 more picks give 10 of 10 and a fit', async () => {
    await loadNeed(s.db);
    for (let k = 0; k < 8; k += 1) assert.equal((await answerCurrent()).status, 200);
    for (let k = 0; k < 2; k += 1) assert.equal((await answerCurrent("unsure")).status, 200);
    let d = (await screen("calibration")).body.data;
    assert.deepEqual([d.counter.number, d.counter.total, d.progress.answered, d.progress.needed], [11, 12, 8, 10]);
    for (let k = 0; k < 2; k += 1) assert.equal((await answerCurrent()).status, 200);
    d = (await screen("calibration")).body.data;
    assert.deepEqual([d.state, d.progress.answered, d.counter.total], ["done", 10, 12]);
    assert.equal(Number((await s.db.query("select count(*)::int as n from pair_answer")).rows[0].n), 12);
    assert.equal((await levelRows()).length, 8);
  });
});
