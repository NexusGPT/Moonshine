/* Every constant of the Unipile adapter, once. */

/** The two settings, read from process.env at call time, never at boot. */
export const DSN_VAR = "APP_UNIPILE_DSN";
export const KEY_VAR = "APP_UNIPILE_API_KEY";
export const ALL_VARS = Object.freeze([DSN_VAR, KEY_VAR]);

/** The setting of the address of Unipile's API v2, and the address used without it. */
export const BASE_VAR = "APP_UNIPILE_BASE";
export const DEFAULT_BASE = "https://api.unipile.com/v2";

/** The live-send switch of the installation (plan choice 2). Off unless the value is exactly LIVE_SWITCH_ON.
    It is off unless the installation sets it. */
export const LIVE_SWITCH_VAR = "APP_LIVE_SENDS";
export const LIVE_SWITCH_ON = "on";

/** The auth header of every route (OpenAPI securitySchemes "Access-Token": apiKey in header X-API-KEY). */
export const KEY_HEADER = "X-API-KEY";

/** No answer within this time = `unavailable`. */
export const TIMEOUT_MS = 20000;
/** Items asked per page on a list route (query `limit`). */
export const PAGE_SIZE = 50;
/** The mails list route, read with GET only. Named here so a test outside the adapter can name
    the read without writing the route as text (the no-send guard scans for that text). */
export const MAILS_READ_ROUTE = "/api/v1/emails";
/** A hosted sign-in link lives this long; the vendor says "a few minutes to a few hours". */
export const LINK_MINUTES = 30;

export const LOG = "[app:unipile]";

/** Moonshine product → the Unipile provider offered on the hosted sign-in page. */
export const PRODUCT_PROVIDER = Object.freeze({
  "LinkedIn": "LINKEDIN",
  "LinkedIn Recruiter": "LINKEDIN",
  "Outlook": "OUTLOOK"
});

/** The four routes that send to a person. The client counts every request to one of them. */
export const SEND_ROUTES = Object.freeze([
  { method: "POST", re: /^\/api\/v1\/chats$/, what: "start a chat (message or InMail)" },
  { method: "POST", re: /^\/api\/v1\/chats\/[^/]+\/messages$/, what: "send a message in a chat" },
  { method: "POST", re: /^\/api\/v1\/users\/invite$/, what: "send an invitation" },
  { method: "POST", re: /^\/api\/v1\/emails$/, what: "send an email" }
]);

/** Exact refusal words of signed choice 10 and the brief. */
export const NO_RECRUITER_SEAT = "No Recruiter seat on your account";
