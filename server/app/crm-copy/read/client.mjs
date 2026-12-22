/* GET /api/v3/copy/client?id=company:<n> | ?name=<text> (PLAN.md 1.5): one client, for the nine tabs of its page. */

import {
  COMPANY_STATE,
  OPPORTUNITY_STATE,
  OPEN_OPPORTUNITY_STATES,
  ACTION_TYPE,
  POSITIONING_SENT,
  coded
} from "../../../../src/contracts/crm-connector.mjs";
import { text } from "../../../../src/contracts/crm-connector.mjs";
import { plain } from "../common.mjs";
import {
  OUTCOME_CLASSES,
  fullName,
  dayOf,
  todayIso,
  namesOf,
  personRef,
  emptyByOutcome,
  outcomeOf,
  NO_TEAM
} from "./common.mjs";
import { readProposals, readPlaced, readActivity, GO_STATES } from "./client-parts.mjs";
import { readCurve, relationshipOf } from "./relationship.mjs";

/** @import { Rows } from "../../db/database.mjs" */
/** @import { ActionRow, CompanyRow, ContactRow, OpportunityRow, Queryable } from "../schema.mjs" */
/** @import { Names, OutcomeClass } from "./common.mjs" */
/**
 * The columns of COMPANY, and of needColumns.
 * @typedef {Omit<CompanyRow, "raw" | "nameSearch" | "syncedAt" | "detailSyncedAt" | "agencyId">} ClientRow
 * @typedef {Pick<OpportunityRow, "crmId" | "reference" | "title" | "state" | "contactId" | "mainManagerId" | "place" | "startDate" | "endDate" | "answerDate" | "closingDate" | "crmCreatedAt"> & {
 *   ctId: string | null, ctFirst: string | null, ctLast: string | null, team: string
 * }} NeedRow
 */
/** The proposals of one need, by state, and their counts by outcome class.
    @typedef {{ needId: string, state: number | null, n: number }} OutcomeRow
    @typedef {{ total: number, by: Record<OutcomeClass, number> }} Outcomes */

const MAX_CONTACTS = 500;
const COMPANY = `c.crm_id, c.name, c.state, c.town, c.country, c.website, c.domain, c.domain_source, c.expertise_area, c.phone, c.staff, c.main_manager_id,
  c.parent_company_id, c.crm_created_at, c.crm_updated_at, c.removed_at`;

/** The client of an id or of a name: { row } | { pick: [{ id, name, town }] } | null (the copy does not hold it).
    @param {Queryable} db @param {import("./requests.mjs").ClientKey} key
    @returns {Promise<{ row: ClientRow, pick?: undefined } | { pick: { id: string, name: string, town: string | null }[], row?: undefined } | null>} */
export async function findClient(db, key) {
  if (key.id) {
    /** @type {Rows<ClientRow>} */
    const {
      rows: [row]
    } = await db.query(`select ${COMPANY} from crm_company c where c.crm_id = $1`, [key.id]);
    return row ? { row } : null;
  }
  /** @type {Rows<ClientRow>} */
  const { rows } = await db.query(
    `select ${COMPANY} from crm_company c where c.name_search = $1 order by c.crm_id limit 20`,
    [plain(key.name)]
  );
  if (rows.length === 0) return null;
  if (rows.length === 1) return { row: rows[0] };
  return { pick: rows.map(r => ({ id: `company:${r.crmId}`, name: r.name, town: text(r.town) })) };
}

/** The columns of a need line (a request of a client), from `crm_opportunity o` with NEED_CONTACT_JOIN; `noTeam` is the parameter ("$n") holding NO_TEAM.
    One source for the client page and the list of open requests (open-requests.mjs). @param {string} noTeam */
export const needColumns =
  noTeam => `o.crm_id, o.reference, o.title, o.state, o.contact_id, o.main_manager_id, o.place, o.start_date, o.end_date, o.answer_date, o.closing_date, o.crm_created_at,
  ct.crm_id as ct_id, ct.first_name as ct_first, ct.last_name as ct_last, coalesce(nullif(btrim(ct.department), ''), ${noTeam}::text) as team`;
export const NEED_CONTACT_JOIN =
  "left join crm_contact ct on ct.crm_id = o.contact_id and ct.company_id = o.company_id";

