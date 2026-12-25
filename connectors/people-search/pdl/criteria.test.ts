/* Who a search finds, on the stand-in, which matches a value as the vendor's mapping does: a town, a state or a country in its own
   field, a title by its words next to each other, and nobody else (every person returned is paid). Invented people.
   Run: node --test connectors/people-search/pdl/criteria.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import create from "./index.ts";
import { placeOf } from "./lib/places.ts";
import { listsOf } from "../../_lib/screen-lists.ts";
import { criteriaPlanOf } from "./lib/query.ts";
import type { Criteria } from "../../../server/connectors/contracts/people-search.ts";

const c = create();
const f = (inc: string[], more: { exc?: string[]; when?: string; groups?: string[][] } = {}) => ({
  inc,
  exc: [],
  range: null,
  ...more
});
const criteria = (fields: Criteria["fields"], more: Partial<Criteria> = {}): Criteria => ({
  titles: [],
  skills: [],
  locations: [],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null,
  fields,
  ...more
});
const names = (r: { people: { name: string }[] }) => r.people.map(p => p.name);
const found = async (fields: Criteria["fields"], more?: Partial<Criteria>) =>
  names(await c.searchCriteria({ criteria: criteria(fields, more) }));

test("a place finds the people who live there, however the screens or a person write it", async () => {
  for (const [place, who] of [
    ["Antwerp Area, Belgium", ["Corwin Halbeck"]],
    ["Ghent, Flemish Region", ["Ysolde Vantreck"]],
    ["ghent, belgium", ["Ysolde Vantreck"]],
    ["Johannesburg Area, South Africa", ["Elric Mavendor"]],
    ["Rotterdam", ["Saskia Ondervel"]],
    ["Lyon, Belgium", []]
  ] satisfies [string, string[]][]) {
    assert.deepEqual(await found({ loc: f([place]) }), who, place);
    assert.deepEqual(names(await c.search({ sections: { loc: [place] } })), who, `${place}, by the sections`);
  }
  assert.deepEqual(await found({ loc: f(["Belgium"], { exc: ["Ghent"] }) }), ["Corwin Halbeck"]);
});

test("every place of the screens has a clause but Other, and the ones the vendor writes another way are its own", () => {
  assert.deepEqual(
    [...listsOf().loc].filter(e => !placeOf(e.v).clause).map(e => e.v),
    ["Other"]
  );
  assert.deepEqual(
    [...listsOf().loc].filter(e => placeOf(e.v).loose).map(e => e.v),
    []
  );
  const asked = (v: string) => JSON.stringify(placeOf(v).clause);
  assert.equal(asked("Czech Republic"), '{"terms":{"location_country":["czechia"]}}');
  assert.equal(
    asked("San Francisco Bay Area"),
    '{"terms":{"location_metro":["san francisco, california","san jose, california"]}}'
  );
  assert.match(asked("Austin, Texas Area"), /"location_metro":\["austin, texas"\]/);
  assert.match(asked("Zürich Area, Switzerland"), /"location_locality":\["zürich","zurich"\]/);
  /* the state of the screens, never the country of the same name */
  assert.match(asked("Georgia"), /"location_region":\["georgia"\].*"united states"/);
});

test("a title finds its own words together, now, before or ever; skills and keywords do not bring others in", async () => {
  assert.deepEqual(await found({ titles: f(["Planner"]) }), [
    "Ysolde Vantreck",
    "Corwin Halbeck",
    "Saskia Ondervel",
    "Dariusz Feltrane"
  ]);
  assert.deepEqual(await found({ titles: f(["Senior Planner"]) }), ["Corwin Halbeck"]);
  assert.deepEqual(await found({ titles: f(["Assistant Planner"], { when: "past" }) }), ["Ysolde Vantreck"]);
  assert.deepEqual(await found({ titles: f(["Planner"]), skills: f(["Cost control"]) }), ["Corwin Halbeck"]);
  /* the text of a search saved before its criteria were kept: every word, not any */
  assert.deepEqual(names(await c.search({ sections: {}, keywords: "senior planner" })), ["Corwin Halbeck"]);
  assert.deepEqual(names(await c.search({ sections: {}, keywords: "Cost control" })), ["Corwin Halbeck"]);
});

test("what cannot be searched is named with why; nothing to search is refused, never paid as a search of everyone", async () => {
  const { notSearched } = criteriaPlanOf(
    criteria({ titles: f(["Planner"]), work: f(["Remote"]), loc: f(["Ghent, Flemish Region", "Other"]) })
  );
  assert.deepEqual(
    notSearched.map(x => [x.label, x.values, "approximate" in x]),
    [
      ["Workplace types", undefined, false],
      ["Locations", ["Other"], false],
      ["Locations", ["Ghent, Flemish Region"], true]
    ]
  );
  const unsearchable: Criteria["fields"][] = [{ loc: f(["Other"]) }, { work: f(["Remote"]) }];
  for (const none of unsearchable)
    await assert.rejects(c.searchCriteria({ criteria: criteria(none) }), { code: "invalid" });
});

test("a language is asked by the vendor's own name", async () => {
  assert.deepEqual(await found({ lang: f(["Swahili"]) }), ["Neliah Brustor"]);
  const { query } = criteriaPlanOf(criteria({ lang: f(["Malaysian"]) }, { titles: ["Planner"] }));
  assert.match(JSON.stringify(query), /"languages.name":"malay"/);
});
