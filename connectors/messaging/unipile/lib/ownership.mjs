/* Signed choice 10: a call for a member uses only that member's own accounts; a colleague's seat
   is never used. Every function takes the member id and the account rows the caller read from
   the database; each row is parsed with the contract's connection schema, and a row of
   another member is refused before any request. */

import { connectionSchema } from "../../../../src/contracts/index.mjs";
import { accountIdOfOldName } from "../../../../src/contracts/records.mjs";
import { NO_RECRUITER_SEAT } from "./constants.mjs";
import { UnipileAdapterError } from "./errors.mjs";
import { productName } from "../../../../server/settings/load.mjs";

/** @param {string} memberId */
function requireMember(memberId) {
  if (typeof memberId !== "string" || memberId.trim() === "")
    throw new UnipileAdapterError("invalid", "A member id is required");
  return memberId;
}

/** The rows, parsed; any row of another member refuses the whole call. @param {string} memberId @param {object[]} accounts */
export function ownAccounts(memberId, accounts) {
  requireMember(memberId);
  if (!Array.isArray(accounts)) throw new UnipileAdapterError("invalid", "The member's account rows are required");
  return accounts.map(row => {
    const parsed = connectionSchema.safeParse(accountIdOfOldName(row));
    if (!parsed.success)
      throw new UnipileAdapterError(
        "invalid",
        `An account row is not a connection: ${parsed.error.issues[0]?.message ?? "bad shape"}`
      );
    if (parsed.data.memberId !== memberId) {
      throw new UnipileAdapterError(
        "forbidden",
        `This account belongs to another member; ${productName()} uses only your own accounts`
      );
    }
    /* the core names the account id messagingAccountId; this adapter calls it unipileAccountId */
    return { ...parsed.data, unipileAccountId: parsed.data.messagingAccountId };
  });
}

/** The member's connected account of `product` that Unipile knows (has an account id).
    @param {string} memberId @param {object[]} accounts @param {string} product */
export function accountFor(memberId, accounts, product) {
  const own = ownAccounts(memberId, accounts).filter(a => a.product === product && a.unipileAccountId);
  if (own.length === 0) {
    if (product === "LinkedIn Recruiter") throw new UnipileAdapterError("refused", NO_RECRUITER_SEAT);
    throw new UnipileAdapterError("refused", `No ${product} account is connected on your account`);
  }
  return own[0];
}

/** The member's own account with this connection id.
    @param {string} memberId @param {object[]} accounts @param {string} connectionId */
export function accountById(memberId, accounts, connectionId) {
  const own = ownAccounts(memberId, accounts);
  const hit = own.find(a => a.id === connectionId);
  if (!hit) throw new UnipileAdapterError("forbidden", "This account is not one of your accounts");
  if (!hit.unipileAccountId) throw new UnipileAdapterError("refused", `Your ${hit.product} account is not connected`);
  return hit;
}
