/* The searches job: every search of x.searches whose schedule (set by a person: the item's f) has a time after its
   last scheduled run and at or before now starts its run on the people-search connector of the settings.

   A run is one search() of the connector with the values of the search (sections of "Select manually" and the
   keywords): the page after the one the run before read, when that page named a cursor (cursor below), else the first.
   It writes on the item: ranAt (the time of the schedule it ran for: the next tick finds nothing due
   until the schedule's next time), last, found, fresh (the people not found by the run before), ids, state, cursor, and
   run, the field the pages read for the last run of a search: { id, status: "done", running: false, taken, total, found,
   by: "schedule", at, people }. id names the run document it wrote, RUN_PREFIX + id, in the shape of the run route
   (routes/v3/people-run.mjs: { v: 3, source, userId: null, by: "schedule", search, startedAt, at, criteria, status: "done",
   taken, total, found, pages, docs, ids }, its people in RUN_PREFIX + id + ".p0"). The run route answers only the
   person who started a run, so run.people holds the run's people (personOf, the shape of the route's answer): the
   Searches page lists them, puts them in the search's need at the first step with this run, and writes run back
   without people. People of an earlier scheduled run the page has not taken yet stay in run.people.
   cursor: { of, next }: the cursor text the last page named as next (the contract's page text), and of, the input it was
   named for. The next run asks that page (a paid service's "more"), never the first page again.
   x.searches is read and written as the page stores it, { v, d: [...] }, or as a bare list.
   Left as they are: a search with no schedule of a person, a paused one, one of the CRM alone (the CRM copy
   holds its people), one with nothing to search. A search that fails is left as it was and named in the note. */

import { randomUUID } from "node:crypto";
import { SECTIONS } from "../../connectors/contracts/people-search.mjs";
import { personOf } from "../found/people-connector.mjs";
import { searchDue } from "./when.mjs";
import { readDoc, updateDoc, JOB_WRITER } from "./docs.mjs";

export const KEY = "x.searches";
export const RUN_PREFIX = "@server/people-run.";
/** The list of searches of the stored value: the page's envelope { v, d } or a bare list. */
const listOf = (v) => (Array.isArray(v) ? v : v && typeof v === "object" && Array.isArray(v.d) ? v.d : null);
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
/** Writes the run document of one scheduled run and its people; answers the run's id. */
async function saveRun(db, { source, item, input, got, now }) {
  const id = randomUUID(), people = got.people.map((p) => personOf(p, source)), at = now.toISOString();
  if (people.length) await db.query(PUT, [`${RUN_PREFIX}${id}.p0`, JSON.stringify({ people }), JOB_WRITER]);
  const run = { v: 3, source, userId: null, by: JOB_WRITER, search: item.id ?? item.name ?? null, startedAt: at, at, criteria: input, status: "done",
    taken: people.length, total: got.total ?? people.length, found: got.total ?? people.length, pages: 1, docs: people.length ? [{ k: 0, n: people.length }] : [], ids: people.map((p) => p.id) };
  await db.query(PUT, [`${RUN_PREFIX}${id}`, JSON.stringify(run), JOB_WRITER]);
  return { id, people, at };
}
/** The run field of the item after a scheduled run: the run, with its people and the ones an earlier run left untaken. */
function runOf(prev, r) {
  const people = [...r.people], ids = new Set(people.map((p) => p.id));
  if (prev && typeof prev === "object" && Array.isArray(prev.people)) for (const p of prev.people) if (p && !ids.has(p.id)) { ids.add(p.id); people.push(p); }
  return { id: r.id, status: "done", running: false, taken: r.people.length, total: r.found, found: r.found, by: JOB_WRITER, at: r.at, people };
}
const KEYWORD_FIELDS = ["titles", "skills", "key", "comp", "pastco"];
const CRITERIA_WORDS = ["titles", "skills", "keywords", "companies"];

