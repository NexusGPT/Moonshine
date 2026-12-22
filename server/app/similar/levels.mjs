/* Similar search by levels (journey R53, spec R-047).

   runSimilar(input, deps) runs the search; estimate(input) says its cost before any call. Pure: every outside thing is given in
   `deps`; this file reaches no network, no database, no file, no clock of its own.

   input { seeds: [{ entityId } | { address }] (1 to SEEDS_MAX, a profile address is resolved first), depth (DEPTH_MIN to DEPTH_MAX),
           max (people to keep, a whole number from 1), filter? { countries?: [text], towns?: [text], languages?: [text] },
           ceiling? (credits; the run's hard stop is the smaller of it and ceilingOf(max)) }
   deps  { similar(entityId) -> { people: [{ entityId, handle, firstName, lastName, headline }] }, enrich(entityId) -> record,
           resolve(address) -> { entityId }, allowed(person) -> true when the caller's rules of contact let this person be contacted
           (do not contact, works at the client, contacted in the last 90 days), known: ids the caller already holds,
           clock() -> Date, log?(line) }
   Each vendor function may throw { code: "payment" } (no credit: the run stops), { code: "busy" } (asked again once, then the run
   stops with what it has) or any other error (that candidate, that ask or that seed is skipped and counted).

   Levels: the seeds are level 0. Level 1 holds the KEPT similar people of the seeds; level N+1 is asked only from the people kept at
   level N, in the order they were kept. A person met twice is taken once, at the first level that met it (kept or dropped, it is never
   enriched again). A seed and a known person are never enriched, never come back, never start a level.
   Filter, in this order, on the enriched record: place (country is one of the asked countries, by name or by code; when towns are
   asked, the town holds one of them; no country at all = dropped and counted noPlace too), languages (given and none asked = dropped;
   none given = kept with languageUnknown: true), then the caller's rule on the mapped person.
   Stops: "depth" (the last level done), "max" (the kept count reached max: no enrich after the last kept one), "empty" (a level kept
   nobody, or no seed could be used), "ceiling" (the next call would pass the hard stop: never one credit over), "payment", "busy".
   Credits: every call made to the vendor is counted by kind before it is made (a refused or failed call too), so the total equals
   the vendor's own count of calls.
   Answer { people: [person record + level, from, seed, languageUnknown], levels: [{ level, asked, candidates, enriched, kept,
            askFailed, dropped: { place, noPlace, language, rule, failed } }], credits: { similar, enrich, resolve, total },
            stopped, ceiling, seedsFailed }
   A log line holds counts and codes only: never a name, a headline or an error message. */

/** @import { VRecord } from "./map-renidly.mjs" */
/** A seed of a run, checked: a profile id, or an address still to resolve. @typedef {{ entityId?: string, address?: string }} Seed */
/** What a run is asked: each part is checked by checkRun before it is used.
    @typedef {{ seeds?: unknown, depth?: unknown, max?: unknown, filter?: { countries?: unknown, towns?: unknown, languages?: unknown } | null,
      ceiling?: unknown }} RunInput */
/** @typedef {{ countries: string[], towns: string[], languages: string[] }} Filter */
/** A person the run keeps. @typedef {ReturnType<typeof mapRenidly> & { id: string }} Kept */
/** What a run is given to reach the vendor and the caller's rules (see the head of this file).
    @typedef {{ similar: (entityId: string) => Promise<{ people?: ({ entityId?: unknown } | null)[] }>,
      enrich: (entityId: string) => Promise<VRecord | null>, resolve: (address: string) => Promise<{ entityId?: unknown } | null>,
      allowed: (person: Kept) => boolean | Promise<boolean>, known?: Set<unknown> | unknown[], clock: () => Date,
      log?: (line: string) => void }} Deps */
import { mapRenidly, placeOf, languagesOf } from "./map-renidly.mjs";

export const DEPTH_MIN = 1;
export const DEPTH_MAX = 10;
export const SEEDS_MAX = 5; /* journey R53 step 1: "up to five seeds" */
export const PEOPLE_PER_CALL = 20;
export const CEILING_FACTOR = 2;
export const CEILING_EXTRA = 10;
export const ceilingOf = (/** @type {number} */ max) => CEILING_FACTOR * max + CEILING_EXTRA;
export const STOPS = ["depth", "max", "empty", "ceiling", "payment", "busy"];
const LOG = "[app:similar]";

/** A refused input: code "invalid", the field it names, a plain message (never a person's data). */
export class SimilarInputError extends Error {
  constructor(/** @type {string} */ field, /** @type {string} */ message) {
    super(message);
    this.name = "SimilarInputError";
    this.code = "invalid";
    this.field = field;
  }
}
/** @param {string} field @param {string} message @returns {never} */
function refuse(field, message) {
  throw new SimilarInputError(field, message);
}
/** @param {unknown} v */
const idOf = v =>
  typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : null;
const texts = (/** @type {unknown} */ v, /** @type {string} */ field) => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.some(x => typeof x !== "string")) refuse(field, `${field} must be a list of texts`);
  return [...new Set(v.map(x => x.trim().toLowerCase()).filter(Boolean))];
};

