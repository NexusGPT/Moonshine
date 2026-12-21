/* Invented people only. Own scratch databases.*/
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import * as ST from "./store.mjs";
import { afterPage } from "./hooks.mjs";
import { linkCrm } from "./link.mjs";
import { backfill } from "./backfill.mjs";
import { scratch, storeSnapshot } from "./_harness.mjs";
import { mapFullRecord, mapSearchRow } from "../../../connectors/people-search/renidly/lib/map.mjs";
import { ALLOWED_SQL } from "../routes/v3/similar.mjs";
import { matchLinkSql } from "../crm-copy/person-linkedin.mjs";

let S;
const row = async k => (await S.db.query("select * from found_person where key = $1", [k])).rows[0] || null;
const rich = {
  id: "rr8",
  first_name: "Rae",
  last_name: "Invented",
  handle: "rae-invented-x8",
  url: "https://www.linkedin.com/in/rae-invented-x8",
  geo: { full: "Nantes, Pays de la Loire, France", city: "Nantes", country: "France", countryCode: "fr" },
  summary: "Builds invented things",
  headline: "Engineer",
  positions: [{ title: "Engineer", organization_name: "Invented SA", start: { year: 2020, month: 1 } }],
  extra_field: "kept-in-raw"
};
const poor = {
  id: "rr8",
  first_name: "Rae",
  last_name: "Invented",
  handle: "rae-invented-x8",
  url: "https://www.linkedin.com/in/rae-invented-x8"
};

