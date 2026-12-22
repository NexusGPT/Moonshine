/* readAccountStates — the current state of each of the member's own accounts.
   Route: GET /api/v1/accounts/{id} (AccountsController_getAccountById), one call per
   distinct Unipile account id. 404 = Unipile holds no such account = "not connected".
   A row without a Unipile account id is "not connected" with no request. */

import { Account } from "./answers.mjs";
import { callUnipile } from "./client.mjs";
import { UnipileAdapterError } from "./errors.mjs";
import { ownAccounts } from "./ownership.mjs";
import { mapAccountState } from "./state-map.mjs";

/**
 * @param {{ memberId: string, accounts: object[] }} input
 * @returns {Promise<Array<{ connectionId: string, product: string, state: string, vendorStatus: string|null, reason: string|null }>>}
 */
export async function readAccountStates({ memberId, accounts }, env = process.env) {
  const own = ownAccounts(memberId, accounts);
  /** @type {Map<string, import("./answers.mjs").AccountRead | null>} */
  const fetched = new Map();
  for (const row of own) {
    if (!row.unipileAccountId || fetched.has(row.unipileAccountId)) continue;
    try {
      const answer = await callUnipile(
        `/api/v1/accounts/${encodeURIComponent(row.unipileAccountId)}`,
        { label: `the state of your ${row.product} account` },
        env
      );
      const account = Account.parse(answer);
      if (account.id !== row.unipileAccountId) {
        throw new UnipileAdapterError(
          "internal",
          `Unipile answered the state of your ${row.product} account with another account`
        );
      }
      fetched.set(row.unipileAccountId, account);
    } catch (err) {
      if (err instanceof UnipileAdapterError && err.vendorStatus === 404) fetched.set(row.unipileAccountId, null);
      else throw err;
    }
  }
  return own.map(row => {
    const mapped = row.unipileAccountId
      ? mapAccountState(fetched.get(row.unipileAccountId), row.product)
      : { state: "not connected", vendorStatus: null, reason: "Never signed in" };
    return { connectionId: row.id, product: row.product, ...mapped };
  });
}
