// The door of the people-search routes to the connector of the settings (people-connector.ts), against the contracts' fixture
// connector (server/connectors/fixtures/people-search/). No outside call: the fixture holds invented people in memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
process.env.MOONSHINE_SETTINGS = path.join(here, "../../connectors/fixtures/settings.yaml");
const D = await import(pathToFileURL(path.join(here, "people-connector.ts")).href);
const { ConnectorError } = await import(pathToFileURL(path.join(here, "../../connectors/errors.ts")).href);
const { LIMITS } = await import(pathToFileURL(path.join(here, "../../connectors/contracts/people-search.ts")).href);

test("the settings' people-search connector is the one loaded: the fixture's label and its functions", async () => {
  const c = await D.peopleConnector();
  assert.equal(c.name, "fixture");
  assert.equal(c.label, "Fixture people search");
  assert.equal(typeof c.connector.search, "function");
  assert.equal(typeof c.connector.getProfile, "function");
});

test("the criteria of a search become the seven sections and one keyword text; a value of no section is never sent", () => {
  const q = D.queryOf({
    titles: ["Planner"],
    skills: ["scheduling"],
    locations: ["Antwerp"],
    companies: [],
    languages: ["Dutch"],
    industries: ["Construction"],
    keywords: [],
    fields: {
      ind: { inc: ["Civil Engineering"] },
      func: { inc: ["Engineering"] },
      level: { inc: ["Senior"] },
      csize: { inc: ["11-50 employees"] },
      ctype: { inc: ["Privately Held"] },
      loc: { inc: ["Ghent"] },
      lang: { inc: ["English"] },
      key: { inc: ["planning"], groups: [["site", "works"]] },
      yrspos: { inc: ["2"] }
    }
  });
  assert.deepEqual(q.sections, {
    ind: ["Civil Engineering", "Construction"],
    func: ["Engineering"],
    level: ["Senior"],
    csize: ["11-50 employees"],
    ctype: ["Privately Held"],
    loc: ["Ghent", "Antwerp"],
    lang: ["English", "Dutch"]
  });
  assert.equal(q.keywords, "Planner scheduling planning site works");
  assert.deepEqual(D.queryOf({ fields: { loc: { inc: ["Ghent"] } } }), { sections: { loc: ["Ghent"] } });
  assert.equal(D.isEmpty(D.queryOf({})), true);
  assert.equal(D.isEmpty(D.queryOf({ fields: { loc: { inc: ["Ghent"] } } })), false);
});

test("a raw person becomes the app's person: no gender, no birth date, no age; the source is the connector", async () => {
  const c = await D.peopleConnector();
  const raw = (await c.connector.search({ sections: {}, keywords: "planner" })).people[0];
  const p = D.personOf(raw, c.name);
  assert.equal(p.id, raw.id);
  assert.equal(p.name, raw.name);
  assert.equal(p.title, "Planner");
  assert.equal(p.company, "Talmerei");
  assert.equal(p.headline, raw.headline);
  assert.equal(p.location, "Antwerp");
  assert.equal(p.source, "fixture");
  assert.deepEqual(p.languages, ["English"]);
  assert.deepEqual(p.skills, ["planning", "scheduling"]);
  assert.deepEqual(p.experience, [
    { title: "Planner", company: "Talmerei", from: "2020-03-01", to: null, current: true }
  ]);
  for (const k of ["gender", "birthDate", "birthYear", "age", "sex", "picture", "photo"])
    assert.equal(k in p, false, k);
});

test("a raw person's profile address is the app person's linkedin: the field the Searches screen and the found store read", async () => {
  const { pageFinds } = await import(pathToFileURL(path.join(here, "store.ts")).href);
  const raw = {
    id: "ps-9",
    name: "Invented Person",
    headline: null,
    location: null,
    url: "https://www.linkedin.com/in/invented-person-9",
    positions: [],
    education: [],
    skills: [],
    languages: []
  };
  const p = D.personOf(raw, "fixture");
  assert.equal(p.linkedin, raw.url);
  assert.equal(p.url, raw.url, "similar.ts's contact rules read url");
  assert.equal(pageFinds("fixture", [p]).finds[0].linkedin, raw.url, "the found store keeps the address");
  assert.equal(D.personOf({ ...raw, url: null }, "fixture").linkedin, null);
});

/* an invented person with every optional part of the contract */
const FULL = {
  id: "ps-fit-1",
  name: "Invented Fitter",
  headline: null,
  location: null,
  url: null,
  skills: [],
  languages: [],
  education: [],
  positions: [
    {
      title: "Planner",
      company: "Invented Works",
      from: "2020-01-01",
      to: null,
      description: "Invented description: plans works."
    }
  ],
  picture: "https://pics.example.com/ps-fit-1.jpg",
  summary: "Invented summary.",
  totalYears: 6.5,
  fit: {
    score: 81,
    reason: "Invented reason: plans works.",
    checks: [
      { field: "requirement", label: "skills: Planning", verdict: "met", evidence: "Planning" },
      { field: "preference", label: "seniority: senior", verdict: "not_shown", evidence: null }
    ]
  }
};

