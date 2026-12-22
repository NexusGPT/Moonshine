/* The CRM read routes of the reworked screens (docs/CRM-MAP.md section 3). Reads only: no route writes to CRM.
   Every route needs a signed-in person (401 otherwise) and answers `mode`: always "real" (the page and server agreement, points 1-2);
   `available` says whether a live CRM can be asked now (a CRM call is wired), `reason` why not.

     GET  /api/v3/crm                    { mode, available, reason }
     POST /api/v3/crm/needs              { state: "open"|"all", q?, page? }      -> { mode, available, total, needs }
     GET  /api/v3/crm/need?id=           opportunity:<id>                          -> { mode, available, need }
     POST /api/v3/crm/people             { kind: "candidates"|"bench", q?, page? } -> { mode, available, total, people }
                                                 { kind: "soon"|"bench-soon", withinDays?, q?, page? }
                                                   -> { mode, available, total, people, withinDays, window: { from, to }, scanned, complete, undated }
     GET  /api/v3/crm/person?id=         candidate:<id> | resource:<id>            -> { mode, available, person }
     GET  /api/v3/crm/history?id=        candidate:<id> | resource:<id>            -> { mode, available, history }
     POST /api/v3/crm/clients            { q?, page? }                             -> { mode, available, total, clients }
     GET  /api/v3/crm/team               none                                      -> { mode, available, total, people, teams }
                                                   the members (CRM type 2), senior members (8) and directors (3), every page;
                                                   people [{ id, firstName, lastName, role, managerId, team, me }], teams
                                                   [{ id, partnerId, name, members }]: one team per director, members every
                                                   person whose chain of managers reaches them (adapters/crm/v3/team.mjs).
                                                   No email is sent. `me` is true on at most one person: the one whose
                                                   CRM email (trimmed, case ignored) is the email of the caller's
                                                   SESSION (resolveCaller), never one from the query or the body.

   Not available (200, no partial data): { mode, available: false, reason }
   - no CRM call wired in this server (whatever CRM_MODE says): "no CRM is connected", no call;
   - CRM did not answer or answered something unreadable ("CRM did not answer"); CRM does not hold the id
     ("CRM does not hold this record"); the firm's tool is not set up (its own message, which names the setting).
   400: a wrong body or id (`q` at most 200 characters, `page` a whole number from 1 to 1000; for "soon" and
   "bench-soon", `withinDays` a whole number from 1 to 365, default 60).
   Log lines name the route and the error code only: never a body, an email, a phone or a record text (rule 3). */

/** @import { Ctx } from "../../router.mjs" */
/** @import { Caller, CallerCtx } from "../../identity/caller.mjs" */
/** What the CRM routes read of a request: no response and no database, so a test can hand in just these. @typedef {Pick<Ctx, "readJson" | "fail" | "query" | "twin" | "requestId"> & Pick<CallerCtx, "req">} CrmCtx */
import { z } from "zod";
import { faultOf } from "../../db/database.mjs";
import { resolveCaller } from "../../identity/caller.mjs";
import { bodyOf } from "../_body.mjs";
import { crmMode, wiredCrmExecute } from "../../../../src/contracts/crm-connector.mjs";
import { CrmAdapterError } from "../../../../connectors/crm/sample/lib/errors.mjs";
import { MAX_PAGE, SOON_DAYS } from "../../../../src/contracts/crm-connector.mjs";
import {
  readNeeds,
  readNeed,
  readPeople,
  readPerson,
  readHistory,
  readClients,
  readTeam
} from "../../../../src/contracts/crm-connector.mjs";
import { needKey, personKey } from "../../../../src/contracts/crm-connector.mjs";

const MODE_REAL = "real";
export const CRM_LIMITS = Object.freeze({ qChars: 200, maxPage: MAX_PAGE });
const LOG = "[app:v3-crm]";
const BASE = "/api/v3/crm";
export const REASONS = Object.freeze({
  notWired: "no CRM is connected",
  failed: "The CRM did not answer",
  notFound: "The CRM does not hold this record"
});
/** A missing setting of the firm's tool client: its message names variables only, so the screen may show it. */
const NOT_SET_UP_RE = /^The firm's (CRM tool|Nexus) is not set up/;

