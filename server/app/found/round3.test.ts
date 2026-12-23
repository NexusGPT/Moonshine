/*
   F1 case A, F2 case G, F3 cases F1 and F2, F4 cases B, C and E (E with two connections), F5 case D (two connections), F6 cases I1 and I2,
   F7 case I3, F8 a (case K), b, c, d. Own scratch databases.*/
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { savePage, saveFull } from "./store.ts";
import { applyFoundSchema } from "./schema.ts";
import { afterPage } from "./hooks.ts";
import { linkCrm } from "./link.ts";
import { backfill } from "./backfill.ts";
import { scratch } from "./_harness.ts";
import { ALLOWED_SQL } from "../routes/v3/similar.ts";
import { matchLinkSql } from "../crm-copy/person-linkedin.ts";

let S;
const RULE = { ALLOWED_SQL, matchLinkSql };
const conn = async () => {
  const c = new pg.Client({ connectionString: S.url });
  await c.connect();
  return c;
};
const row = async k =>
  (await S.db.query("select * from found_person where key = $1", [k])).rows[0] ||
  null; /* select *: no crash on a missing column */
const byVendor = async (v, id) =>
  (
    await S.db.query(
      "select key, handle, vendor_ids, seen_count from found_person where vendor_ids @> jsonb_build_object($1::text, jsonb_build_array($2::text)) order by key",
      [v, id]
    )
  ).rows;
const sources = async k =>
  (await S.db.query("select run_id from found_person_source where person_key = $1 order by run_id", [k])).rows.map(
    x => x.run_id
  );
const wait = ms => new Promise(r => setTimeout(r, ms));

