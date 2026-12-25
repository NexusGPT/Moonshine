/* The copy through the CRM contract (server/connectors/contracts/crm.ts): the people, the clients and the open needs of the CRM
   connector the settings name, read a page at a time, written into the copy's own tables.

   createContractCopy({ db, connector, name, log, sleep, now }) -> { start, stop, tick, status, runLoop, idle }
     connector  a function answering the connector object (the registry's, with the key typed on Connections), or the object itself
     name       the connector's name in the settings: every line this copy writes carries it in its raw column (raw.connector)

   WHAT A RUN DOES
     order     people (listPeople), clients (listClients), needs (listNeeds with state "open"); each a page at a time, the cursor is the
               connector's own `next`, given back as `after`. Then the end.
     lines     people -> crm_person (kind "candidate", id "candidate:<id>", the id behind the mark of this CRM: sources.ts), clients -> crm_company, needs -> crm_opportunity (state 5,
               the copy's code of an open request), in the shapes the People page and the client page read. Only the fields of the
               contract's shapes are stored: no gender, no birth date, no age, whatever a connector answers.
     one line  `insert ... on conflict do update`: a second copy of the same CRM changes only the times. It never writes over a line
               of another connector: that one counts 1 failed.
     removed   a line of this connector the CRM no longer lists gets removed_at, never deleted, and only when its whole list was read
               in this run with no failed page; a line that comes back gets removed_at emptied. The lines of another CRM leave
               together, once this one was read whole: each kind only when this CRM lists some of it (onWhole, engine.ts). closeList holds back the rest: an empty list removes nobody; people or clients that go many at a time get
               missing_since and stay, until the CRM lists them again or an administrator removes them (hold.ts); a record that does
               not hold still counts as listed. The sample the start seeds is the sample connector's own lines (raw.connector "sample", scripts/seed-sample.ts):
               a copy over the sample connector finds them as its lines; the first whole list of another CRM marks the sample's
               invented lines of that object removed (and, with the clients, the sample contacts of those clients). A copy deletes no line: only clearing the sample does (drop-sample.ts).
     failed    a page that throws, or answers outside the contract's shape, counts 1 failed for its object and ends that list (its next
               cursor is unknown); a line outside the person, client or need shape counts 1 failed. The run goes on with the next
               object. A run that read nothing and had a failed page ends "failed" with a plain reason; it never loops on a page.
     group     a run reads one group of people from its start to its end, progress.group; null is everybody. A stopped run of another
               group than the one chosen now is not gone on with, and "Copy now" ends one that still runs, or one of another
               CRM. Whoever is outside a newly chosen group leaves without a wait. A group that is gone from the CRM ends the run "failed" (GROUP_GONE):
               nobody is removed and no other list is asked.
     again     a page the CRM could not give now (no answer, a call limit, busy) is asked again without a word (due.ts): 3 times within the
               run, never sooner than the service asks, then the run ends "stopped" at its place with progress.tries and retryAt, and
               tick goes on with it at that hour. A page that is read starts the count again.
     refused   the key, or a permission of it: the run ends "failed" at once and no other list is asked. It is never gone on with,
               because the next key may open another account.
     no key    a page that answers not-connected ends the run "stopped" before anything is counted: no other list is asked, no line is
               marked removed, and the cursor stays where it is for the next start.
     changed   a loop keeps the connector object of its first page. Another object in its place is another CRM or another key: the run
               ends "failed" with the code changed, its next page is not asked, and no later start goes on with it. Asked once more
               before the end, where the lines of the other CRMs leave: with no connector there either, it ends the same way.
     progress  crm_sync_run.progress = { engine: "connector", connector, group, scheduled?, objects: { people, clients, needs: { read, written, failed,
               pagesFailed, removed } }, error?, reason?, lastCode?, missing?, tries?, retryAt? }; cursor = { object, after, pages }.
     steps     one step = one page: its lines, the cursor and the progress are written in ONE transaction, so a stop or a crash never
               loses or repeats a page. They are written only where the cursor is still the one the step read: of two loops on one
               run, one wins. A loop writes its heartbeat while it waits for a page. start resumes a run stopped less than
               RESUME_HOURS ago, and since the key in use was typed, at its cursor; start and tick take up a run of this CRM whose
               heartbeat is old, which a restart left behind, under the same two conditions. With tick({ nightly }) the copy of the night starts at the first tick after
               05:00 of the agency's time (nightDue), from its first page. An older run is left as it is: the list has moved on
               since, so its place in it, and who it saw, say nothing any more.
     logs      the object, counts and a code (log.ts). Never a name, an e-mail, a phone or a text of the CRM. */

import { randomUUID } from "node:crypto";
import { setTimeout as realSleep } from "node:timers/promises";
import { z } from "zod";
import { connectTestFailed, id as idShape } from "../../connectors/contracts/_shapes.ts";
import { person as personShape, client as clientShape, need as needShape } from "../../connectors/contracts/crm.ts";
import { ConnectorError } from "../../connectors/errors.ts";
import { faultOf } from "../db/database.ts";
import { loadRun } from "./run-state.ts";
import { ensureCrmCopy, ensureState, countOf, countsOf } from "./schema.ts";
import { IN_PLACE, lastNightly, nextTry } from "./due.ts";
import { makeLog, consoleLog } from "./log.ts";
import { isObject, plain } from "./common.ts";
import { prefixOf, SAMPLE_CONNECTOR } from "./sources.ts";
import { searchSql } from "./upsert.ts";

