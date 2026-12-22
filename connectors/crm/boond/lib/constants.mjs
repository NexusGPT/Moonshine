/* Fixed numbers and CRM codes of the real CRM adapter. */

/** Rows asked of CRM in one call: one page, never more. */
export const MAX_ROWS = 50;
/** Highest page a search may ask (a whole number from 1); the page size stays MAX_ROWS. */
export const MAX_PAGE = 1000;

/** CRM resource state "Bench" (codes.state.resource, id 1). */
export const RESOURCE_STATE_BENCH = 1;
/** CRM resource state "Mission" (codes.state.resource, id 2): a consultant on a project. */
export const RESOURCE_STATE_MISSION = 2;

/** "Free soon" (docs/CRM-MAP.md section 9): until a copy of CRM exists, the Mission consultants are read page by
    page, MAX_ROWS a call, SOON_MAX_CALLS calls at most. The window is withinDays days from today, 1 to 365, default 60. */
export const SOON_MAX_CALLS = 10;
export const SOON_DAYS = Object.freeze({ min: 1, max: 365, default: 60 });
/** The firm's time zone: "today" of the free-soon window is the day there. */
export const FIRM_TIME_ZONE = "Europe/Brussels";

/** CRM action types that count as an interview record (codes.action). Candidate: 1st, 2nd, 3rd Interview.
    Resource: no interview type exists; "Note" (4) is the assumption (README, "Assumptions"). */
export const INTERVIEW_ACTION_TYPES = { candidate: [12, 40, 45], resource: [4] };

/** The action type Moonshine writes for an interview record, per kind of CRM person. */
export const WRITE_ACTION_TYPE = { candidate: 12, resource: 4 };

/** A record id names its kind, so a resource and a candidate with the same CRM number never collide. */
/** @typedef {"candidate" | "resource"} Kind */
/** @type {readonly Kind[]} */
export const KINDS = ["candidate", "resource"];
