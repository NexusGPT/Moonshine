/*
   Run: node --test server/app/found/store.test.ts (own scratch database) */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { savePage, saveFull, searchTextOf } from "./store.ts";
import { ensureFoundSchema } from "./schema.ts";
import { scratch, storeSnapshot, counting, pdlRecord, renidlyRow, renidlyFull, PIC } from "./_harness.ts";
import { mapPerson } from "../routes/v3/people-search.ts";
import { mapSearchRow, mapFullRecord } from "../../../connectors/people-search/renidly/lib/map.ts";

let S;
const rows = async (sql, p: unknown[] = []) => (await S.db.query(sql, p)).rows;
const person = async key => (await rows("select * from found_person where key = $1", [key]))[0];

describe("found store", () => {
  before(async () => {
    S = await scratch("store");
  });
  after(async () => {
    if (S) await S.drop();
  });

  it("P1 a page twice with the same run: the same rows, seen_count moved once; a second run moves it again", async () => {
    const people = [1, 2, 3].map(n => mapPerson(pdlRecord(n)));
    const a = await savePage(S.db, { runId: "run-aaaa-1", vendor: "pdl", userId: "u-1", searchKey: "s-1", people });
    assert.deepEqual(
      { ...a, skipped: undefined },
      { people: 3, inserted: 3, updated: 0, sources: 3, skipped: undefined }
    );
    const snap = await storeSnapshot(S.db);
    const b = await savePage(S.db, { runId: "run-aaaa-1", vendor: "pdl", userId: "u-1", searchKey: "s-1", people });
    assert.deepEqual([b.inserted, b.updated, b.sources], [0, 0, 0]);
    assert.equal(await storeSnapshot(S.db), snap, "the same input twice changes nothing");
    const p = await person("li:zorvan-quillet-1");
    assert.equal(p.seen_count, 1);
    assert.deepEqual(p.vendor_ids, { pdl: ["pdlid-1"] });
    await savePage(S.db, {
      runId: "run-aaaa-2",
      vendor: "pdl",
      userId: "u-2",
      searchKey: "s-2",
      people: people.slice(0, 1)
    });
    assert.equal((await person("li:zorvan-quillet-1")).seen_count, 2);
    const src = await rows(
      "select run_id, vendor, search_key, by_user, place_in_run from found_person_source where person_key = 'li:zorvan-quillet-1' order by run_id"
    );
    assert.deepEqual(src, [
      { run_id: "run-aaaa-1", vendor: "pdl", search_key: "s-1", by_user: "u-1", place_in_run: 0 },
      { run_id: "run-aaaa-2", vendor: "pdl", search_key: "s-2", by_user: "u-2", place_in_run: 0 }
    ]);
  });

  it("P2 a person first seen without a handle and later with one stays ONE row and gets the handle", async () => {
    const lite = mapSearchRow(renidlyRow(50, { handle: null, url: null }));
    await savePage(S.db, { runId: "run-bbbb-1", vendor: "renidly", people: [lite] });
    assert.ok(await person("renidly:rn-50"));
    await savePage(S.db, { runId: "run-bbbb-2", vendor: "renidly", people: [mapSearchRow(renidlyRow(50))] });
    const all = await rows(
      'select key, handle, seen_count from found_person where vendor_ids @> \'{"renidly":["rn-50"]}\''
    );
    assert.deepEqual(all, [{ key: "li:vellis-ardon-50", handle: "vellis-ardon-50", seen_count: 2 }]);
  });

  it("P3 two vendors with one handle are ONE row with two entries in vendor_ids", async () => {
    await savePage(S.db, {
      runId: "run-cccc-1",
      vendor: "renidly",
      people: [mapSearchRow(renidlyRow(60, { handle: "zorvan-quillet-60" }))]
    });
    await savePage(S.db, { runId: "run-cccc-2", vendor: "pdl", people: [mapPerson(pdlRecord(60))] });
    const all = await rows("select key, vendor_ids from found_person where handle = 'zorvan-quillet-60'");
    assert.deepEqual(all, [{ key: "li:zorvan-quillet-60", vendor_ids: { renidly: ["rn-60"], pdl: ["pdlid-60"] } }]);
  });

  it("P4 never a merge by name: two people of one name and no handle are two rows", async () => {
    await savePage(S.db, {
      runId: "run-dddd-1",
      vendor: "pdl",
      people: [
        mapPerson(pdlRecord(70, { linkedin_url: null, full_name: "same name" })),
        mapPerson(pdlRecord(71, { linkedin_url: null, full_name: "same name" }))
      ]
    });
    assert.equal((await rows("select key from found_person where name = 'Same Name'")).length, 2);
  });

  it("P5 a short line never replaces a full profile; the full one is stored once; its parts go to contact", async () => {
    const full = { ...mapFullRecord(renidlyFull(80)), id: "rn-80" };
    await savePage(S.db, { runId: "run-eeee-1", vendor: "renidly", people: [mapSearchRow(renidlyRow(80))] });
    const r1 = await saveFull(S.db, {
      vendor: "renidly",
      personId: "rn-80",
      handle: full.handle,
      record: full,
      at: "2026-12-08T00:10:00Z"
    });
    assert.deepEqual(r1, { saved: 1, inserted: 0, updated: 1 });
    const snap = await storeSnapshot(S.db);
    const r2 = await saveFull(S.db, {
      vendor: "renidly",
      personId: "rn-80",
      handle: full.handle,
      record: full,
      at: "2026-12-08T00:20:00Z"
    });
    assert.equal(r2.saved, 0, "the same full profile again changes nothing");
    assert.equal(await storeSnapshot(S.db), snap);
    await savePage(S.db, {
      runId: "run-eeee-2",
      vendor: "renidly",
      people: [mapSearchRow(renidlyRow(80, { headline: "A later short headline" }))]
    });
    const p = await person("li:vellis-ardon-80");
    assert.equal(p.full.title, "Cloud architect", "full kept");
    assert.equal(p.headline, "Invented cloud architect", "headline from full, not from the later short line");
    assert.equal(p.short.headline, "A later short headline", "the short line itself moves");
    assert.equal(p.full_vendor, "renidly");
    assert.equal(p.seen_count, 2);
    const email = {
      workEmail: "va80@invented.example",
      emailConfidence: "high",
      emailCatchAll: false,
      at: "2026-12-08T00:30:00Z"
    };
    await saveFull(S.db, { vendor: "renidly", personId: "rn-80", parts: { email } });
    const snap2 = await storeSnapshot(S.db);
    assert.equal((await saveFull(S.db, { vendor: "renidly", personId: "rn-80", parts: { email } })).saved, 0);
    assert.equal(await storeSnapshot(S.db), snap2);
    assert.deepEqual((await person("li:vellis-ardon-80")).contact, { email });
  });

  it("P6 search_text never holds a birth date, a birth year, a gender or a picture address; no column but short/full holds them", async () => {
    const rec = pdlRecord(90, {
      sex: "nonbinaryzz",
      birth_year: 1971,
      birth_date: "1971-05-06",
      summary: `See ${PIC} for my photo.`
    });
    const mapped = mapPerson(rec);
    assert.equal(mapped.raw.profile_pic_url, PIC, "the mapped record carries the picture (as today)");
    await savePage(S.db, { runId: "run-ffff-1", vendor: "pdl", people: [mapped] });
    await saveFull(S.db, { vendor: "pdl", personId: mapped.id, record: mapped });
    const p = await person("li:zorvan-quillet-90");
    const text = (await rows("select search_text::text as t from found_person where key = 'li:zorvan-quillet-90'"))[0]
      .t;
    for (const bad of ["nonbinaryzz", "1971", "05-06", "licdn", "zz-invented-picture", ".jpg", "female"])
      assert.ok(!text.includes(bad), `search_text holds ${bad}`);
    assert.ok(text.includes("kafka") && text.includes("photo"), "search_text holds skills and summary words");
    const whole = JSON.stringify(p);
    assert.ok(!whole.includes(PIC) && !whole.includes("licdn"), "no picture address in any column");
    const { short, full, ...rest } = p;
    const others = JSON.stringify(rest);
    for (const bad of ["nonbinaryzz", "1971"])
      assert.ok(!others.includes(bad), `a column other than short/full holds ${bad}`);
    assert.equal(short.gender, "nonbinaryzz", "short keeps the mapped gender as today");
    assert.equal(full.birthDate, "1971-05-06", "full keeps the mapped birth date as today");
    assert.equal(searchTextOf({ gender: "x1", birthYear: 1999, birthDate: "1999-01-01", picture: PIC }), "");
  });

  it("P7 savePage of 100 people is ONE transaction of 7 statements (round 3 F4, F5: the lock, then a fresh read)", async () => {
    const c = counting(S.db);
    await ensureFoundSchema(c);
    c.n = 0; /* the schema statements run once per database object, before the first write (schema.test.ts K2) */
    const people = Array.from({ length: 100 }, (_, i) => mapPerson(pdlRecord(1000 + i)));
    const t0 = process.hrtime.bigint();
    const r = await savePage(c, { runId: "run-gggg-1", vendor: "pdl", people });
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    console.log(`S7 savePage of 100 people: ${c.n} statement(s), ${ms.toFixed(1)} ms`);
    assert.equal(c.n, 7);
    assert.equal(r.inserted, 100);
  });

  it("P8 a find with no identity is skipped and counted, never stored", async () => {
    const r = await savePage(S.db, { runId: "run-hhhh-1", vendor: "pdl", people: [{ name: "No Id" }, null] });
    assert.deepEqual(r.skipped, { "no-identity": 1, "not-a-person": 1 });
    assert.equal(r.people, 0);
  });
});
