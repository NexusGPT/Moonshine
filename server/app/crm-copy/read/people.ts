/* POST /api/v3/copy/people: find and page the people of the copy. One page, the count of the same filter, and (when asked) the counts
   of the views and the facets, in parallel on the same WHERE (people-sql.ts).
   A START ask (no words, no filter: only a view, the removed choice, the days of free60 and the ids to leave out) takes its total and its view
   counts from the kept counts (kept.ts): counted once per version of the copy, then zero counting statements. Any filter counts as before. */

import { CANDIDATE_STATE, RESOURCE_STATE } from "../../../../src/contracts/crm-connector.ts";
import { plain } from "../common.ts";
import { namesOf, todayIso } from "./common.ts";
import { copyVersion, keptValue } from "./kept.ts";
import { personLine, LINE_COLUMNS } from "./person-line.ts";
import { photoStamps } from "../person-photos.ts"; /* lane person-photos: `photo` of a line, the version stamp of a kept picture (never its bytes) */
import { whereOf, orderOf, viewFilters } from "./people-sql.ts";
import { withFileLink } from "../person-linkedin.ts"; /* lane person-linkedin: the link read from a person's files, for the lines answered only */
import { inUse } from "../in-use.ts";
import { daysLeft } from "../removed.ts";
import { countOf, stateIsMade } from "../schema.ts";

import type { Rows } from "../../db/database.ts";
import type { PersonRow, Queryable } from "../schema.ts";
import type { PeopleBody } from "./requests.ts";
/** One value of a facet and its number of people. */
export type FacetLine = { v: string; n: number };

const TOP = 30;

async function pageOf(db: Queryable, req: PeopleBody): Promise<import("./person-line.ts").LineRow[]> {
  if (req.limit === 0) return [];
  const w = whereOf(req),
    order = orderOf(req, w.P);
  const sql = `select ${LINE_COLUMNS} from crm_person p where ${w.sql} order by ${order} limit ${w.P.add(req.limit)} offset ${w.P.add(req.offset)}`;
  const { rows }: Rows<import("./person-line.ts").LineRow> = await db.query(
    withFileLink(sql, stateIsMade(db)),
    w.P.list
  );
  return rows; /* lane person-linkedin: the file link of the page's lines, by key */
}

async function totalOf(db: Queryable, req: PeopleBody) {
  const w = whereOf(req);
  return countOf(db, `select count(*) as n from crm_person p where ${w.sql}`, w.P.list);
}

export type ViewCounts = Record<keyof ReturnType<typeof viewFilters>, number>;
async function viewsOf(db: Queryable, req: PeopleBody) {
  const w = whereOf(req, { skipView: true, forceLive: true }),
    v = viewFilters(req, w.P);
  const cols = Object.entries(v)
    .map(([k, cond]) => `count(*) filter (where ${cond}) as "${k}"`)
    .join(", ");
  const {
    rows: [r]
  }: Rows<ViewCounts> = await db.query(`select ${cols} from crm_person p where ${w.sql}`, w.P.list);
  return r;
}

const facetQ = (req: PeopleBody) => (req.facetQ ? `%${plain(req.facetQ)}%` : null);

async function stateFacet(db: Queryable, req: PeopleBody) {
  const w = whereOf(req, { forceLive: true });
  const { rows }: Rows<{ kind: PersonRow["kind"]; code: number; n: number }> = await db.query(
    `select p.kind, p.state as code, count(*) as n from crm_person p where ${w.sql} and p.state is not null group by p.kind, p.state`,
    w.P.list
  );
  const byCode: Map<number, { n: number; kinds: Set<string> }> = new Map();
  for (const r of rows) {
    const e = byCode.get(r.code) ?? { n: 0, kinds: new Set() };
    e.n += r.n;
    e.kinds.add(r.kind);
    byCode.set(r.code, e);
  }
  const label = (code: number, kinds: Set<string>) =>
    [kinds.has("candidate") ? CANDIDATE_STATE[code] : null, kinds.has("resource") ? RESOURCE_STATE[code] : null]
      .filter(Boolean)
      .join(" / ") || null;
  return [...byCode]
    .map(([code, e]) => ({ code, label: label(code, e.kinds), n: e.n }))
    .sort((a, b) => b.n - a.n || a.code - b.code)
    .slice(0, TOP);
}

async function townFacet(db: Queryable, req: PeopleBody) {
  const w = whereOf(req, { forceLive: true }),
    q = facetQ(req);
  const narrow = q ? ` and lower(unaccent(p.town)) like ${w.P.add(q)}` : "";
  const { rows }: Rows<FacetLine> = await db.query(
    `select p.town as v, count(*) as n from crm_person p where ${w.sql} and p.town is not null and btrim(p.town) <> ''${narrow} group by p.town order by n desc, p.town limit ${TOP}`,
    w.P.list
  );
  return rows.map(r => ({ v: r.v, n: r.n }));
}

