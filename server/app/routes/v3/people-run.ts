/* A search run: every page of the people-search connector of the settings (server/app/found/people-connector.ts) for one search
   (its searchCriteria() from the criteria when it has one, else its search()),
   up to the run's maximum. One request of the screen reads ONE page of search() and answers its people, so they show while the next is read;
   the next request (the open screen, or the tick route when the screen is closed) goes on from the next page the connector named.

   POST /api/v3/people-search/run    { criteria, exclude?, runId?, max? }  start a run (no runId) or go on with it (a higher max raises it)
        200 { runId, progress: { taken, total, done, pages, found, max }, status, people: [people of THIS request], from, source, ranked, error?,
              at, waiting?, retryAt? }   at: when the run was last written (a screen that got no answer knows from it when the run moved)
   GET  /api/v3/people-search/run/:id?from=N&count=M   the run's progress and its people from place N (a screen that comes back)
   GET  /api/v3/people-search/runs/:id   the earlier runs of the same search, newest first
   POST /api/v3/people-search/run/stop { runId | key }   no later page is asked; the people that arrived stay, those of a page already
        asked too. key: the click key of the press, for a screen whose first answer (the one that names the run) has not come
   POST /api/v3/people-search/count   { criteria } -> { total, ranked }: the connector's total of the first page
   POST /api/v3/people-search/tick    goes on with the caller's running runs, RUN_PAGES pages each, at most TICK_RUNS runs
   A run is written before its first page is asked, so a stop finds it. Nothing written later takes a stop back (SAVE_RUN).
   One request advances a run at a time (its lease, LEASE_SECONDS, taken again before each page): a continue or a tick that finds the run leased answers it as it
   stands and asks nothing (a continue's higher max waits for its next ask).
   POST /api/v3/people-search/person  { runId, id | ids } -> { people, cost }: the connector's getProfile() of people of the run
   POST /api/v3/people-search/contact { runId, id } -> { contact: { email, phone, askedAt }, paid }: "Get contact details" of one person of
        the run, the connector's contact() (refused with none): paid once and kept by connector and person id (contactOnce), so a second
        press, by anyone, asks nothing; what was not found is null, and kept too.
   GET  /api/v3/people-search/person/cost -> { action: "profile", amount, unit, label }: the connector's cost() of one profile, in its own
        unit word (amount and unit null when the connector has no cost()). No call of search() or getProfile().

   The run document: app_state key RUN_PREFIX + runId (a key starting "@" never reaches the screens' state, state.ts), value
   { v: 3, source, userId, startedAt, at, criteria, query, exclude, next, status: running|done|stopped|failed, taken, total, found, max,
   pages, docs, ids, error, idle, budgetStop?, reason?, by?, notSearched?, filtered?, leftOutBy?, waits?, retryAt?,
   searches? (which of the service's searches found whom) }. Each page is asked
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

import type { Ctx } from "../../router.ts";
import type { Database, Rows } from "../../db/database.ts";
import type { Caller } from "../../identity/caller.ts";
import type { Criteria, CriteriaPage } from "../../../connectors/contracts/people-search.ts";
import type { Door as PeopleDoor } from "../../found/people-connector.ts";
/** One run's document, as it is saved (the header names its fields). */
export type Run = {
  v?: number;
  kind?: string;
  source?: string;
  userId?: string | null;
  startedAt?: string;
  at?: string | null;
  criteria: Criteria;
  query?: ReturnType<typeof queryOf>;
  exclude?: string[];
  next?: number | string | null;
  status: string;
  taken: number;
  total: number | null;
  found: number | null;
  max: number;
  pages?: number;
  docs?: { k: number; n: number }[];
  ids?: string[];
  /** the service's own id of each search that found people, and whom: feedback names it (people-service.ts) */
  searches?: { id: string; ids: string[] }[];
  error?: string | null;
  ranked?: boolean;
  by?: string;
  keywordsCut?: ReturnType<typeof keywordsCutOf>;
  lease?: string;
  waits?: number;
  retryAt?: string;
  pageSize?: number;
  idle?: number;
  budgetStop?: boolean;
  reason?: string;
  outOfCredits?: boolean;
  storeMisses?: number;
  notSearched?: CriteriaPage["notSearched"];
  filtered?: number;
  leftOutBy?: CriteriaPage["leftOutBy"];
  /** the connector can also answer the people whose profile does not say a criterion; notShown: this run asked for them */
  asksNotShown?: boolean;
  notShown?: boolean;
  leavesOut?: string;
};
/** One person as the people search answers it (personOf); a person read from a raw record always has its id. */
export type Person = ReturnType<typeof personOf> & { id: string };
import { randomUUID } from "node:crypto";
import { resolveCaller } from "../../identity/caller.ts";
import { bodyOf } from "../_body.ts";
import { faultOf } from "../../db/database.ts";
import * as bodies from "./_people-search-bodies.ts";
export { RUN_MAX_LIMIT, PERSON_IDS_MAX } from "./_people-search-bodies.ts";
import { criteriaOf, keywordsCutOf, recordUsage, logSafe, ask, connectorOf } from "./people-search.ts";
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
} from "../../found/people-connector.ts";
import {
  afterPage,
  afterFull,
  missOf,
  budgetOf
} from "../../found/hooks.ts"; /* found-store: the permanent store, after each write of today */

