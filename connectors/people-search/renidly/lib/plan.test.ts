// node --test server/app/adapters/renidly/plan.test.ts : the query plan of a people search on renidly (contract S3) and the word forms (S4)
// Pure functions: no network, no database. Criteria as criteriaOf cleans them.
import test from "node:test";
import assert from "node:assert/strict";
import { criteriaOf } from "../../../../server/app/routes/v3/people-search.ts";
import {
  renidlyPlan,
  wordForms,
  RENIDLY_QUERIES_MAX,
  RENIDLY_KEY_FIELDS,
  RENIDLY_KEY_FIELDS_WITH_TITLE,
  afterCheck,
  holdsWord,
  sizeFilter
} from "./plan.ts";

const plan = (criteria: object) => renidlyPlan(criteriaOf({ criteria }).c);

test("S4 word forms: the word as written, then its plural or singular; a phrase changes its last word only; nothing else", () => {
  assert.deepEqual(wordForms("startup"), ["startup", "startups"]);
  assert.deepEqual(wordForms("startups"), ["startups", "startup"]);
  assert.deepEqual(wordForms("Business Analyst"), ["Business Analyst", "Business Analysts"]);
  assert.deepEqual(wordForms("human resources"), ["human resources", "human resource"]);
  assert.deepEqual(wordForms("business"), ["business"], "a word ending in ss has no other form");
  assert.deepEqual(wordForms("  "), []);
});

test("S3, S14 the calibrated search: exactly 4 queries, one per title (never a list), current_only, BE, summary startup then startups, no years", () => {
  const p = plan({
    fields: {
      titles: { inc: ["Software Engineer", "Software Developer"] },
      loc: { inc: ["Belgium"] },
      years: { range: [5, null] },
      key: { inc: ["startup"] }
    }
  });
  assert.deepEqual(p.queries, [
    { params: { title: "Software Engineer", current_only: true, geo_country_code: "BE", summary: "startup" } },
    { params: { title: "Software Engineer", current_only: true, geo_country_code: "BE", summary: "startups" } },
    { params: { title: "Software Developer", current_only: true, geo_country_code: "BE", summary: "startup" } },
    { params: { title: "Software Developer", current_only: true, geo_country_code: "BE", summary: "startups" } }
  ]);
  assert.ok(!JSON.stringify(p.queries).includes("experience_min_years"), "no years filter");
  assert.deepEqual(
    p.notSearched.map(x => x.id),
    ["years"]
  );
  assert.deepEqual(RENIDLY_KEY_FIELDS_WITH_TITLE, ["summary"]);
  assert.equal(p.keywordsCut, null);
});

const BA = [
  "business analyst",
  "functional analyst",
  "analyste fonctionnel",
  "business analist",
  "requirements analyst",
  "process analyst",
  "it analyst",
  "systems analyst",
  "data analyst",
  "product analyst",
  "analyste métier",
  "bedrijfsanalist",
  "functioneel analist",
  "business consultant",
  "solution analyst",
  "process consultant",
  "requirements engineer",
  "product owner",
  "business architect",
  "analyst"
];
const HR = [
  "human resources",
  "HR",
  "payroll",
  "talent acquisition",
  "recruitment",
  "ressources humaines",
  "personeelszaken"
];
test("S3, S16 the search (two keyword groups, no title): the group does not fit, so one form, the summary only, then the first 12 words; the words left out answered; the second group checked after", () => {
  assert.equal(BA.length, 20);
  assert.equal(HR.length, 7);
  const p = plan({ fields: { loc: { inc: ["Belgium"] }, key: { groups: [BA, HR] } } });
  assert.equal(RENIDLY_QUERIES_MAX, 12);
  assert.deepEqual(RENIDLY_KEY_FIELDS, ["headline", "summary"]);
  assert.equal(p.queries.length, 12);
  assert.deepEqual(
    p.queries.map(q => q.params),
    BA.slice(0, 12).map(w => ({ geo_country_code: "BE", summary: w }))
  );
  assert.deepEqual(p.wordsCut, BA.slice(12));
  assert.deepEqual(p.keywordsCut, { groups: 0, words: 8, long: 0 });
  assert.deepEqual(p.notSearched.find(x => x.id === "key")?.values, BA.slice(12));
  assert.deepEqual(p.after.groups, [HR]);
});

