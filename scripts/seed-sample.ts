#!/usr/bin/env node
/* node scripts/seed-sample.ts [--database <name or postgres address>] [--report]
   Writes the invented sample of the agency (sample/state/*.json: every person, company, address and message is invented) into the
   table app_state, once, on a database with no record of its own: the need with its 4 criteria, its searches and found people, one sequence with
   enrolments, the Inbox's threads with replies and one application, notes, one duplicate pair and the Home figures. In the same
   transaction it writes the sample CRM (connectors/crm/sample) into the CRM copy's tables: its people, clients and open requests as
   the rows "Copy now" writes over that connector (crm_person, crm_company, crm_opportunity: same ids, same shapes), then, on those ids,
   the clients' town, country and sector and their contacts (sample/crm/clients.json, crm_contact) and the requests' reference, contact,
   place and area (sample/crm/requests.json), columns the copy does not write. The copy's reads (People, the clients list, the client
   cards and the open requests of New need) find them; a database without those tables gets none.

   Dates: the sample is written as it stands on its own day, SAMPLE_DAY, and every date in it (a time "2026-12-07T08:00:00Z",
   a day "2026-12-07", a day in words "18 December") is moved by the days from SAMPLE_DAY to the day it is written: a new
   installation finds replies of today and a need that closes in ten days, never a sample frozen in December 2026.

   Once: the sample is written only while the database holds no record of its own and no mark "@server/sample-seeded"
   (server/app/usecases/setup/start.ts mayAddSample); then every document, that mark and the CRM copy's lines are written in one
   transaction. A page's draft or a tested service does not count and stays as it is. Any later run writes nothing, so records a
   person made are never mixed with invented ones, and a sample a person has emptied by hand comes not back. "Clear sample data" takes
   the mark away with the rest (server/app/usecases/setup/clear-sample.ts): the sample can then be asked for again.
   A file of sample/state is { key, v, d } (a page document: the page reads the envelope { v, d }, public/app/ui/store.ts get) or
   { key, value } (a server row, written as it is); each need of x.needs is written with seed "sample". A key "nameText" of a file is written as "name": a label that is not a person or a
   company (a search, a sequence, a language), which scripts/check-invented.ts would read as one.

   --database: a name (on the server of DATABASE_URL) or a whole postgres address; without it, the environment's DATABASE_URL.
   --report: after the write, the figures read back by one query: open needs, people of the need, replies waiting, sequences, duplicate pairs.
   Prints "seed-sample: wrote <n> documents" and "seed-sample: wrote <p> people, <n> clients, <m> contacts and <k> open requests into the CRM copy", or
   "seed-sample: wrote nothing (...)". Never prints the address. Exit 0, or 1 on an error.
   Also used by the runner of the journeys: import { seedSample } from "./seed-sample.ts"; await seedSample(db) with a pg Pool or
   Client. No start calls it. */

import type { Queryable, Rows } from "../server/app/db/database.ts";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { STATE_SQL } from "../server/app/crm-copy/schema.ts";
import { OBJECTS, linesOf, upsertSql } from "../server/app/crm-copy/contract-copy.ts";
import { SAMPLE_CONNECTOR } from "../server/app/crm-copy/sources.ts";
import { createSample } from "../connectors/crm/sample/index.ts";
import { testDatabaseUrl } from "../server/app/db/test-server.ts";
import { dayIn } from "../server/app/usecases/campaigns/clock.ts";
import { CLEARED_BY, MARK, mayAddSample } from "../server/app/usecases/setup/start.ts";
import { loadSettings } from "../server/settings/load.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const STATE_DIR = path.join(ROOT, "sample", "state");
export const CRM_FILE = path.join(ROOT, "sample", "crm", "clients.json");
export const REQUESTS_FILE = path.join(ROOT, "sample", "crm", "requests.json");
export { MARK };
const BY = "seed-sample";
export const SAMPLE_CRM = SAMPLE_CONNECTOR; /* the copy's lines carry it (raw.connector) */
const LOCK = 7314260; /* one seeder at a time on a database */

export type JsonObject = { [key: string]: Json };
export type JsonArray = Array<Json>;
export type Json = string | number | boolean | null | JsonObject | JsonArray;
const isObject = (v: Json | undefined): v is JsonObject => !!v && typeof v === "object" && !Array.isArray(v);

const named = (v: Json): Json =>
  Array.isArray(v)
    ? v.map(named)
    : v && typeof v === "object"
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k === "nameText" ? "name" : k, named(x)]))
      : v;

