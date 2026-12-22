/* A search run: every page of the people-search connector of the settings (server/app/found/people-connector.mjs) for one search
   (its searchCriteria() from the criteria when it has one, else its search()),
   up to the run's maximum. One request reads at most RUN_PAGES pages of search() and answers the people of these pages; the next request
   (the open screen, or the tick route when the screen is closed) goes on from the next page the connector named.

   POST /api/v3/people-search/run    { criteria, exclude?, runId?, max? }  start a run (no runId) or go on with it (a higher max raises it)
        200 { runId, progress: { taken, total, done, pages, found, max }, status, people: [people of THIS request], from, source, ranked, error?,
              at, waiting?, retryAt? }   at: when the run was last written (a screen that got no answer knows from it when the run moved)
   GET  /api/v3/people-search/run/:id?from=N&count=M   the run's progress and its people from place N (a screen that comes back)
   GET  /api/v3/people-search/runs/:id   the earlier runs of the same search, newest first
   POST /api/v3/people-search/run/stop { runId }   the next page is dropped; the people that arrived stay
   POST /api/v3/people-search/count   { criteria } -> { total, ranked }: the connector's total of the first page
   POST /api/v3/people-search/tick    goes on with the caller's running runs, RUN_PAGES pages each, at most TICK_RUNS runs
   One request advances a run at a time (its lease, LEASE_SECONDS): a continue or a tick that finds the run leased answers it as it
   stands and asks nothing (a continue's higher max waits for its next ask).
   POST /api/v3/people-search/person  { runId, id | ids } -> { people, cost }: the connector's getProfile() of people of the run
   POST /api/v3/people-search/contact { runId, id } -> { contact: { email, phone, askedAt }, paid }: "Get contact details" of one person of
        the run, the connector's contact() (refused with none): paid once and kept by connector and person id (contactOnce), so a second
        press, by anyone, asks nothing; what was not found is null, and kept too.
   GET  /api/v3/people-search/person/cost -> { action: "profile", amount, unit, label }: the connector's cost() of one profile, in its own
        unit word (amount and unit null when the connector has no cost()). No call of search() or getProfile().

   The run document: app_state key RUN_PREFIX + runId (a key starting "@" never reaches the screens' state, state.mjs), value
   { v: 3, source, userId, startedAt, at, criteria, query, exclude, next, status: running|done|stopped|failed, taken, total, found, max,
   pages, docs, ids, error, idle, budgetStop?, reason?, by?, notSearched?, filtered?, leftOutBy?, waits?, retryAt? }. Each page is asked
   with the key "page-<runId>-<pages read>" (RUN_PARTS key): the same until that page is read, so a page whose answer was lost, or
   whose search was still running when its reading failed, is asked again with the same key and paid once. A page that waits keeps its
   size (pageSize) for its retries, so the same key always goes with the same body; it is let go once the page is read. by "criteria": the run started on a connector with
   searchCriteria() and reads its pages through it (searchPageOf), from the criteria; otherwise through search() and the query.
   next is what the connector named: a page number or its own cursor text, kept here, so a run goes on after a restart and each run
   on its own chain. Each page is asked with exclude, the ids the run holds or was given to leave out, and size, the room left (the
   contract's RUN_PARTS), so a connector can pay for no one the run already has and for no more than it still takes.
   notSearched is the first page's, filtered the sum of the pages', leftOutBy the pages' lines added up by label (addLeftOut); each is
   answered (filtered and leftOutBy in progress) when the connector gave it.
   A search call that keeps nobody new adds 1 to idle; at callBudget(max) the run ends (budget { calls, used }, budgetStop and
   reason in each answer). A page with nobody is not the end: the run ends where the connector names no next page, or at its budget.
   A page the connector answers busy keeps the run running (waits, retryAt; waiting in the answer): no page is asked again before
   retryAt (the error's retryAfter, else WAIT.busyMs), and the RUN_WAITS-th busy in a row fails the run in plain words.
   The people are in documents RUN_PREFIX + runId + ".p<k>" of at most DOC_MAX characters each.
   A page that fails keeps what arrived: status "failed" with the plain sentence of its error word (failOf); never the connector's message.
   No route of this file reads a setting of an outside service. Who may call: a signed-in person of the app's group; a run is its owner's. */

/** @import { Ctx } from "../../router.mjs" */
/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Caller } from "../../identity/caller.mjs" */
/** @import { Criteria, CriteriaPage } from "../../../connectors/contracts/people-search.mjs" */
/** @import { Door as PeopleDoor } from "../../found/people-connector.mjs" */
/** One run's document, as it is saved (the header names its fields). @typedef {{ v?: number, kind?: string, source?: string,
    userId?: string | null, startedAt?: string, at?: string | null, criteria: Criteria, query?: ReturnType<typeof queryOf>,
    exclude?: string[], next?: number | string | null, status: string, taken: number, total: number | null, found: number | null,
    max: number, pages?: number, docs?: { k: number, n: number }[], ids?: string[], error?: string | null, ranked?: boolean,
    by?: string, keywordsCut?: ReturnType<typeof keywordsCutOf>, lease?: string, waits?: number, retryAt?: string, pageSize?: number,
    idle?: number, budgetStop?: boolean, reason?: string, outOfCredits?: boolean, storeMisses?: number,
    notSearched?: CriteriaPage["notSearched"], filtered?: number, leftOutBy?: CriteriaPage["leftOutBy"] }} Run */
