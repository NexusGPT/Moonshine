/* The permanent found store through the app's own database (server/app/db: it gives each column under its camelCase name), as the
   run and the similar routes call it, with people shaped as the prism people search gives them. The other store tests use a plain
   client, which keeps the columns' own names. Invented people only.
   Run: node --test server/app/found/store-app-db.test.mjs (own scratch database) */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { savePage } from "./store.mjs";
import { scratch } from "./_harness.mjs";
import { createDatabase } from "../db/index.mjs";
import { personOf } from "./people-connector.mjs";
import { toPerson } from "../../../connectors/people-search/prism/lib/person.mjs";

const page = JSON.parse(
  readFileSync(new URL("../../../connectors/people-search/prism/recorded/search-page1.json", import.meta.url), "utf8")
);
const prismPeople = () => page.results.map(r => personOf(toPerson(r, "https://tryprism.com/api/v1"), "prism"));

describe("the found store through the app's database", () => {
  let S, db;
  before(async () => {
    S = await scratch("store-app-db");
    db = createDatabase({ connectionString: S.url, applicationName: "store-app-db-test" });
  });
  after(async () => {
    if (db) await db.close();
    if (S) await S.drop();
  });

  it("people the store already holds, found again by another run (a second page of the same people), are saved again with their first sighting kept", async () => {
    const first = await savePage(db, {
      runId: "run-store-1",
      vendor: "prism",
      people: prismPeople(),
      at: "2026-12-20T10:00:00Z"
    });
    assert.equal(first.inserted, 3);
    const again = await savePage(db, {
      runId: "run-store-2",
      vendor: "prism",
      people: prismPeople(),
      at: "2026-12-21T10:00:00Z"
    });
    assert.deepEqual([again.inserted, again.sources], [0, 3], "found again: no new row, one sighting each");
    const { rows } = await db.query(
      "select first_seen_at::text as f, last_seen_at::text as l, seen_count as n from found_person order by key"
    );
    assert.ok(
      rows.every(r => r.f.startsWith("2026-12-20") && r.l.startsWith("2026-12-21") && r.n === 2),
      JSON.stringify(rows)
    );
  });
});
