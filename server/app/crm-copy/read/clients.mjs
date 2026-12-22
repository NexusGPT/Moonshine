/* POST /api/v3/copy/clients (PLAN.md 1.4): the list of all clients, with the counts of each. The counts leave out lines CRM no longer lists. */

import {
  COMPANY_STATE,
  OPEN_OPPORTUNITY_STATES,
  POSITIONING_SENT,
  ACTION_TYPE,
  coded
} from "../../../../src/contracts/crm-connector.mjs";
import { at } from "../common.mjs";
import { countOf } from "../schema.mjs";
import { params, namesOf, personRef, todayIso, Invalid } from "./common.mjs";
import { text } from "../../../../src/contracts/crm-connector.mjs";
import { GO_STATES } from "./client-parts.mjs";
import { readCurve, relationshipOf, placesOf } from "./relationship.mjs";

const OPEN = `(${OPEN_OPPORTUNITY_STATES.map(Number).join(", ")})`;
/** @import { CompanyRow, Queryable } from "../schema.mjs" */
/** @import { ClientsBody } from "./requests.mjs" */
/** The parameters holding the ids and the places of the clients on the curve. @typedef {{ ids: string, places: string }} Places */
/** @type {Record<Exclude<ClientsBody["sort"], "relationship">, (d: string) => string>} */
const SORTS = {
  name: d => `c.name_search ${d}, c.crm_id`,
  lastContact: d => `a.last_contact ${d} nulls last, c.name_search, c.crm_id`,
  openNeeds: d => `coalesce(o.open_needs, 0) ${d}, c.name_search, c.crm_id`,
  proposals: d => `coalesce(g.n, 0) ${d}, c.name_search, c.crm_id`
};

/** @param {string} d @param {Places} rel */
const relationshipSort = (d, rel) =>
  `(select t.place from unnest(${rel.ids}::text[], ${rel.places}::int[]) t(id, place) where t.id = c.crm_id) ${d} nulls last, c.name_search, c.crm_id`;

/** A client of the list, with its counts and its last contact.
 * @typedef {Pick<CompanyRow, "crmId" | "name" | "state" | "town" | "expertiseArea" | "domain" | "mainManagerId" | "removedAt"> &
 *   Record<"contacts" | "needs" | "openNeeds" | "proposals" | "sent" | "accepted" | "placedNow" | "total", number> & {
 *     lastContact: string | null, lastType: number | null, lastKind: import("../schema.mjs").ActionRow["aboutKind"]
 *   }} ClientRow
 */

/* The limit of that request becomes CLIENTS_REST_MAX; everything else of the request stays as checked. */
export const CLIENTS_REST_MAX = 5000;
/** The checked request `req` of `body` (parseClients), with `rest` applied; `rest` other than true, false or absent: Invalid.
    @param {unknown} body @param {ClientsBody} req @returns {ClientsBody} */
export function clientsRest(body, req) {
  const r = at(body, "rest");
  if (r === undefined || r === null || r === false) return req;
  if (r !== true) throw new Invalid("rest", "rest is true or false");
  return { ...req, limit: CLIENTS_REST_MAX };
}

/** { total, offset, limit, clients } for a checked request (requests.mjs parseClients).
    @param {Queryable} db @param {ClientsBody} req */