describe("found store round 3", () => {
  before(async () => {
    S = await scratch("round3");
  });
  after(async () => {
    if (S) await S.drop();
  });

  it("F1 (case A) a later short line never clears a kept value; a newer non-empty value replaces", async () => {
    await savePage(S.db, {
      runId: "run-a1",
      vendor: "pdl",
      people: [{ id: "a1", name: "Testa Invented", headline: "Engineer", location: "Lyon" }],
      at: "2026-12-01T10:00:00Z"
    });
    await savePage(S.db, {
      runId: "run-a2",
      vendor: "pdl",
      people: [{ id: "a1", name: "", headline: null }],
      at: "2026-12-02T10:00:00Z"
    });
    let r = await row("pdl:a1");
    assert.deepEqual([r.name, r.headline, r.place], ["Testa Invented", "Engineer", "Lyon"]);
    assert.deepEqual([r.short.name, r.short.headline, r.short.location], ["Testa Invented", "Engineer", "Lyon"]);
    await savePage(S.db, {
      runId: "run-a3",
      vendor: "pdl",
      people: [{ id: "a1", headline: "Lead engineer" }],
      at: "2026-12-03T10:00:00Z"
    });
    r = await row("pdl:a1");
    assert.deepEqual([r.name, r.headline, r.short.headline], ["Testa Invented", "Lead engineer", "Lead engineer"]);
  });

  it("F2 (case G) a later poorer full never erases a field of a richer one; a non-empty list replaces", async () => {
    await saveFull(S.db, {
      vendor: "renidly",
      personId: "g1",
      handle: "gus-invented-x1",
      at: "2026-12-01T10:00:00Z",
      record: {
        id: "g1",
        name: "Gus Invented",
        headline: "Data lead",
        skills: ["sql", "python"],
        experience: [{ title: "Lead", company: "Invented Co" }]
      }
    });
    await saveFull(S.db, {
      vendor: "linkdapi",
      personId: "lg1",
      handle: "gus-invented-x1",
      at: "2026-12-02T10:00:00Z",
      record: { id: "lg1", name: "Gus Invented", skills: [], headline: "" }
    });
    let r = await row("li:gus-invented-x1");
    assert.deepEqual(r.full.skills, ["sql", "python"]);
    assert.deepEqual(r.full.experience, [{ title: "Lead", company: "Invented Co" }]);
    assert.equal(r.full.headline, "Data lead");
    await saveFull(S.db, {
      vendor: "renidly",
      personId: "g1",
      handle: "gus-invented-x1",
      at: "2026-12-03T10:00:00Z",
      record: { id: "g1", skills: ["dbt"] }
    });
    r = await row("li:gus-invented-x1");
    assert.deepEqual(r.full.skills, ["dbt"]);
    assert.equal(r.full.headline, "Data lead");
  });

  it("F3 (cases F1, F2) a contact part is replaced only by a later or equal part with an address or a number", async () => {
    const save = part => saveFull(S.db, { vendor: "renidly", personId: "f1", handle: "fay-invented-x1", parts: part });
    await save({ email: { workEmail: "fay@invented.test", at: "2026-12-05T10:00:00Z" } });
    await save({ email: { workEmail: "old@invented.test", at: "2026-11-01T10:00:00Z" } });
    let r = await row("li:fay-invented-x1");
    assert.deepEqual(
      [r.contact.email.workEmail, r.contact.email.at],
      ["fay@invented.test", "2026-12-05T10:00:00Z"],
      "an older part never replaces a newer one"
    );
    await save({ email: { workEmail: null, at: "2026-12-06T10:00:00Z" } });
    await save({
      phone: { phoneNumbers: ["+44 7700 900010"], phones: [{ number: "+44 7700 900010" }], at: "2026-12-05T10:00:00Z" }
    });
    await save({ phone: { phoneNumbers: [], phones: [], at: "2026-12-07T10:00:00Z" } });
    r = await row("li:fay-invented-x1");
    assert.equal(r.contact.email.workEmail, "fay@invented.test", "an empty email part never replaces a found one");
    assert.deepEqual(
      r.contact.phone.phoneNumbers,
      ["+44 7700 900010"],
      "an empty phone part never replaces a found one"
    );
    await save({ email: { workEmail: "new@invented.test", at: "2026-12-08T10:00:00Z" } });
    assert.equal(
      (await row("li:fay-invented-x1")).contact.email.workEmail,
      "new@invented.test",
      "a later part with an address replaces"
    );
  });

  it("F4 (case B) first without a handle, then another vendor with it, then the first vendor with it: ONE row", async () => {
    await savePage(S.db, {
      runId: "run-b1",
      vendor: "pdl",
      people: [{ id: "b1", name: "Bea Invented" }],
      at: "2026-12-01T10:00:00Z"
    });
    await savePage(S.db, {
      runId: "run-b2",
      vendor: "renidly",
      people: [{ id: "rb1", name: "Bea Invented", linkedin: "https://www.linkedin.com/in/bea-invented-x1" }],
      at: "2026-12-02T10:00:00Z"
    });
    await savePage(S.db, {
      runId: "run-b3",
      vendor: "pdl",
      people: [{ id: "b1", name: "Bea Invented", linkedin: "https://www.linkedin.com/in/bea-invented-x1" }],
      at: "2026-12-03T10:00:00Z"
    });
    const rows = (
      await S.db.query("select key from found_person where key in ('pdl:b1', 'li:bea-invented-x1') order by key")
    ).rows.map(x => x.key);
    assert.deepEqual(rows, ["li:bea-invented-x1"]);
    const r = await row("li:bea-invented-x1");
    assert.deepEqual(r.vendor_ids, { pdl: ["b1"], renidly: ["rb1"] });
    assert.deepEqual(
      await sources("li:bea-invented-x1"),
      ["run-b1", "run-b2", "run-b3"],
      "the source rows of the row without a handle moved"
    );
    assert.equal(r.seen_count, 3);
  });

  it("F4 (case C) one page with the same id twice, without and with the handle: ONE row", async () => {
    await savePage(S.db, {
      runId: "run-c1",
      vendor: "pdl",
      people: [
        { id: "c1", name: "Cy Invented" },
        { id: "c1", name: "Cy Invented", linkedin: "https://www.linkedin.com/in/cy-invented-x1" }
      ]
    });
    assert.deepEqual(
      (await byVendor("pdl", "c1")).map(x => x.key),
      ["li:cy-invented-x1"]
    );
  });

  it("F4 (case E) two writes at the same moment on two connections, one without and one with the handle: ONE row", async () => {
    const A = await conn(),
      B = await conn();
    try {
      await A.query("begin");
      await savePage(A, {
        runId: "run-e1",
        vendor: "pdl",
        schemaReady: true,
        inTransaction: true,
        people: [{ id: "e1", name: "Eve Invented" }]
      });
      const pb = savePage(B, {
        runId: "run-e2",
        vendor: "pdl",
        schemaReady: true,
        people: [{ id: "e1", name: "Eve Invented", linkedin: "https://www.linkedin.com/in/eve-invented-x1" }]
      });
      await wait(500);
      await A.query("commit");
      await pb;
    } finally {
      await A.end();
      await B.end();
    }
    assert.deepEqual(
      (await byVendor("pdl", "e1")).map(x => x.key),
      ["li:eve-invented-x1"]
    );
  });

  it("F5 (case D) two writes of the same run at the same moment never count the run twice", async () => {
    await savePage(S.db, {
      runId: "run-d0",
      vendor: "pdl",
      people: [{ id: "d1", name: "Dee Invented" }],
      at: "2026-12-01T10:00:00Z"
    });
    const A = await conn(),
      B = await conn();
    try {
      await A.query("begin");
      await savePage(A, {
        runId: "run-d1",
        vendor: "pdl",
        schemaReady: true,
        inTransaction: true,
        people: [{ id: "d1", name: "Dee Invented" }],
        at: "2026-12-02T10:00:00Z"
      });
      const pb = savePage(B, {
        runId: "run-d1",
        vendor: "pdl",
        schemaReady: true,
        people: [{ id: "d1", name: "Dee Invented" }],
        at: "2026-12-02T10:00:00Z"
      });
      await wait(500);
      await A.query("commit");
      await pb;
    } finally {
      await A.end();
      await B.end();
    }
    const r = await row("pdl:d1");
    assert.deepEqual([r.seen_count, (await sources("pdl:d1")).length], [2, 2]);
  });

  it("F6 (cases I1, I2) the do-not-contact mark is on the found record, true when ANY CRM person with the handle is marked; a later link moves it both ways", async () => {
    await S.db.query(`insert into crm_person (id, kind, crm_id, linkedin_url, do_not_contact) values
      ('candidate:1', 'candidate', '1', 'https://www.linkedin.com/in/ida-invented-x1', false), ('candidate:2', 'candidate', '2', 'https://www.linkedin.com/in/ida-invented-x1', true)`);
    await savePage(S.db, {
      runId: "run-i1",
      vendor: "renidly",
      people: [{ id: "i1", linkedin: "https://www.linkedin.com/in/ida-invented-x1" }]
    });
    await linkCrm(S.db, RULE);
    let r = await row("li:ida-invented-x1");
    assert.deepEqual(
      [r.crm_do_not_contact, r.crm_person_id],
      [true, "candidate:2"],
      "the mark is on the record; the marked CRM person is the one linked"
    );
    await S.db.query("update crm_person set do_not_contact = false where id = 'candidate:2'");
    await linkCrm(S.db, RULE);
    r = await row("li:ida-invented-x1");
    assert.deepEqual([r.crm_do_not_contact, r.crm_person_id], [false, "candidate:1"]);
    await S.db.query("update crm_person set do_not_contact = true where id = 'candidate:1'");
    await linkCrm(S.db, RULE);
    assert.equal((await row("li:ida-invented-x1")).crm_do_not_contact, true);
  });

  it("F7 (case I3) an encoded handle on the CRM side and on the found side is the same handle", async () => {
    await S.db.query(
      "insert into crm_person (id, kind, crm_id, linkedin_url, do_not_contact) values ('candidate:3', 'candidate', '3', 'https://www.linkedin.com/in/jos%C3%A9-invented-x1', true)"
    );
    await savePage(S.db, {
      runId: "run-i3",
      vendor: "renidly",
      people: [{ id: "i3", linkedin: "https://www.linkedin.com/in/jos%C3%A9-invented-x1" }]
    });
    await linkCrm(S.db, RULE);
    const r = (await S.db.query("select * from found_person where handle like 'jos%-invented-x1'")).rows.map(x => ({
      key: x.key,
      crm_person_id: x.crm_person_id,
      crm_do_not_contact: x.crm_do_not_contact
    }));
    assert.deepEqual(r, [{ key: "li:josé-invented-x1", crm_person_id: "candidate:3", crm_do_not_contact: true }]);
  });

  it("F8a (case K) a hook gives up after 2 seconds of waiting for a lock: a miss counted, never a stalled run", async () => {
    const A = await conn(),
      B = await conn();
    let r, ms;
    try {
      await A.query("begin");
      await applyFoundSchema(A); /* the backfill holds the schema's lock for its whole transaction */
      const log: string[] = [],
        t0 = Date.now();
      const p = afterPage(
        B,
        { runId: "00000000-0000-4000-8000-000000000004", vendor: "pdl", people: [{ id: "k1" }] },
        l => log.push(l)
      ).then(x => {
        ms = Date.now() - t0;
        return x;
      });
      r = await Promise.race([p, wait(4000).then(() => "still waiting after 4000 ms")]);
      await A.query("rollback");
      await p; /* the lock is gone: a hook that waited ends now */
      assert.deepEqual(r, { saved: 0, storeMisses: 1 });
      assert.match(log[0], /code=55P03$/);
    } finally {
      await A.end();
      await B.end();
    }
    assert.ok(ms !== undefined);
    assert.ok(ms >= 1900 && ms < 2900, `gave up after ${ms} ms`);
  });

  it("F8b a second id of the same vendor for one person is kept, and finds the person again", async () => {
    await savePage(S.db, {
      runId: "run-v1",
      vendor: "pdl",
      people: [{ id: "v1", linkedin: "https://www.linkedin.com/in/val-invented-x1" }]
    });
    await savePage(S.db, {
      runId: "run-v2",
      vendor: "pdl",
      people: [{ id: "v2", linkedin: "https://www.linkedin.com/in/val-invented-x1" }]
    });
    await savePage(S.db, { runId: "run-v3", vendor: "pdl", people: [{ id: "v2" }] });
    assert.deepEqual((await row("li:val-invented-x1")).vendor_ids, { pdl: ["v1", "v2"] });
    assert.deepEqual(
      (await byVendor("pdl", "v2")).map(x => x.key),
      ["li:val-invented-x1"]
    );
    assert.equal((await row("li:val-invented-x1")).seen_count, 3);
  });

  it("F8c the backfill never files an id under a vendor the document does not name; F8d a need add is not a second sighting", async () => {
    const put = (k, v) =>
      S.db.query("insert into app_state (key, value) values ($1, $2::jsonb)", [k, JSON.stringify(v)]);
    const R = "00000000-0000-4000-8000-000000000005";
    await put(`@server/people-run.${R}`, {
      v: 2,
      vendor: "renidly",
      userId: "u-1",
      startedAt: "2026-12-07T09:00:00Z",
      docs: [{ k: 0, n: 1 }]
    });
    await put(`@server/people-run.${R}.p0`, {
      people: [{ id: "rn-w1", handle: "wil-invented-x1", name: "Wil Invented" }]
    });
    await put("x.found.0", {
      "pdl-rn-w1": {
        person: { id: "pdl-rn-w1", name: "Wil Invented", linkedin: "https://www.linkedin.com/in/wil-invented-x1" },
        at: "2026-12-07T11:00:00Z"
      },
      "pdl-zz9": {
        person: { id: "pdl-zz9", name: "Zed Invented", linkedin: "https://www.linkedin.com/in/zed-invented-x1" },
        at: "2026-12-07T11:00:00Z"
      },
      "pdl-zz10": { person: { id: "pdl-zz10", name: "Nil Invented" }, at: "2026-12-07T11:00:00Z" }
    });
    const c = await conn();
    let counts;
    try {
      counts = await backfill(c, {});
    } finally {
      await c.end();
    }
    assert.deepEqual(
      (await row("li:wil-invented-x1")).vendor_ids,
      { renidly: ["rn-w1"] },
      "F8c: no pdl id from a record that names no vendor"
    );
    assert.equal((await row("li:wil-invented-x1")).seen_count, 1, "F8d: the need add is not a second sighting");
    assert.deepEqual((await row("li:zed-invented-x1")).vendor_ids, {}, "F8c: kept by its handle, no vendor id");
    assert.equal(
      (await S.db.query("select count(*)::int as n from found_person where name = 'Nil Invented'")).rows[0].n,
      0,
      "F8c: no vendor and no handle: skipped"
    );
    assert.equal(counts.skipped["no-vendor"], 1);
  });
});
