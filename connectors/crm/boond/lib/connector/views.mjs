/* The saved views of the CRM the People page offers as tabs (docs/connectors/crm.md, "The optional views"): views()
   answers each view's id and label, viewPeople(deps, { id, after }) one page of its people in the person shape of
   listPeople. Each view is a rule on the CRM's own fields, with today the firm's day (FIRM_TIME_ZONE):
     consultants    the resources (the CRM's word for the agency's consultants) in any state but Left (0) and Staff (6)
     bench          the consultants free today: state Bench (1), or state Mission (2) with a free day (realAvailability,
                    else availability) on or before today
     free-60        the consultants in state Mission whose free day is after today and at most today plus 60 days
     not-contacted  the candidates with no action (getCandidateActions) whose day is after today minus 90 days
   The view "in-need" of the sample (a positioning proposed or in interview on an open need) is not offered: a person's
   line holds no positioning, its step or its need's state (the detail read holds only a count of active positionings).
   Paging: `after` is the next page of the CRM's own list as text; a page holds the rows of that CRM page the rule
   keeps, so a page may hold fewer rows than MAX_ROWS, or none, with a next page still to read. */

/** @import { Deps, PersonLine } from "./reads.mjs" */
import { ConnectorError } from "../../../../../server/connectors/errors.mjs";
import { callCrm } from "../call.mjs";
import { MAX_ROWS, MAX_PAGE, RESOURCE_STATE_BENCH, RESOURCE_STATE_MISSION, FIRM_TIME_ZONE } from "../constants.mjs";
import { listOf, totalOf, isoDay } from "../v3/map-common.mjs";
import { toPersonLine } from "../v3/map-person.mjs";
import { pageOf, connectorError, toPerson, historyOf } from "./reads.mjs";

const RESOURCE_STATE_LEFT = 0;
const RESOURCE_STATE_STAFF = 6;
const FREE_WITHIN_DAYS = 60;
const NOT_CONTACTED_DAYS = 90;

/** "YYYY-MM-DD" of a moment in the firm's time zone. */
const firmDay = (/** @type {Date} */ d) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: FIRM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
/** The day `n` days after an ISO day. */
const plusDays = (/** @type {string} */ day, /** @type {number} */ n) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const isConsultant = (/** @type {PersonLine} */ line) =>
  line.state === null || (line.state.code !== RESOURCE_STATE_LEFT && line.state.code !== RESOURCE_STATE_STAFF);
const stateIs = (/** @type {PersonLine} */ line, /** @type {number} */ code) =>
  line.state !== null && line.state.code === code;
const freeDay = (/** @type {PersonLine} */ line) => isoDay(line.availability);

/** One view: the CRM list it reads (resources or candidates) and its rule on one person line.
    @typedef {{ id: string, label: string, kind: "resource" | "candidate",
      keep: (line: PersonLine, today: string, history: { at: string }[]) => boolean }} View */

/** Each view: the CRM list it reads (resources or candidates) and its rule on one person line.
    @type {View[]} */
const DEFS = [
  { id: "consultants", label: "Consultants", kind: "resource", keep: line => isConsultant(line) },
  {
    id: "bench",
    label: "On the bench",
    kind: "resource",
    keep: (line, today) =>
      stateIs(line, RESOURCE_STATE_BENCH) ||
      (stateIs(line, RESOURCE_STATE_MISSION) && freeDay(line) !== null && (freeDay(line) ?? "") <= today)
  },
  {
    id: "free-60",
    label: "Free within 60 days",
    kind: "resource",
    keep: (line, today) =>
      stateIs(line, RESOURCE_STATE_MISSION) &&
      freeDay(line) !== null &&
      (freeDay(line) ?? "") > today &&
      (freeDay(line) ?? "") <= plusDays(today, FREE_WITHIN_DAYS)
  },
  {
    id: "not-contacted",
    label: "Not contacted",
    kind: "candidate",
    keep: (line, today, history) => !history.some(h => h.at.slice(0, 10) > plusDays(today, -NOT_CONTACTED_DAYS))
  }
];
export const VIEWS = Object.freeze(DEFS.map(v => Object.freeze(v)));

/** @type {{ [kind: string]: string }} */
const SEARCH = { resource: "searchResources", candidate: "searchCandidates" };

export function views() {
  return VIEWS.map(({ id, label }) => ({ id, label }));
}

/** @param {Deps} deps @param {{ id?: string, after?: string }} [req] */
export async function viewPeople(deps, { id, after } = {}) {
  const view = VIEWS.find(v => v.id === id);
  if (!view) throw new ConnectorError("not-found", "no view with this id");
  try {
    const page = pageOf(after);
    const today = firmDay(typeof deps.now === "function" ? deps.now() : new Date());
    const a = await callCrm(deps, SEARCH[view.kind], { sort: "updateDate", order: "desc", page, maxResults: MAX_ROWS });
    const rows = listOf(a.data, "people");
    const lines = rows
      .slice(0, MAX_ROWS)
      .map(r => toPersonLine(r, view.kind, a.included))
      .filter(l => l.name);
    /** @type {ReturnType<typeof toPerson>[]} */
    const items = [];
    for (const line of lines) {
      const history =
        view.kind === "candidate" ? await historyOf(deps, "candidate", line.id.slice(line.id.indexOf(":") + 1)) : [];
      if (view.keep(line, today, history)) items.push(toPerson(line));
    }
    return { items, next: page * MAX_ROWS < totalOf(a.meta, rows) && page < MAX_PAGE ? String(page + 1) : null };
  } catch (e) {
    throw connectorError(e, deps.signal);
  }
}
