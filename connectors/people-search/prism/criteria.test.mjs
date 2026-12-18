/* Invented criteria, places and counts only. searchCriteria() of the prism connector: a need's criteria go to the service's own requirements,
   exclusions and preferences (lib/query.mjs criteriaBody), what it has no field for is named in notSearched, and what its checks left out
   (its `removed`) comes back as filtered and leftOutBy. On the stand-in on 127.0.0.1 (recorded/stand-in.mjs); nothing leaves this machine:
   any other address throws.
   Run: node --test connectors/people-search/prism/criteria.test.mjs */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import contract from "../../../server/connectors/contracts/people-search.mjs";
import create, { KEY_VAR, BASE_VAR, LIVE_VAR, KEY_FILE_VAR } from "./index.mjs";
import { startStandIn } from "./recorded/stand-in.mjs";
import { criteriaBody, bodyOf, FIELD_MAX } from "./lib/query.mjs";

{ const real = globalThis.fetch; globalThis.fetch = async (url, init) => { if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init); throw new Error("a test asked an outside address"); }; }

const KEY = ["invented", "prism", "criteria", "k3y", "5512"].join("-");
const S = await startStandIn();
after(() => S.stop());
const env = (extra = {}) => ({ [KEY_VAR]: KEY, [BASE_VAR]: S.base, [KEY_FILE_VAR]: new URL("./no-such-prism-key-file", import.meta.url).pathname, [LIVE_VAR]: "1", ...extra });
const live = (extra = {}) => create({ settings: {}, env: env(extra) });
const f = (inc, o = {}) => ({ inc, exc: [], range: null, ...o });
/* criteria as criteriaOf cleans them: the screen's lists (pdlBody) and its fields */
const criteria = (fields = {}, lists = {}) => ({ titles: [], skills: [], locations: [], companies: [], languages: [], industries: [], keywords: [], yearsMin: null, ...lists, fields });
const sent = async (c, page = 1) => { const x = await live(); S.calls.length = 0; const r = await x.searchCriteria({ criteria: c, page }); return { r, body: S.calls[0].body }; };
const ns = (out) => out.notSearched.map((x) => [x.id, x.values ?? null]);

test("the hard filters are the service's requirements: titles and companies with their timing, places, languages, years, schools, degrees", async () => {
  const c = criteria({
    titles: f(["Planner", "Site planner"], { exc: ["Account manager"] }), comp: f(["Brivane"], { exc: ["Lumenhal"] }),
    loc: f(["Antwerp Area, Belgium", "Belgium"]), lang: f(["Dutch", "Chinese - Simplified"]), years: f(["5 to 15 years"], { range: [5, 15] }),
    school: f(["Invented school of planning"]), degree: f(["Master"]),
  }, { titles: ["Planner"], companies: ["Brivane"], locations: ["Antwerp Area, Belgium", "Belgium"], languages: ["Dutch"], yearsMin: 5 });
  const { r, body } = await sent(c);
  assert.deepEqual(body.requirements, {
    titles: ["Planner", "Site planner"], title_timing: "current", exclude_titles: ["Account manager"],
    companies: ["Brivane"], company_timing: "current", exclude_companies: ["Lumenhal"],
    locations: ["Antwerp", "Belgium"], languages: [{ language: "Dutch" }, { language: "Chinese" }],
    min_experience_years: 5, max_experience_years: 15, universities: ["Invented school of planning"], degrees: ["Master"],
  });
  assert.equal("include_not_shown" in body, false, "the service's strict default: a person whose profile does not show a requirement is left out");
  assert.equal(JSON.stringify(body.requirements.languages).includes("min_level"), false, "no level: the criteria carry none");
  assert.match(body.query, /^Find people who work as Planner or Site planner, who work at Brivane, located in Antwerp Area, Belgium or Belgium, who speak Dutch and Chinese, with 5 to 15 years of experience, who studied at Invented school of planning, with a degree Master\.$/);
  assert.deepEqual(r.notSearched, []);
  assert.equal(contract.functions.searchCriteria.output.safeParse(r).success, true);
});