test("S14 7 titles and one word (2 forms): 12 queries from the first 6 titles, the 7th named in notSearched and counted in titlesCut; no keyword: one query per title", () => {
  const T = [
    "Buyer",
    "Purchaser",
    "Procurement Officer",
    "Category Manager",
    "Sourcing Specialist",
    "Purchasing Agent",
    "Supply Manager"
  ];
  const p = plan({ fields: { titles: { inc: T }, loc: { inc: ["Belgium"] }, key: { inc: ["tender"] } } });
  assert.equal(p.queries.length, 12);
  assert.deepEqual(
    p.queries.map(q => [q.params.title, q.params.summary]),
    T.slice(0, 6).flatMap(t => [
      [t, "tender"],
      [t, "tenders"]
    ])
  );
  assert.ok(p.queries.every(q => q.params.current_only === true && !String(q.params.title).includes(",")));
  const cut = p.notSearched.find(x => x.id === "titles");
  assert.deepEqual(cut?.values, ["Supply Manager"]);
  assert.match(String(cut?.reason), /1 title/);
  assert.equal(p.titlesCut, 1);
  const n = plan({ fields: { titles: { inc: ["Buyer", "Purchaser"] }, loc: { inc: ["Belgium"] } } });
  assert.deepEqual(
    n.queries.map(q => q.params),
    [
      { title: "Buyer", current_only: true, geo_country_code: "BE" },
      { title: "Purchaser", current_only: true, geo_country_code: "BE" }
    ]
  );
  assert.equal(n.titlesCut, 0);
});

test("S3 a word under 3 characters is not sent: it is named in notSearched with the reason; the other words go out", () => {
  const p = plan({ fields: { titles: { inc: ["Developer"] }, key: { groups: [["UX", "design"]] } } });
  assert.deepEqual(
    p.queries.map(q => q.params.summary),
    ["design", "designs"]
  );
  const k = p.notSearched.find(x => x.id === "key");
  assert.deepEqual(k?.values, ["UX"]);
  assert.match(String(k?.reason), /under 3 characters/);
});

test("S3 two countries: one set of queries per country (names in English, French or Dutch); a town with its country code", () => {
  const p = plan({
    fields: {
      titles: { inc: ["Bid manager"], when: "any" },
      loc: { inc: ["Belgique", "Nederland"] },
      key: { inc: ["tender"] }
    }
  });
  assert.deepEqual(
    p.queries.map(q => [q.params.geo_country_code, q.params.summary, q.params.current_only]),
    [
      ["BE", "tender", undefined],
      ["BE", "tenders", undefined],
      ["NL", "tender", undefined],
      ["NL", "tenders", undefined]
    ]
  );
  const t = plan({ fields: { titles: { inc: ["Bid manager"] }, loc: { inc: ["Ghent, België"] } } });
  assert.deepEqual(t.queries, [
    { params: { title: "Bid manager", current_only: true, geo_city: "Ghent", geo_country_code: "BE" } }
  ]);
});

