/* The requests of the read routes, checked: a wrong one throws Invalid(field, message) (the route answers 400 `invalid`, as the list reads of routes/v3/crm.ts). */

import { z } from "zod";
import { Invalid, parseWith, wordsOf } from "./common.ts";

/** The number a CRM gives a record, as every key of the copy holds it: digits in one CRM, letters too in another. The same bounded
    identifiers as needKey and personKey in the CRM contract; a screen keeps its own in public/app/ui/copy-ids.ts. */
export const CRM_ID = "[A-Za-z0-9_-]{1,40}";
const NEED = new RegExp(`^opportunity:(${CRM_ID})$`);
export const PERSON = new RegExp(`^(candidate|resource):${CRM_ID}$`);
export const CLIENT = new RegExp(`^company:(${CRM_ID})$`);
/* The fields of a request, as zod schemas: none (undefined or null) is the field's default. */
const text = (field: string, max: number) =>
  z
    .string({ error: `${field} is a text` })
    .max(max, { error: `${field} is at most ${max} characters` })
    .transform(t => t.trim() || null)
    .nullish()
    .transform(t => t ?? null);
const whole = <D extends number | null>(field: string, min: number, max: number, dflt: D) => {
  const error = `${field} is a whole number from ${min} to ${max}`;
  return z
    .int({ error })
    .min(min, { error })
    .max(max, { error })
    .nullish()
    .transform(v => v ?? dflt);
};
const choice = <V extends string>(field: string, values: readonly V[]) =>
  z
    .enum(values, { error: `${field} is ${values.map(v => `"${v}"`).join(", ")}` })
    .nullish()
    .transform(v => v ?? null);
const flag = (field: string, dflt: boolean = false) =>
  z
    .boolean({ error: `${field} is true or false` })
    .nullish()
    .transform(v => v ?? dflt);
const list = <I extends z.ZodType>(field: string, max: number, item: I) =>
  z
    .array(item, { error: `${field} is a list` })
    .max(max, { error: `${field} holds at most ${max} items` })
    .nullish()
    .transform(v => v ?? []);
const textItem = (field: string, max: number) => {
  const error = `each item of ${field} is a text of 1 to ${max} characters`;
  return z
    .string({ error })
    .refine(v => v.trim() !== "", { error })
    .max(max, { error })
    .transform(v => v.trim());
};
const intItem = (field: string) => z.int({ error: `each item of ${field} is a whole number` });
const oneOf = <V extends string>(field: string, values: readonly V[]) =>
  z.enum(values, { error: `each item of ${field} is one of ${values.join(", ")}` });
/** A body: none is {}; anything else but an object is refused. Its fields keep the order they are checked in. */
const bodyWith = <T extends import("zod").ZodRawShape>(shape: T) =>
  z.preprocess(b => b ?? {}, z.object(shape, { error: "the body is an object" }));

export const PEOPLE_SORTS: (
  | "relevance"
  | "updated"
  | "name"
  | "state"
  | "experience"
  | "town"
  | "owner"
  | "availability"
)[] = ["relevance", "updated", "name", "state", "experience", "town", "owner", "availability"];
export const PEOPLE_VIEWS: ("all" | "consultants" | "bench" | "free60" | "notcontacted")[] = [
  "all",
  "consultants",
  "bench",
  "free60",
  "notcontacted"
];
const FACETS: ("state" | "skill" | "town" | "owner")[] = ["state", "skill", "town", "owner"];
const SOURCES: ("crm" | "file")[] = ["crm", "file"];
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
  sources: list("sources", 2, oneOf("sources", SOURCES)),
  minYears: whole("minYears", 0, 100, null),
  maxYears: whole("maxYears", 0, 100, null),
  removed: choice("removed", ["with", "without", "only"]).transform(v => v ?? "without"),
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
export type PeopleBody = z.infer<typeof peopleBodySchema>;
/** The body of POST /people, checked and completed (Invalid on a fault). */
export const parsePeople = (body: unknown) => parseWith(peopleBodySchema, body);

/** The body of POST /marks: the people whose marks are asked. */
export const marksBodySchema = bodyWith({ ids: list("ids", 500, textItem("ids", 60)) });

export const CLIENT_SORTS: ("name" | "lastContact" | "openNeeds" | "proposals" | "relationship")[] = [
  "name",
  "lastContact",
  "openNeeds",
  "proposals",
  "relationship"
];
const LEVELS: import("./relationship.ts").Level[] = ["top", "strong", "average", "low", "none"];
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
export type ClientsBody = z.infer<typeof clientsBodySchema>;
/** The body of POST /clients (Invalid on a fault). */
export const parseClients = (body: unknown) => parseWith(clientsBodySchema, body);

export const REQUEST_SORTS: ("received" | "title" | "client" | "answerDue")[] = [
  "received",
  "title",
  "client",
  "answerDue"
];
/** The body of POST /requests (the open requests of every client): `client` and each item of `exclude` (at most 500
    "opportunity:<id>") are CRM ids without their prefix. */
export const openRequestsBodySchema = bodyWith({
  q: text("q", 200),
  client: z
    .string({ error: "client is company:<CRM id>" })
    .regex(CLIENT, { error: "client is company:<CRM id>" })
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
export type OpenRequestsBody = z.infer<typeof openRequestsBodySchema>;
/** The body of POST /requests (Invalid on a fault). */
export const parseOpenRequests = (body: unknown) => parseWith(openRequestsBodySchema, body);

/** ?id=opportunity:<id> of GET /request -> the CRM id; else Invalid("id"). */
export function parseRequestId(query: URLSearchParams) {
  const m = NEED.exec(query.get("id") ?? "");
  if (!m) throw new Invalid("id", "id is opportunity:<CRM id>");
  return m[1];
}

/** "candidate:12" | "resource:12" -> the id; else Invalid("id"). */
export function parsePersonId(raw: unknown) {
  if (typeof raw !== "string" || !PERSON.test(raw))
    throw new Invalid("id", "id is candidate:<CRM id> or resource:<CRM id>");
  return raw;
}
/** A client's id as the copy gives it: "company:" and the CRM's own id of the client (a number, or a word of letters, digits, "-", "_" and "."
    of at most 80 characters, starting with a letter or a digit, as the connectors give it). */
export const CLIENT_ID = /^company:([A-Za-z0-9][A-Za-z0-9._-]{0,79})$/;
/** ?id=company:<CRM id> or ?name=<text> -> { id } | { name } (the CRM id without its prefix). */
export type ClientKey = { id: string; name?: undefined } | { name: string; id?: undefined };
export function parseClientKey(query: URLSearchParams): ClientKey {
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
export function parsePart(query: URLSearchParams, dflt: number) {
  const key = parseClientKey(new URLSearchParams({ id: query.get("id") ?? "" }));
  const n = (field: string, min: number, max: number, d: number) => {
    const v = query.get(field);
    if (v === null) return d;
    if (!/^\d{1,7}$/.test(v) || Number(v) < min || Number(v) > max)
      throw new Invalid(field, `${field} is a whole number from ${min} to ${max}`);
    return Number(v);
  };
  if (key.id === undefined) throw new Invalid("id", "id is company:<CRM id>");
  return { id: key.id, offset: n("offset", 0, 1000000, 0), limit: n("limit", 1, 200, dflt) };
}
