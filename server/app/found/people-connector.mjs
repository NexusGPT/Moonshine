/* The one door of the people-search routes (people-search.mjs, people-run.mjs, similar.mjs) to the people-search connector of the
   settings (moonshine.settings.yaml, connectors.people-search; its contract server/connectors/contracts/people-search.mjs).
   No route reads a setting of an outside service: the connector holds its own key and its own switch.

   peopleConnector({ settings? }) -> { name, label, connector }   loaded once per connector name (the registry's loadConnector)
   queryOf(criteria)              -> { sections, keywords? }     the input of search(): the seven sections of "Select manually"
   isEmpty(query)                 -> true when no section value and no keyword
   hasCriteria(criteria)          -> true when the criteria ask for anything: a value of a list, yearsMin above 0, or a field with a value,
                                     a range that bounds it (a from above 0 or a to) or keyword groups; values only left out ask for nobody
                                     (a connector with searchCriteria() is judged on these, not on the query of search())
   byCriteria(c)                  -> true when the connector has the contract's optional searchCriteria()
   searchPageOf(c, { criteria, query?, page, criteriaFirst?, exclude?, size? }) -> { people, total, next, notSearched?, filtered?, leftOutBy? }
                                     one page of a search: searchCriteria({ criteria, page }) when the connector has it (and criteriaFirst is
                                     not false), else search({ ...(query || queryOf(criteria)), page }) as a connector without it has always
                                     been asked; exclude and size (the contract's RUN_PARTS) go with it when the caller gives them
   addLeftOut(a, b)               -> the lines of leftOutBy of two pages added up by label (the well-shaped lines only)
   personOf(raw, source)          -> the app's person of a rawPerson (no gender, no birth date, no age: the contract keeps none);
                                     the contract's url is also its linkedin, the field the Searches screen and the found store read; its
                                     optional parts only when they hold in the contract's shape (holds, fitOf): picture (https), summary, totalYears as years
                                     and a position's description as its summary (the names the screens read), and fit
   failOf(err)                    -> { code, message }            a connector's error word as a route's error word, in plain words
   costOf(c, action)              -> { action, amount, unit, label }   cost() in the connector's own unit word; null when it has none
   similarCostOf(c, { seeds, depth, max }) -> { likely, ceiling, unit }   the credits of a similar search; null when the connector has no cost */

/** @import { ZodType } from "zod" */
/** @import { Database } from "../db/database.mjs" */
/** @import { Settings } from "../../settings/schema.mjs" */
/** @import { Criteria, PeopleSearchConnector, RawPerson, Fit, SearchInput, SearchPage, CriteriaPage } from "../../connectors/contracts/people-search.mjs" */
/** @import { ErrorCode } from "../router.mjs" */
/** One page of a search, from search() or searchCriteria(): the second adds notSearched, filtered and leftOutBy.
    @typedef {SearchPage & Partial<Pick<CriteriaPage, "notSearched" | "filtered" | "leftOutBy">>} Page */
/** The loaded connector of the settings, behind the door. @typedef {{ name: string, label: string, connector: PeopleSearchConnector }} Door */
/** One line of leftOutBy. @typedef {{ label: string, notMet: number, notShown: number }} LeftOut */
/** The criteria as a route hands them: any part may be missing. @typedef {Partial<Criteria>} LooseCriteria */
/** The input of search() without its page. @typedef {{ sections: SearchInput["sections"], keywords?: string }} Query */
import { loadSettings } from "../../settings/load.mjs";
import { loadConnector } from "../../connectors/registry.mjs";
import { SECTIONS, LIMITS, rawPerson, fit as FIT, fitCheck } from "../../connectors/contracts/people-search.mjs";
import { estimate, DEPTH_MIN } from "../similar/levels.mjs";
import { faultOf } from "../db/database.mjs";

/** The paid people searches an admin chooses between, and types a key for, on the Connections screen (adapters/providers/store.mjs PEOPLE).
    When the settings name one of them, the choice of Connections (its stored default) picks which, and the connector reads the typed key
    through the database it is given. Any other name (fixture, sample, a test folder) is used as the settings write it. */
export const MANAGED = Object.freeze(["renidly", "pdl"]);
/** A typed key that cannot be opened here (another server's APP_KEYS_SECRET): the search answers this fault and makes no call. */
export class KeyFault extends Error {
  constructor(/** @type {string} */ m) {
    super(m);
    this.name = "KeyFault";
  }
}

