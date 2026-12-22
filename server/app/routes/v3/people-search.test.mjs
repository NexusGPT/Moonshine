// K4: the people route keeps the company website as `companyWebsite` (host name in lower case, no scheme, no path), or null.
// node --test server/app/routes/v3/people-search.test.mjs   A fake fetch stands for the vendor: no real call, nothing billed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
/* The key files named here do not
   exist (a test that needs a key names its own invented one); any address outside 127.0.0.1 throws. This file drives the People Data Labs path: it names it. */
process.env.APP_PEOPLE_VENDOR = "pdl";
process.env.APP_PDL_KEY_FILE = new URL("./no-such-pdl-key-file", import.meta.url).pathname;
process.env.APP_RENIDLY_KEY_FILE = new URL("./no-such-renidly-key-file", import.meta.url).pathname;
{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

const here = path.dirname(fileURLToPath(import.meta.url));
const { mapPerson, routes } = await import(pathToFileURL(path.join(here, "people-search.mjs")).href);
const { ApiError } = await import(pathToFileURL(path.join(here, "../../router.mjs")).href);

for (const [given, want] of [
  ["acme-corp.com", "acme-corp.com"],
  ["WWW.Acme-Corp.COM", "www.acme-corp.com"],
  ["https://Acme-Corp.com/about/team?x=1", "acme-corp.com"],
  ["http://acme-corp.com:8080/", "acme-corp.com"],
  ["acme-corp.com/careers", "acme-corp.com"],
  ["  linkedin.com/company/acme  ", "linkedin.com"],
  ["", null],
  [null, null],
  [undefined, null],
  [true, null],
  ["not a site", null],
  ["127.0.0.1", null],
  ["ftp://acme-corp.com", null]
]) {
  test(`K4 job_company_website ${JSON.stringify(given)} -> companyWebsite ${JSON.stringify(want)}`, () => {
    const p = mapPerson({
      id: "x1",
      full_name: "invented person",
      job_company_name: "acme",
      job_company_website: given
    });
    assert.ok(Object.hasOwn(p, "companyWebsite"), "the person has a companyWebsite field");
    assert.equal(p.companyWebsite, want);
  });
}

/*
   Every value below is invented. */
const FIELDS = [
  "id",
  "full_name",
  "first_name",
  "middle_initial",
  "middle_name",
  "last_initial",
  "last_name",
  "sex",
  "birth_year",
  "birth_date",
  "linkedin_url",
  "linkedin_username",
  "linkedin_id",
  "headline",
  "facebook_url",
  "facebook_username",
  "facebook_id",
  "twitter_url",
  "twitter_username",
  "github_url",
  "github_username",
  "work_email",
  "personal_emails",
  "recommended_personal_email",
  "mobile_phone",
  "industry",
  "job_title",
  "job_title_role",
  "job_title_sub_role",
  "job_title_class",
  "job_title_levels",
  "job_onet_code",
  "job_onet_major_group",
  "job_onet_minor_group",
  "job_onet_broad_occupation",
  "job_onet_specific_occupation",
  "job_onet_specific_occupation_detail",
  "job_company_id",
  "job_company_name",
  "job_company_website",
  "job_company_size",
  "job_company_founded",
  "job_company_industry",
  "job_company_industry_v2",
  "job_company_linkedin_url",
  "job_company_linkedin_id",
  "job_company_facebook_url",
  "job_company_twitter_url",
  "job_company_type",
  "job_company_ticker",
  "job_company_location_name",
  "job_company_location_locality",
  "job_company_location_metro",
  "job_company_location_region",
  "job_company_location_geo",
  "job_company_location_street_address",
  "job_company_location_address_line_2",
  "job_company_location_postal_code",
  "job_company_location_country",
  "job_company_location_continent",
  "job_company_employee_count",
  "job_company_inferred_revenue",
  "job_company_12mo_employee_growth_rate",
  "job_company_total_funding_raised",
  "job_last_changed",
  "job_last_verified",
  "job_start_date",
  "job_summary",
  "location_name",
  "location_locality",
  "location_metro",
  "location_region",
  "location_country",
  "location_continent",
  "location_street_address",
  "location_address_line_2",
  "location_postal_code",
  "location_geo",
  "location_last_updated",
  "linkedin_connections",
  "facebook_friends",
  "inferred_salary",
  "inferred_salary_low",
  "inferred_salary_high",
  "inferred_salary_confidence",
  "inferred_years_experience",
  "summary",
  "phone_numbers",
  "phones",
  "emails",
  "interests",
  "skills",
  "location_names",
  "regions",
  "countries",
  "street_addresses",
  "experience",
  "education",
  "profiles",
  "profile_score",
  "profile_score_factors",
  "activity_score",
  "activity_score_factors",
  "name_aliases",
  "possible_emails",
  "possible_profiles",
  "possible_phones",
  "possible_street_addresses",
  "possible_location_names",
  "possible_birth_dates",
  "job_history",
  "certifications",
  "languages",
  "first_seen",
  "num_sources",
  "num_records",
  "dataset_version"
];
const INVENTED = {
  id: "inv-r2-1",
  full_name: "testa personne",
  first_name: "testa",
  last_name: "personne",
  sex: "female",
  birth_year: 1979,
  birth_date: "1979-03-14",
  linkedin_url: "linkedin.com/in/testa-personne-inv",
  work_email: "testa.personne@invented-works.test",
  personal_emails: ["tp.home@invented-mail.test", "tp.other@invented-mail.test"],
  recommended_personal_email: "tp.home@invented-mail.test",
  mobile_phone: "+44 7700 900006",
  phone_numbers: ["+44 7700 900006", "+44 7700 900012"],
  emails: [
    { address: "testa.personne@invented-works.test", type: "professional" },
    { address: "tp.home@invented-mail.test", type: "personal" }
  ],
  profiles: [
    { network: "github", url: "github.com/testa-inv", username: "testa-inv" },
    { network: "twitter", url: "twitter.com/testa_inv" }
  ],
  interests: ["sailing", "chess"],
  location_name: "ghent, east flanders, belgium",
  location_locality: "ghent",
  location_region: "east flanders",
  location_country: "belgium",
  location_continent: "europe",
  location_geo: "51.05,3.71",
  location_names: ["ghent, east flanders, belgium", "brussels, belgium"],
  job_last_verified: "2026-11-02",
  job_last_changed: "2026-10-01",
  job_title: "contract manager",
  job_company_name: "invented works",
  job_company_website: "invented-works.test",
  job_company_linkedin_url: "linkedin.com/company/invented-works",
  job_company_founded: 1998,
  job_company_location_street_address: "1 invented street",
  job_company_location_address_line_2: "floor 2",
  job_company_location_postal_code: "9000",
  job_company_location_locality: "ghent",
  job_company_location_region: "east flanders",
  job_company_location_country: "belgium"
};
/* a record with every field name: the invented values above, and an invented marker value for each other field */
const FULL = Object.fromEntries(FIELDS.map(k => [k, Object.hasOwn(INVENTED, k) ? INVENTED[k] : `inv-${k}`]));
FULL.experience = [];
FULL.education = [];
FULL.skills = ["fidic"];
FULL.languages = [{ name: "dutch" }];
const SECRET_STRINGS = [
  "testa",
  "personne",
  "invented-works.test",
  "invented-mail.test",
  "470 00 00 01",
  "2 000 00 02",
  "1979"
];

test("P1 mapPerson keeps the whole vendor record as raw: every field of the vendor's example, gender and birth date included", () => {
  const p = mapPerson(JSON.parse(JSON.stringify(FULL)));
  assert.ok(p.raw && typeof p.raw === "object", "the person has raw");
  const missing = FIELDS.filter(k => !Object.hasOwn(p.raw, k));
  assert.deepEqual(missing, []);
  assert.deepEqual(p.raw, FULL);
  assert.equal(p.raw.sex, "female");
  assert.equal(p.raw.birth_date, "1979-03-14");
  assert.equal(p.raw.birth_year, 1979);
});

test("P1 a field the code has never heard of is kept in raw too", () => {
  const p = mapPerson({ ...FULL, some_new_vendor_field: { a: [1, 2] } });
  assert.deepEqual(p.raw.some_new_vendor_field, { a: [1, 2] });
});

test("P2 the named contact fields are filled from the record", () => {
  const p = mapPerson(JSON.parse(JSON.stringify(FULL)));
  assert.equal(p.workEmail, "testa.personne@invented-works.test");
  assert.deepEqual(p.personalEmails, ["tp.home@invented-mail.test", "tp.other@invented-mail.test"]);
  assert.equal(p.recommendedPersonalEmail, "tp.home@invented-mail.test");
  assert.deepEqual(p.emails, [
    { address: "testa.personne@invented-works.test", type: "professional" },
    { address: "tp.home@invented-mail.test", type: "personal" }
  ]);
  assert.deepEqual(p.phoneNumbers, ["+44 7700 900006", "+44 7700 900012"]);
  assert.equal(p.mobilePhone, "+44 7700 900006");
  assert.deepEqual(p.profiles, [
    { network: "github", url: "https://github.com/testa-inv" },
    { network: "twitter", url: "https://twitter.com/testa_inv" }
  ]);
  assert.equal(p.firstName, "Testa");
  assert.equal(p.lastName, "Personne");
  assert.equal(p.gender, "female");
  assert.equal(p.birthYear, 1979);
  assert.equal(p.birthDate, "1979-03-14");
  assert.deepEqual(p.interests, ["sailing", "chess"]);
  assert.deepEqual(p.place, {
    name: "Ghent, East Flanders, Belgium",
    locality: "Ghent",
    region: "East Flanders",
    country: "Belgium",
    continent: "Europe",
    geo: "51.05,3.71",
    names: ["Ghent, East Flanders, Belgium", "Brussels, Belgium"]
  });
  assert.equal(p.jobLastVerified, "2026-11-02");
  assert.equal(p.companyWebsite, "invented-works.test");
  assert.equal(p.companyLinkedin, "https://linkedin.com/company/invented-works");
  assert.equal(p.companyFounded, 1998);
  assert.equal(p.companyAddress, "1 invented street, floor 2, 9000 Ghent, East Flanders, Belgium");
});

const NAMED = [
  "workEmail",
  "personalEmails",
  "recommendedPersonalEmail",
  "emails",
  "phoneNumbers",
  "mobilePhone",
  "profiles",
  "firstName",
  "lastName",
  "gender",
  "birthYear",
  "birthDate",
  "interests",
  "place",
  "jobLastVerified",
  "companyWebsite",
  "companyLinkedin",
  "companyFounded",
  "companyAddress"
];
for (const [label, rec] of [
  ["an empty record", {}],
  ["a record where the plan withholds each field (true)", Object.fromEntries(FIELDS.map(k => [k, true]))],
  ["a record of nulls", Object.fromEntries(FIELDS.map(k => [k, null]))]
]) {
  test(`P2 ${label}: every named field is null or an empty list, never a made-up text`, () => {
    const p = mapPerson(rec);
    const bad = [];
    for (const k of NAMED) {
      assert.ok(Object.hasOwn(p, k), `the person has ${k}`);
      const v = p[k];
      if (k === "place") {
        for (const [pk, pv] of Object.entries(v || {}))
          if (!(pv === null || (Array.isArray(pv) && pv.length === 0))) bad.push(`place.${pk}=${JSON.stringify(pv)}`);
        continue;
      }
      if (!(v === null || (Array.isArray(v) && v.length === 0))) bad.push(`${k}=${JSON.stringify(v)}`);
    }
    assert.deepEqual(bad, []);
  });
}

/** Puts the keys of the paid search back as they were. @param {{ live?: string, key?: string, L?: string, K?: string }} saved */
function restoreKeys(saved) {
  /** @type {[string, string | undefined][]} */
  const was = [
    ["APP_PDL_LIVE_FILE", saved.live],
    ["APP_PDL_KEY_FILE", saved.key],
    ["APP_PDL_LIVE", saved.L],
    ["APP_PDL_KEY", saved.K]
  ];
  for (const [k, v] of was) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}
async function driveRoute(answer, status = 200) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "app-pdl-r2-"));
  const realFetch = globalThis.fetch;
  const logs = [];
  const keep = {};
  for (const k of ["log", "error", "warn", "info"]) {
    keep[k] = console[k];
    console[k] = (...a) => logs.push(a.map(String).join(" "));
  }
  const saved = {
    live: process.env.APP_PDL_LIVE_FILE,
    key: process.env.APP_PDL_KEY_FILE,
    L: process.env.APP_PDL_LIVE,
    K: process.env.APP_PDL_KEY
  };
  try {
    writeFileSync(path.join(dir, "pdl.live"), "");
    writeFileSync(path.join(dir, "pdl.key"), "invented-key");
    process.env.APP_PDL_LIVE_FILE = path.join(dir, "pdl.live");
    process.env.APP_PDL_KEY_FILE = path.join(dir, "pdl.key");
    delete process.env.APP_PDL_LIVE;
    delete process.env.APP_PDL_KEY;
    globalThis.fetch = async () => new Response(JSON.stringify(answer), { status });
    const ctx = {
      req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u1" } },
      res: {},
      requestId: "r2",
      twin: false,
      params: {},
      query: new URLSearchParams(),
      readJson: async () => ({ criteria: { titles: ["contract manager"] }, size: 50 }),
      json: () => {},
      fail: (c, m, f = null) => {
        throw new ApiError(c, m, f);
      }
    };
    let out = null,
      err = null;
    try {
      out = await routes[0].handler(ctx);
    } catch (e) {
      err = e;
    }
    return { out, err, logs };
  } finally {
    globalThis.fetch = realFetch;
    for (const k of Object.keys(keep)) console[k] = keep[k];
    restoreKeys(saved);
    rmSync(dir, { recursive: true, force: true });
  }
}