export async function readClients(db, req) {
  const P = params(),
    c = [];
  const curve = await readCurve(db),
    active = placesOf(curve);
  /** @param {import("./common.mjs").Params} Q */
  const levelCondition = Q => {
    const hit = Q.add(active.filter(r => req.levels.includes(r.level)).map(r => r.id));
    return req.levels.includes("none")
      ? `(c.crm_id = any(${hit}::text[]) or c.crm_id <> all(${Q.add(active.map(r => r.id))}::text[]))`
      : `c.crm_id = any(${hit}::text[])`;
  };
  if (req.levels.length) c.push(levelCondition(P));
  for (const w of req.words) c.push(`c.name_search like ${P.add(`%${w}%`)}`);
  if (req.states.length) c.push(`c.state = any(${P.add(req.states)}::int[])`);
  if (req.owners.length) c.push(`c.main_manager_id = any(${P.add(req.owners)}::text[])`);
  if (req.withOpenNeeds) c.push("coalesce(o.open_needs, 0) > 0");
  const where = c.length ? c.join(" and ") : "true";
  const sent = P.add(POSITIONING_SENT),
    go = P.add(GO_STATES),
    today = P.add(todayIso());
  const dir = req.dir === "desc" ? "desc" : "asc";
  const order =
    req.sort === "relationship"
      ? relationshipSort(dir, { ids: P.add(active.map(r => r.id)), places: P.add(active.map(r => r.place)) })
      : SORTS[req.sort](dir);
  const sql = `select c.crm_id, c.name, c.state, c.town, c.expertise_area, c.domain, c.main_manager_id, c.removed_at,
      coalesce(k.n, 0) as contacts, coalesce(o.needs, 0) as needs, coalesce(o.open_needs, 0) as open_needs, coalesce(g.n, 0) as proposals, coalesce(g.sent, 0) as sent, coalesce(g.accepted, 0) as accepted, coalesce(g.placed_now, 0) as placed_now,
      a.last_contact, a.last_type, a.last_kind,
      count(*) over () as total
    from crm_company c
    left join (select company_id, count(*) as n from crm_contact where removed_at is null group by company_id) k on k.company_id = c.crm_id
    left join (select company_id, count(*) as needs, count(*) filter (where state in ${OPEN}) as open_needs from crm_opportunity where removed_at is null group by company_id) o on o.company_id = c.crm_id
    left join (select o2.company_id, count(*) as n, count(*) filter (where p.state = any(${sent}::int[])) as sent, count(*) filter (where p.state = any(${go}::int[])) as accepted,
               count(*) filter (where p.state = any(${go}::int[]) and p.end_date >= ${today}::date) as placed_now from crm_positioning p join crm_opportunity o2 on o2.crm_id = p.opportunity_id
               where p.removed_at is null and o2.removed_at is null group by o2.company_id) g on g.company_id = c.crm_id
    left join (select distinct on (x.company_id) x.company_id, x.action_date as last_contact, x.type_of as last_type, x.about_kind as last_kind from (
                 select company_id, action_date, type_of, about_kind, crm_id from crm_action where removed_at is null and company_id is not null
                 union all select o4.company_id, a4.action_date, a4.type_of, a4.about_kind, a4.crm_id from crm_action a4 join crm_opportunity o4 on o4.crm_id = a4.about_id
                   where a4.about_kind = 'opportunity' and a4.removed_at is null and o4.company_id is not null) x
               order by x.company_id, x.action_date desc nulls last, x.crm_id desc) a on a.company_id = c.crm_id
    where ${where} order by ${order} limit ${P.add(req.limit)} offset ${P.add(req.offset)}`;
  /** @type {import("../../db/database.mjs").Rows<ClientRow>} */
  const { rows } = await db.query(sql, P.list);
  let total = rows[0]?.total ?? 0;
  if (!rows.length && req.offset > 0) {
    /* a page past the end: the total is still the filter's */
    const Q = params(),
      d = [];
    for (const w of req.words) d.push(`c.name_search like ${Q.add(`%${w}%`)}`);
    if (req.states.length) d.push(`c.state = any(${Q.add(req.states)}::int[])`);
    if (req.owners.length) d.push(`c.main_manager_id = any(${Q.add(req.owners)}::text[])`);
    if (req.levels.length) d.push(levelCondition(Q));
    const open = req.withOpenNeeds
      ? ` and exists (select 1 from crm_opportunity x where x.company_id = c.crm_id and x.removed_at is null and x.state in ${OPEN})`
      : "";
    total = await countOf(
      db,
      `select count(*) as n from crm_company c where ${d.length ? d.join(" and ") : "true"}${open}`,
      Q.list
    );
  }
  const names = await namesOf(
    db,
    rows.map(r => r.mainManagerId)
  );
  return {
    total,
    offset: req.offset,
    limit: req.limit,
    clients: rows.map(r => ({
      id: `company:${r.crmId}`,
      crmNumber: r.crmId,
      name: r.name,
      state: coded(COMPANY_STATE, r.state),
      town: text(r.town),
      sector: text(r.expertiseArea),
      domain: text(r.domain),
      owner: personRef(names, r.mainManagerId),
      contacts: r.contacts,
      needs: r.needs,
      openNeeds: r.openNeeds,
      proposals: r.proposals,
      lastContact: r.lastContact ?? null,
      removedAt: r.removedAt ?? null,
      lastContactType: r.lastContact ? coded(ACTION_TYPE[r.lastKind ?? ""] ?? {}, r.lastType) : null,
      sent: r.sent,
      accepted: r.accepted,
      placedNow: r.placedNow,
      relationship: relationshipOf(curve, r.crmId)
    }))
  };
}
