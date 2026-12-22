import { productName } from "../../../settings/load.mjs";
/* The fixed rows of the palette: the Go to screens, the commands (Do), the no-result choices.
   Words and keys from the drawing (design boards, area system, palette). */

const go = (
  /** @type {string} */ label,
  /** @type {string} */ keys,
  /** @type {string} */ screen,
  /** @type {string} */ detail
) => ({ label, keys, detail, open: { screen, id: null } });

export const GO_TO = [
  go("Home", "G H", "home", "What waits for you today"),
  go("People", "G P", "people", `Everyone ${productName()} found for a need`),
  go("Inbox", "G I", "inbox", "Your conversations with candidates"),
  go("Dashboard", "G D", "dash-a", "Where the team stands this week"),
  go("Needs", "G N", "needs", "Every open client need"),
  go("Campaigns", "G C", "campaigns", "Searches that run every morning"),
  go("Pipeline", "G L", "pipeline", "From kept to the client's yes"),
  go("Outreach", "G O", "outreach", "Write and send, follow-ups due")
];

/** How many Go to and Do rows show when nothing is typed. */
export const IDLE_GO = 4;
export const IDLE_DO = 4;
/** How many rows per group a typed text returns. */
export const LIMITS = { people: 8, needs: 5, idlePeople: 3, idleNeeds: 3 };

/** The commands; `toReview` and `kept` are the caller's own needs' figures. */
/** @param {{ toReview: number, kept: number }} figures */
export function commands({ toReview, kept }) {
  return [
    go("New need", "C", "need", `Paste the client's text. ${productName()} reads the criteria.`),
    go(`Review ${toReview} people`, "Y N", "people", `Keep or skip the people ${productName()} found.`),
    go(`Contact the ${kept} kept people`, "", "outreach", `${productName()} drafts; you review and send.`),
    go("Calibrate the ranking", "", "calibration", `Tell ${productName()} what a good profile looks like.`),
    go("Keyboard shortcuts", "?", "shortcuts", "Every key of the screen you are on.")
  ];
}

export const NO_RESULT_LINE = "No result. Try one of these instead.";

/** @param {string} text */
export function noResultChoices(text) {
  return [
    go(`Start a LinkedIn search for “${text}”`, "mod Enter", "need", "A new need from these words."),
    go(`Filter the People table by “${text}”`, "/", "people", "Keeps the words as a filter."),
    go("Search CRM, the firm's base of candidates", "B", "review-queue", "Consultants and past candidates.")
  ];
}
