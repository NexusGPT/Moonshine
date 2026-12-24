/* Every constant of the connections part, once. */

import { DSN_VAR, KEY_VAR, STATE_MAP } from "../../../../connectors/messaging/unipile/lib/index.ts";

export { DSN_VAR, KEY_VAR };

/** Signs the address Unipile calls back (notify_url and the account-status webhook). Read at call time. */
export const NOTIFY_SECRET_VAR = "APP_UNIPILE_NOTIFY_SECRET";
/** The public address of Moonshine for the callback URL; when unset, the request's own host is used. */
export const PUBLIC_URL_VAR = "APP_PUBLIC_URL";
/** Every variable the sign-in needs, in the order the refusal names them. */
export const SIGN_IN_VARS = Object.freeze([DSN_VAR, KEY_VAR, NOTIFY_SECRET_VAR]);
/** The variables a read needs (a screen tells whether Unipile is configured). */
export const READ_VARS = Object.freeze([DSN_VAR, KEY_VAR]);

export const NOTIFY_PATH = "/api/connections/unipile-notify";
export const STATUS_PATH = "/api/connections/unipile-status";

/** Product → the drawn line key and label (docs/JOURNEYS.md J6.1). */
export const LINE_OF: Readonly<Record<string, { key: string; label: string; provider: string; page: string }>> =
  Object.freeze({
    "LinkedIn": { key: "linkedin", label: "LinkedIn", provider: "linkedin", page: "LinkedIn" },
    "LinkedIn Recruiter": { key: "recruiter", label: "LinkedIn Recruiter", provider: "linkedin", page: "LinkedIn" },
    "Outlook": { key: "outlook", label: "Outlook mail and calendar", provider: "microsoft", page: "Microsoft" }
  });
/** Sales Navigator is a product of the LinkedIn account, not a fourth account (signed choice 16). */
export const SALES_NAVIGATOR = Object.freeze({
  key: "sales-navigator",
  label: "Sales Navigator",
  partOf: "linkedin",
  product: "LinkedIn"
});
/** The order of the lines on "My accounts". */
export const LINE_ORDER = Object.freeze(["LinkedIn", "SN", "LinkedIn Recruiter", "Outlook"]);

/** A state that needs the owner of the account to sign in again. */
export const NEEDS_SIGN_IN: readonly string[] = Object.freeze(["stopped", "out of date"]);

/** History kept on the screen, in days (the drawing: "Moonshine keeps 90 days of history per account"). */
export const HISTORY_DAYS = 90;

/** The hourly test. A connection tested less than CLAIM_GAP_MINUTES ago is not claimed again. */
export const HOURLY_MS = 3_600_000;
export const CLAIM_GAP_MINUTES = 55;

/** The one read of each test, per product (docs/DATA-MAP.md connection-test). */
export const TEST_READS = Object.freeze({
  "LinkedIn": "own profile",
  "LinkedIn Recruiter": "1 Recruiter search",
  "Outlook": "5 newest mails"
});
/** Words of the one Recruiter search a test runs (invented, generic). */
export const TEST_SEARCH_WORDS = "manager";
/** Mails read by an Outlook test. */
export const TEST_MAILS = 5;
/** The Moonshine thread id given to the mail read of a test (the mails are read, never stored). */
export const TEST_THREAD_ID = "connection-test";

/** Unipile account-status word → connection state. Sign-in and sync words mean connected. */
export const STATUS_WORDS: Readonly<
  Record<string, "connected" | "not connected" | "stopped" | "out of date" | undefined>
> = Object.freeze({
  ...Object.fromEntries(STATE_MAP),
  CREATION_SUCCESS: "connected",
  RECONNECTED: "connected",
  SYNC_SUCCESS: "connected",
  DELETED: "not connected"
});

export const LOG = "[app:connections]";