/** The rows (needId, state, n) of a statement. @param {Queryable} db @param {string} sql @param {unknown[]} args */
export async function readOutcomes(db, sql, args) {
  /** @type {Rows<OutcomeRow>} */
  const { rows } = await db.query(sql, args);
  return rows;
}
/** Map need id -> { total, by } of rows { needId, state, n } (the proposals not removed of each need, by outcome class).
    @param {OutcomeRow[]} rows @returns {Map<string, Outcomes>} */
export function outcomesByNeed(rows) {
  const byNeed = new Map();
  for (const o of rows) {
    const e = byNeed.get(o.needId) ?? { total: 0, by: emptyByOutcome() };
    e.total += o.n;
    e.by[outcomeOf(o.state).class] += o.n;
    byNeed.set(o.needId, e);
  }
  return byNeed;
}

/** The need line (shape clientNeed) of a row of needColumns.
    @param {NeedRow} n @param {Map<string, Outcomes>} byNeed @param {Names} names */
export function needLine(n, byNeed, names) {
  const p = byNeed.get(n.crmId) ?? { total: 0, by: emptyByOutcome() };
  return {
    id: `opportunity:${n.crmId}`,
    reference: text(n.reference),
    title: n.title,
    state: coded(OPPORTUNITY_STATE, n.state),
    open: OPEN_OPPORTUNITY_STATES.includes(n.state),
    team: n.team,
    contact: n.ctId ? { id: `contact:${n.ctId}`, name: fullName(n.ctFirst, n.ctLast) } : null,
    manager: personRef(names, n.mainManagerId),
    place: text(n.place),
    start: n.startDate,
    end: n.endDate,
    received: dayOf(n.crmCreatedAt),
    answerDue: n.answerDate,
    closed: n.closingDate,
    proposals: p.total,
    byOutcome: p.by
  };
}

/** The answer's parts for a found client row. `placeholder` for a pick: every part empty. */
export const emptyParts = () => ({
  contacts: [],
  teams: [],
  needs: [],
  proposals: { total: 0, offset: 0, limit: 200, rows: [] },
  placed: [],
  activity: { total: 0, offset: 0, limit: 100, rows: [] }
});

