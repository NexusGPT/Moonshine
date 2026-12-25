/*
   The server makes the tables when they are absent: `create ... if not exists`, once a process, AT ITS START (prepareTables, called by
   server/server.ts in the background, never holding the start); a request that comes before that work ended waits for it once, and
   after it no request runs a create statement. The same holds for the app's key-value table app_state (ensureState). */

import { faultOf } from "../db/database.ts";

/** The rows of the copy's tables as a statement answers them (wire names; a moment is an ISO text, a jsonb value is
   unknown until its reader takes it). A read picks the columns its statement selects. */
export type PersonKind = "candidate" | "resource";
export type CompanyRow = {
  crmId: string;
  name: string;
  state: number | null;
  town: string | null;
  country: string | null;
  website: string | null;
  domain: string | null;
  domainSource: "website" | "contacts" | null;
  expertiseArea: string | null;
  phone: string | null;
  staff: string | null;
  mainManagerId: string | null;
  agencyId: string | null;
  parentCompanyId: string | null;
  crmCreatedAt: string | null;
  crmUpdatedAt: string | null;
  raw: unknown;
  nameSearch: string;
  syncedAt: string;
  detailSyncedAt: string | null;
  removedAt: string | null;
  missingSince: string | null;
};
export type ContactRow = {
  crmId: string;
  companyId: string | null;
  firstName: string | null;
  lastName: string | null;
  role: string | null;
  department: string | null;
  email: string | null;
  phone: string | null;
  state: number | null;
  town: string | null;
  country: string | null;
  mainManagerId: string | null;
  crmCreatedAt: string | null;
  crmUpdatedAt: string | null;
  raw: unknown;
  syncedAt: string;
  removedAt: string | null;
};
export type OpportunityRow = {
  crmId: string;
  reference: string | null;
  title: string;
  state: number | null;
  typeOf: number | null;
  companyId: string | null;
  contactId: string | null;
  mainManagerId: string | null;
  place: string | null;
  startDate: string | null;
  endDate: string | null;
  duration: string | null;
  answerDate: string | null;
  closingDate: string | null;
  expertiseArea: string | null;
  activityAreas: unknown;
  tools: unknown;
  description: string | null;
  activePositionings: number | null;
  crmCreatedAt: string | null;
  crmUpdatedAt: string | null;
  raw: unknown;
  syncedAt: string;
  detailSyncedAt: string | null;
  removedAt: string | null;
};
export type PersonRow = {
  id: string;
  kind: PersonKind;
  crmId: string;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  town: string | null;
  country: string | null;
  state: number | null;
  typeOf: number | null;
  emails: unknown;
  phones: unknown;
  linkedinUrl: string | null;
  availability: string | null;
  realAvailability: string | null;
  experience: number | null;
  skills: string | null;
  tools: unknown;
  languages: unknown;
  diplomas: unknown;
  expertiseAreas: unknown;
  activityAreas: unknown;
  mobilityAreas: unknown;
  source: unknown;
  evaluations: unknown;
  doNotContact: boolean;
  /** opted out of e-mail; null: the CRM or the file does not say */
  noEmail: boolean | null;
  /** asked not to be called; null as above */
  noCalls: boolean | null;
  mainManagerId: string | null;
  hrManagerId: string | null;
  agencyId: string | null;
  summary: string | null;
  description: string | null;
  training: string | null;
  comments: string | null;
  crmCreatedAt: string | null;
  crmUpdatedAt: string | null;
  rawList: unknown;
  rawInformation: unknown;
  rawTechnical: unknown;
  nameSearch: string;
  syncedAt: string;
  detailSyncedAt: string | null;
  removedAt: string | null;
  missingSince: string | null;
  erasedAt: string | null;
};
export type PositioningRow = {
  crmId: string;
  personId: string | null;
  opportunityId: string | null;
  state: number | null;
  stateReason: string | null;
  startDate: string | null;
  endDate: string | null;
  comments: string | null;
  createdBy: string | null;
  crmCreatedAt: string | null;
  crmUpdatedAt: string | null;
  raw: unknown;
  syncedAt: string;
  removedAt: string | null;
};
export type ActionRow = {
  crmId: string;
  typeOf: number | null;
  aboutKind: PersonKind | "company" | "contact" | "opportunity" | "other" | null;
  aboutId: string | null;
  companyId: string | null;
  body: string | null;
  actionDate: string | null;
  createdBy: string | null;
  mainManagerId: string | null;
  crmCreatedAt: string | null;
  crmUpdatedAt: string | null;
  raw: unknown;
  syncedAt: string;
  removedAt: string | null;
};
export type SyncRunRow = {
  id: string;
  kind: "first" | "nightly" | "manual";
  startedBy: string | null;
  startedAt: string;
  endedAt: string | null;
  state: "running" | "done" | "failed" | "stopped";
  progress: unknown;
  cursor: unknown;
  heartbeatAt: string;
};
/** The answer of a count: `select count(*) as n`. */
export type CountRow = { n: number };
/** What the save of a person's kept link or picture answers: what became of it, or why it was refused. */
export type Saved = { ok: true; stored?: true; already?: true; replaced?: true } | { ok: false; reason: string };
/** The person checked and what was kept before: `old` is the url or the sha kept. */
export type HeldRow = { held: boolean | number; old: string | null };
/** The database, or what runs a statement in it (server/app/db/database.ts). */
export type Database = import("../db/database.ts").Database;
export type Queryable = import("../db/database.ts").Queryable;

