/* Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import { mapRenidly, PROFILE_BASE, dateOf, profileAddress } from "./map-renidly.ts";
import { mapPerson } from "../routes/v3/people-search.ts";

const NOW = new Date("2026-12-06T10:00:00Z");
const RECORD = {
  entityId: "ent-77",
  handle: "anouk-vermeersch-testa",
  firstName: "Anouk",
  lastName: "Vermeersch-Testa",
  headline: "Invented programme lead",
  summary: "Leads invented programmes.",
  geo: { city: "Ghent", country: "Belgium", countryCode: "BE", full: "Ghent, Flanders, Belgium" },
  languages: ["Dutch", { name: "French" }, "", null],
  skills: [{ name: "Planning" }, "Budgets"],
  fullPositions: [
    {
      title: "Programme lead",
      organizationName: "Invented Works",
      organizationIndustry: "Invented services",
      organizationHeadcountRange: "51-200",
      employmentType: "Full-time",
      location: "Ghent",
      description: "Invented work.",
      start: { year: 2021, month: 4, day: 2 },
      end: null
    },
    {
      title: "Analyst",
      organizationName: "Invented Bank",
      location: "Brussels",
      start: { year: 2014, month: 9 },
      end: { year: 2021, month: 3 }
    }
  ],
  education: [
    {
      schoolName: "Invented University",
      degree: "Master",
      fieldOfStudy: "Economics",
      start: { year: 2009 },
      end: { year: 2014 }
    }
  ],
  industry: { name: "Invented services" },
  isOpenToWork: true,
  connectionsCount: 500,
  followerCount: 600,
  profilePicture: "https://pictures.invalid/ent-77.jpg",
  profilePictures: [{ url: "https://pictures.invalid/ent-77-800.jpg", width: 800 }],
  gender: "invented",
  sex: "invented",
  dateOfBirth: { year: 1990, month: 2, day: 3 },
  birthDate: "1990-02-03",
  age: 36
};

test("L6 mapping: the same keys as the people search's person record (minus gender and birth), filled from the vendor, with level, from and seed", () => {
  const p = mapRenidly(RECORD, { level: 2, from: "ent-12", seed: "ent-1", languageUnknown: false, now: NOW });
  const expected = Object.keys(mapPerson({}, NOW)).filter(
    k => !["gender", "birthYear", "birthDate", "raw"].includes(k)
  );
  for (const k of expected) assert.ok(Object.hasOwn(p, k), `key ${k} of the people search's record is present`);
  assert.deepEqual(
    Object.keys(mapPerson({}, NOW).place).filter(k => !Object.hasOwn(p.place, k)),
    []
  );
  assert.equal(p.id, "ent-77");
  assert.equal(p.name, "Anouk Vermeersch-Testa");
  assert.equal(p.firstName, "Anouk");
  assert.equal(p.lastName, "Vermeersch-Testa");
  assert.equal(p.headline, "Invented programme lead");
  assert.equal(p.title, "Programme lead");
  assert.equal(p.company, "Invented Works");
  assert.equal(p.summary, "Leads invented programmes.");
  assert.equal(p.location, "Ghent, Flanders, Belgium");
  assert.deepEqual(p.place, {
    name: "Ghent, Flanders, Belgium",
    locality: "Ghent",
    region: null,
    country: "Belgium",
    continent: null,
    geo: null,
    names: [],
    countryCode: "BE"
  });
  assert.equal(p.linkedin, PROFILE_BASE + "anouk-vermeersch-testa");
  assert.deepEqual(p.languages, ["Dutch", "French"]);
  assert.deepEqual(p.skills, ["Planning", "Budgets"]);
  assert.equal(p.industry, "Invented services");
  assert.equal(p.companySize, "51-200");
  assert.equal(p.currentSince, "2021-04-02");
  assert.equal(p.years, 12, "from September 2014 to December 2026");
  assert.deepEqual(p.experience[1], {
    title: "Analyst",
    company: "Invented Bank",
    from: "2014-09",
    to: "2021-03",
    summary: null,
    location: "Brussels",
    current: false,
    level: null
  });
  assert.equal(p.experience[0].current, true);
  assert.deepEqual(p.education, [
    { school: "Invented University", degree: "Master", field: "Economics", from: "2009", to: "2014" }
  ]);
  assert.equal(p.level, 2);
  assert.equal(p.from, "ent-12");
  assert.equal(p.seed, "ent-1");
  assert.equal(p.languageUnknown, false);
});

test("L6 mapping: never a picture address, a gender, a date of birth or an age, at any depth of the record", () => {
  const p = mapRenidly(RECORD, { level: 1, from: "ent-1", seed: "ent-1", now: NOW });
  const json = JSON.stringify(p);
  assert.ok(!json.includes("pictures.invalid"), "no picture address");
  assert.ok(!json.includes("1990"), "no birth year");
  const keys: string[] = [];
  const walk = v => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        keys.push(k);
        walk(x);
      }
  };
  walk(p);
  assert.deepEqual(
    keys.filter(k => /picture|photo|avatar|image|gender|sex|birth|age$|^age/i.test(k)),
    []
  );
  assert.ok(!Object.hasOwn(p, "raw"), "no raw copy of the vendor record (it would carry the picture addresses)");
});

test("L6 mapping: a thin record maps to empty values, never a crash or an invented value", () => {
  const p = mapRenidly({ entityId: "ent-3" }, { now: NOW });
  assert.equal(p.id, "ent-3");
  assert.equal(p.name, null);
  assert.equal(p.location, null);
  assert.equal(p.linkedin, null);
  assert.equal(p.years, null);
  assert.deepEqual(p.languages, []);
  assert.deepEqual(p.experience, []);
  assert.equal(p.level, null);
  assert.equal(p.languageUnknown, false);
  assert.equal(mapRenidly(null).id, null);
  assert.equal(dateOf({ year: 2020, month: 13 }), "2020");
  assert.equal(dateOf({ month: 3 }), null);
  assert.equal(profileAddress("linkedin.com/in/invented-person"), "https://linkedin.com/in/invented-person");
  assert.equal(
    profileAddress("http://www.linkedin.com/in/invented-person"),
    "https://www.linkedin.com/in/invented-person"
  );
  assert.equal(profileAddress("not a handle"), null);
});

const DIRECT = {
  entityId: "urn-inv-5",
  handle: "wouter-invented-maes",
  firstName: "Wouter",
  lastName: "Invented-Maes",
  headline: "Invented site lead",
  geo: { city: "Leuven", country: "Belgium", countryCode: "BE", full: "Leuven, Flanders, Belgium" },
  languages: ["Dutch", "English"],
  fullPositions: [
    {
      title: "Site lead",
      organizationName: "Invented Plant",
      organizationIndustry: "Invented manufacturing",
      organizationHeadcountRange: "201-500",
      start: { year: 2020, month: 1 },
      end: null
    },
    {
      title: "Planner",
      organizationName: "Invented Depot",
      organizationIndustry: "Invented logistics",
      organizationHeadcountRange: "11-50",
      start: { year: 2015, month: 6 },
      end: { year: 2019, month: 12 }
    }
  ],
  education: [
    {
      schoolName: "Invented College",
      degree: "Bachelor",
      fieldOfStudy: "Logistics",
      start: { year: 2011 },
      end: { year: 2015 }
    }
  ]
};
const TOOL = {
  entityId: "urn-inv-5",
  handle: "wouter-invented-maes",
  firstName: "Wouter",
  lastName: "Invented-Maes",
  headline: "Invented site lead",
  geo: { city: "Leuven", country: "Belgium", countryCode: "BE", full: "Leuven, Flanders, Belgium" },
  languages: ["Dutch", "English"],
  fullPositions: [
    {
      title: "Site lead",
      companyName: "Invented Plant",
      companyIndustry: "Invented manufacturing",
      companyStaffCountRange: "201-500",
      companyURL: "https://invented.invalid/plant",
      companyUsername: "invented-plant",
      locationType: "On-site",
      start: { year: 2020, month: 1 },
      end: null
    },
    {
      title: "Planner",
      companyName: "Invented Depot",
      companyIndustry: "Invented logistics",
      companyStaffCountRange: "11-50",
      start: { year: 2015, month: 6 },
      end: { year: 2019, month: 12 }
    }
  ],
  educations: [
    {
      schoolName: "Invented College",
      degree: "Bachelor",
      fieldOfStudy: "Logistics",
      start: { year: 2011 },
      end: { year: 2015 }
    }
  ],
  profilePicture: "https://pictures.invalid/urn-inv-5.jpg",
  profilePictures: [{ url: "https://pictures.invalid/urn-inv-5-400.jpg" }],
  backgroundImage: "https://pictures.invalid/bg-5.jpg",
  gender: "invented",
  birthDate: "1988-01-02",
  age: 38
};

test("R2 mapping: the tool's spelling (educations, companyName, companyIndustry, companyStaffCountRange) and the direct service's give the same record; no picture, gender, birth or age", () => {
  const at = { level: 1, from: "urn-inv-1", seed: "urn-inv-1", languageUnknown: false, now: NOW };
  const a = mapRenidly(DIRECT, at),
    b = mapRenidly(TOOL, at);
  assert.deepEqual(b, a);
  assert.equal(b.company, "Invented Plant");
  assert.equal(b.companyIndustry, "Invented manufacturing");
  assert.equal(b.companySize, "201-500");
  assert.deepEqual(
    b.experience.map(e => e.company),
    ["Invented Plant", "Invented Depot"]
  );
  assert.deepEqual(b.education, [
    { school: "Invented College", degree: "Bachelor", field: "Logistics", from: "2011", to: "2015" }
  ]);
  const json = JSON.stringify(b);
  assert.ok(
    !json.includes("pictures.invalid") && !json.includes("1988") && !json.includes("invented.invalid"),
    json.slice(0, 200)
  );
  const keys: string[] = [];
  const walk = v => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        keys.push(k);
        walk(x);
      }
  };
  walk(b);
  assert.deepEqual(
    keys.filter(k => /picture|photo|avatar|image|gender|sex|birth|age$|^age/i.test(k)),
    []
  );
});