/** @typedef {Map<string, ReturnType<typeof loadConnector>>} Cache */
/** @type {Cache} */
const loaded = new Map();
/** @type {WeakMap<Database, Cache>} */
const byDb = new WeakMap();
/** @param {Cache} cache @param {string} name @param {NonNullable<Parameters<typeof loadConnector>[2]>} deps */
const load = (cache, name, deps) => {
  const made =
    cache.get(name) ??
    loadConnector("people-search", name, deps).catch(e => {
      cache.delete(name);
      throw e;
    });
  cache.set(name, made);
  return made;
};
/** check false: a typed key that cannot be opened does not throw (the status names the provider; it calls nothing). */
/** @param {{ settings?: Settings | null, db?: Database | null, check?: boolean }} [given] @returns {Promise<Door>} */
export async function peopleConnector({ settings, db, check = true } = {}) {
  const s = settings || loadSettings();
  let name = s.connectors["people-search"],
    c;
  if (MANAGED.includes(name) && db && typeof db.query === "function") {
    const { peopleDefault, providerKey } = await import("../adapters/providers/store.mjs");
    const chosen = await peopleDefault(db);
    if (chosen && MANAGED.includes(chosen)) name = chosen;
    const k = await providerKey(name, async () => "", db);
    if (k.error && check) throw new KeyFault(k.error);
    const cache = byDb.get(db) ?? new Map();
    byDb.set(db, cache);
    c = await load(cache, name, { settings: s, db });
  } else
    c = await load(loaded, name, {
      settings: s,
      ...(db && typeof db.query === "function" ? { db } : {})
    }); /* with the database, a key typed on Connections reaches the connector at its next call */
  return { name: c.name, label: c.label, connector: counted(c.name, c.connector) };
}
/** Tests only. */
export const forgetPeopleConnector = () => loaded.clear();

/* Every call of a connector function through the door is counted, by connector and function: what was asked (and so paid) is known
   whatever the connector. The tests read it; nothing else does. */
/** @type {Map<string, number>} */
const CALLS = new Map();
/** @type {WeakMap<object, PeopleSearchConnector>} */
const wrapped = new WeakMap();
export const connectorCalls = (/** @type {string} */ name, /** @type {string} */ fn) => CALLS.get(`${name}.${fn}`) || 0;
export const forgetConnectorCalls = () => CALLS.clear();
/** Tests only: plant a function of a connector (a slow profile read, an answer out of credits); impl null: the connector has no such
    function; plantForTests() takes every plant out. */
/** @type {Map<string, ((...args: never[]) => unknown) | null>} */
const PLANTED = new Map();
export const plantForTests = (
  /** @type {string | null} */ name = null,
  /** @type {string} */ fn = "",
  /** @type {((...args: never[]) => unknown) | null} */ impl = null
) => {
  if (!name) PLANTED.clear();
  else PLANTED.set(`${name}.${fn}`, impl);
};
/** @param {string} name @param {object} conn @returns {PeopleSearchConnector} */
function counted(name, conn) {
  if (!wrapped.has(conn)) {
    /* the target is an empty object, so a frozen connector's own properties set no rule on what the door answers */
    wrapped.set(
      conn,
      new Proxy(
        {},
        {
          get(_, k) {
            const key = `${name}.${String(k)}`,
              v = PLANTED.has(key) ? PLANTED.get(key) : Reflect.get(conn, k);
            if (typeof v !== "function") return v === null ? undefined : v;
            return (/** @type {unknown[]} */ ...a) => {
              CALLS.set(key, (CALLS.get(key) || 0) + 1);
              return v.apply(conn, a);
            };
          },
          has: (_, k) =>
            PLANTED.has(`${name}.${String(k)}`) ? PLANTED.get(`${name}.${String(k)}`) !== null : k in conn,
          ownKeys: () => Reflect.ownKeys(conn),
          getOwnPropertyDescriptor: (_, k) =>
            k in conn
              ? { value: Reflect.get(conn, k), enumerable: true, configurable: true, writable: true }
              : undefined
        }
      )
    );
  }
  return wrapped.get(conn);
}

