/* The Unipile adapter: the one server module through which Moonshine talks to Unipile.
   Server-side only. It writes nothing to the database and nothing to disk; it returns data in
   the contract's shapes or throws UnipileAdapterError. Every send is gated (send-gate.ts).

   The core's connection record names the account the messaging service gave messagingAccountId (src/contracts/records.ts).
   Inside this adapter the same id is called unipileAccountId: ownAccounts (ownership.ts) reads the core's records and gives
   each its unipileAccountId. */

export { requestSignInLink } from "./hosted-link.ts";
export { readAccountStates } from "./accounts.ts";
export { listThreads, threadDraftSchema } from "./threads.ts";
export { listMessages } from "./messages.ts";
export { listEmails } from "./emails.ts";
export { recruiterSearch } from "./recruiter-search.ts";
export { sendMessage } from "./send-message.ts";
export { sendInvitation } from "./send-invitation.ts";
export { sendInMail } from "./send-inmail.ts";
export { sendEmail } from "./send-email.ts";
export { mapAccountState, STATE_MAP } from "./state-map.ts";
export { outboundSendCount } from "./client.ts";
export { configReport } from "./config.ts";
export { UnipileAdapterError } from "./errors.ts";
export { ALL_VARS, DSN_VAR, KEY_VAR, LIVE_SWITCH_VAR, NO_RECRUITER_SEAT } from "./constants.ts";
