/* The five functions of the CRM contract (server/connectors/contracts/crm.mjs) on the seed's reads of this folder
   (../v3/*.mjs, ../call.mjs: one page of at most MAX_ROWS rows a call, the error mapping, log lines without a body).
   Each function takes deps { execute, now, signal } and answers the contract's shape; a failure is a ConnectorError
   with a word of server/connectors/errors.mjs.

   Paging: `after` is the next page's number as text ("2", "3", ...); `next` is null on the last page.
   Ids: a need is "opportunity:<CRM id>", a person "candidate:<CRM id>" or "resource:<CRM id>", a client
   "company:<CRM id>". Any other id is an id this CRM cannot hold: not-found, with no call.
   Mapping (CRM value -> contract field):
     need     title <- title (else reference) · client <- the company related (id, name) · state <- 0 Lead and 5 Open:
              "open", 1 GO: "won", 2 Lost: "lost", any other: "closed" · openedOn <- day of creationDate · owner <- name
              of the main manager · description <- description and criteria (getNeed only; null in a list)
     person   name <- first and last name · headline <- title · location <- town, country · skills <- skills and
              tools · email <- email1 (getPerson only: a list line never holds an e-mail) · positions <- the references
              of the technical data, a start or end kept only when it is a whole day · history <- the person's actions,
              newest first: at <- startDate, kind <- the action type's label, text <- text
     client   name, site <- website · own <- the company's state is Client (1), not Prospect or Former Client
   A person's civility, birth date or age is never read into an answer. */

/** @import { Execute } from "../call.mjs" */
import { ConnectorError, codeOf } from "../../../../../server/connectors/errors.mjs";
import { callCrm } from "../call.mjs";
import { MAX_ROWS, MAX_PAGE } from "../constants.mjs";
import { readNeeds, readNeed, readPerson } from "../v3/index.mjs";
import { ACTION_TYPE, OPPORTUNITY_STATE, CLIENT_COMPANY_STATE } from "../v3/codes.mjs";
import { listOf, totalOf, text, checked } from "../v3/map-common.mjs";
import { toPersonLine } from "../v3/map-person.mjs";

/** What a pace refusal or a missing setting of one call leaves behind. @typedef {{ rateLimited?: boolean, notSetUp?: boolean }} Signal */
/** What every read takes: the tool, the clock, the signal of the call. @typedef {{ execute: Execute, now: () => Date, signal?: Signal }} Deps */
/** @typedef {ReturnType<typeof import("../v3/map-need.mjs").toNeedLine>} NeedLine */
/** @typedef {ReturnType<typeof toPersonLine>} PersonLine */
/** A line of a person's history. @typedef {{ at: string | null, kind: string, text: string }} HistoryEntry */

const NEED_ID = /^opportunity:[A-Za-z0-9_-]{1,40}$/;
const PERSON_ID = /^(candidate|resource):([A-Za-z0-9_-]{1,40})$/;
/** @type {{ [code: number]: string }} */
const STATE = { 0: "open", 5: "open", 1: "won", 2: "lost" };
/** @type {{ [kind: string]: string }} */
const ACTIONS_OF = { candidate: "getCandidateActions", resource: "getResourceActions" };
const MAX_HISTORY = 50;

/** The page asked by `after`: 1 without it; a whole number 1 to MAX_PAGE as text, else invalid. */
/** @param {string | null | undefined} after */
export function pageOf(after) {
  if (after === undefined || after === null) return 1;
  if (!/^[1-9]\d{0,3}$/.test(String(after)) || Number(after) > MAX_PAGE)
    throw new ConnectorError("invalid", "after is the next of the page before");
  return Number(after);
}
const nextOf = (/** @type {number} */ page, /** @type {number} */ total) =>
  page * MAX_ROWS < total && page < MAX_PAGE ? String(page + 1) : null;

/** The contract's error of any failure of a read. deps.signal tells a pace refusal and a missing setting apart. */
/** @param {unknown} e @param {Signal} [signal] */
export function connectorError(e, signal = {}) {
  if (e instanceof ConnectorError) return e;
  if (signal.rateLimited) return new ConnectorError("rate-limited");
  if (signal.notSetUp) return new ConnectorError("not-connected");
  const code = codeOf(e);
  if (code === "not-found" || code === "invalid" || code === "refused") return new ConnectorError(code);
  return new ConnectorError("unavailable");
}

const day = (/** @type {unknown} */ v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
/** "YYYY-MM-DDThh:mm" from a CRM time ("2026-11-20T10:30:00+0100" or "2026-10-03 14:00:00"), a day at 00:00, else null. */
/** @param {unknown} v */
export function isoTimeOf(v) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(typeof v === "string" ? v : "");
  return m ? `${m[1]}T${m[2] ?? "00:00"}` : null;
}