export const RUN_PREFIX = "@server/people-run.";
import { productName } from "../../../settings/load.ts";
/** The pages one tick reads of a run; a request of the screen reads one. */
export const RUN_PAGES = 5;
export const TICK_RUNS = 5;
/** The most people one run takes when the request names no max. */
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

/* The full-record store of person-full.ts (it imports these names from here). */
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
export const isRecord = (r: { [key: string]: unknown } | null | undefined) =>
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
const gotRow = (r: { rows?: unknown } | null | undefined) => !!(r && Array.isArray(r.rows) && r.rows.length);
export async function claim(db: Database, key: string, holder: string) {
  if (gotRow(await db.query(CLAIM_SQL, [key, holder]))) return true;
  return gotRow(await db.query(TAKE_SQL, [key, holder]));
}
export const unclaim = (db: Database, key: string, holder: string) => db.query(UNCLAIM_SQL, [key, holder]);
/** The waits of a busy claim (tests shorten them). */
export const WAIT = { askMs: ASK_WAIT_MS, pollMs: 200, busyMs: 10000 };
const sleep = (ms: number) => new Promise(ok => setTimeout(ok, ms));

/* ---- pay once: a full profile read through the door is kept, by connector and person id, and never paid again ---- */
/** The kept profile of one person of one connector: STORE_PREFIX + "<connector>:<id>" (person-full.ts keeps renidly's own records under
    STORE_PREFIX + the vendor id, with no colon: the two never meet). */
export const fullKey = (name: string, id: string) => `${STORE_PREFIX}${name}:${id}`;
const askKey = (name: string, id: string) => `${ASK_PREFIX}${name}:${id}.record`;
/**
 * A paid answer kept at `key`: { value, paid: false } when kept (ok(value)), else { value, paid: true } after ONE ask() under the claim
 * `ck`, kept at once; { busy: true } when another request holds the claim past WAIT.askMs. A failure of ask() is thrown and nothing is
 * kept (the claim is let go).
 */