/** One person as the people search answers it (personOf); a person read from a raw record always has its id. @typedef {ReturnType<typeof personOf> & { id: string }} Person */
import { randomUUID } from "node:crypto";
import { resolveCaller } from "../../identity/caller.mjs";
import { bodyOf } from "../_body.mjs";
import { faultOf } from "../../db/database.mjs";
import * as bodies from "./_people-search-bodies.mjs";
export { RUN_MAX_LIMIT, PERSON_IDS_MAX } from "./_people-search-bodies.mjs";
import { criteriaOf, keywordsCutOf, recordUsage, logSafe, ask, connectorOf } from "./people-search.mjs";
import {
  queryOf,
  isEmpty,
  hasCriteria,
  personOf,
  failOf,
  costOf,
  OUT_OF_CREDITS,
  byCriteria,
  searchPageOf,
  addLeftOut
} from "../../found/people-connector.mjs";
import {
  afterPage,
  afterFull,
  missOf,
  budgetOf
} from "../../found/hooks.mjs"; /* found-store: the permanent store, after each write of today */

export const RUN_PREFIX = "@server/people-run.";
import { productName } from "../../../settings/load.mjs";
export const RUN_PAGES = 5;
export const TICK_RUNS = 5;
/** The most people one run takes when the request names no max (docs/CONSTANTS.md row 18). */
export const RUN_MAX_DEFAULT = 100;
export { OUT_OF_CREDITS };
export const COUNT_UNKNOWN = "The count is not asked: on this people search a count would be a paid search.";
/** The person route's answer to contact: true (it reads no e-mail and no phone, whatever the connector), and the contact route's refusal on
    a connector with no contact(). */
export const NO_CONTACT = "This people search reads no e-mail and no phone: only the full profile is read.";
export const PLACE_ONLY = "No job title, skill, keyword or company: these people are not ranked.";
/** The largest people document, in characters of JSON (under the 1 MB limit of a state document, with room to spare). */
export const DOC_MAX = 900000;
const ID_RE = /^[a-z0-9-]{8,64}$/;
const LOG = "[app:v3-people-run]";

/* The full-record store of person-full.mjs (it imports these names from here). */
export const ASK_WAIT_MS = 20000;
export const CLAIM_STALE_SECONDS = 180;
export const ASK_PREFIX = "@server/people.ask.";
export const STORE_PREFIX = "@server/people-full.";
const RECORD_FIELDS = [
  "id",
  "handle",
  "url",
  "first_name",
  "last_name",
  "headline",
  "summary",
  "full_positions",
  "education",
  "skills",
  "languages",
  "geo"
];
export const isRecord = (/** @type {{ [key: string]: unknown } | null | undefined} */ r) =>
  !!r &&
  typeof r === "object" &&
  !Array.isArray(r) &&
  RECORD_FIELDS.some(k => {
    const v = r[k];
    return v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length);
  });

/* ---- the claim: one holder at a time for a paid read or a click, across requests and server processes (one row of app_state) ---- */
export const CLAIM_SQL =
  "insert into app_state (key, value) values ($1, jsonb_build_object('holder', $2::text, 'at', now())) on conflict (key) do nothing returning 1";
export const TAKE_SQL = `update app_state set value = jsonb_build_object('holder', $2::text, 'at', now()) where key = $1 and (value->>'at')::timestamptz < now() - interval '${CLAIM_STALE_SECONDS} seconds' returning 1`;
export const UNCLAIM_SQL = "delete from app_state where key = $1 and value->>'holder' = $2";
const gotRow = (/** @type {{ rows?: unknown } | null | undefined} */ r) =>
  !!(r && Array.isArray(r.rows) && r.rows.length);
export async function claim(/** @type {Database} */ db, /** @type {string} */ key, /** @type {string} */ holder) {
  if (gotRow(await db.query(CLAIM_SQL, [key, holder]))) return true;
  return gotRow(await db.query(TAKE_SQL, [key, holder]));
}
export const unclaim = (/** @type {Database} */ db, /** @type {string} */ key, /** @type {string} */ holder) =>
  db.query(UNCLAIM_SQL, [key, holder]);
/** The waits of a busy claim (tests shorten them). */
export const WAIT = { askMs: ASK_WAIT_MS, pollMs: 200, busyMs: 10000 };
const sleep = (/** @type {number} */ ms) => new Promise(ok => setTimeout(ok, ms));

/* ---- pay once: a full profile read through the door is kept, by connector and person id, and never paid again ---- */
/** The kept profile of one person of one connector: STORE_PREFIX + "<connector>:<id>" (person-full.mjs keeps renidly's own records under
    STORE_PREFIX + the vendor id, with no colon: the two never meet). */
export const fullKey = (/** @type {string} */ name, /** @type {string} */ id) => `${STORE_PREFIX}${name}:${id}`;
const askKey = (/** @type {string} */ name, /** @type {string} */ id) => `${ASK_PREFIX}${name}:${id}.record`;
/** A paid answer kept at `key`: { value, paid: false } when kept (ok(value)), else { value, paid: true } after ONE ask() under the claim
    `ck`, kept at once; { busy: true } when another request holds the claim past WAIT.askMs. A failure of ask() is thrown and nothing is
    kept (the claim is let go).
    @template V @param {Database} db @param {string} key @param {string} ck @param {(v: unknown) => v is V} ok @param {() => Promise<V>} ask
    @returns {Promise<{ value: V, paid: boolean, busy?: undefined } | { busy: true, value?: undefined, paid?: undefined }>} */
