/* POST /api/v3/copy/requests: the requests (CRM "opportunities") of every client, read from the copy only, for the Needs list.
   A line is the client page's need line (client.mjs needLine: one computation for both pages) with its client { id, crmNumber, name }.
   Never listed, never counted: a removed request, a request of a removed client, a request whose client the copy does not hold, a request named in `exclude`.
   `q`: every word must be found, without case or accent, in the title, the reference, the client's name or the team (the department of the request's contact).
   The one-request read (one-request.mjs) builds its line with lineColumns, LINE_FROM and linesOf: one computation for the list and the detail.
   `contact` is { id, name, role, department } of the request's contact when the copy holds it and has not removed it, else null; no email, no phone. */

import { OPEN_OPPORTUNITY_STATES } from "../../../../src/contracts/crm-connector.mjs";
import { text } from "../../../../src/contracts/crm-connector.mjs";
import { countOf, params, namesOf, fullName, NO_TEAM } from "./common.mjs";
import { needColumns, NEED_CONTACT_JOIN, readOutcomes, outcomesByNeed, needLine } from "./client.mjs";

/** @typedef {import("../schema.mjs").Queryable} Queryable */
/** @typedef {import("./common.mjs").Params} Params */
/** @typedef {import("./requests.mjs").OpenRequestsBody} OpenRequestsBody */
/** A row of lineColumns. @typedef {import("./client.mjs").NeedRow & {
 *   clientId: string, clientName: string, ctRole: string | null, ctDepartment: string | null,
 *   ctRemovedAt: string | null, hasText: boolean
 * }} RequestRow */

const FIND = "lower(unaccent(concat_ws(' ', o.title, o.reference, c.name, ct.department)))";
/* Each order ends on a unique key, so a page never repeats a line of another page. */
/** @type {Record<OpenRequestsBody["sort"], (d: string) => string>} */
const SORTS = {
  received: d => `o.crm_created_at ${d} nulls last, o.crm_id ${d}`,
  title: d => `lower(unaccent(o.title)) ${d}, o.crm_id ${d}`,
  client: d => `c.name_search ${d}, c.crm_id ${d}, o.crm_created_at desc nulls last, o.crm_id desc`,
  answerDue: d => `o.answer_date ${d} nulls last, o.crm_id ${d}`
};

/* newneed-fixes N1: CRM holds a job text for the request when its description or its criteria text is not empty after trimming
   (the text rule of one-request.mjs); the list says so in `hasText`, so a request with no text is marked before it is opened. */
const HAS_TEXT =
  "(coalesce(o.description, '') ~ '\\S' or coalesce(o.raw #>> '{information,attributes,criteria}', '') ~ '\\S')"; /* \S: a character that is not white space */

/** The requests a line may show: not removed, of a client the copy holds and has not removed (aliases o, c, ct). */
export const LINE_FROM = `from crm_opportunity o join crm_company c on c.crm_id = o.company_id and c.removed_at is null ${NEED_CONTACT_JOIN}`;
/** The columns of a line, their parameters added to P. @param {Params} P */
export const lineColumns = P =>
  `${needColumns(P.add(NO_TEAM))}, c.crm_id as client_id, c.name as client_name, ct.role as ct_role, ct.department as ct_department, ct.removed_at as ct_removed_at, ${HAS_TEXT} as has_text`; /* newneed-fixes N1: has_text, read by linesOf */

/** The contact of a row of lineColumns: { id, name, role, department }, or null when there is none, the copy does not hold it, or it is removed. @param {RequestRow} r */
const contactOf = r =>
  r.ctId && !r.ctRemovedAt
    ? {
        id: `contact:${r.ctId}`,
        name: fullName(r.ctFirst, r.ctLast),
        role: text(r.ctRole),
        department: text(r.ctDepartment)
      }
    : null;

/** The lines of rows read with lineColumns from LINE_FROM, in their order.
    @param {Queryable} db @param {RequestRow[]} rows */
export async function linesOf(db, rows) {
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
      client: { id: `company:${r.clientId}`, crmNumber: r.clientId, name: r.clientName },
      ...rest,
      contact: contactOf(r) /* in place: the key keeps its order */,
      hasText: r.hasText === true
    };
  });
}

/** The condition of a checked request (requests.mjs parseOpenRequests), its parameters added to P.
    @param {Params} P @param {OpenRequestsBody} req */
function conditionOf(P, req) {
  const c = ["o.removed_at is null"];
  if (req.open) c.push(`o.state = any(${P.add(OPEN_OPPORTUNITY_STATES)}::int[])`);
  if (req.client) c.push(`o.company_id = ${P.add(req.client)}`);
  if (req.exclude.length) c.push(`o.crm_id <> all(${P.add(req.exclude)}::text[])`);
  for (const w of req.words) c.push(`${FIND} like ${P.add(`%${w}%`)}`);
  return c.join(" and ");
}

/** { total, offset, limit, tookMs, requests } for a checked request. @param {Queryable} db @param {OpenRequestsBody} req */
export async function readOpenRequests(db, req) {
  const started = performance.now();
  const P = params(),
    Q = params();
  const pageSql = `select ${lineColumns(P)} ${LINE_FROM}
    where ${conditionOf(P, req)} order by ${SORTS[req.sort](req.dir === "desc" ? "desc" : "asc")} limit ${P.add(req.limit)} offset ${P.add(req.offset)}`;
  const countSql = `select count(*) as n ${LINE_FROM} where ${conditionOf(Q, req)}`;
  /** @type {Promise<import("../../db/database.mjs").Rows<RequestRow>>} */
  const page = db.query(pageSql, P.list);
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
