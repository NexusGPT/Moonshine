-- 0003 campaigns and pipeline: campaign, campaign_run, pipeline_entry, crm_record
-- (docs/DATA-MAP.md rows numbered 0003).

create table campaign (
  id text primary key,
  need_id text,
  team_id text not null,
  schedule text not null,
  state text not null,
  pool_first boolean not null,
  created_at timestamptz not null,
  sample boolean not null,
  constraint campaign_id_filled check (id <> ''),
  constraint campaign_schedule_filled check (btrim(schedule) <> ''),
  constraint campaign_state_check check (state in ('running', 'paused'))
);
create index campaign_need_id_idx on campaign (need_id);
create index campaign_team_id_idx on campaign (team_id);

create table campaign_run (
  id text primary key,
  campaign_id text not null,
  at timestamptz not null,
  people_found integer not null,
  new_people integer not null,
  asked text,
  missed text,
  failure_reason text,
  sample boolean not null,
  constraint campaign_run_id_filled check (id <> ''),
  constraint campaign_run_counts_check check (people_found >= 0 and new_people >= 0 and new_people <= people_found)
);
create index campaign_run_campaign_at_idx on campaign_run (campaign_id, at);

-- Invariant 1: the stage of a person for a need lives only here, one row per person and need.
create table pipeline_entry (
  id text primary key,
  person_id text not null,
  need_id text not null,
  member_id text not null,
  stage text not null,
  stage_dates jsonb not null,
  interview_at timestamptz,
  notes text,
  sample boolean not null,
  constraint pipeline_entry_id_filled check (id <> ''),
  constraint pipeline_entry_stage_check check (stage in ('Sourced', 'Contacted', 'Replied', 'Interview', 'In the CRM', 'Presented', 'Accepted')),
  constraint pipeline_entry_stage_dates_shape check (jsonb_typeof(stage_dates) = 'object')
);
create unique index pipeline_entry_person_need_key on pipeline_entry (person_id, need_id);
create index pipeline_entry_need_id_idx on pipeline_entry (need_id);
create index pipeline_entry_member_id_idx on pipeline_entry (member_id);

-- Invariant 9: sample until the CRM connector exists.
create table crm_record (
  id text primary key,
  kind text not null,
  name text not null,
  unit text,
  bench_end date,
  last_interview date,
  interview_notes text,
  recorded_at timestamptz,
  sample boolean not null,
  constraint crm_record_id_filled check (id <> ''),
  constraint crm_record_kind_check check (kind in ('consultant', 'past candidate')),
  constraint crm_record_name_filled check (btrim(name) <> ''),
  constraint crm_record_sample_check check (sample = true)
);
