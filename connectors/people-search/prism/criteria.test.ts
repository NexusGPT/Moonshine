/* Invented criteria, people, places and counts only. searchCriteria() of the prism connector: a need's criteria go to the service's own
   requirements, exclusions and preferences (lib/query.ts criteriaBody), neither more nor less than the recruiter set; what it has no
   field for, or asks only near, is named in notSearched; what the checks left out comes back as filtered and leftOutBy. On the stand-in
   on 127.0.0.1 (recorded/stand-in.ts), which here and there answers as the service's checks would (its requirements.ts, rewritten below
   for the fields used); nothing leaves this machine: any other address throws.
   Run: node --test connectors/people-search/prism/criteria.test.ts */

import { test, after } from "node:test";
import assert from "node:assert/strict";
import contract from "../../../server/connectors/contracts/people-search.ts";
import create, { KEY_VAR, BASE_VAR, KEY_FILE_VAR } from "./index.ts";
import { startStandIn } from "./recorded/stand-in.ts";
import { criteriaBody, bodyOf, placesOf, sizesOf, FIELD_MAX, QUERY_MAX } from "./lib/query.ts";

/** The value, once it is known to be there. */
const must = <T>(v: T | undefined): T => {
  assert.ok(v);
  return v;
};

{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

const KEY = ["invented", "prism", "criteria", "k3y", "5512"].join("-");
const S = await startStandIn();
after(() => S.stop());
const env = (extra = {}) => ({
  [KEY_VAR]: KEY,
  [BASE_VAR]: S.base,
  [KEY_FILE_VAR]: new URL("./no-such-prism-key-file", import.meta.url).pathname,
  ...extra
});
const live = (extra = {}) => create({ settings: {}, env: env(extra) });
const f = (inc, o = {}) => ({ inc, exc: [], range: null, ...o });
/* criteria as criteriaOf cleans them: the screen's lists (pdlBody) and its fields */
const criteria = (fields = {}, lists = {}) => ({
  titles: [],
  skills: [],
  locations: [],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null,
  ...lists,
  fields
});
const sent = async (c, page = 1) => {
  const x = await live();
  S.calls.length = 0;
  const r = await x.searchCriteria({ criteria: c, page });
  return { r, body: S.calls[0].body };
};
const ns = out => out.notSearched.map(x => [x.id, x.values ?? null]);
const loose = out => out.notSearched.filter(x => x.approximate).map(x => [x.id, x.values ?? null]);

/* invented people in the service's shape, and the service's checks of a title and a company (its requirements.ts and phrases.ts) */
const fold = t =>
  ` ${String(t)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .replace(/\.+(?=\s|$)/g, " ")
    .trim()} `;
const hasPhrase = (text, phrase) => {
  const n = fold(phrase).trim();
  return !!text && !!n && fold(text).includes(` ${n} `);
};
const PAGE1 = S.recorded("search-page1.json");
const person = (n, location, roles) => ({
  ...structuredClone(PAGE1.results[0]),
  id: `per_${String(n).padStart(24, "0")}`,
  name: `Invented Person ${n}`,
  location,
  experience: roles.map(([title, company, current]) => ({
    title,
    company,
    start_date: "2019",
    end_date: current ? null : "2021",
    is_current: current
  }))
});
function serviceKeeps(q, p) {
  const all = p.experience,
    now = all.filter(x => x.is_current);
  if (q.titles && !(q.title_timing === "any" ? all : now).some(x => q.titles.some(t => hasPhrase(x.title, t))))
    return false;
  if ((q.exclude_titles || []).some(t => now.some(x => hasPhrase(x.title, t)))) return false;
  const at = { current: now, past: all.filter(x => !x.is_current), any: all }[q.company_timing || "any"];
  if (q.companies && !at.some(x => q.companies.some(c => hasPhrase(x.company, c)))) return false;
  if ((q.exclude_companies || []).some(c => now.some(x => hasPhrase(x.company, c)))) return false;
  return true;
}
const answering = (people, extra = {}) => ({
  status: 200,
  reply: body => ({ ...PAGE1, results: people.filter(p => serviceKeeps(body.requirements || {}, p)), ...extra })
});
const names = r => r.people.map(p => p.name);

test("the hard filters are the service's requirements: titles and companies with their timing, places, one language, years, schools, degrees", async () => {
  const c = criteria(
    {
      titles: f(["Planner", "Site planner"], { exc: ["Account manager"] }),
      comp: f(["Brivane"], { exc: ["Lumenhal"] }),
      loc: f(["Portland, Oregon", "Belgium"]),
      lang: f(["Dutch"]),
      years: f(["5 to 15 years"], { range: [5, 15] }),
      school: f(["Invented school of planning"]),
      degree: f(["Master"])
    },
    {
      titles: ["Planner"],
      companies: ["Brivane"],
      locations: ["Portland, Oregon", "Belgium"],
      languages: ["Dutch"],
      yearsMin: 5
    }
  );
  const { r, body } = await sent(c);
  assert.deepEqual(body.requirements, {
    titles: ["Planner", "Site planner"],
    title_timing: "current",
    exclude_titles: ["Account manager"],
    companies: ["Brivane"],
    company_timing: "current",
    exclude_companies: ["Lumenhal"],
    locations: ["Portland, Oregon", "Belgium"],
    languages: [{ language: "Dutch" }],
    min_experience_years: 5,
    max_experience_years: 15,
    universities: ["Invented school of planning"],
    degrees: ["Master"]
  });
  assert.equal(
    "include_not_shown" in body,
    false,
    "the service's strict default: a person whose profile does not show a requirement is left out"
  );
  assert.equal(
    JSON.stringify(body.requirements.languages).includes("min_level"),
    false,
    "no level: the criteria carry none"
  );
  assert.equal(
    body.query,
    "Find people who work as Planner or Site planner, who work at Brivane, located in Portland, Oregon or Belgium, who speak Dutch, with 5 to 15 years of experience, who studied at Invented school of planning, with a degree Master."
  );
  assert.deepEqual(r.notSearched, []);
  assert.equal(contract.functions.searchCriteria.output.safeParse(r).success, true);
});

test("languages: one is a requirement; several are any one of them on the screen, so they are only in the sentence, and the recruiter is told", () => {
  const one = criteriaBody(criteria({ lang: f(["Dutch"]) }));
  assert.deepEqual(must(one.body.requirements).languages, [{ language: "Dutch" }]);
  const two = criteriaBody(criteria({ lang: f(["Dutch", "French"]) }, { languages: ["Dutch"] }));
  assert.equal("requirements" in two.body, false, "never every language at once");
  assert.match(two.body.query, /who speak Dutch or French\.$/);
  assert.deepEqual(loose(two), [["lang", ["Dutch", "French"]]]);
  assert.match(two.notSearched[0].reason, /any of these is asked in the text, not as a strict filter/);
  const script = criteriaBody(criteria({ lang: f(["Chinese - Simplified"]) }));
  assert.deepEqual(
    [must(script.body.requirements).languages, loose(script)],
    [[{ language: "Chinese" }], [["lang", ["Chinese - Simplified"]]]],
    "asked as the language: said so"
  );
});

test("a past title is held before and not now: each title sent is also left out of the current job, and the limit never parts them", () => {
  const req = fields => must(criteriaBody(criteria(fields)).body.requirements);
  assert.deepEqual(
    [
      req({ titles: f(["Planner"], { when: "any" }) }).title_timing,
      req({ titles: f(["Planner"], { when: "any" }) }).exclude_titles
    ],
    ["any", undefined]
  );
  const past = req({ titles: f(["Planner"], { when: "past", exc: ["Intern"] }) });
  assert.deepEqual([past.titles, past.title_timing, past.exclude_titles], [["Planner"], "any", ["Planner", "Intern"]]);
  const many = Array.from({ length: FIELD_MAX + 2 }, (_, i) => `Invented title ${i}`),
    left = ["Invented left-out 1", "Invented left-out 2"];
  const full = criteriaBody(criteria({ titles: f(many, { when: "past", exc: left }) }));
  const q = must(full.body.requirements);
  assert.equal(q.titles?.length, FIELD_MAX);
  assert.equal(q.exclude_titles?.length, FIELD_MAX);
  assert.ok(
    q.titles?.every(t => q.exclude_titles?.includes(t)),
    "no title sent without its exclusion"
  );
  assert.deepEqual(
    ns(full),
    [
      ["titles", many.slice(FIELD_MAX)],
      ["titles", left]
    ],
    "what the limit cut is named"
  );
});

test("a past company: worked there before and not now, its exclusion paired within the limit; any and current as they are; past companies alone as past", () => {
  const req = fields => must(criteriaBody(criteria(fields)).body.requirements);
  const past = req({ comp: f(["Brivane"], { when: "past", exc: ["Lumenhal"] }) });
  assert.deepEqual(
    [past.companies, past.company_timing, past.exclude_companies],
    [["Brivane"], "past", ["Brivane", "Lumenhal"]]
  );
  assert.deepEqual(
    [
      req({ comp: f(["Brivane"], { when: "any" }) }).company_timing,
      req({ comp: f(["Brivane"], { when: "any" }) }).exclude_companies
    ],
    ["any", undefined]
  );
  assert.equal(
    req({ comp: f(["Brivane"]) }).company_timing,
    "current",
    "Moonshine's default is current, the service's any: always sent"
  );
  const many = Array.from({ length: FIELD_MAX + 1 }, (_, i) => `Invented company ${i}`),
    q = req({ comp: f(many, { when: "past" }) });
  assert.ok(
    q.companies?.length === FIELD_MAX && q.companies.every(x => q.exclude_companies?.includes(x)),
    "no company sent without its exclusion"
  );
  const pastco = req({ pastco: f(["Ostrelle"]) });
  assert.deepEqual(
    [pastco.companies, pastco.company_timing, pastco.exclude_companies],
    [["Ostrelle"], "past", undefined]
  );
  const both = criteriaBody(criteria({ comp: f(["Brivane"]), pastco: f(["Ostrelle"]) }));
  assert.deepEqual(
    [must(both.body.requirements).companies, ns(both)],
    [["Brivane"], [["pastco", ["Ostrelle"]]]],
    "one list of companies: past companies beside it are named"
  );
});

test("the people the service returns for a past title or a past company are those who held it before and do not hold it now", async () => {
  const x = await live();
  const people = [
    person(1, "Ghent, Flemish Region, Belgium", [
      ["Planner", "Brivane", false],
      ["Scheduler", "Ostrelle", true]
    ]),
    person(2, "Ghent, Flemish Region, Belgium", [["Planner", "Ostrelle", true]]),
    person(3, "Ghent, Flemish Region, Belgium", [
      ["Planner", "Brivane", false],
      ["Planner", "Ostrelle", true]
    ]),
    person(4, "Ghent, Flemish Region, Belgium", [["Cook", "Lumenhal", true]]),
    person(5, "Ghent, Flemish Region, Belgium", [["Cook", "Brivane", true]]),
    person(6, "Ghent, Flemish Region, Belgium", [
      ["Cook", "Brivane", false],
      ["Chef", "Brivane", true]
    ])
  ];
  S.script.push(answering(people));
  assert.deepEqual(
    names(await x.searchCriteria({ criteria: criteria({ titles: f(["Planner"], { when: "past" }) }) })),
    ["Invented Person 1"]
  );
  S.script.push(answering(people));
  assert.deepEqual(names(await x.searchCriteria({ criteria: criteria({ comp: f(["Brivane"], { when: "past" }) }) })), [
    "Invented Person 1",
    "Invented Person 3"
  ]);
});

test("places go whole, Town, Country too: the service matches each part in order, a region between allowed; every person the service returns is answered, none hidden", async () => {
  assert.deepEqual(
    placesOf([
      "Portland, Maine",
      "Portland, Oregon",
      "Guangzhou, Guangdong, China",
      "Ghent",
      "Ghent, Belgium",
      "Antwerp Area, Belgium"
    ]).map(x => [x.send, x.approx.length]),
    [
      ["Portland, Maine", 0],
      ["Portland, Oregon", 0],
      ["Guangzhou, Guangdong, China", 0],
      ["Ghent", 0],
      ["Ghent, Belgium", 0],
      ["Antwerp, Belgium", 1]
    ],
    "the qualifier stays: the service's check uses it"
  );
  const x = await live();
  const people = [
    person(1, "Birmingham, England, United Kingdom", [["Planner", "Brivane", true]]),
    person(2, "Birmingham, Alabama, United States", [["Planner", "Brivane", true]])
  ];
  S.calls.length = 0;
  S.script.push({ status: 200, body: { ...PAGE1, results: people } });
  const r = await x.searchCriteria({
    criteria: criteria({ loc: f(["Birmingham, United Kingdom", "Portland, Maine"]) })
  });
  assert.deepEqual(S.calls[0].body.requirements.locations, ["Birmingham, United Kingdom", "Portland, Maine"]);
  assert.deepEqual(names(r), ["Invented Person 1", "Invented Person 2"], "nothing paid for is hidden");
  assert.deepEqual(
    r.notSearched.filter(x => x.id === "loc"),
    [],
    "a place sent whole is not asked loosely"
  );
  assert.match(S.calls[0].body.query, /located in Birmingham, United Kingdom or Portland, Maine/);
});

test("places: Area and Greater go only with a word saying so; a place past the limit is in neither the request nor the sentence", () => {
  const area = criteriaBody(criteria({ loc: f(["Greater Boston Area", "Antwerp Area, Belgium"]) }));
  assert.deepEqual(must(area.body.requirements).locations, ["Boston", "Antwerp, Belgium"]);
  assert.deepEqual(
    area.notSearched.map(x => [x.values, x.reason, x.approximate]),
    [
      [
        ["Greater Boston Area", "Antwerp Area, Belgium"],
        "asked as the town's own name: a town of the area under another name is not found",
        true
      ]
    ]
  );
  const many = Array.from({ length: FIELD_MAX + 1 }, (_, i) => `Invented town ${i}`),
    out = criteriaBody(criteria({ loc: f(many) }));
  assert.equal(must(out.body.requirements).locations?.length, FIELD_MAX);
  assert.doesNotMatch(out.body.query, new RegExp(`${many.at(-1)}\\b`));
  assert.deepEqual(ns(out), [["loc", [many.at(-1)]]]);
});

test("company sizes: only a size of the service the screen's sizes make exactly; one only near is named approximate, never widened", () => {
  const ask = v => {
    const out = criteriaBody(criteria({ titles: f(["Planner"]), csize: f(v) }));
    return [out.body.preferences?.company_size ?? null, ns(out)];
  };
  assert.deepEqual(ask(["51-200 employees", "1001-5000 employees"]), [["51-200", "1001-5000"], []]);
  assert.deepEqual(
    ask(["201-500 employees", "501-1000 employees"]),
    [["201-1000"], []],
    "two of the screen's sizes make one of the service's"
  );
  assert.deepEqual(ask(["Self-employed", "1-10 employees"]), [["1-10"], []]);
  const near = criteriaBody(
    criteria({ titles: f(["Planner"]), csize: f(["201-500 employees", "10,001 or more", "Self-employed"]) })
  );
  assert.equal("preferences" in near.body, false);
  assert.deepEqual(
    ns(near),
    [
      ["csize", ["Self-employed"]],
      ["csize", ["201-500 employees"]],
      ["csize", ["10,001 or more"]]
    ],
    "by the service's size, smallest first"
  );
  assert.ok(
    near.notSearched.every(x =>
      /^approximate: the people search's nearest company size is .* so it is not asked$/.test(x.reason)
    )
  );
  assert.deepEqual([...sizesOf(["201-500 employees"]).exact.keys()], []);
  assert.deepEqual(
    ask(["51-100 employees"]),
    [null, [["csize", ["51-100 employees"]]]],
    "both ends: 51 to 100 is not 51 to 200"
  );
  assert.deepEqual(ask(["51 to 200", "51-100 employees"]), [["51-200"], []], "covered by a whole size of the screen");
  assert.deepEqual(
    ask(["100-300 employees", "200-51 employees"]),
    [null, [["csize", ["100-300 employees", "200-51 employees"]]]],
    "across two sizes, or backwards: no such size"
  );
  assert.deepEqual(
    must(bodyOf({ sections: { csize: ["201-500 employees", "51-200 employees"] }, keywords: "planner" }).preferences)
      .company_size,
    ["51-200"],
    "search() too"
  );
});

test("the soft fields are preferences: skills, industries and seniority the service has", () => {
  const out = criteriaBody(
    criteria(
      {
        skills: f(["Scheduling"]),
        ind: f(["Civil Engineering"]),
        level: f(["Entry", "Senior", "Vice President (VP)", "Partner", "Training"])
      },
      { skills: ["Primavera"], industries: ["Rail"] }
    )
  );
  assert.deepEqual(out.body.preferences, {
    skills: ["Primavera", "Scheduling"],
    industries: ["Rail", "Civil Engineering"],
    seniority: ["entry", "senior", "vp"]
  });
  assert.equal(
    "skills" in (out.body.requirements || {}),
    false,
    "as a requirement the service asks for every skill; the screen asks for any one"
  );
  assert.deepEqual(ns(out), [["level", ["Partner", "Training"]]]);
});

test("the function and the company type are in the sentence, as before, and named asked loosely; a search of only them is not refused", () => {
  const fn = criteriaBody(criteria({ func: f(["Engineering"]) }));
  assert.equal(fn.body.query, "Find people in the job function Engineering.");
  assert.deepEqual(loose(fn), [["func", ["Engineering"]]]);
  assert.match(fn.notSearched[0].reason, /asked in the text, not filtered/);
  assert.equal(
    contract.functions.searchCriteria.output.safeParse({
      people: [],
      total: null,
      next: null,
      notSearched: fn.notSearched
    }).success,
    true,
    "the contract's approximate"
  );
  const ct = criteriaBody(criteria({ ctype: f(["Privately held"]) }));
  assert.deepEqual(
    [ct.body.query, loose(ct)],
    ["Find people at a company that is a Privately held.", [["ctype", ["Privately held"]]]]
  );
});

test("what the service cannot search is named in notSearched with why, and never sent", () => {
  const out = criteriaBody(
    criteria(
      {
        titles: f(["Planner"], { employer: { concept: "consultant" } }),
        loc: f(["Belgium"], { exc: ["Ghent"] }),
        zip: f(["9000 Ghent"]),
        field: f(["Civil engineering"]),
        yrsco: f([], { range: [2, null] }),
        skills: f(["Scheduling"], { exc: ["Sales"] }),
        pastco: f([], { exc: ["Ostrelle"] })
      },
      { locations: ["Belgium", "9000 Ghent"] }
    )
  );
  assert.deepEqual(
    must(out.body.requirements).locations,
    ["Belgium"],
    "a postal code is not a place the service reads"
  );
  assert.deepEqual(ns(out), [
    ["titles", ["consultant"]],
    ["loc", ["Ghent"]],
    ["zip", ["9000 Ghent"]],
    ["field", ["Civil engineering"]],
    ["yrsco", null],
    ["skills", ["Sales"]],
    ["pastco", ["Ostrelle"]]
  ]);
  assert.ok(out.notSearched.every(x => x.label && x.reason && !x.approximate));
  const words = JSON.stringify(out.body);
  for (const w of ["9000", "Civil engineering", "Sales", "Ostrelle", "Ghent"])
    assert.equal(words.includes(w), false, w);
  assert.throws(
    () => criteriaBody(criteria({ zip: f(["9000 Ghent"]) })),
    { code: "invalid" },
    "nothing the service can use"
  );
});

test("no place set: no location is sent (the search looks everywhere); the keywords are in the sentence, one group each", () => {
  const out = criteriaBody(criteria({ titles: f(["Planner"]) }, { titles: ["Planner"] }));
  assert.equal("locations" in must(out.body.requirements), false);
  assert.doesNotMatch(out.body.query, /located/);
  const kw = criteriaBody(
    criteria({ key: f(["tender", "rail"], { groups: [["tender", "procurement"]] }) }, { keywords: ["tender", "rail"] })
  );
  assert.equal(kw.body.query, 'Find people with "tender" or "procurement", with "rail".');
});

test("what the service's checks left out comes back: filtered and one line a requirement, in the recruiter's words", async () => {
  const x = await live();
  S.script.push({
    status: 200,
    body: {
      ...PAGE1,
      removed: [
        { requirement: "locations: Antwerp", not_met: 14, not_shown: 3 },
        { requirement: "exclude_titles: Account manager", not_met: 2, not_shown: 0 },
        { requirement: "min_experience_years: 5", not_met: 0, not_shown: 0 }
      ]
    }
  });
  const r = await x.searchCriteria({ criteria: criteria({ loc: f(["Antwerp"]) }) });
  assert.equal(r.filtered, 17, "the most of one requirement: a person who missed two counts on both");
  assert.deepEqual(r.leftOutBy, [
    { label: "Locations: Antwerp", notMet: 14, notShown: 3 },
    { label: "Current job title other than: Account manager", notMet: 2, notShown: 0 }
  ]);
  assert.equal(contract.functions.searchCriteria.output.safeParse(r).success, true);
  const old = await x.searchCriteria({ criteria: criteria({ loc: f(["Antwerp"]) }, { titles: ["Planner"] }) });
  assert.equal(
    "filtered" in old || "leftOutBy" in old,
    false,
    "a search before the service answered removed: no count"
  );
});

test("the pages are search()'s: a short page is not the end, the next goes on from the search before by its cursor; exclude and size as search()", async () => {
  const x = await live(),
    c = criteria({ titles: f(["Planner"]) }),
    held = `per_${"0".repeat(23)}a`;
  S.calls.length = 0;
  const p1 = await x.searchCriteria({ criteria: c, exclude: ["crm-inv-1", held], size: 7 });
  assert.ok(p1.people.length > 0 && p1.people.length < 25);
  assert.equal(p1.next, PAGE1.id, "a short page is not the end");
  assert.ok(p1.next);
  await x.searchCriteria({ criteria: c, page: p1.next, size: 3 });
  assert.deepEqual(
    S.calls.map(k => k.path),
    ["/api/v1/searches", `/api/v1/searches/${PAGE1.id}/more`]
  );
  assert.deepEqual(
    [S.calls[0].body.exclude_person_ids, S.calls[0].body.max_results, S.calls[1].body],
    [[held], 7, { max_results: 3 }]
  );
});

test("search() too: a town and its country whole, and every person the service returns", async () => {
  const x = await live();
  S.calls.length = 0;
  S.script.push({
    status: 200,
    body: {
      ...PAGE1,
      results: [
        person(1, "Birmingham, England, United Kingdom", [["Planner", "Brivane", true]]),
        person(2, "Birmingham, Alabama, United States", [["Planner", "Brivane", true]])
      ]
    }
  });
  const r = await x.search({ sections: { loc: ["Birmingham, United Kingdom"] }, keywords: "planner" });
  assert.deepEqual(
    [S.calls[0].body.requirements.locations, names(r)],
    [["Birmingham, United Kingdom"], ["Invented Person 1", "Invented Person 2"]]
  );
});

test("years: whole years of 0 to 60, the first no more than the second, sent as they are; anything else is refused, never changed", () => {
  const yrs = (range: (number | null)[] | null, yearsMin: number | null = null) =>
    must(
      criteriaBody(criteria({ titles: f(["Planner"]), ...(range ? { years: f([], { range }) } : {}) }, { yearsMin }))
        .body.requirements
    );
  assert.deepEqual([yrs([5, 15]).min_experience_years, yrs([5, 15]).max_experience_years], [5, 15]);
  assert.deepEqual(
    [yrs([0, 10]).min_experience_years, yrs([0, 10]).max_experience_years],
    [undefined, 10],
    "0 as from is no minimum"
  );
  assert.deepEqual([yrs(null, 0).min_experience_years, yrs([0, null]).max_experience_years], [undefined, undefined]);
  const refused: [(number | null)[] | null, number?][] = [[[15, 5]], [[5, 70]], [[-1, 5]], [[2.5, 5]], [null, 61]];
  for (const [range, yearsMin] of refused) {
    assert.throws(() => yrs(range, yearsMin), { code: "invalid" }, JSON.stringify([range, yearsMin]));
  }
});

test("the sentence: a clause too long is named and left out; a search whose sentence keeps no clause is refused, not paid for empty", () => {
  const long = Array.from({ length: 40 }, (_, i) => `invented keyword number ${i} ${"x".repeat(80)}`);
  const kept = criteriaBody(criteria({ titles: f(["Planner"]), key: f(long, { groups: [long] }) }));
  assert.equal(kept.body.query, "Find people who work as Planner.");
  assert.deepEqual(ns(kept), [["key", null]]);
  assert.ok(QUERY_MAX < `with ${long.join(" or ")}`.length);
  assert.throws(() => criteriaBody(criteria({ key: f(long, { groups: [long] }) })), { code: "invalid" });
});

test("people the team already wrote to are never asked for; people whose profile does not say come only when asked, after the others", async () => {
  const x = await live(),
    c = criteria({ titles: f(["Planner"]) }),
    ghent = "Ghent, Flemish Region, Belgium",
    body = {
      ...PAGE1,
      results: [person(1, ghent, [["Planner", "Brivane", true]])],
      not_shown_people: [person(2, ghent, [["Planner", "Brivane", true]])]
    };
  S.calls.length = 0;
  S.script.push({ status: 200, body: { ...body, not_shown_people: [] } });
  const plain = await x.searchCriteria({ criteria: c });
  S.script.push({ status: 200, body });
  const asked = await x.searchCriteria({ criteria: c, notShown: true });
  assert.deepEqual(
    S.calls.map(k => [k.body.exclude_contacted, k.body.include_not_shown]),
    [
      [true, undefined],
      [true, true]
    ]
  );
  assert.deepEqual([plain.people.length, asked.people.length], [1, 2]);
  assert.equal(asked.people[0].id, plain.people[0].id, "who meets everything stands first");
  assert.equal(plain.asksNotShown, true);
  assert.match(plain.leavesOut ?? "", /already wrote to/);
  assert.equal(contract.functions.searchCriteria.output.safeParse(asked).success, true);
});