export const STALE_HEARTBEAT_SECONDS = 60;
/** A loop says it lives this often, also while it waits for a slow page. */
const HEARTBEAT_MS = 15_000;
/** A page the CRM has not answered by then counts as no answer: it would hold the only copy for ever. */
const PAGE_LIMIT_MS = 5 * 60_000;
/** A copy goes on where it stopped within the same day; the daily copy starts a new one after that. */
const RESUME_HOURS = 20;
/** The end of a run whose group of people is no longer in the CRM. */
export const GROUP_GONE = "group-gone";
export const OPEN_STATE = 5;
export const OBJECTS: CopyObject[] = ["people", "clients", "needs"];
/** People, or clients, wait when more than one in five would go in one copy, and at least ten: a mistake in the CRM looks like that. */
const HOLD = { from: 10, oneIn: 5 };
export const waits = (gone: number, before: number) => gone >= HOLD.from && gone * HOLD.oneIn > before;

/** Each object: the connector's function, its input, the table, its key and the raw column that names the connector. */
export const LISTS: Record<
  CopyObject,
  { fn: keyof CrmLists; args: { state?: "open" | "all" }; table: string; key: string; raw: string }
> = {
  people: { fn: "listPeople", args: {}, table: "crm_person", key: "id", raw: "raw_list" },
  clients: { fn: "listClients", args: {}, table: "crm_company", key: "crm_id", raw: "raw" },
  needs: { fn: "listNeeds", args: { state: "open" }, table: "crm_opportunity", key: "crm_id", raw: "raw" }
};

import type { ZodType, output } from "zod";
import type { CopyRow } from "./upsert.ts";
import type { Rows } from "../db/database.ts";
import type { Database, Queryable, SyncRunRow } from "./schema.ts";
import type { LoopEnd, StepEnd } from "./run-state.ts";
export type CopyObject = "people" | "clients" | "needs";
/** What the copy asks of a CRM connector (server/connectors/contracts/crm.ts): the three lists, a page at a time. A
   connector is outside code: each page and each line is checked where it is read. */