async function keptOnce(db, key, ck, ok, ask) {
  const holder = randomUUID(),
    t0 = Date.now();
  let held = false;
  try {
    for (;;) {
      /** @type {Rows<{ value: unknown }>} */
      const { rows } = await db.query("select value from app_state where key = $1", [key]);
      const v = rows[0] && rows[0].value;
      if (ok(v)) return { value: v, paid: false };
      if (held) break;
      if (await claim(db, ck, holder)) {
        held = true;
        continue;
      } /* read once more: kept between the read and the claim means no call */
      if (Date.now() - t0 >= WAIT.askMs) return { busy: true };
      await sleep(WAIT.pollMs);
    }
    const value = await ask();
    await put(db, key, value);
    return { value, paid: true };
  } finally {
    if (held) {
      try {
        await unclaim(db, ck, holder);
      } catch {
        /* the claim ages out after CLAIM_STALE_SECONDS */
      }
    }
  }
}
/** One person's full profile: { person, paid: false } from the store, { person, paid: true } after ONE getProfile() under the claim,
    { busy: true } when another request holds the claim past WAIT.askMs. A connector failure is thrown (the claim is let go).
    @returns {Promise<{ busy: true, person?: undefined, readAt?: undefined, paid?: undefined } | { busy?: undefined, person: Person, readAt: string | null, paid: boolean }>} */
export async function profileOnce(/** @type {Database} */ db, /** @type {PeopleDoor} */ pc, /** @type {string} */ id) {
  const r = await keptOnce(
    db,
    fullKey(pc.name, id),
    askKey(pc.name, id),
    /** @param {unknown} v @returns {v is { person: Person, readAt?: string }} */
    v => !!(v && typeof v === "object" && "person" in v && v.person && typeof v.person === "object"),
    async () => {
      const raw = await pc.connector.getProfile({ id });
      return { person: { ...personOf(raw, pc.name), id: raw.id }, readAt: new Date().toISOString() };
    }
  );
  return r.busy ? r : { person: r.value.person, readAt: r.value.readAt || null, paid: r.paid };
}

/* ---- pay once: a person's e-mail and phone (the connector's contact()), kept by connector and person id, never asked twice, by anyone ---- */
export const CONTACT_PREFIX = "@server/people-contact.";
const text = (/** @type {unknown} */ v) => (typeof v === "string" && v.trim() ? v.trim() : null);
/** One person's contact { email, phone, askedAt } (null where none was found): { contact, paid } as profileOnce answers, or { busy: true }.
    @returns {Promise<{ busy: true, contact?: undefined, paid?: undefined } | { busy?: undefined, contact: { email: string | null, phone: string | null, askedAt: string }, paid: boolean }>} */
export async function contactOnce(/** @type {Database} */ db, /** @type {PeopleDoor} */ pc, /** @type {string} */ id) {
  const r = await keptOnce(
    db,
    `${CONTACT_PREFIX}${pc.name}:${id}`,
    `${ASK_PREFIX}${pc.name}:${id}.contact`,
    /** @param {unknown} v @returns {v is { email: string | null, phone: string | null, askedAt: string }} */
    v => !!(v && typeof v === "object" && "askedAt" in v && typeof v.askedAt === "string"),
    async () => {
      const c = await pc.connector.contact?.({ id });
      return { email: text(c?.email), phone: text(c?.phone), askedAt: new Date().toISOString() };
    }
  );
  return r.busy ? r : { contact: r.value, paid: r.paid };
}

/* ---- one run per click: the screen sends one click key per press of Search; a second start with the same key answers the same run ---- */
export const CLICK_PREFIX = "@server/people-click.";
const CLICK_RE = /^[A-Za-z0-9_-]{8,80}$/;
const CLICK_SQL =
  "insert into app_state (key, value) values ($1, jsonb_build_object('runId', $2::text, 'at', now())) on conflict (key) do nothing returning 1";

async function caller(/** @type {Ctx} */ ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to search people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}

/* ---- the run documents ---- */
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
const put = (/** @type {Database} */ db, /** @type {string} */ key, /** @type {unknown} */ value) =>
  db.query(PUT, [key, JSON.stringify(value), "people-run"]);
async function loadRun(/** @type {Database} */ db, /** @type {string} */ id) {
  if (!db || typeof db.query !== "function") throw new Error("no database on this server");
  /** @type {Rows<{ value: Run }>} */
  const { rows } = await db.query("select value from app_state where key = $1", [RUN_PREFIX + id]);
  return rows[0] ? rows[0].value : null;
}
/* the save lets the run's lease go: the run's document is written without it */
const saveRun = (/** @type {Database} */ db, /** @type {string} */ id, /** @type {Run} */ run) => {
  const { lease, ...kept } = run;
  return put(db, RUN_PREFIX + id, kept);
};
/* ---- one request advances a run at a time: a lease in the run's own document, claimed with one conditional update (only while there is
   none or it is older than LEASE_SECONDS) and let go by the save. The claim answers the run as it is now, so the one that holds it goes on
   from the last save; a request that does not get it answers the run as it stands and asks nothing (the continue, the tick). ---- */
