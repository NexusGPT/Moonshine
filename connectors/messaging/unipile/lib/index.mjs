/* The Unipile adapter: the one server module through which Moonshine talks to Unipile.
   Server-side only. It writes nothing to the database and nothing to disk; it returns data in
   the contract's shapes or throws UnipileAdapterError. Every send is gated (send-gate.mjs).

   The core's connection record names the account the messaging service gave messagingAccountId (src/contracts/records.mjs).
   Inside this adapter the same id is called unipileAccountId: ownAccounts (ownership.mjs) reads the core's records and gives
   each its unipileAccountId. */

export { requestSignInLink } from "./hosted-link.mjs";
export { readAccountStates } from "./accounts.mjs";
export { listThreads, threadDraftSchema } from "./threads.mjs";
export { listMessages } from "./messages.mjs";
export { listEmails } from "./emails.mjs";
export { recruiterSearch } from "./recruiter-search.mjs";
export { sendMessage } from "./send-message.mjs";
export { sendInvitation } from "./send-invitation.mjs";
export { sendInMail } from "./send-inmail.mjs";
export { sendEmail } from "./send-email.mjs";
export { mapAccountState, STATE_MAP } from "./state-map.mjs";
export { outboundSendCount } from "./client.mjs";
export { configReport } from "./config.mjs";
export { UnipileAdapterError } from "./errors.mjs";
export { ALL_VARS, DSN_VAR, KEY_VAR, LIVE_SWITCH_VAR, NO_RECRUITER_SEAT } from "./constants.mjs";
