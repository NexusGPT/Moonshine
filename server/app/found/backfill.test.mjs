/*
   Run: node --test server/app/found/backfill.test.mjs (own scratch databases) */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, storeSnapshot, runNode, BACKFILL, pdlRecord, renidlyRow, renidlyFull } from "./_harness.mjs";
import { mapPerson } from "../routes/v3/people-search.mjs";
import { mapSearchRow, mapFullRecord } from "../../../connectors/people-search/renidly/lib/map.mjs";

let S, bare;
const R1 = "00000000-0000-4000-8000-000000000002",
  R2 = "00000000-0000-4000-8000-000000000003";
const PRIVATE = ["zorvan", "quillet", "vellis", "ardon", "invented.example", "privgenderzz", "1955"];
const put = (key, value, at = "2026-12-07T10:00:00Z") =>
  S.db.query("insert into app_state (key, value, updated_at, updated_by) values ($1, $2::jsonb, $3, 'test')", [
    key,
    JSON.stringify(value),
    at
  ]);
/* a person as the page stores it in x.found and x.pdlraw (screen-searches.js pdlPerson: id "pdl-" + the vendor's id) */
const pagePerson = (id, handle, o = {}) => ({
  pdl: true,
  id: `pdl-${id}`,
  name: `Zorvan Quillet${id}`,
  headline: "Invented engineer",
  current: "Invented engineer at Invented Works",
  linkedin: `https://www.linkedin.com/in/${handle}`,
  positions: [{ title: "Invented engineer", company: "Invented Works" }],
  skills: ["kafka"],
  summary: "Invented.",
  ...o
});