/** @param {NeedLine} line @param {string | null} [description] */
function toNeed(line, description = null) {
  return {
    id: line.id,
    title: line.title ?? line.reference ?? line.id,
    client: line.client ? { id: line.client.id, name: line.client.name ?? "" } : null,
    state:
      line.state && Object.hasOwn(OPPORTUNITY_STATE, line.state.code) ? (STATE[line.state.code] ?? "closed") : "closed",
    openedOn: day(line.received),
    owner: line.manager?.name ?? null,
    description
  };
}

/** @param {Pick<PersonLine, "id" | "name" | "title" | "city" | "country" | "skills">} line @param {{ email?: string | null, positions?: { title: string, company: string | null, from: string | null, to: string | null }[], history?: HistoryEntry[] }} [more] */
export function toPerson(line, { email = null, positions = [], history = [] } = {}) {
  const location = [line.city, line.country].filter(Boolean).join(", ");
  return {
    id: line.id,
    name: line.name,
    headline: line.title ?? null,
    email,
    location: location || null,
    skills: line.skills,
    positions,
    history
  };
}

/** @param {Deps} deps @param {{ state?: string, after?: string }} [req] */
export async function listNeeds(deps, { state = "open", after } = {}) {
  try {
    const page = pageOf(after);
    const { total, needs } = await readNeeds(deps, { state: state === "all" ? "all" : "open", q: null, page });
    return { items: needs.map(n => toNeed(n)), next: nextOf(page, total) };
  } catch (e) {
    throw connectorError(e, deps.signal);
  }
}

/** @param {Deps} deps @param {{ id?: string }} [req] */
export async function getNeed(deps, { id = "" } = {}) {
  if (!NEED_ID.test(String(id ?? ""))) throw new ConnectorError("not-found");
  try {
    const need = await readNeed(deps, id);
    return toNeed(need, need.text ?? null);
  } catch (e) {
    throw connectorError(e, deps.signal);
  }
}

/** @param {Deps} deps @param {{ query?: string, after?: string }} [req] */
export async function listPeople(deps, { query, after } = {}) {
  try {
    const page = pageOf(after);
    const q = text(query);
    const a = await callCrm(deps, "searchCandidates", {
      sort: "updateDate",
      order: "desc",
      page,
      maxResults: MAX_ROWS,
      ...(q ? { keywords: q, keywordsType: "fullName" } : {})
    });
    const rows = listOf(a.data, "people");
    const items = rows
      .slice(0, MAX_ROWS)
      .map(r => toPersonLine(r, "candidate", a.included))
      .filter(l => l.name)
      .map(l => toPerson(l));
    return { items, next: nextOf(page, totalOf(a.meta, rows)) };
  } catch (e) {
    throw connectorError(e, deps.signal);
  }
}

/** The history of one person, newest first, at most 50 lines. */
/** @param {Deps} deps @param {string} kind @param {string} crmId */
export async function historyOf(deps, kind, crmId) {
  const a = await callCrm(deps, ACTIONS_OF[kind], { id: crmId });
  return listOf(a.data, "history")
    .map(raw => {
      const r = checked(raw, "action").attributes;
      return {
        at: isoTimeOf(r.startDate) ?? isoTimeOf(r.creationDate),
        kind: ACTION_TYPE[kind][Number(r.typeOf)] ?? "Other",
        text: text(r.text) ?? ""
      };
    })
    .filter(/** @param {HistoryEntry} h @returns {h is HistoryEntry & { at: string }} */ h => !!h.at)
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, MAX_HISTORY);
}

/** @param {Deps} deps @param {{ id?: string }} [req] */
export async function getPerson(deps, { id = "" } = {}) {
  const m = PERSON_ID.exec(String(id ?? ""));
  if (!m) throw new ConnectorError("not-found");
  try {
    const p = await readPerson(deps, id);
    if (!p.name) throw new ConnectorError("not-found");
    const positions = p.positions.map(x => ({
      title: x.title ?? "",
      company: x.company ?? null,
      from: day(x.from),
      to: day(x.to)
    }));
    return toPerson(p, { email: p.email ?? null, positions, history: await historyOf(deps, m[1], m[2]) });
  } catch (e) {
    throw connectorError(e, deps.signal);
  }
}

/** @param {Deps} deps @param {{ after?: string }} [req] */
export async function listClients(deps, { after } = {}) {
  try {
    const page = pageOf(after);
    const a = await callCrm(deps, "searchCompanies", {
      sort: "creationDate",
      order: "desc",
      page,
      maxResults: MAX_ROWS
    });
    const rows = listOf(a.data, "clients");
    const items = rows
      .slice(0, MAX_ROWS)
      .map(raw => {
        const row = checked(raw, "company");
        const c = row.attributes;
        return {
          id: `company:${row.id}`,
          name: text(c.name),
          site: text(c.website),
          own: Number(c.state) === CLIENT_COMPANY_STATE
        };
      })
      .filter(c => c.name);
    return { items, next: nextOf(page, totalOf(a.meta, rows)) };
  } catch (e) {
    throw connectorError(e, deps.signal);
  }
}
