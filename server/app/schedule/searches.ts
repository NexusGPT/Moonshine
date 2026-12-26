/* The searches job: every search of x.searches whose schedule (set by a person: the item's f) has a time after its
   last scheduled run and at or before now, on the clock of the sending hours' time zone, starts its run on the people-search connector of the settings.

   A run is one search() of the connector with the values of the search (sections of "Select manually" and the
   keywords): the page after the one the run before read, when that page named a cursor (the chain below), else the first.
   It writes on the item: ranAt (the time of the schedule it ran for: the next tick finds nothing due
   until the schedule's next time), last, found, fresh (the people not found by the run before), ids, state, and
   run, the field the pages read for the last run of a search: { id, status: "done", running: false, taken, total, found,
   by: "schedule", at, people }. id names the run document it wrote, RUN_PREFIX + id, in the shape of the run route
   (routes/v3/people-run.ts: { v: 3, source, userId: null, by: "schedule", search, startedAt, at, criteria, status: "done",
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
   Left as they are: a search with no schedule of a person, a paused or archived one, one whose need is closed, paused, filled or
   gone, one of the CRM alone (the CRM copy
   holds its people), one with nothing to search. A search that fails is left as it was and named in the note. */

import type { Database, Queryable } from "../db/database.ts";
import type { Criteria, SearchInput, SearchPage } from "../../connectors/contracts/people-search.ts";
import type { JobNeed, SearchValue, Stored, StoredSearch } from "./stored-docs.ts";
/** The run a scheduled search writes: its id, its people and its time. */
export type Saved = Awaited<ReturnType<typeof saveRun>>;
import { faultOf } from "../db/database.ts";
import { randomUUID, createHash } from "node:crypto";
import { SECTIONS } from "../../connectors/contracts/people-search.ts";
import {
  type Door,
  byCriteria,
  hasCriteria,
  isEmpty,
  personOf,
  queryOf,
  searchPageOf
} from "../found/people-connector.ts";
import { claim, unclaim } from "../routes/v3/people-run.ts";
import { criteriaOf } from "../routes/v3/people-search.ts";
import { loadSettings } from "../../settings/load.ts";
import { type Hours, closingPassed, searchDue } from "./when.ts";
import { readDoc, updateDoc, JOB_WRITER } from "./docs.ts";

export const KEY = "x.searches";
export const RUN_PREFIX = "@server/people-run.";
/** The list of searches of the stored value: the page's envelope { v, d } or a bare list. */
const listOf = <T>(v: Stored<T[]> | null | undefined): T[] | null =>
  Array.isArray(v) ? v : v && typeof v === "object" && Array.isArray(v.d) ? v.d : null;
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
export const CHAIN_PREFIX = "@server/search-chain.";
/** The most ids of people bought a search keeps to leave out (the most one paid people search takes at once). */
export const HELD_MAX = 1000;
const chainKey: (item: StoredSearch) => `@server/search-chain.${string}` = item =>
  `${CHAIN_PREFIX}${createHash("sha256")
    .update(JSON.stringify([item.id ?? null, item.name ?? null, item.need ?? null]))
    .digest("hex")
    .slice(0, 40)}`;
