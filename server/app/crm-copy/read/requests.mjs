/* The requests of the read routes, checked: a wrong one throws Invalid(field, message) (the route answers 400 `invalid`, as the list reads of routes/v3/crm.mjs). */

import { z } from "zod";
import { Invalid, parseWith, wordsOf } from "./common.mjs";

// Same bounded identifiers as needKey and personKey in the CRM contract.
const NEED = /^opportunity:([A-Za-z0-9_-]{1,40})$/;
const PERSON = /^(candidate|resource):[A-Za-z0-9_-]{1,40}$/;
/* The fields of a request, as zod schemas: none (undefined or null) is the field's default. */
/** @param {string} field @param {number} max */
const text = (field, max) =>
  z
    .string({ error: `${field} is a text` })
    .max(max, { error: `${field} is at most ${max} characters` })
    .transform(t => t.trim() || null)
    .nullish()
    .transform(t => t ?? null);
/** @template {number | null} D @param {string} field @param {number} min @param {number} max @param {D} dflt */
const whole = (field, min, max, dflt) => {
  const error = `${field} is a whole number from ${min} to ${max}`;
  return z
    .int({ error })
    .min(min, { error })
    .max(max, { error })
    .nullish()
    .transform(v => v ?? dflt);
};
/** @template {string} V @param {string} field @param {readonly V[]} values */
const choice = (field, values) =>
  z
    .enum(values, { error: `${field} is ${values.map(v => `"${v}"`).join(", ")}` })
    .nullish()
    .transform(v => v ?? null);
/** @param {string} field @param {boolean} [dflt] */
const flag = (field, dflt = false) =>
  z
    .boolean({ error: `${field} is true or false` })
    .nullish()
    .transform(v => v ?? dflt);
/** @template {z.ZodType} I @param {string} field @param {number} max @param {I} item */
const list = (field, max, item) =>
  z
    .array(item, { error: `${field} is a list` })
    .max(max, { error: `${field} holds at most ${max} items` })
    .nullish()
    .transform(v => v ?? []);
/** @param {string} field @param {number} max */
const textItem = (field, max) => {
  const error = `each item of ${field} is a text of 1 to ${max} characters`;
  return z
    .string({ error })
    .refine(v => v.trim() !== "", { error })
    .max(max, { error })
    .transform(v => v.trim());
};
/** @param {string} field */
const intItem = field => z.int({ error: `each item of ${field} is a whole number` });
/** @template {string} V @param {string} field @param {readonly V[]} values */
const oneOf = (field, values) => z.enum(values, { error: `each item of ${field} is one of ${values.join(", ")}` });
/** A body: none is {}; anything else but an object is refused. Its fields keep the order they are checked in. */
/** @template {import("zod").ZodRawShape} T @param {T} shape */
const bodyWith = shape => z.preprocess(b => b ?? {}, z.object(shape, { error: "the body is an object" }));

/** @type {("relevance" | "updated" | "name" | "state" | "experience" | "town" | "owner" | "availability")[]} */
export const PEOPLE_SORTS = ["relevance", "updated", "name", "state", "experience", "town", "owner", "availability"];
/** @type {("all" | "consultants" | "bench" | "free60" | "notcontacted")[]} */
export const PEOPLE_VIEWS = ["all", "consultants", "bench", "free60", "notcontacted"];
/** @type {("state" | "skill" | "town" | "owner")[]} */
const FACETS = ["state", "skill", "town", "owner"];
const DESC_FIRST = new Set(["updated", "experience", "relevance"]);

/** The body of POST /people: the search, its filters, its order and its page. */
export const peopleBodySchema = bodyWith({
  q: text("q", 200),
  sort: choice("sort", PEOPLE_SORTS),
  view: choice("view", PEOPLE_VIEWS).transform(v => v ?? "all"),
  withinDays: whole("withinDays", 1, 365, 60),
  kind: choice("kind", ["candidate", "consultant"]),
  states: list("states", 20, intItem("states")),
  skills: list("skills", 10, textItem("skills", 60)),
  towns: list("towns", 10, textItem("towns", 100)),
  owners: list("owners", 10, textItem("owners", 40)),
  clients: list("clients", 10, textItem("clients", 40)),
  ids: list("ids", 200, textItem("ids", 60)),
  exceptIds: list("exceptIds", 500, textItem("exceptIds", 60)),
  minYears: whole("minYears", 0, 100, null),
  maxYears: whole("maxYears", 0, 100, null),
  removed: choice("removed", ["with", "without", "only"]).transform(v => v ?? "with"),
  dir: choice("dir", ["asc", "desc"]),
  offset: whole("offset", 0, 1000000, 0),
  limit: whole("limit", 0, 200, 50),
  facets: list("facets", 4, oneOf("facets", FACETS)),
  facetQ: text("facetQ", 60),
  counts: flag("counts")
}).transform(b => {
  const words = wordsOf(b.q);
  const sort =
    b.sort === "relevance" && !words.length ? "updated" : (b.sort ?? (words.length ? "relevance" : "updated"));
  return {
    ...b,
    words,
    clients: b.clients.map(c => c.replace(/^company:/, "")),
    sort,
    dir: b.dir ?? (DESC_FIRST.has(sort) ? "desc" : "asc")
  };
});
/** @typedef {z.infer<typeof peopleBodySchema>} PeopleBody */
/** The body of POST /people, checked and completed (Invalid on a fault). @param {unknown} body */
export const parsePeople = body => parseWith(peopleBodySchema, body);