/** @param {unknown} seeds @returns {Seed[]} */
function checkSeeds(seeds) {
  if (!Array.isArray(seeds) || seeds.length < 1 || seeds.length > SEEDS_MAX)
    refuse("seeds", `give 1 to ${SEEDS_MAX} seeds`);
  return seeds.map(s => {
    const id = s && typeof s === "object" ? idOf(s.entityId) : null;
    if (id) return { entityId: id };
    const address =
      s && typeof s === "object" && typeof s.address === "string" && s.address.trim() ? s.address.trim() : null;
    if (address) return { address };
    return refuse("seeds", "each seed is { entityId } or { address }");
  });
}
/** @param {RunInput} input */
function checkDepthMax(input) {
  const { depth, max } = input;
  if (typeof depth !== "number" || !Number.isInteger(depth) || depth < DEPTH_MIN || depth > DEPTH_MAX)
    refuse("depth", `depth must be a whole number from ${DEPTH_MIN} to ${DEPTH_MAX}`);
  if (typeof max !== "number" || !Number.isInteger(max) || max < 1) refuse("max", "max must be a whole number from 1");
  return { depth, max };
}
/** The input of a run, checked; throws SimilarInputError. */
/** @param {RunInput | null | undefined} input */
export function checkRun(input) {
  const i = input && typeof input === "object" ? input : {};
  const seeds = checkSeeds(i.seeds),
    { depth, max } = checkDepthMax(i);
  /** @type {NonNullable<RunInput["filter"]>} */
  const f = i.filter && typeof i.filter === "object" ? i.filter : {};
  const filter = {
    countries: texts(f.countries, "countries"),
    towns: texts(f.towns, "towns"),
    languages: texts(f.languages, "languages")
  };
  const given = i.ceiling;
  if (given != null && (typeof given !== "number" || !Number.isInteger(given) || given < 1))
    refuse("ceiling", "ceiling must be a whole number from 1");
  const ceiling = Math.min(typeof given === "number" ? given : Infinity, ceilingOf(max));
  return { seeds, depth, max, filter, ceiling };
}

/** The cost of a run before any call: { likely, ceiling } credits. likely = the people it can keep (max, or fewer when the depth
    cannot reach max at PEOPLE_PER_CALL a call) + the similar calls needed to reach them + the seeds to resolve. */
/** @param {RunInput | null | undefined} input */
export function estimate(input) {
  const i = input && typeof input === "object" ? input : {};
  const seeds = checkSeeds(i.seeds),
    { depth, max } = checkDepthMax(i);
  const resolves = seeds.filter(s => s.address).length;
  let left = max,
    parents = seeds.length,
    calls = 0,
    reach = 0;
  for (let level = DEPTH_MIN; level <= depth && left > 0 && parents > 0; level++) {
    let next = 0;
    for (let p = 0; p < parents && left > 0; p++) {
      const got = Math.min(PEOPLE_PER_CALL, left);
      calls++;
      left -= got;
      next += got;
      reach += got;
    }
    parents = next;
  }
  return { likely: reach + calls + resolves, ceiling: ceilingOf(max) };
}

const holds = (/** @type {string} */ text, /** @type {string} */ word) =>
  new RegExp(`(^|[^\\p{L}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}])`, "iu").test(text);
/** The filter's verdict on one enriched record: { keep: true, languageUnknown } or { keep: false, why: "place"|"language", noPlace }. */
/** @param {VRecord | null | undefined} record @param {Filter} filter
    @returns {{ keep: false, why: "place", noPlace: boolean } | { keep: false, why: "language", noPlace?: undefined } | { keep: true, languageUnknown: boolean }} */
export function judge(record, filter) {
  const pl = placeOf(record);
  if (filter.countries.length) {
    if (!pl.country && !pl.countryCode) return { keep: false, why: "place", noPlace: true };
    const c = [pl.country, pl.countryCode].filter(x => x != null).map(x => x.toLowerCase());
    if (!filter.countries.some(x => c.includes(x))) return { keep: false, why: "place", noPlace: false };
  }
  if (filter.towns.length) {
    const city = pl.city;
    if (!city) return { keep: false, why: "place", noPlace: !pl.country && !pl.countryCode };
    if (!filter.towns.some(t => holds(city, t))) return { keep: false, why: "place", noPlace: false };
  }
  const langs = languagesOf(record);
  if (!langs.length) return { keep: true, languageUnknown: true };
  if (filter.languages.length && !filter.languages.some(l => langs.some(x => holds(x, l))))
    return { keep: false, why: "language" };
  return { keep: true, languageUnknown: false };
}

const codeOf = (/** @type {unknown} */ err) => {
  const code = typeof err === "object" && err !== null && "code" in err ? err.code : null;
  return typeof code === "string" && /^[a-z0-9_-]{1,32}$/i.test(code) ? code : "error";
};

/** The functions of deps are checked before any call (resolve only when a seed is an address, and then it is there).
    @param {Partial<Deps>} d @param {Seed[]} seeds @returns {asserts d is Deps} */