test("the timing of a title and of a company: the service's own, and a past title is held before and not now", () => {
  const req = (fields) => criteriaBody(criteria(fields)).body.requirements;
  assert.deepEqual([req({ titles: f(["Planner"], { when: "any" }) }).title_timing, req({ titles: f(["Planner"], { when: "any" }) }).exclude_titles], ["any", undefined]);
  const past = req({ titles: f(["Planner"], { when: "past", exc: ["Intern"] }) });
  assert.deepEqual([past.titles, past.title_timing, past.exclude_titles], [["Planner"], "any", ["Intern", "Planner"]]);
  assert.equal(req({ comp: f(["Brivane"], { when: "past" }) }).company_timing, "past");
  assert.equal(req({ comp: f(["Brivane"], { when: "any" }) }).company_timing, "any");
  assert.equal(req({ comp: f(["Brivane"]) }).company_timing, "current", "Moonshine's default is current, the service's any: always sent");
  const pastco = req({ pastco: f(["Ostrelle"]) });
  assert.deepEqual([pastco.companies, pastco.company_timing], [["Ostrelle"], "past"]);
  const both = criteriaBody(criteria({ comp: f(["Brivane"]), pastco: f(["Ostrelle"]) }));
  assert.deepEqual([both.body.requirements.companies, ns(both)], [["Brivane"], [["pastco", ["Ostrelle"]]]], "one list of companies: past companies beside it are named");
});

test("the soft fields are preferences: skills, industries, seniority and every company size of the screen", () => {
  const sizes = ["Self-employed", "1-10 employees", "11-50 employees", "51-200 employees", "201-500 employees", "501-1000 employees", "1001-5000 employees", "5001-10,000 employees", "10,001+ employees"];
  const out = criteriaBody(criteria({ skills: f(["Scheduling"]), ind: f(["Civil Engineering"]), level: f(["Entry", "Senior", "Vice President (VP)", "Partner"]), csize: f(sizes) }, { skills: ["Primavera"], industries: ["Rail"] }));
  assert.deepEqual(out.body.preferences, {
    skills: ["Primavera", "Scheduling"], industries: ["Rail", "Civil Engineering"], seniority: ["entry", "senior", "vp"],
    company_size: ["1-10", "11-50", "51-200", "201-1000", "1001-5000", "5001+"],
  });
  assert.equal("skills" in (out.body.requirements || {}), false, "as a requirement the service asks for every skill; the screen asks for any one");
  assert.deepEqual(ns(out), [["level", ["Partner"]]]);
  assert.deepEqual(criteriaBody(criteria({ csize: f(["51 to 200", "10,001 or more"]) })).body.preferences.company_size, ["51-200", "5001+"], "the screen's other labels");
});

test("what the service cannot search is named in notSearched with why, and never sent", () => {
  const many = Array.from({ length: FIELD_MAX + 2 }, (_, i) => `Invented title ${i}`);
  const out = criteriaBody(criteria({
    titles: f(many, { employer: { concept: "consultant" } }), loc: f(["Belgium"], { exc: ["Ghent"] }), zip: f(["9000 Ghent"]), func: f(["Engineering"]),
    ctype: f(["Privately held"]), field: f(["Civil engineering"]), yrsco: f([], { range: [2, null] }), skills: f(["Scheduling"], { exc: ["Sales"] }),
    pastco: f([], { exc: ["Ostrelle"] }),
  }, { locations: ["Belgium", "9000 Ghent"] }));
  assert.deepEqual(out.body.requirements.locations, ["Belgium"], "a postal code is not a place the service reads");
  assert.equal(out.body.requirements.titles.length, FIELD_MAX);
  assert.deepEqual(ns(out), [["titles", many.slice(FIELD_MAX)], ["titles", ["consultant"]], ["loc", ["Ghent"]], ["zip", ["9000 Ghent"]], ["func", ["Engineering"]],
    ["ctype", ["Privately held"]], ["field", ["Civil engineering"]], ["yrsco", null], ["skills", ["Sales"]], ["pastco", ["Ostrelle"]]]);
  assert.ok(out.notSearched.every((x) => x.label && x.reason));
  const words = JSON.stringify(out.body);
  for (const w of ["9000", "Engineering", "Privately", "Civil engineering", "Sales", "Ostrelle", "Ghent"]) assert.equal(words.includes(w), false, w);
});

