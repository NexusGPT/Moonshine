/* The searches job: every search of x.searches whose schedule (set by a person: the item's f) has a time after its
   last scheduled run and at or before now starts its run on the people-search connector of the settings.

   A run is one search() of the connector with the values of the search (sections of "Select manually" and the
   keywords): the page after the one the run before read, when that page named a cursor (the chain below), else the first.
   It writes on the item: ranAt (the time of the schedule it ran for: the next tick finds nothing due
   until the schedule's next time), last, found, fresh (the people not found by the run before), ids, state, and
   run, the field the pages read for the last run of a search: { id, status: "done", running: false, taken, total, found,
   by: "schedule", at, people }. id names the run document it wrote, RUN_PREFIX + id, in the shape of the run route
   (routes/v3/people-run.mjs: { v: 3, source, userId: null, by: "schedule", search, startedAt, at, criteria, status: "done",
   taken, total, found, pages, docs, ids }, its people in RUN_PREFIX + id + ".p0"). The run route answers only the
   person who started a run, so run.people holds the run's people (personOf, the shape of the route's answer): the
   Searches page lists them, puts them in the search's need at the first step with this run, and writes run back
   without people. People of an earlier scheduled run the page has not taken yet stay in run.people.
   The chain of a search is kept on the server only, never on the item a page writes, so no caller can hand the connector a
   cursor: CHAIN_PREFIX + a hash of the item's id, name and need -> { search, of, next, held }. next: the cursor text the last
   page named (the contract's page text); of: the input it was named for; held: the ids of the last HELD_MAX people the search
   bought, given as exclude to every page, so a new chain (new criteria) pays for none of them again. A cursor the connector
   refuses for good (not-found, invalid) is dropped: the search is "Failed" for that time of its schedule, and the next time
   starts a new chain, never the same cursor again.
   x.searches is read and written as the page stores it, { v, d: [...] }, or as a bare list.
   Left as they are: a search with no schedule of a person, a paused one, one of the CRM alone (the CRM copy
   holds its people), one with nothing to search. A search that fails is left as it was and named in the note. */

/** @import { Database } from "../db/database.mjs" */
/** @import { SearchInput, SearchPage } from "../../connectors/contracts/people-search.mjs" */
/** @import { SearchValue, Stored, StoredSearch } from "./stored-docs.ts" */
/** The run a scheduled search writes: its id, its people and its time. @typedef {Awaited<ReturnType<typeof saveRun>>} Saved */
import { faultOf } from "../db/database.mjs";
import { randomUUID, createHash } from "node:crypto";
import { SECTIONS } from "../../connectors/contracts/people-search.mjs";
import { personOf } from "../found/people-connector.mjs";
import { searchDue } from "./when.mjs";
import { readDoc, updateDoc, JOB_WRITER } from "./docs.mjs";

export const KEY = "x.searches";
export const RUN_PREFIX = "@server/people-run.";
/** The list of searches of the stored value: the page's envelope { v, d } or a bare list. */
/** @type {(v: Stored<StoredSearch[]> | null | undefined) => StoredSearch[] | null} */
const listOf = v => (Array.isArray(v) ? v : v && typeof v === "object" && Array.isArray(v.d) ? v.d : null);
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
export const CHAIN_PREFIX = "@server/search-chain.";
/** The most ids of people bought a search keeps to leave out (the most one paid people search takes at once). */
export const HELD_MAX = 1000;
/** @type {(item: StoredSearch) => `@server/search-chain.${string}`} */
const chainKey = item =>
  `${CHAIN_PREFIX}${createHash("sha256")
    .update(JSON.stringify([item.id ?? null, item.name ?? null, item.need ?? null]))
    .digest("hex")
    .slice(0, 40)}`;
