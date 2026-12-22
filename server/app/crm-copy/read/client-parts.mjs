/* The two long lists of one client: its proposals and its activity (PLAN.md 1.5), each with its own paging route. Lines CRM no longer lists are left out. */

import { ACTION_TYPE, POSITIONING_CLASS, coded } from "../../../../src/contracts/crm-connector.mjs";
import { text } from "../../../../src/contracts/crm-connector.mjs";
import { countOf } from "../schema.mjs";
import { fullName, namesOf, personRef, outcomeOf, reasonOf, NO_TEAM } from "./common.mjs";

/** @import { Rows } from "../../db/database.mjs" */
/** @import { ActionRow, CompanyRow, ContactRow, OpportunityRow, PersonRow, PositioningRow, Queryable } from "../schema.mjs" */
/**
 * A proposal of a client's list, with its person and its need.
 * @typedef {Pick<PositioningRow, "crmId" | "crmCreatedAt" | "crmUpdatedAt" | "personId" | "state" | "stateReason" | "startDate" | "endDate"> &
 *   Pick<PersonRow, "firstName" | "lastName"> & {
 *     comment: string | null, personTitle: string | null, personKind: PersonRow["kind"] | null,
 *     doNotContact: boolean | null, personRemovedAt: string | null, needId: string, needTitle: string, team: string
 *   }} ProposalRow
 * @typedef {Pick<ActionRow, "crmId" | "actionDate" | "crmCreatedAt" | "typeOf" | "aboutKind" | "aboutId" | "body" | "createdBy">} ActivityRow
 */

const COMMENT_MAX = 500,
  TEXT_MAX = 500;
/** The states whose class is "go" (a proposal the client accepted). */
export const GO_STATES = Object.entries(POSITIONING_CLASS)
  .filter(([, c]) => c === "go")
  .map(([s]) => Number(s));

/** { total, offset, limit, rows } of the proposals of the needs of a client, newest first.
    @param {Queryable} db @param {string} companyId @param {number} offset @param {number} limit */
export async function readProposals(db, companyId, offset, limit) {
  /** @type {Promise<Rows<ProposalRow>>} */
  const page = db.query(
    `select p.crm_id, p.crm_created_at, p.crm_updated_at, p.person_id, p.state, p.state_reason, p.start_date, p.end_date, left(p.comments, ${COMMENT_MAX}) as comment,
        per.first_name, per.last_name, per.title as person_title, per.kind as person_kind, per.do_not_contact, per.removed_at as person_removed_at,
        o.crm_id as need_id, o.title as need_title, coalesce(nullif(btrim(ct.department), ''), $4::text) as team
      from crm_positioning p join crm_opportunity o on o.crm_id = p.opportunity_id and o.company_id = $1 and o.removed_at is null
      left join crm_person per on per.id = p.person_id left join crm_contact ct on ct.crm_id = o.contact_id and ct.company_id = o.company_id
      where p.removed_at is null order by p.crm_created_at desc nulls last, p.crm_id desc limit $2 offset $3`,
    [companyId, limit, offset, NO_TEAM]
  );
  const count = countOf(
    db,
    `select count(*) as n from crm_positioning p join crm_opportunity o on o.crm_id = p.opportunity_id and o.company_id = $1 and o.removed_at is null where p.removed_at is null`,
    [companyId]
  );
  const [{ rows }, total] = await Promise.all([page, count]);
  return {
    total,
    offset,
    limit,
    rows: rows.map(r => ({
      id: r.crmId,
      at: r.crmCreatedAt,
      updatedAt: r.crmUpdatedAt,
      person: {
        id: r.personId,
        name: fullName(r.firstName, r.lastName),
        title: text(r.personTitle),
        kind: r.personKind === "candidate" ? "candidate" : r.personKind ? "consultant" : null,
        doNotContact: Boolean(r.doNotContact),
        removedAt: r.personRemovedAt ?? null
      },
      need: { id: `opportunity:${r.needId}`, title: r.needTitle, team: r.team },
      outcome: outcomeOf(r.state),
      reason: reasonOf(r.state, r.stateReason),
      start: r.startDate,
      end: r.endDate,
      comment: text(r.comment)
    }))
  };
}

/** The proposals accepted (class "go") whose end date is today or later: who stays at the client, until when.
    @param {Queryable} db @param {string} companyId @param {string} today */
