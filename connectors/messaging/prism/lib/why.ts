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
  ["recipient_opted_out", "they asked not to be contacted"],
  ["send_outcome_unknown", "look at the conversation on LinkedIn before you write again"]
]);
