// node --test server/app/adapters/renidly/map.test.mjs : a renidly search row and a full record -> the person of the screens (contract S6, S7
// Built from the field names of shapes.json with INVENTED values.
import test from "node:test";
import assert from "node:assert/strict";
import { records } from "../../../_lib/outside.mjs";
import { mapPerson, yearsSince } from "../../../../server/app/routes/v3/people-search.mjs";
import { mapSearchRow, mapFullRecord, yearsOf } from "./map.mjs";
import { row, record } from "./fixtures/fake-renidly.mjs";

const NOW = new Date("2026-12-07T10:00:00Z");
test("S6 a search row: the keys of mapPerson, plus source, headline, openToWork, languagesLevel, recordAt, lite true; job fields empty, never guessed", () => {
  const p = mapSearchRow(row(4));
  for (const k of Object.keys(mapPerson({}))) assert.ok(Object.hasOwn(p, k), "missing key " + k);
  assert.deepEqual(
    [p.id, p.name, p.linkedin, p.location, p.summary],
    [
      "rn-inv-4",
      "Invfirst4 Invlast",
      "https://www.linkedin.com/in/inv-handle-4",
      "Ghent, Flemish Region, Belgium",
      "Invented summary 4 about building things at a startup."
    ]
  );
  assert.deepEqual(
    [p.source, p.headline, p.openToWork, p.recordAt, p.lite],
    ["renidly", "Invented engineer 4", true, "2026-11-30T10:00:00Z", true]
  );
  assert.deepEqual(p.languages, ["Dutch", "English"]);
  assert.deepEqual(p.languagesLevel, [
    { name: "Dutch", level: "NATIVE_OR_BILINGUAL" },
    { name: "English", level: null }
  ]);
  assert.deepEqual([p.title, p.company, p.years, p.experience, p.education, p.skills], [null, null, null, [], [], []]);
  assert.equal(mapSearchRow(row(5)).openToWork, false);
  assert.equal(mapSearchRow(row(5, { is_open_to_work: undefined })).openToWork, null);
  assert.ok(!JSON.stringify(p).includes("pics.invalid"), "no picture address in the person or its raw copy");
});

test("S7 a full record: title and company of the current position (latest start), experience, education, skills, years as yearsSince counts", () => {
  const p = mapFullRecord(record(2), NOW);
  assert.equal(p.lite, false);
  assert.deepEqual(
    [p.title, p.company, p.companySize, p.currentSince],
    ["Invented Lead Engineer", "Invented Robotics", "11 - 50", "2022-03"]
  );
  assert.deepEqual(p.experience[2], {
    title: "Invented Engineer",
    company: "Invented Works",
    from: "2015-09",
    to: "2022-02",
    summary: "Invented earlier work.",
    location: "Brussels",
    current: false,
    level: null
  });
  assert.deepEqual(p.education, [
    { school: "Invented University", degree: "Master", field: "Invented Studies", from: "2010-09", to: "2015-06" }
  ]);
  assert.deepEqual(p.skills, ["Invented Skill A", "Invented Skill B"]);
  assert.equal(
    p.years,
    yearsSince([{ start_date: "2015-09" }, { start_date: "2019-01" }, { start_date: "2022-03" }], NOW)
  );
  assert.equal(p.years, 11);
  assert.equal(yearsOf([], NOW), null);
  assert.ok(
    !JSON.stringify(p).includes("pics.invalid"),
    "no picture address: profile_pictures, background_image, organization_logo, logo are gone"
  );
  const [first] = records(p.raw.full_positions);
  assert.ok(first.organization_slug === "invented-robotics" && !("organization_logo" in first));
});