/* P7 changed: it was "still at most 5 people". */

/* Invented values only. */
const { buildQuery: bq5, FIELD_MAP } = await import(pathToFileURL(path.join(here, "people-search.mjs")).href);
const LEGACY_QUERY = {
  "bool": {
    "must": [
      { "bool": { "should": [{ "match_phrase": { "job_title": "contract manager" } }] } },
      {
        "bool": {
          "should": [
            { "match": { "location_name": "belgium" } },
            { "match": { "location_locality": "belgium" } },
            { "match": { "location_region": "belgium" } },
            { "match": { "location_country": "belgium" } }
          ]
        }
      },
      { "range": { "inferred_years_experience": { "gte": 5 } } },
      { "bool": { "should": [{ "match": { "job_company_name": "Invented Works" } }] } }
    ],
    "should": [
      { "term": { "skills": "fidic" } },
      { "match": { "job_title": "claims" } },
      { "match": { "summary": "claims" } },
      { "term": { "languages.name": "dutch" } },
      { "match": { "industry": "Rail" } }
    ]
  }
};
const LEGACY = {
  titles: ["Contract manager"],
  skills: ["FIDIC"],
  locations: ["Belgium"],
  companies: ["Invented Works"],
  languages: ["Dutch"],
  industries: ["Rail"],
  keywords: ["claims"],
  yearsMin: 5
};
const ALL = {
  titles: { inc: ["Contract manager"], exc: ["Account manager"] },
  loc: { inc: ["Belgium"], exc: ["Wallonia"] },
  skills: { inc: ["FIDIC"], exc: ["Sales"] },
  comp: { inc: ["Invented Works"], exc: ["Invented Client"] },
  years: { inc: ["5 to 15 years"], range: [5, 15] },
  ind: { inc: ["Rail"], exc: ["Retail"] },
  key: { inc: ["claims"] },
  level: { inc: ["Senior", "Manager"], exc: ["Entry"] },
  func: { inc: ["Legal"], exc: ["Finance"] },
  yrsco: { range: [2, 6] },
  yrspos: { range: [1, 3] },
  lang: { inc: ["Dutch"], exc: ["German"] },
  plang: { inc: ["English"] },
  emp: { inc: ["Contract"] },
  work: { inc: ["Hybrid"] },
  zip: { inc: ["9000 Ghent"] },
  pastco: { inc: ["Invented Rail"], exc: ["Invented Bank"] },
  csize: { inc: ["51 to 200", "10,001 or more"], exc: ["1 to 10"] },
  ctype: { inc: ["Privately held"] },
  school: { inc: ["Invented University"], exc: ["Invented College"] },
  degree: { inc: ["Master"] },
  field: { inc: ["Civil engineering"], exc: ["Law"] },
  grad: { range: [2005, 2015] },
  spot: { inc: ["Open to work"] },
  net: { inc: ["2nd connections"] },
  ract: { inc: ["Has notes"] },
  seen: { inc: ["In the last 30 days"] },
  rules: { exc: ["Works at the client"] }
};
const flat = q => JSON.stringify(q);
const mustNot = q => JSON.stringify((q.bool && q.bool.must_not) || []);
const mustOf = q => JSON.stringify((q.bool && q.bool.must) || []);

test("V1 the old body keys still build the same vendor query as before", () => {
  assert.deepEqual(bq5({ ...LEGACY }), LEGACY_QUERY);
});

test("V2 each searchable field reaches its vendor field", () => {
  assert.ok(FIELD_MAP && typeof FIELD_MAP === "object", "the route names its field map");
  const q = flat(bq5({ ...LEGACY, fields: ALL }));
  for (const [label, needle] of [
    ["job titles", '{"match_phrase":{"job_title.text":"contract manager"}}'],
    ["places", '"location_country"'],
    ["post codes", '"location_postal_code"'],
    ["companies", '"job_company_name"'],
    ["past companies", '"experience.company.name"'],
    ["schools", '"education.school.name"'],
    ["degrees", '"education.degrees"'],
    ["fields of study", '"education.majors"'],
    ["industries", '"industry"'],
    ["seniority", '"job_title_levels"'],
    ["function", '"job_title_role"'],
    ["languages", '"languages.name"'],
    ["skills", '"skills"'],
    ["years of experience", '"inferred_years_experience"'],
    ["years in current company", '"job_start_date"'],
    ["company size", '"job_company_size"']
  ])
    assert.ok(q.includes(needle), `${label}: ${needle} is in the query`);
  assert.ok(
    q.includes('"invented university"') &&
      q.includes('"*civil engineering*"') &&
      q.includes('"invented rail"') &&
      q.includes('"51-200"') &&
      q.includes('"10001+"') &&
      q.includes('"senior"') &&
      q.includes('"legal"'),
    q
  );
});

test("V3 a left-out value excludes: place, company, title, industry and the others go to must_not", () => {
  const q = bq5({ ...LEGACY, fields: ALL }),
    mn = mustNot(q);
  for (const v of [
    '"account manager"',
    '"wallonia"',
    '"invented client"',
    '"retail"',
    '"sales"',
    '"entry"',
    '"finance"',
    '"german"',
    '"invented bank"',
    '"1-10"',
    '"invented college"',
    '"law"'
  ])
    assert.ok(mn.includes(v), `${v} is in must_not: ${mn}`);
  assert.ok(
    !mustOf(q).includes('"wallonia"') && !mustOf(q).includes('"account manager"'),
    "a left-out value is never a must"
  );
});

test("V3 a range sends both ends: years of experience and years in the current company", () => {
  const q = flat(bq5({ ...LEGACY, fields: ALL }));
  assert.ok(q.includes('{"range":{"inferred_years_experience":{"gte":5,"lte":15}}}'), q);
  assert.ok(q.includes('{"range":{"job_start_date":{"gte":"now-6y/d","lte":"now-2y/d"}}}'), q);
  const open = flat(
    bq5({ ...LEGACY, yearsMin: null, fields: { titles: { inc: ["Contract manager"] }, years: { range: [8, null] } } })
  );
  assert.ok(
    open.includes('{"range":{"inferred_years_experience":{"gte":8}}}'),
    "an open top end sends the low end only: " + open
  );
});

