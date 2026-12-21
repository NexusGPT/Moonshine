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

/** @returns {Promise<null | { caller: object, member: object | null, team: object | null, role: string | null, access: string }>} */
export async function readPerson(ctx) {
  const caller = await resolveCaller(ctx);
  if (caller.probeMemberId) return readProbePerson(ctx, caller);
  if (!caller.userId) return null;
  if (!caller.inGroup) return { caller, member: null, team: null, role: null, access: ACCESS_NO_ACCESS };
  const { member, team, role } = await readPersonByIdentity(ctx.db, caller.userId);
  return { caller, member, team, role, access: member && role ? ACCESS_MEMBER : ACCESS_FIRST_SIGN_IN };
}

/** The probe door's person: one statement by member id, then the row conditions (probe-door.mjs). */
async function readProbePerson(ctx, caller) {
  const { member, team, role } = await readPersonByMemberId(ctx.db, caller.probeMemberId);
  const refusal = probeRowRefusal(member);
  if (refusal) return refuseProbe(ctx.requestId, refusal);
  return { caller, member, team, role, access: role ? ACCESS_MEMBER : ACCESS_FIRST_SIGN_IN };
}

/** The member id of the caller, or null (no identity, no member row, or no access). Awaited by the stream route. */
export async function resolvePerson(ctx) {
  const p = await readPerson(ctx);
  return p && p.access !== ACCESS_NO_ACCESS && p.member ? p.member.id : null;
}

function answer(ctx, code, message) {
  ctx.json(ERROR_STATUS[code], { error: { code, message, field: null } });
  return null;
}

/** @returns {Promise<null | { member: object | null, team: object | null, role: string | null, access: string }>} */
export async function requirePerson(ctx) {
  const p = await readPerson(ctx);
  if (!p) return answer(ctx, "unauthenticated", UNAUTHENTICATED_MESSAGE);
  return { member: p.member, team: p.team, role: p.role, access: p.access };
}

const passes = (held, needed) => held === needed || (held === ROLE_PARTNER && needed === ROLE_MEMBER);

/**
 * @param {string} role 'member' | 'partner'
 * @param {string} [reason] the 403 message for a holder of the wrong role (shown to the person as is)
 */
export async function requireRole(ctx, role, reason = `only a ${role} can do this`) {
  if (!ROLES.includes(role)) throw new ApiError("internal", `requireRole: unknown role ${JSON.stringify(role)}`);
  const me = await requirePerson(ctx);
  if (!me) return null;
  if (me.access === ACCESS_NO_ACCESS)
    return answer(ctx, "forbidden", `no access: you are not in the ${productName()} group`);
  if (me.access !== ACCESS_MEMBER) return answer(ctx, "forbidden", "finish your first sign-in: you have no team yet");
  if (!passes(me.role, role)) return answer(ctx, "forbidden", reason);
  return me;
}
