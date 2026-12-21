/*
   (savePage of 100 people in one statement: store.test.mjs P7.)
   Run: node --test server/app/found/speed.test.mjs (own scratch database) */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { scratch, runNode, BACKFILL, pdlRecord, renidlyRow } from "./_harness.mjs";
import { mapPerson } from "../routes/v3/people-search.mjs";
import { mapSearchRow } from "../../../connectors/people-search/renidly/lib/map.mjs";

let S;
const RUNS = 20,
  PAGES = 5,
  PER = 100;
const runId = r => `cccccccc-0000-4000-8000-${String(r).padStart(12, "0")}`;

describe("found store speed", () => {
  before(async () => {
    S = await scratch("speed");
    for (let r = 0; r < RUNS; r++) {
      const renidly = r % 2 === 1;
      await S.db.query("insert into app_state (key, value) values ($1, $2::jsonb)", [
        `@server/people-run.${runId(r)}`,
        JSON.stringify({
          v: 2,
          ...(renidly ? { vendor: "renidly" } : {}),
          userId: "u-1",
          startedAt: "2026-12-07T09:00:00Z",
          status: "done",
          docs: Array.from({ length: PAGES }, (_, k) => ({ k, n: PER }))
        })
      ]);
      for (let k = 0; k < PAGES; k++) {
        const people = Array.from({ length: PER }, (_, i) => {
          const n = (r * PAGES + k) * PER + i;
          return renidly ? mapSearchRow(renidlyRow(n)) : mapPerson(pdlRecord(n));
        });
        await S.db.query("insert into app_state (key, value) values ($1, $2::jsonb)", [
          `@server/people-run.${runId(r)}.p${k}`,
          JSON.stringify({ people })
        ]);
      }
    }
  });
  after(async () => {
    if (S) await S.drop();
  });

  it("T1 10,000 people backfilled in under 60 s", async () => {
    const t0 = Date.now();
    const r = runNode(BACKFILL, [], S.url);
    const ms = Date.now() - t0;
    console.log(`S7 backfill of ${RUNS * PAGES * PER} people: ${ms} ms (${r.lines.at(-1)})`);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.lines[1], `read pages: documents ${RUNS * PAGES}, rows ${RUNS * PAGES * PER}`);
    assert.equal(
      r.lines[6],
      `people inserted ${RUNS * PAGES * PER}, people updated 0, source rows ${RUNS * PAGES * PER}`
    );
    assert.equal((await S.db.query("select count(*)::int as n from found_person")).rows[0].n, RUNS * PAGES * PER);
    assert.ok(ms < 60000, `took ${ms} ms`);
  });
});