const vm = (await import("node:vm")).default;
const { readFileSync } = await import("node:fs");
const R6 = await import(pathToFileURL(path.join(here, "people-search.mjs")).href);
const LISTS = (() => {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(here, "../../../../public/app/ui/lists.js"), "utf8"), ctx);
  return ctx.window.O01LISTS;
})();
const appValues = id =>
  Array.from(LISTS[id].values, x => String(x.v)); /* a plain array of this realm (lists.js runs in a vm) */
const termsIn = q => {
  /** @type {{ [field: string]: string[] }} */
  const out = { job_title_levels: [], job_title_role: [], job_title_sub_role: [], job_company_size: [], industry: [] };
  JSON.stringify(q, (k, v) => {
    if (v && typeof v === "object" && !Array.isArray(v))
      for (const f of Object.keys(out)) {
        if (v.terms && Array.isArray(v.terms[f])) out[f].push(...v.terms[f]);
        if (v.term && typeof v.term[f] === "string") out[f].push(v.term[f]);
        if (v.match && typeof v.match[f] === "string") out[f].push(v.match[f]);
      }
    return v;
  });
  return out;
};
const BASE6 = {
  titles: ["Contract manager"],
  skills: [],
  locations: [],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null
};

test("W1 each of the app's 10 seniority values is sent as the vendor's own level", () => {
  const want = {
    Unpaid: "unpaid",
    Training: "training",
    "Entry-level": "entry",
    Senior: "senior",
    Manager: "manager",
    Director: "director",
    "Vice President (VP)": "vp",
    "Chief X Officer (CxO)": "cxo",
    Partner: "partner",
    Owner: "owner"
  };
  assert.deepEqual(
    appValues("level").sort(),
    Object.keys(want).sort(),
    "the app's seniority list is the one this test knows"
  );
  for (const [app, vendor] of Object.entries(want)) {
    assert.deepEqual(
      termsIn(R6.buildQuery({ ...BASE6, fields: { level: { inc: [app] } } })).job_title_levels,
      [vendor],
      app
    );
    assert.deepEqual(
      termsIn(R6.buildQuery({ ...BASE6, fields: { level: { exc: [app] } } }).bool.must_not || []).job_title_levels,
      [vendor],
      app + " left out"
    );
  }
});

test("W2 a function with a clear vendor role or subrole is sent as it; one without is not sent and is named with its value", () => {
  const q = R6.buildQuery({
      ...BASE6,
      fields: { func: { inc: ["Legal", "Project Management", "General Business"], exc: ["Other"] } }
    }),
    t = termsIn(q);
  assert.deepEqual(t.job_title_role, ["legal"]);
  assert.deepEqual(t.job_title_sub_role, ["project_management"]);
  assert.ok(
    !JSON.stringify(q).toLowerCase().includes("general business") &&
      !JSON.stringify(q).toLowerCase().includes('"other"'),
    JSON.stringify(q)
  );
  const ns = R6.notSearchedOf({ func: { inc: ["Legal", "General Business"], exc: ["Other"] } });
  assert.deepEqual(ns, [{ id: "func", label: "Function", values: ["General Business", "Other"] }]);
});

test("W3 company size and industry: a value with no vendor equivalent is neither a filter nor a left-out value, and is named", () => {
  const q = R6.buildQuery({
    ...BASE6,
    fields: {
      csize: { inc: ["Self-employed", "10,001+ employees"], exc: ["1-10 employees"] },
      ind: { inc: ["Construction", "Holding Companies"], exc: ["Bars, Taverns, and Nightclubs", "Utilities"] }
    }
  });
  const t = termsIn(q),
    s = JSON.stringify(q).toLowerCase();
  assert.deepEqual(t.job_company_size.sort(), ["1-10", "10001+"]);
  assert.ok(!s.includes("self-employed") && !s.includes("holding companies") && !s.includes("bars, taverns"), s);
  assert.ok(t.industry.includes("construction") && t.industry.includes("utilities"), JSON.stringify(t.industry));
  const ns = R6.notSearchedOf({
    csize: { inc: ["Self-employed"] },
    ind: { inc: ["Construction", "Holding Companies"], exc: ["Bars, Taverns, and Nightclubs"] }
  });
  assert.deepEqual(ns, [
    { id: "csize", label: "Company sizes", values: ["Self-employed"] },
    { id: "ind", label: "Industries", values: ["Holding Companies", "Bars, Taverns, and Nightclubs"] }
  ]);
});

test("W4 every app list value has a vendor value or a not-searched decision, in one table", () => {
  assert.ok(R6.LIST_MAP && R6.VENDOR_VALUES, "the route has LIST_MAP and VENDOR_VALUES");
  const missing = [];
  for (const id of ["level", "func", "csize", "ind"])
    for (const v of appValues(id)) if (!Object.hasOwn(R6.LIST_MAP[id] || {}, v)) missing.push(`${id}: ${v}`);
  assert.deepEqual(missing, []);
});

test("W4 never a value the vendor does not list: every value sent for an app list value is in the vendor's canonical list", () => {
  assert.ok(R6.LIST_MAP && R6.VENDOR_VALUES, "the route has LIST_MAP and VENDOR_VALUES");
  const V = R6.VENDOR_VALUES,
    bad = [];
  for (const id of ["level", "func", "csize", "ind"])
    for (const v of appValues(id)) {
      const t = termsIn(R6.buildQuery({ ...BASE6, fields: { [id]: { inc: [v], exc: [v] } } }));
      for (const x of t.job_title_levels) if (!V.level.includes(x)) bad.push(`${v} -> level ${x}`);
      for (const x of t.job_title_role) if (!V.role.includes(x)) bad.push(`${v} -> role ${x}`);
      for (const x of t.job_title_sub_role) if (!V.subrole.includes(x)) bad.push(`${v} -> subrole ${x}`);
      for (const x of t.job_company_size) if (!V.size.includes(x)) bad.push(`${v} -> size ${x}`);
      if (id === "ind") for (const x of t.industry) if (!V.industry.includes(x)) bad.push(`${v} -> industry ${x}`);
    }
  assert.deepEqual(bad, []);
});

test("X2 seniority filters on the vendor's level alone, never as a ranking clause; a left-out seniority is in must_not", () => {
  const q = R6.buildQuery({ ...BASE6, fields: { level: { inc: ["Senior"], exc: ["Director"] } } });
  const must = q.bool.must || [],
    clause = must.find(c => JSON.stringify(c).includes("job_title_levels"));
  assert.deepEqual(clause, { terms: { job_title_levels: ["senior"] } });
  assert.ok(
    !JSON.stringify(q.bool.should || []).includes("job_title_levels") &&
      !JSON.stringify(q).includes('"job_title":"senior"'),
    "no ranking clause and no title word"
  );
  assert.ok(
    JSON.stringify(q.bool.must_not || []).includes('"job_title_levels":["director"]'),
    "a left-out level excludes"
  );
});

const B7 = {
  titles: ["Software engineer"],
  skills: [],
  locations: ["Belgium"],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null
};
const mustJ = q => JSON.stringify(q.bool.must || []);
test("X1 with fields, skills, spoken languages, keywords and industries filter: one clause per field, its values as alternatives", () => {
  const q = R6.buildQuery({
    ...B7,
    fields: {
      skills: { inc: ["Python", "Go"] },
      lang: { inc: ["Dutch", "French"] },
      key: { inc: ["kubernetes", "terraform"] },
      ind: { inc: ["Utilities", "Construction"] }
    }
  });
  const must = q.bool.must;
  assert.deepEqual(
    must.find(c => JSON.stringify(c).includes('"skills"')),
    { bool: { should: [{ term: { skills: "python" } }, { term: { skills: "go" } }] } }
  );
  assert.deepEqual(
    must.find(c => JSON.stringify(c).includes('"languages.name"')),
    { bool: { should: [{ term: { "languages.name": "dutch" } }, { term: { "languages.name": "french" } }] } }
  );
  /* search-groups: a keyword is looked for in the five fields of KEY_FIELDS, as a phrase (was: match on job_title and summary) */
  const kf = ["job_title.text", "summary", "skills", "experience.title.name.text", "experience.summary"];
  assert.deepEqual(
    must.find(c => JSON.stringify(c).includes('"summary"')),
    { bool: { should: ["kubernetes", "terraform"].flatMap(w => kf.map(f => ({ match_phrase: { [f]: w } }))) } }
  );
  assert.deepEqual(
    must.find(c => JSON.stringify(c).includes('"industry"')),
    { bool: { should: [{ term: { industry: "utilities" } }, { term: { industry: "construction" } }] } }
  );
  assert.equal(
    (q.bool.should || []).length,
    0,
    "nothing is left as a ranking clause: " + JSON.stringify(q.bool.should)
  );
});
test("X1 a single value is still a filter, and the old keys' values join their field's filter when fields are present", () => {
  const q = R6.buildQuery({
    ...B7,
    skills: ["Python"],
    languages: ["Dutch"],
    keywords: ["kubernetes"],
    industries: ["Utilities"],
    fields: {}
  });
  const m = mustJ(q);
  for (const needle of [
    '"skills":"python"',
    '"languages.name":"dutch"',
    '"summary":"kubernetes"',
    '"industry":"utilities"'
  ])
    assert.ok(m.includes(needle), needle + " is a filter: " + m);
  assert.equal((q.bool.should || []).length, 0);
});
test("X3 one table says which fields filter; a field switched off is not sent at all and is named in notSearched", () => {
  assert.deepEqual(R6.FILTERS, { skills: true, lang: true, key: true, ind: true, level: true });
  const keep = { ...R6.FILTERS };
  try {
    R6.FILTERS.skills = false;
    R6.FILTERS.level = false;
    const fields = {
      skills: { inc: ["Python"], exc: ["Cobol"] },
      level: { inc: ["Senior"] },
      lang: { inc: ["Dutch"] }
    };
    const q = JSON.stringify(R6.buildQuery({ ...B7, skills: ["Rust"], fields }));
    assert.ok(
      !q.includes('"skills"') && !q.includes("job_title_levels") && !q.includes('"job_title":"senior"'),
      "a switched-off field is not sent, not even as ranking or exclusion: " + q
    );
    assert.ok(q.includes('"languages.name":"dutch"'));
    const ns = R6.notSearchedOf(fields, { ...B7, skills: ["Rust"] });
    assert.deepEqual(
      ns
        .filter(x => x.id === "skills" || x.id === "level")
        .map(x => x.id)
        .sort(),
      ["level", "skills"]
    );
  } finally {
    Object.assign(R6.FILTERS, keep);
  }
});
test("X4 a request without fields builds exactly the query of round 6 (ranking clauses stay as they were)", () => {
  const q = R6.buildQuery({
    ...B7,
    skills: ["Python"],
    languages: ["Dutch"],
    keywords: ["kubernetes"],
    industries: ["Utilities"]
  });
  assert.deepEqual(q, {
    bool: {
      must: [
        { bool: { should: [{ match_phrase: { job_title: "software engineer" } }] } },
        {
          bool: {
            should: ["location_name", "location_locality", "location_region", "location_country"].map(f => ({
              match: { [f]: "belgium" }
            }))
          }
        }
      ],
      should: [
        { term: { skills: "python" } },
        { match: { job_title: "kubernetes" } },
        { match: { summary: "kubernetes" } },
        { term: { "languages.name": "dutch" } },
        { match: { industry: "Utilities" } }
      ]
    }
  });
});
test("X5 a value in an old key and in fields gives one clause, not two", () => {
  const q = JSON.stringify(
    R6.buildQuery({
      ...B7,
      skills: ["Python"],
      languages: ["Dutch"],
      keywords: ["kubernetes"],
      industries: ["Utilities"],
      titles: ["Software engineer"],
      fields: {
        skills: { inc: ["python"] },
        lang: { inc: ["Dutch"] },
        key: { inc: ["Kubernetes"] },
        ind: { inc: ["Utilities"] },
        titles: { inc: ["Software Engineer"] }
      }
    })
  );
  const count = needle => q.split(needle).length - 1;
  assert.equal(count('"skills":"python"'), 1, q);
  assert.equal(count('"languages.name":"dutch"'), 1, q);
  assert.equal(count('"summary":"kubernetes"'), 1, q);
  assert.equal(count('"industry":"utilities"'), 1, q);
  assert.equal(count('"job_title.text":"software engineer"'), 1, q);
});

