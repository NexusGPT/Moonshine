/* POST /api/v3/copy/requests: the requests (CRM "opportunities") of every client, read from the copy only, for the Needs list.
   A line is the client page's need line (client.ts needLine: one computation for both pages) with its client { id, crmNumber, name }, or null for a request the CRM ties to no client.
   Never listed, never counted: a removed request, a request of a removed client, a request whose client the copy does not hold, a request named in `exclude`.
   `q`: every word must be found, without case or accent, in the title, the reference, the client's name or the team (the department of the request's contact).
   The one-request read (one-request.ts) builds its line with lineColumns, LINE_FROM and linesOf: one computation for the list and the detail.
   `contact` is { id, name, role, department } of the request's contact when the copy holds it and has not removed it, else null; no email, no phone. */

import { OPEN_OPPORTUNITY_STATES } from "../../../../src/contracts/crm-connector.ts";
import { text } from "../../../../src/contracts/crm-connector.ts";
import { countOf, params, namesOf, fullName, NO_TEAM } from "./common.ts";
import { needColumns, NEED_CONTACT_JOIN, readOutcomes, outcomesByNeed, needLine } from "./client.ts";

export type Queryable = import("../schema.ts").Queryable;
export type Params = import("./common.ts").Params;
export type OpenRequestsBody = import("./requests.ts").OpenRequestsBody;
/** A row of lineColumns. */
export type RequestRow = import("./client.ts").NeedRow & {
  clientId: string | null;
  clientName: string | null;
  ctRole: string | null;
  ctDepartment: string | null;
  ctRemovedAt: string | null;
  hasText: boolean;
};

const FIND = "lower(unaccent(concat_ws(' ', o.title, o.reference, c.name, ct.department)))";
/* Each order ends on a unique key, so a page never repeats a line of another page. */
const SORTS: Record<OpenRequestsBody["sort"], (d: string) => string> = {
  received: d => `o.crm_created_at ${d} nulls last, o.crm_id ${d}`,
  title: d => `lower(unaccent(o.title)) ${d}, o.crm_id ${d}`,
  client: d => `c.name_search ${d} nulls last, c.crm_id ${d}, o.crm_created_at desc nulls last, o.crm_id desc`,
  answerDue: d => `o.answer_date ${d} nulls last, o.crm_id ${d}`
};

/* newneed-fixes N1: CRM holds a job text for the request when its description or its criteria text is not empty after trimming
   (the text rule of one-request.ts); the list says so in `hasText`, so a request with no text is marked before it is opened. */
const HAS_TEXT =
  "(coalesce(o.description, '') ~ '\\S' or coalesce(o.raw #>> '{information,attributes,criteria}', '') ~ '\\S')"; /* \S: a character that is not white space */

/** The requests a line may show: not removed, with no client in the CRM or one the copy holds and has not removed (aliases o, c, ct). More conditions follow with "and". */
export const LINE_FROM = `from crm_opportunity o left join crm_company c on c.crm_id = o.company_id and c.removed_at is null ${NEED_CONTACT_JOIN}
  where o.removed_at is null and (o.company_id is null or c.crm_id is not null)`;
/** The columns of a line, their parameters added to P. */
export const lineColumns = (P: Params) =>
  `${needColumns(P.add(NO_TEAM))}, c.crm_id as client_id, c.name as client_name, ct.role as ct_role, ct.department as ct_department, ct.removed_at as ct_removed_at, ${HAS_TEXT} as has_text`; /* newneed-fixes N1: has_text, read by linesOf */

/** The contact of a row of lineColumns: { id, name, role, department }, or null when there is none, the copy does not hold it, or it is removed. */
const contactOf = (r: RequestRow) =>
  r.ctId && !r.ctRemovedAt
    ? {
        id: `contact:${r.ctId}`,
        name: fullName(r.ctFirst, r.ctLast),
        role: text(r.ctRole),
        department: text(r.ctDepartment)
      }
    : null;

/** The lines of rows read with lineColumns from LINE_FROM, in their order. */
export async function linesOf(db: Queryable, rows: RequestRow[]) {
  const [outcomes, names] = await Promise.all([
    rows.length
      ? readOutcomes(
          db,
          "select p.opportunity_id as need_id, p.state, count(*) as n from crm_positioning p where p.removed_at is null and p.opportunity_id = any($1::text[]) group by p.opportunity_id, p.state",
          [rows.map(r => r.crmId)]
        )
      : [],
    namesOf(
      db,
      rows.map(r => r.mainManagerId)
    )
  ]);
  const byNeed = outcomesByNeed(outcomes);
  return rows.map(r => {
    const { id, reference, title, ...rest } = needLine(r, byNeed, names);
    /* the last two keys of a line, on the list and on the one request: contact, hasText (newneed-fixes N1) */
    return {
      id,
      reference,
      title,
      client: r.clientId ? { id: `company:${r.clientId}`, crmNumber: r.clientId, name: r.clientName } : null,
      ...rest,
      contact: contactOf(r) /* in place: the key keeps its order */,
      hasText: r.hasText === true
    };
  });
}

/** The conditions of a checked request, each after " and " (requests.ts parseOpenRequests), its parameters added to P. */
function conditionOf(P: Params, req: OpenRequestsBody) {
  const c: string[] = [];
  if (req.open) c.push(`o.state = any(${P.add(OPEN_OPPORTUNITY_STATES)}::int[])`);
  if (req.client) c.push(`o.company_id = ${P.add(req.client)}`);
  if (req.exclude.length) c.push(`o.crm_id <> all(${P.add(req.exclude)}::text[])`);
  for (const w of req.words) c.push(`${FIND} like ${P.add(`%${w}%`)}`);
  return c.map(x => ` and ${x}`).join("");
}

/** { total, offset, limit, tookMs, requests } for a checked request. */
export async function readOpenRequests(db: Queryable, req: OpenRequestsBody) {
  const started = performance.now();
  const P = params(),
    Q = params();
  const pageSql = `select ${lineColumns(P)} ${LINE_FROM}${conditionOf(P, req)} order by ${SORTS[req.sort](req.dir === "desc" ? "desc" : "asc")} limit ${P.add(req.limit)} offset ${P.add(req.offset)}`;
  const countSql = `select count(*) as n ${LINE_FROM}${conditionOf(Q, req)}`;
  const page: Promise<import("../../db/database.ts").Rows<RequestRow>> = db.query(pageSql, P.list);
  const [{ rows }, total] = await Promise.all([page, countOf(db, countSql, Q.list)]);
  const requests = await linesOf(db, rows);
  return {
    total,
    offset: req.offset,
    limit: req.limit,
    tookMs: Math.round((performance.now() - started) * 10) / 10,
    requests
  };
}