/** Writes the run document of one scheduled run and its people; answers the run's id. */
async function saveRun(
  /** @type {Database} */ db,
  /** @type {{ source: string, item: StoredSearch, input: SearchInput, got: SearchPage, now: Date }} */ {
    source,
    item,
    input,
    got,
    now
  }
) {
  const id = randomUUID(),
    people = got.people.map(p => personOf(p, source)),
    at = now.toISOString();
  if (people.length) await db.query(PUT, [`${RUN_PREFIX}${id}.p0`, JSON.stringify({ people }), JOB_WRITER]);
  const run = {
    v: 3,
    source,
    userId: null,
    by: JOB_WRITER,
    search: item.id ?? item.name ?? null,
    startedAt: at,
    at,
    criteria: input,
    status: "done",
    taken: people.length,
    total: got.total ?? people.length,
    found: got.total ?? people.length,
    pages: 1,
    docs: people.length ? [{ k: 0, n: people.length }] : [],
    ids: people.map(p => p.id)
  };
  await db.query(PUT, [`${RUN_PREFIX}${id}`, JSON.stringify(run), JOB_WRITER]);
  return { id, people, at };
}
/** The run field of the item after a scheduled run: the run, with its people and the ones an earlier run left untaken. */
/** @param {StoredSearch["run"]} prev @param {Saved & { found: number }} r */
function runOf(prev, r) {
  const people = [...r.people],
    ids = new Set(people.map(p => p.id));
  if (prev && typeof prev === "object" && Array.isArray(prev.people))
    for (const p of prev.people)
      if (p && !ids.has(p.id)) {
        ids.add(p.id);
        people.push(p);
      }
  return {
    id: r.id,
    status: "done",
    running: false,
    taken: r.people.length,
    total: r.found,
    found: r.found,
    by: JOB_WRITER,
    at: r.at,
    people
  };
}
const KEYWORD_FIELDS = ["titles", "skills", "key", "comp", "pastco"];
const CRITERIA_WORDS = ["titles", "skills", "keywords", "companies"];

const valid = (/** @type {Date} */ d) => d instanceof Date && !Number.isNaN(d.getTime());
/** @param {SearchValue[] | null | undefined} v */
const words = v =>
  (Array.isArray(v) ? v : [])
    .map(x => (typeof x === "string" ? x : x && typeof x === "object" ? (x.label ?? x.value ?? x.name) : null))
    .flatMap(x => (typeof x === "string" && x.trim() ? [x.trim()] : []));
/** The date of a text; an invalid one when there is none. @param {string | undefined} v */
const dateOf = v => new Date(v === undefined ? NaN : v);
const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");
const stamp = (/** @type {Date} */ d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The connector's input of a search: its fields (the screens' groups: inc lists) or its criteria. Null when nothing to search. */
/** @param {Pick<StoredSearch, "fields" | "criteria">} item @returns {SearchInput | null} */
export function searchInput(item) {
  const F = item.fields && typeof item.fields === "object" ? item.fields : {},
    C = item.criteria && typeof item.criteria === "object" ? item.criteria : {};
  /** @type {SearchInput["sections"]} */
  const sections = {};
  for (const s of SECTIONS) {
    const v = words(F[s]?.inc);
    if (v.length) sections[s] = v;
  }
  const kw = [...KEYWORD_FIELDS.flatMap(k => words(F[k]?.inc)), ...CRITERIA_WORDS.flatMap(k => words(C[k]))];
  const keywords = [...new Set(kw)].join(" ");
  if (!keywords && !Object.keys(sections).length) return null;
  return { sections, ...(keywords ? { keywords } : {}) };
}

/** The item's due time, or null. */
/** @param {StoredSearch | null | undefined} item @param {Date} now @param {number} periodMinutes */
export function dueOf(item, now, periodMinutes) {
  if (!item || typeof item !== "object" || !item.f || item.paused) return null;
  if (/^\s*crm\s*$/i.test(String(item.src ?? ""))) return null;
  const ran = dateOf(item.ranAt),
    made = dateOf(item.at);
  const since = valid(ran) ? ran : valid(made) ? made : new Date(now.getTime() - (periodMinutes + 1) * 60000);
  return searchDue(item.f, { since, now, anchor: valid(made) ? made : undefined });
}

