/* The people search: the people-search connector of the settings (server/app/found/people-connector.mjs, the one door).

   POST /api/v3/people-search   { criteria: { titles, skills, locations, companies, languages, industries, keywords: string[], fields? }, page? }
        200 { source, live: true, total, next, people, keywordsCut?, notSearched?, filtered?, leftOutBy? }: one page of the connector's search.
        page is a whole number from 1, else 400 invalid; next is the next page number or null: a connector that pages by cursor goes on
        only in a run (people-run.mjs), which keeps its cursor on the server, so no caller can hand a connector one. The criteria become the
        seven sections of "Select manually" and one keyword text (queryOf), or, to a connector with searchCriteria(), go as they are
        (searchPageOf); its notSearched, filtered and leftOutBy are answered too. No section value and no keyword: 400 invalid.
        A connector's error word is answered as a route's error word in plain words (failOf); its own message never.
   GET  /api/v3/people-search/status   { source, label, live, cap }: the connector of the settings, by its label. No call.
   GET  /api/v3/people-search/usage    { month, calls, profiles, last: [<= 20, newest first] }
   Usage: each search leaves one record { at, userId, vendor: <connector name>, size, profiles, total, status, ms } in the server state
   table of state.mjs, document "@server/people-search-usage.<YYYY-MM>" (UTC month). No criteria or person in a record. A failed
   write logs one line and the search goes on. No route of this file reads a setting of an outside service: the connector holds its
   own key and switch. Who may call: a signed-in person of the app's group.
   The query helpers below (buildQuery, widenQuery, mapPerson, ...) are the older path's, kept for the files that import them. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { Database } from "../../db/database.mjs" */
/** @import { Criteria, CriteriaField as Field } from "../../../connectors/contracts/people-search.mjs" */
/** One clause of the vendor's query. @typedef {{ [key: string]: string | number | string[] | Clause | Clause[] | undefined }} Clause */
/** @typedef {{ bool: { must: Clause[], should?: Clause[], must_not?: Clause[] } }} Query */
/** @typedef {{ [id: string]: Field }} Fields */
/** A list value of the app as the vendor holds it: one of three kinds. @typedef {{ value: string, role?: undefined, subrole?: undefined }} ByValue */
/** @typedef {{ role: string, value?: undefined, subrole?: undefined }} ByRole */
/** @typedef {{ subrole: string, value?: undefined, role?: undefined }} BySub */
/** One record of a month's usage. @typedef {{ at: Date | string | number, userId?: string | null, vendor?: string, size?: number,
    profiles?: number, contacts?: number, total?: number | null, status?: number, ms?: number, calls?: number, people?: number, kind?: string,
    credits?: number }} UsageRecord */
/** What a widen asks for, checked (widenOf). @typedef {{ kind: string, value: string, industry?: string,
    profile?: { title: string, country: string | null, industry: string | null, skills: string[] } }} Widen */
import { ROLE_CONCEPTS } from "./_ai-read-search.mjs";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { resolveCaller } from "../../identity/caller.mjs";
import { ApiError } from "../../router.mjs";
import { faultOf } from "../../db/database.mjs";
import {
  peopleConnector,
  KeyFault,
  queryOf,
  isEmpty,
  hasCriteria,
  byCriteria,
  personOf,
  failOf,
  searchPageOf,
  addLeftOut
} from "../../found/people-connector.mjs";
import { bodyOf } from "../_body.mjs";
import { searchBodySchema } from "./_people-search-bodies.mjs";

/* PAGE_SIZE is the older path's page (size 1 to 100); kept for the files that import it. */
export const PAGE_SIZE = 100;
export const VENDOR_URL = "https://api.peopledatalabs.com/v5/person/search";
const LOG = "[app:v3-people-search]";

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to search people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}

/* ---- Usage: one record per vendor answer, in the state table of state.mjs (app_state: key, value jsonb, updated_at, updated_by).
   The table is created by state.mjs on first use; this file creates nothing. Rows starting "@" never reach the screens' state (state.mjs). */
export const USAGE_LAST = 20;
const USAGE_PREFIX = "@server/people-search-usage.";
/** The document key of a month: the UTC month of `when`. */
export const usageKey = (/** @type {Date | string | number} */ when = new Date()) =>
  USAGE_PREFIX + new Date(when).toISOString().slice(0, 7);
/* One statement appends the record to the month's document (a row lock, so two searches at once both land). */
const USAGE_APPEND = `insert into app_state (key, value, updated_by) values ($1, jsonb_build_object('records', jsonb_build_array($2::jsonb)), $3)
  on conflict (key) do update set value = jsonb_set(app_state.value, '{records}', coalesce(app_state.value->'records', '[]'::jsonb) || jsonb_build_array($2::jsonb)), updated_at = now(), updated_by = excluded.updated_by`;
/** Writes one usage record { at, userId, size, profiles, total, status, ms } to the document of its month (or of `key`). */
export async function recordUsage(/** @type {Database} */ db, /** @type {UsageRecord} */ rec, key = usageKey(rec.at)) {
  if (!db || typeof db.query !== "function") throw new Error("no database on this server");
  await db.query(USAGE_APPEND, [key, JSON.stringify(rec), "people-search"]);
}
/** The usage of one month's document: { calls, profiles, last: up to USAGE_LAST records, newest first }. */
export async function readUsage(/** @type {Database} */ db, /** @type {string} */ key, withRenidly = false) {
  if (!db || typeof db.query !== "function") throw new Error("no database on this server");
  const { rows } = await db.query("select value from app_state where key = $1", [key]);
  const doc = rows[0]?.value;
  const recs = isRec(doc) && Array.isArray(doc.records) ? doc.records.filter(r => r && typeof r === "object") : [];
  const pdl = recs.filter(r => r.vendor !== "renidly"),
    rn = recs.filter(r => r.vendor === "renidly");
  /** @type {{ calls: number, profiles: number, last: UsageRecord[], renidly?: { calls: number, people: number, credits: number } }} */
  const out = {
    calls: pdl.length,
    profiles: pdl.reduce((n, r) => n + (Number.isFinite(r.profiles) ? r.profiles : 0), 0),
    last: recs.slice(-USAGE_LAST).reverse()
  };
  if (rn.length || withRenidly)
    out.renidly = {
      calls: rn.reduce((n, r) => n + (Number.isFinite(r.calls) ? r.calls : 1), 0),
      people: rn.reduce((n, r) => n + (Number.isFinite(r.people) ? r.people : 0), 0),
      credits: rn.reduce((n, r) => n + (Number.isFinite(r.credits) ? r.credits : 0), 0)
    }; /* S19: the month's credits by the price list */
  return out;
}

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRec = v => typeof v === "object" && v !== null;
/** A vendor's record, as JSON.parse gave it. @param {unknown} v @returns {v is { [k: string]: import("../../found/store.mjs").Json | undefined }} */
const isRaw = v => isRec(v);
const list = (/** @type {unknown} */ v) =>
  Array.isArray(v) ? v.flatMap(x => (typeof x === "string" && x.trim() ? [x.trim()] : [])).slice(0, 50) : [];
