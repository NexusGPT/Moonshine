/* Read-only statements only (SQL below); nothing is written; one log line per build: counts and ms.
   A person marked removed is not indexed. A CV record counts only when it is SHOWN under its person (as the copy's CV route answers it: the
   person's list names the file, the file's own record and the CV record both name the person). */

/** @import { Queryable, Rows } from "../db/database.mjs" */
/** @import { Field, Index } from "./index.mjs" */
/** @import { FactCtx } from "./facts.mjs" */
/** The index this process keeps: the people's index, the dated context, the people with a shown CV.
    @typedef {{ I: Index, ctx: FactCtx, withCv: Set<number>, version: string | null, builtAt: string, ms: number, settings: { cvChars: number, joinedFields: Field[] } }} Built
    What memoryCheck answers. @typedef {{ ok: boolean, rss: number, gain: number, limit: number | null }} Memory
    The one index of this process, and the build in flight.
    @typedef {{ db: Queryable, version: string, ready: Built | null, building: Promise<Built> | null }} Slot */
import fs from "node:fs";
import { copyVersion } from "../crm-copy/read/kept.mjs";
import { buildIndex } from "./index.mjs";
import { contextOf } from "./facts.mjs";

const AGG = (/** @type {string} */ col, /** @type {string} */ expr) =>
  `(select string_agg(coalesce(${expr}, ''), ' . ') from jsonb_array_elements(case jsonb_typeof(${col}) when 'array' then ${col} else '[]'::jsonb end) t)`;
const NAMEISH = (/** @type {string[]} */ keys) =>
  `case jsonb_typeof(t) when 'string' then t #>> '{}' when 'object' then coalesce(${keys.map(k => `t ->> '${k}'`).join(", ")}) end`;
export const SQL = {
  people: `select p.id, coalesce(p.title, '') as t,
  concat_ws(' . ', p.skills, ${AGG("p.tools", NAMEISH(["tool", "name"]))}, ${AGG("p.expertise_areas", NAMEISH(["name", "title"]))}, ${AGG("p.activity_areas", NAMEISH(["name", "title"]))}) as s,
  concat_ws(' . ', p.summary, p.description, p.training, ${AGG("p.diplomas", NAMEISH(["diploma", "name", "title"]))}) as o,
  p.crm_created_at as created
  from crm_person p where p.removed_at is null`,
  cvs: `select r.value ->> 'person' as person, concat_ws(' . ', r.value ->> 'role',
    (select string_agg(concat_ws(' . ', e ->> 'role', e ->> 'org', e ->> 'text'), ' . ') from jsonb_array_elements(case jsonb_typeof(r.value -> 'experiences') when 'array' then r.value -> 'experiences' else '[]'::jsonb end) e),
    (select string_agg(e ->> 'title', ' . ') from jsonb_array_elements(case jsonb_typeof(r.value -> 'degrees') when 'array' then r.value -> 'degrees' else '[]'::jsonb end) e),
    (select string_agg(e ->> 'title', ' . ') from jsonb_array_elements(case jsonb_typeof(r.value -> 'certifications') when 'array' then r.value -> 'certifications' else '[]'::jsonb end) e),
    (select string_agg(e ->> 'tool', ' . ') from jsonb_array_elements(case jsonb_typeof(r.value -> 'tools') when 'array' then r.value -> 'tools' else '[]'::jsonb end) e)
  ) as text
  from app_state r
  join app_state fr on fr.key = '@server/person-file.' || substr(r.key, 19)
  join app_state l on l.key = '@server/person-cvs.' || (r.value ->> 'person')
  where r.key like '@server/person-cv.%' and substr(r.key, 19) ~ '^[0-9a-f]{16}$'
    and fr.value ->> 'person' = r.value ->> 'person'
    and jsonb_typeof(l.value -> 'files') = 'array' and l.value -> 'files' ? substr(r.key, 19)`,
  cvPeople: `select distinct r.value ->> 'person' as person
  from app_state r
  join app_state fr on fr.key = '@server/person-file.' || substr(r.key, 19)
  join app_state l on l.key = '@server/person-cvs.' || (r.value ->> 'person')
  where r.key like '@server/person-cv.%' and substr(r.key, 19) ~ '^[0-9a-f]{16}$'
    and fr.value ->> 'person' = r.value ->> 'person'
    and jsonb_typeof(l.value -> 'files') = 'array' and l.value -> 'files' ? substr(r.key, 19)`,
  actions:
    "select about_kind || ':' || about_id as person, action_date as at from crm_action where removed_at is null and about_kind in ('candidate', 'resource') and about_id is not null and action_date is not null",
  proposals:
    "select pos.person_id as person, pos.opportunity_id as need, pos.crm_created_at as at, o.company_id as company from crm_positioning pos left join crm_opportunity o on o.crm_id = pos.opportunity_id where pos.removed_at is null and pos.person_id is not null"
};