export const LEASE_SECONDS = 180;
const LEASE_SQL = `update app_state set value = value || jsonb_build_object('lease', (now() + make_interval(secs => $2))::text), updated_at = now()
  where key = $1 and (value->>'lease' is null or (value->>'lease')::timestamptz < now()) returning value`;
async function leased(/** @type {Database} */ db, /** @type {string} */ id) {
  /** @type {Rows<{ value: Run }>} */
  const { rows } = await db.query(LEASE_SQL, [RUN_PREFIX + id, LEASE_SECONDS]);
  return rows[0] ? rows[0].value : null;
}
/** A caller with no person owns no run. An unknown run and a run of someone else get ONE answer, not-found, before any call or write. */
export const ownsRun = (
  /** @type {{ userId?: string | null } | null | undefined} */ who,
  /** @type {{ userId?: string | null } | null | undefined} */ run
) => !!(who && who.userId && run && run.userId === who.userId);
/** @param {Ctx} ctx @param {unknown} id @returns {asserts id is string} */
function mustBeRunId(ctx, id) {
  if (typeof id !== "string" || !ID_RE.test(id)) ctx.fail("invalid", "runId is not a run of this server", "runId");
}
async function ownRun(/** @type {Ctx} */ ctx, /** @type {Caller} */ who, /** @type {unknown} */ id) {
  mustBeRunId(ctx, id);
  const run = await loadRun(ctx.db, id);
  if (!run || !ownsRun(who, run)) ctx.fail("not-found", "this run is not known on this server");
  return run;
}
/** Whether the criteria name anything that ranks people (a title, a skill, a keyword or a company); a place alone does not. */
export function ranks(/** @type {Criteria} */ c) {
  const F = c.fields || {},
    has = (/** @type {string} */ id) => !!(F[id] && F[id].inc && F[id].inc.length);
  return !!(
    c.titles.length ||
    c.skills.length ||
    c.keywords.length ||
    c.companies.length ||
    has("titles") ||
    has("skills") ||
    has("key") ||
    has("comp") ||
    has("pastco")
  );
}
/** People in documents of at most DOC_MAX characters: [[people], ...]. @template T @param {T[]} people @returns {T[][]} */
export function chunks(people) {
  /** @type {T[][]} */
  const out = [];
  /** @type {T[]} */
  let cur = [];
  let size = 2;
  for (const p of people) {
    const n = JSON.stringify(p).length + 1;
    if (cur.length && size + n > DOC_MAX) {
      out.push(cur);
      cur = [];
      size = 2;
    }
    cur.push(p);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}
async function savePeople(
  /** @type {Database} */ db,
  /** @type {string} */ id,
  /** @type {Run} */ run,
  /** @type {Person[]} */ people
) {
  run.docs = run.docs || [];
  for (const part of chunks(people)) {
    const k = run.docs.length;
    await put(db, `${RUN_PREFIX}${id}.p${k}`, { people: part });
    run.docs.push({ k, n: part.length });
  }
}
/** The people of a run from place `from`, at most `count`, read from the documents that hold them. */
export async function readPeople(
  /** @type {Database} */ db,
  /** @type {string} */ id,
  /** @type {Run} */ run,
  /** @type {number} */ from,
  /** @type {number} */ count
) {
  /** @type {Person[]} */
  const out = [];
  let at = 0;
  for (const d of run.docs || []) {
    if (out.length >= count) break;
    const end = at + d.n;
    if (end > from) {
      /** @type {Rows<{ value: { people?: Person[] } | null }>} */
      const { rows } = await db.query("select value from app_state where key = $1", [`${RUN_PREFIX}${id}.p${d.k}`]);
      const ps = rows[0] && rows[0].value && Array.isArray(rows[0].value.people) ? rows[0].value.people : [];
      out.push(...ps.slice(Math.max(0, from - at), Math.max(0, from - at) + (count - out.length)));
    }
    at = end;
  }
  /* the contact details kept for them ("Get contact details", contactOnce), in one read, so a page read again shows them with nothing asked */
  const keys = out.map(p => p && p.id != null && `${CONTACT_PREFIX}${run.source}:${p.id}`).filter(Boolean);
  if (keys.length && run.source) {
    /** @type {Rows<{ key: string, value: { email?: string | null, phone?: string | null, askedAt?: string } }>} */
    const found = await db.query("select key, value from app_state where key = any($1::text[])", [keys]);
    const kept = new Map(found.rows.map(r => [r.key, r.value]));
    return out.map(p => {
      const c = p && kept.get(`${CONTACT_PREFIX}${run.source}:${p.id}`);
      return c && typeof c.askedAt === "string"
        ? { ...p, contactKept: { email: c.email ?? null, phone: c.phone ?? null, askedAt: c.askedAt } }
        : p;
    });
  }
  return out;
}
/** A run document holds no search id; this is the only link: the caller's earlier runs of the same criteria. */
export const EARLIER_MAX = 20;
export const EARLIER_SQL = `select key from app_state where key ~ $1 and key <> $2 and value->'criteria' = $3::jsonb
  and coalesce(value->>'userId', '') = $4 and coalesce(value->>'startedAt', '') <= $5
  order by value->>'startedAt' desc limit ${EARLIER_MAX}`;
export const RUN_KEY_RE = "^@server/people-run\\.[a-z0-9-]+$";
export async function earlierRuns(/** @type {Database} */ db, /** @type {string} */ id, /** @type {Run} */ run) {
  /** @type {Rows<{ key: string }>} */
  const { rows } = await db.query(EARLIER_SQL, [
    RUN_KEY_RE,
    RUN_PREFIX + id,
    JSON.stringify(run.criteria ?? null),
    run.userId ?? "",
    run.startedAt || ""
  ]);
  return rows.map(r => r.key.slice(RUN_PREFIX.length));
}

/* ---- the call budget: a run whose pages keep nobody (every person left out or taken before) stops, whatever the connector ---- */
export const CALLS_PER_50 = 3;
export const CALLS_MIN = 6;
/** The search calls a run may make that keep nobody: CALLS_PER_50 x ceil(max / 50), at least CALLS_MIN. At the budget the run ends
    done with budgetStop and budgetReason; nothing more is asked, a raised max included. */
export const callBudget = (/** @type {number} */ max) =>
  Math.max(CALLS_MIN, CALLS_PER_50 * Math.ceil((Number(max) || 1) / 50));
export const budgetReason = (/** @type {number} */ n) =>
  `${productName()} stopped after ${n} calls that found nobody new: every person read was left out or taken before.`;

/* ---- busy: a connector that asks to wait ---- */
/** The busy answers in a row that fail a run: the RUN_WAITS-th one fails it, with BUSY_END. */
export const RUN_WAITS = 10;
export const BUSY_END = `The people search stayed busy: it asked to wait ${RUN_WAITS} times in a row. The people already read are kept; run the search again later.`;
const waitsUntil = (/** @type {Run} */ run) => (run.retryAt ? Date.parse(run.retryAt) || 0 : 0);

/** The seconds a connector error asks to wait, or null. @param {unknown} err */
const waitOf = err =>
  err instanceof Error &&
  "retryAfter" in err &&
  typeof err.retryAfter === "number" &&
  Number.isFinite(err.retryAfter) &&
  err.retryAfter >= 0
    ? err.retryAfter
    : null;
/** A fault of a connector or of its key (the two a run answers in words). @param {unknown} err */
const isFault = err =>
  !!err && typeof err === "object" && "name" in err && (err.name === "ConnectorError" || err.name === "KeyFault");

/* ---- a run goes on: pages of the connector's search() ---- */
/** Reads up to `pages` pages; answers the new people (not in exclude, not taken before). Writes nothing but the people documents. */
async function advance(
  /** @type {Ctx} */ ctx,
  /** @type {PeopleDoor} */ pc,
  /** @type {Run} */ run,
  /** @type {number} */ pages,
  /** @type {string} */ id
) {
  /** @type {Person[]} */
  const got = [];
  const seen = new Set([...(run.ids || []), ...(run.exclude || [])]);
  if (waitsUntil(run) > Date.now()) return got; /* the connector asked to wait: no page before retryAt */
  for (let i = 0; i < pages && run.status === "running"; i++) {
    const t0 = Date.now();
    /* the page's own key, made of what the run's document already keeps (its id and the pages read): the same each time this page is
       asked, until it is read. An answer that was lost, or a search still running when its reading failed, is answered by the same key
       with the same search, so the page is paid once. A run never written is never asked again (its press is answered by the click key). */
    const key = `page-${id}-${run.pages || 0}`;
    /* the page's size as it was first asked, on its retries too: the same key with another body (max raised meanwhile) is refused */
    const size = Number.isInteger(run.pageSize) ? run.pageSize : run.max - run.taken;
    /* shortcut: the size kept is the room left, and the connector caps it with its own page size (APP_PRISM_PAGE_SIZE) as it sends, so
       changing that setting while a page waits sends another body and loses that one page; keep the size as sent if that setting moves */
    let r;
    try {
      r = await searchPageOf(pc, {
        criteria: run.criteria,
        query: run.query,
        page: run.next ?? undefined,
        criteriaFirst: run.by === "criteria",
        exclude: [...seen],
        size,
        key
      });
    } catch (err) {
      const f = failOf(err),
        busy = err instanceof Error && err.name === "ConnectorError" && "code" in err && err.code === "busy";
      console.error(`${LOG} run=${id} page ${run.next} answered ${busy ? "busy" : f.code}`);
      if (busy && (run.waits = (run.waits || 0) + 1) < RUN_WAITS) {
        run.pageSize = size;
        const wait = waitOf(err);
        run.retryAt = new Date(Date.now() + (wait === null ? WAIT.busyMs : wait * 1000)).toISOString();
        break;
      }
      run.status = "failed";
      run.error = busy ? BUSY_END : f.message;
      if (f.outOfCredits) run.outOfCredits = true;
      break;
    }
    delete run.waits;
    delete run.retryAt;
    delete run.pageSize;
    try {
      await recordUsage(ctx.db, {
        at: new Date(t0).toISOString(),
        userId: run.userId,
        vendor: pc.name,
        size: r.people.length,
        profiles: r.people.length,
        total: r.total,
        status: 200,
        ms: Date.now() - t0
      });
    } catch (err) {
      console.error(`${LOG} run=${id} usage record not written: ${logSafe(faultOf(err).message ?? err)}`);
    }
    run.pages = (run.pages || 0) + 1;
    if (Array.isArray(r.notSearched) && !run.notSearched) run.notSearched = r.notSearched;
    if (typeof r.filtered === "number" && Number.isInteger(r.filtered)) run.filtered = (run.filtered || 0) + r.filtered;
    if (Array.isArray(r.leftOutBy)) run.leftOutBy = addLeftOut(run.leftOutBy, r.leftOutBy);
    if (run.found == null && Number.isInteger(r.total)) run.found = r.total;
    const room = run.max - run.taken;
    /** @type {Person[]} */
    const fresh = [];
    for (const p of r.people) {
      if (fresh.length >= room) break;
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      fresh.push({ ...personOf(p, pc.name), id: p.id });
    }
    got.push(...fresh);
    run.taken += fresh.length;
    if (!fresh.length) run.idle = (run.idle || 0) + 1;
    run.next = Number.isInteger(r.next) || (typeof r.next === "string" && r.next) ? r.next : null;
    if (run.next == null) run.status = "done";
    else if (run.taken >= run.max) run.status = "done";
    else if ((run.idle || 0) >= callBudget(run.max)) {
      run.status = "done";
      run.next = null;
      run.budgetStop = true;
      run.reason = budgetReason(run.idle ?? 0);
    }
  }
  run.total = run.status === "running" ? (run.found != null ? Math.min(run.found, run.max) : null) : run.taken;
  run.ids = [...(run.ids || []), ...got.map(p => p.id)];
  if (got.length) {
    await savePeople(ctx.db, id, run, got);
    missOf(
      run,
      await afterPage(ctx.db, {
        runId: id,
        vendor: pc.name,
        userId: run.userId ?? null,
        people: got,
        budget: budgetOf(ctx)
      })
    );
  }
  run.at = new Date().toISOString();
  return got;
}
const progressOf = (/** @type {Partial<Run>} */ run) => ({
  taken: run.taken || 0,
  total: run.total,
  done: run.status !== "running",
  pages: run.pages || 0,
  found: run.found ?? null,
  max: run.max,
  ...(Number.isInteger(run.filtered) ? { filtered: run.filtered } : {}),
  ...(Array.isArray(run.leftOutBy) ? { leftOutBy: run.leftOutBy } : {})
});
const answerOf = (
  /** @type {string} */ id,
  /** @type {Run} */ run,
  /** @type {Person[]} */ people,
  /** @type {number} */ from
) => ({
  runId: id,
  status: run.status,
  progress: progressOf(run),
  people,
  from,
  source: run.source,
  ranked: run.ranked !== false,
  ...(run.ranked === false ? { line: PLACE_ONLY } : {}),
  ...(run.error ? { error: run.error } : {}),
  ...(run.outOfCredits ? { outOfCredits: true } : {}),
  ...(run.keywordsCut ? { keywordsCut: run.keywordsCut } : {}),
  ...(run.storeMisses ? { storeMisses: run.storeMisses } : {}),
  ...(run.notSearched ? { notSearched: run.notSearched } : {}),
  budget: { calls: callBudget(run.max), used: run.idle || 0 },
  ...(run.budgetStop ? { budgetStop: true, reason: run.reason } : {}),
  at: run.at ?? null,
  ...(run.status === "running" && waitsUntil(run) > Date.now() ? { waiting: true, retryAt: run.retryAt } : {})
});

export const routes = [
  {
    method: "POST",
    path: "/api/v3/people-search/run",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, bodies.runBodySchema);
      const pc = await connectorOf(ctx);
      if (b.runId !== undefined) {
        const was = await ownRun(ctx, who, b.runId);
        mustBeRunId(ctx, b.runId);
        /* another request advances it now: the run as it stands, nothing asked (the screen asks again) */
        const run = await leased(ctx.db, b.runId);
        if (!run) return answerOf(b.runId, was, [], was.taken || 0);
        if (b.max != null && b.max > run.max) {
          run.max = b.max;
          if (run.status === "done" && run.next != null) run.status = "running";
        }
        const from = run.taken || 0;
        const got = run.status === "running" ? await advance(ctx, pc, run, RUN_PAGES, b.runId) : [];
        await saveRun(ctx.db, b.runId, run);
        return answerOf(b.runId, run, got, from);
      }
      const { c } = criteriaOf(b);
      const query = queryOf(c);
      /* a connector that searches the criteria themselves is judged on them: a school, a degree or years alone have no query of search() */
      if (byCriteria(pc) ? !hasCriteria(c) : isEmpty(query))
        ctx.fail("invalid", "give at least one criterion to search", "criteria");
      if (b.exclude != null && (!Array.isArray(b.exclude) || b.exclude.some(x => typeof x !== "string")))
        ctx.fail("invalid", "exclude must be a list of ids", "exclude");
      const ck = b.key ?? b.clickKey;
      if (ck != null && (typeof ck !== "string" || !CLICK_RE.test(ck)))
        ctx.fail("invalid", "key is the click key of one press: 8 to 80 letters, digits, - or _", "key");
      const id = randomUUID(),
        kCut = keywordsCutOf(b.criteria || {});
      if (ck != null) {
        const k = `${CLICK_PREFIX}${who.userId ?? ""}.${ck}`;
        if (!gotRow(await ctx.db.query(CLICK_SQL, [k, id]))) {
          /* the same press again (a second request or a second server process): the run that press started, once it is written */
          for (const t0 = Date.now(); ; ) {
            /** @type {Rows<{ value: { runId?: string } }>} */
            const { rows } = await ctx.db.query("select value from app_state where key = $1", [k]);
            const rid = rows[0] && rows[0].value && rows[0].value.runId;
            const run = rid ? await loadRun(ctx.db, rid) : null;
            if (rid && run && ownsRun(who, run))
              return answerOf(rid, run, await readPeople(ctx.db, rid, run, 0, 1000), 0);
            if (Date.now() - t0 >= WAIT.askMs)
              ctx.fail("conflict", "This search is being started by another request: try again in a moment.");
            await sleep(WAIT.pollMs);
          }
        }
      }
      /** @type {Run} */
      const run = {
        v: 3,
        source: pc.name,
        userId: who.userId ?? null,
        startedAt: new Date().toISOString(),
        at: null,
        criteria: c,
        query,
        exclude: [...new Set(b.exclude || [])].slice(0, 10000),
        next: 1,
        status: "running",
        taken: 0,
        total: null,
        found: null,
        max: b.max ?? RUN_MAX_DEFAULT,
        pages: 0,
        docs: [],
        ids: [],
        error: null,
        ranked: ranks(c),
        ...(byCriteria(pc) ? { by: "criteria" } : {}),
        ...(kCut ? { keywordsCut: kCut } : {})
      };
      const got = await advance(ctx, pc, run, RUN_PAGES, id);
      await saveRun(ctx.db, id, run);
      console.log(`${LOG} run=${id} started source=${pc.name} taken=${run.taken} status=${run.status}`);
      return answerOf(id, run, got, 0);
    }
  },
  {
    method: "GET",
    path: "/api/v3/people-search/run/:id",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const id = String(ctx.params?.id || "");
      const run = await ownRun(ctx, who, id);
      const from = Math.max(0, Math.min(run.taken || 0, Number(ctx.query?.get?.("from")) || 0)),
        cq = Number(ctx.query?.get?.("count"));
      const count =
        Number.isInteger(cq) && cq > 0
          ? Math.min(cq, 1000)
          : 1000; /* at most 1,000 people an answer; the screen asks again from the next place */
      return answerOf(id, run, await readPeople(ctx.db, id, run, from, count), from);
    }
  },
  {
    method: "GET",
    path: "/api/v3/people-search/runs/:id",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const id = String(ctx.params?.id || "");
      const run = await ownRun(ctx, who, id);
      return { runId: id, runs: await earlierRuns(ctx.db, id, run) };
    }
  },
  {
    method: "POST",
    path: "/api/v3/people-search/run/stop",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, bodies.runStopBodySchema);
      const run = await ownRun(ctx, who, b.runId);
      mustBeRunId(ctx, b.runId);
      if (run.status === "running") {
        run.status = "stopped";
        run.next = null;
        run.at = new Date().toISOString();
        await saveRun(ctx.db, b.runId, run);
      }
      return answerOf(b.runId, run, await readPeople(ctx.db, b.runId, run, 0, 1000), 0);
    }
  },
  {
    method: "POST",
    path: "/api/v3/people-search/count",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const { c } = criteriaOf(await bodyOf(ctx, bodies.countBodySchema));
      const query = queryOf(c);
      const pc = await connectorOf(ctx);
      if (byCriteria(pc) ? !hasCriteria(c) : isEmpty(query))
        ctx.fail("invalid", "give at least one criterion to search", "criteria");
      const rk = { ranked: ranks(c), ...(ranks(c) ? {} : { line: PLACE_ONLY }) };
      /* A count costs nothing: the contract has no count, so it is the total of a first search() page, asked only of a connector whose
         cost() says a search costs 0. A paying connector, or one that names no cost: no call, total unknown. */
      const price = await ask(ctx, () => costOf(pc, "search"));
      if (price.amount !== 0) return { total: null, unknown: true, why: COUNT_UNKNOWN, ...rk };
      if (isEmpty(query))
        return {
          total: null,
          unknown: true,
          why: "The count is not asked: the people search counts its plain search only, and these criteria have none.",
          ...rk
        };
      const r = await ask(ctx, () => pc.connector.search({ ...query, page: 1 }));
      return { total: r.total, ...rk };
    }
  },
  {
    /* The cost line of the full-record button: the connector's cost() of one profile. No search, no profile read. */
    method: "GET",
    path: "/api/v3/people-search/person/cost",
    handler: async (/** @type {Ctx} */ ctx) => {
      await caller(ctx);
      const pc = await connectorOf(ctx);
      /* the contract reads no e-mail and no phone: their prices are null and contact is false (the screen shows no contact price) */
      return { ...(await ask(ctx, () => costOf(pc, "profile"))), contact: false, email: null, phone: null };
    }
  },
  {
    /* The full record of people of a run: the connector's getProfile() for each id the run holds. */
    method: "POST",
    path: "/api/v3/people-search/person",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, bodies.runPeopleBodySchema);
      const { ids } = b;
      const run = await ownRun(ctx, who, b.runId);
      mustBeRunId(ctx, b.runId);
      const held = new Set(run.ids || []);
      if (ids.some(x => !held.has(x))) ctx.fail("not-found", "this person is not in this run");
      const pc = await connectorOf(ctx),
        sb = budgetOf(ctx),
        /** @type {(Person & { readAt: string | null, credits: number | string | null })[]} */
        people = [],
        /** @type {string[]} */
        busy = [];
      let paid = 0;
      /** @type {ReturnType<typeof failOf> | null} */
      let fail = null;
      /* Pay once: each person is read from the kept profile, else ONE getProfile() under the claim (two presses, two processes: one call).
         A failure keeps the people already read and answers its sentence; out of credits says its own. */
      for (const pid of [...new Set(ids)]) {
        let r;
        try {
          r = await profileOnce(ctx.db, pc, pid);
        } catch (err) {
          if (!isFault(err)) throw err;
          fail = failOf(err);
          console.error(
            `${LOG} run=${b.runId} profile read answered ${fail.code}${fail.outOfCredits ? " (no credits left)" : ""}`
          );
          break;
        }
        if (r.busy) {
          busy.push(pid);
          continue;
        }
        if (r.paid) {
          paid += 1;
          missOf(run, await afterFull(ctx.db, { vendor: pc.name, personId: pid, record: r.person, budget: sb }));
        }
        people.push({ ...r.person, readAt: r.readAt, credits: r.paid ? "paid" : 0 });
      }
      if (fail && !people.length && !busy.length) ctx.fail(fail.code, fail.message);
      if (ids.length === 1 && busy.length)
        ctx.fail("conflict", "This person is being read by another request: try again in a moment.");
      const c = await ask(ctx, () => costOf(pc, "profile"));
      for (const p of people) p.credits = p.credits === 0 ? 0 : c.amount;
      return {
        people,
        paid,
        cost: { amount: c.amount == null ? null : c.amount * paid, unit: c.unit },
        ...(busy.length ? { busy } : {}),
        ...(fail ? { error: fail.message, ...(fail.outOfCredits ? { outOfCredits: true } : {}) } : {}),
        ...(b.contact === true ? { contact: { read: false, line: NO_CONTACT } } : {}),
        ...(run.storeMisses ? { storeMisses: run.storeMisses } : {})
      };
    }
  },
  {
    /* "Get contact details" of one person of the caller's own run: the connector's contact(), asked once a person and kept. */
    method: "POST",
    path: "/api/v3/people-search/contact",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, bodies.runPersonBodySchema);
      const run = await ownRun(ctx, who, b.runId);
      mustBeRunId(ctx, b.runId);
      if (!(run.ids || []).includes(b.id)) ctx.fail("not-found", "this person is not in this run");
      const pc = await connectorOf(ctx);
      if (typeof pc.connector.contact !== "function") ctx.fail("refused", NO_CONTACT);
      const t0 = Date.now();
      let r;
      try {
        r = await contactOnce(ctx.db, pc, b.id);
      } catch (err) {
        if (!isFault(err)) throw err;
        const fail = failOf(err);
        console.error(
          `${LOG} run=${b.runId} contact lookup answered ${fail.code}${fail.outOfCredits ? " (no credits left)" : ""}`
        );
        ctx.fail(fail.code, fail.message);
      }
      if (r.busy) ctx.fail("conflict", "This person is being asked by another request: try again in a moment.");
      /* a paid lookup counts in the month's usage, as a paid search does */
      if (r.paid)
        try {
          await recordUsage(ctx.db, {
            at: new Date(t0).toISOString(),
            userId: run.userId,
            vendor: pc.name,
            size: 0,
            profiles: 0,
            contacts: 1,
            total: null,
            status: 200,
            ms: Date.now() - t0
          });
        } catch (err) {
          console.error(`${LOG} run=${b.runId} usage record not written: ${logSafe(faultOf(err).message ?? err)}`);
        }
      return { contact: r.contact, paid: r.paid };
    }
  },
  {
    /* The scheduler's call: the caller's running runs go on, RUN_PAGES pages each, at most TICK_RUNS runs. */
    method: "POST",
    path: "/api/v3/people-search/tick",
    handler: async (/** @type {Ctx} */ ctx) => {
      const who = await caller(ctx);
      /** @type {Rows<{ key: string, value: Run }>} */
      const { rows } = await ctx.db.query("select key, value from app_state where left(key, length($1)) = $1", [
        RUN_PREFIX
      ]);
      const ids = rows
        .filter(
          r =>
            new RegExp(RUN_KEY_RE).test(r.key) &&
            r.value &&
            r.value.status === "running" &&
            r.value.kind !== "similar" &&
            ownsRun(who, r.value)
        )
        .map(r =>
          r.key.slice(RUN_PREFIX.length)
        ); /* a similar search runs to its end in its own route: the scheduler never continues it as a people search */
      /** @type {{ runId: string, status: string, progress: ReturnType<typeof progressOf>, added: number, busy?: boolean }[]} */
      const out = [];
      if (!ids.length) return { runs: out };
      const pc = await connectorOf(ctx);
      for (const id of ids.slice(0, TICK_RUNS)) {
        const run = await leased(ctx.db, id);
        if (!run) {
          const now = await loadRun(ctx.db, id);
          out.push({
            runId: id,
            status: now?.status ?? "running",
            progress: progressOf(now || {}),
            added: 0,
            busy: true
          });
          continue;
        }
        const got = run.status === "running" ? await advance(ctx, pc, run, RUN_PAGES, id) : [];
        await saveRun(ctx.db, id, run);
        out.push({ runId: id, status: run.status, progress: progressOf(run), added: got.length });
      }
      return { runs: out };
    }
  }
];
