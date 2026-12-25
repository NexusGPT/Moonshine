/* Screen read `signin` (Sign in, J17.1). It answers for EVERY caller, never 401 or 403:
   - no identity       -> access "signed out", next null (the page shows "Sign in with Nexus")
   - outside the group -> access "no access", the email Nexus gave, next null (no statement)
   - in the group      -> ONE statement: the caller (CTE me) and their open onboarding steps.
     A member row with a membership in force = member, else first sign-in. next = "onboarding" while a step is
     open (a missing step row counts as open) or Moonshine holds no member row yet; else "home".
   Out: signinPayloadSchema. */

import type { Database, Rows } from "../../db/database.ts";
import { ME_CTE, accessOf } from "./me.ts";

/** The first sign-in steps (onboarding_step.step, 1 to 3). */
const ONBOARDING_STEPS = 3;

const SIGNIN_SQL = `${ME_CTE}
select me.id as member_id, me.name, me.team_id,
       (select count(*)::int from onboarding_step s where s.member_id = me.id and s.status <> 'open') as finished_steps
  from me`;

export const signedOut = () => ({
  access: "signed out",
  name: null,
  email: null,
  next: null,
  openSteps: ONBOARDING_STEPS
});

export const noAccess = (email: string | null) => ({
  access: "no access",
  name: null,
  email,
  next: null,
  openSteps: ONBOARDING_STEPS
});

export async function readSignin(db: Database, caller: { userId: string | null; email: string | null }) {
  const { rows }: Rows<{ memberId: string | null; teamId: string | null; name: string; finishedSteps: number }> =
    await db.query(SIGNIN_SQL, [caller.userId]);
  const row = rows[0] ?? null;
  const openSteps = ONBOARDING_STEPS - Math.min(row?.finishedSteps ?? 0, ONBOARDING_STEPS);
  return {
    access: accessOf(row),
    name: row?.name ?? null,
    email: caller.email,
    next: !row || openSteps > 0 ? "onboarding" : "home",
    openSteps
  };
}
