/* Contract tests of the campaigns part, over real HTTP on the real router, each on its own scratch database.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/routes/campaigns/tests/campaigns.test.mjs */

import { test } from "node:test";
import assert from "node:assert/strict";
import { scratch, call, tick, until } from "./_harness.mjs";
import {
  campaignsReadSchema,
  campaignReadSchema,
  campaignNewReadSchema,
  campaignRunReadSchema,
  reviewQueueReadSchema,
  compareReadSchema
} from "../../../../../src/contracts/screens/api-campaigns.mjs";

const THURSDAY_0900 = "2026-12-03T08:00:00Z"; // 09:00 in Brussels
const SATURDAY_0900 = "2026-12-05T08:00:00Z";
const SUNDAY_0900 = "2026-12-06T08:00:00Z";
const HOLLISANT = "camp-hollisant";

const count = async (db, sql, params = []) => Number((await db.query(sql, params)).rows[0].n);

async function withDb(state, fn) {
  const s = await scratch(state);
  try {
    await fn(s);
  } finally {
    assert.equal(await s.drop(), 0, "the scratch database is left");
  }
}

test("T1 starting a campaign writes the campaign and its members", () =>
  withDb("J1", async ({ base, db }) => {
    const r = await call(base, "POST", "/api/actions/start-campaign", {
      body: {
        needId: null,
        teamId: "team-harbour",
        schedule: "Weekdays at 07:00",
        poolFirst: true,
        memberIds: ["member-ruben", "member-lena"]
      }
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const id = r.body.changes[0].id;
    const c = (await db.query("select need_id, team_id, schedule, state, pool_first from campaign where id = $1", [id]))
      .rows[0];
    assert.deepEqual(c, {
      needId: null,
      teamId: "team-harbour",
      schedule: "Weekdays at 07:00",
      state: "running",
      poolFirst: true
    });
    const members = (
      await db.query("select member_id, is_owner from campaign_member where campaign_id = $1 order by member_id", [id])
    ).rows;
    assert.deepEqual(
      members,
      [
        { memberId: "member-lena", isOwner: true },
        { memberId: "member-ruben", isOwner: false }
      ],
      "the campaign's members, the caller as owner"
    );
    const bad = await call(base, "POST", "/api/actions/start-campaign", {
      body: {
        needId: null,
        teamId: "team-delta",
        schedule: "Weekdays at 07:00",
        poolFirst: false,
        memberIds: ["member-lena"]
      }
    });
    assert.equal(bad.status, 403, "a campaign for another team is refused");
  }));

test("T1b a need keeps one campaign: starting it again joins the standing one", () =>
  withDb("J3", async ({ base, db }) => {
    const need = (await db.query("select need_id from campaign where id = $1", [HOLLISANT])).rows[0].needId;
    const r = await call(base, "POST", "/api/actions/start-campaign", {
      as: "member-ruben",
      body: {
        needId: need,
        teamId: "team-harbour",
        schedule: "Weekdays at 07:00",
        poolFirst: false,
        memberIds: ["member-ruben"]
      }
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.changes[0].id, HOLLISANT);
    assert.equal(
      await count(db, "select count(*) as n from campaign where need_id = $1", [need]),
      1,
      "no second campaign"
    );
    assert.equal(
      await count(
        db,
        "select count(*) as n from campaign_member where campaign_id = $1 and member_id = 'member-ruben'",
        [HOLLISANT]
      ),
      1,
      "the caller joins its members"
    );
  }));

test("T2 the run route enqueues one search and writes one run; a second call the same day writes none", () =>
  withDb("J3", async ({ base, db }) => {
    assert.equal(
      (await call(base, "POST", "/api/campaigns/run-due", { as: null, now: THURSDAY_0900 })).status,
      404,
      "no app token, no secret: 404"
    );
    assert.equal((await tick(base, THURSDAY_0900, "wrong")).status, 404, "a wrong secret: 404");
    const before = await count(db, "select count(*) as n from campaign_run where campaign_id = $1", [HOLLISANT]);
    const cpBefore = await count(db, "select count(*) as n from campaign_person where campaign_id = $1", [HOLLISANT]);
    const first = await tick(base, THURSDAY_0900);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.weekday, true);
    assert.deepEqual(
      first.body.runs.map(x => [x.campaignId, x.created]),
      [[HOLLISANT, true]]
    );
    assert.equal(
      await count(db, "select count(*) as n from campaign_run where campaign_id = $1", [HOLLISANT]),
      before + 1,
      "one new run"
    );
    assert.equal(
      await count(
        db,
        "select count(*) as n from search_job where need_id = (select need_id from campaign where id = $1)",
        [HOLLISANT]
      ),
      1,
      "one search"
    );
    const second = await tick(base, "2026-12-03T15:00:00Z");
    assert.equal(second.status, 200);
    assert.equal(
      await count(db, "select count(*) as n from campaign_run where campaign_id = $1", [HOLLISANT]),
      before + 1,
      "no second run the same day"
    );
    assert.equal(await count(db, "select count(*) as n from search_job", []), 1, "no second search");
    const runId = first.body.runs[0].runId;
    const run = await until(async () => {
      const row = (
        await db.query("select people_found, new_people, failure_reason from campaign_run where id = $1", [runId])
      ).rows[0];
      return row.peopleFound > 0 || row.failureReason ? row : null;
    });
    assert.equal(run.failureReason, null);
    const cpAfter = await count(db, "select count(*) as n from campaign_person where campaign_id = $1", [HOLLISANT]);
    assert.equal(cpAfter - cpBefore, run.newPeople, "the run's new people are the rows it took");
    assert.ok(run.newPeople > 0 && run.newPeople <= run.peopleFound);
    await until(
      async () => (await count(db, "select count(*) as n from search_job where status in ('queued', 'running')")) === 0
    );
  }));

test("T3 the run route starts a run on weekdays only", () =>
  withDb("J3", async ({ base, db }) => {
    const before = await count(db, "select count(*) as n from campaign_run");
    for (const at of [SATURDAY_0900, SUNDAY_0900]) {
      const r = await tick(base, at);
      assert.equal(r.status, 200);
      assert.equal(r.body.weekday, false, at);
      assert.equal(await count(db, "select count(*) as n from campaign_run"), before, `no run on ${at}`);
    }
    assert.equal(await count(db, "select count(*) as n from search_job"), 0, "no search on a weekend");
  }));

test("T4 the review queue returns only new people", () =>
  withDb("J20", async ({ base, db }) => {
    const total = await count(db, "select count(*) as n from campaign_person where campaign_id = $1", [HOLLISANT]);
    const r = await call(base, "GET", `/api/screens/review-queue?campaignId=${HOLLISANT}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const ids = r.body.data.people.map(p => p.personId);
    assert.equal(ids.length, 5, `5 new of ${total} in the campaign`);
    assert.ok(
      ids.every(id => id.startsWith("camp-hollisant-run-0830-person-")),
      "only the people of the last run"
    );
    const need = (await db.query("select need_id from campaign where id = $1", [HOLLISANT])).rows[0].needId;
    await db.query(
      "insert into decision (id, need_id, person_id, member_id, at, sample, kind, reason) values ('zz-d1', $1, $2, 'member-lena', now(), true, 'keep', null)",
      [need, ids[0]]
    );
    const again = await call(base, "GET", `/api/screens/review-queue?campaignId=${HOLLISANT}`);
    assert.deepEqual(
      again.body.data.people.map(p => p.personId),
      ids.slice(1),
      "a decided person leaves the queue"
    );
    assert.equal(again.body.data.reviewed, 1);
    assert.equal(again.body.data.total, 5);
  }));

test("T5 the six reads answer 200, parse against their schema and use one SQL statement", () =>
  withDb("J20", async ({ base }) => {
    /** @type {[string, { safeParse: (value: unknown) => { success: boolean } }][]} */
    const reads = [
      ["campaigns?scope=all", campaignsReadSchema],
      [`campaign?campaignId=${HOLLISANT}`, campaignReadSchema],
      ["campaign-new", campaignNewReadSchema],
      ["campaign-run?runId=camp-hollisant-run-0830", campaignRunReadSchema],
      [`review-queue?campaignId=${HOLLISANT}`, reviewQueueReadSchema],
      [
        `compare?campaignId=${HOLLISANT}&personIds=camp-hollisant-run-0830-person-1,camp-hollisant-run-0830-person-2`,
        compareReadSchema
      ]
    ];
    for (const [q, schema] of reads) {
      const r = await call(base, "GET", `/api/screens/${q}`);
      assert.equal(r.status, 200, `${q}: ${JSON.stringify(r.body)}`);
      assert.equal(schema.safeParse(r.body).success, true, q);
      assert.equal(r.sql, 2, `${q}: the identity statement plus ONE read statement`);
    }
    const list = (await call(base, "GET", "/api/screens/campaigns")).body.data;
    const hollisant = list.campaigns.find(c => c.id === HOLLISANT);
    assert.equal(hollisant.newPeople, 5, "the card counts the 5 new people");
    const run = (await call(base, "GET", "/api/screens/campaign-run?runId=camp-hollisant-run-0830")).body.data;
    assert.equal(run.people.length, 5);
    assert.equal(run.toReview, 5);
    const cmp = await call(base, "GET", `/api/screens/compare?campaignId=${HOLLISANT}&personIds=a,b,c,d`);
    assert.equal(cmp.status, 422, "a fourth person is refused");
  }));

test("T6 every member reads every team's campaigns; only a campaign's own members can edit it", () =>
  withDb("J20", async ({ base, db }) => {
    const all = await call(base, "GET", "/api/screens/campaigns?scope=all", { as: "member-joris" });
    assert.equal(all.status, 200);
    const card = all.body.data.campaigns.find(c => c.id === HOLLISANT);
    assert.ok(card, "a member of Team Delta reads Team Harbour's campaign");
    assert.equal(card.canEdit, false);
    assert.equal(
      (await call(base, "GET", `/api/screens/campaign?campaignId=${HOLLISANT}`, { as: "member-joris" })).status,
      200
    );
    const refused = await call(base, "POST", "/api/actions/pause-campaign", {
      as: "member-joris",
      body: { campaignId: HOLLISANT }
    });
    assert.equal(refused.status, 403, JSON.stringify(refused.body));
    assert.equal(
      (await db.query("select state from campaign where id = $1", [HOLLISANT])).rows[0].state,
      "running",
      "unchanged"
    );
    const teammate = await call(base, "POST", "/api/actions/pause-campaign", {
      as: "member-ruben",
      body: { campaignId: HOLLISANT }
    });
    assert.equal(teammate.status, 403, "a teammate who is not one of its members reads only");
    const own = await call(base, "POST", "/api/actions/pause-campaign", { body: { campaignId: HOLLISANT } });
    assert.equal(own.status, 200, JSON.stringify(own.body));
    assert.equal((await db.query("select state from campaign where id = $1", [HOLLISANT])).rows[0].state, "paused");
  }));

test("T7 a campaign with no need runs and fills the pool", () =>
  withDb("J1", async ({ base, db }) => {
    const started = await call(base, "POST", "/api/actions/start-campaign", {
      body: {
        needId: null,
        teamId: "team-harbour",
        schedule: "Weekdays at 07:00",
        poolFirst: true,
        memberIds: ["member-lena"]
      }
    });
    assert.equal(started.status, 200, JSON.stringify(started.body));
    const id = started.body.changes[0].id;
    const r = await tick(base, THURSDAY_0900);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const mine = r.body.runs.find(x => x.campaignId === id);
    assert.ok(mine?.created, "the pool campaign ran");
    const run = (
      await db.query("select people_found, new_people, failure_reason from campaign_run where id = $1", [mine.runId])
    ).rows[0];
    assert.equal(run.failureReason, null);
    assert.ok(run.newPeople > 0, "it took people");
    assert.equal(
      await count(
        db,
        "select count(*) as n from campaign_person cp join person p on p.id = cp.person_id where cp.campaign_id = $1",
        [id]
      ),
      run.newPeople,
      "each taken person is a person row of the pool"
    );
    assert.equal(await count(db, "select count(*) as n from search_job"), 0, "no need: no search job");
    const q = await call(base, "GET", `/api/screens/review-queue?campaignId=${id}`);
    assert.equal(
      q.body.data.people.length,
      run.newPeople,
      "the pool campaign's new people are the ones its last run took"
    );
  }));