/** @param {{ db: Database, peopleSearch: import("../../connectors/contracts/people-search.mjs").PeopleSearchConnector & { name?: string }, now: Date, periodMinutes: number }} args */
export async function runSearches({ db, peopleSearch, now, periodMinutes }) {
  const doc = await readDoc(db, KEY);
  const list = (doc && listOf(doc.value)) || [];
  /** @type {Map<number, { name?: string, due: Date, failed: true } | { name?: string, due: Date, failed?: undefined, run: Saved & { found: number }, ids: string[], found: number }>} */
  const results = new Map();
  /** @type {string[]} */
  const failed = [];
  let none = 0;
  for (const [i, item] of list.entries()) {
    const due = dueOf(item, now, periodMinutes);
    if (!due) continue;
    const input = searchInput(item);
    if (!input) {
      none++;
      continue;
    }
    /* Go on where the last run stopped; a new chain (the first page) only when the criteria changed since. A cursor is kept
       when a page names no next (nothing more now may be more next time); a page number is never kept, since a connector may
       need its own memory, which a restart loses, to read it. */
    const ck = chainKey(item),
      chain = (await readDoc(db, ck))?.value || {},
      held = Array.isArray(chain.held) ? chain.held : [];
    const of = JSON.stringify(input),
      goOn = chain.of === of && typeof chain.next === "string" ? chain.next : null;
    const keep = (/** @type {string | null} */ next, /** @type {string[]} */ ids) =>
      db.query(PUT, [
        ck,
        JSON.stringify({ search: item.name ?? null, of, next, held: [...new Set([...held, ...ids])].slice(-HELD_MAX) }),
        JOB_WRITER
      ]);
    try {
      const got = await peopleSearch.search({
        ...input,
        ...(goOn ? { page: goOn } : {}),
        ...(held.length ? { exclude: held } : {})
      });
      const run = await saveRun(db, { source: peopleSearch.name ?? "people-search", item, input, got, now });
      await keep(
        typeof got.next === "string" && got.next ? got.next : goOn,
        got.people.map(p => p.id)
      );
      results.set(i, {
        name: item.name,
        due,
        run: { ...run, found: got.total ?? got.people.length },
        ids: got.people.map(p => p.id),
        found: got.total ?? got.people.length
      });
    } catch (e) {
      failed.push(`search ${i + 1}: ${String(e instanceof Error ? e.message : e).split("\n")[0]}`);
      /* the connector refused the cursor for good: the next time of the schedule starts a new chain, never this cursor again */
      const { name, code } = faultOf(e);
      if (goOn && name === "ConnectorError" && (code === "not-found" || code === "invalid")) {
        await keep(null, []);
        results.set(i, { name: item.name, due, failed: true });
      }
    }
  }
  if (results.size) {
    await updateDoc(db, KEY, V => {
      const L = listOf(V);
      if (!L) return null;
      let changed = false;
      for (const [i, r] of results) {
        const it = L[i];
        if (!it || it.name !== r.name || (valid(dateOf(it.ranAt)) && dateOf(it.ranAt) >= r.due))
          continue; /* moved, renamed, or run by another writer */
        if (r.failed) {
          Object.assign(it, { ranAt: r.due.toISOString(), last: stamp(now), state: "Failed" });
          changed = true;
          continue;
        }
        const before = new Set(Array.isArray(it.ids) ? it.ids : []);
        Object.assign(it, {
          ranAt: r.due.toISOString(),
          last: stamp(now),
          found: r.found,
          fresh: r.ids.filter(x => !before.has(x)).length,
          ids: r.ids,
          run: runOf(it.run, r.run),
          state: r.found === 0 ? "No result" : it.f?.rep === "once" ? "Done" : "Scheduled"
        });
        changed = true;
      }
      return changed ? V : null;
    });
  }
  const ran = [...results.values()].filter(r => !r.failed).length;
  const note =
    `${ran} search${ran === 1 ? "" : "es"} run` +
    (none ? `, ${none} with nothing to search` : "") +
    (failed.length ? `; failed: ${failed.join("; ")}` : "");
  return { ok: failed.length === 0, note };
}
