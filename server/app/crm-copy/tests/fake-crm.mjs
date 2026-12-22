/* A fake CRM for the tests of the import engine. Every name, mail, phone, company and text is INVENTED, made from a fixed
   seed: the same options give the same data. Nothing here calls a network.

   createFakeCrm({ seed, candidates, resources, companies, contacts, opportunities, positionings, actions })
     .execute(action, input)   the CRM tool call of the app: resolves to { meta: { totals: { rows } }, data, included }
     lists    search<Object> pages of at most 500 lines (actions: 30 whatever is asked), meta.totals.rows, the candidates'
              period filter (period "updated" + startDate + endDate)
     records  get<Object>Information, get<Candidate|Resource>TechnicalData
     every person carries a planted dateOfBirth, civility and thumbnail, in the list line, in the information, and one nested
              thumbnail (the engine must remove them at any depth)
     switches failPageOnce(action, page) · failPageAlways(action, page) · failPersonAlways("candidate:7")
              changePerson(key) · addCandidate() · removePerson(key) · addPersonBack(key) · changeCompany(id) · changeOpportunity(id)
     counters calls[action] · pages[action] (the pages asked) · fullRecordCalls() · maxInFlight
     pace     useClock({ now, sleep }) gives the fake the test's clock. setQuota(n): a call is refused when more than n calls (refused
              ones included) started in the last 60 s of that clock; setQuota(null) ends it. refuseNext(n): the next n calls are refused.
              setLatency(ms): an accepted call takes ms on that clock. A refusal is the firm tool's own error (firm-tool.mjs
              rateLimitedError: code "unavailable", rateLimited true), the shape the engine gets from the real CRM's 429.
              failAllWith(status, { after }): after `after` more calls, EVERY call fails as the firm tool fails when the tool endpoint
              answers `status` (firm-tool.mjs toolStatusFailure: 422 = CRM's quota, code "unavailable", toolStatus 422);
              failAllWith(null) ends it.
              Kept: asked (the key of every call: "<action>#<page or id>"), starts (the clock time of every call), refusals
              [{ at, key }], answered (the keys of the calls not refused).
     markers  PLANT.dateOfBirth ("1888-" year), PLANT.thumbnail ("invented.invalid/pic"), PLANT.civilityKey ... */

import { rateLimitedError, toolStatusFailure } from "../../../../src/contracts/crm-connector.mjs";
import { virtualClock } from "./_helpers.mjs";
import { FREE_MAIL } from "../domain.mjs";
/* A contact at a free mail service: an invented name at a domain of the code's own list (the cut wrote these as example.com,
   which is no free mail service, so the domain rule had nothing to refuse). */
/** @param {number} n */
const freeMail = n => `person${n}@${FREE_MAIL[n % FREE_MAIL.length]}`;

export const PLANT = Object.freeze({
  dateOfBirthPrefix: "1888-",
  thumbnailPart: "invented.invalid/pic",
  mailDomain: "fake-crm.invalid",
  skillWord: "zymurgyxpert",
  nameFirst: "Quillon",
  nameLast: "Zymurgeon"
});

const SYL = [
  "zel",
  "vor",
  "kan",
  "mir",
  "tho",
  "bel",
  "dra",
  "quo",
  "fen",
  "lur",
  "nex",
  "sar",
  "pyl",
  "wen",
  "gor",
  "tix"
];
const SKILLS = [
  "kelvorix",
  "dramuth",
  "sorbelane",
  "quentrix",
  "luvarium",
  "tenfolk",
  "pyrodel",
  "mirathon",
  "gorvane",
  "nexilar",
  "belquor",
  "wenzaro",
  "tixelon",
  "sarmune",
  "fenwick9",
  "orbitaly"
];
const TITLES = ["Invented Engineer", "Sample Analyst", "Fictional Architect", "Made-up Consultant", "Pretend Manager"];
const TOWNS = ["Invent City", "Fakeville", "Sampleton", "Nowhere Bay"];
/** @param {number} n */
const base26 = n => {
  let s = "";
  let x = n;
  do {
    s = String.fromCharCode(97 + (x % 26)) + s;
    x = Math.floor(x / 26);
  } while (x > 0);
  return s;
};
/** @param {string} s */
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/** @param {number} seed */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A CRM time text: "YYYY-MM-DDTHH:MM:SS+0100" for a time in ms. @param {number} ms */
export const crmTime = ms => `${new Date(ms + 3600000).toISOString().slice(0, 19)}+0100`;
const BASE_MS = Date.parse("2024-01-01T08:00:00Z");
const UPDATE_BASE_MS = Date.parse("2026-03-01T08:00:00Z");

