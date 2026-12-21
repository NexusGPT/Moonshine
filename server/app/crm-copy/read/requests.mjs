/* The requests of the read routes, checked: a wrong one throws Invalid(field, message) (the route answers 400 `invalid`, as routes/v3/crm.mjs `listRequest`). */

import { Invalid, wordsOf } from "./common.mjs";

// Same bounded identifiers as needKey and personKey in the CRM contract.
const NEED = /^opportunity:([A-Za-z0-9_-]{1,40})$/;
const PERSON = /^(candidate|resource):[A-Za-z0-9_-]{1,40}$/;
const isObject = b => b && typeof b === "object" && !Array.isArray(b);
const none = v => v === undefined || v === null;

function text(b, field, max) {
  if (none(b[field])) return null;
  if (typeof b[field] !== "string") throw new Invalid(field, `${field} is a text`);
  if (b[field].length > max) throw new Invalid(field, `${field} is at most ${max} characters`);
  return b[field].trim() || null;
}
function whole(b, field, min, max, dflt) {
  if (none(b[field])) return dflt;
  if (!Number.isInteger(b[field]) || b[field] < min || b[field] > max)
    throw new Invalid(field, `${field} is a whole number from ${min} to ${max}`);
  return b[field];
}
function choice(b, field, values, dflt) {
  if (none(b[field])) return dflt;
  if (!values.includes(b[field])) throw new Invalid(field, `${field} is ${values.map(v => `"${v}"`).join(", ")}`);
  return b[field];
}
function list(b, field, max, item) {
  if (none(b[field])) return [];
  if (!Array.isArray(b[field])) throw new Invalid(field, `${field} is a list`);
  if (b[field].length > max) throw new Invalid(field, `${field} holds at most ${max} items`);
  return b[field].map(v => item(v, field));
}
const textItem = max => (v, field) => {
  if (typeof v !== "string" || v.trim() === "" || v.length > max)
    throw new Invalid(field, `each item of ${field} is a text of 1 to ${max} characters`);
  return v.trim();
};
const intItem = (v, field) => {
  if (!Number.isInteger(v)) throw new Invalid(field, `each item of ${field} is a whole number`);
  return v;
};
const flag = (b, field) => {
  if (none(b[field])) return false;
  if (typeof b[field] !== "boolean") throw new Invalid(field, `${field} is true or false`);
  return b[field];
};

export const PEOPLE_SORTS = ["relevance", "updated", "name", "state", "experience", "town", "owner", "availability"];
export const PEOPLE_VIEWS = ["all", "consultants", "bench", "free60", "notcontacted"];
const FACETS = ["state", "skill", "town", "owner"];
const DESC_FIRST = new Set(["updated", "experience", "relevance"]);

/** The body of POST /people, checked and completed. */
export function parsePeople(body) {
  const b = body ?? {};
  if (!isObject(b)) throw new Invalid(null, "the body is an object");
  const q = text(b, "q", 200);
  const words = wordsOf(q);
  const sortAsked = choice(b, "sort", PEOPLE_SORTS, null);
  const sort =
    sortAsked === "relevance" && !words.length ? "updated" : (sortAsked ?? (words.length ? "relevance" : "updated"));
  return {
    q,
    words,
    view: choice(b, "view", PEOPLE_VIEWS, "all"),
    withinDays: whole(b, "withinDays", 1, 365, 60),
    kind: choice(b, "kind", ["candidate", "consultant"], null),
    states: list(b, "states", 20, intItem),
    skills: list(b, "skills", 10, textItem(60)),
    towns: list(b, "towns", 10, textItem(100)),
    owners: list(b, "owners", 10, textItem(40)),
    clients: list(b, "clients", 10, textItem(40)).map(c => c.replace(/^company:/, "")),
    ids: list(b, "ids", 200, textItem(60)),
    exceptIds: list(b, "exceptIds", 500, textItem(60)),
    minYears: whole(b, "minYears", 0, 100, null),
    maxYears: whole(b, "maxYears", 0, 100, null),
    removed: choice(b, "removed", ["with", "without", "only"], "with"),
    sort,
    dir: choice(b, "dir", ["asc", "desc"], DESC_FIRST.has(sort) ? "desc" : "asc"),
    offset: whole(b, "offset", 0, 1000000, 0),
    limit: whole(b, "limit", 0, 200, 50),
    facets: list(b, "facets", 4, (v, f) => {
      if (!FACETS.includes(v)) throw new Invalid(f, `each item of facets is one of ${FACETS.join(", ")}`);
      return v;
    }),
    facetQ: text(b, "facetQ", 60),
    counts: flag(b, "counts")
  };
}

