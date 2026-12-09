-- 0006 full product: the tables docs/DATA-MAP.md numbers 0006 less the three chat tables and screen_change (they leave with the chat assistant), plus search_job
-- (OUTSIDE THE SIGNED DATA MAP, data_model_notes a).

create table entity (
  id text primary key,
  name text not null,
  sample boolean not null,
  constraint entity_id_filled check (id <> ''),
  constraint entity_name_filled check (btrim(name) <> '')
);

create table team (
  id text primary key,
  name text not null,
  entity_id text not null,
  partner_id text,
  sample boolean not null,
  constraint team_id_filled check (id <> ''),
  constraint team_name_filled check (btrim(name) <> '')
);
create index team_entity_id_idx on team (entity_id);
create index team_partner_id_idx on team (partner_id);

create table membership (
  id text primary key,
  member_id text not null,
  team_id text not null,
  role text not null,
  effective_from date not null,
  sample boolean not null,
  constraint membership_id_filled check (id <> ''),
  constraint membership_role_check check (role in ('member', 'partner'))
);
create index membership_member_id_idx on membership (member_id);
create index membership_team_id_idx on membership (team_id);

create table member_industry (
  id text primary key,
  member_id text not null,
  industry text not null,
  focus text,
  sample boolean not null,
  constraint member_industry_id_filled check (id <> ''),
  constraint member_industry_industry_filled check (btrim(industry) <> '')
);
create index member_industry_member_id_idx on member_industry (member_id);

create table client (
  id text primary key,
  name text not null,
  unit text,
  decider text,
  earlier_placements integer not null,
  own_client boolean not null,
  sample boolean not null,
  constraint client_id_filled check (id <> ''),
  constraint client_name_filled check (btrim(name) <> ''),
  constraint client_earlier_placements_check check (earlier_placements >= 0)
);

-- ---- People, scoring ----

create table source (
  id text primary key,
  person_id text not null,
  thread_id text,
  kind text not null,
  detail text,
  at timestamptz not null,
  sample boolean not null,
  constraint source_id_filled check (id <> ''),
  constraint source_kind_check check (kind in ('campaign search', 'proactive email', 'website form', 'LinkedIn inbound', 'LinkedIn job post', 'CRM', 'reply'))
);
create index source_person_id_idx on source (person_id);
create index source_thread_id_idx on source (thread_id);

-- Invariant 3: the number lives here; a new calibration recomputes it and never touches evaluation.
create table score (
  id text primary key,
  need_id text not null,
  person_id text not null,
  value double precision not null,
  factors jsonb not null,
  calibrated_at timestamptz,
  computed_at timestamptz not null,
  sample boolean not null,
  constraint score_id_filled check (id <> ''),
  constraint score_value_check check (value >= 0 and value <= 100),
  constraint score_factors_shape check (jsonb_typeof(factors) = 'array')
);
create unique index score_need_person_key on score (need_id, person_id);
create index score_person_id_idx on score (person_id);

-- ---- Campaigns ----

create table campaign_member (
  id text primary key,
  campaign_id text not null,
  member_id text not null,
  is_owner boolean not null,
  sample boolean not null,
  constraint campaign_member_id_filled check (id <> '')
);
create unique index campaign_member_campaign_member_key on campaign_member (campaign_id, member_id);
create unique index campaign_member_one_owner_key on campaign_member (campaign_id) where is_owner;
create index campaign_member_member_id_idx on campaign_member (member_id);

create table campaign_person (
  id text primary key,
  campaign_id text not null,
  person_id text not null,
  source_kind text not null,
  at timestamptz not null,
  sample boolean not null,
  constraint campaign_person_id_filled check (id <> ''),
  constraint campaign_person_source_kind_check check (source_kind in ('campaign search', 'proactive email', 'website form', 'LinkedIn inbound', 'LinkedIn job post', 'CRM', 'reply'))
);
create unique index campaign_person_campaign_person_key on campaign_person (campaign_id, person_id);
create index campaign_person_person_id_idx on campaign_person (person_id);

