-- 0007 stored documents and the CRM copy: app_state and the eight crm_* tables (docs/DATA-MAP.md rows
-- app_state, crm_company to crm_sync_error). The server made them at first use with `if not exists`; this script
-- makes them in order, and keeps `if not exists` so a database where the server made them first takes it too.
-- Never stored: date of birth, civility, picture (the import removes them before `raw` is written).

create table if not exists app_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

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
  constraint crm_company_id_filled check (crm_id <> '')
);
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
  constraint crm_person_id_shape check (id = kind || ':' || crm_id and crm_id <> '')
);
create index if not exists crm_person_search on crm_person using gin (search);
create index if not exists crm_person_name_trgm on crm_person using gin (name_search gin_trgm_ops);
create index if not exists crm_person_kind_state on crm_person (kind, state);
create index if not exists crm_person_updated on crm_person (crm_updated_at desc);
create index if not exists crm_person_manager on crm_person (main_manager_id);
create index if not exists crm_person_detail_due on crm_person (detail_synced_at) where removed_at is null;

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
  progress    jsonb not null default '{}'::jsonb,   -- per object: total in the CRM, read, written, failed
  cursor      jsonb not null default '{}'::jsonb,   -- where the run stopped, so it resumes there
  heartbeat_at timestamptz not null default now(),
  constraint crm_sync_run_id_filled check (id <> '')
);
create unique index if not exists crm_sync_run_one_running on crm_sync_run ((true)) where state = 'running';

create table if not exists crm_sync_error (
  run_id   text not null references crm_sync_run (id),
  object   text not null,
  crm_id text not null,
  code     text not null,                            -- a code from a fixed list; never a name or a text of the CRM
  at       timestamptz not null default now(),
  primary key (run_id, object, crm_id)
);