describe("found store round 4", () => {
  before(async () => {
    S = await scratch("round4");
  });
  after(async () => {
    if (S) await S.drop();
  });

  it("G1 (N8a, N8b) a newer poorer full from the real mapper keeps the nested place and raw, field by field", async () => {
    await ST.saveFull(S.db, {
      vendor: "renidly",
      personId: "rr8",
      handle: "rae-invented-x8",
      record: mapFullRecord(rich, new Date("2026-12-01T00:00:00Z")),
      at: "2026-12-01T10:00:00Z"
    });
    await ST.saveFull(S.db, {
      vendor: "renidly",
      personId: "rr8",
      handle: "rae-invented-x8",
      record: mapFullRecord(poor, new Date("2026-12-02T00:00:00Z")),
      at: "2026-12-02T10:00:00Z"
    });
    const r = await row("li:rae-invented-x8");
    assert.deepEqual([r.full.place.locality, r.full.place.country], ["Nantes", "France"], "N8a");
    assert.ok(r.full.raw.geo && r.full.raw.extra_field === "kept-in-raw", "N8b: raw.geo and raw.extra_field kept");
  });

  it("G1 (N8d, N8e) a newer poorer short line from the real mapper keeps the nested place and raw", async () => {
    await ST.savePage(S.db, {
      runId: "run-n8a",
      vendor: "renidly",
      people: [
        mapSearchRow({
          ...rich,
          id: "rs8",
          handle: "ray-invented-x8",
          url: "https://www.linkedin.com/in/ray-invented-x8"
        })
      ],
      at: "2026-12-01T10:00:00Z"
    });
    await ST.savePage(S.db, {
      runId: "run-n8b",
      vendor: "renidly",
      people: [
        mapSearchRow({
          ...poor,
          id: "rs8",
          handle: "ray-invented-x8",
          url: "https://www.linkedin.com/in/ray-invented-x8"
        })
      ],
      at: "2026-12-02T10:00:00Z"
    });
    const r = await row("li:ray-invented-x8");
    assert.deepEqual([r.short.place.locality, r.short.place.country], ["Nantes", "France"], "N8d");
    assert.ok(r.short.raw.geo, "N8e: raw.geo kept");
  });

  it("G1 (N5a) a nested object in a newer full is merged, not replaced; a non-empty list still replaces", async () => {
    await ST.saveFull(S.db, {
      vendor: "renidly",
      personId: "n5",
      handle: "ola-invented-x1",
      at: "2026-12-01T10:00:00Z",
      record: {
        id: "n5",
        name: "Ola Invented",
        place: { name: "Nantes", country: "FR" },
        experience: [{ title: "A" }, { title: "B" }]
      }
    });
    await ST.saveFull(S.db, {
      vendor: "renidly",
      personId: "n5",
      handle: "ola-invented-x1",
      at: "2026-12-02T10:00:00Z",
      record: { id: "n5", place: { country: "BE" }, experience: [{ title: "C" }] }
    });
    const r = await row("li:ola-invented-x1");
    assert.deepEqual(r.full.place, { name: "Nantes", country: "BE" });
    assert.deepEqual(r.full.experience, [{ title: "C" }]);
  });

  it("G2 (U1) a table made by round 2 (no crm_do_not_contact) gets the column added, and writes work", async () => {
    const U = await scratch("round4u1");
    try {
      await U.db.query("alter table found_person drop constraint found_person_crm_mark");
      await U.db.query("alter table found_person drop column crm_do_not_contact");
      const c = new pg.Client({ connectionString: U.url });
      await c.connect(); /* a new process: its first write runs the schema again */
      let r;
      try {
        r = await afterPage(
          c,
          { runId: "run-u1", vendor: "pdl", people: [{ id: "u1", name: "Uma Invented" }] },
          () => {}
        );
      } finally {
        await c.end();
      }
      assert.deepEqual(r, { saved: 1, storeMisses: 0 });
      const n = (
        await U.db.query(
          "select count(*)::int as n from information_schema.columns where table_name = 'found_person' and column_name = 'crm_do_not_contact'"
        )
      ).rows[0].n;
      assert.equal(n, 1);
    } finally {
      await U.drop();
    }
  });

  it("G3 mayContact answers false for a marked row AND for a row never checked; a checked row with no CRM person may be contacted", () => {
    assert.equal(typeof ST.mayContact, "function", "store.mjs exports mayContact");
    assert.equal(ST.mayContact({ crm_do_not_contact: true, crm_checked_at: "2026-12-08T00:00:00Z" }), false);
    assert.equal(ST.mayContact({ crm_do_not_contact: null, crm_checked_at: null }), false, "never checked: not yet");
    assert.equal(
      ST.mayContact({ handle: "inv-x", crm_do_not_contact: false, crm_checked_at: "2026-12-08T00:00:00Z" }),
      true
    );
    assert.equal(
      ST.mayContact({ handle: "inv-x", crm_do_not_contact: null, crm_checked_at: "2026-12-08T00:00:00Z" }),
      true,
      "checked, no CRM person holds the handle"
    );
    assert.equal(ST.mayContact(null), false);
  });

  it("G3 (N4b) a link run clears the linked id and the mark of a row whose CRM person lost the handle, and marks every row checked", async () => {
    await S.db.query(
      "insert into crm_person (id, kind, crm_id, linkedin_url, do_not_contact) values ('candidate:41', 'candidate', '41', 'https://www.linkedin.com/in/lia-invented-x1', true)"
    );
    await ST.savePage(S.db, {
      runId: "run-g3",
      vendor: "renidly",
      people: [
        { id: "g3", linkedin: "https://www.linkedin.com/in/lia-invented-x1" },
        { id: "g4", linkedin: "https://www.linkedin.com/in/max-invented-x1" }
      ]
    });
    const RULE = { ALLOWED_SQL, matchLinkSql };
    await linkCrm(S.db, RULE);
    assert.deepEqual(
      [(await row("li:lia-invented-x1")).crm_person_id, (await row("li:lia-invented-x1")).crm_do_not_contact],
      ["candidate:41", true]
    );
    await S.db.query(
      "update crm_person set linkedin_url = 'https://www.linkedin.com/in/someone-else-x1' where id = 'candidate:41'"
    );
    await linkCrm(S.db, RULE);
    const r = await row("li:lia-invented-x1");
    assert.deepEqual([r.crm_person_id, r.crm_link_basis, r.crm_do_not_contact], [null, null, null], "N4b: cleared");
    assert.ok(r.crm_checked_at && (await row("li:max-invented-x1")).crm_checked_at, "every row is marked checked");
    assert.equal(ST.mayContact(r), true);
  });

  it("G4 the backfill files x.pdlraw people under the first vendor (the document's kind names it); the second run changes nothing", async () => {
    await S.db.query("insert into app_state (key, value) values ('x.people-raw.zzr4', $1::jsonb)", [
      JSON.stringify({
        people: [
          { pdl: true, id: "pdl-pz1", name: "Pia Invented" },
          { pdl: true, id: "pdl-pz2", name: "Pol Invented", linkedin: "https://www.linkedin.com/in/pol-invented-x1" }
        ],
        priv: {}
      })
    ]);
    const c = new pg.Client({ connectionString: S.url });
    await c.connect();
    let first, second, s1, s2;
    try {
      first = await backfill(c, {});
      s1 = await storeSnapshot(S.db);
      second = await backfill(c, {});
      s2 = await storeSnapshot(S.db);
    } finally {
      await c.end();
    }
    assert.ok(await row("pdl:pz1"), "the x.pdlraw person with no vendor field is kept");
    assert.deepEqual((await row("pdl:pz1")).vendor_ids, { pdl: ["pz1"] });
    assert.deepEqual((await row("li:pol-invented-x1")).vendor_ids, { pdl: ["pz2"] });
    assert.equal(first.skipped["no-vendor"] ?? 0, 0);
    assert.deepEqual([second.inserted, second.sources], [0, 0]);
    assert.equal(s2, s1, "the second run changes nothing");
  });
});
