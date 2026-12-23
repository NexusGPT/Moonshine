/* The contract test of the CRM adapter (docs/CONTRACT.md "CRM adapter"). The SAME file runs
   against the sample adapter today and against the real CRM adapter later: only the harness
   changes. Default harness: ./harness-sample.ts (a scratch database with seed state 'base').
   Another adapter: CRM_HARNESS=<absolute path of its harness> (same exports, see the sample one).
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test server/app/adapters/crm-sample/tests/contract.test.ts */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import {
  crmPersonSchema,
  crmAdapterRecordSchema,
  crmWriteResultSchema,
  apiErrorSchema,
  CRM_UNDO_MINUTES
} from "../../../../../src/contracts/index.ts";

const harnessUrl = process.env.CRM_HARNESS
  ? pathToFileURL(process.env.CRM_HARNESS).href
  : new URL("./harness-sample.ts", import.meta.url).href;
const MINUTE = 60_000;

let h: Awaited<ReturnType<typeof import("./harness-sample.ts").openHarness>> & {
  capabilities?: { createsPerson?: boolean };
};
let crm;
let k: typeof h.known;

const ids = list => list.map(p => p.id).sort();
const strictPerson = p => {
  assert.deepEqual(crmPersonSchema.parse(p), p, "a CrmPerson with exactly the contract keys");
  assert.equal(p.sample, h.expectSample, `row ${p.id} sample flag`);
};
const strictRecord = r => {
  assert.deepEqual(crmAdapterRecordSchema.parse(r), r, "a CrmAdapterRecord with exactly the contract keys");
  assert.equal(r.sample, h.expectSample, `record ${r.id} sample flag`);
};
async function rejectsWith(promise, code, field) {
  await assert.rejects(promise, e => {
    assert.ok(e instanceof Error && "code" in e && "toApiError" in e && typeof e.toApiError === "function");
    assert.equal(e.code, code, `error code (message: ${e.message})`);
    if (field !== undefined) assert.equal("field" in e ? e.field : undefined, field, "error field");
    assert.deepEqual(apiErrorSchema.parse(e.toApiError()), e.toApiError(), "toApiError is an ApiError");
    return true;
  });
}
/** A harness may declare capabilities: { createsPerson: false } (the real CRM adapter records only on a
    person CRM holds). Default true. The write cases then use the CRM person as their target. */
const createsPerson = () => h.capabilities?.createsPerson !== false;
const writeTarget = () => (createsPerson() ? k.newPerson.id : k.crmPersonId);
const refusedWith = (result, code) => {
  assert.equal(result.ok, false, "the undo is refused");
  assert.deepEqual(apiErrorSchema.parse(result.error), result.error, "the refusal carries an ApiError");
  assert.equal(result.error.code, code);
};