-- ---- Applications, rules ----

create table application (
  id text primary key,
  person_id text not null,
  unit text,
  years_experience double precision,
  seniority text not null,
  source text not null,
  arrived_at timestamptz not null,
  taken jsonb,
  sample boolean not null,
  constraint application_id_filled check (id <> ''),
  constraint application_years_experience_check check (years_experience is null or years_experience >= 0),
  constraint application_seniority_check check (seniority in ('Senior', 'Medior', 'Junior')),
  constraint application_source_check check (source in ('website form', 'LinkedIn job post')),
  constraint application_taken_shape check (taken is null or jsonb_typeof(taken) = 'object'),
  constraint application_sample_check check (sample = true)
);
create index application_person_id_idx on application (person_id);
create index application_arrived_at_idx on application (arrived_at);

create table ruled_out (
  id text primary key,
  need_id text not null,
  person_id text not null,
  rule text not null,
  reason text not null,
  at timestamptz not null,
  brought_back jsonb,
  sample boolean not null,
  constraint ruled_out_id_filled check (id <> ''),
  constraint ruled_out_rule_filled check (btrim(rule) <> ''),
  constraint ruled_out_reason_filled check (btrim(reason) <> ''),
  constraint ruled_out_brought_back_shape check (brought_back is null or jsonb_typeof(brought_back) = 'object')
);
create index ruled_out_need_person_idx on ruled_out (need_id, person_id);
create index ruled_out_person_id_idx on ruled_out (person_id);

-- ---- Conversations ----

create table thread (
  id text primary key,
  connection_id text not null,
  person_id text not null,
  channel text not null,
  source_kind text,
  owner_member_id text,
  status text not null,
  sample boolean not null,
  constraint thread_id_filled check (id <> ''),
  constraint thread_channel_check check (channel in ('LinkedIn', 'InMail', 'email')),
  constraint thread_source_kind_check check (source_kind is null or source_kind in ('campaign search', 'proactive email', 'website form', 'LinkedIn inbound', 'LinkedIn job post', 'CRM', 'reply')),
  constraint thread_status_check check (status in ('open', 'waiting', 'closed', 'refused'))
);
create index thread_connection_id_idx on thread (connection_id);
create index thread_person_id_idx on thread (person_id);
create index thread_owner_member_id_idx on thread (owner_member_id);

-- The field is named `case` in the contract: a reserved word, always written "case" in SQL.
create table template (
  id text primary key,
  "case" text not null,
  language text not null,
  owner_unit text,
  text text not null,
  sample boolean not null,
  constraint template_id_filled check (id <> ''),
  constraint template_case_check check ("case" in ('specific mission', 'young graduate', 'open to work', 'general')),
  constraint template_language_check check (language in ('nl', 'en', 'fr'))
);

create table sequence_step (
  id text primary key,
  sequence_id text not null,
  number integer not null,
  channel text not null,
  days_after_previous integer not null,
  text text not null,
  stop_rule text,
  sample boolean not null,
  constraint sequence_step_id_filled check (id <> ''),
  constraint sequence_step_number_check check (number > 0),
  constraint sequence_step_channel_check check (channel in ('LinkedIn', 'InMail', 'email')),
  constraint sequence_step_days_after_previous_check check (days_after_previous >= 0)
);
create index sequence_step_sequence_number_idx on sequence_step (sequence_id, number);

create table sequence_enrolment (
  id text primary key,
  person_id text not null,
  sequence_id text not null,
  current_step integer not null,
  next_due_at timestamptz,
  stopped text,
  sample boolean not null,
  constraint sequence_enrolment_id_filled check (id <> ''),
  constraint sequence_enrolment_current_step_check check (current_step > 0),
  constraint sequence_enrolment_stopped_check check (stopped is null or stopped in ('replied', 'refused', 'done'))
);
create index sequence_enrolment_person_id_idx on sequence_enrolment (person_id);
create index sequence_enrolment_sequence_id_idx on sequence_enrolment (sequence_id);
create index sequence_enrolment_next_due_at_idx on sequence_enrolment (next_due_at);