export const CLIENT_SORTS = ["name", "lastContact", "openNeeds", "proposals", "relationship"];
const LEVELS = ["top", "strong", "average", "low", "none"];
/** The body of POST /clients. */
export function parseClients(body) {
  const b = body ?? {};
  if (!isObject(b)) throw new Invalid(null, "the body is an object");
  const q = text(b, "q", 200);
  const sort = choice(b, "sort", CLIENT_SORTS, "name");
  return {
    q,
    words: wordsOf(q),
    sort,
    dir: choice(b, "dir", ["asc", "desc"], sort === "name" || sort === "relationship" ? "asc" : "desc"),
    levels: list(b, "levels", 5, (v, f) => {
      if (!LEVELS.includes(v)) throw new Invalid(f, `each item of levels is one of ${LEVELS.join(", ")}`);
      return v;
    }),
    states: list(b, "states", 20, intItem),
    owners: list(b, "owners", 10, textItem(40)),
    withOpenNeeds: flag(b, "withOpenNeeds"),
    offset: whole(b, "offset", 0, 1000000, 0),
    limit: whole(b, "limit", 1, 200, 50)
  };
}

export const REQUEST_SORTS = ["received", "title", "client", "answerDue"];
/** The body of POST /requests (the open requests of every client): { q, words, open, client, exclude, sort, dir, offset, limit }; `client` and each item of
    `exclude` (at most 500 "opportunity:<id>") are CRM ids without their prefix. */
export function parseOpenRequests(body) {
  const b = body ?? {};
  if (!isObject(b)) throw new Invalid(null, "the body is an object");
  const q = text(b, "q", 200);
  let client = null;
  if (!none(b.client)) {
    const m = typeof b.client === "string" ? /^company:([0-9]{1,18})$/.exec(b.client) : null;
    if (!m) throw new Invalid("client", "client is company:<number>");
    client = m[1];
  }
  const sort = choice(b, "sort", REQUEST_SORTS, "received");
  const exclude = list(b, "exclude", 500, (v, f) => {
    const m = typeof v === "string" ? NEED.exec(v) : null;
    if (!m) throw new Invalid(f, "each item of exclude is opportunity:<CRM id>");
    return m[1];
  });
  return {
    q,
    words: wordsOf(q),
    client,
    sort,
    exclude,
    open: none(b.open) ? true : flag(b, "open"),
    dir: choice(b, "dir", ["asc", "desc"], sort === "received" ? "desc" : "asc"),
    offset: whole(b, "offset", 0, 1000000, 0),
    limit: whole(b, "limit", 1, 200, 50)
  };
}

/** ?id=opportunity:<id> of GET /request -> the CRM id; else Invalid("id"). */
export function parseRequestId(query) {
  const m = NEED.exec(query.get("id") ?? "");
  if (!m) throw new Invalid("id", "id is opportunity:<CRM id>");
  return m[1];
}

/** "candidate:12" | "resource:12" -> the id; else Invalid("id"). */
export function parsePersonId(raw) {
  if (typeof raw !== "string" || !PERSON.test(raw))
    throw new Invalid("id", "id is candidate:<CRM id> or resource:<CRM id>");
  return raw;
}
/** A client's id as the copy gives it: "company:" and the CRM's own id of the client (a number, or a word of letters, digits, "-", "_" and "."
    of at most 80 characters, starting with a letter or a digit, as the connectors give it). */
export const CLIENT_ID = /^company:([A-Za-z0-9][A-Za-z0-9._-]{0,79})$/;
/** ?id=company:<CRM id> or ?name=<text> -> { id } | { name } (the CRM id without its prefix). */
export function parseClientKey(query) {
  const id = query.get("id"),
    name = query.get("name");
  if (id !== null) {
    const m = CLIENT_ID.exec(id);
    if (!m) throw new Invalid("id", "id is company:<CRM id>");
    return { id: m[1] };
  }
  if (name !== null) {
    if (name.trim() === "" || name.length > 200) throw new Invalid("name", "name is a text of 1 to 200 characters");
    return { name: name.trim() };
  }
  throw new Invalid("id", "id is company:<CRM id>, or name is a text");
}
/** ?id= &offset= &limit= for the two paging routes of one client. */
export function parsePart(query, dflt) {
  const key = parseClientKey(new URLSearchParams({ id: query.get("id") ?? "" }));
  const n = (field, min, max, d) => {
    const v = query.get(field);
    if (v === null) return d;
    if (!/^\d{1,7}$/.test(v) || Number(v) < min || Number(v) > max)
      throw new Invalid(field, `${field} is a whole number from ${min} to ${max}`);
    return Number(v);
  };
  return { id: key.id, offset: n("offset", 0, 1000000, 0), limit: n("limit", 1, 200, dflt) };
}
