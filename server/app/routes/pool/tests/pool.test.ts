/* Contract tests of the pool part against the running router, on a scratch database holding seed
   state J15 (the journey of the pool). Run:
   DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/routes/pool/**\/*.test.ts'
   The tests run in order: each step builds on the rows the previous one wrote. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, call } from "./_harness.ts";
import { poolReadSchema, poolMergeReadSchema } from "../../../../../src/contracts/screens/api-pool.ts";
import { actionResultSchema } from "../../../../../src/contracts/index.ts";

const NOW = new Date("2026-12-03T10:00:00Z");
const AURELIE = "person-pool-aurelie"; // "Aurelie Nguyen Lefevre" from a search
const B05 = "crm-b05"; // "Aurélie Nguyên-Lefèvre" in CRM, bench end 2027-01-31
const B05_PERSON = "person-crm-crm-b05";
const MAILED = "person-pool-ines-m";
const CRM_IDS = ["crm-b01", "crm-b02", "crm-b03", "crm-b04", "crm-c01", "crm-c02", "crm-c03", B05];

let t;
const rowsOf = r => r.body.data.rows;
const refKey = x => `${x.ref.kind}:${x.ref.id}`;
const named = (r, text) => rowsOf(r).filter(x => `${x.firstName} ${x.lastName}`.includes(text));
const q = async (sql: string, params: unknown[] = []) => (await t.db.query(sql, params)).rows;

describe("api-pool", () => {
  before(async () => {
    t = await scratch("J15", NOW);
  });
  after(async () => {
    const left = await t.drop();
    assert.equal(left, 0, "the scratch database is left behind");
  });

  it("the routes load with the real router", () => {
    assert.deepEqual(t.report().failed, []);
  });

  it("no identity: the pool read answers 401", async () => {
    const r = await call(t.base, "GET", "/api/screens/pool", { as: null });
    assert.equal(r.status, 401);
    assert.equal(r.body.error.code, "unauthenticated");
  });

  it("pool: one SQL statement for the read, every line in the contract shape, CRM lines sample", async () => {
    const r = await call(t.base, "GET", "/api/screens/pool");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.sql, 2, "identity lookup + ONE pool statement");
    poolReadSchema.parse(r.body);
    const d = r.body.data;
    for (const id of CRM_IDS)
      assert.ok(
        rowsOf(r).some(x => refKey(x) === `crm:${id}`),
        `CRM record ${id} is in the pool`
      );
    for (const x of rowsOf(r).filter(y => y.crm)) assert.equal(x.sample, true);
    assert.equal(d.counts.crmRecords, 8);
    assert.equal(d.counts.bench, 5);
    assert.equal(d.counts.interviewed, 3);
    assert.equal(d.counts.bySource["proactive email"], 2);
    assert.equal(d.counts.bySource["campaign search"], 2);
    assert.equal(d.counts.everyone, rowsOf(r).length);
    // the chip "2 records": the search record and the CRM record of Aurélie point at each other
    const a = rowsOf(r).find(x => x.ref.id === AURELIE);
    const b = rowsOf(r).find(x => x.ref.id === B05);
    assert.deepEqual(a.twoRecords, { kind: "crm", id: B05 });
    assert.deepEqual(b.twoRecords, { kind: "person", id: AURELIE });
    assert.equal(b.freeFrom, "2027-01-31");
    assert.equal(d.counts.twoRecords, 2);
    // the caller's campaigns for the box "Add to a campaign"
    assert.deepEqual(d.campaigns.map(c => c.id).sort(), ["camp-hollisant", "camp-pool-harbour"]);
    assert.equal(d.campaigns.find(c => c.id === "camp-hollisant").needLabel, "Contract & Claim Manager");
  });

  it("pool: source filters keep only lines of those sources, still one statement", async () => {
    const r = await call(t.base, "GET", "/api/screens/pool?source=CRM&source=proactive%20email");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.sql, 2);
    poolReadSchema.parse(r.body);
    const keys = rowsOf(r).map(refKey).sort();
    assert.deepEqual(keys, [...CRM_IDS.map(id => `crm:${id}`), `person:${MAILED}`, "person:person-pool-ward"].sort());
    assert.equal(r.body.data.counts.inView, 10);
    const one = await call(t.base, "GET", "/api/screens/pool?source=proactive%20email");
    assert.deepEqual(
      rowsOf(one)
        .map(x => x.ref.id)
        .sort(),
      [MAILED, "person-pool-ward"]
    );
    const bad = await call(t.base, "GET", "/api/screens/pool?source=fax");
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.field, "source");
  });

  it("pool: tab and search narrow the lines", async () => {
    const bench = await call(t.base, "GET", "/api/screens/pool?tab=bench");
    assert.equal(rowsOf(bench).length, 5);
    assert.ok(rowsOf(bench).every(x => x.crm.kind === "consultant"));
    const s = await call(t.base, "GET", `/api/screens/pool?q=${encodeURIComponent("nguyen lefevre")}`);
    assert.deepEqual(rowsOf(s).map(refKey).sort(), [`crm:${B05}`, `person:${AURELIE}`]);
  });

  it("add-campaign-person: writes campaign_person with each person's source; a CRM record becomes a person with its CRM source", async () => {
    const r = await call(t.base, "POST", "/api/actions/add-campaign-person", {
      body: { campaignId: "camp-hollisant", personIds: [B05, MAILED, "crm-b01"], sourceKind: "campaign search" }
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    actionResultSchema.parse(r.body);
    const cp = await q(
      "select person_id, source_kind from campaign_person where campaign_id = 'camp-hollisant' order by person_id"
    );
    assert.deepEqual(cp, [
      { personId: "person-crm-crm-b01", sourceKind: "CRM" },
      { personId: B05_PERSON, sourceKind: "CRM" },
      { personId: MAILED, sourceKind: "proactive email" }
    ]);
    assert.deepEqual(await q("select kind, detail from source where person_id = $1", [B05_PERSON]), [
      { kind: "CRM", detail: B05 }
    ]);
    assert.equal(r.body.changes.filter(c => c.record === "campaign-person").length, 3);
    // the pool now shows the CRM person as a person line holding its CRM facts, no second CRM line
    const p = await call(t.base, "GET", "/api/screens/pool");
    assert.equal(rowsOf(p).filter(x => x.ref.id === B05).length, 0);
    const bp = rowsOf(p).find(x => x.ref.id === B05_PERSON);
    assert.equal(bp.crm.id, B05);
    assert.deepEqual(bp.campaignIds, ["camp-hollisant"]);
  });

  it("add-campaign-person: a person already in the campaign is skipped, nothing written twice", async () => {
    const r = await call(t.base, "POST", "/api/actions/add-campaign-person", {
      body: { campaignId: "camp-hollisant", personIds: [MAILED], sourceKind: "proactive email" }
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.changes, []);
    assert.equal(
      (await q("select count(*)::int as n from campaign_person where campaign_id = 'camp-hollisant'"))[0].n,
      3
    );
  });

  it("add-campaign-person: a member who is not a member of the campaign is refused; an unknown id writes nothing", async () => {
    const r = await call(t.base, "POST", "/api/actions/add-campaign-person", {
      as: "member-ruben",
      body: { campaignId: "camp-hollisant", personIds: ["person-pool-ward"], sourceKind: "proactive email" }
    });
    assert.equal(r.status, 403);
    assert.equal(r.body.ok, false);
    const u = await call(t.base, "POST", "/api/actions/add-campaign-person", {
      body: {
        campaignId: "camp-hollisant",
        personIds: ["person-pool-ward", "nobody-zz"],
        sourceKind: "proactive email"
      }
    });
    assert.equal(u.status, 404);
    assert.equal(
      (await q("select count(*)::int as n from campaign_person where campaign_id = 'camp-hollisant'"))[0].n,
      3
    );
  });

  it("pool-merge: one statement; CRM wins its facts and offers no choice for them", async () => {
    const r = await call(t.base, "GET", "/api/screens/pool-merge");
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.sql, 2, "identity lookup + ONE merge statement");
    poolMergeReadSchema.parse(r.body);
    const p = r.body.data.pair;
    assert.deepEqual(p.left.ref, { kind: "person", id: AURELIE });
    assert.deepEqual(p.right.ref, { kind: "person", id: B05_PERSON });
    assert.equal(p.right.record, "CRM");
    assert.equal(p.left.record, "LinkedIn");
    assert.equal(p.winner, "right");
    const free = p.facts.find(f => f.fact === "freeFrom");
    assert.deepEqual(
      [free.left, free.right, free.choice, free.keep, free.from],
      ["2027-03", "2027-01-31", false, "right", "CRM"]
    );
    for (const f of p.facts.filter(x => ["name", "freeFrom", "lastInterview", "notes"].includes(x.fact)))
      assert.equal(f.choice, false, f.fact);
    const role = p.facts.find(f => f.fact === "role");
    assert.equal(role.keep, "left", "a fact only LinkedIn holds stays");
    assert.equal(p.signals.find(s => s.signal === "name").match, true);
  });

  it("merge-person: refuses a CRM fact in factsKept and a non-CRM winner", async () => {
    const f = await call(t.base, "POST", "/api/actions/merge-person", {
      body: { winnerPersonId: B05_PERSON, mergedPersonId: AURELIE, factsKept: ["freeFrom"] }
    });
    assert.equal(f.status, 422);
    assert.equal(f.body.error.field, "factsKept");
    const w = await call(t.base, "POST", "/api/actions/merge-person", {
      body: { winnerPersonId: AURELIE, mergedPersonId: B05_PERSON, factsKept: [] }
    });
    assert.equal(w.status, 422);
    assert.equal((await q("select count(*)::int as n from person_merge"))[0].n, 0);
  });

  let mergeId;
  it("merge-person: one person with both sources, a person_merge row, CRM's end date", async () => {
    await t.db.query(
      "insert into source (id, person_id, thread_id, kind, detail, at, sample) values ('src-zz-aurelie', $1, null, 'LinkedIn inbound', null, '2026-12-03T09:00:00Z', true)",
      [AURELIE]
    );
    const r = await call(t.base, "POST", "/api/actions/merge-person", {
      body: { winnerPersonId: B05_PERSON, mergedPersonId: AURELIE, factsKept: ["role"] }
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    actionResultSchema.parse(r.body);
    mergeId = r.body.undoId;
    const rows = await q(`select winner_person_id, merged_person_id, facts_kept, "by", undone from person_merge`);
    assert.deepEqual(rows, [
      { winnerPersonId: B05_PERSON, mergedPersonId: AURELIE, factsKept: ["role"], by: "member-lena", undone: false }
    ]);
    const p = await call(t.base, "GET", "/api/screens/pool");
    poolReadSchema.parse(p.body);
    const lines = named(p, "Lef");
    assert.equal(lines.length, 1, "one line where there were two");
    const x = lines[0];
    assert.equal(x.ref.id, B05_PERSON);
    assert.deepEqual([...x.sources].sort(), ["CRM", "LinkedIn inbound", "campaign search"]);
    assert.deepEqual(x.records, ["CRM", "LinkedIn"]);
    assert.equal(x.freeFrom, "2027-01-31");
    assert.equal(x.lastName, "Nguyên-Lefèvre");
    assert.equal(x.role, "Contract Manager, energy");
    assert.deepEqual(x.mergedFrom, [mergeId]);
    assert.deepEqual([...x.campaignIds].sort(), ["camp-hollisant", "camp-pool-harbour"]);
    assert.equal(x.twoRecords, null);
    const m = await call(t.base, "GET", `/api/screens/pool-merge?merge=${mergeId}`);
    poolMergeReadSchema.parse(m.body);
    assert.equal(m.body.data.pair.merge.id, mergeId);
    assert.equal(
      m.body.data.pair.merge.undoUntil,
      new Date(Date.parse(m.body.data.pair.merge.at) + 30 * 60_000).toISOString().replace(".000Z", "Z")
    );
  });

  it("merge-person: a second merge of the same record is a conflict", async () => {
    const r = await call(t.base, "POST", "/api/actions/merge-person", {
      body: { winnerPersonId: "person-pool-joost", mergedPersonId: AURELIE, factsKept: [] }
    });
    assert.equal(r.status, 409);
  });

  it("undo-person-merge: both records come back with their own sources; a second undo is a conflict", async () => {
    const r = await call(t.base, "POST", "/api/actions/undo-person-merge", { body: { personMergeId: mergeId } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    actionResultSchema.parse(r.body);
    const p = await call(t.base, "GET", "/api/screens/pool");
    const lines = named(p, "Lef");
    assert.deepEqual(lines.map(x => x.ref.id).sort(), [AURELIE, B05_PERSON].sort());
    assert.deepEqual(lines.find(x => x.ref.id === AURELIE).sources, ["campaign search", "LinkedIn inbound"]);
    assert.deepEqual(lines.find(x => x.ref.id === B05_PERSON).sources, ["CRM"]);
    const again = await call(t.base, "POST", "/api/actions/undo-person-merge", { body: { personMergeId: mergeId } });
    assert.equal(again.status, 409);
  });

  it("undo-person-merge: refused after 30 minutes", async () => {
    const r = await call(t.base, "POST", "/api/actions/merge-person", {
      body: { winnerPersonId: B05_PERSON, mergedPersonId: AURELIE, factsKept: [] }
    });
    assert.equal(r.status, 200);
    await t.db.query("update person_merge set at = now() - interval '31 minutes' where id = $1", [r.body.undoId]);
    const u = await call(t.base, "POST", "/api/actions/undo-person-merge", { body: { personMergeId: r.body.undoId } });
    assert.equal(u.status, 422);
    assert.equal(u.body.error.code, "refused");
  });

  it("merge-person: a CRM record no person holds yet merges straight from its record id", async () => {
    await t.db.query(`insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample)
      values ('person-zz-camille', 'Camille', 'Delobelle', 'Contract analyst', null, 'https://example.invalid/in/zz', '[]', '[]', '[]', null, now(), true)`);
    const r = await call(t.base, "POST", "/api/actions/merge-person", {
      body: { winnerPersonId: "crm-b02", mergedPersonId: "person-zz-camille", factsKept: [] }
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const rows = await q("select winner_person_id from person_merge where merged_person_id = 'person-zz-camille'");
    assert.deepEqual(rows, [{ winnerPersonId: "person-crm-crm-b02" }]);
  });
});
