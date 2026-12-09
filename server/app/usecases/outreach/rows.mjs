/* Small mappers shared by the outreach use cases (rows of row_to_json keep snake_case keys). */

export const personFacts = (r) => ({
  id: r.id ?? r.person_id,
  firstName: r.first_name,
  lastName: r.last_name,
  name: `${r.first_name} ${r.last_name}`.trim(),
  headline: r.headline ?? null,
  city: r.location?.city ?? null,
  country: r.location?.country ?? null,
  sample: r.sample ?? r.p_sample,
});

/** The caller's LinkedIn line as the screens show it ("from your LinkedIn"). */
export const accountOf = (a) => (a ? { connectionId: a.connectionId, product: a.product, state: a.state, from: "from your LinkedIn" } : null);

/** Why a send cannot leave from this line, or null when it can. */
export function accountProblem(account, say) {
  if (!account) return say.connectFirst;
  if (account.state !== "connected") return say.expired;
  return null;
}
