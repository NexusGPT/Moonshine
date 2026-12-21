/* Contract tests of the api-dashboard part, against the real router on a scratch database seeded
   with journey state J11 (Team Harbour: Lena 4 and Ruben 3 people in Replied, 6 Keeps waiting for a
   team decision, Marthe decided last week; Hélène is the partner).
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/usecases/dashboard/**\/*.test.mjs' */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { STAGES } from "../../../../../src/contracts/base.mjs";
import {
  dashAReadSchema,
  dashADrillReadSchema,
  dashABuildReadSchema,
  dashAReviewReadSchema
} from "../../../../../src/contracts/screens/api-dashboard.mjs";
import { scratch, serve, call } from "./_harness.mjs";

const LENA = "member-lena";
const RUBEN = "member-ruben";
const HELENE = "partner-helene";
const JORIS = "member-joris";

let s;
let srv;
const get = (who, p) => call(srv.base, who, "GET", p);
const post = (who, action, body) => call(srv.base, who, "POST", `/api/actions/${action}`, body);

/** Pipeline rows per stage for a set of members, counted straight from the table (the board's definition). */
async function pipelineCounts(memberIds) {
  const { rows } = await s.db.query(
    "select stage, count(*)::int as n from pipeline_entry where member_id = any($1::text[]) group by stage",
    [memberIds]
  );
  return Object.fromEntries(STAGES.map(st => [st, rows.find(r => r.stage === st)?.n ?? 0]));
}
const harbour = async () =>
  (await s.db.query("select member_id from membership where team_id = 'team-harbour'")).rows.map(r => r.memberId);
const allMembers = async () => (await s.db.query("select id from member")).rows.map(r => r.id);

