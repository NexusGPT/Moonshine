/* The Unipile adapter: the one server module through which Moonshine talks to Unipile.
   Server-side only. It writes nothing to the database and nothing to disk; it returns data in
   the contract's shapes or throws UnipileAdapterError. Every send is gated (send-gate.mjs).

   The core's connection record names the account the messaging service gave messagingAccountId (src/contracts/records.mjs).
   Inside this adapter the same id is called unipileAccountId: every function below receives the core's records through
   fromCore, which gives each record that carries messagingAccountId its unipileAccountId too (a record that already has
   one keeps it). */

import { requestSignInLink as signInLink } from "./hosted-link.mjs";
import { readAccountStates as accountStates } from "./accounts.mjs";
import { listThreads as threads } from "./threads.mjs";
import { listMessages as messages } from "./messages.mjs";
import { listEmails as emails } from "./emails.mjs";
import { recruiterSearch as search } from "./recruiter-search.mjs";
import { sendMessage as message } from "./send-message.mjs";
import { sendInvitation as invitation } from "./send-invitation.mjs";
import { sendInMail as inmail } from "./send-inmail.mjs";
import { sendEmail as email } from "./send-email.mjs";

/** A core record (or a list or an object holding records) with the adapter's own name of the account id beside the core's. */
export function fromCore(v, depth = 0) {
  if (depth > 4 || v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(x => fromCore(x, depth + 1));
  if (Object.getPrototypeOf(v) !== Object.prototype) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = fromCore(x, depth + 1);
  if (Object.hasOwn(v, "messagingAccountId") && !Object.hasOwn(v, "unipileAccountId"))
    out.unipileAccountId = v.messagingAccountId;
  return out;
}
const core =
  fn =>
  (...args) =>
    fn(...args.map(a => fromCore(a)));

export const requestSignInLink = core(signInLink);
export const readAccountStates = core(accountStates);
export const listThreads = core(threads);
export const listMessages = core(messages);
export const listEmails = core(emails);
export const recruiterSearch = core(search);
export const sendMessage = core(message);
export const sendInvitation = core(invitation);
export const sendInMail = core(inmail);
export const sendEmail = core(email);
export { mapAccountState, STATE_MAP } from "./state-map.mjs";
export { threadDraftSchema } from "./threads.mjs";
export { outboundSendCount } from "./client.mjs";
export { configReport } from "./config.mjs";
export { UnipileAdapterError } from "./errors.mjs";
export { ALL_VARS, DSN_VAR, KEY_VAR, LIVE_SWITCH_VAR, NO_RECRUITER_SEAT } from "./constants.mjs";