/** A record of the fake as a list or a full record answers it.
    @typedef {{ id: string, type: string, attributes: Record<string, unknown>, relationships: object, removed?: boolean }} FakeRecord */
/** @typedef {import("../call.mjs").CallInput & { period?: string, startDate?: string, endDate?: string }} FakeInput */
/** @typedef {ReturnType<typeof createFakeCrm>} FakeCrm */
export function createFakeCrm({
  seed = 7,
  candidates = 24464,
  resources = 536,
  companies = 1624,
  contacts = 10191,
  opportunities = 995,
  positionings = 1614,
  actions = 7091
} = {}) {
  const r = rng(seed);
  /** @template T @param {T[]} a */
  const pick = a => a[Math.floor(r() * a.length)];
  /** @typedef {ReturnType<typeof mkPerson>} FakePerson */
  /** @type {Map<string, FakePerson>} */
  const people = new Map(); /* "candidate:1" -> { kind, id, list, info, tech, rel, infoRel, removed } */
  /** @type {Record<import("../schema.mjs").PersonKind, FakePerson[]>} */
  const order = { candidate: [], resource: [] };
  /** @returns {Map<string, FakeRecord>} */
  const records = () => new Map();
  const companyRows = records(),
    contactRows = records(),
    needRows = records(),
    positioningRows = records(),
    actionRows = records();
  const failOnce = new Set(),
    failAlways = new Set(),
    failPeople = new Set(),
    failedOnce = new Set();
  /** @type {Record<string, number>} */
  const calls = {};
  /** @type {Record<string, number[]>} */
  const pages = {};
  let inFlight = 0,
    maxInFlight = 0;
  /** @type {{ now: () => number, sleep: (ms: number) => Promise<unknown> }} */
  let clock = { now: Date.now, sleep: ms => new Promise(r => setTimeout(r, ms)) };
  /** @type {number | null} */
  let quota = null;
  /** @type {{ status: number, after: number } | null} */
  let failAll = null;
  let refuseCount = 0,
    latencyMs = 0;
  /** @type {string[]} */
  const asked = [];
  /** @type {number[]} */
  const starts = [];
  /** @type {{ at: number, key: string }[]} */
  const refusals = [];
  /** @type {string[]} */
  const answered = [];
  /** @type {string[]} */
  const failures = [];
  let nextCandidateId = candidates + 1;

  /** @param {import("../schema.mjs").PersonKind} kind @param {number} i */
  const mkPerson = (kind, i) => {
    const first = cap(pick(SYL) + pick(SYL) + "a"),
      last = cap(pick(SYL) + pick(SYL) + base26(i + (kind === "resource" ? 90000 : 0)));
    const mail = `p${kind[0]}${i}@${PLANT.mailDomain}`,
      phone = `+990${String(i + (kind === "resource" ? 50000000 : 0)).padStart(8, "0")}`;
    const skills = [pick(SKILLS), pick(SKILLS), pick(SKILLS), pick(SKILLS)].join(", ");
    const upd = UPDATE_BASE_MS + i * 421000;
    const state = kind === "candidate" ? (i % 40 === 0 ? 5 : i % 7) : 1 + (i % 3);
    const listAttrs = {
      creationDate: crmTime(BASE_MS + i * 60000),
      updateDate: crmTime(upd),
      civility: 1 + (i % 2),
      firstName: first,
      lastName: last,
      state,
      typeOf: 0,
      isVisible: true,
      thumbnail: `https://${PLANT.thumbnailPart}/${kind[0]}${i}.png`,
      dateOfBirth: `${PLANT.dateOfBirthPrefix}0${1 + (i % 9)}-1${i % 9}`,
      availability: kind === "candidate" ? i % 5 : `2027-0${1 + (i % 9)}-01`,
      ...(kind === "resource" ? { realAvailability: `2027-0${1 + (i % 9)}-15` } : {}),
      skills,
      diplomas: [`Invented Diploma ${i % 5}`],
      mobilityAreas: [],
      activityAreas: [`Area ${i % 6}`],
      languages: [{ language: "invented-lang", level: "courant" }],
      expertiseAreas: [`Expertise ${i % 4}`],
      experience: i % 5,
      references: [
        {
          id: `${i}1`,
          title: pick(TITLES),
          company: "Pellwick Corp",
          location: pick(TOWNS),
          startYear: "2019",
          endYear: "2022",
          thumbnail: `https://${PLANT.thumbnailPart}/ref${i}.png`,
          description: "invented work"
        }
      ],
      evaluations: [],
      tools: [{ tool: pick(SKILLS), level: 2 }],
      title: pick(TITLES),
      email1: mail,
      email2: i % 3 === 0 ? `alt${kind[0]}${i}@${PLANT.mailDomain}` : "",
      phone1: phone,
      town: pick(TOWNS),
      country: "Inventland",
      source: { typeOf: 1, detail: "invented source" },
      socialNetworks: [{ network: "linkedin", url: `https://invented.invalid/in/${kind[0]}${i}` }]
    };
    const rel = {
      mainManager: { data: { id: String(1 + (i % 20)), type: "resource" } },
      agency: { data: { id: "1", type: "agency" } }
    };
    const info = {
      creationDate: listAttrs.creationDate,
      updateDate: listAttrs.updateDate,
      civility: listAttrs.civility,
      lastName: last,
      firstName: first,
      title: listAttrs.title,
      state,
      typeOf: 0,
      email1: mail,
      email2: listAttrs.email2,
      phone1: phone,
      phone2: i % 4 === 0 ? `+991${String(i).padStart(8, "0")}` : "",
      address: `${i} Invented Street`,
      postcode: "00000",
      town: listAttrs.town,
      country: "Inventland",
      dateOfBirth: listAttrs.dateOfBirth,
      thumbnail: listAttrs.thumbnail,
      informationComments: `invented comment ${kind[0]}${i}`,
      stateReason: { typeOf: 1, detail: "invented reason" },
      socialNetworks: listAttrs.socialNetworks,
      numberOfActivePositionings: i % 3,
      source: listAttrs.source,
      availability: listAttrs.availability,
      mobilityAreas: []
    };
    const tech = {
      title: listAttrs.title,
      description: `invented description ${kind[0]}${i}`,
      skills,
      experience: listAttrs.experience,
      training: `invented training ${i % 4}`,
      summary: `invented summary ${kind[0]}${i} ${skills.split(",")[0]}`,
      languages: listAttrs.languages,
      diplomas: listAttrs.diplomas,
      tools: listAttrs.tools,
      activityAreas: listAttrs.activityAreas,
      expertiseAreas: listAttrs.expertiseAreas,
      references: listAttrs.references
    };
    return {
      kind,
      id: String(i),
      list: listAttrs,
      info,
      tech,
      rel,
      infoRel: { ...rel, hrManager: { data: { id: "2", type: "resource" } } },
      removed: false
    };
  };
  for (let i = 1; i <= candidates; i++) {
    const p = mkPerson("candidate", i);
    people.set(`candidate:${i}`, p);
    order.candidate.push(p);
  }
  for (let i = 1; i <= resources; i++) {
    const p = mkPerson("resource", i);
    people.set(`resource:${i}`, p);
    order.resource.push(p);
  }
  /* one planted person: found by a part of the name and by a skill word (T13) */
  const p = people.get("candidate:777");
  if (p) {
    p.list.firstName = PLANT.nameFirst;
    p.list.lastName = PLANT.nameLast;
    p.info.firstName = PLANT.nameFirst;
    p.info.lastName = PLANT.nameLast;
    p.list.skills = `${PLANT.skillWord}, tenfolk`;
    p.tech.skills = p.list.skills;
  }

  for (let i = 1; i <= companies; i++) {
    const attrs = {
      name: `Invented Company ${base26(i)}`,
      expertiseArea: `Sector ${i % 6}`,
      state: i % 13 === 0 ? 10 : i % 9 === 0 ? 1 : 0,
      informationComments: `invented note ${i}`,
      website: i % 12 === 0 ? `https://www.co${i}-site.invalid/home` : "",
      thumbnail: `https://${PLANT.thumbnailPart}/co${i}.png`,
      phone1: `+992${String(i).padStart(8, "0")}`,
      town: pick(TOWNS),
      country: "Inventland",
      creationDate: crmTime(BASE_MS + i * 90000),
      updateDate: crmTime(UPDATE_BASE_MS + i * 977000),
      socialNetworks: []
    };
    companyRows.set(String(i), {
      id: String(i),
      type: "company",
      attributes: attrs,
      relationships: {
        mainManager: { data: { id: String(1 + (i % 20)), type: "resource" } },
        agency: { data: { id: "1", type: "agency" } }
      }
    });
  }
  for (let i = 1; i <= contacts; i++) {
    const co = 1 + (i % Math.max(companies, 1));
    const attrs = {
      civility: 1 + (i % 2),
      firstName: cap(pick(SYL) + pick(SYL) + "o"),
      lastName: cap(pick(SYL) + base26(i + 400000)),
      thumbnail: `https://${PLANT.thumbnailPart}/ct${i}.png`,
      state: 1,
      function: "Invented Buyer",
      department: `Dept ${i % 5}`,
      email1: i % 11 === 0 ? `ct${i}@gmail.com` : `ct${i}@co${co}-mail.invalid`,
      phone1: `+993${String(i).padStart(8, "0")}`,
      town: pick(TOWNS),
      country: "Inventland",
      creationDate: crmTime(BASE_MS + i * 70000),
      updateDate: crmTime(UPDATE_BASE_MS + i * 311000),
      socialNetworks: []
    };
    contactRows.set(String(i), {
      id: String(i),
      type: "contact",
      attributes: attrs,
      relationships: {
        mainManager: { data: { id: String(1 + (i % 20)), type: "resource" } },
        company: { data: { id: String(co), type: "company" } },
        agency: { data: { id: "1", type: "agency" } }
      }
    });
  }
  for (let i = 1; i <= opportunities; i++) {
    const co = 1 + (i % Math.max(companies, 1));
    const attrs = {
      creationDate: crmTime(BASE_MS + i * 80000),
      updateDate: crmTime(UPDATE_BASE_MS + i * 521000),
      title: `Invented need ${base26(i)}`,
      reference: `INV-${i}`,
      typeOf: 1,
      mode: 0,
      state: [0, 1, 2, 5][i % 4],
      place: pick(TOWNS),
      startDate: "2027-01-10",
      endDate: "2027-06-30",
      closingDate: "2027-01-02",
      answerDate: "2026-12-20",
      duration: 6,
      expertiseArea: `Sector ${i % 6}`,
      activityAreas: [`Area ${i % 6}`],
      tools: [{ tool: pick(SKILLS), level: 1 }],
      numberOfActivePositionings: i % 4
    };
    needRows.set(String(i), {
      id: String(i),
      type: "opportunity",
      attributes: attrs,
      relationships: {
        mainManager: { data: { id: String(1 + (i % 20)), type: "resource" } },
        company: { data: { id: String(co), type: "company" } },
        contact: { data: { id: String(1 + (i % Math.max(contacts, 1))), type: "contact" } },
        agency: { data: { id: "1", type: "agency" } }
      }
    });
  }
  for (let i = 1; i <= positionings; i++) {
    const kind = i % 5 === 0 && resources ? "resource" : "candidate";
    const attrs = {
      creationDate: crmTime(BASE_MS + i * 50000),
      updateDate: crmTime(UPDATE_BASE_MS + i * 233000),
      state: i % 6,
      startDate: "2026-11-01",
      endDate: "2026-12-31",
      informationComments: `invented positioning ${i}`,
      stateReason: {
        typeOf: [1, 5].includes(i % 6) ? 1 + (i % 4) : 0,
        detail: ""
      } /* the real form: typeOf 0 with no reason, 1 to 4 for the two declines */
    };
    positioningRows.set(String(i), {
      id: String(i),
      type: "positioning",
      attributes: attrs,
      relationships: {
        dependsOn: {
          data: { id: String(1 + (i % Math.max(kind === "resource" ? resources : candidates, 1))), type: kind }
        },
        opportunity: { data: { id: String(1 + (i % Math.max(opportunities, 1))), type: "opportunity" } },
        mainManager: { data: { id: "3", type: "resource" } }
      }
    });
  }
  for (let i = 1; i <= actions; i++) {
    const kinds = ["candidate", "candidate", "resource", "company", "contact", "opportunity"],
      kind = kinds[i % kinds.length];
    /** @type {Record<string, number>} */
    const bounds = {
      candidate: candidates,
      resource: resources,
      company: companies,
      contact: contacts,
      opportunity: opportunities
    };
    const bound = bounds[kind] || 1;
    const attrs = {
      startDate: crmTime(UPDATE_BASE_MS + i * 199000),
      creationDate: crmTime(UPDATE_BASE_MS + i * 199000),
      typeOf: 13,
      text: `invented action text ${i}`
    };
    actionRows.set(String(i), {
      id: String(i),
      type: "action",
      attributes: attrs,
      relationships: {
        mainManager: { data: { id: "4", type: "resource" } },
        dependsOn: { data: { id: String(1 + (i % Math.max(bound, 1))), type: kind } }
      }
    });
  }

  const included = [{ id: "1", type: "agency", attributes: { name: "Invented Agency" } }];
  /** @param {unknown[]} rows @param {number} total */
  const ok = (rows, total) => ({ meta: { totals: { rows: total }, version: "invented" }, data: rows, included });
  /** @param {string} code @param {string} [fullName] */
  const err = (code, fullName) =>
    Object.assign(new Error(`invented upstream failure for ${fullName ?? "a record"}`), { code });
  /** @param {{ list: Record<"firstName" | "lastName" | "email1" | "phone1", string> }} p */
  const nameOf = p => `${p.list.firstName} ${p.list.lastName} ${p.list.email1} ${p.list.phone1}`;

  /** @template {{ removed?: boolean }} T @param {T[]} list */
  const live = list => list.filter(p => !p.removed);
  /** @param {FakePerson} p @param {object} attrs @param {object} rel */
  const personRow = (p, attrs, rel) => ({
    id: p.id,
    type: p.kind,
    attributes: JSON.parse(JSON.stringify(attrs)),
    relationships: rel
  });

  /** @param {FakeRecord} row */
  const cloned = row => ({ ...row, attributes: JSON.parse(JSON.stringify(row.attributes)) });
  /** The list lines of the people of a kind. @param {import("../schema.mjs").PersonKind} kind */
  const peopleOf = kind =>
    live(order[kind]).map(p => ({ id: p.id, type: p.kind, attributes: p.list, relationships: p.rel }));
  /** @param {string} action @returns {FakeRecord[] | null} */
  function listOf(action) {
    switch (action) {
      case "searchCandidates":
        return peopleOf("candidate");
      case "searchResources":
        return peopleOf("resource");
      case "searchCompanies":
        return live([...companyRows.values()]);
      case "searchContacts":
        return live([...contactRows.values()]);
      case "searchOpportunities":
        return live([...needRows.values()]);
      case "searchPositionings":
        return live([...positioningRows.values()]);
      case "searchActions":
        return live([...actionRows.values()]);
      default:
        return null;
    }
  }

  /** True when this call is refused for pace (the quota of the last 60 s of the clock, or a refusal asked for). */
  function refusedNow() {
    const at = clock.now();
    starts.push(at);
    if (refuseCount > 0) {
      refuseCount -= 1;
      return true;
    }
    if (quota === null) return false;
    let n = 0;
    for (let i = starts.length - 1; i >= 0 && starts[i] > at - 60000; i--) n++;
    return n > quota;
  }

  /** @param {string} action @param {FakeInput} [input] */
  async function execute(action, input = {}) {
    calls[action] = (calls[action] ?? 0) + 1;
    const key = `${action}#${action.startsWith("search") ? (input.page ?? 1) : input.id}`;
    asked.push(key);
    if (refusedNow()) {
      refusals.push({ at: clock.now(), key });
      await new Promise(res => setImmediate(res));
      throw rateLimitedError();
    }
    if (failAll && (failAll.after -= 1) < 0) {
      failures.push(key);
      await new Promise(res => setImmediate(res));
      throw toolStatusFailure(failAll.status, action).err;
    }
    inFlight++;
    if (inFlight > maxInFlight) maxInFlight = inFlight;
    try {
      await new Promise(res => setImmediate(res));
      if (latencyMs > 0) await clock.sleep(latencyMs);
      answered.push(key);
      if (action.startsWith("search")) {
        const all = listOf(action);
        if (!all) throw err("unavailable");
        const page = Number.isInteger(input.page) ? Math.max(1, Number(input.page)) : 1;
        (pages[action] ??= []).push(page);
        const fk = `${action}#${page}`;
        if (failAlways.has(fk)) throw err("unavailable");
        if (failOnce.has(fk) && !failedOnce.has(fk)) {
          failedOnce.add(fk);
          throw err("unavailable");
        }
        let rows = all;
        if (action === "searchCandidates" && input.period === "updated") {
          const from = Date.parse(input.startDate ?? "1970-01-01"),
            to = Date.parse(input.endDate ?? "2999-01-01");
          rows = all.filter(x => {
            const t = Date.parse(String(x.attributes.updateDate));
            return t >= from && t <= to;
          });
        }
        const size = action === "searchActions" ? 30 : Math.min(500, Math.max(1, Number(input.maxResults) || 30));
        const slice = rows.slice((page - 1) * size, page * size);
        return ok(
          action === "searchCandidates" || action === "searchResources" ? slice.map(cloned) : slice,
          rows.length
        );
      }
      const m = /^get(Candidate|Resource)(Information|TechnicalData)$/.exec(action);
      if (m) {
        const key = `${m[1].toLowerCase()}:${input.id}`,
          p = people.get(key);
        if (failPeople.has(key))
          throw err("unavailable", nameOf(p ?? { list: { firstName: "?", lastName: "?", email1: "?", phone1: "?" } }));
        if (!p || p.removed) throw err("not-found");
        return {
          meta: { version: "invented" },
          data: m[2] === "Information" ? personRow(p, p.info, p.infoRel) : personRow(p, p.tech, {}),
          included: []
        };
      }
      if (action === "getOpportunityInformation" || action === "getCompanyInformation") {
        const row = (action === "getCompanyInformation" ? companyRows : needRows).get(String(input.id));
        if (!row || row.removed) throw err("not-found");
        const attributes = JSON.parse(JSON.stringify(row.attributes));
        if (action === "getCompanyInformation")
          Object.assign(attributes, { staff: `${10 + (Number(row.id) % 90)}`, creationSource: "invented" });
        else
          Object.assign(attributes, {
            description: `invented need description ${row.id}`,
            criteria: "invented criteria"
          });
        return { meta: { version: "invented" }, data: { ...row, attributes }, included: [] };
      }
      throw err("unavailable");
    } finally {
      inFlight--;
    }
  }

  /** @param {{ removed?: boolean }[]} list */
  const total = list => list.filter(x => !x.removed).length;
  /** A person of the fake; a test only names one that is there. @param {string} key */
  const heldPerson = key => {
    const p = people.get(key);
    if (!p) throw new Error(`the fake holds no ${key}`);
    return p;
  };
  /** @param {Map<string, FakeRecord>} rows @param {string | number} id */
  const touch = (rows, id) => {
    const row = rows.get(String(id));
    if (!row) throw new Error(`the fake holds no record ${id}`);
    row.attributes.updateDate = crmTime(Date.now() + 2000);
  };
  const api = {
    /** The clock of the run that reads this fake, kept by engineOf. @type {import("./_helpers.mjs").RunClock} */
    clock: virtualClock(),
    execute,
    calls,
    pages,
    asked,
    starts,
    refusals,
    answered,
    failures,
    /** @param {number | null} status @param {{ after?: number }} [options] */
    failAllWith(status, { after = 0 } = {}) {
      failAll = status === null ? null : { status, after };
    },
    /** @param {typeof clock} c */
    useClock(c) {
      clock = c;
    },
    /** @param {number | null} n */
    setQuota(n) {
      quota = n;
    },
    /** @param {number} n */
    refuseNext(n) {
      refuseCount = n;
    },
    /** @param {number} ms */
    setLatency(ms) {
      latencyMs = ms;
    },
    get maxInFlight() {
      return maxInFlight;
    },
    totals: () => ({
      company: total([...companyRows.values()]),
      contact: total([...contactRows.values()]),
      opportunity: total([...needRows.values()]),
      candidate: total(order.candidate),
      resource: total(order.resource),
      positioning: total([...positioningRows.values()]),
      action: total([...actionRows.values()])
    }),
    fullRecordCalls: () =>
      [
        "getCandidateInformation",
        "getCandidateTechnicalData",
        "getResourceInformation",
        "getResourceTechnicalData",
        "getOpportunityInformation",
        "getCompanyInformation"
      ].reduce((n, a) => n + (calls[a] ?? 0), 0),
    resetCalls: () => {
      for (const k of Object.keys(calls)) delete calls[k];
      for (const k of Object.keys(pages)) delete pages[k];
      maxInFlight = 0;
    },
    failPageOnce: (/** @type {string} */ action, /** @type {number} */ page) => failOnce.add(`${action}#${page}`),
    failPageAlways: (/** @type {string} */ action, /** @type {number} */ page) => failAlways.add(`${action}#${page}`),
    clearFailures: () => {
      failOnce.clear();
      failAlways.clear();
      failPeople.clear();
      failedOnce.clear();
    },
    failPersonAlways: (/** @type {string} */ key) => failPeople.add(key),
    person: heldPerson,
    personKeys: () => [...people.keys()],
    allPeople: () => [...people.values()],
    doNotContactKeys: () =>
      [...people.values()]
        .filter(p => !p.removed && p.kind === "candidate" && p.list.state === 5)
        .map(p => `${p.kind}:${p.id}`),
    /** @param {string} key @param {Partial<FakePerson["list"]>} [patch] */
    changePerson(key, patch = {}) {
      const p = heldPerson(key);
      const t = crmTime(Date.now() + 2000);
      Object.assign(p.list, patch, { updateDate: t });
      p.info.updateDate = t;
      if (patch.title) {
        p.info.title = patch.title;
        p.tech.title = patch.title;
      }
      return key;
    },
    addCandidate() {
      const i = nextCandidateId++;
      const p = mkPerson("candidate", i);
      p.list.updateDate = crmTime(Date.now() + 2000);
      p.info.updateDate = p.list.updateDate;
      people.set(`candidate:${i}`, p);
      order.candidate.push(p);
      return `candidate:${i}`;
    },
    /** @param {string} key */
    removePerson(key) {
      heldPerson(key).removed = true;
      return key;
    },
    /** @param {string} key */
    addPersonBack(key) {
      heldPerson(key).removed = false;
      return key;
    },
    changeCompany: (/** @type {string | number} */ id) => touch(companyRows, id),
    changeOpportunity: (/** @type {string | number} */ id) => touch(needRows, id),
    /* five clients for the web domain rule (T8); returns their ids by case */
    plantDomainScenario() {
      /** @param {number} n @param {string} website */
      const addCompany = (n, website) => {
        const id = String(1000000 + n);
        companyRows.set(id, {
          id,
          type: "company",
          attributes: {
            name: `Domain Case ${n}`,
            state: 1,
            website,
            country: "Inventland",
            creationDate: crmTime(BASE_MS),
            updateDate: crmTime(UPDATE_BASE_MS),
            socialNetworks: [],
            thumbnail: ""
          },
          relationships: {}
        });
        return id;
      };
      let c = 2000000;
      /** @param {string} companyId @param {string[]} mails */
      const addContacts = (companyId, mails) => {
        for (const mail of mails) {
          const id = String(++c);
          contactRows.set(id, {
            id,
            type: "contact",
            attributes: {
              firstName: "Case",
              lastName: `Contact${id}`,
              email1: mail,
              state: 1,
              creationDate: crmTime(BASE_MS),
              updateDate: crmTime(UPDATE_BASE_MS),
              socialNetworks: []
            },
            relationships: { company: { data: { id: companyId, type: "company" } } }
          });
        }
      };
      const web = addCompany(1, "https://www.alpha-case.invalid/path");
      addContacts(web, ["a@other-case.invalid", "b@other-case.invalid", "c@other-case.invalid"]);
      const contactsWin = addCompany(2, "");
      addContacts(contactsWin, ["a@beta-case.invalid", "b@beta-case.invalid", "c@beta-case.invalid", freeMail(4)]);
      const onlyFree = addCompany(3, "");
      addContacts(onlyFree, [freeMail(5), freeMail(6), freeMail(7)]);
      const tie = addCompany(4, "");
      addContacts(tie, ["a@d1-case.invalid", "b@d1-case.invalid", "c@d2-case.invalid", "d@d2-case.invalid"]);
      const freeMost = addCompany(5, "");
      addContacts(freeMost, [freeMail(5), freeMail(8), freeMail(7), "d@only-case.invalid"]);
      return { web, contactsWin, onlyFree, tie, freeMost };
    },
    /* every invented name, mail and phone, to look for in what a run printed */
    secrets() {
      const out = new Set();
      for (const p of people.values()) {
        for (const v of [
          p.list.firstName,
          p.list.lastName,
          p.list.email1,
          p.list.email2,
          p.list.phone1,
          p.info.phone2,
          p.list.thumbnail
        ])
          if (v) out.add(String(v).toLowerCase());
      }
      for (const c of contactRows.values()) {
        for (const v of [c.attributes.firstName, c.attributes.lastName, c.attributes.email1, c.attributes.phone1])
          if (v) out.add(String(v).toLowerCase());
      }
      for (const c of companyRows.values()) {
        out.add(String(c.attributes.name).toLowerCase());
      }
      return out;
    }
  };
  return api;
}