async function ownerFacet(db: Queryable, req: PeopleBody) {
  const w = whereOf(req, { forceLive: true });
  const { rows }: Rows<{ id: string; n: number }> = await db.query(
    `select p.main_manager_id as id, count(*) as n from crm_person p where ${w.sql} and p.main_manager_id is not null group by p.main_manager_id order by n desc, p.main_manager_id limit ${TOP}`,
    w.P.list
  );
  const names = await namesOf(
    db,
    rows.map(r => r.id)
  );
  return rows.map(r => ({ id: r.id, name: names.get(r.id) ?? null, n: r.n }));
}

async function skillFacet(db: Queryable, req: PeopleBody) {
  /* one row per person and skill (the person's own list is deduplicated first, in a tiny sort, so the big grouping needs none) */
  const w = whereOf(req, { forceLive: true }),
    q = facetQ(req);
  const narrow = q ? ` and e.key like ${w.P.add(q)}` : "";
  const { rows }: Rows<FacetLine> = await db.query(
    `select min(k.name) as v, count(*) as n from crm_person p, lateral (
      select distinct on (e.key) e.key, e.name from (
        select btrim(x) as name, lower(unaccent(btrim(x))) as key from regexp_split_to_table(coalesce(p.skills, ''), '[,;\\r\\n]+') x
        union all select s, lower(unaccent(s)) from (select btrim(case jsonb_typeof(t) when 'string' then t #>> '{}' when 'object' then t ->> 'tool' end) as s from jsonb_array_elements(p.tools) t) q) e
      where e.name <> ''${narrow} order by e.key, e.name) k
    where ${w.sql} group by k.key order by n desc, min(k.name) limit ${TOP}`,
    w.P.list
  );
  return rows.map(r => ({ v: r.v, n: r.n }));
}

const FACETS = { state: stateFacet, skill: skillFacet, town: townFacet, owner: ownerFacet };

/** True when the request has no word and no filter: its total and view counts only change with the copy (and the day, for free60). */
export const isStartAsk = (req: PeopleBody) =>
  !req.words.length &&
  !req.kind &&
  !req.states.length &&
  !req.skills.length &&
  !req.towns.length &&
  !req.owners.length &&
  !req.clients.length &&
  !req.ids.length &&
  !req.sources.length;

/** The total and the view counts of a start ask, from the kept counts. Keys hold every input of their statement (the day: free60). */
async function keptCounts(db: Queryable, req: PeopleBody): Promise<[number, ViewCounts | null]> {
  const v = await copyVersion(db),
    day = todayIso();
  const total = keptValue(
    db,
    v,
    JSON.stringify(["people-total", req.view, req.removed, req.withinDays, req.exceptIds, day]),
    () => totalOf(db, req)
  );
  const views = req.counts
    ? keptValue(db, v, JSON.stringify(["people-views", req.withinDays, req.exceptIds, day]), () => viewsOf(db, req))
    : null;
  const [t, vs] = await Promise.all([total, views]);
  return [t, vs ? { ...vs } : null];
}

/** The days each removed line of a page has left before it is erased; null for one that is not: someone in use, the sample's, a
    file's, or anybody while it cannot be told who is in use. */
async function daysOf(db: Queryable, rows: import("./person-line.ts").LineRow[], now: Date) {
  const left = new Map<string, number>();
  if (!rows.some(r => r.removedAt)) return left;
  const used = await inUse(db).catch(() => null);
  if (used)
    for (const r of rows)
      if (r.removedAt && r.ofCrm && !used.people.has(r.id)) left.set(r.id, daysLeft(r.removedAt, now));
  return left;
}

/** The answer's parts: { total, offset, limit, tookMs, people, facets?, views? } for a checked request (requests.ts parsePeople). */
export async function readPeople(db: Queryable, req: PeopleBody, now: Date = new Date()) {
  const started = performance.now();
  const counted = isStartAsk(req)
    ? keptCounts(db, req)
    : Promise.all([totalOf(db, req), req.counts ? viewsOf(db, req) : null]);
  const [rows, [total, views], photos, ...facets] = await Promise.all([
    pageOf(db, req),
    counted,
    photoStamps(db),
    ...req.facets.map(f => FACETS[f](db, req))
  ]);
  const [names, days] = await Promise.all([
    namesOf(
      db,
      rows.map(r => r.mainManagerId)
    ),
    daysOf(db, rows, now)
  ]);
  const out: {
    total: number;
    offset: number;
    limit: number;
    tookMs: number;
    people: { id: string }[];
    facets?: Record<string, object[]>;
    views?: ViewCounts;
  } = {
    total,
    offset: req.offset,
    limit: req.limit,
    tookMs: 0,
    people: rows.map(r => ({
      ...personLine(r, names),
      photo: photos.get(r.id) ?? null,
      daysLeft: days.get(r.id) ?? null
    }))
  };
  if (req.facets.length) out.facets = Object.fromEntries(req.facets.map((f, i) => [f, facets[i]]));
  if (views) out.views = views;
  out.tookMs = Math.round((performance.now() - started) * 10) / 10;
  return out;
}