test("no place set: no location is sent (the search looks everywhere)", () => {
  const out = criteriaBody(criteria({ titles: f(["Planner"]) }, { titles: ["Planner"] }));
  assert.equal("locations" in out.body.requirements, false);
  assert.doesNotMatch(out.body.query, /located/);
});

test("the keywords are in the sentence, one group each; nothing the service can use is a refusal", () => {
  const out = criteriaBody(criteria({ key: f(["tender", "rail"], { groups: [["tender", "procurement"]] }) }, { keywords: ["tender", "rail"] }));
  assert.equal(out.body.query, 'Find people with "tender" or "procurement", with "rail".');
  assert.throws(() => criteriaBody(criteria({ func: f(["Engineering"]) })), (e) => e.code === "invalid");
});

test("what the service's checks left out comes back: filtered and one line a requirement, in the recruiter's words", async () => {
  const x = await live();
  S.script.push({ status: 200, body: { ...S.recorded("search-page1.json"), removed: [
    { requirement: "locations: Antwerp", not_met: 14, not_shown: 3 }, { requirement: "exclude_titles: Account manager", not_met: 2, not_shown: 0 },
    { requirement: "min_experience_years: 5", not_met: 0, not_shown: 0 },
  ] } });
  const r = await x.searchCriteria({ criteria: criteria({ loc: f(["Antwerp"]) }) });
  assert.equal(r.filtered, 17, "the most of one requirement: a person who missed two counts on both");
  assert.deepEqual(r.leftOutBy, [{ label: "Locations: Antwerp", notMet: 14, notShown: 3 }, { label: "Current job title other than: Account manager", notMet: 2, notShown: 0 }]);
  assert.equal(contract.functions.searchCriteria.output.safeParse(r).success, true);
  const old = await x.searchCriteria({ criteria: criteria({ loc: f(["Antwerp"]) }, { titles: ["Planner"] }) });
  assert.equal("filtered" in old || "leftOutBy" in old, false, "a search before the service answered removed: no count");
});

test("the pages are search()'s: a short page is not the end, the next goes on from the search before; the paid switch off sends nothing", async () => {
  const x = await live(), c = criteria({ titles: f(["Planner"]) });
  S.calls.length = 0;
  const p1 = await x.searchCriteria({ criteria: c });
  assert.ok(p1.people.length > 0 && p1.people.length < 25); assert.equal(p1.next, 2, "a short page is not the end");
  await x.searchCriteria({ criteria: c, page: 2 });
  assert.deepEqual(S.calls.map((k) => k.path), ["/api/v1/searches", `/api/v1/searches/${S.recorded("search-page1.json").id}/more`]);
  const off = await create({ settings: {}, env: env({ [LIVE_VAR]: "0" }) });
  S.calls.length = 0;
  await assert.rejects(off.searchCriteria({ criteria: c }), (e) => e.code === "not-connected" && e.message.includes(LIVE_VAR));
  assert.equal(S.calls.length, 0);
});

test("search() too: every company size of the screen, and a place of LinkedIn's list as the words of a profile's place", () => {
  const b = bodyOf({ sections: { csize: ["201-500 employees", "10,001+ employees", "Self-employed"], loc: ["Antwerp Area, Belgium", "Greater Boston Area"] }, keywords: "planner" });
  assert.deepEqual(b.preferences.company_size, ["201-1000", "5001+", "1-10"]);
  assert.deepEqual(b.requirements.locations, ["Antwerp", "Boston"]);
});