async function keptOnce<V>(
  db: Database,
  key: string,
  ck: string,
  ok: (v: unknown) => v is V,
  ask: () => Promise<V>
): Promise<{ value: V; paid: boolean; busy?: undefined } | { busy: true; value?: undefined; paid?: undefined }> {
  const holder = randomUUID(),
    t0 = Date.now();
  let held = false;
  try {
    for (;;) {
      const { rows }: Rows<{ value: unknown }> = await db.query("select value from app_state where key = $1", [key]);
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
/**
 * One person's full profile: { person, paid: false } from the store, { person, paid: true } after ONE getProfile() under the claim,
 * { busy: true } when another request holds the claim past WAIT.askMs. A connector failure is thrown (the claim is let go).
 */
export async function profileOnce(
  db: Database,
  pc: PeopleDoor,
  id: string
): Promise<
  | { busy: true; person?: undefined; readAt?: undefined; paid?: undefined }
  | { busy?: undefined; person: Person; readAt: string | null; paid: boolean }
> {
  const r = await keptOnce(
    db,
    fullKey(pc.name, id),
    askKey(pc.name, id),
    (v: unknown): v is { person: Person; readAt?: string } =>
      !!(v && typeof v === "object" && "person" in v && v.person && typeof v.person === "object"),
    async () => {
      const raw = await pc.connector.getProfile({ id });
      return { person: { ...personOf(raw, pc.name), id: raw.id }, readAt: new Date().toISOString() };
    }
  );
  return r.busy ? r : { person: r.value.person, readAt: r.value.readAt || null, paid: r.paid };
}

/* ---- pay once: a person's e-mail and phone (the connector's contact()), kept by connector and person id, never asked twice, by anyone ---- */
export const CONTACT_PREFIX = "@server/people-contact.";
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
/** One person's contact { email, phone, askedAt } (null where none was found): { contact, paid } as profileOnce answers, or { busy: true }. */
export async function contactOnce(
  db: Database,
  pc: PeopleDoor,
  id: string
): Promise<
  | { busy: true; contact?: undefined; paid?: undefined }
  | { busy?: undefined; contact: { email: string | null; phone: string | null; askedAt: string }; paid: boolean }
> {
  const r = await keptOnce(
    db,
    `${CONTACT_PREFIX}${pc.name}:${id}`,
    `${ASK_PREFIX}${pc.name}:${id}.contact`,
    (v: unknown): v is { email: string | null; phone: string | null; askedAt: string } =>
      !!(v && typeof v === "object" && "askedAt" in v && typeof v.askedAt === "string"),
    async () => {
      const c = await pc.connector.contact?.({ id });
      return { email: text(c?.email), phone: text(c?.phone), askedAt: new Date().toISOString() };
    }
  );
  return r.busy ? r : { contact: r.value, paid: r.paid };
}

/* ---- one run per click: the screen sends one click key per press of Search; a second start with the same key answers the same run ---- */
export const CLICK_PREFIX = "@server/people-click.";
export const CLICK_RE = /^[A-Za-z0-9_-]{8,80}$/;
const CLICK_SQL =
  "insert into app_state (key, value) values ($1, jsonb_build_object('runId', $2::text, 'at', now())) on conflict (key) do nothing returning 1";
const clickOf = (who: Caller, ck: string) => `${CLICK_PREFIX}${who.userId ?? ""}.${ck}`;
async function runOfClick(db: Database, click: string) {
  const { rows }: Rows<{ value: { runId?: string } | null }> = await db.query(
    "select value from app_state where key = $1",
    [click]
  );
  return rows[0]?.value?.runId;
}
/** The run the same press started before (a second request or a second server process), once `load` answers it; null for a new press,
    whose run is now `id`. */
export async function samePress<R extends { userId?: string | null }>(
  ctx: Ctx,
  who: Caller,
  ck: string,
  id: string,
  load: (id: string) => Promise<R | null>
) {
  const click = clickOf(who, ck);
  if (gotRow(await ctx.db.query(CLICK_SQL, [click, id]))) return null;
  for (const t0 = Date.now(); ; ) {
    const rid = await runOfClick(ctx.db, click),
      run = rid ? await load(rid) : null;
    if (rid && run && ownsRun(who, run)) return { id: rid, run };
    if (Date.now() - t0 >= WAIT.askMs)
      ctx.fail("conflict", "This search is being started by another request: try again in a moment.");
    await sleep(WAIT.pollMs);
  }
}

async function caller(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to search people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}

/* ---- the run documents ---- */
const PUT = `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
const put = (db: Database, key: string, value: unknown) => db.query(PUT, [key, JSON.stringify(value), "people-run"]);
async function loadRun(db: Database, id: string) {
  if (!db || typeof db.query !== "function") throw new Error("no database on this server");
  const { rows }: Rows<{ value: Run }> = await db.query("select value from app_state where key = $1", [
    RUN_PREFIX + id
  ]);
  return rows[0] ? rows[0].value : null;
}
/* a run stopped while a page was being read stays stopped: decided in the statement itself, so no stop falls between a read and a write */
const SAVE_RUN = `insert into app_state as s (key, value, updated_by) values ($1, $2::jsonb, $3)
  on conflict (key) do update set updated_at = now(), updated_by = excluded.updated_by, value = excluded.value ||
    case when s.value->>'status' = 'stopped' then '{"status": "stopped", "next": null}'::jsonb else '{}'::jsonb end
  returning value->>'status' as status`;
/** Writes a run (a similar search's too), and marks it stopped when it was stopped meanwhile. The save lets the run's lease go: the
    document is written without it. */
export async function saveRun(
  db: Database,
  id: string,
  run: { status: string; next?: Run["next"]; lease?: string },
  by = "people-run"
) {
  const { lease, ...kept } = run;
  const { rows }: Rows<{ status: string }> = await db.query(SAVE_RUN, [RUN_PREFIX + id, JSON.stringify(kept), by]);
  if (rows[0]?.status === "stopped") Object.assign(run, { status: "stopped", next: null });
}
/* ---- one request advances a run at a time: a lease in the run's own document, claimed with one conditional update (only while there is
   none or it is older than LEASE_SECONDS) and let go by the save. The claim answers the run as it is now, so the one that holds it goes on
   from the last save; a request that does not get it answers the run as it stands and asks nothing (the continue, the tick). ---- */
export const LEASE_SECONDS = 180;
const TAKE_LEASE = `update app_state set value = value || jsonb_build_object('lease', (now() + make_interval(secs => $2))::text), updated_at = now()
  where key = $1`;
const LEASE_SQL = `${TAKE_LEASE} and (value->>'lease' is null or (value->>'lease')::timestamptz < now()) returning value`;
async function leased(db: Database, id: string) {
  const { rows }: Rows<{ value: Run }> = await db.query(LEASE_SQL, [RUN_PREFIX + id, LEASE_SECONDS]);
  return rows[0] ? rows[0].value : null;
}
/** Asked before each paid call of a run: false once it was stopped, else its lease is taken for LEASE_SECONDS more. */
export const goesOn = async (db: Database, id: string) =>
  gotRow(
    await db.query(`${TAKE_LEASE} and value->>'status' <> 'stopped' returning 1`, [RUN_PREFIX + id, LEASE_SECONDS])
  );
/* a run being advanced can read "done" in its document (a continue that raised its max): its lease says it goes on */
const STOP_SQL = `update app_state set value = value || jsonb_build_object('status', 'stopped', 'next', null, 'at', $2::text), updated_at = now()
  where key = $1 and (value->>'status' = 'running' or value->>'lease' is not null) returning value`;
/** A caller with no person owns no run. An unknown run and a run of someone else get ONE answer, not-found, before any call or write. */
export const ownsRun = (
  who: { userId?: string | null } | null | undefined,
  run: { userId?: string | null } | null | undefined
) => !!(who && who.userId && run && run.userId === who.userId);
function mustBeRunId(ctx: Ctx, id: unknown): asserts id is string {
  if (typeof id !== "string" || !ID_RE.test(id)) ctx.fail("invalid", "runId is not a run of this server", "runId");
}
async function ownRun(ctx: Ctx, who: Caller, id: unknown) {
  mustBeRunId(ctx, id);
  const run = await loadRun(ctx.db, id);
  if (!run || !ownsRun(who, run)) ctx.fail("not-found", "this run is not known on this server");
  return run;
}
/** Whether the criteria name anything that ranks people (a title, a skill, a keyword or a company); a place alone does not. */
export function ranks(c: Criteria) {
  const F = c.fields || {},
    has = (id: string) => !!(F[id] && F[id].inc && F[id].inc.length);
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
/** People in documents of at most DOC_MAX characters: [[people], ...]. */
export function chunks<T>(people: T[]): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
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
async function savePeople(db: Database, id: string, run: Run, people: Person[]) {
  run.docs = run.docs || [];
  for (const part of chunks(people)) {
    const k = run.docs.length;
    await put(db, `${RUN_PREFIX}${id}.p${k}`, { people: part });
    run.docs.push({ k, n: part.length });
  }
}
/** The people of a run from place `from`, at most `count`, read from the documents that hold them. */
export async function readPeople(db: Database, id: string, run: Run, from: number, count: number) {
  const out: Person[] = [];
  let at = 0;
  for (const d of run.docs || []) {
    if (out.length >= count) break;
    const end = at + d.n;
    if (end > from) {
      const { rows }: Rows<{ value: { people?: Person[] } | null }> = await db.query(
        "select value from app_state where key = $1",
        [`${RUN_PREFIX}${id}.p${d.k}`]
      );
      const ps = rows[0] && rows[0].value && Array.isArray(rows[0].value.people) ? rows[0].value.people : [];
      out.push(...ps.slice(Math.max(0, from - at), Math.max(0, from - at) + (count - out.length)));
    }
    at = end;
  }
  /* the contact details kept for them ("Get contact details", contactOnce), in one read, so a page read again shows them with nothing asked */
  const keys = out.map(p => p && p.id != null && `${CONTACT_PREFIX}${run.source}:${p.id}`).filter(Boolean);
  if (keys.length && run.source) {
    const found: Rows<{ key: string; value: { email?: string | null; phone?: string | null; askedAt?: string } }> =
      await db.query("select key, value from app_state where key = any($1::text[])", [keys]);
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
export async function earlierRuns(db: Database, id: string, run: Run) {
  const { rows }: Rows<{ key: string }> = await db.query(EARLIER_SQL, [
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
export const callBudget = (max: number) => Math.max(CALLS_MIN, CALLS_PER_50 * Math.ceil((Number(max) || 1) / 50));
export const budgetReason = (n: number) =>
  `${productName()} stopped after ${n} calls that found nobody new: every person read was left out or taken before.`;

/* ---- busy: a connector that asks to wait ---- */
/** The busy answers in a row that fail a run: the RUN_WAITS-th one fails it, with BUSY_END. */
export const RUN_WAITS = 10;
export const BUSY_END = `The people search stayed busy: it asked to wait ${RUN_WAITS} times in a row. The people already read are kept; run the search again later.`;
const waitsUntil = (run: Run) => (run.retryAt ? Date.parse(run.retryAt) || 0 : 0);

/** The seconds a connector error asks to wait, or null. */
const waitOf = (err: unknown) =>
  err instanceof Error &&
  "retryAfter" in err &&
  typeof err.retryAfter === "number" &&
  Number.isFinite(err.retryAfter) &&
  err.retryAfter >= 0
    ? err.retryAfter
    : null;
/** A fault of a connector or of its key (the two a run answers in words). */
const isFault = (err: unknown) =>
  !!err && typeof err === "object" && "name" in err && (err.name === "ConnectorError" || err.name === "KeyFault");

/* ---- a run goes on: pages of the connector's search() ---- */
/** Reads up to `pages` pages; answers the new people (not in exclude, not taken before). Writes nothing but the people documents. */
async function advance(ctx: Ctx, pc: PeopleDoor, run: Run, pages: number, id: string) {
  const got: Person[] = [];
  const seen = new Set([...(run.ids || []), ...(run.exclude || [])]);
  if (waitsUntil(run) > Date.now()) return got; /* the connector asked to wait: no page before retryAt */
  for (let i = 0; i < pages && run.status === "running"; i++) {
    if (!(await goesOn(ctx.db, id))) {
      run.status = "stopped";
      run.next = null;
      break;
    }
    const t0 = Date.now();
    /* the page's own key, made of what the run's document already keeps (its id and the pages read): the same each time this page is
       asked, until it is read. An answer that was lost, or a search still running when its reading failed, is answered by the same key
       with the same search, so the page is paid once. */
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
        key,
        ...(run.notShown ? { notShown: true } : {})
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
    const recounts = pc.connector.recountsLeftOut === true,
      left = run.filtered || 0;
    if (typeof r.filtered === "number" && Number.isInteger(r.filtered))
      run.filtered = recounts ? Math.max(left, r.filtered) : left + r.filtered;
    if (Array.isArray(r.leftOutBy)) run.leftOutBy = addLeftOut(run.leftOutBy, r.leftOutBy, recounts);
    if (r.asksNotShown) run.asksNotShown = true;
    if (r.leavesOut) run.leavesOut = r.leavesOut;
    if (run.found == null && Number.isInteger(r.total)) run.found = r.total;
    const room = run.max - run.taken;
    const fresh: Person[] = [];
    for (const p of r.people) {
      if (fresh.length >= room) break;
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      fresh.push({ ...personOf(p, pc.name), id: p.id });
    }
    got.push(...fresh);
    if (r.search && fresh.length) run.searches = [...(run.searches ?? []), { id: r.search, ids: fresh.map(p => p.id) }];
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
const progressOf = (run: Partial<Run>) => ({
  taken: run.taken || 0,
  total: run.total,
  done: run.status !== "running",
  pages: run.pages || 0,
  found: run.found ?? null,
  max: run.max,
  /* it stopped at its number and the people search has more: a raised max goes on (a search with no total says it no other way) */
  ...(run.status === "done" && run.next != null ? { more: true } : {}),
  ...(Number.isInteger(run.filtered) ? { filtered: run.filtered } : {}),
  ...(Array.isArray(run.leftOutBy) ? { leftOutBy: run.leftOutBy } : {}),
  ...(run.asksNotShown ? { asksNotShown: true } : {}),
  ...(run.notShown ? { notShown: true } : {}),
  ...(run.leavesOut ? { leavesOut: run.leavesOut } : {})
});
const answerOf = (id: string, run: Run, people: Person[], from: number) => ({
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
    handler: async (ctx: Ctx) => {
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
        const got = run.status === "running" ? await advance(ctx, pc, run, 1, b.runId) : [];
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
        const was = await samePress(ctx, who, ck, id, async rid => {
          const run = await loadRun(ctx.db, rid);
          /* its first pages are still being read: answered with their people, once they are written */
          return run && run.at == null && Date.parse(run.lease ?? "") > Date.now() ? null : run;
        });
        if (was) return answerOf(was.id, was.run, await readPeople(ctx.db, was.id, was.run, 0, 1000), 0);
      }
      const run: Run = {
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
        ...(b.notShown ? { notShown: true } : {}),
        ...(kCut ? { keywordsCut: kCut } : {})
      };
      await put(ctx.db, RUN_PREFIX + id, {
        ...run,
        lease: new Date(Date.now() + LEASE_SECONDS * 1000).toISOString()
      });
      const got = await advance(ctx, pc, run, 1, id);
      await saveRun(ctx.db, id, run);
      console.log(`${LOG} run=${id} started source=${pc.name} taken=${run.taken} status=${run.status}`);
      return answerOf(id, run, got, 0);
    }
  },
  {
    method: "GET",
    path: "/api/v3/people-search/run/:id",
    handler: async (ctx: Ctx) => {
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
    handler: async (ctx: Ctx) => {
      const who = await caller(ctx);
      const id = String(ctx.params?.id || "");
      const run = await ownRun(ctx, who, id);
      return { runId: id, runs: await earlierRuns(ctx.db, id, run) };
    }
  },
  {
    method: "POST",
    path: "/api/v3/people-search/run/stop",
    handler: async (ctx: Ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, bodies.runStopBodySchema);
      const id = b.key === undefined ? b.runId : await runOfClick(ctx.db, clickOf(who, b.key));
      const was = await ownRun(ctx, who, id);
      mustBeRunId(ctx, id);
      const { rows }: Rows<{ value: Run }> = await ctx.db.query(STOP_SQL, [RUN_PREFIX + id, new Date().toISOString()]);
      const run = rows[0]?.value ?? was;
      return answerOf(id, run, await readPeople(ctx.db, id, run, 0, 1000), 0);
    }
  },
  {
    method: "POST",
    path: "/api/v3/people-search/count",
    handler: async (ctx: Ctx) => {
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
      if (price.amount !== 0)
        return {
          ...{ total: null, unknown: true, why: COUNT_UNKNOWN, ...rk },
          /* a run of it is paid in credits: the screen says the most it can take and cost before the click */
          ...(price.amount && price.unit === "credits" ? { credits: true } : {})
        };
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
    handler: async (ctx: Ctx) => {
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
    handler: async (ctx: Ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, bodies.runPeopleBodySchema);
      const { ids } = b;
      const run = await ownRun(ctx, who, b.runId);
      mustBeRunId(ctx, b.runId);
      const held = new Set(run.ids || []);
      if (ids.some(x => !held.has(x))) ctx.fail("not-found", "this person is not in this run");
      const pc = await connectorOf(ctx),
        sb = budgetOf(ctx),
        people: (Person & { readAt: string | null; credits: number | string | null })[] = [],
        busy: string[] = [];
      let paid = 0;
      let fail: ReturnType<typeof failOf> | null = null;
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
    handler: async (ctx: Ctx) => {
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
    handler: async (ctx: Ctx) => {
      const who = await caller(ctx);
      const { rows }: Rows<{ key: string; value: Run }> = await ctx.db.query(
        "select key, value from app_state where left(key, length($1)) = $1",
        [RUN_PREFIX]
      );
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
      const out: {
        runId: string;
        status: string;
        progress: ReturnType<typeof progressOf>;
        added: number;
        busy?: boolean;
      }[] = [];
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