export const CRM_COPY_SQL = `-- The CRM copy: eight new tables. Nothing existing is changed or dropped.
-- NOT run on any database before the installation approves it.
-- Never stored: date of birth, civility, picture (the import removes them before \`raw\` is written).

create extension if not exists pg_trgm;
create extension if not exists unaccent;

create table if not exists crm_company (
  crm_id          text primary key,
  name              text not null,
  state             integer,
  town              text,
  country           text,
  website           text,
  domain            text,
  domain_source     text check (domain_source in ('website', 'contacts')),
  expertise_area    text,
  phone             text,
  staff             text,
  main_manager_id   text,
  agency_id         text,
  parent_company_id text,
  crm_created_at  timestamptz,
  crm_updated_at  timestamptz,
  raw               jsonb not null default '{}'::jsonb,
  name_search       text not null default '',
  synced_at         timestamptz not null default now(),
  detail_synced_at  timestamptz,
  removed_at        timestamptz,
  missing_since     timestamptz,                     -- on hold: a list much shorter than before no longer names it
  constraint crm_company_id_filled check (crm_id <> '')
);
alter table crm_company add column if not exists missing_since timestamptz;
create index if not exists crm_company_name_trgm on crm_company using gin (name_search gin_trgm_ops);
create index if not exists crm_company_manager on crm_company (main_manager_id);

create table if not exists crm_contact (
  crm_id         text primary key,
  company_id       text,
  first_name       text,
  last_name        text,
  role             text,
  department       text,
  email            text,
  phone            text,
  state            integer,
  town             text,
  country          text,
  main_manager_id  text,
  crm_created_at timestamptz,
  crm_updated_at timestamptz,
  raw              jsonb not null default '{}'::jsonb,
  synced_at        timestamptz not null default now(),
  removed_at       timestamptz,
  constraint crm_contact_id_filled check (crm_id <> '')
);
create index if not exists crm_contact_company on crm_contact (company_id);

create table if not exists crm_opportunity (
  crm_id            text primary key,
  reference           text,
  title               text not null default '',
  state               integer,
  type_of             integer,
  company_id          text,
  contact_id          text,
  main_manager_id     text,
  place               text,
  start_date          date,
  end_date            date,
  duration            text,
  answer_date         date,
  closing_date        date,
  expertise_area      text,
  activity_areas      jsonb not null default '[]'::jsonb,
  tools               jsonb not null default '[]'::jsonb,
  description         text,
  active_positionings integer,
  crm_created_at    timestamptz,
  crm_updated_at    timestamptz,
  raw                 jsonb not null default '{}'::jsonb,
  synced_at           timestamptz not null default now(),
  detail_synced_at    timestamptz,
  removed_at          timestamptz,
  constraint crm_opportunity_id_filled check (crm_id <> '')
);
create index if not exists crm_opportunity_company on crm_opportunity (company_id);
create index if not exists crm_opportunity_state on crm_opportunity (state);
create index if not exists crm_opportunity_manager on crm_opportunity (main_manager_id);

create table if not exists crm_person (
  id               text primary key,                 -- 'candidate:<n>' or 'resource:<n>'
  kind             text not null check (kind in ('candidate', 'resource')),
  crm_id         text not null,
  first_name       text,
  last_name        text,
  title            text,
  town             text,
  country          text,
  state            integer,
  type_of          integer,
  emails           jsonb not null default '[]'::jsonb,
  phones           jsonb not null default '[]'::jsonb,
  linkedin_url     text,
  availability     text,
  real_availability text,
  experience       integer,
  skills           text,
  tools            jsonb not null default '[]'::jsonb,
  languages        jsonb not null default '[]'::jsonb,
  diplomas         jsonb not null default '[]'::jsonb,
  expertise_areas  jsonb not null default '[]'::jsonb,
  activity_areas   jsonb not null default '[]'::jsonb,
  mobility_areas   jsonb not null default '[]'::jsonb,
  source           jsonb,
  evaluations      jsonb,
  do_not_contact   boolean not null default false,
  main_manager_id  text,
  hr_manager_id    text,
  agency_id        text,
  summary          text,
  description      text,
  training         text,
  comments         text,
  crm_created_at timestamptz,
  crm_updated_at timestamptz,
  raw_list         jsonb not null default '{}'::jsonb,
  raw_information  jsonb,
  raw_technical    jsonb,
  name_search      text not null default '',         -- lower case, no accents: "first last"
  search           tsvector,                         -- name, title, skills, tools, town, summary
  synced_at        timestamptz not null default now(),
  detail_synced_at timestamptz,
  removed_at       timestamptz,
  missing_since    timestamptz,                      -- on hold: a list much shorter than before no longer names them
  erased_at        timestamptz,                      -- what was copied about them was emptied, the marks kept
  no_email         boolean,                          -- opted out of e-mail, null when it is not said
  no_calls         boolean,                          -- asked not to be called, null when it is not said
  constraint crm_person_id_shape check (id = kind || ':' || crm_id and crm_id <> '')
);
alter table crm_person add column if not exists missing_since timestamptz;
alter table crm_person add column if not exists erased_at timestamptz;
alter table crm_person add column if not exists no_email boolean;
alter table crm_person add column if not exists no_calls boolean;
create index if not exists crm_person_search on crm_person using gin (search);
create index if not exists crm_person_name_trgm on crm_person using gin (name_search gin_trgm_ops);
create index if not exists crm_person_kind_state on crm_person (kind, state);
create index if not exists crm_person_updated on crm_person (crm_updated_at desc);
create index if not exists crm_person_manager on crm_person (main_manager_id);
create index if not exists crm_person_detail_due on crm_person (detail_synced_at) where removed_at is null;
create index if not exists crm_person_no_email on crm_person (id) where no_email;

-- what an imported file says of someone already here (migration 0011)
create table if not exists file_opt_out (
  import_id text not null,
  key       text not null,
  primary key (import_id, key)
);
create index if not exists file_opt_out_key on file_opt_out (key);

create table if not exists crm_positioning (
  crm_id         text primary key,
  person_id        text,                             -- 'candidate:<n>' or 'resource:<n>'
  opportunity_id   text,
  state            integer,
  state_reason     text,
  start_date       date,
  end_date         date,
  comments         text,
  created_by       text,
  crm_created_at timestamptz,
  crm_updated_at timestamptz,
  raw              jsonb not null default '{}'::jsonb,
  synced_at        timestamptz not null default now(),
  removed_at       timestamptz,
  constraint crm_positioning_id_filled check (crm_id <> '')
);
create index if not exists crm_positioning_person on crm_positioning (person_id);
create index if not exists crm_positioning_opportunity on crm_positioning (opportunity_id);

create table if not exists crm_action (
  crm_id         text primary key,
  type_of          integer,
  about_kind       text check (about_kind in ('candidate', 'resource', 'company', 'contact', 'opportunity', 'other')),
  about_id         text,
  company_id       text,
  body             text,
  action_date      timestamptz,
  created_by       text,
  main_manager_id  text,
  crm_created_at timestamptz,
  crm_updated_at timestamptz,
  raw              jsonb not null default '{}'::jsonb,
  synced_at        timestamptz not null default now(),
  removed_at       timestamptz,
  constraint crm_action_id_filled check (crm_id <> '')
);
create index if not exists crm_action_about on crm_action (about_kind, about_id);
create index if not exists crm_action_company on crm_action (company_id);

create table if not exists crm_sync_run (
  id          text primary key,
  kind        text not null check (kind in ('first', 'nightly', 'manual')),
  started_by  text,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  state       text not null check (state in ('running', 'done', 'failed', 'stopped')),
  progress    jsonb not null default '{}'::jsonb,   -- per object: total in CRM, read, written, failed
  cursor      jsonb not null default '{}'::jsonb,   -- where the run stopped, so it resumes there
  heartbeat_at timestamptz not null default now(),
  constraint crm_sync_run_id_filled check (id <> '')
);
create unique index if not exists crm_sync_run_one_running on crm_sync_run ((true)) where state = 'running';

create table if not exists crm_sync_error (
  run_id   text not null references crm_sync_run (id),
  object   text not null,
  crm_id text not null,
  code     text not null,                            -- a code from a fixed list; never a name or a text of CRM
  at       timestamptz not null default now(),
  primary key (run_id, object, crm_id)
);
`;