-- ---- Dashboard and reviews ----

create table dashboard_tile (
  id text primary key,
  owner jsonb not null,
  measure text not null,
  split text,
  chart text not null,
  position integer not null,
  sample boolean not null,
  constraint dashboard_tile_id_filled check (id <> ''),
  constraint dashboard_tile_owner_shape check (jsonb_typeof(owner) = 'object'),
  constraint dashboard_tile_measure_filled check (btrim(measure) <> ''),
  constraint dashboard_tile_chart_check check (chart in ('number', 'funnel', 'bar', 'line', 'table')),
  constraint dashboard_tile_position_check check (position >= 0)
);

create table review_session (
  id text primary key,
  kind text not null,
  scope text not null,
  led_by text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  people_covered integer not null,
  sample boolean not null,
  constraint review_session_id_filled check (id <> ''),
  constraint review_session_kind_check check (kind in ('weekly', 'team')),
  constraint review_session_scope_check check (scope in ('me', 'team', 'all teams')),
  constraint review_session_people_covered_check check (people_covered >= 0)
);
create index review_session_led_by_idx on review_session (led_by);

-- Invariant 4: the team decision is its own row; the member's decision stays beside it.
create table team_decision (
  id text primary key,
  need_id text not null,
  person_id text not null,
  outcome text not null,
  decided_by text not null,
  review_session_id text not null,
  at timestamptz not null,
  sample boolean not null,
  constraint team_decision_id_filled check (id <> ''),
  constraint team_decision_outcome_check check (outcome in ('keep', 'skip', 'ask a third place'))
);
create index team_decision_need_person_idx on team_decision (need_id, person_id);
create index team_decision_review_session_id_idx on team_decision (review_session_id);

-- ---- Notes, rules, preferences, alerts ----

create table note (
  id text primary key,
  subject jsonb not null,
  author_id text not null,
  text text not null,
  mentions jsonb not null,
  at timestamptz not null,
  sample boolean not null,
  constraint note_id_filled check (id <> ''),
  constraint note_subject_shape check (jsonb_typeof(subject) = 'object'),
  constraint note_text_filled check (btrim(text) <> ''),
  constraint note_mentions_shape check (jsonb_typeof(mentions) = 'array')
);
create index note_subject_idx on note ((subject ->> 'kind'), (subject ->> 'id'));
create index note_author_id_idx on note (author_id);

create table rule_of_contact (
  id text primary key,
  target jsonb not null,
  reason text not null,
  scope text not null,
  team_id text,
  set_by text not null,
  at timestamptz not null,
  sample boolean not null,
  constraint rule_of_contact_id_filled check (id <> ''),
  constraint rule_of_contact_target_shape check (jsonb_typeof(target) = 'object'),
  constraint rule_of_contact_reason_filled check (btrim(reason) <> ''),
  constraint rule_of_contact_scope_check check (scope in ('firm', 'team')),
  constraint rule_of_contact_team_check check ((scope = 'team') = (team_id is not null))
);
create index rule_of_contact_team_id_idx on rule_of_contact (team_id);
create index rule_of_contact_target_idx on rule_of_contact ((target ->> 'kind'), (target ->> 'personId'), (target ->> 'clientId'));