/** The signed-in caller (resolveCaller's answer), else ctx.fail. */
async function caller(/** @type {CrmCtx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read the CRM");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}

const PAGE = `page is a whole number from 1 to ${CRM_LIMITS.maxPage}`;
const listFields = {
  q: z
    .string({ error: "q is a text" })
    .max(CRM_LIMITS.qChars, { error: `q is at most ${CRM_LIMITS.qChars} characters` })
    .nullish()
    .transform(q => q?.trim() || null),
  page: z
    .int({ error: PAGE })
    .min(1, { error: PAGE })
    .max(CRM_LIMITS.maxPage, { error: PAGE })
    .nullish()
    .transform(p => p ?? 1)
};
/**
 * @template {string} V
 * @param {string} field
 * @param {[V, ...V[]]} values
 */
const enumOf = (field, values) => z.enum(values, { error: `${field} is ${values.map(v => `"${v}"`).join(" or ")}` });
const choiceOf = (/** @type {string} */ field, /** @type {[string, ...string[]]} */ values) => ({
  [field]: enumOf(field, values)
});
/** The body of a list read: { state|kind, q, page }, a choice first when the read has one. */
const listBody = (/** @type {[] | [string, [string, ...string[]]]} */ ...choice) =>
  z.object({ ...(choice.length ? choiceOf(...choice) : {}), ...listFields }, { error: "the body is an object" });

const SOON = new Set(["soon", "bench-soon"]);
const WITHIN = `withinDays is a whole number from ${SOON_DAYS.min} to ${SOON_DAYS.max}`;
const withinOf = (/** @type {{ withinDays?: unknown }} */ b) => b.withinDays ?? SOON_DAYS.default;
/** The body of the people read: kind "candidates" and "bench" as before; "soon" and "bench-soon" add `withinDays`. */
export const peopleReadBodySchema = z
  .object(
    {
      kind: enumOf("kind", ["candidates", "bench", "soon", "bench-soon"]),
      ...listFields,
      withinDays: z.unknown().optional()
    },
    { error: "the body is an object" }
  )
  // withinDays counts only for the "soon" kinds
  .refine(
    b =>
      !SOON.has(b.kind) ||
      (Number.isInteger(withinOf(b)) && withinOf(b) >= SOON_DAYS.min && withinOf(b) <= SOON_DAYS.max),
    {
      error: WITHIN,
      path: ["withinDays"]
    }
  )
  .transform(({ withinDays, ...b }) => (SOON.has(b.kind) ? { ...b, withinDays: withinDays ?? SOON_DAYS.default } : b));
/** @typedef {z.infer<typeof peopleReadBodySchema>} PeopleReadBody */
export const needsReadBodySchema = listBody("state", ["open", "all"]);
export const clientsReadBodySchema = listBody();

/** The mode (always "real") and the CRM tool call, or the not-available answer. A CRM call is wired only in the firm's real-CRM
    start (CRM_MODE="real", src/contracts/crm-connector.mjs); any other start has none: available false, "no CRM is connected". */
function source() {
  const mode = MODE_REAL;
  const execute =
    crmMode() === "real"
      ? wiredCrmExecute()
      : null; /* only the firm's real-CRM start asks a live CRM: no call otherwise */
  if (!execute) return { mode, stop: { mode, available: false, reason: REASONS.notWired } };
  return { mode, deps: { execute, now: () => new Date() } };
}

/** Runs one read; a CRM failure is { available: false } with no data, an invalid id is a 400. */
async function guarded(
  /** @type {CrmCtx} */ ctx,
  /** @type {string} */ name,
  /** @type {string} */ mode,
  /** @type {() => Promise<object>} */ run
) {
  try {
    return { mode, available: true, ...(await run()) };
  } catch (e) {
    if (e instanceof CrmAdapterError && e.code === "invalid") ctx.fail("invalid", e.message, e.field ?? null);
    const code = e instanceof CrmAdapterError ? e.code : "internal";
    console.error(`${LOG} req=${ctx.requestId} ${name}: not available (${code})`);
    const reason =
      code === "not-found"
        ? REASONS.notFound
        : code === "unavailable" && NOT_SET_UP_RE.test(faultOf(e).message ?? "")
          ? faultOf(e).message
          : REASONS.failed;
    return { mode, available: false, reason };
  }
}

/** A data route: caller, request, mode; then the read (which also gets the caller).
    @template Req @param {string} method @param {string} sub @param {string} name
    @param {{ body: z.ZodType<Req>, request?: undefined, run: (deps: Parameters<typeof readNeeds>[0], req: Req, who: Caller) => Promise<object> }
      | { request: (ctx: CrmCtx) => Req, body?: undefined, run: (deps: Parameters<typeof readNeeds>[0], req: Req, who: Caller) => Promise<object> }} read */
function dataRoute(method, sub, name, read) {
  return {
    method,
    path: `${BASE}/${sub}`,
    handler: async (/** @type {CrmCtx} */ ctx) => {
      const who = await caller(ctx);
      const req = read.body ? await bodyOf(ctx, read.body) : read.request(ctx);
      const s = source();
      if (s.stop) return s.stop;
      return guarded(ctx, name, s.mode, () => read.run(s.deps, req, who));
    }
  };
}

/** The `id` of the query, checked by its id rule before any call (a wrong id is a 400 in every mode). */
const idOf = (/** @type {CrmCtx} */ ctx, /** @type {(id: string) => unknown} */ rule) => {
  const id = ctx.query?.get?.("id");
  if (typeof id !== "string" || !id.trim()) ctx.fail("invalid", "id is required", "id");
  try {
    rule(id.trim());
  } catch (e) {
    ctx.fail("invalid", e instanceof CrmAdapterError ? e.message : "id is not valid", "id");
  }
  return id.trim();
};

export const routes = [
  {
    method: "GET",
    path: BASE,
    handler: async (/** @type {CrmCtx} */ ctx) => {
      await caller(ctx);
      const s = source();
      return s.stop ?? { mode: s.mode, available: true, reason: null };
    }
  },
  dataRoute("POST", "needs", "needs", {
    body: needsReadBodySchema,
    run: async (deps, req) => readNeeds(deps, req)
  }),
  dataRoute("GET", "need", "need", {
    request: (/** @type {CrmCtx} */ ctx) => idOf(ctx, needKey),
    run: async (deps, id) => ({ need: await readNeed(deps, id) })
  }),
  dataRoute("POST", "people", "people", {
    body: peopleReadBodySchema,
    run: async (deps, req) => readPeople(deps, req)
  }),
  dataRoute("GET", "person", "person", {
    request: (/** @type {CrmCtx} */ ctx) => idOf(ctx, personKey),
    run: async (deps, id) => ({ person: await readPerson(deps, id) })
  }),
  dataRoute("GET", "history", "history", {
    request: (/** @type {CrmCtx} */ ctx) => idOf(ctx, personKey),
    run: async (deps, id) => ({ history: await readHistory(deps, id) })
  }),
  dataRoute("POST", "clients", "clients", {
    body: clientsReadBodySchema,
    run: async (deps, req) => readClients(deps, req)
  }),
  dataRoute("GET", "team", "team", {
    request: () => null,
    run: async (deps, _req, who) => readTeam(deps, { callerEmail: who.email ?? null })
  })
];