/** The sample's own day: its dates are written as they stand on this day, then moved to the day of the write (movedBy). */
export const SAMPLE_DAY = "2026-12-08";
const MONTHS = "January February March April May June July August September October November December".split(" ");
const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z)?$/;
const IN_WORDS = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join("|")})\\b`, "g");

/**
 * The whole days from SAMPLE_DAY to the day of `now` in the time zone of the settings' sending_hours, as the Sequences screen
 * counts its days.
 */
export const daysFrom = (now: Date, zone: string = loadSettings().sending_hours.time_zone) =>
  Math.round((Date.parse(dayIn(now, zone)) - Date.parse(SAMPLE_DAY)) / 864e5);

/**
 * `v` with every date in it moved by `days`, each written as it was (a time keeps its form, a day in words its words). A day
 * in words names no year: the one within six months of SAMPLE_DAY.
 */
export function movedBy(v: Json, days: number): Json {
  if (!days) return v;
  if (Array.isArray(v)) return v.map(x => movedBy(x, days));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, movedBy(x, days)]));
  if (typeof v !== "string") return v;
  const by = (d: Date) => new Date(d.getTime() + days * 864e5);
  if (ISO.test(v)) {
    const iso = by(new Date(v.length === 10 ? `${v}T00:00:00Z` : v)).toISOString();
    return v.length === 10 ? iso.slice(0, 10) : iso.slice(0, v.length - 1) + "Z";
  }
  const [year, month] = SAMPLE_DAY.split("-").map(Number);
  return v.replace(IN_WORDS, (_, day, name) => {
    const m = MONTHS.indexOf(name),
      y = m + 1 - month > 6 ? year - 1 : month - (m + 1) > 6 ? year + 1 : year,
      d = by(new Date(Date.UTC(y, m, Number(day))));
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  });
}

/** Whether the sample agency (its people, its need, its clients) is offered: only when the settings name the sample CRM
    connector. Settings that name another CRM show that CRM's own people and no sample. */
export const seedsFor = (settings: { connectors?: { crm?: string } } | null | undefined) =>
  settings?.connectors?.crm === SAMPLE_CRM;

/** The rows of the sample: [{ key, value }], in the order of the file names. */
export function sampleRows(dir: string = STATE_DIR): { key: string; value: Json }[] {
  return readdirSync(dir)
    .filter(f => f.endsWith(".json"))
    .sort()
    .map(f => {
      const j = JSON.parse(readFileSync(path.join(dir, f), "utf8"));
      if (typeof j.key !== "string" || !j.key) throw new Error(`seed-sample: ${f} names no key`);
      if ("v" in j) return { key: j.key, value: { v: j.v, d: named(j.d) } };
      if ("value" in j) return { key: j.key, value: named(j.value) };
      throw new Error(`seed-sample: ${f} holds neither { v, d } nor value`);
    });
}

export type Conn = { query: Queryable["query"] };
export type Pool = Conn & { totalCount?: number; connect?: () => Promise<Conn & { release(): void }> };
/** Other files or another day than the sample's own and today. */
export type Given = { dir?: string; crmFile?: string; requestsFile?: string; now?: Date };
export type Wrote = {
  wrote: number;
  why?: string;
  people?: number;
  companies?: number;
  contacts?: number;
  requests?: number;
};
/** Writes the sample when it may still be added, in a transaction of its own. Answers { wrote: <n>, why? }. */
export async function seedSample(pool: Pool | import("pg").Client, given: Given = {}): Promise<Wrote> {
  /* a pg Pool lends one connection for the transaction; a Client is that connection */
  const lent =
      "totalCount" in pool && typeof pool.totalCount === "number" && pool.connect ? await pool.connect() : null,
    db = lent ?? pool;
  try {
    return await seedOn(db, given);
  } finally {
    lent?.release();
  }
}

/** The columns of the sample files the copy does not write, keyed by the sample CRM's ids: the clients' town, country and sector
    and their contacts (sample/crm/clients.json), the open requests' reference, contact, place and area (sample/crm/requests.json). */
export function crmExtras(file: string = CRM_FILE, requestsFile: string = REQUESTS_FILE) {
  const j = JSON.parse(readFileSync(file, "utf8")),
    r = JSON.parse(readFileSync(requestsFile, "utf8"));
  const companies: { crm_id: string; town: string | null; country: string | null; expertise_area: string | null }[] =
    [];
  const contacts: {
    crm_id: string;
    company_id: string;
    first_name: string | null;
    last_name: string | null;
    role: string | null;
    department: string | null;
    email: string | null;
    town: string | null;
    country: string | null;
    raw: { sample: boolean };
  }[] = [];
  for (const c of j.companies ?? []) {
    companies.push({
      crm_id: c.crmId,
      town: c.town ?? null,
      country: c.country ?? null,
      expertise_area: c.sector ?? null
    });
    for (const k of c.contacts ?? [])
      contacts.push({
        crm_id: k.crmId,
        company_id: c.crmId,
        first_name: k.firstName ?? null,
        last_name: k.lastName ?? null,
        role: k.role ?? null,
        department: k.department ?? null,
        email: k.email ?? null,
        town: k.town ?? null,
        country: k.country ?? null,
        raw: { sample: true }
      });
  }
  const requests = (r.requests ?? []).map(
    (x: { crmId: string; reference?: string; contactId?: string; place?: string; expertiseArea?: string }) => ({
      crm_id: x.crmId,
      reference: x.reference ?? null,
      contact_id: x.contactId ?? null,
      place: x.place ?? null,
      expertise_area: x.expertiseArea ?? null
    })
  );
  return { companies, contacts, requests };
}

/* Writes the sample CRM into the CRM copy's tables (made by the database steps); a database without those tables gets none.
   The people, clients and open requests are the rows "Copy now" writes over the sample connector (contract-copy.ts linesOf and
   upsertSql, connector name "sample"): same ids, same shapes, so a copy afterwards finds each line and doubles none. */
async function seedCrm(db: Conn, file: string, requestsFile: string) {
  const {
    rows: [t]
  }: Rows<{ held: boolean }> = await db.query(
    `select ${["crm_person", "crm_company", "crm_contact", "crm_opportunity"].map(n => `to_regclass('${n}') is not null`).join(" and ")} as held`
  );
  if (!t.held) return { people: 0, companies: 0, contacts: 0, requests: 0 };
  const crm = createSample();
  const n: { [object: string]: number } = {};
  for (const object of OBJECTS) {
    const rows = await linesOf(crm, object, SAMPLE_CRM);
    if (rows.length) await db.query(upsertSql(object), [JSON.stringify(rows)]);
    n[object] = rows.length;
  }
  const x = crmExtras(file, requestsFile);
  await db.query(
    `update crm_company c set town = x.town, country = x.country, expertise_area = x.expertise_area
    from jsonb_to_recordset($1::jsonb) as x(crm_id text, town text, country text, expertise_area text) where c.crm_id = x.crm_id`,
    [JSON.stringify(x.companies)]
  );
  await db.query(
    `insert into crm_contact (crm_id, company_id, first_name, last_name, role, department, email, town, country, raw, crm_created_at, crm_updated_at)
    select crm_id, company_id, first_name, last_name, role, department, email, town, country, raw, now(), now()
    from jsonb_to_recordset($1::jsonb) as x(crm_id text, company_id text, first_name text, last_name text, role text, department text, email text, town text, country text, raw jsonb)
    on conflict (crm_id) do nothing`,
    [JSON.stringify(x.contacts)]
  );
  await db.query(
    `update crm_opportunity o set reference = x.reference, contact_id = x.contact_id, place = x.place, expertise_area = x.expertise_area
    from jsonb_to_recordset($1::jsonb) as x(crm_id text, reference text, contact_id text, place text, expertise_area text) where o.crm_id = x.crm_id`,
    [JSON.stringify(x.requests)]
  );
  return { people: n.people, companies: n.clients, contacts: x.contacts.length, requests: n.needs };
}

/** Writes the sample in the caller's transaction: takes the lock, asks mayAddSample, writes the rows, the mark and the CRM
    copy's lines. The table app_state must be there. Anything it throws is the caller's to roll back. */
async function writeSample(
  tx: Conn,
  { dir = STATE_DIR, crmFile = CRM_FILE, requestsFile = REQUESTS_FILE, now = new Date() }: Given = {}
): Promise<Wrote> {
  await tx.query("select pg_advisory_xact_lock($1)", [LOCK]);
  if (!(await mayAddSample(tx))) return { wrote: 0, why: "the database already holds the app's documents" };
  const days = daysFrom(now);
  /* each need of the sample carries seed "sample": the page hides it once the settings name another CRM (public/app/ui/data.ts) */
  const rows = sampleRows(dir)
    .map(r =>
      r.key === "x.needs" && isObject(r.value) && Array.isArray(r.value.d)
        ? { ...r, value: { ...r.value, d: r.value.d.map(n => (isObject(n) ? { ...n, seed: SAMPLE_CRM } : n)) } }
        : r
    )
    .map(r => ({ ...r, value: movedBy(r.value, days) }));
  const all = [...rows, { key: MARK, value: { at: new Date().toISOString(), keys: rows.map(r => r.key) } }];
  await tx.query(
    `insert into app_state (key, value, updated_by) select k, v::jsonb, $3 from unnest($1::text[], $2::text[]) t(k, v)
     on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by where app_state.updated_by = $4`,
    [all.map(r => r.key), all.map(r => JSON.stringify(r.value)), BY, CLEARED_BY]
  );
  return { wrote: rows.length, ...(await seedCrm(tx, crmFile, requestsFile)) };
}

/** The write with its own table, begin and commit. */
async function seedOn(db: Conn, given: Given) {
  await db.query(STATE_SQL);
  await db.query("begin");
  try {
    const r = await writeSample(db, given);
    await db.query("commit");
    return r;
  } catch (e) {
    await db.query("rollback").catch(() => {});
    throw e;
  }
}

/** The figures of the sample read back by one query: the same definitions as docs/CONTRACT.md's shared numbers where it has one. */
export const REPORT_SQL = `select
  (select count(*)::int from app_state s, jsonb_array_elements(case when jsonb_typeof(s.value->'d') = 'array' then s.value->'d' else '[]'::jsonb end) n
     where s.key = 'x.needs' and coalesce(n->>'state', '') <> 'closed') as open_needs,
  (select count(*)::int from app_state s, jsonb_array_elements(coalesce(s.value->'d'->'people', '[]'::jsonb)) p where s.key = 'data') as people,
  (select count(*)::int from app_state s, jsonb_each(coalesce(s.value->'d'->'c', '{}'::jsonb)) c
     where s.key = 'x.inbox' and c.value->>'status' = 'waiting' and coalesce(c.value->>'snooze', '') = '' and coalesce((c.value->>'archived')::boolean, false) = false) as replies_waiting,
  (select coalesce(jsonb_array_length(s.value->'d'->'list'), 0)::int from app_state s where s.key = 'x.sequences') as sequences,
  (select count(*)::int from app_state where left(key, 22) = '@server/crm-doubles.p.') as duplicate_pairs`;

export async function report(db: Conn) {
  const answer: Rows<{
    open_needs: number;
    people: number;
    replies_waiting: number;
    sequences: number | null;
    duplicate_pairs: number;
  }> = await db.query(REPORT_SQL);
  const r = answer.rows[0];
  return `seed-sample report: open needs ${r.open_needs}, people of the need ${r.people}, replies waiting ${r.replies_waiting}, sequences ${r.sequences ?? 0}, duplicate pairs ${r.duplicate_pairs}`;
}

async function main(argv: string[]) {
  const at = argv.indexOf("--database");
  const given = at >= 0 ? argv[at + 1] : null;
  if (at >= 0 && (!given || given.startsWith("--"))) {
    console.log("usage: node scripts/seed-sample.ts [--database <name or postgres address>] [--report]");
    return 2;
  }
  if (given && !given.includes("://") && !/^[a-z_][a-z0-9_]{0,62}$/.test(given)) {
    console.log("seed-sample: a database name is a to z, 0 to 9 and _");
    return 2;
  }
  const url = given ? (given.includes("://") ? given : testDatabaseUrl(given)) : process.env.DATABASE_URL;
  if (!url) {
    console.log("seed-sample: no database: give --database <name> or set DATABASE_URL");
    return 2;
  }
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: url });
  try {
    await db.connect();
    const r = await seedSample(db);
    console.log(r.wrote ? `seed-sample: wrote ${r.wrote} documents` : `seed-sample: wrote nothing (${r.why})`);
    if (r.wrote)
      console.log(
        `seed-sample: wrote ${r.people} people, ${r.companies} clients, ${r.contacts} contacts and ${r.requests} open requests into the CRM copy`
      );
    if (argv.includes("--report")) console.log(await report(db));
    return 0;
  } catch (e) {
    console.log(`seed-sample: failed (${Reflect.get(Object(e), "code") ?? Reflect.get(Object(e), "name") ?? "error"})`);
    return 1;
  } finally {
    await db.end().catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  process.exitCode = await main(process.argv.slice(2));