/** @param {unknown} v @returns {string[]} */
const texts = v => (Array.isArray(v) ? v.filter(x => typeof x === "string" && x.trim()).map(x => x.trim()) : []);
/** @param {string[]} xs */
const uniq = xs => {
  /** @type {Set<string>} */
  const seen = new Set();
  return xs.filter(x => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
/* The criteria lists that fill a section beside the section's own field. */
/** @type {{ [section: string]: "industries" | "locations" | "languages" | undefined }} */
const EXTRA = { ind: "industries", loc: "locations", lang: "languages" };

/** @param {LooseCriteria | null | undefined} c @returns {Query} */
export function queryOf(c) {
  const crit = c && typeof c === "object" ? c : {},
    F = crit.fields && typeof crit.fields === "object" ? crit.fields : {};
  const inc = (/** @type {string} */ id) => texts(F[id] && F[id].inc);
  /** @type {Query["sections"]} */
  const sections = {};
  for (const s of SECTIONS) {
    const extra = EXTRA[s];
    const v = uniq([...inc(s), ...texts(extra ? crit[extra] : undefined)]);
    if (v.length) sections[s] = v;
  }
  const groups = F.key && Array.isArray(F.key.groups) ? F.key.groups.flatMap(texts) : [];
  const words = uniq([
    ...texts(crit.titles),
    ...inc("titles"),
    ...texts(crit.skills),
    ...inc("skills"),
    ...texts(crit.keywords),
    ...inc("key"),
    ...groups,
    ...texts(crit.companies),
    ...inc("comp")
  ]);
  return words.length ? { sections, keywords: words.join(" ") } : { sections };
}
/** @param {Query} q */
export const isEmpty = q => !q.keywords && !Object.keys(q.sections).length;
/** @type {("titles" | "skills" | "locations" | "companies" | "languages" | "industries" | "keywords")[]} */
const LISTS = ["titles", "skills", "locations", "companies", "languages", "industries", "keywords"];
/** @param {LooseCriteria | null | undefined} c */
export function hasCriteria(c) {
  const x = c && typeof c === "object" ? c : {},
    F = x.fields && typeof x.fields === "object" ? x.fields : {};
  const any = (/** @type {unknown} */ v) => Array.isArray(v) && v.length > 0;
  const bounds = (/** @type {unknown} */ r) => Array.isArray(r) && (Number(r[0]) > 0 || r[1] != null);
  return (
    LISTS.some(k => any(x[k])) ||
    Number(x.yearsMin) > 0 ||
    Object.values(F).some(f => f && (any(f.inc) || bounds(f.range) || any(f.groups)))
  );
}

/** @param {Door} c @returns {c is Door & { connector: Required<Pick<PeopleSearchConnector, "searchCriteria">> }} */
export const byCriteria = c => typeof c.connector.searchCriteria === "function";
/** @returns {Promise<Page>} @param {Door} c @param {{ criteria: Criteria, query?: Query | null, page?: number | string, criteriaFirst?: boolean, exclude?: string[], size?: number, key?: string }} given */
export async function searchPageOf(c, { criteria, query, page = 1, criteriaFirst = true, ...run }) {
  if (criteriaFirst && byCriteria(c)) return c.connector.searchCriteria({ criteria, page, ...run });
  return c.connector.search({ ...(query || queryOf(criteria)), page, ...run });
}

/** @param {Partial<LeftOut> | null | undefined} x @returns {x is LeftOut} */
const leftOutLine = x =>
  !!x &&
  typeof x.label === "string" &&
  !!x.label &&
  typeof x.notMet === "number" &&
  Number.isInteger(x.notMet) &&
  x.notMet >= 0 &&
  typeof x.notShown === "number" &&
  Number.isInteger(x.notShown) &&
  x.notShown >= 0;
/** @param {Partial<LeftOut>[] | null | undefined} a @param {Partial<LeftOut>[] | null | undefined} b */
export function addLeftOut(a, b) {
  /** @type {Map<string, LeftOut>} */
  const m = new Map();
  for (const x of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].filter(leftOutLine)) {
    const y = m.get(x.label) || { label: x.label, notMet: 0, notShown: 0 };
    m.set(x.label, { label: x.label, notMet: y.notMet + x.notMet, notShown: y.notShown + x.notShown });
  }
  return [...m.values()];
}

/* The optional parts of a rawPerson, each let through only when it holds in the contract's own shape (a connector's answer is not
   parsed on its way in): an https picture, texts within LIMITS, a check with a known field and verdict word. */
/** @param {ZodType} schema @param {unknown} v */
const holds = (schema, v) => v != null && schema.safeParse(v).success;
/** @param {Partial<Fit> | null | undefined} f */
function fitOf(f) {
  if (!f || typeof f !== "object") return null;
  const score = holds(FIT.shape.score, f.score) ? f.score : null,
    reason = holds(FIT.shape.reason, f.reason) ? f.reason : null;
  const checks = (Array.isArray(f.checks) ? f.checks : [])
    .filter(c => c && typeof c === "object")
    .map(c => ({ field: c.field, label: c.label, verdict: c.verdict, evidence: c.evidence ?? null }))
    .filter(c => fitCheck.safeParse(c).success)
    .slice(0, LIMITS.checks);
  return score == null && reason == null && !checks.length ? null : { score, reason, checks };
}

/** @param {Partial<RawPerson> | null | undefined} raw @param {string} source */
export function personOf(raw, source) {
  const r = raw && typeof raw === "object" ? raw : {};
  const positions = Array.isArray(r.positions) ? r.positions : [];
  const now = positions.find(p => p && p.to == null) || null;
  const fit = fitOf(r.fit),
    S = rawPerson.shape,
    D = S.positions.element.shape.description;
  return {
    id: r.id,
    name: r.name,
    headline: r.headline ?? null,
    title: now ? now.title : null,
    company: now ? (now.company ?? null) : null,
    location: r.location ?? null,
    url: r.url ?? null,
    linkedin: r.url ?? null /* url stays too: similar.mjs's contact rules read it */,
    skills: Array.isArray(r.skills) ? r.skills : [],
    languages: Array.isArray(r.languages) ? r.languages.map(l => l.name) : [],
    languagesLevel: Array.isArray(r.languages) ? r.languages.map(l => ({ name: l.name, level: l.level ?? null })) : [],
    experience: positions.map(p => ({
      title: p.title,
      company: p.company ?? null,
      from: p.from ?? null,
      to: p.to ?? null,
      current: p.to == null,
      ...(holds(D, p.description) ? { summary: p.description } : {})
    })),
    education: Array.isArray(r.education)
      ? r.education.map(e => ({ school: e.school, degree: e.degree ?? null, field: e.field ?? null }))
      : [],
    ...(holds(S.picture, r.picture) ? { picture: r.picture } : {}),
    ...(holds(S.summary, r.summary) ? { summary: r.summary } : {}),
    ...(holds(S.totalYears, r.totalYears) ? { years: r.totalYears } : {}),
    ...(fit ? { fit } : {}),
    source
  };
}

/** @type {{ [code: string]: [ErrorCode, string] | undefined }} */
/** @type {{ [code: string]: [ErrorCode, string] }} */
const WORDS = {
  "not-connected": ["unavailable", "The people search is not connected yet: open Connections."],
  refused: ["refused", "The people search refused this request."],
  unavailable: ["unavailable", "The people search did not answer in time. Try again."],
  "rate-limited": ["unavailable", "The people search asks to wait before the next search. Try again in a minute."],
  busy: ["unavailable", "The people search is busy. Try again in a minute."],
  "not-found": ["not-found", "The people search does not know this person."],
  invalid: ["invalid", "The people search cannot read these criteria."]
};
/** Out of credits has its own sentence, for every connector: a refusal whose own words name credits (renidly and pdl say "no credits left").
    The connector's words are only read for that one word, never shown. */
export const OUT_OF_CREDITS =
  "The people search has no credits left. The people already read are kept. Add credits, then press Continue.";
/** @param {unknown} error @returns {{ code: ErrorCode, message: string, outOfCredits?: boolean }} */
export function failOf(error) {
  const err = faultOf(error);
  if (err && err.name === "KeyFault") return { code: "unavailable", message: err.message };
  if (err && err.name === "ConnectorError" && err.code === "refused" && /credit/i.test(String(err.message || "")))
    return { code: "refused", message: OUT_OF_CREDITS, outOfCredits: true };
  /** @type {[ErrorCode, string]} */
  const unanswered = ["unavailable", "The people search could not answer. Try again."];
  const w = WORDS[err.name === "ConnectorError" ? (err.code ?? "") : ""] || unanswered;
  return { code: w[0], message: w[1] };
}

export async function costOf(/** @type {Door} */ c, /** @type {"search" | "profile" | "similar"} */ action) {
  if (typeof c.connector.cost !== "function") return { action, amount: null, unit: null, label: c.label };
  const { amount, unit } = await c.connector.cost({ action });
  return { action, amount, unit, label: c.label };
}

/** The cost of a similar search before any call: { likely, ceiling, unit }. The calls of a run by levels (similar/levels.mjs estimate:
    likely calls, and the hard stop ceilingOf(max), which grows with the cap) times the connector's cost of one similar call.
    A connector that answers no cost (no cost(), or no amount): likely, ceiling and unit null. Throws SimilarInputError on a refused input. */
/** @param {Door} c @param {{ seeds?: { id?: string | null, entityId?: string, address?: string }[], depth?: number, max?: number }} [given] */
export async function similarCostOf(c, { seeds, depth = DEPTH_MIN, max } = {}) {
  const calls = estimate({
    seeds: (Array.isArray(seeds) ? seeds : []).map(s => (s && s.id != null ? { entityId: s.id } : s)),
    depth,
    max
  });
  const { amount, unit } = await costOf(c, "similar");
  if (amount == null || !Number.isFinite(amount)) return { likely: null, ceiling: null, unit: null };
  return { likely: calls.likely * amount, ceiling: calls.ceiling * amount, unit };
}