const B8 = {
  titles: [],
  skills: [],
  locations: ["Belgium"],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null
};
const wildIn = q => {
  const out = [];
  JSON.stringify(q, (k, v) => {
    if (v && typeof v === "object" && v.wildcard)
      for (const [f, x] of Object.entries(v.wildcard)) out.push([f, typeof x === "string" ? x : x && x.value]);
    return v;
  });
  return out;
};
test("Y1 (rewritten in round 9 by Z1) with fields, each included title form is a phrase on job_title.text, the forms as alternatives", () => {
  const q = R6.buildQuery({ ...B8, fields: { titles: { inc: ["Software Engineer", "Senior Software Engineer"] } } });
  const clause = q.bool.must.find(c => JSON.stringify(c).includes("job_title.text"));
  assert.deepEqual(clause, {
    bool: {
      should: [
        { match_phrase: { "job_title.text": "software engineer" } },
        { match_phrase: { "job_title.text": "senior software engineer" } }
      ]
    }
  });
});
test("Y2 (rewritten in round 9 by Z1) a left-out title is a phrase on job_title.text in must_not", () => {
  const q = R6.buildQuery({ ...B8, fields: { titles: { inc: ["Software Engineer"], exc: ["Test Engineer"] } } });
  assert.ok(
    (q.bool.must_not || []).some(c => c.match_phrase && c.match_phrase["job_title.text"] === "test engineer"),
    JSON.stringify(q.bool.must_not)
  );
});
test("Y3 (adjusted in round 9 by Z3 and Z5) a typed field of study is a wildcard on education.majors; schools stay as they were", () => {
  const q = R6.buildQuery({
    ...B8,
    titles: ["Engineer"],
    fields: {
      field: { inc: ["Robot welding"] },
      school: { inc: ["Invented University"] },
      comp: { inc: ["Invented Works"] }
    }
  });
  assert.ok(
    JSON.stringify(q.bool.must).includes('{"wildcard":{"education.majors":"*robot welding*"}}'),
    JSON.stringify(q.bool.must)
  );
  assert.ok(JSON.stringify(q.bool.must).includes('{"match":{"education.school.name":"invented university"}}'));
});
test("Y4 seniority filters on the vendor's level alone: no title word clause", () => {
  const q = R6.buildQuery({
    ...B8,
    titles: ["Software engineer"],
    fields: { level: { inc: ["Senior", "Vice President (VP)"] } }
  });
  assert.ok(
    q.bool.must.some(c => JSON.stringify(c) === '{"terms":{"job_title_levels":["senior","vp"]}}'),
    JSON.stringify(q.bool.must)
  );
  assert.ok(
    !JSON.stringify(q).includes('"job_title":"senior"') &&
      !JSON.stringify(q).includes("vice president") &&
      !JSON.stringify(q).includes("*senior*"),
    JSON.stringify(q)
  );
  assert.equal(R6.LEVEL_WORDS, undefined, "LEVEL_WORDS is gone");
});
test("Y5 (rewritten in round 9 by Z6) left-out and included titles use no wildcard; typed fields of study share the 20 terms", () => {
  const studies = Array.from({ length: 21 }, (_, i) => `Invented study ${String.fromCharCode(97 + i)}z`);
  const c = {
    ...B8,
    fields: { titles: { inc: ["Invented role"], exc: ["Left role one", "Left role two"] }, field: { inc: studies } }
  };
  const q = R6.buildQuery(c),
    w = wildIn(q);
  assert.equal(w.length, 20);
  assert.ok(w.every(([f]) => f === "education.majors"));
  assert.deepEqual(R6.exactOnlyOf(c), [{ field: "field", value: studies[20] }]);
  assert.ok(
    JSON.stringify(q.bool.must).includes('{"match":{"education.majors":"' + studies[20].toLowerCase() + '"}}'),
    "over the limit: sent exact"
  );
});
test("Y5 (rewritten in round 9 by Z6) a request that would carry 21 wildcard terms is held to 20", () => {
  const studies = Array.from({ length: 21 }, (_, i) => `Invented subject ${String.fromCharCode(97 + i)}q`);
  const c = { ...B8, titles: ["Engineer"], fields: { field: { inc: studies } } };
  assert.equal(wildIn(R6.buildQuery(c)).length, 20);
  assert.deepEqual(R6.exactOnlyOf(c), [{ field: "field", value: studies[20] }]);
});
test("Y6 (adjusted in round 9 by Z1) a wildcard value is lower case and holds no typed star or question mark; a title is a clean phrase", () => {
  const q = R6.buildQuery({
    ...B8,
    fields: { titles: { inc: ["*Eng?ineer*"], exc: ["?"] }, field: { inc: ["Civ*il"] } }
  });
  assert.deepEqual(wildIn(q), [["education.majors", "*civil*"]]);
  assert.ok(
    JSON.stringify(q.bool.must).includes('{"match_phrase":{"job_title.text":"engineer"}}'),
    JSON.stringify(q.bool.must)
  );
  assert.ok(
    !JSON.stringify(q).includes("*") || JSON.stringify(q).includes('"*civil*"'),
    "no star but the wildcard's own"
  );
});
test("Y7 a request without fields builds the old title query (match_phrase), with no wildcard", () => {
  const q = R6.buildQuery({ ...B8, titles: ["Software Engineers"] });
  assert.deepEqual(q.bool.must[0], {
    bool: {
      should: [
        { match_phrase: { job_title: "software engineers" } },
        { match_phrase: { job_title: "software engineer" } }
      ]
    }
  });
  assert.equal(wildIn(q).length, 0);
});

