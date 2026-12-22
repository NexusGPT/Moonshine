/* Who may take a team decision on a person (signed choice 11: "The partner leads. Each member decides
   on their own people; the partner can decide for all"). CONTRACT.md leaves this rule to this lane.
   In: the caller (requirePerson object) and the person's owner member { id, name }.
   Out: { allowed: true } or { allowed: false, reason } with the reason in words a person reads. */

import { ROLE_PARTNER } from "../../identity/index.mjs";

/** @param {import("../types.ts").Me} me @param {{ id: string, name: string }} owner
    @returns {{ allowed: true } | { allowed: false, reason: string }} */
export function decideRight(me, owner) {
  if (me.role === ROLE_PARTNER) return { allowed: true };
  if (owner.id === me.member.id) return { allowed: true };
  return {
    allowed: false,
    reason: `Only ${owner.name}, who follows this person, or a partner can decide for the team.`
  };
}