/** @type {("name" | "lastContact" | "openNeeds" | "proposals" | "relationship")[]} */
export const CLIENT_SORTS = ["name", "lastContact", "openNeeds", "proposals", "relationship"];
/** @type {import("./relationship.mjs").Level[]} */
const LEVELS = ["top", "strong", "average", "low", "none"];
/** The body of POST /clients. */
export const clientsBodySchema = bodyWith({
  q: text("q", 200),
  sort: choice("sort", CLIENT_SORTS).transform(v => v ?? "name"),
  dir: choice("dir", ["asc", "desc"]),
  levels: list("levels", 5, oneOf("levels", LEVELS)),
  states: list("states", 20, intItem("states")),
  owners: list("owners", 10, textItem("owners", 40)),
  withOpenNeeds: flag("withOpenNeeds"),
  offset: whole("offset", 0, 1000000, 0),
  limit: whole("limit", 1, 200, 50)
}).transform(b => ({
  ...b,
  words: wordsOf(b.q),
  dir: b.dir ?? (b.sort === "name" || b.sort === "relationship" ? "asc" : "desc")
}));
/** @typedef {z.infer<typeof clientsBodySchema>} ClientsBody */
/** The body of POST /clients (Invalid on a fault). @param {unknown} body */
export const parseClients = body => parseWith(clientsBodySchema, body);

/** @type {("received" | "title" | "client" | "answerDue")[]} */
export const REQUEST_SORTS = ["received", "title", "client", "answerDue"];
/** The body of POST /requests (the open requests of every client): `client` and each item of `exclude` (at most 500
    "opportunity:<id>") are CRM ids without their prefix. */
export const openRequestsBodySchema = bodyWith({
  q: text("q", 200),
  client: z
    .string({ error: "client is company:<number>" })
    .regex(/^company:[0-9]{1,18}$/, { error: "client is company:<number>" })
    .transform(c => c.slice("company:".length))
    .nullish()
    .transform(c => c ?? null),
  sort: choice("sort", REQUEST_SORTS).transform(v => v ?? "received"),
  exclude: list(
    "exclude",
    500,
    z
      .string({ error: "each item of exclude is opportunity:<CRM id>" })
      .regex(NEED, { error: "each item of exclude is opportunity:<CRM id>" })
      .transform(v => v.slice("opportunity:".length))
  ),
  open: flag("open", true),
  dir: choice("dir", ["asc", "desc"]),
  offset: whole("offset", 0, 1000000, 0),
  limit: whole("limit", 1, 200, 50)
}).transform(b => ({ ...b, words: wordsOf(b.q), dir: b.dir ?? (b.sort === "received" ? "desc" : "asc") }));
/** @typedef {z.infer<typeof openRequestsBodySchema>} OpenRequestsBody */
/** The body of POST /requests (Invalid on a fault). @param {unknown} body */
export const parseOpenRequests = body => parseWith(openRequestsBodySchema, body);

/** ?id=opportunity:<id> of GET /request -> the CRM id; else Invalid("id"). @param {URLSearchParams} query */
export function parseRequestId(query) {
  const m = NEED.exec(query.get("id") ?? "");
  if (!m) throw new Invalid("id", "id is opportunity:<CRM id>");
  return m[1];
}

/** "candidate:12" | "resource:12" -> the id; else Invalid("id"). @param {unknown} raw */
export function parsePersonId(raw) {
  if (typeof raw !== "string" || !PERSON.test(raw))
    throw new Invalid("id", "id is candidate:<CRM id> or resource:<CRM id>");
  return raw;
}
/** A client's id as the copy gives it: "company:" and the CRM's own id of the client (a number, or a word of letters, digits, "-", "_" and "."
    of at most 80 characters, starting with a letter or a digit, as the connectors give it). */
export const CLIENT_ID = /^company:([A-Za-z0-9][A-Za-z0-9._-]{0,79})$/;
/** ?id=company:<CRM id> or ?name=<text> -> { id } | { name } (the CRM id without its prefix).
    @typedef {{ id: string, name?: undefined } | { name: string, id?: undefined }} ClientKey
    @param {URLSearchParams} query @returns {ClientKey} */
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
/** ?id= &offset= &limit= for the two paging routes of one client. @param {URLSearchParams} query @param {number} dflt */
export function parsePart(query, dflt) {
  const key = parseClientKey(new URLSearchParams({ id: query.get("id") ?? "" }));
  /** @param {string} field @param {number} min @param {number} max @param {number} d */
  const n = (field, min, max, d) => {
    const v = query.get(field);
    if (v === null) return d;
    if (!/^\d{1,7}$/.test(v) || Number(v) < min || Number(v) > max)
      throw new Invalid(field, `${field} is a whole number from ${min} to ${max}`);
    return Number(v);
  };
  if (key.id === undefined) throw new Invalid("id", "id is company:<CRM id>");
  return { id: key.id, offset: n("offset", 0, 1000000, 0), limit: n("limit", 1, 200, dflt) };
}