const B9 = {
  titles: [],
  skills: [],
  locations: ["Belgium"],
  companies: [],
  languages: [],
  industries: [],
  keywords: [],
  yearsMin: null
};
const STUDY = JSON.parse(readFileSync(path.join(here, "study-categories.json"), "utf8"));
const DEGREE = JSON.parse(readFileSync(path.join(here, "degree-levels.json"), "utf8"));
test("Z1 with fields, each title form is a phrase on job_title.text, the forms as alternatives; a left-out title is the same in must_not; no title wildcard", () => {
  const q = R6.buildQuery({
    ...B9,
    fields: { titles: { inc: ["Software Engineer", "Contract Managers"], exc: ["Test Engineer"] } }
  });
  const clause = q.bool.must.find(c => JSON.stringify(c).includes("job_title.text"));
  assert.deepEqual(clause, {
    bool: {
      should: [
        { match_phrase: { "job_title.text": "software engineer" } },
        { match_phrase: { "job_title.text": "contract managers" } },
        { match_phrase: { "job_title.text": "contract manager" } }
      ]
    }
  });
  assert.ok(
    (q.bool.must_not || []).some(c => c.match_phrase && c.match_phrase["job_title.text"] === "test engineer"),
    JSON.stringify(q.bool.must_not)
  );
  assert.ok(!JSON.stringify(q).includes('"wildcard"'), "no wildcard for titles");
});
test("Z4 a degree that names a level (or Bachelor's degree, Master's degree, PhD) is a terms clause on its values; other text as before", () => {
  for (const [typed, level] of [
    ["Bachelor", "Bachelor"],
    ["master's degree", "Master"],
    ["PhD", "Doctorate"],
    ["Associate", "Associate"],
    ["Bachelor's degree", "Bachelor"],
    ["doctorate", "Doctorate"],
    ["Master", "Master"]
  ]) {
    const q = R6.buildQuery({ ...B9, titles: ["Engineer"], fields: { degree: { inc: [typed] } } });
    assert.ok(
      JSON.stringify(q.bool.must).includes(JSON.stringify({ terms: { "education.degrees": DEGREE.levels[level] } })),
      `${typed} -> ${level}`
    );
  }
  const o = R6.buildQuery({ ...B9, titles: ["Engineer"], fields: { degree: { inc: ["Invented diploma"] } } });
  assert.ok(
    JSON.stringify(o.bool.must).includes('{"match":{"education.degrees":"invented diploma"}}'),
    JSON.stringify(o.bool.must)
  );
});
test("Z6 the 20 wildcard terms count fields of study only; titles never use them", () => {
  const titles = Array.from({ length: 25 }, (_, i) => `Invented role ${String.fromCharCode(97 + i)}x`),
    studies = Array.from({ length: 22 }, (_, i) => `Invented study ${String.fromCharCode(97 + i)}y`);
  const c = { ...B9, fields: { titles: { inc: titles }, field: { inc: studies } } };
  const w = wildIn(R6.buildQuery(c));
  assert.equal(w.length, 20);
  assert.ok(w.every(([f]) => f === "education.majors"));
  assert.deepEqual(R6.exactOnlyOf(c), [
    { field: "field", value: studies[20] },
    { field: "field", value: studies[21] }
  ]);
});
test("Z7 a request without fields builds exactly the old query (titles, companies, no rules of round 9)", () => {
  const q = R6.buildQuery({ ...B9, titles: ["Software Engineers"], companies: ["Invented Works"] });
  assert.deepEqual(q, {
    bool: {
      must: [
        {
          bool: {
            should: [
              { match_phrase: { job_title: "software engineers" } },
              { match_phrase: { job_title: "software engineer" } }
            ]
          }
        },
        {
          bool: {
            should: ["location_name", "location_locality", "location_region", "location_country"].map(f => ({
              match: { [f]: "belgium" }
            }))
          }
        },
        { bool: { should: [{ match: { job_company_name: "Invented Works" } }] } }
      ]
    }
  });
});
test("Z4 the degree levels are read from degree-levels.json at run time; no degree value is copied into the route", () => {
  assert.deepEqual(R6.degreeLevels(), JSON.parse(readFileSync(path.join(here, "degree-levels.json"), "utf8")).levels);
  const src = readFileSync(path.join(here, "people-search.mjs"), "utf8");
  for (const v of Object.values(DEGREE.levels).flat().slice(0, 40))
    assert.ok(!src.includes(JSON.stringify(v)), "the route source holds no degree value: " + v);
});
test("Z2 out (round 9 final): seniority is the vendor's level alone for every level, Senior and Entry-level included", () => {
  assert.equal(R6.SENIORITY_RULES, undefined);
  assert.equal(R6.SENIOR_MIN_YEARS, undefined);
  assert.equal(R6.ENTRY_MAX_YEARS, undefined);
  const q = R6.buildQuery({
    ...B9,
    titles: ["Engineer"],
    fields: { level: { inc: ["Senior", "Entry-level", "Director"], exc: ["Owner"] } }
  });
  const m = JSON.stringify(q.bool.must);
  assert.ok(
    m.includes('{"terms":{"job_title_levels":["senior","entry","director"]}}') &&
      !m.includes('"exists"') &&
      !m.includes("inferred_years_experience"),
    m
  );
  assert.ok(JSON.stringify(q.bool.must_not).includes('{"terms":{"job_title_levels":["owner"]}}'));
});

test("Z3 a field of study that names a category (any case) is a terms clause on its values; other text stays a wildcard; every category has values", () => {
  for (const [name, vals] of Object.entries(STUDY.categories))
    assert.ok(Array.isArray(vals) && vals.length > 0, `category ${name} has values`);
  const q = R6.buildQuery({
    ...B9,
    titles: ["Engineer"],
    fields: { field: { inc: ["engineering", "Robot welding"] } }
  });
  const m = JSON.stringify(q.bool.must);
  assert.ok(
    m.includes(JSON.stringify({ terms: { "education.majors": STUDY.categories.Engineering } })),
    "the Engineering category goes out as its values"
  );
  assert.ok(m.includes('{"wildcard":{"education.majors":"*robot welding*"}}'), m);
});

test("Z5 a company or past company is its exact name or the name followed by more words, lower case; left-out names the same in must_not", () => {
  const q = R6.buildQuery({
    ...B9,
    titles: ["Engineer"],
    fields: { comp: { inc: ["Invented Works"], exc: ["Invented Client"] }, pastco: { inc: ["Invented Rail"] } }
  });
  const m = q.bool.must,
    mn = q.bool.must_not || [];
  assert.ok(
    m.some(
      c =>
        JSON.stringify(c) ===
        JSON.stringify({
          bool: {
            should: [
              { term: { job_company_name: "invented works" } },
              { prefix: { job_company_name: "invented works " } }
            ]
          }
        })
    ),
    JSON.stringify(m)
  );
  assert.ok(
    m.some(
      c =>
        JSON.stringify(c) ===
        JSON.stringify({
          bool: {
            should: [
              { term: { "experience.company.name": "invented rail" } },
              { prefix: { "experience.company.name": "invented rail " } }
            ]
          }
        })
    ),
    JSON.stringify(m)
  );
  assert.ok(
    mn.some(c => JSON.stringify(c) === '{"term":{"job_company_name":"invented client"}}') &&
      mn.some(c => JSON.stringify(c) === '{"prefix":{"job_company_name":"invented client "}}'),
    JSON.stringify(mn)
  );
});
test("Z3 the study categories are read from study-categories.json; no study value is copied into the route", () => {
  assert.deepEqual(R6.STUDY_CATEGORIES, STUDY.categories);
  const src = readFileSync(path.join(here, "people-search.mjs"), "utf8");
  /* a copy is a run of a category's values; a single word may also be a vendor industry (for example "telecommunications" in VENDOR_VALUES) */
  for (const [name, vals] of Object.entries(STUDY.categories))
    if (vals.length >= 2)
      assert.ok(
        !src.includes(JSON.stringify(vals.slice(0, 2)).slice(1, -1)),
        "the route source holds no copy of category " + name
      );
});

/* ---------------- Widen: one more search of at most 5 people for ONE value, or for people similar to one profile ----------------
   Request: the body of today plus widen: { kind, value, profile? } and exclude: [service ids]. Answer: today's answer plus widen: { kind, value },
   and widenSupported: true on every answer of a request with fields. Invented values only; the vendor is faked, nothing is billed. */
async function driveWiden(
  body,
  { answer = { status: 200, total: 0, data: [] }, status = 200, live = true, key = "invented-key" } = {}
) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "app-pdl-wd-"));
  const realFetch = globalThis.fetch;
  const logs = [];
  const sent = [];
  const keep = {};
  for (const k of ["log", "error", "warn", "info"]) {
    keep[k] = console[k];
    console[k] = (...a) => logs.push(a.map(String).join(" "));
  }
  const saved = {
    live: process.env.APP_PDL_LIVE_FILE,
    key: process.env.APP_PDL_KEY_FILE,
    L: process.env.APP_PDL_LIVE,
    K: process.env.APP_PDL_KEY
  };
  try {
    if (live) writeFileSync(path.join(dir, "pdl.live"), "");
    if (key) writeFileSync(path.join(dir, "pdl.key"), key);
    process.env.APP_PDL_LIVE_FILE = path.join(dir, "pdl.live");
    process.env.APP_PDL_KEY_FILE = path.join(dir, "pdl.key");
    delete process.env.APP_PDL_LIVE;
    delete process.env.APP_PDL_KEY;
    globalThis.fetch = async (/** @type {string | URL | Request} */ u, /** @type {RequestInit | undefined} */ init) => {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(answer), { status });
    };
    const ctx = {
      req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u1" } },
      res: {},
      requestId: "wd",
      twin: false,
      params: {},
      query: new URLSearchParams(),
      readJson: async () => JSON.parse(JSON.stringify(body)),
      json: () => {},
      fail: (c, m, f = null) => {
        throw new ApiError(c, m, f);
      }
    };
    let out = null,
      err = null;
    try {
      out = await routes[0].handler(ctx);
    } catch (e) {
      err = e;
    }
    return { out, err, logs, sent };
  } finally {
    globalThis.fetch = realFetch;
    for (const k of Object.keys(keep)) console[k] = keep[k];
    restoreKeys(saved);
    rmSync(dir, { recursive: true, force: true });
  }
}
/* A search of the screen: titles, companies, places, a postal code, schools, industries, seniority, a left-out company. */
const WCRIT = {
  titles: ["Contract manager"],
  companies: ["Old Invented Co"],
  locations: ["Belgium"],
  industries: ["Rail"],
  fields: {
    titles: { inc: ["Contract manager"] },
    comp: { inc: ["Invented Works", "Other Invented Co"], exc: ["Invented Client"] },
    loc: { inc: ["Belgium"] },
    zip: { inc: ["9000 Ghent"] },
    ind: { inc: ["Restaurants"] },
    level: { inc: ["Senior"] },
    school: { inc: ["Invented College"] },
    emp: { inc: ["Contract"] }
  }
};
const wbody = (widen, extra = {}) => ({ criteria: JSON.parse(JSON.stringify(WCRIT)), size: 5, widen, ...extra });
const mustS = q => JSON.stringify(q.bool.must),
  mnS = q => JSON.stringify(q.bool.must_not || []);
const PERSON = i => ({ id: "inv-w-" + i, full_name: "invented widen person " + i, job_title: "contract manager" });