/** The build reads only WHICH people have a shown CV record (for hasCv and withCv). The CV text
    stays an option: APP_MATCH_CV_CHARS (characters kept per person, 0 = none) and APP_MATCH_JOINED (fields with joined words, as
    "t,s"; empty = none). */
export function settingsFrom(env = process.env) {
  const n = Number.parseInt(String(env.APP_MATCH_CV_CHARS ?? "0"), 10);
  const joined = String(env.APP_MATCH_JOINED ?? "")
    .split(",")
    .map(x => x.trim())
    .filter(
      /** @param {string} x @returns {x is Field} */
      x => ["t", "s", "o", "c"].includes(x)
    );
  return { cvChars: Number.isFinite(n) && n > 0 ? n : 0, joinedFields: joined };
}
/** @type {Readonly<{ cvChars: number, joinedFields: readonly Field[] }>} */
export const MATCH_DEFAULTS = Object.freeze({ cvChars: 0, joinedFields: Object.freeze([]) });

/** Reads the copy and builds { I, ctx, withCv: Set of person indexes, version, builtAt, ms, settings }. */
/** @param {Queryable} db @param {{ version?: string | null, cvChars?: number, joinedFields?: readonly Field[], log?: (line: string) => void }} [options]
    @returns {Promise<Built>} */
export async function buildMatchIndex(
  db,
  {
    version = null,
    cvChars = MATCH_DEFAULTS.cvChars,
    joinedFields = MATCH_DEFAULTS.joinedFields,
    log = console.log
  } = {}
) {
  const t0 = performance.now();
  /** @type {Rows<{ id: string, t: string | null, s: string | null, o: string | null, created: string | null }>} */
  const peopleRows = await db.query(SQL.people);
  const people = peopleRows.rows;
  /** @type {{ person: string | null, text?: string | null }[]} */
  let cvRows = [];
  try {
    /** @type {Rows<{ person: string | null, text?: string | null }>} */
    const got = await db.query(cvChars > 0 ? SQL.cvs : SQL.cvPeople);
    cvRows = got.rows;
  } catch (e) {
    if (!/app_state/.test(String(e instanceof Error ? e.message : ""))) throw e;
  } /* no state table: no CV */
  const cv = new Map();
  for (const r of cvRows)
    if (r.person) cv.set(r.person, cvChars > 0 ? (cv.get(r.person) ?? "") + " . " + (r.text ?? "") : "");
  /** @type {Rows<{ person: string, at: string | null }>} */
  const actRows = await db.query(SQL.actions);
  /** @type {Rows<{ person: string, need: string | null, at: string | null, company: string | null }>} */
  const propRows = await db.query(SQL.proposals);
  const [acts, props] = [actRows.rows, propRows.rows];
  const rows = people.map(p => ({
    id: p.id,
    t: p.t ?? "",
    s: p.s ?? "",
    o: p.o ?? "",
    c: cvChars > 0 ? (cv.get(p.id) ?? "").slice(0, cvChars) : ""
  }));
  const I = buildIndex(rows, { joinedFields }),
    ctx = contextOf(I.ids, people, acts, props);
  const withCv = new Set();
  I.ids.forEach((id, i) => {
    if (cv.has(id)) withCv.add(i);
  });
  const ms = Math.round(performance.now() - t0);
  log(
    `[app:match] index built: people ${I.n}, with a shown CV ${withCv.size}, CV characters kept ${cvChars}, joined fields ${joinedFields.length}, actions ${acts.length}, proposals ${props.length}, ms ${ms}`
  );
  return {
    I,
    ctx,
    withCv,
    version,
    builtAt: new Date().toISOString(),
    ms,
    settings: { cvChars, joinedFields: [...joinedFields] }
  };
}