/** @param {Queryable} db @param {ClientRow} row */
export async function readClient(db, row) {
  const cid = row.crmId,
    today = todayIso();
  /** @type {Promise<Rows<Pick<CompanyRow, "crmId" | "name">>> | null} */
  const parentRow = row.parentCompanyId
    ? db.query("select crm_id, name from crm_company where crm_id = $1", [row.parentCompanyId])
    : null;
  /** @type {Promise<Rows<Pick<ActionRow, "actionDate" | "crmCreatedAt" | "typeOf" | "aboutKind">>>} */
  const lastRow = db.query(
    "select action_date, crm_created_at, type_of, about_kind from crm_action where removed_at is null and (company_id = $1 or (about_kind = 'opportunity' and about_id in (select crm_id from crm_opportunity where company_id = $1))) order by coalesce(action_date, crm_created_at) desc nulls last limit 1",
    [cid]
  );
  /** @type {Promise<Rows<Pick<ContactRow, "crmId" | "firstName" | "lastName" | "role" | "department" | "email" | "phone" | "town" | "state" | "removedAt"> & { lastContact: string | null }>>} */
  const contactRows = db.query(
    `select c.crm_id, c.first_name, c.last_name, c.role, c.department, c.email, c.phone, c.town, c.state, c.removed_at,
        (select max(a.action_date) from crm_action a where a.about_kind = 'contact' and a.about_id = c.crm_id and a.removed_at is null) as last_contact
      from crm_contact c where c.company_id = $1 order by c.last_name nulls last, c.first_name, c.crm_id limit ${MAX_CONTACTS}`,
    [cid]
  );
  /** @type {Promise<Rows<{ team: string, n: number }>>} */
  const teamRows = db.query(
    "select coalesce(nullif(btrim(department), ''), $2::text) as team, count(*) as n from crm_contact where company_id = $1 and removed_at is null group by 1",
    [cid, NO_TEAM]
  );
  /** @type {Promise<Rows<NeedRow>>} */
  const requestRows = db.query(
    `select ${needColumns("$2")}
      from crm_opportunity o ${NEED_CONTACT_JOIN}
      where o.company_id = $1 and o.removed_at is null order by o.crm_created_at desc nulls last, o.crm_id desc`,
    [cid, NO_TEAM]
  );
  const outcomeRows = readOutcomes(
    db,
    `select p.opportunity_id as need_id, p.state, count(*) as n from crm_positioning p join crm_opportunity o on o.crm_id = p.opportunity_id and o.company_id = $1 and o.removed_at is null
      where p.removed_at is null group by p.opportunity_id, p.state`,
    [cid]
  );
  const proposalPart = readProposals(db, cid, 0, 200);
  const placedPart = readPlaced(db, cid, today);
  const activityPart = readActivity(db, cid, 0, 100);
  /** @type {Promise<Rows<{ sent: number, accepted: number, placedNow: number }>>} */
  const tallyRow = db.query(
    `select count(*) filter (where p.state = any($2::int[])) as sent, count(*) filter (where p.state = any($3::int[])) as accepted,
        count(*) filter (where p.state = any($3::int[]) and p.end_date >= $4::date) as placed_now
      from crm_positioning p join crm_opportunity o on o.crm_id = p.opportunity_id and o.company_id = $1 and o.removed_at is null where p.removed_at is null`,
    [cid, POSITIONING_SENT, GO_STATES, today]
  );
  const [parents, lasts, contacts, teamCounts, requests, outcomes, proposals, placed, activity, tallies, curve] =
    await Promise.all([
      parentRow,
      lastRow,
      contactRows,
      teamRows,
      requestRows,
      outcomeRows,
      proposalPart,
      placedPart,
      activityPart,
      tallyRow,
      readCurve(db, today)
    ]);
  const parent = parents?.rows[0] ?? null,
    last = lasts.rows[0] ?? null,
    tally = tallies.rows[0],
    needRows = requests.rows;
  const names = await namesOf(db, [row.mainManagerId, ...needRows.map(n => n.mainManagerId)]);

  const byNeed = outcomesByNeed(outcomes);
  const needs = needRows.map(n => needLine(n, byNeed, names));
  const teams = new Map(
    teamCounts.rows.map(t => [
      t.team,
      { name: t.team, contacts: t.n, needs: 0, openNeeds: 0, proposals: 0, byOutcome: emptyByOutcome() }
    ])
  );
  for (const n of needs) {
    const t = teams.get(n.team) ?? {
      name: n.team,
      contacts: 0,
      needs: 0,
      openNeeds: 0,
      proposals: 0,
      byOutcome: emptyByOutcome()
    };
    teams.set(n.team, t);
    t.needs += 1;
    t.proposals += n.proposals;
    if (n.open) t.openNeeds += 1;
    for (const c of OUTCOME_CLASSES) t.byOutcome[c] += n.byOutcome[c];
  }
  const lc = last
    ? { at: last.actionDate ?? last.crmCreatedAt, type: coded(ACTION_TYPE[last.aboutKind ?? ""] ?? {}, last.typeOf) }
    : null;
  return {
    client: {
      id: `company:${cid}`,
      crmNumber: cid,
      name: row.name,
      state: coded(COMPANY_STATE, row.state),
      town: text(row.town),
      country: text(row.country),
      website: text(row.website),
      domain: text(row.domain),
      domainSource: text(row.domainSource),
      sector: text(row.expertiseArea),
      phone: text(row.phone),
      staff: text(row.staff),
      parent: parent ? { id: `company:${parent.crmId}`, name: parent.name } : null,
      owner: personRef(names, row.mainManagerId),
      since: dayOf(row.crmCreatedAt),
      updatedAt: row.crmUpdatedAt ?? null,
      removedAt: row.removedAt ?? null,
      lastContact: lc,
      sent: tally.sent,
      accepted: tally.accepted,
      placedNow: tally.placedNow,
      relationship: relationshipOf(curve, cid)
    },
    contacts: contacts.rows.map(c => ({
      id: `contact:${c.crmId}`,
      name: fullName(c.firstName, c.lastName),
      role: text(c.role),
      department: text(c.department),
      email: text(c.email),
      phone: text(c.phone),
      town: text(c.town),
      state: c.state,
      lastContact: c.lastContact ?? null,
      removedAt: c.removedAt ?? null
    })),
    teams: [...teams.values()].sort(
      (a, b) => Number(a.name === NO_TEAM) - Number(b.name === NO_TEAM) || a.name.localeCompare(b.name)
    ),
    needs,
    proposals,
    placed,
    activity
  };
}