/* N4 changed: it was "keeps the cap of 5". */
/* Invented values only; nothing is sent. */
const GOLD = {
  "G1": {
    "bool": {
      "must": [
        {
          "bool": {
            "should": [
              { "match_phrase": { "job_title.text": "contract manager" } },
              { "match_phrase": { "job_title.text": "contract managers" } },
              { "match_phrase": { "job_title.text": "business analyst" } }
            ]
          }
        },
        {
          "bool": {
            "should": [
              { "match": { "location_name": "belgium" } },
              { "match": { "location_locality": "belgium" } },
              { "match": { "location_region": "belgium" } },
              { "match": { "location_country": "belgium" } }
            ]
          }
        },
        { "range": { "inferred_years_experience": { "gte": 5 } } },
        {
          "bool": {
            "should": [
              { "term": { "job_company_name": "invented works" } },
              { "prefix": { "job_company_name": "invented works " } },
              { "term": { "job_company_name": "other invented co" } },
              { "prefix": { "job_company_name": "other invented co " } }
            ]
          }
        },
        {
          "bool": {
            "should": [
              { "term": { "experience.company.name": "invented rail" } },
              { "prefix": { "experience.company.name": "invented rail " } }
            ]
          }
        },
        { "terms": { "job_title_levels": ["senior"] } },
        { "term": { "skills": "fidic" } },
        { "term": { "languages.name": "dutch" } },
        {
          "bool": {
            "should": [
              { "match_phrase": { "job_title.text": "claims" } },
              { "match_phrase": { "summary": "claims" } },
              { "match_phrase": { "skills": "claims" } },
              { "match_phrase": { "experience.title.name.text": "claims" } },
              { "match_phrase": { "experience.summary": "claims" } }
            ]
          }
        },
        { "match": { "industry": "Rail" } }
      ],
      "must_not": [
        { "match_phrase": { "job_title.text": "account manager" } },
        { "term": { "job_company_name": "invented client" } },
        { "prefix": { "job_company_name": "invented client " } },
        { "term": { "experience.company.name": "invented bank" } },
        { "prefix": { "experience.company.name": "invented bank " } }
      ]
    }
  },
  "G2": {
    "bool": {
      "must": [
        { "match_phrase": { "job_title.text": "consultant" } },
        {
          "bool": {
            "should": [
              { "match": { "location_name": "belgium" } },
              { "match": { "location_locality": "belgium" } },
              { "match": { "location_region": "belgium" } },
              { "match": { "location_country": "belgium" } }
            ]
          }
        },
        {
          "bool": {
            "should": [
              { "term": { "job_company_name": "invented works" } },
              { "prefix": { "job_company_name": "invented works " } }
            ]
          }
        }
      ]
    }
  },
  "G3": {
    "bool": {
      "must": [
        { "match_phrase": { "job_title.text": "business analyst" } },
        {
          "bool": {
            "should": [
              { "match": { "location_name": "belgium" } },
              { "match": { "location_locality": "belgium" } },
              { "match": { "location_region": "belgium" } },
              { "match": { "location_country": "belgium" } }
            ]
          }
        }
      ],
      "must_not": [
        { "term": { "job_company_name": "invented client" } },
        { "prefix": { "job_company_name": "invented client " } }
      ]
    }
  },
  "G2widenTitle": {
    "bool": {
      "must": [
        { "match_phrase": { "job_title.text": "claims manager" } },
        {
          "bool": {
            "should": [
              { "match": { "location_name": "belgium" } },
              { "match": { "location_locality": "belgium" } },
              { "match": { "location_region": "belgium" } },
              { "match": { "location_country": "belgium" } }
            ]
          }
        },
        {
          "bool": {
            "should": [
              { "term": { "job_company_name": "invented works" } },
              { "prefix": { "job_company_name": "invented works " } }
            ]
          }
        }
      ]
    }
  }
};
const G10 = (() => {
  const B = {
    titles: [],
    skills: [],
    locations: ["Belgium"],
    companies: [],
    languages: [],
    industries: [],
    keywords: [],
    yearsMin: null
  };
  const LG = {
    titles: ["Contract manager"],
    skills: ["FIDIC"],
    locations: ["Belgium"],
    companies: ["Invented Works"],
    languages: ["Dutch"],
    industries: ["Rail"],
    keywords: ["claims"],
    yearsMin: 5
  };
  return {
    G1: {
      ...LG,
      fields: {
        titles: { inc: ["Contract managers", "Business Analyst"], exc: ["Account manager"] },
        comp: { inc: ["Invented Works", "Other Invented Co"], exc: ["Invented Client"] },
        pastco: { inc: ["Invented Rail"], exc: ["Invented Bank"] },
        loc: { inc: ["Belgium"] },
        level: { inc: ["Senior"] }
      }
    },
    G2: { ...B, titles: ["Consultant"], fields: { comp: { inc: ["Invented Works"] } } },
    G3: { ...B, fields: { titles: { inc: ["Business Analyst"] }, comp: { exc: ["Invented Client"] } } }
  };
})();
const withWhen = (c, id, when) => {
  const x = JSON.parse(JSON.stringify(c));
  x.fields[id] = { ...(x.fields[id] || { inc: [] }), when };
  return x;
};
const mpT = f => ({ match_phrase: { "job_title.text": f } }),
  mpX = f => ({ match_phrase: { "experience.title.name.text": f } });
const nm = (field, n) => [{ term: { [field]: n } }, { prefix: { [field]: n + " " } }];

