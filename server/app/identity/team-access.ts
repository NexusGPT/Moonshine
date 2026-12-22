/* Who may come in: the part of the identity behind the team actions of the hardening.
   The doors are the team actions (routes/team/member.ts through routes/team/_action.ts):
     add-member with an e-mail   -> its answer carries once: { code, days }, the invitation's one-time code, in that
                                    answer only (kept hashed; identity/invitations.ts). The same e-mail added again by
                                    the same team answers a new code; the old one dies.
     withdraw-invitation         -> the code no longer works (usecases/team/withdraw-invitation.ts).
     remove-member               -> the member row is closed in the action's transaction; after the commit, endAccount
                                    below asks the sign-in connector to end the account's sessions at once and delete the
                                    account (usecases/team/remove-member.ts). The answer carries ended: <sessions>.
   A recruiter: 403 by the action's role check; a team lead of another team: 403 (usecases/team/scope.ts). */

import { signInInUse } from "./signin.ts";

/** The sign-in connector's endAccount, when the connector in use offers one (the local sign-in): { ended }. */
export async function endAccount(accountId: string) {
  const c = signInInUse()?.connector;
  if (!c || typeof c.endAccount !== "function") return { ended: 0 };
  const r = await c.endAccount({ accountId });
  return { ended: r?.ended ?? 0 };
}