create table preference (
  id text primary key,
  member_id text not null,
  signature text not null,
  language text not null,
  sending_hours jsonb not null,
  weekly_targets jsonb not null,
  alerts jsonb not null,
  quiet_hours jsonb,
  sample boolean not null,
  constraint preference_id_filled check (id <> ''),
  constraint preference_language_check check (language in ('nl', 'en', 'fr')),
  constraint preference_sending_hours_shape check (jsonb_typeof(sending_hours) = 'object'),
  constraint preference_weekly_targets_shape check (jsonb_typeof(weekly_targets) = 'object'),
  constraint preference_alerts_shape check (jsonb_typeof(alerts) = 'object'),
  constraint preference_quiet_hours_shape check (quiet_hours is null or jsonb_typeof(quiet_hours) = 'object')
);
create unique index preference_member_id_key on preference (member_id);

create table alert (
  id text primary key,
  member_id text not null,
  kind text not null,
  target jsonb not null,
  read boolean not null,
  at timestamptz not null,
  sample boolean not null,
  constraint alert_id_filled check (id <> ''),
  constraint alert_kind_check check (kind in ('reply', 'new people', 'account stopped', 'mention', 'follow-up due', 'remind')),
  constraint alert_target_shape check (jsonb_typeof(target) = 'object')
);
create index alert_member_at_idx on alert (member_id, at);

-- ---- Lists, documents, merges, onboarding ----

create table saved_view (
  id text primary key,
  owner_member_id text not null,
  name text not null,
  list jsonb not null,
  sample boolean not null,
  constraint saved_view_id_filled check (id <> ''),
  constraint saved_view_name_filled check (btrim(name) <> ''),
  constraint saved_view_list_shape check (jsonb_typeof(list) = 'object')
);
create index saved_view_owner_member_id_idx on saved_view (owner_member_id);

-- The index row; the bytes live in the Nexus workspace at workspace_path.
create table document (
  id text primary key,
  name text not null,
  owner_member_id text not null,
  need_id text,
  workspace_path text not null,
  sample boolean not null,
  constraint document_id_filled check (id <> ''),
  constraint document_name_filled check (btrim(name) <> ''),
  constraint document_workspace_path_filled check (btrim(workspace_path) <> '')
);
create index document_owner_member_id_idx on document (owner_member_id);
create index document_need_id_idx on document (need_id);

-- The field is named `by` in the contract: a reserved word, always written "by" in SQL.
create table person_merge (
  id text primary key,
  winner_person_id text not null,
  merged_person_id text not null,
  facts_kept jsonb not null,
  "by" text not null,
  at timestamptz not null,
  undone boolean not null,
  sample boolean not null,
  constraint person_merge_id_filled check (id <> ''),
  constraint person_merge_facts_kept_shape check (jsonb_typeof(facts_kept) = 'array'),
  constraint person_merge_two_people check (winner_person_id <> merged_person_id)
);
create index person_merge_winner_person_id_idx on person_merge (winner_person_id);
create index person_merge_merged_person_id_idx on person_merge (merged_person_id);

create table onboarding_step (
  id text primary key,
  member_id text not null,
  step integer not null,
  status text not null,
  sample boolean not null,
  constraint onboarding_step_id_filled check (id <> ''),
  constraint onboarding_step_step_check check (step between 1 and 3),
  constraint onboarding_step_status_check check (status in ('done', 'skipped', 'open'))
);
create unique index onboarding_step_member_step_key on onboarding_step (member_id, step);

-- ---- Outside the signed data map ----

create table search_job (
  id text primary key,
  need_id text not null,
  started_by text not null,
  status text not null,
  profiles_done integer not null,
  failure_reason text,
  started_at timestamptz not null,
  sample boolean not null,
  constraint search_job_id_filled check (id <> ''),
  constraint search_job_status_check check (status in ('queued', 'running', 'done', 'failed')),
  constraint search_job_profiles_done_check check (profiles_done >= 0),
  constraint search_job_failure_reason_check check ((status = 'failed') = (failure_reason is not null))
);
comment on table search_job is 'OUTSIDE THE SIGNED DATA MAP (data_model_notes a): one background search, so a restart resumes it.';
create index search_job_need_id_idx on search_job (need_id);
create index search_job_open_idx on search_job (status) where status in ('queued', 'running');
