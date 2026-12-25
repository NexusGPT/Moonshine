/* The Unipile adapter: the one server module through which Moonshine talks to Unipile.
   Server-side only. It writes nothing to the database and nothing to disk; it returns data in
   the contract's shapes or throws UnipileAdapterError. It sends nothing: the connector (../index.ts) does, behind server/connectors/live-sends.ts.

   The core's connection record names the account the messaging service gave messagingAccountId (src/contracts/records.ts).
   Inside this adapter the same id is called unipileAccountId: ownAccounts (ownership.ts) reads the core's records and gives
   each its unipileAccountId. */

export { requestSignInLink } from "./hosted-link.ts";
export { readAccountStates } from "./accounts.ts";
export { listEmails } from "./emails.ts";
export { recruiterSearch } from "./recruiter-search.ts";
export { mapAccountState, STATE_MAP } from "./state-map.ts";
export { outboundSendCount } from "./client.ts";
export { configReport } from "./config.ts";
export { UnipileAdapterError } from "./errors.ts";
export { ALL_VARS, DSN_VAR, KEY_VAR, LIVE_SWITCH_VAR, NO_RECRUITER_SEAT } from "./constants.ts";