const str = (/** @type {unknown} */ v) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (/** @type {unknown} */ v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const anyOf = (/** @type {string} */ field, /** @type {string[]} */ values, kind = "match") => ({
  bool: { should: values.map(v => ({ [kind]: { [field]: kind === "term" ? v.toLowerCase() : v } })) }
});

/** The Elasticsearch query (docs types: bool, match, match_phrase, term, range). MUST: titles, locations, years, companies.
    SHOULD (rank, never exclude): skills, keywords, languages, industries. */
const singular = (/** @type {string} */ t) => t.replace(/([^s])s$/, "$1");
export function titleForms(/** @type {string[]} */ titles) {
  /** @type {string[]} */
  const out = [];
  for (const t of titles) {
    const l = t.toLowerCase().replace(/\s+/g, " ").trim();
    for (const f of [l, singular(l)]) if (f && !out.includes(f)) out.push(f);
  }
  return out;
}
/* The vendor matches job_title as a whole title (live: "Software Engineer"
   4,070 does not hold "Senior Software Engineer" 1,222). */
export const WILD_MAX = 20;
/** A value for a wildcard: lower case, no star or question mark typed by the user, single spaces. */
export const wildValue = (/** @type {unknown} */ v) =>
  String(v).toLowerCase().replace(/[*?]/g, "").replace(/\s+/g, " ").trim();
/** Drops a value that contains another value of the same list ("senior software engineer" beside "software engineer"). */
const dropContaining = (/** @type {string[]} */ xs) => {
  const u = [...new Set(xs.filter(Boolean))];
  return u.filter(x => !u.some(y => y !== x && x.includes(y)));
};
/** The plan of a request with fields: which titles and fields of study go out as wildcards, which exact. */
export function wildPlan(/** @type {{ fields?: unknown }} */ c) {
  const F = cleanFields(c.fields),
    inc = (/** @type {string} */ id) => (F[id] ? F[id].inc : []);
  const typed = inc("field").filter(v => !studyCategory(v));
  const studies = dropContaining(typed.map(wildValue));
  const rawOf = (/** @type {string[]} */ list, /** @type {string} */ w) => list.find(x => wildValue(x) === w) || w;
  const f = { wild: studies.slice(0, WILD_MAX), exact: studies.slice(WILD_MAX) };
  return { studies: f, exactOnly: f.exact.map(v => ({ field: "field", value: rawOf(typed, v) })) };
}
const HERE = path.dirname(fileURLToPath(import.meta.url));
/*
   The 4 degree levels (Z4), each a list of the vendor's degree values (education.degrees): degree-levels.json beside this file, read at run time. */
/** @type {{ [name: string]: string[] }} */
export const STUDY_CATEGORIES = (() => {
  try {
    const c = JSON.parse(readFileSync(path.join(HERE, "study-categories.json"), "utf8")).categories;
    return c && typeof c === "object" ? c : {};
  } catch {
    return {};
  }
})();
/** The category of a typed field of study (its name, any case, with at least one value), or null. */
export const studyCategory = (/** @type {unknown} */ v) => {
  const l = String(v).trim().toLowerCase();
  const k = Object.keys(STUDY_CATEGORIES).find(n => n.toLowerCase() === l);
  return k && Array.isArray(STUDY_CATEGORIES[k]) && STUDY_CATEGORIES[k].length ? k : null;
};
const DEGREE_FILE = path.join(HERE, "degree-levels.json");
/** @type {{ mtime: number, levels: { [name: string]: string[] } }} */
let degreeCache = { mtime: -1, levels: {} };
/** The degree levels of degree-levels.json, read at run time: the file is read again when it changes (no value is copied into the code). */
/** @returns {{ [name: string]: string[] }} */
export function degreeLevels() {
  let m = -1;
  try {
    m = statSync(DEGREE_FILE).mtimeMs;
  } catch {
    return {};
  }
  if (m !== degreeCache.mtime) {
    try {
      degreeCache = { mtime: m, levels: JSON.parse(readFileSync(DEGREE_FILE, "utf8")).levels || {} };
    } catch {
      degreeCache = { mtime: m, levels: {} };
    }
  }
  return degreeCache.levels;
}
/** @type {{ [typed: string]: string }} */
const DEGREE_ALIAS = { "bachelor's degree": "Bachelor", "master's degree": "Master", phd: "Doctorate" };
/** The degree level of a typed degree (its name, any case, or an alias), or null. */
export const degreeLevel = (/** @type {unknown} */ v) => {
  const l = String(v).trim().toLowerCase(),
    L = degreeLevels();
  const k = Object.keys(L).find(n => n.toLowerCase() === l) || DEGREE_ALIAS[l] || null;
  return k && Array.isArray(L[k]) && L[k].length ? k : null;
};

export const exactOnlyOf = (/** @type {{ fields?: unknown }} */ c) => wildPlan(c).exactOnly;
/** A company or past company (Z5): its exact name or its name followed by more words, lower case (live: "accenture" 869 exact, 525 followed
    by more words, 1,394 together of the 1,435 that contain the word; "proximus" 1 exact, 12,912 followed by more words). */
const nameClauses = (/** @type {string} */ field, /** @type {unknown} */ name) => {
  const l = String(name).trim().toLowerCase();
  return [{ term: { [field]: l } }, { prefix: { [field]: l + " " } }];
};
/* The field ids are those of a search on the screen (data.js groups). The saved docs do not hold the vendor's search mapping: a field inside a list (experience, education, languages) is
   searched by its dotted path, as for languages.name before this round. */
/** @type {{ [id: string]: { label: string, vendor: string[], when?: { [when: string]: { must: string[], mustNot?: string[] } } } }} */
export const FIELD_MAP = {
  titles: {
    label: "Job titles",
    vendor: ["job_title (43)"],
    when: {
      current: { must: ["job_title.text"] },
      any: { must: ["job_title.text", "experience.title.name.text"] },
      past: { must: ["experience.title.name.text"], mustNot: ["job_title.text"] }
    }
  },
  loc: {
    label: "Locations",
    vendor: ["location_name (89)", "location_locality (90)", "location_region (92)", "location_country (93)"]
  },
  zip: { label: "Postal code", vendor: ["location_postal_code (97)"] },
  comp: {
    label: "Companies",
    vendor: ["job_company_name (59)"],
    when: {
      current: { must: ["job_company_name"] },
      any: { must: ["job_company_name", "experience.company.name"] },
      past: { must: ["experience.company.name"], mustNot: ["job_company_name"] }
    }
  },
  pastco: { label: "Past companies", vendor: ["experience.company.name (158-161)"] },
  school: { label: "Schools", vendor: ["education.school.name (274-277)"] },
  degree: { label: "Degrees", vendor: ["education.degrees (297)"] },
  field: { label: "Fields of study", vendor: ["education.majors (302)"] },
  ind: { label: "Industries", vendor: ["industry (42)"] },
  level: { label: "Seniority", vendor: ["job_title_levels (47)"] },
  func: { label: "Function", vendor: ["job_title_role (44)", "job_title_sub_role (45)"] },
  lang: { label: "Spoken languages", vendor: ["languages.name (503-505)"] },
  skills: { label: "Skills and assessments", vendor: ["skills (131)"] },
  /* search-groups: a keyword is looked for in the five fields of KEY_FIELDS (the vendor's field list, evidence/pdl-fields.md lines in KEY_FIELDS) */
  key: {
    label: "Keywords",
    vendor: [
      "job_title (43)",
      "summary (107)",
      "skills (131)",
      "experience.title.name (197)",
      "experience.summary (211)"
    ]
  },
  years: { label: "Years of experience", vendor: ["inferred_years_experience (106)"] },
  yrsco: { label: "Years in current company", vendor: ["job_start_date (87)"] },
  csize: { label: "Company sizes", vendor: ["job_company_size (61)"] }
};
/* Fields of a search the vendor cannot search (LinkedIn or Moonshine only, or no value list in the saved docs): never sent, named in notSearched. */
/** @type {{ [id: string]: string }} */
export const NOT_SEARCHED = {
  yrspos: "Years in current position",
  plang: "Profile languages",
  emp: "Employment type",
  work: "Workplace types",
  ctype: "Company types",
  grad: "Year of graduation",
  spot: "Spotlights",
  net: "Network relationships",
  ract: "Recruiting activity",
  seen: "Hide previously viewed",
  rules: "Rules of contact"
};
/* ONE table: LIST_MAP.
   LIST_MAP: app value -> vendor value; for a function { role } (job_title_role) or { subrole } (job_title_sub_role); null = no clear
   vendor value: not sent, named in notSearched with the value. Industries: an app value is mapped only when its text is the vendor's
   (case, "&" and "and", commas aside). */
/** @type {{ [list: string]: string[] }} */
export const VENDOR_VALUES = {
  "level": ["cxo", "director", "entry", "manager", "owner", "partner", "senior", "training", "unpaid", "vp"],
  "role": [
    "advisory",
    "analyst",
    "creative",
    "education",
    "engineering",
    "finance",
    "fulfillment",
    "health",
    "hospitality",
    "human_resources",
    "legal",
    "manufacturing",
    "marketing",
    "operations",
    "partnerships",
    "product",
    "professional_service",
    "public_service",
    "research",
    "sales",
    "sales_engineering",
    "support",
    "trade",
    "unemployed"
  ],
  "subrole": [
    "academic",
    "account_executive",
    "account_management",
    "accounting",
    "accounting_services",
    "administrative",
    "advisor",
    "agriculture",
    "aides",
    "architecture",
    "artist",
    "board_member",
    "bookkeeping",
    "brand",
    "building_and_grounds",
    "business_analyst",
    "business_development",
    "chemical",
    "compliance",
    "construction",
    "consulting",
    "content",
    "corporate_development",
    "curation",
    "customer_success",
    "customer_support",
    "data_analyst",
    "data_engineering",
    "data_science",
    "dental",
    "devops",
    "doctor",
    "electric",
    "electrical",
    "emergency_services",
    "entertainment",
    "executive",
    "fashion",
    "financial",
    "fitness",
    "fraud",
    "graphic_design",
    "growth",
    "hair_stylist",
    "hardware",
    "health_and_safety",
    "human_resources",
    "implementation",
    "industrial",
    "information_technology",
    "insurance",
    "investment_banking",
    "investor",
    "investor_relations",
    "journalism",
    "judicial",
    "legal",
    "legal_services",
    "logistics",
    "machinist",
    "marketing_design",
    "marketing_services",
    "mechanic",
    "mechanical",
    "military",
    "network",
    "nursing",
    "partnerships",
    "pharmacy",
    "planning_and_analysis",
    "plumbing",
    "political",
    "primary_and_secondary",
    "procurement",
    "product_design",
    "product_management",
    "professor",
    "project_management",
    "protective_service",
    "qa_engineering",
    "quality_assurance",
    "realtor",
    "recruiting",
    "restaurants",
    "retail",
    "revenue_operations",
    "risk",
    "sales_development",
    "scientific",
    "security",
    "social_service",
    "software",
    "solutions_engineer",
    "strategy",
    "student",
    "talent_analytics",
    "therapy",
    "tour_and_travel",
    "training",
    "translation",
    "transport",
    "unemployed",
    "veterinarian",
    "warehouse",
    "web",
    "wellness"
  ],
  "size": ["1-10", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001-10000", "10001+"],
  "industry": [
    "accounting",
    "airlines/aviation",
    "alternative dispute resolution",
    "alternative medicine",
    "animation",
    "apparel & fashion",
    "architecture & planning",
    "arts and crafts",
    "automotive",
    "aviation & aerospace",
    "banking",
    "biotechnology",
    "broadcast media",
    "building materials",
    "business supplies and equipment",
    "capital markets",
    "chemicals",
    "civic & social organization",
    "civil engineering",
    "commercial real estate",
    "computer & network security",
    "computer games",
    "computer hardware",
    "computer networking",
    "computer software",
    "construction",
    "consumer electronics",
    "consumer goods",
    "consumer services",
    "cosmetics",
    "dairy",
    "defense & space",
    "design",
    "e-learning",
    "education management",
    "electrical/electronic manufacturing",
    "entertainment",
    "environmental services",
    "events services",
    "executive office",
    "facilities services",
    "farming",
    "financial services",
    "fine art",
    "fishery",
    "food & beverages",
    "food production",
    "fund-raising",
    "furniture",
    "gambling & casinos",
    "glass, ceramics & concrete",
    "government administration",
    "government relations",
    "graphic design",
    "health, wellness and fitness",
    "higher education",
    "hospital & health care",
    "hospitality",
    "human resources",
    "import and export",
    "individual & family services",
    "industrial automation",
    "information services",
    "information technology and services",
    "insurance",
    "international affairs",
    "international trade and development",
    "internet",
    "investment banking",
    "investment management",
    "judiciary",
    "law enforcement",
    "law practice",
    "legal services",
    "legislative office",
    "leisure, travel & tourism",
    "libraries",
    "logistics and supply chain",
    "luxury goods & jewelry",
    "machinery",
    "management consulting",
    "maritime",
    "market research",
    "marketing and advertising",
    "mechanical or industrial engineering",
    "media production",
    "medical devices",
    "medical practice",
    "mental health care",
    "military",
    "mining & metals",
    "motion pictures and film",
    "museums and institutions",
    "music",
    "nanotechnology",
    "newspapers",
    "non-profit organization management",
    "oil & energy",
    "online media",
    "outsourcing/offshoring",
    "package/freight delivery",
    "packaging and containers",
    "paper & forest products",
    "performing arts",
    "pharmaceuticals",
    "philanthropy",
    "photography",
    "plastics",
    "political organization",
    "primary/secondary education",
    "printing",
    "professional training & coaching",
    "program development",
    "public policy",
    "public relations and communications",
    "public safety",
    "publishing",
    "railroad manufacture",
    "ranching",
    "real estate",
    "recreational facilities and services",
    "religious institutions",
    "renewables & environment",
    "research",
    "restaurants",
    "retail",
    "security and investigations",
    "semiconductors",
    "shipbuilding",
    "sporting goods",
    "sports",
    "staffing and recruiting",
    "supermarkets",
    "telecommunications",
    "textiles",
    "think tanks",
    "tobacco",
    "translation and localization",
    "transportation/trucking/railroad",
    "utilities",
    "venture capital & private equity",
    "veterinary",
    "warehousing",
    "wholesale",
    "wine and spirits",
    "wireless",
    "writing and editing"
  ]
};
/** @type {{ [id: string]: { [name: string]: string | ByRole | BySub | null } }} */
export const LIST_MAP = {
  level: {
    "Unpaid": "unpaid",
    "Training": "training",
    "Entry-level": "entry",
    "Senior": "senior",
    "Manager": "manager",
    "Director": "director",
    "Vice President (VP)": "vp",
    "Chief X Officer (CxO)": "cxo",
    "Partner": "partner",
    "Owner": "owner"
  },
  func: {
    "Accounting / Auditing": { "subrole": "accounting" },
    "Administrative": { "subrole": "administrative" },
    "Advertising": null,
    "Analyst": { "role": "analyst" },
    "Art / Creative": { "role": "creative" },
    "Business Development": { "subrole": "business_development" },
    "Consulting": { "subrole": "consulting" },
    "Customer Service": { "subrole": "customer_support" },
    "Distribution": null,
    "Design": null,
    "Education": { "role": "education" },
    "Engineering": { "role": "engineering" },
    "Finance": { "role": "finance" },
    "General Business": null,
    "HealthCare Provider": { "role": "health" },
    "Human Resources": { "role": "human_resources" },
    "Information Technology": { "subrole": "information_technology" },
    "Legal": { "role": "legal" },
    "Management": null,
    "Manufacturing": { "role": "manufacturing" },
    "Marketing": { "role": "marketing" },
    "Other": null,
    "Public Relations": null,
    "Purchasing": { "subrole": "procurement" },
    "Product Management": { "subrole": "product_management" },
    "Project Management": { "subrole": "project_management" },
    "Production": null,
    "Quality Assurance": { "subrole": "quality_assurance" },
    "Research": { "role": "research" },
    "Sales": { "role": "sales" },
    "Science": { "subrole": "scientific" },
    "Strategy / Planning": { "subrole": "strategy" },
    "Supply Chain": { "subrole": "logistics" },
    "Training": { "subrole": "training" },
    "Writing / Editing": null
  },
  csize: {
    "Self-employed": null,
    "1-10 employees": "1-10",
    "11-50 employees": "11-50",
    "51-200 employees": "51-200",
    "201-500 employees": "201-500",
    "501-1000 employees": "501-1000",
    "1001-5000 employees": "1001-5000",
    "5001-10,000 employees": "5001-10000",
    "10,001+ employees": "10001+"
  },
  ind: {
    "Accommodation and Food Services": null,
    "Food and Beverage Services": null,
    "Bars, Taverns, and Nightclubs": null,
    "Caterers": null,
    "Mobile Food Services": null,
    "Restaurants": "restaurants",
    "Hospitality": "hospitality",
    "Bed-and-Breakfasts, Hostels, Homestays": null,
    "Hotels and Motels": null,
    "Administrative and Support Services": null,
    "Collection Agencies": null,
    "Events Services": "events services",
    "Facilities Services": "facilities services",
    "Fundraising": null,
    "Office Administration": null,
    "Security and Investigations": "security and investigations",
    "Staffing and Recruiting": "staffing and recruiting",
    "Telephone Call Centers": null,
    "Translation and Localization": "translation and localization",
    "Travel Arrangements": null,
    "Writing and Editing": "writing and editing",
    "Construction": "construction",
    "Building Construction": null,
    "Civil Engineering": "civil engineering",
    "Specialty Trade Contractors": null,
    "Consumer Services": "consumer services",
    "Civic and Social Organizations": null,
    "Household Services": null,
    "Non-profit Organizations": null,
    "Personal and Laundry Services": null,
    "Philanthropic Fundraising Services": null,
    "Religious Institutions": "religious institutions",
    "Repair and Maintenance": null,
    "Education": null,
    "E-Learning Providers": null,
    "Higher Education": "higher education",
    "Primary and Secondary Education": null,
    "Professional Training and Coaching": "professional training & coaching",
    "Technical and Vocational Training": null,
    "Entertainment Providers": null,
    "Artists and Writers": null,
    "Museums, Historical Sites, and Zoos": null,
    "Historical Sites": null,
    "Museums": null,
    "Zoos and Botanical Gardens": null,
    "Musicians": null,
    "Performing Arts and Spectator Sports": null,
    "Circuses and Magic Shows": null,
    "Dance Companies": null,
    "Performing Arts": "performing arts",
    "Theater Companies": null,
    "Recreational Facilities": null,
    "Amusement Parks and Arcades": null,
    "Gambling Facilities and Casinos": null,
    "Golf Courses and Country Clubs": null,
    "Skiing Facilities": null,
    "Wellness and Fitness Services": null,
    "Spectator Sports": null,
    "Racetracks": null,
    "Sports Teams and Clubs": null,
    "Farming, Ranching, Forestry": null,
    "Farming": "farming",
    "Ranching and Fisheries": null,
    "Forestry and Logging": null,
    "Financial Services": "financial services",
    "Capital Markets": "capital markets",
    "Investment Advice": null,
    "Investment Banking": "investment banking",
    "Investment Management": "investment management",
    "Securities and Commodity Exchanges": null,
    "Venture Capital and Private Equity Principals": null,
    "Credit Intermediation": null,
    "Banking": "banking",
    "International Trade and Development": "international trade and development",
    "Loan Brokers": null,
    "Savings Institutions": null,
    "Funds and Trusts": null,
    "Insurance and Employee Benefit Funds": null,
    "Pension Funds": null,
    "Trusts and Estates": null,
    "Insurance": "insurance",
    "Claims Adjusting, Actuarial Services": null,
    "Insurance Agencies and Brokerages": null,
    "Insurance Carriers": null,
    "Government Administration": "government administration",
    "Administration of Justice": null,
    "Correctional Institutions": null,
    "Courts of Law": null,
    "Fire Protection": null,
    "Law Enforcement": "law enforcement",
    "Public Safety": "public safety",
    "Economic Programs": null,
    "Transportation Programs": null,
    "Utilities Administration": null,
    "Environmental Quality Programs": null,
    "Air, Water, and Waste Program Management": null,
    "Conservation Programs": null,
    "Health and Human Services": null,
    "Education Administration Programs": null,
    "Public Assistance Programs": null,
    "Public Health": null,
    "Housing and Community Development": null,
    "Community Development and Urban Planning": null,
    "Housing Programs": null,
    "Military and International Affairs": null,
    "Armed Forces": null,
    "International Affairs": "international affairs",
    "Public Policy": "public policy",
    "Public Policy Offices": null,
    "Executive Offices": null,
    "Legislative Offices": null,
    "Space Research and Technology": null,
    "Holding Companies": null,
    "Hospitals and Health Care": null,
    "Community Services": null,
    "Hospitals": null,
    "Individual and Family Services": "individual & family services",
    "Medical Practices": null,
    "Nursing Homes and Residential Care Facilities": null,
    "Manufacturing": null,
    "Apparel Manufacturing": null,
    "Fashion Accessories Manufacturing": null,
    "Appliances, Electrical, and Electronics Manufacturing": null,
    "Electric Lighting Equipment Manufacturing": null,
    "Electrical Equipment Manufacturing": null,
    "Household Appliance Manufacturing": null,
    "Chemical Manufacturing": null,
    "Agricultural Chemical Manufacturing": null,
    "Artificial Rubber and Synthetic Fiber Manufacturing": null,
    "Chemical Raw Materials Manufacturing": null,
    "Paint, Coating, and Adhesive Manufacturing": null,
    "Personal Care Product Manufacturing": null,
    "Pharmaceutical Manufacturing": null,
    "Soap and Cleaning Product Manufacturing": null,
    "Computers and Electronics Manufacturing": null,
    "Audio and Video Equipment Manufacturing": null,
    "Communications Equipment Manufacturing": null,
    "Computer Hardware Manufacturing": null,
    "Magnetic and Optical Media Manufacturing": null,
    "Measuring and Control Instrument Manufacturing": null,
    "Semiconductor Manufacturing": null,
    "Fabricated Metal Products": null,
    "Architectural and Structural Metal Manufacturing": null,
    "Boilers, Tanks, and Shipping Container Manufacturing": null,
    "Construction Hardware Manufacturing": null,
    "Cutlery and Handtool Manufacturing": null,
    "Metal Treatments": null,
    "Metal Valve, Ball, and Roller Manufacturing": null,
    "Spring and Wire Product Manufacturing": null,
    "Turned Products and Fastener Manufacturing": null,
    "Food and Beverage Manufacturing": null,
    "Animal Feed Manufacturing": null,
    "Baked Goods Manufacturing": null,
    "Beverage Manufacturing": null,
    "Dairy Product Manufacturing": null,
    "Fruit and Vegetable Preserves Manufacturing": null,
    "Meat Products Manufacturing": null,
    "Seafood Product Manufacturing": null,
    "Sugar and Confectionery Product Manufacturing": null,
    "Furniture and Home Furnishings Manufacturing": null,
    "Household and Institutional Furniture Manufacturing": null,
    "Mattress and Blinds Manufacturing": null,
    "Office Furniture and Fixtures Manufacturing": null,
    "Glass, Ceramics and Concrete Manufacturing": null,
    "Abrasives and Nonmetallic Minerals Manufacturing": null,
    "Clay and Refractory Products Manufacturing": null,
    "Glass Product Manufacturing": null,
    "Lime and Gypsum Products Manufacturing": null,
    "Leather Product Manufacturing": null,
    "Footwear Manufacturing": null,
    "Women's Handbag Manufacturing": null,
    "Machinery Manufacturing": null,
    "Agriculture, Construction, Mining Machinery Manufacturing": null,
    "Automation Machinery Manufacturing": null,
    "Commercial and Service Industry Machinery Manufacturing": null,
    "Engines and Power Transmission Equipment Manufacturing": null,
    "HVAC and Refrigeration Equipment Manufacturing": null,
    "Industrial Machinery Manufacturing": null,
    "Metalworking Machinery Manufacturing": null,
    "Medical Equipment Manufacturing": null,
    "Oil and Coal Product Manufacturing": null,
    "Paper and Forest Product Manufacturing": null,
    "Plastics and Rubber Product Manufacturing": null,
    "Packaging and Containers Manufacturing": null,
    "Plastics Manufacturing": null,
    "Rubber Products Manufacturing": null,
    "Primary Metal Manufacturing": null,
    "Printing Services": null,
    "Sporting Goods Manufacturing": null,
    "Textile Manufacturing": null,
    "Tobacco Manufacturing": null,
    "Transportation Equipment Manufacturing": null,
    "Aviation and Aerospace Component Manufacturing": null,
    "Defense and Space Manufacturing": null,
    "Motor Vehicle Manufacturing": null,
    "Motor Vehicle Parts Manufacturing": null,
    "Railroad Equipment Manufacturing": null,
    "Shipbuilding": "shipbuilding",
    "Wood Product Manufacturing": null,
    "Oil, Gas, and Mining": null,
    "Mining": null,
    "Oil and Gas": null,
    "Professional Services": null,
    "Accounting": "accounting",
    "Advertising Services": null,
    "Government Relations Services": null,
    "Market Research": "market research",
    "Photography": "photography",
    "Public Relations and Communications Services": null,
    "Architecture and Planning": "architecture & planning",
    "Business Consulting and Services": null,
    "Environmental Services": "environmental services",
    "Human Resources Services": null,
    "Marketing Services": null,
    "Operations Consulting": null,
    "Outsourcing and Offshoring Consulting": null,
    "Strategic Management Services": null,
    "Design Services": null,
    "Graphic Design": "graphic design",
    "Interior Design": null,
    "Engineering Services": null,
    "IT Services and IT Consulting": null,
    "Computer and Network Security": "computer & network security",
    "IT System Custom Software Development": null,
    "IT System Data Services": null,
    "IT System Design Services": null,
    "IT System Installation and Disposal": null,
    "IT System Operations and Maintenance": null,
    "IT System Testing and Evaluation": null,
    "IT System Training and Support": null,
    "Legal Services": "legal services",
    "Alternative Dispute Resolution": "alternative dispute resolution",
    "Law Practice": "law practice",
    "Research Services": null,
    "Biotechnology Research": null,
    "Nanotechnology Research": null,
    "Think Tanks": "think tanks",
    "Services for Renewable Energy": null,
    "Veterinary Services": null,
    "Real Estate and Equipment Rental Services": null,
    "Equipment Rental Services": null,
    "Real Estate": "real estate",
    "Retail": "retail",
    "Food and Beverage Retail": null,
    "Online and Mail Order Retail": null,
    "Retail Apparel and Fashion": null,
    "Retail Appliances, Electrical, and Electronic Equipment": null,
    "Retail Art Dealers": null,
    "Retail Art Supplies": null,
    "Retail Books and Printed News": null,
    "Retail Building Materials and Garden Equipment": null,
    "Retail Florists": null,
    "Retail Furniture and Home Furnishings": null,
    "Retail Gasoline": null,
    "Retail Health and Personal Care Products": null,
    "Retail Luxury Goods and Jewelry": null,
    "Retail Motor Vehicles": null,
    "Retail Musical Instruments": null,
    "Retail Office Equipment": null,
    "Retail Office Supplies and Gifts": null,
    "Retail Recyclable Materials & Used Merchandise": null,
    "Technology, Information and Media": null,
    "Book and Periodical Publishing": null,
    "Broadcast Media Production and Distribution": null,
    "Data Infrastructure and Analytics": null,
    "Information Services": "information services",
    "Internet Marketplace Platforms": null,
    "Movies, Videos, and Sound": null,
    "Social Networking Platforms": null,
    "Telecommunications": "telecommunications",
    "Software Development": null,
    "Computer Games": "computer games",
    "Transportation, Logistics, Supply Chain and Storage": null,
    "Freight and Package Transportation": null,
    "Ground Passenger Transportation": null,
    "Maritime Transportation": null,
    "Pipeline Transportation": null,
    "Postal Services": null,
    "Rail Transportation": null,
    "Truck Transportation": null,
    "Warehousing": "warehousing",
    "Warehousing and Storage": null,
    "Utilities": "utilities",
    "Electric Power Generation": null,
    "Electric Power Transmission, Control, and Distribution": null,
    "Natural Gas Distribution": null,
    "Water, Waste, Steam, and Air Conditioning Services": null,
    "Wholesale": "wholesale",
    "Wholesale Alcoholic Beverages": null,
    "Wholesale Apparel and Sewing Supplies": null,
    "Wholesale Appliances, Electrical, and Electronics": null,
    "Wholesale Building Materials": null,
    "Wholesale Chemical and Allied Products": null,
    "Wholesale Computer Equipment": null,
    "Wholesale Drugs and Sundries": null,
    "Wholesale Food and Beverage": null,
    "Wholesale Footwear": null,
    "Wholesale Furniture and Home Furnishings": null,
    "Wholesale Hardware, Plumbing, Heating Equipment": null,
    "Wholesale Import and Export": null,
    "Wholesale Luxury Goods and Jewelry": null,
    "Wholesale Machinery": null,
    "Wholesale Metals and Minerals": null,
    "Wholesale Motor Vehicles and Parts": null,
    "Wholesale Paper Products": null,
    "Wholesale Petroleum and Petroleum Products": null,
    "Wholesale Photography Equipment and Supplies": null,
    "Wholesale Raw Farm Products": null,
    "Wholesale Recyclable Materials": null
  }
};
/* Older labels of the same lists (data.js groups) and a free text equal to a vendor value are read too. */
/** @type {{ [typed: string]: string }} */
const LEVEL_ALIAS = { entry: "entry", vp: "vp", cxo: "cxo" };
/* The vendor's company size buckets (the example record holds "10001+"), from the screen's labels. */
/** @type {{ [typed: string]: string }} */
const CSIZE = {
  "1 to 10": "1-10",
  "11 to 50": "11-50",
  "51 to 200": "51-200",
  "201 to 500": "201-500",
  "501 to 1,000": "501-1000",
  "1,001 to 5,000": "1001-5000",
  "5,001 to 10,000": "5001-10000",
  "10,001 or more": "10001+"
};
const lower = (/** @type {string[]} */ xs) => xs.map(x => x.toLowerCase());
/** One list value of the app -> { level|size|industry: vendor value } or { role } or { subrole }, null (not searched), or undefined (free text). */
/** @param {string} id @param {unknown} v @returns {ByValue | ByRole | BySub | null | undefined} */
function vendorOf(id, v) {
  const t = String(v).trim(),
    l = t.toLowerCase(),
    M = LIST_MAP[id] || {};
  if (Object.hasOwn(M, t)) return M[t] == null ? null : typeof M[t] === "string" ? { value: M[t] } : M[t];
  if (id === "level") {
    const x = LEVEL_ALIAS[l] || (VENDOR_VALUES.level.includes(l) ? l : null);
    return x ? { value: x } : null;
  }
  if (id === "func")
    return VENDOR_VALUES.role.includes(l)
      ? { role: l }
      : VENDOR_VALUES.subrole.includes(l.replace(/ /g, "_"))
        ? { subrole: l.replace(/ /g, "_") }
        : null;
  if (id === "csize") {
    const x = CSIZE[t] || (VENDOR_VALUES.size.includes(l) ? l : null);
    return x ? { value: x } : null;
  }
  if (id === "ind")
    return VENDOR_VALUES.industry.includes(l) ? { value: l } : undefined; /* free text: searched as text, as before */
  return undefined;
}
const LISTED = ["level", "func", "csize", "ind"];
/** The values of a list field split: vendor values to send, app values with no vendor value, free text (industries only). */
function split(/** @type {string} */ id, /** @type {string[]} */ vals) {
  /** @type {{ values: string[], roles: string[], subroles: string[], skipped: string[], free: string[] }} */
  const out = { values: [], roles: [], subroles: [], skipped: [], free: [] };
  for (const v of vals) {
    const m = vendorOf(id, v);
    if (m === null) out.skipped.push(v);
    else if (m === undefined) out.free.push(v);
    else if (m.role !== undefined) out.roles.push(m.role);
    else if (m.subrole !== undefined) out.subroles.push(m.subrole);
    else out.values.push(m.value);
  }
  /** @type {("values" | "roles" | "subroles")[]} */
  const pools = ["values", "roles", "subroles"];
  for (const k of pools) out[k] = [...new Set(out[k])];
  return out;
}
const PLACE_FIELDS = ["location_name", "location_locality", "location_region", "location_country"];
const postCode = (/** @type {string} */ v) => {
  const m = /^[A-Za-z0-9]+(?:[ -][A-Za-z0-9]+)?/.exec(v.trim());
  const t = m ? m[0] : v.trim();
  return /\d/.test(t.split(" ")[0]) ? t.split(" ")[0] : t;
};
/** @param {unknown} r @returns {[number | null, number | null] | null} */
const rangeOf = r => (Array.isArray(r) && r.length === 2 ? [num(r[0]), num(r[1])] : null);
export const WHEN_FIELDS = ["titles", "comp"];
export const whenOf = (/** @type {unknown} */ v) => (v === "past" || v === "any" ? v : "current");
/* fields.key may carry `groups`: a list of groups, each a list of words or phrases. Each group is ONE must
   condition ("at least one word of this group"), so a person matches every group. Without groups, inc keeps its meaning (one group).
   Limits (docs/CONSTANTS.md row 16): at most KEY_GROUPS_MAX groups, KEY_GROUP_WORDS_MAX words a group, KEY_WORD_CHARS_MAX characters a
   word; a word over a limit is dropped and counted (the answer's keywordsCut, as excludeCut); an empty word or group is dropped silently,
   as list() drops an empty value. Words are compared in lower case; doubles are removed inside a group. */
export const KEY_GROUPS_MAX = 8;
export const KEY_GROUP_WORDS_MAX = 40;
export const KEY_WORD_CHARS_MAX = 60;
/* A phrase clause on each: one word or a phrase of words in that order. */
export const KEY_FIELDS = ["job_title.text", "summary", "skills", "experience.title.name.text", "experience.summary"];
/** The clauses of one keyword: a phrase on each field of KEY_FIELDS, lower case. */
export const keyClauses = (/** @type {unknown} */ w) =>
  KEY_FIELDS.map(f => ({ match_phrase: { [f]: String(w).toLowerCase() } }));
/** One keyword condition: at least one word of the list, in any field of KEY_FIELDS. */
export const keyCondition = (/** @type {string[]} */ words) => ({ bool: { should: words.flatMap(keyClauses) } });
const keyWord = (/** @type {unknown} */ v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
/** One group's words cleaned and limited; what a limit leaves out is added to `cut`. */
function keyGroup(/** @type {unknown} */ raw, /** @type {{ groups: number, words: number, long: number }} */ cut) {
  /** @type {string[]} */
  const out = [];
  const seen = new Set();
  for (const v of Array.isArray(raw) ? raw : []) {
    const w = keyWord(v);
    if (!w) continue;
    if (w.length > KEY_WORD_CHARS_MAX) {
      cut.long += 1;
      continue;
    }
    const l = w.toLowerCase();
    if (seen.has(l)) continue;
    seen.add(l);
    if (out.length >= KEY_GROUP_WORDS_MAX) {
      cut.words += 1;
      continue;
    }
    out.push(w);
  }
  return out;
}
/** The keyword groups of a search: { groups: [[word]] | null, cut: { groups, words, long } }. `loose`: keywords given outside the groups
    (inc, the old key); those that are in no group make one more group, last (today's meaning of inc). No group left: groups null. */
export function keyGroupsOf(/** @type {unknown} */ groups, /** @type {unknown[]} */ loose = []) {
  const cut = { groups: 0, words: 0, long: 0 };
  if (!Array.isArray(groups)) return { groups: null, cut };
  /** @type {string[][]} */
  const out = [];
  for (const g of groups) {
    const w = keyGroup(g, cut);
    if (w.length) out.push(w);
  }
  if (!out.length) return { groups: null, cut };
  const inGroups = new Set(out.flat().map(w => w.toLowerCase()));
  const rest = keyGroup(
    loose.filter(k => typeof k === "string" && !inGroups.has(keyWord(k).toLowerCase())),
    cut
  );
  if (rest.length) out.push(rest);
  if (out.length > KEY_GROUPS_MAX) {
    cut.groups += out.length - KEY_GROUPS_MAX;
    out.length = KEY_GROUPS_MAX;
  }
  return { groups: out, cut };
}
/** What the limits of the keyword groups left out of a request body's criteria: { groups, words, long }, or null when nothing. */
export function keywordsCutOf(/** @type {unknown} */ rawCriteria) {
  /** @type {Record<string, unknown>} */
  const raw = isRec(rawCriteria) ? rawCriteria : {};
  const f = isRec(raw.fields) && !Array.isArray(raw.fields) ? raw.fields : null;
  const k = f && isRec(f.key) ? f.key : null;
  if (!k || !Array.isArray(k.groups)) return null;
  const { cut } = keyGroupsOf(k.groups, [...list(raw.keywords), ...list(k.inc)]);
  return cut.groups || cut.words || cut.long ? cut : null;
}
/** The fields of body.criteria.fields, cleaned: { <id>: { inc, exc, range, when?, groups? } }; when only on titles and comp, only when past
    or any; groups only on key (keyGroupsOf, the loose keywords joined in buildQuery). */
export function cleanFields(/** @type {unknown} */ v) {
  /** @type {Fields} */
  const out = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [id, f] of Object.entries(v).slice(0, 60)) {
    if (!/^[a-z0-9_-]{1,30}$/.test(id) || !f || typeof f !== "object") continue;
    /** @type {Field} */
    const x = { inc: list(f.inc), exc: list(f.exc), range: rangeOf(f.range) };
    if (WHEN_FIELDS.includes(id) && whenOf(f.when) !== "current") x.when = f.when;
    if (
      id === "titles" &&
      f.employer &&
      typeof f.employer === "object" &&
      Object.hasOwn(ROLE_CONCEPTS, f.employer.concept)
    )
      x.employer = { concept: f.employer.concept };
    if (x.range && x.range[0] == null && x.range[1] == null) x.range = null;
    if (id === "key") {
      const g = keyGroupsOf(f.groups).groups;
      if (g) x.groups = g;
    }
    if (x.inc.length || x.exc.length || x.range || x.groups) out[id] = x;
  }
  return out;
}
const uniq = (/** @type {string[]} */ xs) => {
  const seen = new Set();
  return xs.filter(x => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** The usual job title word of a vendor level, used to rank (never to filter). */
/* true = a filter: inside the field its values are alternatives, across fields all must hold. false = switched off:
   not sent at all (not as a filter, not as an exclusion, never as a silent ranking clause) and named in notSearched. A request without fields (an old caller) is not affected. */
/** @type {{ [id: string]: boolean }} */
export const FILTERS = { skills: true, lang: true, key: true, ind: true, level: true };
/* Seniority filters on the vendor's level alone. */

export function employerClause(
  /** @type {{ industries: readonly string[], subroles: readonly string[] } | null | undefined} */ row,
  /** @type {unknown} */ when
) {
  if (!row) return null;
  const cur = whenOf(when) === "current";
  return {
    bool: {
      must: [
        { terms: { [cur ? "industry" : "experience.company.industry"]: [...row.industries] } },
        { terms: { [cur ? "job_title_sub_role" : "experience.title.sub_role"]: [...row.subroles] } }
      ]
    }
  };
}
/** @param {Criteria} c @returns {Query} */
export function buildQuery(c) {
  const F = cleanFields(c.fields),
    inc = (/** @type {string} */ id) => (F[id] ? F[id].inc : []),
    exc = (/** @type {string} */ id) => (F[id] ? F[id].exc : []);
  const titles = uniq([...c.titles, ...inc("titles")]),
    locations = uniq([...c.locations, ...inc("loc")]),
    companies = uniq([...c.companies, ...inc("comp")]);
  const skills = uniq([...c.skills, ...inc("skills")]),
    keywords = uniq([...c.keywords, ...inc("key")]),
    languages = uniq([...c.languages, ...inc("lang")]);
  /* Without fields
     (an old caller), the old key works as before. */
  const withF = c.fields != null && typeof c.fields === "object" && !Array.isArray(c.fields);
  const indSplit = split("ind", withF ? uniq([...c.industries, ...inc("ind")]) : []),
    industries = withF ? [] : uniq(c.industries);
  const yr = F.years && F.years.range ? F.years.range : null;
  /** @type {Clause[]} */
  const must = [];
  /** @type {Clause[]} */
  const should = [];
  /** @type {Clause[]} */
  const mustNot = [];
  const plan = withF ? wildPlan(c) : null;
  const tWhen = whenOf(F.titles && F.titles.when),
    cWhen = whenOf(F.comp && F.comp.when);
  const mpT = (/** @type {string} */ f) => ({ match_phrase: { "job_title.text": f } }),
    mpX = (/** @type {string} */ f) => ({ match_phrase: { "experience.title.name.text": f } });
  const emp = F.titles && F.titles.employer ? employerClause(ROLE_CONCEPTS[F.titles.employer.concept], tWhen) : null,
    withEmp = (/** @type {Clause[]} */ xs) => (emp ? [...xs, emp] : xs);
  if (plan) {
    const forms = [...new Set(titleForms(titles).map(wildValue).filter(Boolean))],
      or = forms.map(mpT);
    if (or.length && tWhen === "current")
      must.push(or.length === 1 && !emp ? or[0] : { bool: { should: withEmp(or) } });
    else if (or.length && tWhen === "any")
      must.push({ bool: { should: withEmp(forms.flatMap(f => [mpT(f), mpX(f)])) } });
    else if (or.length) {
      must.push({ bool: { should: withEmp(forms.map(mpX)) } });
      mustNot.push(...or);
    }
  } else if (titles.length)
    must.push({ bool: { should: titleForms(titles).map(f => ({ match_phrase: { job_title: f } })) } });
  if (locations.length || inc("zip").length)
    must.push({
      bool: {
        should: [
          ...lower(locations).flatMap(l => PLACE_FIELDS.map(f => ({ match: { [f]: l } }))),
          ...inc("zip").map(z => ({ match: { location_postal_code: postCode(z) } }))
        ]
      }
    });
  if (yr && (yr[0] != null || yr[1] != null))
    must.push({
      range: {
        inferred_years_experience: {
          ...(yr[0] != null ? { gte: yr[0] } : {}),
          ...(yr[1] != null ? { lte: yr[1] } : {})
        }
      }
    });
  else if (c.yearsMin != null) must.push({ range: { inferred_years_experience: { gte: c.yearsMin } } });
  if (plan) {
    if (companies.length) {
      const cur = companies.flatMap(n => nameClauses("job_company_name", n)),
        past = companies.flatMap(n => nameClauses("experience.company.name", n));
      if (cWhen === "current") must.push({ bool: { should: cur } });
      else if (cWhen === "any") must.push({ bool: { should: [...cur, ...past] } });
      else {
        must.push({ bool: { should: past } });
        mustNot.push(...cur);
      }
    }
    if (inc("pastco").length)
      must.push({ bool: { should: uniq(inc("pastco")).flatMap(n => nameClauses("experience.company.name", n)) } });
  } else {
    if (companies.length) must.push(anyOf("job_company_name", companies));
    if (inc("pastco").length) must.push(anyOf("experience.company.name", lower(inc("pastco"))));
  }
  if (inc("school").length) must.push(anyOf("education.school.name", lower(inc("school"))));
  if (inc("degree").length) {
    if (plan) {
      /** @type {Clause[]} */
      const or = [];
      for (const v of uniq(inc("degree"))) {
        const lv = degreeLevel(v);
        or.push(
          lv
            ? { terms: { "education.degrees": degreeLevels()[lv] } }
            : { match: { "education.degrees": v.toLowerCase() } }
        );
      }
      must.push({ bool: { should: or } });
    } else must.push(anyOf("education.degrees", lower(inc("degree"))));
  }
  if (plan) {
    const cats = [...new Set(inc("field").flatMap(v => studyCategory(v) || []))];
    const or = [
      ...cats.map(k => ({ terms: { "education.majors": STUDY_CATEGORIES[k] } })),
      ...plan.studies.wild.map(w => ({ wildcard: { "education.majors": `*${w}*` } })),
      ...plan.studies.exact.map(w => ({ match: { "education.majors": w } }))
    ];
    if (or.length) must.push({ bool: { should: or } });
  } else if (inc("field").length) must.push(anyOf("education.majors", lower(inc("field"))));
  /* The level and its usual title word are ranking clauses. A left-out seniority still excludes. */
  {
    const lv = split("level", inc("level"));
    if (FILTERS.level && lv.values.length) must.push({ terms: { job_title_levels: lv.values } });
  }
  {
    const fn = split("func", inc("func")),
      or = [
        ...(fn.roles.length ? [{ terms: { job_title_role: fn.roles } }] : []),
        ...(fn.subroles.length ? [{ terms: { job_title_sub_role: fn.subroles } }] : [])
      ];
    if (or.length === 1) must.push(or[0]);
    else if (or.length) must.push({ bool: { should: or } });
  }
  if (F.yrsco && F.yrsco.range) {
    const [lo, hi] = F.yrsco.range;
    const r = {
      ...(hi != null ? { gte: `now-${hi}y/d` } : {}),
      ...(lo != null && lo > 0 ? { lte: `now-${lo}y/d` } : {})
    };
    if (Object.keys(r).length) must.push({ range: { job_start_date: r } });
  }
  {
    const cs = split("csize", inc("csize"));
    if (cs.values.length) must.push({ terms: { job_company_size: cs.values } });
  }
  /*
     Without fields (an old caller) they rank as before. */
  const anyOfClauses = (/** @type {Clause[]} */ or) => (or.length === 1 ? or[0] : { bool: { should: or } });
  if (withF) {
    if (FILTERS.skills && skills.length)
      must.push(anyOfClauses(skills.map(v => ({ term: { skills: v.toLowerCase() } }))));
    if (FILTERS.lang && languages.length)
      must.push(anyOfClauses(languages.map(v => ({ term: { "languages.name": v.toLowerCase() } }))));
    /* search-groups: with groups, one condition per group (the loose keywords in no group are one more group); without, one
       condition for every keyword, as before; each keyword is looked for in the fields of KEY_FIELDS */
    if (FILTERS.key) {
      const kg = keyGroupsOf(F.key && F.key.groups, keywords).groups;
      if (kg) for (const g of kg) must.push(keyCondition(g));
      else if (keywords.length) must.push(keyCondition(keywords));
    }
    if (FILTERS.ind && (indSplit.values.length || indSplit.free.length))
      must.push(
        anyOfClauses([
          ...indSplit.values.map(v => ({ term: { industry: v } })),
          ...indSplit.free.map(v => ({ match: { industry: v } }))
        ])
      );
  } else {
    for (const v of skills) should.push({ term: { skills: v.toLowerCase() } });
    for (const k of keywords) should.push({ match: { job_title: k } }, { match: { summary: k } });
    for (const v of languages) should.push({ term: { "languages.name": v.toLowerCase() } });
    for (const v of industries) should.push({ match: { industry: v } });
  }
  /* a left-out value excludes (must_not) */
  if (plan) {
    for (const w of [...new Set(exc("titles").map(wildValue).filter(Boolean))])
      mustNot.push({ match_phrase: { "job_title.text": w } });
  } else for (const t of exc("titles")) mustNot.push({ match_phrase: { job_title: t.toLowerCase() } });
  for (const l of lower(exc("loc"))) for (const f of PLACE_FIELDS) mustNot.push({ match: { [f]: l } });
  for (const z of exc("zip")) mustNot.push({ match: { location_postal_code: postCode(z) } });
  if (plan) {
    for (const v of uniq(exc("comp"))) mustNot.push(...nameClauses("job_company_name", v));
    for (const v of uniq(exc("pastco"))) mustNot.push(...nameClauses("experience.company.name", v));
  } else {
    for (const v of lower(exc("comp"))) mustNot.push({ match: { job_company_name: v } });
    for (const v of lower(exc("pastco"))) mustNot.push({ match: { "experience.company.name": v } });
  }
  if (FILTERS.ind) {
    const ix = split("ind", exc("ind"));
    for (const v of ix.values) mustNot.push({ term: { industry: v } });
    for (const v of lower(ix.free)) mustNot.push({ match: { industry: v } });
  }
  if (FILTERS.skills) for (const v of lower(exc("skills"))) mustNot.push({ term: { skills: v } });
  if (FILTERS.lang) for (const v of lower(exc("lang"))) mustNot.push({ term: { "languages.name": v } });
  if (FILTERS.key)
    for (const v of uniq(exc("key")))
      mustNot.push(...keyClauses(v)); /* search-groups: the same fields as an included keyword */
  for (const v of lower(exc("school"))) mustNot.push({ match: { "education.school.name": v } });
  for (const v of uniq(exc("degree"))) {
    const lv = plan ? degreeLevel(v) : null;
    mustNot.push(
      lv ? { terms: { "education.degrees": degreeLevels()[lv] } } : { match: { "education.degrees": v.toLowerCase() } }
    );
  }
  for (const v of lower(exc("field"))) mustNot.push({ match: { "education.majors": v } });
  {
    const lv = split("level", exc("level"));
    if (FILTERS.level && lv.values.length) mustNot.push({ terms: { job_title_levels: lv.values } });
  }
  {
    const fn = split("func", exc("func"));
    if (fn.roles.length) mustNot.push({ terms: { job_title_role: fn.roles } });
    if (fn.subroles.length) mustNot.push({ terms: { job_title_sub_role: fn.subroles } });
  }
  {
    const cs = split("csize", exc("csize"));
    if (cs.values.length) mustNot.push({ terms: { job_company_size: cs.values } });
  }
  /** @type {Query} */
  const q = { bool: { must } };
  if (should.length) q.bool.should = should;
  if (mustNot.length) q.bool.must_not = mustNot;
  return q;
}
/** The fields given a value that the vendor cannot search: [{ id, label }]. */
/** @type {{ [id: string]: "skills" | "languages" | "keywords" | "industries" }} */
const OLD_KEY = { skills: "skills", lang: "languages", key: "keywords", ind: "industries" };
export function notSearchedOf(
  /** @type {unknown} */ fields,
  /** @type {Partial<Pick<Criteria, "skills" | "languages" | "keywords" | "industries">>} */ c = {}
) {
  const F = cleanFields(fields);
  /** @type {{ id: string, label: string, values?: string[] }[]} */
  const out = [];
  /* a field switched off in FILTERS, with a value in fields or in its old key (when fields are present) */
  const off = Object.keys(FILTERS).filter(id => !FILTERS[id] && (F[id] || (OLD_KEY[id] && c[OLD_KEY[id]]?.length)));
  for (const id of [...new Set([...Object.keys(F), ...off])].sort()) {
    if (off.includes(id)) {
      out.push({
        id,
        label: FIELD_MAP[id].label,
        values: uniq([...(F[id] ? [...F[id].inc, ...F[id].exc] : []), ...((OLD_KEY[id] && c[OLD_KEY[id]]) || [])])
      });
      continue;
    }
    if (!FIELD_MAP[id]) {
      out.push({ id, label: NOT_SEARCHED[id] || id });
      continue;
    }
    if (LISTED.includes(id)) {
      const sk = [...split(id, F[id].inc).skipped, ...split(id, F[id].exc).skipped];
      if (sk.length) out.push({ id, label: FIELD_MAP[id].label, values: sk });
    }
  }
  return out;
}

/* ---- Widen: one more search (search-all, 5 Dec: one page of up to PAGE_SIZE people, a run takes every match) for ONE value of a search, or for people similar to one profile. Fields path
   only (an old caller without fields is unchanged). Body: widen { kind, value, profile? } and exclude [service ids already in the list].
   company, industry, place, title: the search's own criteria with that field's included values replaced by the value (its left-out values stay);
   school: the criteria plus that school, exact name (term), the search's own included schools replaced; similar: a query from the profile only. */
/** @type {unknown[]} */
export const WIDEN_KINDS = ["company", "school", "industry", "place", "title", "similar"];
export const EXCLUDE_MAX = 1000; /* results.md: a request cannot hold a list of more than 1,000 values (E2-none) */
export const SIMILAR_SKILLS = 5;
/** The widen of a body checked: { kind, value, industry?, profile? }, or { error } in plain words. Nothing of the profile goes in an error. */
/** @param {unknown} w @returns {Widen | { error: string }} */
export function widenOf(w) {
  if (!isRec(w) || Array.isArray(w) || typeof w.kind !== "string" || !WIDEN_KINDS.includes(w.kind))
    return { error: `widen.kind must be one of: ${WIDEN_KINDS.join(", ")}` };
  const kind = w.kind,
    value = str(w.value);
  if (!value)
    return {
      error: `widen.value is empty: give the one ${kind === "similar" ? "profile" : kind} to widen the search with`
    };
  if (kind === "industry") {
    const m = vendorOf("ind", value);
    return m && m.value
      ? { kind, value, industry: m.value }
      : {
          error:
            "widen by industry: this industry has no value in the people service's list of industries, so it cannot be searched"
        };
  }
  if (kind !== "similar") return { kind, value };
  /** @type {Record<string, unknown>} */
  const p = isRec(w.profile) && !Array.isArray(w.profile) ? w.profile : {};
  const title = str(p.title);
  if (!title) return { error: "widen by similar people needs the job title of the profile: the profile has no title" };
  const ind = str(p.industry) ? vendorOf("ind", str(p.industry)) : null;
  return {
    kind,
    value,
    profile: {
      title,
      country: str(p.country),
      industry: ind && ind.value ? ind.value : null,
      skills: uniq(list(p.skills)).slice(0, SIMILAR_SKILLS)
    }
  };
}
/** The criteria of a widen by company, school, industry, place or title: that field's included values replaced by the one value. */
export function widenCriteria(/** @type {Criteria} */ c, /** @type {Widen} */ w) {
  const F = { ...(c.fields || {}) },
    out = { ...c, fields: F };
  const set = (/** @type {string} */ id, /** @type {string[]} */ inc) => {
    F[id] = {
      inc,
      exc: F[id] ? F[id].exc : [],
      range: F[id] ? F[id].range : null,
      ...(F[id] && F[id].when != null ? { when: F[id].when } : {})
    };
  };
  if (w.kind === "company") {
    out.companies = [];
    set("comp", [w.value]);
  }
  if (w.kind === "school") set("school", []); /* the school itself is a term clause added by widenQuery */
  if (w.kind === "industry") {
    out.industries = [];
    set("ind", [w.value]);
  }
  if (w.kind === "place") {
    out.locations = [];
    set("loc", [w.value]);
    set("zip", []);
  }
  if (w.kind === "title") {
    out.titles = [];
    set("titles", [w.value]);
  }
  return out;
}
/** The query of a widen by similar people: the profile's title as a phrase, its country, and one clause "its industry OR any of its skills". */
/** @returns {Query} */
export function similarQuery(/** @type {NonNullable<Widen["profile"]>} */ p) {
  const one = (/** @type {Clause[]} */ or) => (or.length === 1 ? or[0] : { bool: { should: or } });
  /** @type {Clause[]} */
  const must = [
    one(
      [...new Set(titleForms([p.title]).map(wildValue).filter(Boolean))].map(f => ({
        match_phrase: { "job_title.text": f }
      }))
    )
  ];
  if (p.country) must.push({ match: { location_country: p.country.toLowerCase() } });
  const or = [
    ...(p.industry ? [{ term: { industry: p.industry } }] : []),
    ...p.skills.map(s => ({ term: { skills: s.toLowerCase() } }))
  ];
  if (or.length) must.push(one(or));
  return { bool: { must } };
}
/** The ids of body.exclude: plain strings of letters, digits, _ or - only, once each; the last EXCLUDE_MAX kept, cut = the number left out. */
export function excludeOf(/** @type {unknown} */ v) {
  const ids = [
    ...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === "string" && /^[A-Za-z0-9_-]+$/.test(x)))
  ];
  const cut = Math.max(0, ids.length - EXCLUDE_MAX);
  return { ids: ids.slice(cut), cut };
}
/** The vendor query of a request with fields: the first search, or a widen; the excluded ids in one must_not clause. */
export function widenQuery(
  /** @type {Criteria} */ c,
  /** @type {Widen | null | undefined} */ w,
  /** @type {string[]} */ ids = []
) {
  let q;
  if (w && w.kind === "similar" && w.profile) q = similarQuery(w.profile);
  else if (w) {
    q = buildQuery(widenCriteria(c, w));
    if (w.kind === "school") q.bool.must.push({ term: { "education.school.name": w.value.toLowerCase() } });
  } else q = buildQuery(c);
  if (ids.length) q.bool.must_not = [...(q.bool.must_not || []), { terms: { id: ids } }];
  return q;
}

const nameOf = (/** @type {string | { name?: unknown } | null | undefined} */ v) =>
  typeof v === "string" ? str(v) : str(v?.name);

/** Display case for the vendor's lowercase text: first letter of each word (after a space, hyphen, slash or dot+space). */
export const titleCase = (/** @type {string | null | undefined} */ s) =>
  s == null ? null : s.replace(/(^|[\s\-/(])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
/** The first string of an array; a plan-withheld `true` flag (or anything else) is no value. */
const first = (/** @type {unknown} */ v) => (Array.isArray(v) ? (v.map(str).find(Boolean) ?? null) : null);
const fullUrl = (/** @type {unknown} */ v) => {
  const s = str(v);
  return s ? (/^https?:\/\//i.test(s) ? s.replace(/^http:/i, "https:") : `https://${s.replace(/^\/+/, "")}`) : null;
};
/** The host name of a website ("Acme.com/about", "https://www.acme.com:8080/x") in lower case, no scheme, port or path; null when
    it is not a plain host name with a last part of 2 letters or more (an IP address or "not a site" is null). */
export function hostOf(/** @type {unknown} */ v) {
  const s = str(v);
  if (!s || (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s))) return null;
  let h;
  try {
    h = new URL(/^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`).hostname.toLowerCase();
  } catch {
    return null;
  }
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h) ? h : null;
}

/** Whole years from the earliest experience start date ("YYYY", "YYYY-MM" or "YYYY-MM-DD") to `now`; null with no date. */
export function yearsSince(/** @type {unknown} */ experience, now = new Date()) {
  const starts = (Array.isArray(experience) ? experience : [])
    .map(e => /^(\d{4})(?:-(\d{2}))?/.exec(str(e?.start_date) ?? ""))
    .filter(m => m !== null)
    .map(m => Number(m[1]) * 12 + (m[2] ? Number(m[2]) - 1 : 0));
  if (!starts.length) return null;
  const months = now.getUTCFullYear() * 12 + now.getUTCMonth() - Math.min(...starts);
  return months >= 0 ? Math.floor(months / 12) : null;
}

const strs = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const year = (/** @type {unknown} */ v) =>
  typeof v === "number" && Number.isInteger(v) && v > 1900 && v < 2100
    ? v
    : typeof v === "string" && /^\d{4}$/.test(v.trim())
      ? Number(v.trim())
      : null;
const day = (/** @type {unknown} */ v) => {
  const s = str(v);
  return s && /^\d{4}(-\d{2}){0,2}$/.test(s) ? s : null;
};
/** The other profile links of a person: [{ network, url }] from `profiles` (the LinkedIn profile is in `linkedin`). */
const profileLinks = (/** @type {unknown} */ v) =>
  Array.isArray(v)
    ? v
        .filter(x => x && typeof x === "object")
        .map(x => ({ network: str(x.network), url: fullUrl(x.url) }))
        .filter(x => x.url)
    : [];
const emailList = (/** @type {unknown} */ v) =>
  Array.isArray(v)
    ? v
        .map(x =>
          typeof x === "string"
            ? { address: str(x), type: null }
            : x && typeof x === "object"
              ? { address: str(x.address), type: str(x.type) }
              : null
        )
        .filter(x => x && x.address)
    : [];
const joinOf = (/** @type {unknown[]} */ ...xs) => {
  const t = xs.map(str).filter(Boolean).join(", ");
  return t || null;
};

/** One vendor person record -> the contract's person. A missing or withheld (`true`) field is null or []. */
export function mapPerson(/** @type {unknown} */ p, now = new Date()) {
  /** @type {Record<string, unknown>} */
  const r = isRec(p) ? p : {};
  const companyAddress = joinOf(
    r.job_company_location_street_address,
    r.job_company_location_address_line_2,
    [str(r.job_company_location_postal_code), titleCase(str(r.job_company_location_locality))]
      .filter(Boolean)
      .join(" "),
    titleCase(str(r.job_company_location_region)),
    titleCase(str(r.job_company_location_country))
  );
  const exp = Array.isArray(r.experience) ? r.experience.filter(e => e && typeof e === "object") : [];
  const primary = exp.find(e => e.is_primary === true) ?? null;
  const companyPlace = [str(r.job_company_location_locality), str(r.job_company_location_country)].filter(Boolean);
  const location =
    first(primary?.location_names) ??
    (companyPlace.length === 2 ? companyPlace.join(", ") : null) ??
    str(r.location_country);
  return {
    id: str(r.id),
    name: titleCase(str(r.full_name)),
    title: titleCase(str(r.job_title)),
    company: titleCase(str(r.job_company_name)),
    companyWebsite: hostOf(r.job_company_website),
    location: titleCase(location),
    linkedin: fullUrl(r.linkedin_url),
    years: yearsSince(exp, now),
    industry: str(r.industry),
    skills: Array.isArray(r.skills) ? r.skills.map(nameOf).filter(Boolean) : [],
    languages: Array.isArray(r.languages) ? r.languages.map(nameOf).filter(Boolean) : [],
    summary: str(r.summary),
    seniority: first(r.job_title_levels),
    function: str(r.job_title_role),
    companySize: str(r.job_company_size),
    companyIndustry: str(r.job_company_industry),
    currentSince: str(r.job_start_date),
    experience: exp.map(e => ({
      title: titleCase(nameOf(e.title)),
      company: titleCase(nameOf(e.company)),
      from: str(e.start_date),
      to: str(e.end_date),
      summary: str(e.summary),
      location: titleCase(first(e.location_names)),
      current: e.end_date == null,
      level: first(e.title?.levels)
    })),
    education: Array.isArray(r.education)
      ? r.education.map(e => ({
          school: titleCase(nameOf(e?.school)),
          degree: Array.isArray(e?.degrees)
            ? str(e.degrees.filter((/** @type {unknown} */ x) => typeof x === "string").join(", "))
            : null,
          field: Array.isArray(e?.majors)
            ? str(e.majors.filter((/** @type {unknown} */ x) => typeof x === "string").join(", "))
            : null,
          from: str(e?.start_date),
          to: str(e?.end_date)
        }))
      : [],
    workEmail: str(r.work_email),
    personalEmails: strs(r.personal_emails),
    recommendedPersonalEmail: str(r.recommended_personal_email),
    emails: emailList(r.emails),
    phoneNumbers: strs(r.phone_numbers),
    mobilePhone: str(r.mobile_phone),
    profiles: profileLinks(r.profiles),
    firstName: titleCase(str(r.first_name)),
    lastName: titleCase(str(r.last_name)),
    gender: str(r.sex),
    birthYear: year(r.birth_year),
    birthDate: day(r.birth_date),
    interests: strs(r.interests),
    place: {
      name: titleCase(str(r.location_name)),
      locality: titleCase(str(r.location_locality)),
      region: titleCase(str(r.location_region)),
      country: titleCase(str(r.location_country)),
      continent: titleCase(str(r.location_continent)),
      geo: str(r.location_geo),
      names: strs(r.location_names).map(titleCase)
    },
    jobLastVerified: day(r.job_last_verified),
    companyLinkedin: fullUrl(r.job_company_linkedin_url),
    companyFounded: year(r.job_company_founded),
    companyAddress,
    raw: isRaw(p) ? p : {}
  };
}

/** A text for a log line: no email address, no phone number (a name cannot be told apart, so a log line never carries vendor text). */
export const logSafe = (/** @type {unknown} */ t) =>
  String(t)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/\+?\d[\d ()-]{7,}\d/g, "[phone]")
    .slice(0, 200);

export function vendorReason(
  /** @type {{ error?: unknown, message?: unknown } | null | undefined} */ parsed,
  /** @type {unknown} */ text
) {
  const e = parsed?.error;
  if (isRec(e)) return [e.type, e.message].filter(x => typeof x === "string").join(": ") || JSON.stringify(e);
  if (typeof e === "string") return e;
  if (typeof parsed?.message === "string") return parsed.message;
  return (
    String(text ?? "")
      .trim()
      .slice(0, 500) || "an empty body"
  );
}

/* The key reading of the older path, for the Connections route only (no route of this file calls it). */
export { pdlSettingKey, vendorAccess } from "../../found/vendor-key.mjs";
/** The criteria of a request body, cleaned as the search route cleans them: { c, withFields }. */
export function criteriaOf(/** @type {{ [key: string]: unknown } | null | undefined} */ b) {
  /** @type {Record<string, unknown>} */
  const raw = isRec(b) && isRec(b.criteria) ? b.criteria : {};
  const yearsMin = num(raw.yearsMin);
  /** @type {Criteria} */
  const c = {
    titles: list(raw.titles),
    skills: list(raw.skills),
    locations: list(raw.locations),
    companies: list(raw.companies),
    languages: list(raw.languages),
    industries: list(raw.industries),
    keywords: list(raw.keywords),
    yearsMin: yearsMin != null && yearsMin >= 0 ? Math.floor(yearsMin) : null,
    fields:
      raw.fields != null && typeof raw.fields === "object" && !Array.isArray(raw.fields)
        ? cleanFields(raw.fields)
        : undefined
  };
  return { c, withFields: raw.fields != null && typeof raw.fields === "object" && !Array.isArray(raw.fields) };
}
/** A connector call: its answer, or the route's error word in plain words (never the connector's own message).
    @template T @param {Ctx} ctx @param {() => Promise<T>} fn @returns {Promise<T>} */
export async function ask(ctx, fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const f = failOf(err);
    console.error(
      `${LOG} req=${ctx.requestId} the people search answered ${f.code}${f.outOfCredits ? " (no credits left)" : ""}`
    );
    ctx.fail(f.code, f.message);
  }
}
/** The connector of the settings, or 503 in plain words when it does not load. */
export async function connectorOf(/** @type {Ctx} */ ctx, { check = true } = {}) {
  try {
    return await peopleConnector({ db: ctx.db, check });
  } catch (err) {
    if (err instanceof KeyFault) {
      console.error(`${LOG} req=${ctx.requestId} the typed key of the people search cannot be opened here`);
      ctx.fail("unavailable", err.message);
    }
    console.error(`${LOG} req=${ctx.requestId} the people-search connector of the settings did not load`);
    ctx.fail("unavailable", "The people search is not set up on this server: check the settings file.");
  }
}

export const routes = [
  {
    /* One page of the connector's search() for the criteria. */
    method: "POST",
    path: "/api/v3/people-search",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, searchBodySchema);
      const { c } = criteriaOf(b);
      const q = queryOf(c);
      const pc = await connectorOf(ctx),
        t0 = Date.now();
      /* a connector that searches the criteria themselves is judged on them: a school, a degree or years alone have no query of search() */
      if (byCriteria(pc) ? !hasCriteria(c) : isEmpty(q))
        ctx.fail("invalid", "give at least one criterion to search", "criteria");
      const r = await ask(ctx, () => searchPageOf(pc, { criteria: c, query: q, page: b.page }));
      const people = r.people.map(p => personOf(p, pc.name));
      const rec = {
        at: new Date(t0).toISOString(),
        userId: who.userId ?? null,
        vendor: pc.name,
        size: people.length,
        profiles: people.length,
        total: r.total,
        status: 200,
        ms: Date.now() - t0
      };
      try {
        await recordUsage(ctx.db, rec);
      } catch (err) {
        console.error(`${LOG} req=${ctx.requestId} usage record not written: ${logSafe(faultOf(err).message ?? err)}`);
      }
      const kCut = keywordsCutOf(b.criteria ?? {});
      return {
        source: pc.name,
        live: true,
        total: r.total ?? people.length,
        next: Number.isInteger(r.next) ? r.next : null,
        people,
        ...(kCut ? { keywordsCut: kCut } : {}),
        ...(Array.isArray(r.notSearched) ? { notSearched: r.notSearched } : {}),
        ...(Number.isInteger(r.filtered) ? { filtered: r.filtered } : {}),
        ...(Array.isArray(r.leftOutBy) ? { leftOutBy: addLeftOut([], r.leftOutBy) } : {})
      };
    }
  },
  {
    /* Which connector the search uses, by its label. No call of the connector, nothing billed, no key in the answer. */
    method: "GET",
    path: "/api/v3/people-search/status",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const pc = await connectorOf(ctx, { check: false });
      return { source: pc.name, label: pc.label, live: true, cap: null }; /* no cap: a run takes every match */
    }
  },
  {
    /* The month's searches: calls and people answered, and the last records. Same callers as the search. */
    method: "GET",
    path: "/api/v3/people-search/usage",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const now = new Date();
      let u = null;
      try {
        u = await readUsage(ctx.db, usageKey(now));
      } catch (err) {
        const why = logSafe(faultOf(err).message ?? err);
        console.error(`${LOG} req=${ctx.requestId} usage not read: ${why}`);
        ctx.fail("unavailable", `the usage of the people search could not be read: ${why}`);
      }
      return { month: now.toISOString().slice(0, 7), ...u };
    }
  }
];
