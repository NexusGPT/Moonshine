/* Who may change a need, and the domain error of the need actions.
   A need may be changed by its owner, a member of the owner's team in force, or a member of its campaign
   (IN_TEAM_SCOPE). The scope comes from the caller's member id (the authenticated context), never from the body.
   One statement each: the need (or the criterion with its need) with a `writable` flag. */

/** @import { Database } from "../../db/database.mjs" */
import { NEED_FROM, IN_TEAM_SCOPE } from "./sql-fragments.mjs";

/** A refusal a route turns into the contract's error shape (docs/CONTRACT.md "Error shape"). */
export class NeedActionError extends Error {
  /** @param {import("../../router.mjs").ErrorCode} code @param {string} message @param {string | null} [field] */
  constructor(code, message, field = null) {
    super(message);
    this.name = "NeedActionError";
    this.code = code;
    this.field = field;
  }
}

/** @import { Rows } from "../../db/database.mjs" */
/** @import { Need, Criterion } from "../../../../src/contracts/types.ts" */
export const NOT_YOURS = "only the owner of this need or a member of the owner's team can change it";

const NEED_ACCESS_SQL = `select n.id, n.client_text, n.client_id, n.deadline, n.status, n.owner_member_id, (${IN_TEAM_SCOPE}) as writable
  from ${NEED_FROM} where n.id = $2`;

const CRITERION_ACCESS_SQL = `select cr.id, cr.need_id, cr.text, cr.priority, cr.factor, cr.origin, cr.quote, cr.confirmed_by_client,
  (${IN_TEAM_SCOPE}) as writable
  from ${NEED_FROM} join criterion cr on cr.need_id = n.id where cr.id = $2`;

/** The need, when the caller may change it. Else `not-found` (field needId) or `forbidden`. */
/** @param {Database} db @param {string} memberId @param {string} needId @param {string} [field]
    @returns {Promise<Pick<Need, "id" | "clientText" | "clientId" | "deadline" | "status" | "ownerMemberId">>} */
export async function writableNeed(db, memberId, needId, field = "needId") {
  /** @type {Rows<Pick<Need, "id" | "clientText" | "clientId" | "deadline" | "status" | "ownerMemberId"> & { writable: boolean }>} */
  const { rows } = await db.query(NEED_ACCESS_SQL, [memberId, needId]);
  const need = rows[0];
  if (!need) throw new NeedActionError("not-found", `no need has the id "${needId}"`, field);
  if (!need.writable) throw new NeedActionError("forbidden", NOT_YOURS, null);
  return need;
}

/** The criterion, when the caller may change its need. Else `not-found` (field criterionId) or `forbidden`. */
/** @param {Database} db @param {string} memberId @param {string} criterionId
    @returns {Promise<Pick<Criterion, "id" | "needId" | "text" | "priority" | "factor" | "origin" | "quote" | "confirmedByClient">>} */
export async function writableCriterion(db, memberId, criterionId) {
  /** @type {Rows<Pick<Criterion, "id" | "needId" | "text" | "priority" | "factor" | "origin" | "quote" | "confirmedByClient"> & { writable: boolean }>} */
  const { rows } = await db.query(CRITERION_ACCESS_SQL, [memberId, criterionId]);
  const criterion = rows[0];
  if (!criterion) throw new NeedActionError("not-found", `no criterion has the id "${criterionId}"`, "criterionId");
  if (!criterion.writable) throw new NeedActionError("forbidden", NOT_YOURS, null);
  return criterion;
}