/** Writes the run document of one scheduled run and its people; answers the run's id. */
async function saveRun(
  db: Queryable,
  {
    source,
    item,
    input,
    got,
    now
  }: { source: string; item: StoredSearch; input: SearchInput | Criteria; got: SearchPage; now: Date }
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
    ids: people.map(p => p.id),
    ...(got.search ? { searches: [{ id: got.search, ids: people.map(p => p.id) }] } : {})
  };
  await db.query(PUT, [`${RUN_PREFIX}${id}`, JSON.stringify(run), JOB_WRITER]);
  return { id, people, at };
}
/** The run field of the item after a scheduled run: the run, with its people and the ones an earlier run left untaken. */
function runOf(prev: StoredSearch["run"], r: Saved & { found: number }) {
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

const valid = (d: Date) => d instanceof Date && !Number.isNaN(d.getTime());
const words = (v: SearchValue[] | null | undefined) =>
  (Array.isArray(v) ? v : [])
    .map(x => (typeof x === "string" ? x : x && typeof x === "object" ? (x.label ?? x.value ?? x.name) : null))
    .flatMap(x => (typeof x === "string" && x.trim() ? [x.trim()] : []));
/** The date of a text; an invalid one when there is none. */
const dateOf = (v: string | undefined) => new Date(v === undefined ? NaN : v);

/** The connector's input of a search: its fields (the screens' groups: inc lists) or its criteria. Null when nothing to search. */
export function searchInput(item: Pick<StoredSearch, "fields" | "criteria">): SearchInput | null {
  const F = item.fields && typeof item.fields === "object" ? item.fields : {},
    C = item.criteria && typeof item.criteria === "object" ? item.criteria : {};
  const sections: SearchInput["sections"] = {};
  for (const s of SECTIONS) {
    const v = words(F[s]?.inc);
    if (v.length) sections[s] = v;
  }
  const kw = [...KEYWORD_FIELDS.flatMap(k => words(F[k]?.inc)), ...CRITERIA_WORDS.flatMap(k => words(C[k]))];
  const keywords = [...new Set(kw)].join(" ");
  if (!keywords && !Object.keys(sections).length) return null;
  return { sections, ...(keywords ? { keywords } : {}) };
}

/** What a scheduled run asks: the criteria "Run now" sends (ask), or the fields of a search saved before they were kept. Null when
    there is nothing to search. */
function askOf(item: StoredSearch, door: Door) {
  type Part = { page?: string; exclude?: string[]; key: string };
  if (item.ask) {
    const { c } = criteriaOf({ criteria: item.ask });
    if (byCriteria(door) ? !hasCriteria(c) : isEmpty(queryOf(c))) return null;
    return { input: c, page: (part: Part) => searchPageOf(door, { criteria: c, ...part }) };
  }
  const input = searchInput(item);
  return input && { input, page: (part: Part) => door.connector.search({ ...input, ...part }) };
}

/** Whether the search's need still wants people: not closed, paused, filled or gone, nor past its closing day when the schedule
    ends there. A search of no need always does. */
function needRuns(item: StoredSearch, needs: (JobNeed | null)[], now: Date, zone: string) {
  if (item.need == null) return true;
  const n = needs[Number(item.need)];
  return (
    !!n &&
    !/^(closed|paused|filled)/.test(n.state ?? "") &&
    !(item.f?.until === "close" && closingPassed(n.closes, now, zone))
  );
}

/** The item's due time, or null. */
export function dueOf(
  item: StoredSearch | null | undefined,
  now: Date,
  periodMinutes: number,
  needs: (JobNeed | null)[],
  zone: string
) {
  if (!item || typeof item !== "object" || !item.f || item.paused || item.archived || !needRuns(item, needs, now, zone))
    return null;
  if (/^\s*crm\s*$/i.test(String(item.src ?? ""))) return null;
  const ran = dateOf(item.ranAt),
    made = dateOf(item.at);
  const since = valid(ran) ? ran : valid(made) ? made : new Date(now.getTime() - (periodMinutes + 1) * 60000);
  return searchDue(item.f, { since, now, anchor: valid(made) ? made : undefined, zone });
}

/** Writes what a run gives on the search it ran for, unless another writer renamed it or ran it for that time. */
const markRan = (tx: Queryable, ck: string, due: Date, now: Date, fields: (it: StoredSearch) => object) =>
  updateDoc(tx, KEY, V => {
    const it = listOf(V)?.find(x => x && chainKey(x) === ck && !(dateOf(x.ranAt) >= due));
    if (!it) return null;
    Object.assign(it, { ranAt: due.toISOString(), last: now.toISOString(), ...fields(it) });
    return V;
  });

export async function runSearches({
  db,
  peopleSearch,
  now,
  periodMinutes,
  hours = loadSettings().sending_hours
}: {
  db: Database;
  peopleSearch: import("../../connectors/contracts/people-search.ts").PeopleSearchConnector & { name?: string };
  now: Date;
  periodMinutes: number;
  /** the settings' sending_hours: a schedule's days and hours are read on the clock of their zone */
  hours?: Hours;
}) {
  const zone = hours.time_zone;
  const read = async () => {
    const [doc, needs] = await Promise.all([readDoc(db, KEY), readDoc(db, "x.needs")]);
    return { list: listOf(doc?.value) || [], needs: listOf(needs?.value) || [] };
  };
  const door = { name: peopleSearch.name ?? "people-search", label: peopleSearch.label, connector: peopleSearch };
  const failed: string[] = [];
  let none = 0,
    ran = 0;
  const { list, needs } = await read();
  for (const [i, item] of list.entries()) {
    /* the sample need's own search shows the app at work: nobody asked a paid service to run it */
    if (item?.need != null && needs[Number(item.need)]?.seed === "sample" && !peopleSearch.sample) continue;
    const due = dueOf(item, now, periodMinutes, needs, zone);
    if (!due) continue;
    const asks = askOf(item, door);
    if (!asks) {
      none++;
      continue;
    }
    const { input } = asks;
    const ck = chainKey(item),
      claimKey = `${ck}.asking`,
      holder = randomUUID();
    /* another run of the job (a slow tick, the outside caller) pays for this search now */
    if (!(await claim(db, claimKey, holder))) continue;
    try {
      /* that other run may have saved it since the list was read */
      const again = await read();
      if (
        !again.list.some(
          x => x && chainKey(x) === ck && +(dueOf(x, now, periodMinutes, again.needs, zone) ?? 0) === +due
        )
      )
        continue;
      /* Go on where the last run stopped; a new chain (the first page) only when the criteria changed since. A cursor is kept
         when a page names no next (nothing more now may be more next time); a page number is never kept, since a connector may
         need its own memory, which a restart loses, to read it. */
      const chain = (await readDoc(db, ck))?.value || {},
        last = item.run?.id ? (await readDoc(db, `${RUN_PREFIX}${item.run.id}`))?.value : null,
        /* the people a person's own run already bought are not bought again */
        held = [...new Set([...(chain.held ?? []), ...(last?.ids ?? [])])].slice(-HELD_MAX);
      const of = JSON.stringify(input),
        goOn = chain.of === of && typeof chain.next === "string" ? chain.next : null;
      const keep = (tx: Queryable, next: string | null, ids: string[]) =>
        tx.query(PUT, [
          ck,
          JSON.stringify({
            search: item.name ?? null,
            of,
            next,
            held: [...new Set([...held, ...ids])].slice(-HELD_MAX)
          }),
          JOB_WRITER
        ]);
      try {
        const got = await asks.page({
          ...(goOn ? { page: goOn } : {}),
          ...(held.length ? { exclude: held } : {}),
          /* the same until this ask is saved, so a connector that takes a key pays once for an answer that was lost; made of all that is
             asked, since a key sent again with another body is refused */
          key: `scheduled-${createHash("sha256")
            .update(JSON.stringify([ck, due, of, goOn, held]))
            .digest("hex")}`
        });
        const found = got.total ?? got.people.length,
          ids = got.people.map(p => p.id);
        /* saved together, before the next search is asked: a stop of the server leaves all of it, or none and the same key to ask again with */
        await db.transaction(async tx => {
          const run = await saveRun(tx, { source: door.name, item, input, got, now });
          await keep(tx, typeof got.next === "string" && got.next ? got.next : goOn, ids);
          await markRan(tx, ck, due, now, it => {
            const before = new Set(Array.isArray(it.ids) ? it.ids : []);
            return {
              found,
              fresh: ids.filter(x => !before.has(x)).length,
              ids,
              run: runOf(it.run, { ...run, found }),
              state: found === 0 ? "No result" : it.f?.rep === "once" ? "Done" : "Scheduled"
            };
          });
        });
        ran++;
      } catch (e) {
        failed.push(`search ${i + 1}: ${String(e instanceof Error ? e.message : e).split("\n")[0]}`);
        /* the connector refused the cursor for good: the next time of the schedule starts a new chain, never this cursor again */
        const { name, code } = faultOf(e);
        if (goOn && name === "ConnectorError" && (code === "not-found" || code === "invalid"))
          await db.transaction(async tx => {
            await keep(tx, null, []);
            await markRan(tx, ck, due, now, () => ({ state: "Failed" }));
          });
      }
    } finally {
      await unclaim(db, claimKey, holder).catch(() => {}); /* the claim ages out (CLAIM_STALE_SECONDS) */
    }
  }
  const note =
    `${ran} search${ran === 1 ? "" : "es"} run` +
    (none ? `, ${none} with nothing to search` : "") +
    (failed.length ? `; failed: ${failed.join("; ")}` : "");
  return { ok: failed.length === 0, note };
}
