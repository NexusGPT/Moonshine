-- 0001 core: member, need, criterion, person, evaluation, decision (docs/DATA-MAP.md rows numbered 0001).
-- One column per field of src/contracts/records.mjs, snake_case. Word lists are text with a
-- named check (no native enum), so a later script can replace a list. No foreign keys (see the handoff).

create table member (
  id text primary key,
  identity text not null,
  identity_kind text not null,
  name text not null,
  unit text,
  sample boolean not null,
  constraint member_id_filled check (id <> ''),
  constraint member_identity_filled check (btrim(identity) <> ''),
  constraint member_identity_kind_filled check (btrim(identity_kind) <> ''),
  constraint member_name_filled check (btrim(name) <> '')
);
create unique index member_identity_key on member (identity_kind, identity);

create table need (
  id text primary key,
  client_text text not null,
  client_id text,
  unit text,
  owner_member_id text not null,
  deadline date,
  status text not null,
  decider text,
  created_at timestamptz not null,
  sample boolean not null,
  constraint need_id_filled check (id <> ''),
  constraint need_status_check check (status in ('open', 'paused', 'won', 'lost'))
);
create index need_client_id_idx on need (client_id);
create index need_owner_member_id_idx on need (owner_member_id);

create table criterion (
  id text primary key,
  need_id text not null,
  text text not null,
  priority text not null,
  factor text,
  origin text not null,
  quote text,
  confirmed_by_client boolean not null,
  sample boolean not null,
  constraint criterion_id_filled check (id <> ''),
  constraint criterion_text_filled check (btrim(text) <> ''),
  constraint criterion_priority_check check (priority in ('must-have', 'nice-to-have')),
  constraint criterion_factor_check check (factor is null or factor in ('experience', 'studies', 'languages', 'location', 'certifications', 'sector', 'seniority', 'availability')),
  constraint criterion_origin_check check (origin in ('stated', 'assumed', 'added'))
);
create index criterion_need_id_idx on criterion (need_id);

-- Invariant 2: no last-contact column; last contact is derived from message.
create table person (
  id text primary key,
  first_name text not null,
  last_name text not null,
  headline text,
  location jsonb,
  profile_url text,
  languages jsonb not null,
  experiences jsonb not null,
  education jsonb not null,
  notice text,
  fetched_at timestamptz not null,
  sample boolean not null,
  constraint person_id_filled check (id <> ''),
  constraint person_location_shape check (location is null or jsonb_typeof(location) = 'object'),
  constraint person_languages_shape check (jsonb_typeof(languages) = 'array'),
  constraint person_experiences_shape check (jsonb_typeof(experiences) = 'array'),
  constraint person_education_shape check (jsonb_typeof(education) = 'array')
);

-- Invariant 3: the evidence only; no score column (the score is its own table, 0006).
create table evaluation (
  id text primary key,
  need_id text not null,
  person_id text not null,
  marks jsonb not null,
  traits jsonb not null,
  factor_marks jsonb not null,
  reason_line text not null,
  computed_at timestamptz not null,
  sample boolean not null,
  constraint evaluation_id_filled check (id <> ''),
  constraint evaluation_marks_shape check (jsonb_typeof(marks) = 'array'),
  constraint evaluation_traits_shape check (jsonb_typeof(traits) = 'array'),
  constraint evaluation_factor_marks_shape check (jsonb_typeof(factor_marks) = 'array' and jsonb_array_length(factor_marks) = 8)
);
create unique index evaluation_need_person_key on evaluation (need_id, person_id);
create index evaluation_person_id_idx on evaluation (person_id);

create table decision (
  id text primary key,
  need_id text not null,
  person_id text not null,
  member_id text not null,
  at timestamptz not null,
  sample boolean not null,
  kind text not null,
  reason text,
  constraint decision_id_filled check (id <> ''),
  constraint decision_kind_check check (kind in ('keep', 'skip')),
  constraint decision_reason_filled check (reason is null or btrim(reason) <> ''),
  constraint decision_skip_reason check (kind <> 'skip' or reason is not null)
);
create index decision_need_person_idx on decision (need_id, person_id);
create index decision_person_id_idx on decision (person_id);
create index decision_member_id_idx on decision (member_id);