export type ReadList = (input: {
  state?: "open" | "all";
  group?: string;
  after?: string;
}) => Promise<{ items: unknown[]; next?: unknown }>;
export type CrmLists = { listPeople: ReadList; listClients: ReadList; listNeeds: ReadList };
/** A group of people of the CRM, as the agency chose it. */
export type Group = { id: string; label: string };
/** Where a run is and its counters, as it saves them. */
export type Cursor = { object: CopyObject | "end"; after: string | null; pages: number };
export type Counts = {
  read: number;
  written: number;
  failed: number;
  pagesFailed: number;
  removed: number;
  /** this CRM's lines before the first page: new arrivals must not hide how many go */
  before?: number;
  /** the list was read to its end, with no failed page */
  whole?: true;
  /** a record had no number that could be read: who is not listed is not known */
  unnamed?: true;
};
export type Progress = {
  engine: "connector";
  connector: string;
  /** the only people it reads; null, or absent in a run of before: everybody */
  group?: Group | null;
  /** the schedule started it: its kind may be "first", when the first copy was not whole yet */
  scheduled?: true;
  objects: Record<CopyObject, Counts>;
  lastCode?: string;
  error?: string;
  reason?: string;
  /** with refused: the permissions the service did not give, in its own names */
  missing?: string[];
  /** the failures in a row of a paused run, and when the CRM is asked again */
  tries?: number;
  retryAt?: string;
};
/** What a loop keeps between its steps: the connector object of its first page, the mark of its keys, the failures in a row, and its stop. */
type Loop = { connector?: Partial<CrmLists> | null; prefix?: string; tries?: number; stopped?: Promise<void> };
/** Whose lines a row belongs to: the connector's name, and what goes before each number in its keys (sources.ts). */
type From = { connector: string; prefix?: string };
/** A run whose three lists were read to their end: how it was started and by whom, and how many lines of each list it wrote. */
export type WholeRun = { kind: string; by: string | null; wrote: Record<CopyObject, number> };
type Refusal = { code: string; retryAfter?: number; missing?: string[] };

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const hostOf = (site: string | null) => {
  try {
    return site ? new URL(/^[a-z]+:\/\//i.test(site) ? site : `https://${site}`).hostname : null;
  } catch {
    return null;
  }
};

/** A person of the contract as a row of crm_person: only the contract's fields. */
export function personRow(p: output<typeof personShape>, { connector, prefix = "" }: From) {
  const words = p.name.trim().split(/\s+/);
  const first = words.length > 1 ? words.slice(0, -1).join(" ") : words[0],
    last = words.length > 1 ? words[words.length - 1] : null;
  return {
    id: `candidate:${prefix}${p.id}`,
    kind: "candidate",
    crm_id: prefix + p.id,
    first_name: first,
    last_name: last,
    title: text(p.headline),
    town: text(p.location),
    emails: p.email ? [p.email] : [],
    skills: p.skills.length ? p.skills.join(", ") : null,
    tools: [],
    raw_list: { connector, id: p.id, name: p.name, positions: p.positions, history: p.history },
    name_search: plain(p.name),
    no_email: p.noEmail ?? null,
    no_calls: p.noCalls ?? null
  };
}
/** A client of the contract as a row of crm_company (state 1: a client). */
export function clientRow(c: output<typeof clientShape>, { connector, prefix = "" }: From) {
  const domain = hostOf(text(c.site));
  return {
    crm_id: prefix + c.id,
    name: c.name,
    state: 1,
    website: text(c.site),
    domain,
    domain_source: domain ? "website" : null,
    raw: { connector, id: c.id, own: c.own },
    name_search: plain(c.name)
  };
}
/** An open need of the contract as a row of crm_opportunity. */
export function needRow(n: output<typeof needShape>, { connector, prefix = "" }: From) {
  return {
    crm_id: prefix + n.id,
    title: n.title,
    state: OPEN_STATE,
    company_id: n.client ? prefix + n.client.id : null,
    description: text(n.description),
    crm_created_at: n.openedOn ? `${n.openedOn}T00:00:00Z` : null,
    raw: { connector, id: n.id, owner: n.owner, client: n.client ? n.client.name : null }
  };
}
/** The row of one line of a list, or null for a line outside the shape. */
const reader =
  <S extends ZodType>(
    shape: S,
    row: (line: output<S>, from: From) => CopyRow
  ): ((item: unknown, from: From) => CopyRow | null) =>
  (item, from) => {
    const line = shape.safeParse(item);
    return line.success ? row(line.data, from) : null;
  };
/* a field outside the shape (a gender, a birth date, an age) is dropped, never stored */
const ROW = {
  people: reader(personShape.strip(), personRow),
  clients: reader(clientShape.strip(), clientRow),
  needs: reader(needShape.strip(), needRow)
};

/**
 * Every line of one object of a connector, read page after page and checked as a run checks them: the rows a run writes.
 * A page that throws ends the read with that error; a line outside the shape is left out.
 */
export async function linesOf(c: CrmLists, object: CopyObject, name: string) {
  const L = LISTS[object];
  const rows: CopyRow[] = [];
  let after: string | null = null;
  do {
    const page: Awaited<ReturnType<ReadList>> = await c[L.fn]({ ...L.args, ...(after ? { after } : {}) });
    for (const item of page.items) {
      const row = ROW[object](item, { connector: name });
      if (row) rows.push(row);
    }
    after = typeof page.next === "string" && page.next ? page.next : null;
  } while (after);
  return rows;
}

const numbered = z.object({ id: idShape });
/** The key of a line whose record does not hold, when its number still does: the CRM lists it. */
const keyOf = (object: CopyObject, item: unknown, prefix: string) => {
  const { data } = numbered.safeParse(item);
  return data ? `${object === "people" ? "candidate:" : ""}${prefix}${data.id}` : null;
};

/** The columns each object writes (beside its key, synced_at and removed_at). */
const COLS = {
  people: {
    /* the two marks are written over by a rule of their own (MARKS) */
    insertOnly: ["id", "kind", "crm_id", "no_email", "no_calls"],
    cols: ["first_name", "last_name", "title", "town", "emails", "skills", "tools", "raw_list", "name_search"]
  },
  clients: {
    insertOnly: ["crm_id"],
    cols: ["name", "state", "website", "domain", "domain_source", "raw", "name_search"]
  },
  needs: { insertOnly: ["crm_id"], cols: ["title", "state", "company_id", "description", "crm_created_at", "raw"] }
};
/** A CRM that does not say it (a field hidden since, say) never clears a mark that is there: they would be written to again. */
const MARKS = [
  "no_email = coalesce(excluded.no_email, crm_person.no_email)",
  "no_calls = coalesce(excluded.no_calls, crm_person.no_calls)"
];
const q = (c: string) => `"${c}"`;
const personSearch = (s: string) =>
  searchSql({
    first: `${s}.first_name`,
    last: `${s}.last_name`,
    title: `${s}.title`,
    skills: `${s}.skills`,
    tools: `${s}.tools`,
    town: `${s}.town`,
    summary: "null"
  });

/** insert ... on conflict (key) do update: one statement a page; the rows travel as one json parameter. A line of another connector
    under the same key is left as it is, so the statement may touch fewer lines than it was given. */
export function upsertSql(object: CopyObject) {
  const L = LISTS[object],
    { insertOnly, cols } = COLS[object],
    all = [...insertOnly, ...cols],
    search = object === "people";
  const ins = [...all.map(q), "synced_at", ...(search ? ["search"] : [])].join(", ");
  const sel = [...all.map(c => `x.${q(c)}`), "now()", ...(search ? [personSearch("x")] : [])].join(", ");
  const upd = [
    ...cols.map(c => `${q(c)} = excluded.${q(c)}`),
    "synced_at = now()",
    "removed_at = null",
    ...(object === "needs" ? [] : ["missing_since = null"]),
    ...(search ? [...MARKS, `search = ${personSearch("excluded")}`] : [])
  ].join(", ");
  return `insert into ${L.table} (${ins}) select ${sel} from jsonb_populate_recordset(null::${L.table}, $1::jsonb) x on conflict (${q(L.key)}) do update set ${upd}
    where ${L.table}.${L.raw} ->> 'connector' is not distinct from excluded.${L.raw} ->> 'connector'`;
}

const firstCursor = (): Cursor => ({ object: OBJECTS[0], after: null, pages: 0 });
const noCounts = (): Counts => ({ read: 0, written: 0, failed: 0, pagesFailed: 0, removed: 0 });
const firstProgress = (connector: string, group: Group | null = null, scheduled = false): Progress => ({
  engine: "connector",
  connector,
  group,
  ...(scheduled ? { scheduled } : {}),
  objects: { people: noCounts(), clients: noCounts(), needs: noCounts() }
});
/** The cursor a run saved, or null when it saved none of this engine's. */
const isCursor = (v: unknown): v is Cursor => isObject(v) && (v.object === "end" || OBJECTS.some(o => o === v.object));
const isProgress = (v: unknown): v is Progress => isObject(v) && v.engine === "connector";
const codeOfError = (e: unknown) => {
  const { code } = faultOf(e);
  return typeof code === "string" && /^[a-z-]{2,30}$/.test(code) ? code : "internal";
};
/** What an error says beside its code. Its sentence is left where it is: it may quote a person. */
const factsSchema = z.object({
  retryAfter: z.number().min(1).optional().catch(undefined),
  missing: connectTestFailed.shape.missing.catch(undefined)
});
const refusalOf = (e: unknown): Refusal => ({ code: codeOfError(e), ...factsSchema.safeParse(e).data });
/** What the CRM may well answer a moment later. */
const PASSING = new Set(["unavailable", "rate-limited", "busy"]);
/** The plain reason of a run that read nothing, or that stopped because the CRM has no key now. */
const REASON: Record<string, string> = {
  "not-connected": "the CRM is waiting for its key",
  "not-found": "the CRM answered that a list is not there",
  refused: "the CRM refused the key",
  unavailable: "the CRM did not answer",
  "rate-limited": "the CRM asked to wait",
  busy: "the CRM is busy",
  invalid: "the CRM's answer was not in the contract's shape",
  internal: "the CRM connector failed",
  "not-wired": "no CRM connector is loaded",
  changed: "the CRM or its key was changed during the copy",
  [GROUP_GONE]: "the group of people to copy is no longer in the CRM"
};

export function createContractCopy({
  db,
  connector,
  name,
  log: sink = consoleLog,
  sleep = ms => realSleep(ms, undefined, { ref: false }),
  now = Date.now,
  keyTypedAt = async () => null,
  connectedAt = async () => null,
  passedAt = async () => null,
  zone = "UTC",
  group = async () => null,
  onWhole = async () => {},
  pageLimitMs = PAGE_LIMIT_MS
}: {
  db: Database;
  connector: Partial<CrmLists> | null | (() => Partial<CrmLists> | null | Promise<Partial<CrmLists> | null>);
  name: string;
  log?: import("./log.ts").Sink;
  sleep?: (ms: number) => Promise<unknown>;
  now?: () => number;
  /** when the key in use was typed: a run that ended before may have read another account */
  keyTypedAt?: () => Promise<string | null>;
  /** when this CRM was connected: its key typed, or itself picked; null when the server's own settings say both */
  connectedAt?: () => Promise<string | null>;
  /** when its key last passed a test; null when the last one failed */
  passedAt?: () => Promise<string | null>;
  /** the agency's time zone, for the hour of the daily copy */
  zone?: string;
  /** the group of people chosen now; null: everybody */
  group?: () => Promise<Group | null>;
  /** what follows a run that read its three lists to their end, in the transaction that ends it: both happen, or none */
  onWhole?: (tx: Queryable, run: WholeRun) => Promise<void>;
  pageLimitMs?: number;
}) {
  const lg = makeLog(sink);
  const getConnector = typeof connector === "function" ? connector : async () => connector;
  const active: Map<string, { stop: boolean; halt: () => void; done: Promise<void> }> =
    new Map(); /* run id -> { stop, done } of a loop of THIS process */

  /** Saves a step, or throws Superseded: the run was stopped, or another loop read this page before. `was` is the cursor read. */
  async function save(tx: Queryable, id: string, was: unknown, cursor: Cursor, progress: Progress) {
    const r = await tx.query(
      `update crm_sync_run set cursor = $2::jsonb, progress = $3::jsonb, heartbeat_at = now()
       where id = $1 and state = 'running' and cursor is not distinct from $4::jsonb`,
      [id, JSON.stringify(cursor), JSON.stringify(progress), was == null ? null : JSON.stringify(was)]
    );
    if (!r.rowCount) throw new Superseded();
  }
  const beat = (id: string) =>
    db
      .query("update crm_sync_run set heartbeat_at = now() where id = $1 and state = 'running'", [id])
      .catch(() => lg("run", "heartbeat-failed"));
  async function finish(id: string, state: SyncRunRow["state"], progress: Progress, on: Queryable = db) {
    const r = await on.query(
      "update crm_sync_run set state = $2, ended_at = now(), heartbeat_at = now(), progress = $3::jsonb where id = $1 and state = 'running'",
      [id, state, JSON.stringify(progress)]
    );
    if (r.rowCount)
      lg(
        "run",
        state === "done" ? "run-done" : state === "failed" ? "run-failed" : "run-stopped",
        Object.fromEntries(OBJECTS.map(o => [o, progress.objects[o].read]))
      );
    return r.rowCount > 0;
  }

  /** What the CRM answers, or "unavailable" when it takes longer than a page may. */
  async function inTime<T>(answer: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, no) => {
      timer = setTimeout(() => no(new ConnectorError("unavailable")), pageLimitMs);
    });
    try {
      return await Promise.race([answer, late]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Reads one page of the cursor's object. Answers { items } or { code }. */
  async function readPage(
    read: ReadList,
    object: CopyObject,
    after: string | null,
    only?: Group | null
  ): Promise<{ items: unknown[]; next: string | null; code?: undefined } | Refusal> {
    try {
      const answer = await inTime(
        read({
          ...LISTS[object].args,
          ...(object === "people" && only ? { group: only.id } : {}),
          ...(after ? { after } : {})
        })
      );
      const page = answer && typeof answer === "object" && Array.isArray(answer.items) ? answer : null;
      if (!page) return { code: "invalid" };
      return { items: page.items, next: typeof page.next === "string" && page.next ? page.next : null };
    } catch (e) {
      return refusalOf(e);
    }
  }

  /** This connector's lines of an object that are not removed. $1 is its name. */
  const live = (object: CopyObject) =>
    `removed_at is null and ${LISTS[object].raw} ->> 'connector' = $1${object === "people" ? " and kind = 'candidate'" : ""}`;

  /** Whether this run reads other people than the last one that read them all: whoever is outside was left out on purpose. */
  async function choseOthers(tx: Queryable, runId: string, now: Progress["group"]) {
    const { rows }: Rows<{ group: string | null }> = await tx.query(
      `select progress #>> '{group,id}' as "group" from crm_sync_run
       where id <> $1 and progress ->> 'connector' = $2 and progress #>> '{objects,people,whole}' = 'true'
         and progress #>> '{objects,people,read}' <> '0' and progress #> '{objects,people,unnamed}' is null
       order by started_at desc limit 1`,
      [runId, name]
    );
    return (rows[0]?.group ?? null) !== (now?.id ?? null);
  }

  /** The whole list was read: decides about the lines of this connector it no longer names. In the last page's transaction. */
  async function closeList(tx: Queryable, object: CopyObject, runId: string, progress: Progress) {
    const p = progress.objects[object];
    const { table } = LISTS[object];
    p.whole = true;
    if (!p.read) return lg(object, "list-empty", { before: p.before });
    if (p.unnamed) return;
    const gone = `${live(object)} and synced_at < (select started_at from crm_sync_run where id = $2)`;
    const chosen = object === "people" && (await choseOthers(tx, runId, progress.group));
    if (object !== "needs" && !chosen) {
      const n = await countOf(tx, `select count(*) as n from ${table} where ${gone}`, [name, runId]);
      if (waits(n, p.before ?? 0)) {
        await tx.query(`update ${table} set missing_since = coalesce(missing_since, now()) where ${gone}`, [
          name,
          runId
        ]);
        return lg(object, "removals-held", { gone: n, before: p.before });
      }
    }
    /* whoever was held before stays held: only a press removes them, or the choice of a group they are not in */
    const r = await tx.query(
      `update ${table} set removed_at = now() where ${gone}${object === "needs" || chosen ? "" : " and missing_since is null"}`,
      [name, runId]
    );
    p.removed += r.rowCount;
  }

  /**
   * Marks removed the invented lines of the sample connector the start seeded (raw.connector "sample") once another CRM's whole
   * list of the object was read: the lists then show that CRM's lines only. With the clients go the sample contacts of those
   * clients. Nothing is deleted: a later copy over the sample connector brings its lines back.
   */
  async function hideSample(tx: Queryable, object: CopyObject) {
    const L = LISTS[object];
    if (object === "clients")
      await tx.query(
        `update crm_contact set removed_at = now() where removed_at is null and raw ->> 'sample' = 'true' and company_id in (select crm_id from crm_company where raw ->> 'connector' = $1)`,
        [SAMPLE_CONNECTOR]
      );
    await tx.query(
      `update ${L.table} set removed_at = now() where removed_at is null and ${L.raw} ->> 'connector' = $1`,
      [SAMPLE_CONNECTOR]
    );
  }

  /** The connector now, and whether it is another object than the one of the loop's first page. */
  async function connectorNow(from: Loop): Promise<{ c: Partial<CrmLists> | null; changed: boolean }> {
    try {
      const c = await getConnector();
      if (from.connector === undefined) from.connector = c;
      return { c, changed: c !== from.connector };
    } catch {
      return { c: null, changed: false };
    }
  }
  async function changedEnd(id: string, progress: Progress): Promise<StepEnd> {
    lg("run", "changed");
    await finish(id, "failed", { ...progress, error: "changed", reason: REASON.changed });
    return { ended: true, state: "failed" };
  }

  /** One step: one page of the cursor's object, or the end. Answers { ended, state }. */
  async function step(id: string, from: Loop = {}): Promise<StepEnd> {
    const run = await loadRun(db, id);
    if (!run) throw new Error("no such run");
    if (run.state !== "running") return { ended: true, state: run.state };
    const cursor = isCursor(run.cursor) ? run.cursor : firstCursor();
    const progress = isProgress(run.progress) ? run.progress : firstProgress(name);
    if (cursor.object === "end") {
      const read = OBJECTS.reduce((n, o) => n + progress.objects[o].read, 0),
        failedPages = OBJECTS.reduce((n, o) => n + progress.objects[o].pagesFailed, 0);
      if (read === 0 && failedPages > 0) {
        const code = progress.lastCode || "internal";
        await finish(id, "failed", { ...progress, error: code, reason: REASON[code] || REASON.internal });
        return { ended: true, state: "failed" };
      }
      /* whose lines leave depends on which CRM is in use now, and the last page may have taken minutes */
      const atEnd = await connectorNow(from);
      if (atEnd.changed || !atEnd.c) return changedEnd(id, progress);
      const end = await kept(
        db.transaction(async tx => {
          /* the lines first, then the run: the order every writer of the copy takes them in */
          const { people, clients, needs } = progress.objects;
          if (people.whole && clients.whole && needs.whole)
            await onWhole(tx, {
              kind: run.kind,
              by: run.startedBy,
              wrote: { people: people.written, clients: clients.written, needs: needs.written }
            });
          if (!(await finish(id, "done", progress, tx))) throw new Superseded();
        })
      );
      return end.ended ? end : { ended: true, state: "done" };
    }
    const object = cursor.object,
      p = progress.objects[object];
    const nextObject = (): Cursor => ({ object: OBJECTS[OBJECTS.indexOf(object) + 1] ?? "end", after: null, pages: 0 });
    const { c, changed } = await connectorNow(from);
    if (changed) return changedEnd(id, progress);
    const read = c?.[LISTS[object].fn];
    const got =
      typeof read === "function"
        ? await readPage(input => read.call(c, input), object, cursor.after, progress.group)
        : ({ code: "not-wired" } satisfies Refusal);
    if (got.code === "not-connected") {
      await finish(id, "stopped", { ...progress, lastCode: got.code, reason: REASON[got.code] });
      return { ended: true, state: "stopped" };
    }
    if (got.code === "refused") {
      const { code, missing } = got;
      lg(object, code, { page: cursor.pages + 1 });
      await finish(id, "failed", {
        ...progress,
        error: code,
        lastCode: code,
        reason: REASON[code],
        ...(missing ? { missing } : {})
      });
      return { ended: true, state: "failed" };
    }
    if (got.code === "not-found" && object === "people" && progress.group) {
      lg(object, GROUP_GONE, { page: cursor.pages + 1 });
      await finish(id, "failed", { ...progress, error: GROUP_GONE, reason: REASON[GROUP_GONE] });
      return { ended: true, state: "failed" };
    }
    if (got.code !== undefined && PASSING.has(got.code)) {
      const tries = (from.tries ?? progress.tries ?? 0) + 1,
        wait = nextTry(tries, got.retryAfter);
      lg(object, got.code, { page: cursor.pages + 1, tries, wait });
      if (wait <= IN_PLACE) {
        from.tries = tries;
        await Promise.race([sleep(wait * 1000), ...(from.stopped ? [from.stopped] : [])]);
        return { ended: false, state: "running" };
      }
      /* asked to wait longer than a run is gone on with: nobody will try again */
      const again = wait < RESUME_HOURS * 3600 ? { retryAt: new Date(now() + wait * 1000).toISOString() } : {};
      await finish(id, "stopped", { ...progress, lastCode: got.code, reason: REASON[got.code], tries, ...again });
      return { ended: true, state: "stopped" };
    }
    from.tries = undefined;
    delete progress.tries;
    if (got.code !== undefined) {
      p.failed += 1;
      p.pagesFailed += 1;
      progress.lastCode = got.code;
      lg(object, "page-failed", { page: cursor.pages + 1 });
      lg(object, "list-incomplete", { read: p.read });
      return kept(save(db, id, run.cursor, nextObject(), progress));
    }
    /* by key: a page may name a record twice, and one statement cannot write a line twice. What it said last stays */
    const byKey: Map<unknown, CopyRow> = new Map(),
      listed: string[] = [];
    await ensureState(db);
    from.prefix ??= await db.transaction(tx => prefixOf(tx, name));
    const { prefix } = from;
    for (const item of got.items) {
      const row = ROW[object](item, { connector: name, prefix });
      if (!row) {
        const key = keyOf(object, item, prefix);
        if (key) listed.push(key);
        else p.unnamed = true;
        p.failed += 1;
        lg(object, "row-refused", {});
        continue;
      }
      byKey.set(row[LISTS[object].key], row);
    }
    const rows = [...byKey.values()];
    p.read += got.items.length;
    const listDone = !got.next;
    const end = await kept(
      db.transaction(async tx => {
        p.before ??= await countOf(tx, `select count(*) as n from ${LISTS[object].table} where ${live(object)}`, [
          name
        ]);
        if (rows.length) {
          const { rowCount } = await tx.query(upsertSql(object), [JSON.stringify(rows)]);
          p.written += rowCount;
          /* the key is another CRM's: its line stays, and this one counts as not read */
          p.failed += rows.length - rowCount;
          if (rowCount < rows.length) lg(object, "row-refused", { lines: rows.length - rowCount });
        }
        if (listed.length)
          await tx.query(
            `update ${LISTS[object].table} set synced_at = now(), removed_at = null${object === "needs" ? "" : ", missing_since = null"}
             where ${LISTS[object].raw} ->> 'connector' = $1 and ${LISTS[object].key} = any($2::text[])`,
            [name, listed]
          );
        if (listDone) {
          if (p.pagesFailed === 0) {
            await closeList(tx, object, id, progress);
            if (name !== SAMPLE_CONNECTOR) await hideSample(tx, object);
          } else lg(object, "list-incomplete", { read: p.read });
        }
        await save(
          tx,
          id,
          run.cursor,
          listDone ? nextObject() : { object, after: got.next, pages: cursor.pages + 1 },
          progress
        );
      })
    );
    if (listDone && !end.ended)
      lg(object, "list-read", { read: p.read, written: p.written, failed: p.failed, removed: p.removed });
    return end;
  }

  /** Calls the next step until the run ends or is stopped; `maxSteps` leaves a run half-way (a test's way). */
  async function runLoop(id: string, { maxSteps = Infinity }: { maxSteps?: number } = {}): Promise<LoopEnd> {
    const running = active.get(id);
    if (running) return running.done.then(() => ({ ended: false, state: "running", steps: 0 }));
    let loopDone = () => {};
    const done: Promise<void> = new Promise(res => {
      loopDone = res;
    });
    let halt = () => {};
    const stopped: Promise<void> = new Promise(res => {
      halt = res;
    });
    const rec = { stop: false, halt, done };
    active.set(id, rec);
    const beats = setInterval(() => beat(id), HEARTBEAT_MS);
    beats.unref?.();
    const from: Loop = { stopped };
    let steps = 0;
    try {
      for (;;) {
        if (rec.stop) {
          const run = await loadRun(db, id);
          await db.query(
            "update crm_sync_run set state = 'stopped', ended_at = now(), heartbeat_at = now() where id = $1 and state = 'running'",
            [id]
          );
          if (run && run.state === "running") lg("run", "run-stopped");
          return { ended: true, state: "stopped", steps };
        }
        if (steps >= maxSteps) return { ended: false, state: "running", steps };
        let r;
        try {
          r = await step(id, from);
        } catch (e) {
          lg("run", "step-failed", {});
          const run = await loadRun(db, id).catch(() => null);
          const progress = isProgress(run?.progress) ? run.progress : firstProgress(name);
          await finish(id, "failed", {
            ...progress,
            error: "internal",
            reason: "the copy could not write its lines"
          }).catch(() => {});
          return { ended: true, state: "failed", steps };
        }
        steps++;
        if (r.ended) return { ended: true, state: r.state, steps };
      }
    } finally {
      clearInterval(beats);
      active.delete(id);
      loopDone();
    }
  }

  let lastLaunch: Promise<LoopEnd | undefined> = Promise.resolve(undefined);
  const launch = (id: string) => runLoop(id).catch(() => undefined);

  const isOwn = (progress: unknown): progress is Progress => isProgress(progress) && progress.connector === name;
  /** Whether a run reads the people chosen now. */
  const isChosen = async (progress: Progress) => (progress.group?.id ?? null) === ((await group())?.id ?? null);
  type Live = Pick<SyncRunRow, "id" | "progress"> & { stale: boolean; old: boolean };
  const RESUME_SQL = `now() - make_interval(hours => ${RESUME_HOURS})`;
  async function liveRun() {
    const { rows }: Rows<Live> = await db.query(
      `select id, progress, heartbeat_at < now() - make_interval(secs => ${STALE_HEARTBEAT_SECONDS}) as stale,
        heartbeat_at <= greatest(${RESUME_SQL}, $1::timestamptz) as old from crm_sync_run where state = 'running' limit 1`,
      [await keyTypedAt()]
    );
    return rows[0];
  }
  /**
   * Takes up the run a restart left behind: "resumed", or "ended" for a run of another CRM or of another group, whose place says
   * nothing about this one's lists, and for one left behind too long ago, or before the key in use was typed. Null when it still runs, here or in another process.
   */
  async function takeUp(run: Live): Promise<"resumed" | "ended" | null> {
    if (!run.stale || active.has(run.id)) return null;
    const own = isOwn(run.progress) && !run.old && (await isChosen(run.progress));
    const r = await db.query(
      `update crm_sync_run set heartbeat_at = now()${own ? "" : ", state = 'stopped', ended_at = heartbeat_at"}
      where id = $1 and state = 'running' and heartbeat_at < now() - make_interval(secs => ${STALE_HEARTBEAT_SECONDS})`,
      [run.id]
    );
    if (!r.rowCount) return null;
    lg("run", "stalled");
    lg("run", own ? "run-resumed" : "run-stopped");
    return own ? "resumed" : "ended";
  }

  /** Ends a run of another CRM than the one in use, or of another group than the one chosen now. Its loop finds that out when it saves
      its page, and writes none of it. */
  async function giveWay(run: Live): Promise<"ended" | null> {
    if (!isProgress(run.progress) || (isOwn(run.progress) && (await isChosen(run.progress)))) return null;
    const r = await db.query(
      "update crm_sync_run set state = 'stopped', ended_at = now() where id = $1 and state = 'running'",
      [run.id]
    );
    if (r.rowCount) lg("run", "run-stopped");
    return r.rowCount ? "ended" : null;
  }

  /** The newest run, when it is one of this CRM's that stopped at its place. */
  async function newest() {
    const {
      rows: [last]
    }: Rows<Pick<SyncRunRow, "id" | "state" | "progress"> & { fresh: boolean }> = await db.query(
      `select id, state, progress, ended_at > greatest(${RESUME_SQL}, $1::timestamptz) as fresh
       from crm_sync_run order by started_at desc limit 1`,
      [await keyTypedAt()]
    );
    if (last?.state !== "stopped" || !isOwn(last.progress)) return null;
    return { ...last, progress: last.progress, fresh: last.fresh && (await isChosen(last.progress)) };
  }
  /** Goes on with a stopped run. Why it stopped goes with the stop: a run that then ends well must not carry it. */
  async function goOn(id: string, ...also: "tries"[]) {
    const r = await db.query(
      `update crm_sync_run set state = 'running', ended_at = null, heartbeat_at = now(),
         progress = progress - $2::text[] where id = $1 and state = 'stopped'`,
      [id, ["reason", "lastCode", "retryAt", ...also]]
    );
    if (r.rowCount) lg("run", "run-resumed");
    return r.rowCount > 0;
  }

  /** The first copy that was not whole yet: what its user was told still holds for the next one. */
  async function firstDue(): Promise<{ by: string | null } | null> {
    const {
      rows: [last]
    }: Rows<{ kind: string; by: string | null; whole: boolean }> = await db.query(
      `select kind, started_by as by, state = 'done' and ${OBJECTS.map(o => `coalesce(progress #>> '{objects,${o},whole}' = 'true', false)`).join(" and ")} as whole
       from crm_sync_run where progress ->> 'connector' = $1 order by started_at desc limit 1`,
      [name]
    );
    return last?.kind === "first" && !last.whole ? last : null;
  }

  async function start({
    kind = "manual",
    by = null,
    autorun = true
  }: {
    kind?: string;
    by?: string | null;
    autorun?: boolean;
  } = {}): Promise<{ started: true; id: string } | { started: false; reason: string }> {
    if (!["first", "manual", "nightly"].includes(kind)) return { started: false, reason: "invalid" };
    await ensureCrmCopy(db);
    let id: string | null = null;
    try {
      const live = await liveRun();
      if (live) {
        const taken = (await takeUp(live)) ?? (await giveWay(live));
        if (!taken) return { started: false, reason: "already-running" };
        if (taken === "resumed") id = live.id;
      }
      /* the night reads everything anew: a place kept since yesterday says nothing of who left meanwhile */
      const last = id || kind === "nightly" ? null : await newest();
      if (last?.fresh && (await goOn(last.id, "tries"))) id = last.id;
      if (id && kind === "first")
        await db.query("update crm_sync_run set kind = 'first', started_by = $2 where id = $1", [id, by]);
      if (!id) {
        const scheduled = kind === "nightly";
        const first = kind === "first" ? null : await firstDue();
        if (first) {
          kind = "first";
          by = first.by;
        }
        id = randomUUID();
        await db.query(
          "insert into crm_sync_run (id, kind, started_by, state, cursor, progress) values ($1, $2, $3, 'running', $4::jsonb, $5::jsonb)",
          [id, kind, by, JSON.stringify(firstCursor()), JSON.stringify(firstProgress(name, await group(), scheduled))]
        );
        lg("run", "run-started");
      }
    } catch (e) {
      if (faultOf(e).pgCode === "23505") return { started: false, reason: "already-running" };
      throw e;
    }
    if (autorun) lastLaunch = launch(id);
    return { started: true, id };
  }

  async function stop() {
    await ensureCrmCopy(db);
    const {
      rows: [run]
    }: Rows<{ id: string }> = await db.query(
      "select id from crm_sync_run where state = 'running' and progress ->> 'connector' = $1 limit 1",
      [name]
    );
    if (!run) return { stopped: false, reason: "not-running" };
    const rec = active.get(run.id);
    if (rec) {
      rec.stop = true;
      rec.halt();
      await rec.done;
    } else {
      await db.query(
        "update crm_sync_run set state = 'stopped', ended_at = now(), heartbeat_at = now() where id = $1 and state = 'running'",
        [run.id]
      );
      lg("run", "run-stopped");
    }
    return { stopped: true };
  }

  /** Whether the copy of the last night is still to be made. Never on the day a CRM is connected, when somebody may still be choosing
      whom to copy; and never again with a key the CRM refused, until it passed a test. */
  async function nightDue(at: number) {
    if (name === SAMPLE_CONNECTOR) return false;
    const night = lastNightly(new Date(at), zone);
    if (Date.parse((await connectedAt()) ?? "") > night.getTime()) return false;
    const {
      rows: [last]
    }: Rows<{ made: boolean; refused: boolean; endedAt: string | null }> = await db.query(
      `select started_at >= $2 or (state = 'done' and ended_at >= $2) as made, progress ->> 'error' = 'refused' as refused, ended_at
       from crm_sync_run where progress ->> 'connector' = $1 order by started_at desc limit 1`,
      [name, night]
    );
    if (last?.made) return false;
    return !last?.refused || Date.parse((await passedAt()) ?? "") > Date.parse(last.endedAt ?? "");
  }
  /** The schedule's call: goes on with a run a restart left behind; else, with `nightly`, starts the copy of the night when it is due;
      else goes on with a paused run whose time came. */
  async function tick({
    nightly = false,
    autorun = true,
    at = now()
  }: {
    nightly?: boolean;
    autorun?: boolean;
    at?: number;
  } = {}): Promise<{ resumed: string | null; started: string | null }> {
    await ensureCrmCopy(db);
    const run = await liveRun();
    let id: string | null = null;
    if (run) {
      const taken = await takeUp(run);
      if (!taken) return { resumed: null, started: null };
      if (taken === "resumed") id = run.id;
    }
    if (!id && nightly && (await nightDue(at))) {
      const s = await start({ kind: "nightly", by: "schedule", autorun });
      return { resumed: null, started: s.started ? s.id : null };
    }
    if (!run) {
      const last = await newest(),
        due = Date.parse(last?.progress.retryAt ?? "") <= at;
      if (last?.fresh && due && (await goOn(last.id))) id = last.id;
      /* the server was off for too long, or the key is another one: nobody goes on with it, and the screens must not say so */ else if (
        last?.progress.retryAt &&
        !last.fresh
      )
        await db.query("update crm_sync_run set progress = progress - 'retryAt' where id = $1 and state = 'stopped'", [
          last.id
        ]);
    }
    if (id && autorun) lastLaunch = launch(id);
    return { resumed: id, started: null };
  }

  /** This CRM's running run, its last run that ended, and its lines not marked removed, per object. */
  async function status() {
    const cols = "id, kind, state, started_at, ended_at, heartbeat_at, progress";
    const running: Promise<Rows<SyncRunRow>> = db.query(
      `select ${cols} from crm_sync_run where state = 'running' and progress ->> 'connector' = $1 limit 1`,
      [name]
    );
    const before: Promise<Rows<SyncRunRow>> = db.query(
      `select ${cols} from crm_sync_run where state <> 'running' and progress ->> 'connector' = $1
       order by ended_at desc nulls last limit 1`,
      [name]
    );
    const [
      {
        rows: [run]
      },
      {
        rows: [last]
      },
      counts
    ] = await Promise.all([
      running,
      before,
      countsOf(
        db,
        OBJECTS,
        `select 'people' as object, count(*) as n from crm_person where removed_at is null and raw_list ->> 'connector' = $1
        union all select 'clients', count(*) from crm_company where removed_at is null and raw ->> 'connector' = $1
        union all select 'needs', count(*) from crm_opportunity
          where removed_at is null and state = ${OPEN_STATE} and raw ->> 'connector' = $1`,
        [name]
      )
    ]);
    return { run: run ?? null, last: last ?? null, counts };
  }

  const idle = () => lastLaunch;
  return { start, stop, tick, status, runLoop, step, idle };
}

class Superseded extends Error {}
/** How a step ends once its page is saved: the loop goes on, or ends when the run is no longer its own. */
const kept = (saved: Promise<void>): Promise<StepEnd> =>
  saved.then(
    () => ({ ended: false, state: "running" }),
    e => {
      if (!(e instanceof Superseded)) throw e;
      return { ended: true, state: "stopped" };
    }
  );