function checkDeps(d, seeds) {
  for (const k of /** @type {const} */ (["similar", "enrich", "allowed", "clock"]))
    if (typeof d[k] !== "function") refuse("deps", `deps.${k} must be a function`);
  if (seeds.some(s => s.address) && typeof d.resolve !== "function")
    refuse("deps", "deps.resolve must be a function for a seed given as an address");
}

/** Runs the similar search level by level. Throws SimilarInputError on a refused input; never throws for a vendor error. */
/** @param {RunInput} input @param {Partial<Deps>} deps */
export async function runSimilar(input, deps) {
  const { seeds, depth, max, filter, ceiling } = checkRun(input);
  /** @type {Partial<Deps>} */
  const d = deps && typeof deps === "object" ? deps : {};
  checkDeps(d, seeds);
  const log = typeof d.log === "function" ? d.log : () => {};
  const now = d.clock();
  const credits = { similar: 0, enrich: 0, resolve: 0, total: 0 };
  const seen = new Set(
    [...(d.known instanceof Set ? d.known : Array.isArray(d.known) ? d.known : [])].flatMap(x => idOf(x) ?? [])
  );
  const people = [],
    levels = [];
  let stopped = null,
    seedsFailed = 0;

  /* One vendor call: counted before it is made; busy is asked again once. { value } | { stop } | { failed } */
  /** @template A, V @param {"similar" | "enrich" | "resolve"} kind @param {(arg: A) => Promise<V>} fn @param {A} arg
      @returns {Promise<{ value?: V, stop?: string, failed?: boolean }>} */
  async function call(kind, fn, arg) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (credits.total + 1 > ceiling) return { stop: "ceiling" };
      credits[kind]++;
      credits.total++;
      try {
        return { value: await fn(arg) };
      } catch (err) {
        const code = codeOf(err);
        if (code === "payment") return { stop: "payment" };
        if (code === "busy") {
          if (attempt === 0) continue;
          return { stop: "busy" };
        }
        log(`${LOG} ${kind} failed code=${code}`);
        return { failed: true };
      }
    }
    return { stop: "busy" };
  }

  /* level 0: the seeds, in the given order, once each */
  /** @type {{ id: string, seed: string }[]} */
  let frontier = [];
  for (const s of seeds) {
    let id = s.entityId ?? null;
    if (!id) {
      const r = await call("resolve", d.resolve, s.address ?? "");
      if (r.stop) {
        stopped = r.stop;
        break;
      }
      id = r.failed ? null : idOf(r.value?.entityId);
      if (!id) {
        seedsFailed++;
        continue;
      }
    }
    if (frontier.some(f => f.id === id)) continue;
    seen.add(id);
    frontier.push({ id, seed: id });
  }
  if (!stopped && !frontier.length) stopped = "empty";

  for (let level = DEPTH_MIN; !stopped && level <= depth; level++) {
    const L = {
      level,
      asked: 0,
      candidates: 0,
      enriched: 0,
      kept: 0,
      askFailed: 0,
      dropped: { place: 0, noPlace: 0, language: 0, rule: 0, failed: 0 }
    };
    levels.push(L);
    const next = [];
    for (const parent of frontier) {
      const r = await call("similar", d.similar, parent.id);
      if (r.stop) {
        stopped = r.stop;
        break;
      }
      L.asked++;
      if (r.failed) {
        L.askFailed++;
        continue;
      }
      for (const stub of Array.isArray(r.value?.people) ? r.value.people : []) {
        const id = idOf(stub?.entityId);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        L.candidates++;
        const e = await call("enrich", d.enrich, id);
        if (e.stop) {
          stopped = e.stop;
          break;
        }
        if (e.failed || !e.value || typeof e.value !== "object") {
          L.dropped.failed++;
          continue;
        }
        L.enriched++;
        const v = judge(e.value, filter);
        if (!v.keep) {
          L.dropped[v.why]++;
          if (v.noPlace) L.dropped.noPlace++;
          continue;
        }
        const person = {
          ...mapRenidly(e.value, {
            level,
            from: parent.id,
            seed: parent.seed,
            languageUnknown: v.languageUnknown,
            now
          }),
          id
        };
        let ok = false;
        try {
          ok = (await d.allowed(person)) === true;
        } catch (err) {
          log(`${LOG} rule failed code=${codeOf(err)}`);
          L.dropped.failed++;
          continue;
        }
        if (!ok) {
          L.dropped.rule++;
          continue;
        }
        people.push(person);
        next.push({ id, seed: parent.seed });
        L.kept++;
        if (people.length >= max) {
          stopped = "max";
          break;
        }
      }
      if (stopped) break;
    }
    if (!stopped && !next.length) stopped = "empty";
    frontier = next;
  }
  if (!stopped) stopped = "depth";
  log(
    `${LOG} stopped=${stopped} levels=${levels.length} kept=${people.length} credits=${credits.total} similar=${credits.similar} enrich=${credits.enrich} resolve=${credits.resolve} seedsFailed=${seedsFailed}`
  );
  return { people, levels, credits, stopped, ceiling, seedsFailed };
}
