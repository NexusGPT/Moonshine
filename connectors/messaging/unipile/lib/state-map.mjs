/* Unipile account state → the contract's connection state (CONNECTION_STATES).
   Source: GET /api/v1/accounts/{id}, `sources[].status` (AccountSourceServiceStatus:
   OK, STOPPED, ERROR, CREDENTIALS, PERMISSIONS, CONNECTING) and, for LinkedIn,
   `connection_params.im.premiumFeatures` (recruiter, sales_navigator, premium).
   The worst source wins. The mapping is the lane's reading (handoff, questions_for_owner). */

/** Vendor status → Moonshine state, worst first.
    @type {readonly (readonly [string, 'connected'|'stopped'|'out of date'])[]} */
export const STATE_MAP = Object.freeze([
  ["CREDENTIALS", "stopped"],
  ["PERMISSIONS", "stopped"],
  ["ERROR", "out of date"],
  ["STOPPED", "out of date"],
  ["CONNECTING", "out of date"],
  ["OK", "connected"]
]);

/**
 * @param {import("./answers.mjs").AccountRead|null|undefined} account  the Unipile account object, or null when Unipile answered 404
 * @param {'LinkedIn'|'LinkedIn Recruiter'|'Outlook'} product
 * @returns {{ state: 'connected'|'not connected'|'stopped'|'out of date', vendorStatus: string|null, reason: string|null }}
 */
export function mapAccountState(account, product) {
  if (!account) return { state: "not connected", vendorStatus: null, reason: "Unipile holds no account with this id" };
  if (product === "LinkedIn Recruiter") {
    const features = account.connection_params?.im?.premiumFeatures;
    if (!features || !features.includes("recruiter")) {
      return { state: "not connected", vendorStatus: null, reason: "No Recruiter seat found on this LinkedIn account" };
    }
  }
  const statuses = (account.sources ?? []).map(s => s.status).filter(s => s !== undefined);
  if (statuses.length === 0)
    return { state: "out of date", vendorStatus: null, reason: "Unipile reports no running source for this account" };
  for (const [vendor, state] of STATE_MAP) {
    if (statuses.includes(vendor))
      return { state, vendorStatus: vendor, reason: state === "connected" ? null : `Unipile reports ${vendor}` };
  }
  const unknown = statuses.find(s => !STATE_MAP.some(([v]) => v === s));
  return {
    state: "out of date",
    vendorStatus: unknown ?? null,
    reason: `Unipile reports an unknown status ${unknown}`
  };
}
