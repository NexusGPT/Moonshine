// Moonshine contracts: the screen ids and the naming grammars (route, API, test id, check id, journey id).
import { z } from "zod";
import { constant } from "./base.mjs";

/** The 70 screens of the plan (contracts_spec.screen_reads), in the plan's order. */
export const SCREEN_IDS = constant([
  "need",
  "need-criteria",
  "needs",
  "need-page",
  "client",
  "people",
  "candidate",
  "people-board",
  "people-split",
  "people-views",
  "peek",
  "candidate-experience",
  "candidate-activity",
  "candidate-notes",
  "pipeline",
  "pipeline-list",
  "weekly-review",
  "candidate-crm",
  "home",
  "calibration",
  "calibration-results",
  "campaigns",
  "campaign",
  "campaign-new",
  "campaign-run",
  "review-queue",
  "compare",
  "connections",
  "connect-signin",
  "connections-team",
  "connection-history",
  "inbox",
  "inbox-mail",
  "candidate-conversation",
  "outreach",
  "outreach-send",
  "dash-a",
  "dash-a-drill",
  "dash-a-build",
  "dash-a-review",
  "pool",
  "pool-merge",
  "team",
  "teams",
  "member",
  "rules",
  "sequences",
  "sequence",
  "sequence-people",
  "followups",
  "settings",
  "settings-alerts",
  "onboarding",
  "signin",
  "palette",
  "shortcuts",
  "alerts",
  "feedback",
  "failures"
]);
export const screenIdSchema = z.enum(SCREEN_IDS);
/** The test twin's own screen (exists only with APP_TWIN=1; not a product screen, has no screen read). */
export const TWIN_SCREEN_ID = "test-sign-in";

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
export const ROUTE_RE = new RegExp(`^#/a/(${SLUG})$`);
export const SCREEN_API_RE = new RegExp(`^/api/screens/(${SLUG})$`);
export const ACTION_API_RE = new RegExp(`^/api/actions/(${SLUG})$`);
export const TEST_ID_RE = new RegExp(`^(${SLUG})-(${SLUG})$`);
export const CHECK_ID_RE = new RegExp(`^C-(${SLUG})-([1-9]\\d*)$`);
export const JOURNEY_ID_RE = /^J([1-9]\d*)#([1-9]\d*)$/;

/** `#/a/<screen id>` */
export const routeFor = (/** @type {string} */ screen) => `#/a/${screen}`;
/** `GET /api/screens/<screen id>` */
export const screenApiFor = (/** @type {string} */ screen) => `/api/screens/${screen}`;
/** `POST /api/actions/<verb>-<record>` */
export const actionApiFor = (/** @type {string} */ action) => `/api/actions/${action}`;
/** data-testid `<screen id>-<part>`; part is lower-case words joined by "-". */
export const testIdFor = (/** @type {string} */ screen, /** @type {string} */ part) => {
  if (!new RegExp(`^${SLUG}$`).test(part))
    throw new Error(`test id part "${part}" breaks the grammar <screen id>-<part>`);
  return `${screen}-${part}`;
};
export const STREAM_API = "/api/stream";
export const TWIN_API = constant({
  identities: "/api/test/identities",
  signIn: "/api/test/sign-in",
  reset: "/api/test/reset"
});
