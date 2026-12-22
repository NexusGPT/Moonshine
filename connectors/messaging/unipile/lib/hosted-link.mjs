/* requestSignInLink — one hosted sign-in link for one member and one product.
   Route: POST /api/v1/hosted/accounts/link (HostedController_requestLink), JSON body
   { type: "create"|"reconnect", providers: [<provider>], api_url, expiresOn, name,
     reconnect_account?, notify_url?, success_redirect_url?, failure_redirect_url? }.
   Answer 200 { object, url }. `name` carries the member id; Unipile sends it back on notify_url.
   The link is returned to the caller only; it never enters a log line or an error. */

import { callUnipile } from "./client.mjs";
import { baseUrl, requireEnv } from "./config.mjs";
import { DSN_VAR, LINK_MINUTES, PRODUCT_PROVIDER } from "./constants.mjs";
import { UnipileAdapterError } from "./errors.mjs";
import { accountById, ownAccounts } from "./ownership.mjs";

/**
 * @param {{ memberId: string, accounts: object[], product: 'LinkedIn'|'LinkedIn Recruiter'|'Outlook',
 *   reconnectConnectionId?: string|null, notifyUrl?: string|null, successUrl?: string|null, failureUrl?: string|null, now?: Date }} input
 * @returns {Promise<{ url: string, expiresAt: string, product: string, kind: 'create'|'reconnect' }>}
 */
export async function requestSignInLink(input, env = process.env) {
  const {
    memberId,
    accounts,
    product,
    reconnectConnectionId = null,
    notifyUrl = null,
    successUrl = null,
    failureUrl = null,
    now = new Date()
  } = input ?? {};
  const provider = Object.hasOwn(PRODUCT_PROVIDER, product) ? PRODUCT_PROVIDER[product] : null;
  if (!provider)
    throw new UnipileAdapterError(
      "invalid",
      `Unknown product "${product}"; known: ${Object.keys(PRODUCT_PROVIDER).join(", ")}`
    );
  ownAccounts(memberId, accounts ?? []);
  const reconnect = reconnectConnectionId ? accountById(memberId, accounts, reconnectConnectionId) : null;
  if (reconnect && reconnect.product !== product) {
    throw new UnipileAdapterError("invalid", `The account to sign in again is ${reconnect.product}, not ${product}`);
  }

  const expiresAt = new Date(now.getTime() + LINK_MINUTES * 60000).toISOString();
  /** @type {"create" | "reconnect"} */
  const kind = reconnect ? "reconnect" : "create";
  const body = {
    type: kind,
    providers: [provider],
    api_url: baseUrl(requireEnv(DSN_VAR, env)),
    expiresOn: expiresAt,
    name: memberId,
    ...(reconnect ? { reconnect_account: reconnect.unipileAccountId } : {}),
    ...(notifyUrl ? { notify_url: notifyUrl } : {}),
    ...(successUrl ? { success_redirect_url: successUrl } : {}),
    ...(failureUrl ? { failure_redirect_url: failureUrl } : {})
  };
  const answer = await callUnipile(
    "/api/v1/hosted/accounts/link",
    { method: "POST", json: body, label: `the ${product} sign-in link` },
    env
  );
  if (typeof answer.url !== "string" || !/^https?:\/\//.test(answer.url)) {
    throw new UnipileAdapterError("internal", `Unipile answered the ${product} sign-in link without a url`);
  }
  return { url: answer.url, expiresAt, product, kind };
}