export async function readPlaced(db, companyId, today) {
  /** @type {Rows<{ id: string | null, needId: string, needTitle: string, endDate: string, personTitle: string | null } & Pick<PersonRow, "firstName" | "lastName">>} */
  const { rows } = await db.query(
    `select per.id, per.first_name, per.last_name, per.title as person_title, o.crm_id as need_id, o.title as need_title, p.end_date
    from crm_positioning p join crm_opportunity o on o.crm_id = p.opportunity_id and o.company_id = $1 and o.removed_at is null left join crm_person per on per.id = p.person_id
    where p.removed_at is null and p.state = any($2::int[]) and p.end_date >= $3::date order by p.end_date, p.crm_id limit 200`,
    [companyId, GO_STATES, today]
  );
  return rows.map(r => ({
    person: { id: r.id ?? null, name: fullName(r.firstName, r.lastName), title: text(r.personTitle) },
    need: { id: `opportunity:${r.needId}`, title: r.needTitle },
    until: r.endDate
  }));
}

/** The name of what an action is about: Map "<kind>:<about id>" -> name. @param {Queryable} db @param {ActivityRow[]} rows */
async function aboutNames(db, rows) {
  /** @param {ActivityRow["aboutKind"]} kind */
  const ids = kind => [...new Set(rows.filter(r => r.aboutKind === kind && r.aboutId).map(r => r.aboutId))];
  /** @type {Promise<Rows<Pick<PersonRow, "id" | "firstName" | "lastName">>>} */
  const peopleRows = db.query("select id, first_name, last_name from crm_person where id = any($1::text[])", [
    rows
      .filter(r => (r.aboutKind === "candidate" || r.aboutKind === "resource") && r.aboutId)
      .map(r => `${r.aboutKind}:${r.aboutId}`)
  ]);
  /** @type {Promise<Rows<Pick<ContactRow, "crmId" | "firstName" | "lastName">>>} */
  const contactRows = db.query("select crm_id, first_name, last_name from crm_contact where crm_id = any($1::text[])", [
    ids("contact")
  ]);
  /** @type {Promise<Rows<Pick<OpportunityRow, "crmId" | "title">>>} */
  const needRows = db.query("select crm_id, title from crm_opportunity where crm_id = any($1::text[])", [
    ids("opportunity")
  ]);
  /** @type {Promise<Rows<Pick<CompanyRow, "crmId" | "name">>>} */
  const companyRows = db.query("select crm_id, name from crm_company where crm_id = any($1::text[])", [ids("company")]);
  const [people, contacts, needs, companies] = await Promise.all([peopleRows, contactRows, needRows, companyRows]);
  /** @type {Map<string, string | null>} */
  const out = new Map();
  for (const r of people.rows) out.set(r.id, fullName(r.firstName, r.lastName));
  for (const r of contacts.rows) out.set(`contact:${r.crmId}`, fullName(r.firstName, r.lastName));
  for (const r of needs.rows) out.set(`opportunity:${r.crmId}`, text(r.title));
  for (const r of companies.rows) out.set(`company:${r.crmId}`, text(r.name));
  return out;
}

/** { total, offset, limit, rows } of the actions of a client, newest first: those that name it (company_id, filled by CRM only for an action about a contact) and those about one of its requests.
    @param {Queryable} db @param {string} companyId @param {number} offset @param {number} limit */
export async function readActivity(db, companyId, offset, limit) {
  /** @type {Promise<Rows<ActivityRow>>} */
  const page = db.query(
    `select crm_id, action_date, crm_created_at, type_of, about_kind, about_id, left(body, ${TEXT_MAX}) as body, created_by from crm_action
      where removed_at is null and (company_id = $1 or (about_kind = 'opportunity' and about_id in (select crm_id from crm_opportunity where company_id = $1))) order by coalesce(action_date, crm_created_at) desc nulls last, crm_id desc limit $2 offset $3`,
    [companyId, limit, offset]
  );
  const count = countOf(
    db,
    "select count(*) as n from crm_action where removed_at is null and (company_id = $1 or (about_kind = 'opportunity' and about_id in (select crm_id from crm_opportunity where company_id = $1)))",
    [companyId]
  );
  const [{ rows }, total] = await Promise.all([page, count]);
  const [names, about] = await Promise.all([
    namesOf(
      db,
      rows.map(r => r.createdBy)
    ),
    aboutNames(db, rows)
  ]);
  return {
    total,
    offset,
    limit,
    rows: rows.map(r => {
      const key = r.aboutId
        ? r.aboutKind !== null && r.aboutKind !== "other"
          ? `${r.aboutKind}:${r.aboutId}`
          : r.aboutId
        : null;
      return {
        id: r.crmId,
        at: r.actionDate ?? r.crmCreatedAt,
        type: coded(ACTION_TYPE[r.aboutKind ?? ""] ?? {}, r.typeOf),
        text: text(r.body),
        by: personRef(names, r.createdBy),
        about: { kind: r.aboutKind, id: key, name: key ? (about.get(key) ?? null) : null }
      };
    })
  };
}
