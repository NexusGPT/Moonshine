/* The person functions every api part imports (through index.mjs).

   readPerson(ctx)      -> { caller, member, team, role, access } ; no database read for no identity
   resolvePerson(ctx)   -> the member id, or null (the stream route)
   requirePerson(ctx)   -> { member, team, role, access }, or it answers 401 and returns null
   requireRole(ctx, r)  -> the same for a member who holds role r, or it answers 401/403 and returns null

   Access: a person with a membership in force -> `member`; a platform person with no member row or no
   membership in force -> FIRST_SIGN_IN; on the twin, a fixture identity outside the group -> `no access`.
   A partner passes every member check ("Member with extra rights").
   Hosted probe door (probe-door.mjs): an app-token caller that passes every condition is read as
   that sample member row, with the same access rule; one that fails any is no identity. */

import { ROLES } from "../../../src/contracts/index.mjs";
import { ApiError, ERROR_STATUS } from "../router.mjs";
import { resolveCaller } from "./caller.mjs";
import { readPersonByIdentity, readPersonByMemberId } from "./person-query.mjs";
import { probeRowRefusal, refuseProbe } from "./probe-door.mjs";
import { ACCESS_MEMBER, ACCESS_NO_ACCESS, ACCESS_FIRST_SIGN_IN, ROLE_MEMBER, ROLE_PARTNER } from "./constants.mjs";
import { productName } from "../../settings/load.mjs";

const UNAUTHENTICATED_MESSAGE = `sign in with Nexus to use ${productName()}`;

/** @import { Ctx } from "../router.mjs" */
/** What a person may do here, beside who they are (person-query.mjs PersonRead).
 * @typedef {import("./person-query.mjs").PersonRead & { access: string }} Person
 * @typedef {Person & { caller: import("./caller.mjs").Caller }} PersonOfCaller
 * A person with a membership in force: member, team and role are there. @typedef {Person & { member: NonNullable<Person["member"]>, team: NonNullable<Person["team"]>, role: NonNullable<Person["role"]> }} MemberPerson
 */

/** @param {Ctx} ctx @returns {Promise<null | PersonOfCaller>} */
export async function readPerson(ctx) {
  const caller = await resolveCaller(ctx);
  if (caller.probeMemberId) return readProbePerson(ctx, caller, caller.probeMemberId);
  if (!caller.userId) return null;
  if (!caller.inGroup) return { caller, member: null, team: null, role: null, access: ACCESS_NO_ACCESS };
  const { member, team, role } = await readPersonByIdentity(ctx.db, caller.userId);
  return { caller, member, team, role, access: member && role ? ACCESS_MEMBER : ACCESS_FIRST_SIGN_IN };
}

/** The probe door's person: one statement by member id, then the row conditions (probe-door.mjs).
    @param {Ctx} ctx @param {import("./caller.mjs").Caller} caller @param {string} memberId
    @returns {Promise<null | PersonOfCaller>} */
async function readProbePerson(ctx, caller, memberId) {
  const { member, team, role } = await readPersonByMemberId(ctx.db, memberId);
  const refusal = probeRowRefusal(member);
  if (refusal) return refuseProbe(ctx.requestId, refusal);
  return { caller, member, team, role, access: role ? ACCESS_MEMBER : ACCESS_FIRST_SIGN_IN };
}

/** The member id of the caller, or null (no identity, no member row, or no access). Awaited by the stream route. @param {Ctx} ctx */
export async function resolvePerson(ctx) {
  const p = await readPerson(ctx);
  return p && p.access !== ACCESS_NO_ACCESS && p.member ? p.member.id : null;
}

/** @param {Ctx} ctx @param {import("../router.mjs").ErrorCode} code @param {string} message @returns {null} */
function answer(ctx, code, message) {
  ctx.json(ERROR_STATUS[code], { error: { code, message, field: null } });
  return null;
}

/** @param {Ctx} ctx @returns {Promise<null | Person>} */
export async function requirePerson(ctx) {
  const p = await readPerson(ctx);
  if (!p) return answer(ctx, "unauthenticated", UNAUTHENTICATED_MESSAGE);
  return { member: p.member, team: p.team, role: p.role, access: p.access };
}

/** @param {Person} p @returns {p is MemberPerson} */
const inTeam = p => !!p.member && !!p.team && !!p.role;

/** @param {Person["role"]} held @param {string} needed */
const passes = (held, needed) => held === needed || (held === ROLE_PARTNER && needed === ROLE_MEMBER);

/**
 * @param {Ctx} ctx
 * @param {"member" | "partner"} role
 * @param {string} [reason] the 403 message for a holder of the wrong role (shown to the person as is)
 * @returns {Promise<null | MemberPerson>}
 */
export async function requireRole(ctx, role, reason = `only a ${role} can do this`) {
  if (!ROLES.includes(role)) throw new ApiError("internal", `requireRole: unknown role ${JSON.stringify(role)}`);
  const me = await requirePerson(ctx);
  if (!me) return null;
  if (me.access === ACCESS_NO_ACCESS)
    return answer(ctx, "forbidden", `no access: you are not in the ${productName()} group`);
  if (me.access !== ACCESS_MEMBER || !inTeam(me))
    return answer(ctx, "forbidden", "finish your first sign-in: you have no team yet");
  if (!passes(me.role, role)) return answer(ctx, "forbidden", reason);
  return me;
}