describe("CRM adapter contract", () => {
  before(async () => {
    const mod = await import(harnessUrl);
    h = await mod.openHarness();
    crm = h.adapter;
    k = h.known;
  });
  after(async () => {
    if (h) await h.close();
  });
  beforeEach(async () => {
    await h.reset();
  });

  it("listBench returns the consultants of each unit, each a CrmPerson with the sample flag", async () => {
    let total = 0;
    for (const [unit, expected] of Object.entries(k.benchByUnit)) {
      const people = await crm.listBench({ unit });
      people.forEach(strictPerson);
      assert.deepEqual(ids(people), [...expected].sort(), `bench of ${unit}`);
      for (const p of people) assert.equal(p.unit.toLowerCase(), unit.toLowerCase());
      for (let i = 1; i < people.length; i += 1)
        assert.ok((people[i - 1].benchEnd ?? "9999") <= (people[i].benchEnd ?? "9999"), "soonest bench end first");
      total += people.length;
    }
    assert.equal(total, Object.values(k.benchByUnit).flat().length);
    for (const id of k.pastIds)
      assert.ok(!Object.values(k.benchByUnit).flat().includes(id), "a past candidate is not on the bench");
  });

  it("listBench compares the unit without case, gives [] for an unknown unit, refuses a blank one", async () => {
    const [unit, expected] = Object.entries(k.benchByUnit)[0];
    const otherCase = unit === unit.toLowerCase() ? unit.toUpperCase() : unit.toLowerCase();
    assert.deepEqual(ids(await crm.listBench({ unit: ` ${otherCase} ` })), [...expected].sort());
    assert.deepEqual(await crm.listBench({ unit: "No Such Unit" }), []);
    await rejectsWith(crm.listBench({ unit: "  " }), "invalid", "unit");
  });

  it("listPastCandidates finds by name words, accents and case ignored; an empty text gives every past candidate", async () => {
    const all = await crm.listPastCandidates({ text: "" });
    all.forEach(strictPerson);
    assert.deepEqual(ids(all), [...k.pastIds].sort());
    for (let i = 1; i < all.length; i += 1)
      assert.ok((all[i - 1].lastInterview ?? "") >= (all[i].lastInterview ?? ""), "latest interview first");
    const found = await crm.listPastCandidates({ text: k.pastSearch.text });
    found.forEach(strictPerson);
    assert.deepEqual(ids(found), [...k.pastSearch.ids].sort());
    assert.deepEqual(await crm.listPastCandidates({ text: "zzqx nobody" }), []);
  });

  it("getRecord returns the record of a known id, null for an unknown one", async () => {
    const r = await crm.getRecord(k.crmPersonId);
    strictRecord(r);
    assert.equal(r.id, k.crmPersonId);
    assert.equal(await crm.getRecord(k.unknownId), null);
    await rejectsWith(crm.getRecord(""), "invalid", "personId");
  });

  it("writeInterviewRecord on a person new to CRM: the result shape, then the record and the search show it", async () => {
    const before = await crm.getRecord(k.newPerson.id);
    assert.equal(before, null, "the person is not in CRM before");
    if (!createsPerson()) {
      // An adapter that cannot create a CRM person refuses, writes nothing, and still records on a person CRM holds.
      await rejectsWith(
        crm.writeInterviewRecord({ personId: k.newPerson.id, needId: k.needId, notes: "x" }),
        "not-found",
        "personId"
      );
      assert.equal(await crm.getRecord(k.newPerson.id), null);
      const w = await crm.writeInterviewRecord({
        personId: k.crmPersonId,
        needId: k.needId,
        notes: "  Strong on claims; Dutch and French.  "
      });
      assert.deepEqual(crmWriteResultSchema.parse(w), w);
      assert.equal(w.sample, h.expectSample);
      assert.equal(
        Date.parse(w.recordedAt),
        Date.parse("2026-12-03T10:00:00Z"),
        "recordedAt is the moment of the write"
      );
      const r = await crm.getRecord(k.crmPersonId);
      strictRecord(r);
      assert.equal(r.interviewNotes, "Strong on claims; Dutch and French.");
      assert.equal(r.recordedAt, w.recordedAt);
      assert.equal(r.lastInterview, w.recordedAt.slice(0, 10));
      return;
    }
    const w = await crm.writeInterviewRecord({
      personId: k.newPerson.id,
      needId: k.needId,
      notes: "  Strong on claims; Dutch and French.  "
    });
    assert.deepEqual(crmWriteResultSchema.parse(w), w);
    assert.equal(w.sample, h.expectSample);
    assert.equal(Date.parse(w.recordedAt), Date.parse("2026-12-03T10:00:00Z"), "recordedAt is the moment of the write");
    const r = await crm.getRecord(k.newPerson.id);
    strictRecord(r);
    assert.equal(r.name, k.newPerson.name);
    assert.equal(r.interviewNotes, "Strong on claims; Dutch and French.");
    assert.equal(r.recordedAt, w.recordedAt);
    assert.equal(r.lastInterview, w.recordedAt.slice(0, 10));
    assert.deepEqual(ids(await crm.listPastCandidates({ text: k.newPerson.name.split(" ")[0] })), [k.newPerson.id]);
  });

  it("writeInterviewRecord on a person already in CRM updates that one record", async () => {
    const pastBefore = await crm.listPastCandidates({ text: "" });
    const w = await crm.writeInterviewRecord({
      personId: k.crmPersonId,
      needId: k.needId,
      notes: "Second interview, ready to present."
    });
    const r = await crm.getRecord(k.crmPersonId);
    strictRecord(r);
    assert.equal(r.interviewNotes, "Second interview, ready to present.");
    assert.equal(r.recordedAt, w.recordedAt);
    assert.equal((await crm.listPastCandidates({ text: "" })).length, pastBefore.length, "still one record per person");
  });

  it("writeInterviewRecord refuses blank notes, an unknown need and an unknown person, and writes nothing", async () => {
    await rejectsWith(
      crm.writeInterviewRecord({ personId: k.newPerson.id, needId: k.needId, notes: "   " }),
      "invalid",
      "notes"
    );
    await rejectsWith(
      crm.writeInterviewRecord({ personId: k.newPerson.id, needId: "need-zz-unknown", notes: "x" }),
      "not-found",
      "needId"
    );
    await rejectsWith(
      crm.writeInterviewRecord({ personId: k.unknownId, needId: k.needId, notes: "x" }),
      "not-found",
      "personId"
    );
    assert.equal(await crm.getRecord(k.newPerson.id), null);
    assert.equal(await crm.getRecord(k.unknownId), null);
  });

  it(`undoRecord at exactly ${CRM_UNDO_MINUTES} minutes succeeds and the person is as before the write`, async () => {
    const target = writeTarget();
    const before = await crm.getRecord(target);
    const w = await crm.writeInterviewRecord({ personId: target, needId: k.needId, notes: "To undo." });
    h.advance(CRM_UNDO_MINUTES * MINUTE);
    assert.deepEqual(await crm.undoRecord(w.recordId), { ok: true });
    assert.deepEqual(await crm.getRecord(target), before);
    if (createsPerson()) assert.deepEqual(await crm.listPastCandidates({ text: k.newPerson.name }), []);
  });

  it("undoRecord of a re-record puts back the earlier notes and dates", async () => {
    const first = await crm.getRecord(k.crmPersonId);
    const w = await crm.writeInterviewRecord({
      personId: k.crmPersonId,
      needId: k.needId,
      notes: "Re-record to undo."
    });
    h.advance(4 * MINUTE + 59_000);
    assert.deepEqual(await crm.undoRecord(w.recordId), { ok: true });
    assert.deepEqual(await crm.getRecord(k.crmPersonId), first);
  });

  it(`undoRecord after ${CRM_UNDO_MINUTES} minutes is refused and changes nothing`, async () => {
    const target = writeTarget();
    const w = await crm.writeInterviewRecord({ personId: target, needId: k.needId, notes: "Too late to undo." });
    const kept = await crm.getRecord(target);
    h.advance(CRM_UNDO_MINUTES * MINUTE + 1_000);
    refusedWith(await crm.undoRecord(w.recordId), "refused");
    assert.deepEqual(await crm.getRecord(target), kept);
  });

  it("undoRecord twice, of an unknown id, or of a record a later one replaced, is not-found", async () => {
    const w1 = await crm.writeInterviewRecord({ personId: k.crmPersonId, needId: k.needId, notes: "First." });
    h.advance(MINUTE);
    const w2 = await crm.writeInterviewRecord({ personId: k.crmPersonId, needId: k.needId, notes: "Second." });
    refusedWith(await crm.undoRecord(w1.recordId), "not-found");
    assert.equal(
      (await crm.getRecord(k.crmPersonId)).interviewNotes,
      "Second.",
      "the older id did not touch the later record"
    );
    assert.deepEqual(await crm.undoRecord(w2.recordId), { ok: true });
    refusedWith(await crm.undoRecord(w2.recordId), "not-found");
    refusedWith(await crm.undoRecord("not-a-record-id"), "not-found");
  });
});