const valid = (d) => d instanceof Date && !Number.isNaN(d.getTime());
const words = (v) => (Array.isArray(v) ? v : []).map((x) => (typeof x === "string" ? x : x && typeof x === "object" ? x.label ?? x.value ?? x.name : null)).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim());
const pad = (n) => String(n).padStart(2, "0");
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The connector's input of a search: its fields (the screens' groups: inc lists) or its criteria. Null when nothing to search. */
export function searchInput(item) {
  const F = item.fields && typeof item.fields === "object" ? item.fields : {}, C = item.criteria && typeof item.criteria === "object" ? item.criteria : {};
  const sections = {};
  for (const s of SECTIONS) { const v = words(F[s]?.inc); if (v.length) sections[s] = v; }
  const kw = [...KEYWORD_FIELDS.flatMap((k) => words(F[k]?.inc)), ...CRITERIA_WORDS.flatMap((k) => words(C[k]))];
  const keywords = [...new Set(kw)].join(" ");
  if (!keywords && !Object.keys(sections).length) return null;
  return { sections, ...(keywords ? { keywords } : {}) };
}

/** The item's due time, or null. */
export function dueOf(item, now, periodMinutes) {
  if (!item || typeof item !== "object" || !item.f || item.paused) return null;
  if (/^\s*crm\s*$/i.test(String(item.src ?? ""))) return null;
  const ran = new Date(item.ranAt), made = new Date(item.at);
  const since = valid(ran) ? ran : valid(made) ? made : new Date(now.getTime() - (periodMinutes + 1) * 60000);
  return searchDue(item.f, { since, now, anchor: valid(made) ? made : undefined });
}

export async function runSearches({ db, peopleSearch, now, periodMinutes }) {
  const doc = await readDoc(db, KEY);
  const list = (doc && listOf(doc.value)) || [];
  const results = new Map(), failed = [];
  let none = 0;
  for (const [i, item] of list.entries()) {
    const due = dueOf(item, now, periodMinutes);
    if (!due) continue;
    const input = searchInput(item);
    if (!input) { none++; continue; }
    /* Go on where the last run stopped; a new chain (the first page) only when the criteria changed since. A cursor is kept
       when a page names no next (nothing more now may be more next time); a page number is never kept, since a connector may
       need its own memory, which a restart loses, to read it. */
    const of = JSON.stringify(input), goOn = item.cursor?.of === of && typeof item.cursor.next === "string" ? item.cursor.next : null;
    try {
      const got = await peopleSearch.search(goOn ? { ...input, page: goOn } : input);
      const run = await saveRun(db, { source: peopleSearch.name ?? "people-search", item, input, got, now });
      const next = typeof got.next === "string" && got.next ? got.next : goOn;
      results.set(i, { name: item.name, due, run: { ...run, found: got.total ?? got.people.length }, ids: got.people.map((p) => p.id), found: got.total ?? got.people.length,
        cursor: next ? { of, next } : null });
    } catch (e) {
      failed.push(`search ${i + 1}: ${String(e?.message ?? e).split("\n")[0]}`);
    }
  }
  if (results.size) {
    await updateDoc(db, KEY, (V) => {
      const L = listOf(V);
      if (!L) return null;
      let changed = false;
      for (const [i, r] of results) {
        const it = L[i];
        if (!it || it.name !== r.name || (valid(new Date(it.ranAt)) && new Date(it.ranAt) >= r.due)) continue; /* moved, renamed, or run by another writer */
        const before = new Set(Array.isArray(it.ids) ? it.ids : []);
        Object.assign(it, { ranAt: r.due.toISOString(), last: stamp(now), found: r.found, fresh: r.ids.filter((x) => !before.has(x)).length, ids: r.ids, run: runOf(it.run, r.run),
          state: r.found === 0 ? "No result" : it.f.rep === "once" ? "Done" : "Scheduled" });
        if (r.cursor) it.cursor = r.cursor; else delete it.cursor;
        changed = true;
      }
      return changed ? V : null;
    });
  }
  const note = `${results.size} search${results.size === 1 ? "" : "es"} run` + (none ? `, ${none} with nothing to search` : "") + (failed.length ? `; failed: ${failed.join("; ")}` : "");
  return { ok: failed.length === 0, note };
}