test("Q2 (b) titles any: ONE must clause, a bool.should holding, per title form, a phrase on job_title.text and a phrase on experience.title.name.text", () => {
  const q = R6.buildQuery(withWhen(G10.G3, "titles", "any"));
  assert.deepEqual(q.bool.must[0], { bool: { should: [mpT("business analyst"), mpX("business analyst")] } });
  assert.deepEqual(q.bool.must.slice(1), GOLD.G3.bool.must.slice(1), "every other must clause is today's");
  assert.deepEqual(q.bool.must_not, GOLD.G3.bool.must_not, "no title exclusion is added");
  const m = R6.buildQuery(withWhen(G10.G1, "titles", "any")),
    forms = ["contract manager", "contract managers", "business analyst"];
  assert.deepEqual(
    m.bool.must[0],
    { bool: { should: forms.flatMap(f => [mpT(f), mpX(f)]) } },
    "the same forms as today, on both fields"
  );
  /* search-groups: the keyword condition also looks in the titles; it is told apart by its summary field */
  assert.equal(
    m.bool.must.filter(
      c =>
        (JSON.stringify(c).includes("title.name.text") || JSON.stringify(c).includes("job_title.text")) &&
        !JSON.stringify(c).includes('"summary"')
    ).length,
    1,
    "one title clause"
  );
});
test("Q3 (c) titles past: must holds a bool.should of phrases on experience.title.name.text per form; must_not holds a phrase on job_title.text per form", () => {
  const q = R6.buildQuery(withWhen(G10.G3, "titles", "past"));
  assert.deepEqual(q.bool.must[0], { bool: { should: [mpX("business analyst")] } });
  assert.ok(
    !JSON.stringify(q.bool.must).includes("job_title.text"),
    "the current title is not a must: " + JSON.stringify(q.bool.must)
  );
  assert.deepEqual(q.bool.must_not, [mpT("business analyst"), ...GOLD.G3.bool.must_not]);
  const m = R6.buildQuery(withWhen(G10.G1, "titles", "past")),
    forms = ["contract manager", "contract managers", "business analyst"];
  assert.deepEqual(m.bool.must[0], { bool: { should: forms.map(mpX) } });
  assert.deepEqual(m.bool.must_not, [...forms.map(mpT), ...GOLD.G1.bool.must_not]);
});
test("Q4 (d) companies any: ONE must clause, a bool.should of today's name clauses on job_company_name plus the same on experience.company.name", () => {
  const q = R6.buildQuery(withWhen(G10.G2, "comp", "any"));
  assert.deepEqual(q.bool.must[2], {
    bool: { should: [...nm("job_company_name", "invented works"), ...nm("experience.company.name", "invented works")] }
  });
  assert.deepEqual([q.bool.must[0], q.bool.must[1]], GOLD.G2.bool.must.slice(0, 2));
  assert.equal(q.bool.must.length, GOLD.G2.bool.must.length);
  assert.equal(q.bool.must_not, undefined, "no company exclusion is added");
  const m = R6.buildQuery(withWhen(G10.G1, "comp", "any"));
  assert.deepEqual(m.bool.must[3], {
    bool: {
      should: [
        ...nm("job_company_name", "invented works"),
        ...nm("job_company_name", "other invented co"),
        ...nm("experience.company.name", "invented works"),
        ...nm("experience.company.name", "other invented co")
      ]
    }
  });
});
test("Q5 (e) companies past: must holds the name clauses on experience.company.name; must_not holds the name clauses on job_company_name", () => {
  const q = R6.buildQuery(withWhen(G10.G2, "comp", "past"));
  assert.deepEqual(q.bool.must[2], { bool: { should: nm("experience.company.name", "invented works") } });
  assert.ok(!JSON.stringify(q.bool.must).includes("job_company_name"), JSON.stringify(q.bool.must));
  assert.deepEqual(q.bool.must_not, nm("job_company_name", "invented works"));
  const m = R6.buildQuery(withWhen(G10.G1, "comp", "past"));
  assert.deepEqual(m.bool.must[3], {
    bool: {
      should: [
        ...nm("experience.company.name", "invented works"),
        ...nm("experience.company.name", "other invented co")
      ]
    }
  });
  assert.deepEqual(m.bool.must[4], GOLD.G1.bool.must[4], "the past companies field is unchanged");
  for (const c of [
    ...nm("job_company_name", "invented works"),
    ...nm("job_company_name", "other invented co"),
    ...GOLD.G1.bool.must_not
  ])
    assert.ok(
      m.bool.must_not.some(x => JSON.stringify(x) === JSON.stringify(c)),
      JSON.stringify(c)
    );
  assert.equal(m.bool.must_not.length, GOLD.G1.bool.must_not.length + 4);
});
test("Q6 (f) a when that is not current, past or any gives today's current query (control: a real any changes it)", () => {
  assert.notEqual(
    JSON.stringify(R6.buildQuery(withWhen(G10.G3, "titles", "any"))),
    JSON.stringify(GOLD.G3),
    "control: when any is read"
  );
  assert.notEqual(
    JSON.stringify(R6.buildQuery(withWhen(G10.G2, "comp", "past"))),
    JSON.stringify(GOLD.G2),
    "control: when past is read"
  );
  for (const junk of ["nephew", "ANY", "Past", "", " any", 1, true, {}, ["any"], null])
    for (const k of ["G1", "G2", "G3"]) {
      const c = JSON.parse(JSON.stringify(G10[k]));
      for (const id of ["titles", "comp"]) if (c.fields[id]) c.fields[id].when = junk;
      assert.equal(JSON.stringify(R6.buildQuery(c)), JSON.stringify(GOLD[k]), k + " when " + JSON.stringify(junk));
    }
});
test("Q8 (h) left-out titles and companies keep today's clauses under any and past", () => {
  for (const w of ["any", "past"]) {
    const q = R6.buildQuery(withWhen(withWhen(G10.G1, "titles", w), "comp", w)),
      mn = q.bool.must_not.map(x => JSON.stringify(x));
    assert.ok(JSON.stringify(q.bool.must[0]).includes("experience.title.name.text"), w + ": control, the when is read");
    for (const c of GOLD.G1.bool.must_not) assert.ok(mn.includes(JSON.stringify(c)), w + ": " + JSON.stringify(c));
    assert.ok(!mn.includes(JSON.stringify(mpX("account manager"))), w + ": a left-out title never reaches past jobs");
  }
  assert.deepEqual(
    R6.buildQuery(withWhen(G10.G1, "titles", "any")).bool.must_not,
    GOLD.G1.bool.must_not,
    "any adds nothing to must_not"
  );
});
test("Q9 the past companies field, a when on any other field and the old path without fields are unchanged", () => {
  const p = JSON.parse(JSON.stringify(G10.G1));
  p.fields.pastco.when = "past";
  p.fields.loc.when = "any";
  p.fields.level.when = "past";
  assert.equal(JSON.stringify(R6.buildQuery(p)), JSON.stringify(GOLD.G1));
  const old = {
    titles: ["Business Analyst"],
    companies: ["Invented Works"],
    skills: [],
    locations: [],
    languages: [],
    industries: [],
    keywords: [],
    yearsMin: null,
    when: "any"
  };
  assert.deepEqual(R6.buildQuery(old), {
    bool: {
      must: [
        { bool: { should: [{ match_phrase: { job_title: "business analyst" } }] } },
        { bool: { should: [{ match: { job_company_name: "Invented Works" } }] } }
      ]
    }
  });
});
test("Q10 the field map names the vendor fields each when of titles and companies truly uses", () => {
  const T = R6.FIELD_MAP.titles.when,
    C = R6.FIELD_MAP.comp.when;
  assert.ok(T && C, "titles and companies name their fields per when");
  assert.deepEqual(T.current.must, ["job_title.text"]);
  assert.deepEqual(T.any.must, ["job_title.text", "experience.title.name.text"]);
  assert.deepEqual(T.past.must, ["experience.title.name.text"]);
  assert.deepEqual(T.past.mustNot, ["job_title.text"]);
  assert.deepEqual(C.current.must, ["job_company_name"]);
  assert.deepEqual(C.any.must, ["job_company_name", "experience.company.name"]);
  assert.deepEqual(C.past.must, ["experience.company.name"]);
  assert.deepEqual(C.past.mustNot, ["job_company_name"]);
  for (const [id, w] of [
    ["titles", "any"],
    ["titles", "past"],
    ["comp", "any"],
    ["comp", "past"]
  ]) {
    const c = withWhen(id === "titles" ? G10.G3 : G10.G2, id, w),
      q = R6.buildQuery(c),
      map = R6.FIELD_MAP[id].when[w];
    const fieldsIn = x => {
      const s = new Set();
      JSON.stringify(x, (k, v) => {
        if (v && typeof v === "object" && !Array.isArray(v))
          for (const kind of ["match_phrase", "term", "prefix"])
            if (v[kind]) for (const f of Object.keys(v[kind])) s.add(f);
        return v;
      });
      return [...s];
    };
    const own = f => map.must.includes(f) || (map.mustNot || []).includes(f);
    const mustF = fieldsIn(q.bool.must).filter(own),
      notF = fieldsIn(q.bool.must_not || []).filter(f => !(id === "comp" && w === "any") && own(f));
    assert.deepEqual(mustF.sort(), [...map.must].sort(), id + " " + w + " must");
    if (map.mustNot) assert.deepEqual(notF.sort(), [...map.mustNot].sort(), id + " " + w + " must_not");
  }
});

/*
   The old path without fields keeps its rule and its message. Invented values only; the vendor is faked, nothing is billed. */
const NEW_REFUSAL = "give at least one criterion to search";
const OLD_REFUSAL =
  "give at least one title or company to search: skills, keywords, languages and industries only rank the results";
const LOC_BE_FR = {
  bool: {
    should: ["belgium", "france"].flatMap(l =>
      ["location_name", "location_locality", "location_region", "location_country"].map(f => ({ match: { [f]: l } }))
    )
  }
};
test("A3 (c) an empty fields object is refused (400) with the new message; nothing is sent", async () => {
  const { err, sent } = await driveWiden({ criteria: { fields: {} }, size: 5 });
  assert.ok(err instanceof ApiError && err.code === "invalid", String(err && err.message));
  assert.equal(err.message, NEW_REFUSAL);
  assert.equal(sent.length, 0);
});

/* ---------------- Usage: every paid call leaves one record; GET /api/v3/people-search/usage gives the month's total ----------------
   Store: the server state table of state.mjs (app_state, one JSON document per key), document "@server/people-search-usage.<YYYY-MM>" (UTC month),
   { records: [ { at, userId, size, profiles, total, status, ms } ] }. Here an in-memory table stands for it; the vendor is faked, nothing is billed. */
const USAGE_FIELDS = ["at", "userId", "size", "profiles", "total", "status", "ms"].sort();
const monthNow = () => new Date().toISOString().slice(0, 7);
const prevMonth = () => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};
const ukey = m => "@server/people-search-usage." + m;
/* An in-memory app_state: an insert appends the record of $2 to the document of $1 (the route's one write); a select by key reads one document. */
function usageDb(seed = {}, { failWrites = false, failAll = false } = {}) {
  const table = new Map(Object.entries(seed).map(([k, v]) => [k, JSON.parse(JSON.stringify(v))]));
  /** @type {string[]} */
  const statements = [];
  return {
    table,
    statements,
    async query(sql, params = []) {
      const s = sql.replace(/\s+/g, " ").trim().toLowerCase();
      this.statements.push(s);
      if (failAll) throw new Error("invented storage failure");
      if (s.startsWith("insert into app_state")) {
        if (failWrites) throw new Error("invented storage failure");
        const doc = table.get(params[0]) || { records: [] };
        doc.records = [...(doc.records || []), JSON.parse(params[1])];
        table.set(params[0], doc);
        return { rows: [], rowCount: 1 };
      }
      if (s.startsWith("select value from app_state where key = $1"))
        return { rows: table.has(params[0]) ? [{ value: table.get(params[0]) }] : [], rowCount: 1 };
      throw new Error("unexpected statement: " + s);
    }
  };
}
/** @param {{ body?: unknown, db?: ReturnType<typeof usageDb>, answer?: unknown, status?: number, path?: string, method?: string, headers?: { [name: string]: string } }} o */
async function driveUsage({
  body,
  db,
  answer = { status: 200, total: 0, data: [] },
  status = 200,
  path: p = "/api/v3/people-search",
  method = "POST",
  headers = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u1" }
}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "app-pdl-us-"));
  const realFetch = globalThis.fetch;
  const logs = [];
  const sent = [];
  const keep = {};
  for (const k of ["log", "error", "warn", "info"]) {
    keep[k] = console[k];
    console[k] = (...a) => logs.push(a.map(String).join(" "));
  }
  const saved = {
    live: process.env.APP_PDL_LIVE_FILE,
    key: process.env.APP_PDL_KEY_FILE,
    L: process.env.APP_PDL_LIVE,
    K: process.env.APP_PDL_KEY
  };
  try {
    writeFileSync(path.join(dir, "pdl.live"), "");
    writeFileSync(path.join(dir, "pdl.key"), "invented-key");
    process.env.APP_PDL_LIVE_FILE = path.join(dir, "pdl.live");
    process.env.APP_PDL_KEY_FILE = path.join(dir, "pdl.key");
    delete process.env.APP_PDL_LIVE;
    delete process.env.APP_PDL_KEY;
    globalThis.fetch = async (/** @type {string | URL | Request} */ u, /** @type {RequestInit | undefined} */ init) => {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(answer), { status });
    };
    const route = routes.find(r => r.method === method && r.path === p);
    assert.ok(route, `the route ${method} ${p} exists`);
    const ctx = {
      req: { headers },
      res: {},
      requestId: "us",
      twin: false,
      params: {},
      query: new URLSearchParams(),
      db,
      readJson: async () => JSON.parse(JSON.stringify(body || {})),
      json: () => {},
      fail: (c, m, f = null) => {
        throw new ApiError(c, m, f);
      }
    };
    let out = null,
      err = null;
    try {
      out = await route.handler(ctx);
    } catch (e) {
      err = e;
    }
    return { out, err, logs, sent };
  } finally {
    globalThis.fetch = realFetch;
    for (const k of Object.keys(keep)) console[k] = keep[k];
    restoreKeys(saved);
    rmSync(dir, { recursive: true, force: true });
  }
}
const UBODY = { criteria: { fields: { titles: { inc: ["Contract manager"] }, loc: { inc: ["Belgium"] } } }, size: 50 };
const UREC = (profiles, i = 0) => ({
  at: monthNow() + "-01T08:00:0" + (i % 10) + ".000Z",
  userId: "u0",
  size: 5,
  profiles,
  total: 9,
  status: 200,
  ms: 100
});
/** @param {ReturnType<typeof usageDb>} db @param {{ [name: string]: string }} [headers] */
const usageOf = async (db, headers) =>
  await driveUsage({ db, path: "/api/v3/people-search/usage", method: "GET", ...(headers ? { headers } : {}) });