describe("found store backfill", () => {
  before(async () => {
    S = await scratch("backfill");
    bare = await scratch("backfillbare", { found: false });
    const p = [1, 2, 3].map(n => mapPerson(pdlRecord(n)));
    await put(`@server/people-run.${R1}`, {
      v: 2,
      userId: "u-1",
      startedAt: "2026-12-07T09:00:00Z",
      status: "done",
      taken: 3,
      docs: [
        { k: 0, n: 2 },
        { k: 1, n: 1 }
      ],
      idDocs: [{ k: 0, n: 3 }]
    });
    await put(`@server/people-run.${R1}.p0`, { people: p.slice(0, 2) });
    await put(`@server/people-run.${R1}.p1`, { people: p.slice(2) }); /* a page split in two documents */
    await put(`@server/people-run.${R1}.i0`, { ids: ["pdlid-1", "pdlid-2", "pdlid-3"] });
    await put(`@server/people-run.${R2}`, {
      v: 2,
      vendor: "renidly",
      userId: "u-2",
      startedAt: "2026-12-07T09:30:00Z",
      status: "done",
      taken: 2,
      docs: [{ k: 0, n: 2 }],
      rq: { rest: 2 }
    });
    await put(`@server/people-run.${R2}.p0`, { people: [4, 5].map(n => mapSearchRow(renidlyRow(n))) });
    await put(`@server/people-run.${R2}.rest`, { people: [40, 41].map(n => mapSearchRow(renidlyRow(n))) });
    const full4 = { ...mapFullRecord(renidlyFull(4), new Date("2026-12-07T00:00:00Z")), id: "rn-4" };
    const email = {
      workEmail: "va4@invented.example",
      emailConfidence: "high",
      emailCatchAll: false,
      at: "2026-12-07T09:40:00Z"
    };
    const phone = {
      phoneNumbers: ["+44 7700 900009"],
      phones: [{ number: "+44 7700 900009" }],
      at: "2026-12-07T09:41:00Z"
    };
    await put(`@server/people-run.${R2}.f.rn-4`, { full: true, person: full4, email, phone });
    await put("@server/people-full.rn-4", { full: true, person: full4, readAt: "2026-12-07T09:39:00Z", email, phone });
    await put("@server/people-full.rn-6", {
      full: true,
      person: { ...mapFullRecord(renidlyFull(6), new Date("2026-12-07T00:00:00Z")), id: "rn-6" },
      readAt: "2026-12-07T09:45:00Z",
      email: {
        workEmail: "va6@invented.example",
        emailConfidence: "low",
        emailCatchAll: true,
        at: "2026-12-07T09:46:00Z"
      }
    });
    await put("x.found.0", {
      "pdl-rn-5": {
        person: { ...pagePerson("rn-5", "vellis-ardon-5"), vendor: "renidly", runId: R2, lite: true },
        search: "invented search",
        at: "2026-12-07T11:00:00Z",
        by: "u-2",
        gender: "privgenderzz",
        birthYear: 1955
      },
      "pdl-pdlid-7": {
        person: pagePerson("pdlid-7", "zorvan-quillet-7"),
        search: "invented search",
        at: "2026-12-07T11:05:00Z",
        by: "u-1",
        gender: "privgenderzz",
        birthYear: 1955
      }
    });
    await put("x.people-raw.zzinv01", {
      people: [pagePerson("pdlid-1", "zorvan-quillet-1"), pagePerson("pdlid-8", "zorvan-quillet-8")],
      priv: {
        "pdl-pdlid-8": {
          raw: { sex: "privgenderzz", birth_year: 1955 },
          gender: "privgenderzz",
          birthYear: 1955,
          birthDate: "1955-01-02"
        }
      },
      wd: null
    });
  });
  after(async () => {
    if (S) await S.drop();
    if (bare) await bare.drop();
  });

  const EXPECTED = [
    "read pages: documents 3, rows 5",
    "read runfull: documents 1, rows 1",
    "read store: documents 2, rows 2",
    "read found: documents 1, rows 2",
    "read pdlraw: documents 1, rows 2",
    "people inserted 8, people updated 3, source rows 8",
    "skipped 2: rest-not-taken 2"
  ];

  it("B1 a database without the tables: the dry run leaves no table; the run makes them (ensureFoundSchema's statements)", async () => {
    const has = async () =>
      (
        await bare.db.query(
          "select to_regclass('public.found_person') is not null and to_regclass('public.found_person_source') is not null as t"
        )
      ).rows[0].t;
    const d = runNode(BACKFILL, ["--dry-run"], bare.url);
    assert.equal(d.code, 0, d.err);
    assert.equal(await has(), false, "dry run: no table kept");
    const r = runNode(BACKFILL, [], bare.url);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.lines[6], "people inserted 0, people updated 0, source rows 0");
    assert.equal(await has(), true);
  });

  it("B2 --dry-run counts everything and writes nothing", async () => {
    const before = await storeSnapshot(S.db);
    const r = runNode(BACKFILL, ["--dry-run"], S.url);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.lines.slice(0, 8), ["dry run: nothing is kept", ...EXPECTED]);
    assert.equal(await storeSnapshot(S.db), before);
    assert.equal((await S.db.query("select count(*)::int as n from found_person")).rows[0].n, 0);
  });

  it("B3 the run: counts per source, people inserted and updated, source rows, skips by code; the rows are right", async () => {
    const r = runNode(BACKFILL, [], S.url);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.lines.slice(0, 8), ["backfill: kept", ...EXPECTED]);
    assert.match(r.lines[8], /^took \d+ ms$/);
    const keys = (
      await S.db.query("select key, seen_count, full_vendor, contact is not null as c from found_person order by key")
    ).rows;
    assert.deepEqual(keys, [
      { key: "li:vellis-ardon-4", seen_count: 1, full_vendor: "renidly", c: true },
      { key: "li:vellis-ardon-5", seen_count: 1, full_vendor: null, c: false },
      { key: "li:vellis-ardon-6", seen_count: 0, full_vendor: "renidly", c: true },
      { key: "li:zorvan-quillet-1", seen_count: 2, full_vendor: null, c: false },
      { key: "li:zorvan-quillet-2", seen_count: 1, full_vendor: null, c: false },
      { key: "li:zorvan-quillet-3", seen_count: 1, full_vendor: null, c: false },
      { key: "li:zorvan-quillet-7", seen_count: 1, full_vendor: null, c: false },
      { key: "li:zorvan-quillet-8", seen_count: 1, full_vendor: null, c: false }
    ]);
    const src = (
      await S.db.query(
        "select person_key, run_id, place_in_run from found_person_source where person_key = 'li:zorvan-quillet-3'"
      )
    ).rows;
    assert.deepEqual(
      src,
      [{ person_key: "li:zorvan-quillet-3", run_id: R1, place_in_run: 2 }],
      "page p1's person is third in the run"
    );
    const all = JSON.stringify((await S.db.query("select to_jsonb(f) as r from found_person f")).rows);
    assert.ok(
      !all.includes("privgenderzz") && !all.includes("1955"),
      "the x.found gender and birth year and the x.pdlraw priv part are never stored"
    );
    for (const w of PRIVATE) assert.ok(!(r.out + r.err).toLowerCase().includes(w), `the output holds ${w}`);
  });

  it("B4 a second run changes nothing", async () => {
    const before = await storeSnapshot(S.db);
    const r = runNode(BACKFILL, [], S.url);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.lines[6], "people inserted 0, people updated 0, source rows 0");
    assert.equal(await storeSnapshot(S.db), before);
  });

  it("B5 the documents read are not changed", async () => {
    const r = (
      await S.db.query("select count(*)::int as n, max(updated_at) as m from app_state where updated_by = 'test'")
    ).rows[0];
    assert.equal(r.n, 12);
    assert.equal(new Date(r.m).toISOString(), "2026-12-07T10:00:00.000Z");
  });
});