/* ---- N3: the memory guard ---- */
/** The memory the default index adds, measured at the online size with invented data (match-server/logs/41: rss +101 MB): rounded up. */
export const EXPECTED_GAIN_BYTES = 150 * 1048576;
export const GUARD_SHARE = 0.85;
/** The process's memory limit in bytes from its cgroup (v2 memory.max, else v1 memory.limit_in_bytes), or null when none can be read. */
/** @param {(file: string) => string} [read] */
export function memoryLimit(read = f => fs.readFileSync(f, "utf8")) {
  for (const f of ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"]) {
    let t;
    try {
      t = read(f).trim();
    } catch {
      continue;
    }
    const n = Number(t);
    if (t !== "max" && Number.isFinite(n) && n > 0 && n < 2 ** 60) return n;
  }
  return null;
}
/** { ok, rss, gain, limit } : ok false when the rss plus the expected gain would pass GUARD_SHARE of a readable limit. */
/** @param {{ limit?: number | null, rss?: number, gain?: number }} [measured] @returns {Memory} */
export function memoryCheck({
  limit = memoryLimit(),
  rss = process.memoryUsage().rss,
  gain = EXPECTED_GAIN_BYTES
} = {}) {
  return { ok: limit === null || rss + gain <= GUARD_SHARE * limit, rss, gain, limit };
}

/* ---- N4: one index and one build per PROCESS ---- */
/* slot = { db, version, ready, building }: the one index this process keeps. A new version (or another database) drops the old index
   BEFORE the new build starts, so two indexes are never held together; a second ask while a build runs gets the building answer. */
/** @type {Slot | null} */
let slot = null;
/** @type {(measured?: Parameters<typeof memoryCheck>[0]) => Memory} */
let GUARD = o => memoryCheck(o);
/** Tests: replace the guard (a function returning { ok, rss, gain, limit }); `null` puts the default back. */
/** @param {typeof GUARD | null} fn */
export const useGuard = fn => {
  GUARD = fn ?? (o => memoryCheck(o));
};
/** The index for this version of the copy: { ready } when built; { building: true } while a build runs (started when absent);
    { refused: true, ...numbers } when the memory guard says no (nothing is built). `wait`: return the build's promise. */
/** @param {Queryable} db @param {{ wait?: boolean, build?: typeof buildMatchIndex, options?: ReturnType<typeof settingsFrom>, guard?: typeof GUARD, log?: (line: string) => void }} [how]
    @returns {Promise<{ ready: Built, building?: undefined, refused?: undefined } | { building: true, ready?: undefined, refused?: undefined }
      | { refused: true, rss: number, gain: number, limit: number | null, ready?: undefined, building?: undefined }>} */
export async function indexFor(
  db,
  { wait = false, build = buildMatchIndex, options = settingsFrom(), guard = GUARD, log = console.log } = {}
) {
  const v = await copyVersion(db),
    key = v.version ?? "none";
  if (slot && slot.db === db && slot.version === key && slot.ready) return { ready: slot.ready };
  if (slot && slot.building) {
    if (wait && slot.db === db && slot.version === key) return { ready: await slot.building };
    return { building: true };
  }
  if (slot) {
    slot.ready = null;
    slot = null;
  } /* the older index goes before a new one is built */
  const m = guard();
  if (!m.ok) {
    log(
      `[app:match] index not built: rss MB ${Math.round(m.rss / 1048576)}, expected gain MB ${Math.round(m.gain / 1048576)}, limit MB ${Math.round((m.limit ?? 0) / 1048576)}, share ${GUARD_SHARE}`
    );
    return { refused: true, rss: m.rss, gain: m.gain, limit: m.limit };
  }
  /** @type {Slot} */
  const mine = { db, version: key, ready: null, building: null };
  slot = mine;
  mine.building = build(db, { ...options, version: v.version })
    .then(r => {
      if (slot === mine) mine.ready = r;
      return r;
    })
    .catch(e => {
      if (slot === mine) slot = null;
      throw e;
    })
    .finally(() => {
      mine.building = null;
    });
  mine.building.catch(e =>
    console.error(`[app:match] index build failed: ${e?.code ?? e?.name ?? "error"}`)
  ); /* not kept; the next ask builds again */
  if (wait) return { ready: await mine.building };
  return { building: true };
}
/** Forget the kept index (tests). */
export const forgetIndex = () => {
  slot = null;
};
/** What the process holds (tests): { held: 0 | 1, building }. */
export const heldIndexes = () => ({ held: slot && slot.ready ? 1 : 0, building: Boolean(slot && slot.building) });