test("U4 a storage failure leaves the search answer unchanged; one log line names it, with no criteria or person in it", async () => {
  const answer = { status: 200, total: 2, data: [{ ...PERSON(0), full_name: "invented qwzperson" }, PERSON(1)] };
  const good = await driveUsage({ body: UBODY, db: usageDb(), answer });
  /** @type {[string, ReturnType<typeof usageDb> | undefined][]} */
  const databases = [
    ["a failing write", usageDb({}, { failWrites: true })],
    ["a failing database", usageDb({}, { failAll: true })],
    ["no database", undefined]
  ];
  for (const [label, db] of databases) {
    const bad = await driveUsage({ body: UBODY, db, answer });
    assert.equal(bad.err, null, label + ": " + String(bad.err && bad.err.message));
    assert.deepEqual(bad.out, good.out, label + ": the same answer");
    const lines = bad.logs.filter(l => /usage/i.test(l));
    assert.equal(lines.length, 1, label + ": one log line: " + JSON.stringify(bad.logs));
    assert.ok(!/qwzperson|contract manager|belgium/i.test(lines[0]), lines[0]);
  }
});
test("U5 the usage route sums only the current month: last holds up to 20 records, newest first", async () => {
  const cur = Array.from({ length: 25 }, (_, i) => ({
    ...UREC(i % 3, i),
    at: `${monthNow()}-01T08:${String(i).padStart(2, "0")}:00.000Z`
  }));
  const db = usageDb({
    [ukey(prevMonth())]: { records: [UREC(5), UREC(5), UREC(5)] },
    [ukey(monthNow())]: { records: cur }
  });
  const u = await usageOf(db);
  assert.equal(u.err, null, String(u.err && u.err.message));
  assert.deepEqual(Object.keys(u.out).sort(), ["calls", "last", "month", "profiles"]);
  assert.equal(u.out.month, monthNow());
  assert.equal(u.out.calls, 25);
  assert.equal(
    u.out.profiles,
    cur.reduce((n, r) => n + r.profiles, 0)
  );
  assert.equal(u.out.last.length, 20);
  assert.deepEqual(u.out.last, cur.slice(5).reverse());
  const empty = await usageOf(usageDb());
  assert.deepEqual(empty.out, { month: monthNow(), calls: 0, profiles: 0, last: [] });
});
test("U7 the usage route answers the same callers as the search route: each identity gets the same yes or the same refusal from both", async () => {
  /** @type {[string, { [name: string]: string }, string | null][]} */
  const callers = [
    ["no identity", {}, "unauthenticated"],
    ["the app's token", { "x-vibe-auth-via": "app-token" }, "forbidden"],
    ["a signed-in person", { "x-vibe-auth-via": "session", "x-vibe-user-id": "u1" }, null]
  ];
  for (const [label, headers, want] of callers) {
    const u = await usageOf(usageDb(), headers),
      s = await driveUsage({ body: UBODY, db: usageDb(), headers });
    assert.equal(u.err ? u.err.code : null, want, label + " (usage): " + String(u.err && u.err.message));
    assert.equal(s.err ? s.err.code : null, want, label + " (search): " + String(s.err && s.err.message));
  }
});

/* The employer kind is named by its concept; the values come from ROLE_CONCEPTS. */
test("R5 the employer kind is OR'd with the title phrases: exact clause for when any, past and current; removal drops it", () => {
  const IND = ["management consulting"],
    SUB = ["consulting", "business_analyst", "strategy", "advisor", "project_management"];
  const exp = {
    bool: { must: [{ terms: { "experience.company.industry": IND } }, { terms: { "experience.title.sub_role": SUB } }] }
  };
  const cur = { bool: { must: [{ terms: { industry: IND } }, { terms: { job_title_sub_role: SUB } }] } };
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
  const q = (when, employer) =>
    R6.buildQuery({
      ...base,
      fields: {
        titles: {
          inc: ["Consultant"],
          exc: [],
          range: null,
          ...(when ? { when } : {}),
          ...(employer ? { employer } : {})
        }
      }
    });
  const mustOf = x => (x.bool ? x.bool.must : x.query.bool.must);
  const qq = (when, employer) => {
    const x = q(when, employer);
    return x.query ? x.query : x;
  };
  const first = (when, employer) => qq(when, employer).bool.must[0];
  assert.deepEqual(first("any", { concept: "consultant" }), {
    bool: {
      should: [
        { match_phrase: { "job_title.text": "consultant" } },
        { match_phrase: { "experience.title.name.text": "consultant" } },
        exp
      ]
    }
  });
  assert.deepEqual(first("past", { concept: "consultant" }), {
    bool: { should: [{ match_phrase: { "experience.title.name.text": "consultant" } }, exp] }
  });
  assert.deepEqual(first(null, { concept: "consultant" }), {
    bool: { should: [{ match_phrase: { "job_title.text": "consultant" } }, cur] }
  });
  for (const w of ["any", "past", null])
    assert.equal(
      JSON.stringify(qq(w, { concept: "consultant" })).includes("minimum_should_match"),
      false,
      `no minimum_should_match (${w})`
    );
  /* removal: no employer -> the clause of today */
  assert.deepEqual(first("any", null), {
    bool: {
      should: [
        { match_phrase: { "job_title.text": "consultant" } },
        { match_phrase: { "experience.title.name.text": "consultant" } }
      ]
    }
  });
  assert.deepEqual(first(null, null), { match_phrase: { "job_title.text": "consultant" } });
  /* a concept outside the table, or values sent by the caller, are not used */
  assert.equal(
    JSON.stringify(qq("any", { concept: "lawyer", industries: ["law practice"] })).includes("industry"),
    false
  );
});

/* A school, a degree or years alone make no query of search(): a connector with searchCriteria() is judged on the criteria themselves. */
test("C2 a school alone reaches a connector with searchCriteria(); one without it refuses it as before, with no call", async () => {
  const DOOR = await import(pathToFileURL(path.join(here, "../../found/people-connector.mjs")).href);
  const pc = await DOOR.peopleConnector({ check: false }),
    asked = [];
  const body = { criteria: { fields: { school: { inc: ["Invented school of planning"] } } } };
  const plain = await driveUsage({ body, db: usageDb() });
  assert.equal(plain.err && plain.err.code, "invalid", "search() has nothing to search");
  DOOR.plantForTests(pc.name, "searchCriteria", async input => {
    asked.push(input);
    return { people: [], total: null, next: null };
  });
  try {
    const r = await driveUsage({ body, db: usageDb() });
    assert.equal(r.err, null, String(r.err && r.err.message));
    assert.deepEqual(
      asked.map(a => a.criteria.fields.school.inc),
      [["Invented school of planning"]]
    );
    const none = await driveUsage({ body: { criteria: { fields: {} } }, db: usageDb() });
    assert.equal(none.err && none.err.code, "invalid", "no criterion at all is refused still");
    assert.equal(asked.length, 1);
  } finally {
    DOOR.plantForTests();
  }
});

/* The need's search through the one door: a connector with searchCriteria() is asked by the criteria and its notSearched and filtered are
   answered; without it, search() as before and neither key appears. */
test("C1 a connector with searchCriteria() gets the cleaned criteria; its notSearched, filtered and leftOutBy reach the answer; without it, search() and no new key", async () => {
  const DOOR = await import(pathToFileURL(path.join(here, "../../found/people-connector.mjs")).href);
  const pc = await DOOR.peopleConnector({ check: false }),
    asked = [];
  const P = {
    id: "pc-inv-1",
    name: "Saskia Ondervel",
    headline: "Invented planner",
    location: null,
    url: null,
    positions: [],
    education: [],
    skills: [],
    languages: []
  };
  const plain = await driveUsage({ body: UBODY, db: usageDb() });
  assert.equal(plain.err, null, String(plain.err && plain.err.message));
  assert.equal("notSearched" in plain.out || "filtered" in plain.out || "leftOutBy" in plain.out, false);
  DOOR.forgetConnectorCalls();
  const LEFT = [{ label: "Locations: Ghent", notMet: 3, notShown: 1 }];
  DOOR.plantForTests(pc.name, "searchCriteria", async input => {
    asked.push(input);
    return {
      people: [P],
      total: null,
      next: 2,
      notSearched: [{ id: "comp", label: "Companies", values: ["Brivane"], reason: "no filter" }],
      filtered: 4,
      leftOutBy: LEFT
    };
  });
  try {
    const r = await driveUsage({ body: UBODY, db: usageDb() });
    assert.equal(r.err, null, String(r.err && r.err.message));
    assert.deepEqual(
      [r.out.people.map(p => p.id), r.out.next, r.out.notSearched, r.out.filtered, r.out.leftOutBy],
      [["pc-inv-1"], 2, [{ id: "comp", label: "Companies", values: ["Brivane"], reason: "no filter" }], 4, LEFT]
    );
    assert.deepEqual(
      asked.map(a => [a.page, a.criteria.fields.titles.inc, a.criteria.titles]),
      [[1, ["Contract manager"], []]]
    );
    assert.equal(
      DOOR.connectorCalls(pc.name, "search"),
      0,
      "search() is not asked when the connector searches by the criteria"
    );
  } finally {
    DOOR.plantForTests();
  }
});