test("a raw person's picture, summary, total years, role descriptions and the search's fit reach the app's person: years and a role's summary, the names the screens read", () => {
  const p = D.personOf(FULL, "fixture");
  assert.equal(p.picture, FULL.picture);
  assert.deepEqual(
    [p.summary, p.years, p.experience[0].summary],
    ["Invented summary.", 6.5, "Invented description: plans works."]
  );
  assert.deepEqual(p.fit, FULL.fit);
});

test("personOf refuses what the contract refuses: a picture that is not a plain https address, an oversize text, an unknown verdict or field, a score past 100", () => {
  const over = k => "x".repeat(LIMITS[k] + 1),
    [met, shown] = FULL.fit.checks;
  for (const pic of [
    "http://pics.example.com/a.jpg",
    "javascript:alert(1)",
    'https://pics.example.com/a"onerror="x',
    "https://pics.example.com/a b",
    `https://pics.example.com/${over("picture")}`
  ]) {
    assert.equal("picture" in D.personOf({ ...FULL, picture: pic }, "fixture"), false, pic);
  }
  const bad = D.personOf(
    {
      ...FULL,
      summary: over("summary"),
      totalYears: -1,
      positions: [{ ...FULL.positions[0], description: over("description") }],
      fit: {
        score: 140,
        reason: over("reason"),
        checks: [
          met,
          { ...met, verdict: "probably" },
          { ...met, field: "wish" },
          { ...shown, label: over("label") },
          { ...shown, evidence: over("evidence") },
          { ...met, extra: "invented" },
          "met"
        ]
      }
    },
    "fixture"
  );
  assert.deepEqual(
    ["summary", "years"].filter(k => k in bad),
    [],
    "an oversize summary, years below 0"
  );
  assert.equal("summary" in bad.experience[0], false, "an oversize description");
  assert.deepEqual(
    bad.fit,
    { score: null, reason: null, checks: [met, met] },
    "a check keeps the contract's four parts only"
  );
  assert.equal(
    "fit" in
      D.personOf({ ...FULL, fit: { score: null, reason: null, checks: [{ ...met, verdict: "probably" }] } }, "fixture"),
    false,
    "nothing left: no fit"
  );
});

test("a found person's picture and the search's fit reach no AI step: score-person and write-message read named fields only", async () => {
  const { scorePersonInput, writeMessageInput } = await import(
    pathToFileURL(path.join(here, "../routes/v3/_ai-map.ts")).href
  );
  const p = D.personOf(FULL, "fixture");
  const inputs = [
    scorePersonInput({ person: p, criteria: [{ name: "Planning" }] }, "2026-12-18"),
    writeMessageInput({ person: p, step: {}, need: { title: "Invented need" } }, "2026-12-18")
  ];
  for (const input of inputs)
    assert.doesNotMatch(JSON.stringify(input), /pics\.example|picture|Invented reason|skills: Planning|seniority/);
  assert.match(JSON.stringify(inputs[0]), /Invented summary/, "the profile's own words still do");
});

test("a connector's error word becomes a route's error word", () => {
  const w = code => D.failOf(new ConnectorError(code)).code;
  assert.deepEqual(["not-connected", "refused", "unavailable", "rate-limited", "not-found", "invalid"].map(w), [
    "unavailable",
    "refused",
    "unavailable",
    "unavailable",
    "not-found",
    "invalid"
  ]);
  assert.equal(D.failOf(new Error("x")).code, "unavailable");
  assert.match(D.failOf(new ConnectorError("not-connected")).message, /not connected: open Connections/);
  assert.ok(!/x/.test(D.failOf(new Error("x")).message), "a raw message of a connector is never answered");
});

test("cost() is answered in the connector's own unit word; a connector without cost() answers none", async () => {
  const c = await D.peopleConnector();
  assert.deepEqual(await D.costOf(c, "profile"), {
    action: "profile",
    amount: 1,
    unit: "credits",
    label: "Fixture people search"
  });
  assert.deepEqual(await D.costOf({ ...c, connector: { ...c.connector, cost: undefined } }, "profile"), {
    action: "profile",
    amount: null,
    unit: null,
    label: "Fixture people search"
  });
});

test("the cost of a similar search: likely and ceiling credits, the ceiling grows with the cap; a connector without cost() answers none", async () => {
  const c = await D.peopleConnector(),
    seeds = [{ id: "ps-1" }];
  const at40 = await D.similarCostOf(c, { seeds, depth: 4, max: 40 }),
    at50 = await D.similarCostOf(c, { seeds, depth: 4, max: 50 });
  assert.equal(at40.unit, "credits");
  assert.ok(at40.likely > 0 && at40.likely <= at40.ceiling);
  assert.ok(at50.ceiling > at40.ceiling);
  assert.deepEqual(
    await D.similarCostOf({ ...c, connector: { ...c.connector, cost: undefined } }, { seeds, depth: 4, max: 40 }),
    { likely: null, ceiling: null, unit: null }
  );
});

