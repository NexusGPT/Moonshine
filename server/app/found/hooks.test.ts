/* They never throw; a failure is one log line with no person data and a count.
   Run: node --test server/app/found/hooks.test.ts (own scratch databases) */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { afterPage, afterFull } from "./hooks.ts";
import { scratch, pdlRecord, renidlyRow, renidlyFull } from "./_harness.ts";
import { mapPerson } from "../routes/v3/people-search.ts";
import { mapSearchRow, mapFullRecord } from "../../../connectors/people-search/renidly/lib/map.ts";
import { mapRenidly } from "../similar/map-renidly.ts";

let S, bare;
const RUN = "00000000-0000-4000-8000-000000000004";
/* person data of the invented records that must never reach a log line */
const PRIVATE = ["zorvan", "quillet", "vellis", "ardon", "invented.example", "Leuven", "Ghent", "1987", "female"];
const noPersonData = lines => {
  for (const l of lines)
    for (const w of PRIVATE) assert.ok(!l.toLowerCase().includes(w.toLowerCase()), `log line holds ${w}: ${l}`);
};

describe("found store hooks", () => {
  before(async () => {
    S = await scratch("hooks");
    const B = await scratch("hooksbare", { found: false });
    /* a database where the store's tables cannot be made (a role without the right to create): every create is refused */
    bare = {
      url: B.url,
      drop: B.drop,
      db: {
        query: (t, p) =>
          /^\s*create /i.test(String(t))
            ? Promise.reject(Object.assign(new Error("permission denied for Zorvan"), { code: "42501" }))
            : B.db.query(t, p)
      }
    };
  });
  after(async () => {
    if (S) await S.drop();
    if (bare) await bare.drop();
  });

  it("H1 People Data Labs page (people-run.ts advance: page.map(mapPerson)): every person stored, no miss", async () => {
    const page = [1, 2].map(n => mapPerson(pdlRecord(n)));
    const log: string[] = [];
    const r = await afterPage(S.db, { runId: RUN, vendor: "pdl", userId: "u-1", searchKey: null, people: page }, l =>
      log.push(l)
    );
    assert.deepEqual(r, { saved: 2, storeMisses: 0 });
    assert.deepEqual(log, []);
  });

  it("H2 renidly page (advanceR save: mapSearchRow rows, lite): stored with the handle as key; a later full read fills full and contact", async () => {
    const page = [3, 4].map(n => mapSearchRow(renidlyRow(n)));
    assert.deepEqual(await afterPage(S.db, { runId: RUN, vendor: "renidly", userId: "u-1", people: page }, () => {}), {
      saved: 2,
      storeMisses: 0
    });
    const row = page[0];
    const person = { ...mapFullRecord(renidlyFull(3)), id: row.id }; /* people-run.ts:634 */
    assert.deepEqual(
      await afterFull(S.db, { vendor: "renidly", personId: row.id, handle: row.handle, record: person }),
      { saved: 1, storeMisses: 0 }
    );
    const email = {
      workEmail: "va3@invented.example",
      emailConfidence: "high",
      emailCatchAll: false,
      at: "2026-12-08T00:40:00Z"
    }; /* people-run.ts:641 */
    assert.deepEqual(
      await afterFull(S.db, { vendor: "renidly", personId: row.id, handle: row.handle, parts: { email } }),
      { saved: 1, storeMisses: 0 }
    );
    const p = (
      await S.db.query(
        `select full_vendor, contact, vendor_ids, "full"->>'title' as title from found_person where key = 'li:vellis-ardon-3'`
      )
    ).rows[0];
    assert.deepEqual(p, {
      full_vendor: "renidly",
      contact: { email },
      vendor_ids: { renidly: ["rn-3"] },
      title: "Cloud architect"
    });
  });

  it("H3 find-similar run (similar.ts work: mapRenidly people, already full): stored under vendor linkdapi", async () => {
    const rec = {
      entityId: "urn:li:fsd_profile:ZZINVENTED5",
      handle: "vellis-ardon-5",
      firstName: "Vellis",
      lastName: "Ardon5",
      headline: "Invented architect",
      fullPositions: [{ title: "Architect", companyName: "Invented Cloud", start: { year: 2021, month: 1 } }]
    };
    const person = {
      ...mapRenidly(rec, {
        level: 1,
        from: "urn:li:fsd_profile:ZZSEED",
        seed: null,
        now: new Date("2026-12-08T00:00:00Z")
      }),
      id: rec.entityId
    };
    assert.deepEqual(
      await afterPage(S.db, { runId: RUN, vendor: "linkdapi", userId: "u-1", people: [person] }, () => {}),
      { saved: 1, storeMisses: 0 }
    );
    const p = (await S.db.query("select vendor_ids from found_person where key = 'li:vellis-ardon-5'")).rows[0];
    assert.deepEqual(p.vendor_ids, { linkdapi: ["urn:li:fsd_profile:ZZINVENTED5"] });
  });

  it("H4 a database where the tables cannot be made: no throw, one log line per call with no person data, the misses counted", async () => {
    const log: string[] = [];
    const page = [6, 7, 8].map(n => mapPerson(pdlRecord(n)));
    const r = await afterPage(bare.db, { runId: RUN, vendor: "pdl", people: page }, l => log.push(l));
    assert.deepEqual(r, { saved: 0, storeMisses: 3 });
    const f = await afterFull(
      bare.db,
      { vendor: "renidly", personId: "rn-6", record: { ...mapFullRecord(renidlyFull(6)), id: "rn-6" } },
      l => log.push(l)
    );
    assert.deepEqual(f, { saved: 0, storeMisses: 1 });
    assert.deepEqual(log, [
      `[found-store] page not stored run=${RUN} vendor=pdl people=3 code=42501`,
      "[found-store] full profile not stored vendor=renidly code=42501"
    ]);
    noPersonData(log);
  });

  it("H5 a failing database (its error message quotes a person), no database, a bad input, a log that throws: never a throw", async () => {
    const log: string[] = [];
    const failing = {
      query: async () => {
        throw Object.assign(new Error("duplicate value Zorvan Quillet zq@invented.example"), { code: "23505" });
      }
    };
    const page = [mapPerson(pdlRecord(9))];
    assert.deepEqual(await afterPage(failing, { runId: RUN, vendor: "pdl", people: page }, l => log.push(l)), {
      saved: 0,
      storeMisses: 1
    });
    assert.deepEqual(await afterPage(null, { runId: RUN, vendor: "pdl", people: page }, l => log.push(l)), {
      saved: 0,
      storeMisses: 1
    });
    assert.deepEqual(
      await afterPage(S.db, { runId: "Zorvan Quillet", vendor: "pdl", people: page }, l => log.push(l)),
      { saved: 0, storeMisses: 1 }
    );
    assert.deepEqual(
      await afterFull(failing, { vendor: "renidly", personId: "rn-9", record: { name: "Zorvan Quillet" } }, () => {
        throw new Error("log down");
      }),
      { saved: 0, storeMisses: 1 }
    );
    assert.deepEqual(await afterPage(S.db, { runId: RUN, vendor: "pdl", people: [] }, l => log.push(l)), {
      saved: 0,
      storeMisses: 0
    });
    assert.equal(log.length, 3);
    assert.match(log[0], /code=23505$/);
    assert.match(log[1], /code=no-db$/);
    assert.match(log[2], /run=\? vendor=pdl people=1 code=TypeError$/);
    noPersonData(log);
  });
});