test("S3, S16 past titles are not sent and are named (with nothing else to search: refused); languages: the first is sent by its English name, the others are checked after", () => {
  const p = plan({
    fields: {
      titles: { inc: ["Buyer"], when: "past" },
      loc: { inc: ["Belgium"] },
      lang: { inc: ["Néerlandais", "Frans"] }
    }
  });
  assert.deepEqual([p.queries, p.error], [[], "add a job title or a keyword"]);
  const k = plan({
    fields: {
      titles: { inc: ["Buyer"], when: "past" },
      loc: { inc: ["Belgium"] },
      lang: { inc: ["Néerlandais", "Frans"] },
      key: { inc: ["tender"] }
    }
  });
  assert.deepEqual(k.queries[0].params, { geo_country_code: "BE", speaks_language: "Dutch", headline: "tender" });
  assert.match(String(p.notSearched.find(x => x.id === "titles")?.reason), /past job/);
  assert.deepEqual(p.after.languages, ["French"]);
});

test("S3 companies, industries, schools and skills are named in notSearched; company sizes go out only as one unbroken range", () => {
  const p = plan({
    fields: {
      titles: { inc: ["Buyer"] },
      comp: { inc: ["Pellwick Corp"] },
      ind: { inc: ["Banking"] },
      school: { inc: ["Invented School"] },
      skills: { inc: ["SAP"] },
      csize: { inc: ["11-50 employees", "1-10 employees"] }
    }
  });
  assert.deepEqual(p.queries[0].params, {
    title: "Buyer",
    current_only: true,
    company_size_min: 1,
    company_size_max: 50
  });
  assert.deepEqual(p.notSearched.map(x => x.id).sort(), ["comp", "ind", "school", "skills"]);
  assert.equal(sizeFilter(["1-10 employees", "201-500 employees"]), null);
  assert.deepEqual(sizeFilter(["10,001+ employees"]), { company_size_min: 10001 });
});

test("S5 after-checks: a word of each other group, word-bounded and accents folded; a language of the list", () => {
  assert.equal(holdsWord("Gestion des ressources humaines", "Ressources Humaines"), true);
  assert.equal(holdsWord("payrolling expert", "payroll"), false);
  assert.equal(holdsWord("Payrolls and more", "payroll"), true);
  const after = { groups: [["fintech"]], languages: ["French"], exclude: [] };
  assert.equal(afterCheck({ headline: "Engineer at a FinTech", languages: ["French", "Dutch"] }, after), "keep");
  assert.equal(afterCheck({ headline: "Engineer", summary: "nothing here", languages: ["French"] }, after), "filtered");
  assert.equal(afterCheck({ headline: "Fintech engineer", languages: ["Dutch"] }, after), "filtered");
});

test('L3 a name of LinkedIn\'s place list is searched whole, with the country BE (any case, without accents, with or without ", Belgium")', async () => {
  const { readPlace } = await import("./places.ts");
  const pl = (v: string) => readPlace(v).params;
  assert.deepEqual(
    pl("Brussels, Brussels Region"),
    { geo_city: "Brussels, Brussels Region", geo_country_code: "BE" },
    "the list's name was cut at its comma"
  );
  assert.deepEqual(pl("Brussels, Brussels Region, Belgium"), {
    geo_city: "Brussels, Brussels Region",
    geo_country_code: "BE"
  });
  assert.deepEqual(pl("liege, walloon region"), { geo_city: "Liège, Walloon Region", geo_country_code: "BE" });
  assert.deepEqual(pl("ANTWERP METROPOLITAN AREA"), { geo_city: "Antwerp Metropolitan Area", geo_country_code: "BE" });
  assert.deepEqual(pl("Brussels Region"), { geo_city: "Brussels Region", geo_country_code: "BE" });
});
test("L3 every other value as before: a town, a town with its country, a country, a name not in the list", async () => {
  const { readPlace } = await import("./places.ts");
  const pl = (v: string) => readPlace(v).params;
  assert.deepEqual(pl("Ghent"), { geo_city: "Ghent" });
  assert.deepEqual(pl("Ghent, Belgium"), { geo_city: "Ghent", geo_country_code: "BE" });
  assert.deepEqual(pl("Belgium"), { geo_country_code: "BE" });
  assert.deepEqual(pl("Invented Town, Nowhere"), { geo_city: "Invented Town" });
});
