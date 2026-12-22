/* The person functions every api part imports (through index.mjs).

   readPerson(ctx)      -> { caller, member, team, role, access } ; no database read for no identity
   resolvePerson(ctx)   -> the member id, or null (the stream route)
   requirePerson(ctx)   -> { member, team, role, access }, or it answers 401 and returns null
   requireRole(ctx, r)  -> the same for a member who holds role r, or it answers 401/403 and returns null

   Access: a person with a membership in force -> `member`; a platform person with no member row or no
   membership in force -> FIRST_SIGN_IN; on the twin, a fixture identity outside the group -> `no access`.
   A partner passes every member check ("Member with extra rights").
   Hosted probe door (probe-door.ts): an app-token caller that passes every condition is read as
   that sample member row, with the same access rule; one that fails any is no identity. */

import { ROLES } from "../../../src/contracts/index.ts";
import { ApiError, ERROR_STATUS } from "../router.ts";
import { resolveCaller } from "./caller.ts";
import { readPersonByIdentity, readPersonByMemberId } from "./person-query.ts";
import { probeRowRefusal, refuseProbe } from "./probe-door.ts";
import { ACCESS_MEMBER, ACCESS_NO_ACCESS, ACCESS_FIRST_SIGN_IN, ROLE_MEMBER, ROLE_PARTNER } from "./constants.ts";
import { productName } from "../../settings/load.ts";

const UNAUTHENTICATED_MESSAGE = `sign in with Nexus to use ${productName()}`;

import type { Ctx } from "../router.ts";
/** What a person may do here, beside who they are (person-query.ts PersonRead). */
export type Person = import("./person-query.ts").PersonRead & { access: string };
export type PersonOfCaller = Person & { caller: import("./caller.ts").Caller };
export type MemberPerson = Person & {
  member: NonNullable<Person["member"]>;
  team: NonNullable<Person["team"]>;
  role: NonNullable<Person["role"]>;
};

export async function readPerson(ctx: Ctx): Promise<null | PersonOfCaller> {
  const caller = await resolveCaller(ctx);
  if (caller.probeMemberId) return readProbePerson(ctx, caller, caller.probeMemberId);
  if (!caller.userId) return null;
  if (!caller.inGroup) return { caller, member: null, team: null, role: null, access: ACCESS_NO_ACCESS };
  const { member, team, role } = await readPersonByIdentity(ctx.db, caller.userId);
  return { caller, member, team, role, access: member && role ? ACCESS_MEMBER : ACCESS_FIRST_SIGN_IN };
}

/** The probe door's person: one statement by member id, then the row conditions (probe-door.ts). */
async function readProbePerson(
  ctx: Ctx,
  caller: import("./caller.ts").Caller,
  memberId: string
): Promise<null | PersonOfCaller> {
  const { member, team, role } = await readPersonByMemberId(ctx.db, memberId);
  const refusal = probeRowRefusal(member);
  if (refusal) return refuseProbe(ctx.requestId, refusal);
  return { caller, member, team, role, access: role ? ACCESS_MEMBER : ACCESS_FIRST_SIGN_IN };
}

/** The member id of the caller, or null (no identity, no member row, or no access). Awaited by the stream route. */
export async function resolvePerson(ctx: Ctx) {
  const p = await readPerson(ctx);
  return p && p.access !== ACCESS_NO_ACCESS && p.member ? p.member.id : null;
}

function answer(ctx: Ctx, code: import("../router.ts").ErrorCode, message: string): null {
  ctx.json(ERROR_STATUS[code], { error: { code, message, field: null } });
  return null;
}

export async function requirePerson(ctx: Ctx): Promise<null | Person> {
  const p = await readPerson(ctx);
  if (!p) return answer(ctx, "unauthenticated", UNAUTHENTICATED_MESSAGE);
  return { member: p.member, team: p.team, role: p.role, access: p.access };
}

const inTeam = (p: Person): p is MemberPerson => !!p.member && !!p.team && !!p.role;

const passes = (held: Person["role"], needed: string) =>
  held === needed || (held === ROLE_PARTNER && needed === ROLE_MEMBER);

/** @param reason the 403 message for a holder of the wrong role (shown to the person as is) */
export async function requireRole(
  ctx: Ctx,
  role: "member" | "partner",
  reason: string = `only a ${role} can do this`
): Promise<null | MemberPerson> {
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