test("a connector without searchCriteria() is asked through search() with the query of the criteria, as before; one with it gets the criteria", async () => {
  const c = await D.peopleConnector(),
    crit = {
      titles: ["Planner"],
      skills: [],
      locations: ["Antwerp"],
      companies: [],
      languages: [],
      industries: [],
      keywords: [],
      yearsMin: null
    };
  assert.equal(D.byCriteria(c), false);
  D.forgetConnectorCalls();
  const plain = await D.searchPageOf(c, { criteria: crit, page: 1 });
  assert.deepEqual(
    plain,
    await c.connector.search({ ...D.queryOf(crit), page: 1 }),
    "the same answer as search() of the query"
  );
  assert.equal(D.connectorCalls("fixture", "search"), 2);
  const asked: unknown[] = [];
  const withIt = {
    ...c,
    connector: {
      ...c.connector,
      search: async () => {
        throw new Error("search() asked");
      },
      searchCriteria: async input => {
        asked.push(input);
        return { people: [], total: null, next: null, notSearched: [], filtered: 1 };
      }
    }
  };
  assert.equal(D.byCriteria(withIt), true);
  assert.deepEqual(await D.searchPageOf(withIt, { criteria: crit, page: 2 }), {
    people: [],
    total: null,
    next: null,
    notSearched: [],
    filtered: 1
  });
  assert.deepEqual(asked, [{ criteria: crit, page: 2 }]);
  /* a run started through search() goes on through search() and its own query */
  const q = { sections: {}, keywords: "planner" };
  await assert.rejects(
    D.searchPageOf(withIt, { criteria: crit, query: q, page: 1, criteriaFirst: false }),
    /search\(\) asked/
  );
});

test("the lines of leftOutBy of a run's pages add up by check; a line not in the contract's shape is dropped", () => {
  const p1 = [
    { label: "Locations: Ghent", notMet: 14, notShown: 3 },
    { label: "Years of experience, at least: 5", notMet: 2, notShown: 0 }
  ];
  const p2 = [
    { label: "Locations: Ghent", notMet: 4, notShown: 1 },
    { label: "", notMet: 9, notShown: 9 },
    { label: "Schools: invented", notMet: -1, notShown: 0 },
    null
  ];
  assert.deepEqual(D.addLeftOut(p1, p2), [
    { label: "Locations: Ghent", notMet: 18, notShown: 4 },
    { label: "Years of experience, at least: 5", notMet: 2, notShown: 0 }
  ]);
  assert.deepEqual(D.addLeftOut(undefined, p1), p1);
  assert.deepEqual(D.addLeftOut(undefined, "not a list"), []);
});

test("hasCriteria: a school, a degree or years alone are criteria (a connector that reads the criteria themselves can search them); nothing is none", () => {
  const base = {
    titles: [],
    skills: [],
    locations: [],
    companies: [],
    languages: [],
    industries: [],
    keywords: [],
    yearsMin: null
  };
  const f = o => ({ inc: [], exc: [], range: null, ...o });
  const criteria: [string, Parameters<typeof D.hasCriteria>[0]][] = [
    ["school", { ...base, fields: { school: f({ inc: ["Invented school"] }) } }],
    ["degree", { ...base, fields: { degree: f({ inc: ["Master"] }) } }],
    ["years range", { ...base, fields: { years: f({ range: [5, null] }) } }],
    ["yearsMin", { ...base, yearsMin: 5 }]
  ];
  for (const [label, c] of criteria) {
    assert.equal(D.hasCriteria(c), true, label);
    assert.equal(D.isEmpty(D.queryOf(c)), true, `${label}: search() has no query of it`);
  }
  assert.equal(D.hasCriteria(base), false);
  assert.equal(D.hasCriteria({ ...base, fields: { school: f({}) } }), false);
  const empty: [string, Parameters<typeof D.hasCriteria>[0]][] = [
    ["yearsMin 0", { ...base, yearsMin: 0 }],
    ["years 0 to no end", { ...base, fields: { years: f({ range: [0, null] }) } }],
    [
      "only left-out values",
      { ...base, fields: { titles: f({ exc: ["Account manager"] }), loc: f({ exc: ["Ghent"] }) } }
    ]
  ];
  for (const [label, c] of empty) assert.equal(D.hasCriteria(c), false, label);
  assert.equal(
    D.hasCriteria({ ...base, fields: { years: f({ range: [0, 10] }) } }),
    true,
    "at most 10 years bounds it"
  );
});