/** The number of a statement `select count(*) as n`. */
export async function countOf(db: Queryable, sql: string, args: unknown[] = []) {
  const { rows }: import("../db/database.ts").Rows<{ n: number | string }> = await db.query(sql, args);
  return Number(rows[0].n);
}

/** The counts of a statement answering lines (object, n), by object; an object with no line counts 0. */
export async function countsOf(db: Queryable, objects: readonly string[], sql: string, args: unknown[] = []) {
  const { rows }: import("../db/database.ts").Rows<{ object: string; n: number }> = await db.query(sql, args);
  const counts: Record<string, number> = Object.fromEntries(objects.map(o => [o, 0]));
  for (const r of rows) counts[r.object] = Number(r.n);
  return counts;
}

/** The eight tables of the copy, in the order of their creation. */
export const COPY_TABLES = [
  "crm_company",
  "crm_contact",
  "crm_opportunity",
  "crm_person",
  "crm_positioning",
  "crm_action",
  "crm_sync_run",
  "crm_sync_error"
];

/** The statements of the SQL, one by one: the database layer runs one statement a call. (The file holds no `;` or `--` inside a text.) */
export const statementsOf = (sql: string) =>
  sql
    .split("\n")
    .map(l => l.replace(/--.*$/, ""))
    .join("\n")
    .split(";")
    .map(s => s.trim())
    .filter(Boolean);