describe("api-dashboard", () => {
  before(async () => {
    s = await scratch();
    await s.load("J11");
    srv = await serve(s.db);
    assert.deepEqual(srv.report().failed, []);
  });
  after(async () => {
    if (srv) await srv.close();
    if (s) assert.equal(await s.drop(), 0, "a scratch database is left");
  });

  it("dash-a: the funnel counts equal the pipeline counts for the same scope (me, team, all)", async () => {
    const scopes = { me: [LENA], team: await harbour(), all: await allMembers() };
    for (const [scope, members] of Object.entries(scopes)) {
      const r = await get(LENA, `/api/screens/dash-a?scope=${scope}`);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.ok(dashAReadSchema.safeParse(r.body).success, "shape ScreenRead<dash-a>");
      const expected = await pipelineCounts(members);
      assert.deepEqual(
        r.body.data.funnel.map(c => c.stage),
        [...STAGES],
        "the steps come in board order"
      );
      assert.deepEqual(Object.fromEntries(r.body.data.funnel.map(c => [c.stage, c.count])), expected, `scope ${scope}`);
    }
    const team = await get(LENA, "/api/screens/dash-a?scope=team");
    assert.equal(team.body.data.funnel.find(c => c.stage === "Replied").count, 7);
    assert.equal(team.body.data.waiting.label, "Waiting for a team decision: 6");
    const me = await get(LENA, "/api/screens/dash-a?scope=me");
    assert.equal(me.body.data.funnel.find(c => c.stage === "Replied").count, 4);
    assert.equal(me.body.data.waiting.count, 3);
  });

  it("dash-a: reached never grows (T1), is at least the count (T2), and keptFromPrevious derives from it (T3), on the funnel and per need", async () => {
    for (const scope of ["me", "team", "all"]) {
      const r = await get(LENA, `/api/screens/dash-a?scope=${scope}`);
      const lists = [["funnel", r.body.data.funnel], ...r.body.data.needs.map(n => [n.needId, n.counts])];
      for (const [name, cols] of lists) {
        cols.forEach((c, i) => {
          assert.ok(c.reached >= c.count, `T2 ${scope} ${name} ${c.stage}: reached ${c.reached} < count ${c.count}`);
          if (i > 0) assert.ok(c.reached <= cols[i - 1].reached, `T1 ${scope} ${name} ${c.stage}: reached grows`);
        });
        assert.equal(
          cols[0].reached,
          cols.reduce((n, c) => n + c.count, 0),
          `${scope} ${name}: the first stage is reached by everyone`
        );
      }
      r.body.data.funnel.forEach((c, i) => {
        const prev = r.body.data.funnel[i - 1];
        const want = i === 0 || !prev.reached ? null : Math.round((100 * c.reached) / prev.reached);
        assert.equal(c.keptFromPrevious, want, `T3 ${scope} ${c.stage}`);
      });
    }
    const team = await get(LENA, "/api/screens/dash-a?scope=team");
    assert.deepEqual(
      team.body.data.funnel.map(c => c.reached),
      [9, 8, 7, 0, 0, 0, 0]
    );
    assert.equal(team.sql, 2, "T4 one statement for the person, one for the screen");
  });

  it("dash-a: the per-need rows add up to the funnel, and the default scope is the team", async () => {
    const r = await get(LENA, "/api/screens/dash-a");
    assert.equal(r.body.data.scope, "team");
    for (const col of r.body.data.funnel) {
      const fromNeeds = r.body.data.needs.reduce(
        (n, need) => n + need.counts.find(c => c.stage === col.stage).count,
        0
      );
      assert.equal(fromNeeds, col.count, col.stage);
    }
    assert.equal(r.body.data.kpis.replyRate.replied, 7);
    assert.equal(r.body.data.kpis.clientMeetings, null);
  });

  it("dash-a-drill: the drill returns exactly the figure's people, for every stage and for waiting", async () => {
    const dash = await get(LENA, "/api/screens/dash-a?scope=team");
    const members = await harbour();
    for (const col of dash.body.data.funnel) {
      const r = await get(
        LENA,
        `/api/screens/dash-a-drill?scope=team&figure=${encodeURIComponent(`stage:${col.stage}`)}`
      );
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.ok(dashADrillReadSchema.safeParse(r.body).success);
      assert.equal(r.body.data.people.length, col.count, col.stage);
      assert.equal(r.body.data.figure.count, col.count);
      const { rows } = await s.db.query(
        "select person_id, need_id from pipeline_entry where stage = $1 and member_id = any($2::text[])",
        [col.stage, members]
      );
      const want = rows.map(x => `${x.needId}/${x.personId}`).sort();
      assert.deepEqual(r.body.data.people.map(p => `${p.needId}/${p.personId}`).sort(), want, col.stage);
    }
    const w = await get(LENA, "/api/screens/dash-a-drill?scope=team&figure=waiting");
    assert.deepEqual(
      w.body.data.people.map(p => p.personId).sort(),
      dash.body.data.waiting.people.map(p => p.personId).sort()
    );
    const bad = await get(LENA, "/api/screens/dash-a-drill?figure=everything");
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.field, "figure");
  });

  it("a tile round-trips: added, read back with its figure, changed, refused to another person, removed", async () => {
    const add = await post(LENA, "save-dashboard-tile", {
      tileId: null,
      measure: "Replies per need",
      split: "need",
      chart: "bar",
      position: 0
    });
    assert.equal(add.status, 200, JSON.stringify(add.body));
    assert.equal(add.body.ok, true);
    const id = add.body.changes[0].id;
    const read = await get(LENA, "/api/screens/dash-a?scope=team");
    const tile = read.body.data.tiles.find(t => t.id === id);
    assert.ok(tile, "the tile stands on the dashboard");
    assert.deepEqual(
      [tile.measure, tile.split, tile.chart, tile.position, tile.mine],
      ["Replies per need", "need", "bar", 0, true]
    );
    assert.deepEqual(tile.figure.values.map(v => v.value).sort(), [3, 4]);
    assert.equal(tile.figure.total, 7);
    const moved = await post(LENA, "save-dashboard-tile", {
      tileId: id,
      measure: "Replies per need",
      split: "Member",
      chart: "bar",
      position: 2
    });
    assert.equal(moved.status, 200);
    const build = await get(LENA, "/api/screens/dash-a-build?scope=team&measure=Replies%20per%20need");
    assert.ok(dashABuildReadSchema.safeParse(build.body).success);
    assert.equal(build.body.data.tiles.find(t => t.id === id).position, 2);
    assert.equal(build.body.data.preview.total, 7);
    const other = await post(RUBEN, "remove-dashboard-tile", { tileId: id });
    assert.equal(other.status, 403);
    assert.equal(other.body.ok, false);
    const badSplit = await post(LENA, "save-dashboard-tile", {
      tileId: null,
      measure: "Reply rate",
      split: "need",
      chart: "number",
      position: 1
    });
    assert.equal(badSplit.status, 400);
    assert.equal(badSplit.body.error.field, "split");
    const rm = await post(LENA, "remove-dashboard-tile", { tileId: id });
    assert.equal(rm.status, 200);
    const after_ = await get(LENA, "/api/screens/dash-a?scope=team");
    assert.equal(
      after_.body.data.tiles.find(t => t.id === id),
      undefined
    );
  });

  it("a member's team decision on the member's own person is accepted; on another member's person it is refused with the reason", async () => {
    const start = await post(LENA, "start-review-session", { kind: "team", scope: "team" });
    assert.equal(start.status, 200, JSON.stringify(start.body));
    const session = start.body.changes[0].id;
    const review = await get(LENA, `/api/screens/dash-a-review?scope=team&session=${session}`);
    assert.ok(dashAReviewReadSchema.safeParse(review.body).success);
    assert.equal(review.body.data.items.length, 6);
    const own = review.body.data.items.filter(i => i.member.id === LENA);
    const theirs = review.body.data.items.filter(i => i.member.id === RUBEN);
    assert.equal(own.length, 3);
    assert.equal(theirs.length, 3);
    assert.ok(
      own.every(i => i.canDecide) && theirs.every(i => !i.canDecide && /Ruben Oostkamp/.test(i.cannotDecideReason))
    );

    const ok = await post(LENA, "save-team-decision", {
      needId: own[0].need.id,
      personId: own[0].personId,
      outcome: "keep",
      reviewSessionId: session
    });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const { rows } = await s.db.query(
      "select outcome, decided_by, review_session_id from team_decision where need_id = $1 and person_id = $2",
      [own[0].need.id, own[0].personId]
    );
    assert.deepEqual(rows, [{ outcome: "keep", decidedBy: LENA, reviewSessionId: session }]);
    const rs = await s.db.query("select people_covered from review_session where id = $1", [session]);
    assert.equal(rs.rows[0].peopleCovered, 1);

    const no = await post(LENA, "save-team-decision", {
      needId: theirs[0].need.id,
      personId: theirs[0].personId,
      outcome: "keep",
      reviewSessionId: session
    });
    assert.equal(no.status, 403);
    assert.equal(no.body.ok, false);
    assert.equal(no.body.error.code, "forbidden");
    assert.match(
      no.body.error.message,
      /Only Ruben Oostkamp, who follows this person, or a partner can decide for the team\./
    );
    const none = await s.db.query(
      "select count(*)::int as n from team_decision where need_id = $1 and person_id = $2",
      [theirs[0].need.id, theirs[0].personId]
    );
    assert.equal(none.rows[0].n, 0, "a refused decision writes nothing");

    const progress = await get(LENA, `/api/screens/dash-a-review?scope=team&session=${session}`);
    assert.equal(progress.body.data.progress.label, "1 of 6 decided");
    const decided = progress.body.data.items.find(i => i.personId === own[0].personId);
    assert.equal(decided.teamDecision.label, "Keep for the need");
    assert.equal(decided.teamDecision.decidedBy.name, "Lena Marivaux");
  });

  it("a partner's decision is accepted on every person (signed choice 11), and the waiting tile reaches 0", async () => {
    const start = await post(HELENE, "start-review-session", { kind: "team", scope: "team" });
    const session = start.body.changes[0].id;
    const review = await get(HELENE, `/api/screens/dash-a-review?scope=team&session=${session}`);
    assert.ok(review.body.data.items.length >= 5);
    assert.ok(review.body.data.items.every(i => i.canDecide));
    for (const i of review.body.data.items) {
      const r = await post(HELENE, "save-team-decision", {
        needId: i.need.id,
        personId: i.personId,
        outcome: "ask a third place",
        reviewSessionId: session
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
    }
    const n = review.body.data.items.length;
    const { rows } = await s.db.query(
      "select count(*)::int as n, count(distinct decided_by)::int as who from team_decision where review_session_id = $1",
      [session]
    );
    assert.deepEqual(rows[0], { n, who: 1 });
    const done = await get(HELENE, `/api/screens/dash-a-review?scope=team&session=${session}`);
    assert.equal(done.body.data.progress.label, `${n} of ${n} decided`);
    assert.ok(done.body.data.items.every(i => i.teamDecision.decidedBy.name === "Hélène Ter Borcht"));
    const end = await post(HELENE, "end-review-session", { reviewSessionId: session });
    assert.equal(end.status, 200);
    const late = await post(HELENE, "save-team-decision", {
      needId: review.body.data.items[0].need.id,
      personId: review.body.data.items[0].personId,
      outcome: "skip",
      reviewSessionId: session
    });
    assert.equal(late.status, 422);
    const dash = await get(LENA, "/api/screens/dash-a?scope=team");
    assert.equal(dash.body.data.waiting.label, "Waiting for a team decision: 0");

    // A person of a member of another team (Joris, Team Delta): the partner may decide too.
    await s.db.query(
      "insert into decision (id, need_id, person_id, member_id, at, sample, kind, reason) values ('zz-d-joris', 'need-zz', 'person-zz', $1, now(), true, 'keep', null)",
      [JORIS]
    );
    const s2 = (await post(HELENE, "start-review-session", { kind: "team", scope: "all teams" })).body.changes[0].id;
    const other = await post(HELENE, "save-team-decision", {
      needId: "need-zz",
      personId: "person-zz",
      outcome: "skip",
      reviewSessionId: s2
    });
    assert.equal(other.status, 200, JSON.stringify(other.body));
    const byJoris = await post(LENA, "save-team-decision", {
      needId: "need-zz",
      personId: "person-zz",
      outcome: "keep",
      reviewSessionId: s2
    });
    assert.equal(byJoris.status, 403);
  });

  it("a member of another team reads that team's figures only", async () => {
    const r = await get(JORIS, "/api/screens/dash-a?scope=team");
    assert.equal(r.status, 200);
    assert.equal(r.body.data.team.id, "team-delta");
    assert.equal(
      r.body.data.funnel.reduce((n, c) => n + c.count, 0),
      0
    );
  });

  it("refusals: no identity 401, bad scope 400, bad input 400 with its field", async () => {
    assert.equal((await get(null, "/api/screens/dash-a")).status, 401);
    const bad = await get(LENA, "/api/screens/dash-a?scope=planet");
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.field, "scope");
    const out = await post(LENA, "save-team-decision", {
      needId: "n",
      personId: "p",
      outcome: "maybe",
      reviewSessionId: "r"
    });
    assert.equal(out.status, 400);
    assert.equal(out.body.error.field, "outcome");
    const gone = await post(LENA, "save-team-decision", {
      needId: "n",
      personId: "p",
      outcome: "keep",
      reviewSessionId: "no-such-review"
    });
    assert.equal(gone.status, 404);
  });

  it("each screen read runs one SQL statement after the identity read, inside the speed limits", async () => {
    const reads = [
      "dash-a?scope=team",
      "dash-a-drill?scope=team&figure=stage%3AReplied",
      "dash-a-build?scope=team&measure=People%20per%20stage",
      "dash-a-review?scope=team"
    ];
    for (const p of reads) {
      const first = await get(LENA, `/api/screens/${p}`);
      assert.equal(first.status, 200, p);
      assert.equal(first.sql, 2, `${p}: one statement for the person, one for the screen`);
      assert.ok(first.ms < 800, `${p} first read ${first.ms.toFixed(0)} ms`);
      const again = await get(LENA, `/api/screens/${p}`);
      assert.ok(again.ms < 300, `${p} second read ${again.ms.toFixed(0)} ms`);
    }
  });
});
