/* The statements of the find-and-page route. Every value travels as a parameter: no text of the request is ever written into a statement.
   `p` is crm_person. The same WHERE serves the page, the count, the views and the facets, so they cannot disagree. */

import { params, todayIso, plusDays } from "./common.ts";
import { experienceOf, yearsTotal } from "../../../../src/contracts/crm-connector.ts";

const ISO_DAY = `'^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$'`;
const AVAIL = "coalesce(p.real_availability, p.availability)";
/** The names of a person's skills as lower case texts with no accent: the `skills` text split on commas, semicolons and line ends, then the tools' names. */
const SKILL_KEYS = `(select lower(unaccent(btrim(x))) as k from regexp_split_to_table(coalesce(p.skills, ''), '[,;\\r\\n]+') x
  union all select lower(unaccent(btrim(case jsonb_typeof(t) when 'string' then t #>> '{}' when 'object' then t ->> 'tool' end))) from jsonb_array_elements(p.tools) t)`;

import { emptied } from "../removed.ts";
import { NOT_OF_A_FILE, NOT_OF_THE_SAMPLE } from "../sources.ts";
import type { Params } from "./common.ts";
import type { PeopleBody } from "./requests.ts";

/** The CRM's experience codes whose band starts within [min, max] years of work (the connector's own bands, read through the contract);
    a person with no stated experience is in none of them. */
const BAND_FLOORS = Array.from({ length: 21 }, (_, code) => [
  code,
  yearsTotal([], experienceOf(code), new Date())
]).filter(([, y]) => Number.isInteger(y));
export function bandsWithin(min: number | null, max: number | null) {
  return BAND_FLOORS.filter(([, y]) => (min == null || y >= min) && (max == null || y <= max)).map(([code]) => code);
}

/** The condition "this consultant is free from today to today + days". */
function freeWithin(P: Pick<Params, "add">, days: number) {
  const from = P.add(todayIso()),
    to = P.add(plusDays(todayIso(), days));
  return `(p.kind = 'resource' and ${AVAIL} ~ ${ISO_DAY} and ${AVAIL} between ${from}::text and ${to}::text)`;
}

/** The WHERE of a request. `skip`: parts left out ({ view, removed }) for the counts of the views. Returns { sql, list, P }. */
export function whereOf(
  req: PeopleBody,
  { skipView = false, forceLive = false }: { skipView?: boolean; forceLive?: boolean } = {}
) {
  const P = params(),
    c = [];
  const removed = forceLive ? "without" : req.removed;
  if (removed === "without") c.push("p.removed_at is null");
  if (removed === "only") c.push(`p.removed_at is not null and ${NOT_OF_THE_SAMPLE}`);
  /* of someone emptied only the marks are left, for the checks before a message: they are in no list */
  if (removed !== "without") c.push(`not ${emptied("p")}`);
  if (req.kind) c.push(`p.kind = ${P.add(req.kind === "consultant" ? "resource" : "candidate")}`);
  if (!skipView) {
    if (req.view === "consultants") c.push("p.kind = 'resource'");
    if (req.view === "bench") c.push("p.kind = 'resource' and p.state = 1");
    if (req.view === "free60") c.push(freeWithin(P, req.withinDays));
  }
  /* a CRM's people, or those of an imported file; with both, everybody */
  const [source, both] = new Set(req.sources);
  if (source && !both) c.push(source === "file" ? `not (p.${NOT_OF_A_FILE})` : `p.${NOT_OF_A_FILE}`);
  if (req.states.length) c.push(`p.state = any(${P.add(req.states)}::int[])`);
  for (const s of req.skills) {
    const k = P.add(s);
    const pre = /[\p{L}\p{N}]/u.test(s) ? `p.search @@ phraseto_tsquery('simple', unaccent(${k}::text)) and ` : "";
    c.push(`(${pre}exists (select 1 from ${SKILL_KEYS} e where e.k = lower(unaccent(btrim(${k}::text)))))`);
  }
  if (req.towns.length) c.push(`p.town = any(${P.add(req.towns)}::text[])`);
  if (req.owners.length) c.push(`p.main_manager_id = any(${P.add(req.owners)}::text[])`);
  if (req.clients.length) {
    c.push(`p.id in (select pos.person_id from crm_positioning pos join crm_opportunity o on o.crm_id = pos.opportunity_id
      where o.company_id = any(${P.add(req.clients)}::text[]) and pos.removed_at is null and o.removed_at is null)`);
  }
  if (req.ids.length) c.push(`p.id = any(${P.add(req.ids)}::text[])`);
  if (req.minYears != null || req.maxYears != null)
    c.push(`p.experience = any(${P.add(bandsWithin(req.minYears, req.maxYears))}::int[])`);
  if (req.exceptIds.length && !skipView) c.push(`p.id <> all(${P.add(req.exceptIds)}::text[])`);
  for (const w of req.words) {
    c.push(`(p.name_search like ${P.add(`%${w}%`)} or p.search @@ to_tsquery('simple', ${P.add(`${w}:*`)}))`);
  }
  return { sql: c.length ? c.join(" and ") : "true", P };
}

/** The ORDER BY of a request (with the parameters it needs added to `P`). The id always ends it, so two pages never repeat a line. */
export function orderOf(req: PeopleBody, P: Params) {
  const d = req.dir === "desc" ? "desc" : "asc";
  switch (req.sort) {
    case "relevance": {
      const text = P.add(req.words.join(" ")),
        tsq = P.add(req.words.map(w => `${w}:*`).join(" & "));
      return `case when p.name_search like ${text}::text || '%' or p.name_search like '% ' || ${text}::text || '%' then 0 else 1 end, ts_rank(p.search, to_tsquery('simple', ${tsq})) desc, p.crm_updated_at desc nulls last, p.id`;
    }
    case "name":
      return `p.name_search ${d}, p.id`;
    case "state":
      return `p.state ${d} nulls last, p.id`;
    case "experience":
      return `p.experience ${d} nulls last, p.id`;
    case "town":
      return `p.town ${d} nulls last, p.id`;
    case "owner":
      return `(select m.name_search from crm_person m where m.id = 'resource:' || p.main_manager_id) ${d} nulls last, p.id`;
    case "availability":
      return `${AVAIL} ${d} nulls last, p.id`;
    default:
      return `p.crm_updated_at ${d} nulls last, p.id`;
  }
}

/** The condition of each view, for `views`: counted in one pass over the lines the other filters keep. */
export function viewFilters(req: PeopleBody, P: Pick<Params, "add">) {
  const except = req.exceptIds.length ? `p.id <> all(${P.add(req.exceptIds)}::text[])` : "true";
  return {
    all: "true",
    consultants: "p.kind = 'resource'",
    bench: "p.kind = 'resource' and p.state = 1",
    free60: freeWithin(P, req.withinDays),
    notcontacted: except
  };
}

export const SKILL_ELEMENTS = `select p.id, e.name, lower(unaccent(e.name)) as key from crm_person p,
  lateral (select btrim(x) as name from regexp_split_to_table(coalesce(p.skills, ''), '[,;\\r\\n]+') x
    union all select btrim(case jsonb_typeof(t) when 'string' then t #>> '{}' when 'object' then t ->> 'tool' end) from jsonb_array_elements(p.tools) t) e`;