const LOCK_KEY = 726650041; /* one advisory lock: two processes never create the tables at the same time */
const ready: WeakMap<object, Promise<void>> = new WeakMap();

/** Makes the tables and the two add-ons when absent. Once per database object; a failure is not remembered, so the next call tries again. */
export function ensureCrmCopy(db: Pick<Database, "transaction">) {
  let p = ready.get(db);
  if (!p) {
    p = db
      .transaction(async tx => {
        await tx.query("select pg_advisory_xact_lock($1)", [LOCK_KEY]);
        for (const statement of statementsOf(CRM_COPY_SQL)) await tx.query(statement);
      })
      .catch(e => {
        ready.delete(db);
        throw e;
      });
    ready.set(db, p);
  }
  return p;
}

/** The app's key-value table (routes/v3/state.ts, crm-copy/doubles.ts, crm-copy/logos.ts): made when absent. */
export const STATE_SQL = `create table if not exists app_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
)`;
const stateReady: WeakMap<object, Promise<void>> = new WeakMap();
const stateMade = new WeakSet();
/** True once ensureState succeeded for this database object (no statement). */
export const stateIsMade = (db: object) => stateMade.has(db);

/** Makes app_state when absent. Once per database object; a failure is not remembered, so the next call tries again. */
export function ensureState(db: { query: (text: string) => Promise<unknown> }) {
  let p = stateReady.get(db);
  if (!p) {
    p = db
      .query(STATE_SQL)
      .then(() => {
        stateMade.add(db);
      })
      .catch(e => {
        stateReady.delete(db);
        throw e;
      });
    stateReady.set(db, p);
  }
  return p;
}

/**
 * The server's start: app_state always, the CRM copy's tables when `copy` (real CRM mode: the only mode whose routes read or fill
 * the copy). Runs in the background and never throws: a database that is not configured is skipped, one that does not answer is logged
 * (code only) and the first request that needs the tables tries again. Returns a promise of { state, copy } ("ok" | "failed" | "skipped").
 */
export function prepareTables(db: Database | null | undefined, { copy = false }: { copy?: boolean } = {}) {
  if (!db || db.configured === false) {
    console.log("[tables] start: state=skipped copy=skipped (no database)");
    return Promise.resolve({ state: "skipped", copy: "skipped" });
  }
  const started = performance.now();
  const outcome = (p: Promise<void>) =>
    p.then(
      () => "ok",
      e => {
        console.error(`[tables] start: failed ${faultOf(e).code ?? "error"}`);
        return "failed";
      }
    );
  return Promise.all([outcome(ensureState(db)), copy ? outcome(ensureCrmCopy(db)) : Promise.resolve("skipped")]).then(
    ([state, made]) => {
      console.log(`[tables] start: state=${state} copy=${made} ms=${Math.round(performance.now() - started)}`);
      return { state, copy: made };
    }
  );
}
