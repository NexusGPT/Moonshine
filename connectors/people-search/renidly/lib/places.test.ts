// node --test connectors/people-search/renidly/lib/places.test.ts : every place of the screen in the provider's two place filters
import test from "node:test";
import assert from "node:assert/strict";
import { listsOf } from "../../../_lib/screen-lists.ts";
import { ConnectorError } from "../../../../server/connectors/errors.ts";
import { readPlace } from "./places.ts";
import { renidlyPlan } from "./plan.ts";
import { queriesOf } from "./connector/sections.ts";

const place = (v: string) => readPlace(v).params;

test("every country of the screen is asked by its two letters, never as a town", () => {
  const not = [...listsOf().loc]
    .filter(e => e.k === "Country" && !/^[A-Z]{2}$/.test(place(e.v)?.geo_country_code ?? ""))
    .map(e => e.v);
  assert.deepEqual(not, ["Bonaire, Curaçao, Saba, Sint Eustatius, and Sint Maarten", "Caribbean Nations", "Other"]);
  for (const v of not) assert.equal(place(v), null, `${v} is several countries or none: not sent as a town`);
  const codes: [string, string][] = [
    ["France", "FR"],
    ["United Kingdom", "GB"],
    ["Serbia", "RS"],
    ["Japan", "JP"],
    ["Czech Republic", "CZ"],
    ["Korea", "KR"],
    ["Türkiye", "TR"],
    ["Allemagne", "DE"],
    ["Verenigd Koninkrijk", "GB"]
  ];
  for (const [name, cc] of codes) assert.deepEqual(place(name), { geo_country_code: cc }, name);
});

test("a hand-picked country is asked by today's code", () => {
  for (const [name, cc] of [
    ["France", "FR"],
    ["United Kingdom", "GB"],
    ["Serbia", "RS"]
  ])
    assert.deepEqual(queriesOf({ sections: { loc: [name] } }), [{ params: { geo_country_code: cc } }]);
});

test("an area of the screen is asked by its town and its country; a state has no filter", () => {
  const areas = listsOf().loc.filter(e => e.k === "Area");
  for (const e of areas) {
    const p = place(e.v);
    if (!p) continue;
    assert.ok(p.geo_city && p.geo_country_code, e.v);
    assert.ok(!/ area$|\/|^greater /i.test(p.geo_city), `${e.v}: ${p.geo_city}`);
  }
  assert.deepEqual(place("Cape Town Area, South Africa"), { geo_city: "Cape Town", geo_country_code: "ZA" });
  assert.deepEqual(place("Greater New York City Area"), { geo_city: "New York", geo_country_code: "US" });
  assert.deepEqual(place("Miami/Fort Lauderdale Area"), { geo_city: "Miami", geo_country_code: "US" });
  assert.deepEqual(place("London, Canada Area"), { geo_city: "London", geo_country_code: "CA" });
  assert.deepEqual(readPlace("Portland, Maine Area"), {
    params: { geo_city: "Portland", geo_country_code: "US" },
    wider: true
  });
  assert.deepEqual(place("Tbilisi, Georgia"), { geo_city: "Tbilisi" });
  for (const v of ["Iowa", "Georgia", "Ontario, Canada", "Europe", "England"]) assert.equal(place(v), null, v);
});

test("what cannot be asked is named, and a search left without its place is refused, never made everywhere", () => {
  const both = renidlyPlan({ titles: ["Planner"], locations: ["Iowa", "Paris Area, France", "Paris, France"] });
  assert.deepEqual(
    both.queries.map(q => q.params),
    [{ title: "Planner", current_only: true, geo_city: "Paris", geo_country_code: "FR" }]
  );
  assert.deepEqual(
    both.notSearched.map(n => [n.id, n.values]),
    [["loc", ["Iowa"]]]
  );
  const none = renidlyPlan({ titles: ["Planner"], locations: ["Iowa", "Europe"] });
  assert.equal(none.queries.length, 0);
  assert.match(none.error ?? "", /^Iowa, Europe: .*choose a town or a country$/);
  assert.throws(() => queriesOf({ sections: { loc: ["Iowa"] } }), ConnectorError);
});
