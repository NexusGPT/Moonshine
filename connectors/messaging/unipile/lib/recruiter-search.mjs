/* recruiterSearch — one people search on the member's OWN Recruiter seat; none → "No Recruiter seat
   on your account", never a colleague's seat (signed choice 10).
   Route: POST /api/v1/linkedin/search?account_id=&limit=&cursor=, JSON { api: "recruiter", category: "people", keywords }
   → 200 { object, items: SearchResult[], paging, cursor }. Items keep the vendor's ids; profiles are
   the linkedin-data lane's records, so this returns hits, not `person` rows. */

import { callUnipile } from "./client.mjs";
import { PAGE_SIZE } from "./constants.mjs";
import { UnipileAdapterError } from "./errors.mjs";
import { accountFor } from "./ownership.mjs";

/**
 * @param {{ memberId: string, accounts: object[], keywords: string, cursor?: string|null }} input
 * @returns {Promise<{ connectionId: string, hits: Array<{ providerId: string, name: string|null, headline: string|null }>, cursor: string|null }>}
 */
export async function recruiterSearch({ memberId, accounts, keywords, cursor = null } = {}, env = process.env) {
  const account = accountFor(memberId, accounts, "LinkedIn Recruiter");
  if (typeof keywords !== "string" || keywords.trim() === "")
    throw new UnipileAdapterError("invalid", "Search words are required");
  const answer = await callUnipile(
    "/api/v1/linkedin/search",
    {
      method: "POST",
      query: { account_id: account.unipileAccountId, limit: PAGE_SIZE, cursor: cursor ?? undefined },
      json: { api: "recruiter", category: "people", keywords },
      label: "a Recruiter search"
    },
    env
  );
  if (!Array.isArray(answer.items))
    throw new UnipileAdapterError("internal", "Unipile answered the search without a list");
  const hits = answer.items.map(h => ({
    providerId: String(h.id),
    name: typeof h.name === "string" ? h.name : null,
    headline: typeof h.headline === "string" ? h.headline : null
  }));
  return { connectionId: account.id, hits, cursor: typeof answer.cursor === "string" ? answer.cursor : null };
}
