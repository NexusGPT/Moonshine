/* Why the messaging service holds, fails or refuses a send, by its own code -> words for the member who sent it: what
   happened and what to do. A code it adds later has no words here: the caller says it with the code. */
export const WHY = new Map([
  ["account_paused", "your LinkedIn account is paused at the messaging service: resume it there"],
  ["account_needs_reconnect", "your LinkedIn account is signed out: sign in again on Connections"],
  ["account_disconnected", "your LinkedIn account was removed at the messaging service: sign in again on Connections"],
  ["send_limit_reached", "your LinkedIn account reached its limit for now: it goes by itself later"],
  ["linkedin_rate_limited", "LinkedIn limits your account for now: it goes by itself later"],
  ["linkedin_unavailable", "LinkedIn cannot be reached for now: it goes by itself later"],
  ["recipient_not_connected", "they are not a connection of your LinkedIn account"],
  ["recipient_unreachable", "LinkedIn does not let your account write to them"],
  ["invitation_pending", "an invitation to them already waits"],
  ["recipient_opted_out", "they asked not to be contacted"],
  ["send_outcome_unknown", "look at the conversation on LinkedIn before you write again"],
  ["recipient_already_connected", "they are a connection of your LinkedIn account already: write a message instead"],
  ["send_backlog_full", "too many messages already wait on this LinkedIn account: try again once some have gone"],
  [
    "unauthorized",
    "the messaging service refused the key: it is wrong or revoked, and an administrator types a new one on Connections"
  ],
  ["account_disabled", "the team is switched off at the messaging service: ask the service to open it again"],
  [
    "account_limit_reached",
    "the team has as many LinkedIn accounts at the messaging service as it may: remove one there first"
  ],
  [
    "connect_unavailable",
    "signing in to LinkedIn does not work at the messaging service right now: try again in a few minutes"
  ],
  ["not_found", "the messaging service does not have this any more"],
  /* why a person was taken out of a campaign */
  ["campaign_stopped", "the campaign was stopped at the messaging service"],
  ["removed", "taken out of the campaign"],
  ["messaged_directly", "someone of the team wrote to them directly"],
  ["in_another_campaign", "they are in another campaign of the team"],
  ["cancelled", "their next step was cancelled at the messaging service"],
  ["role_closed", "the role was closed at the messaging service"]
]);

/** What a refusal of the service says: its code's words; a request it could not take, its own reason, or the field at fault. */
export const saysOf = (code: string, { message, param }: { message: string | null; param: string | null }) =>
  code !== "invalid_request"
    ? WHY.get(code)
    : param
      ? `the messaging service refused this request: its field ${param} is missing or wrong`
      : `the messaging service refused this${message ? `: ${message}` : " request"}`;
/** A send it answered as not going. */
export const notSent = (status: unknown, code: string | undefined) =>
  `Not sent: ${WHY.get(code ?? "") ?? `the messaging service answered ${status}${code ? ` (${code})` : ""}`}`;
