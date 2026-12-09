-- Invented data: no real person or company.
-- A few rows per table that the move of scripts/migrate-seed-db.mjs touches, in the SEED's names. The old words are
-- never written here: seed-db.mjs replaces __CRM__ (the CRM word), __CRM_TITLE__ (the same, title case), __ROLE__
-- (the role word), __STATE__ (the seed's state table) and __CLIENT_FLAG__ (the seed's client flag column) at load.

insert into __ROLE__ (id, nexus_identity, name, unit, sample) values
  ('m-ada', 'ada@example.com', 'Ada Invented', 'Data', true),
  ('m-bo', 'bo@example.com', 'Bo Madeup', 'Cloud', true);

insert into need (id, client_text, client_id, unit, owner___ROLE___id, deadline, status, decider, created_at, sample) values
  ('n-1', 'Corvanto BV', 'cl-1', 'Data', 'm-ada', null, 'open', null, '2026-12-01T08:00:00Z', true);

insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample) values
  ('p-1', 'Cleo', 'Inventa', 'Data engineer', null, null, '[]', '[]', '[]', null, '2026-12-01T08:00:00Z', true),
  ('p-2', 'Dex', 'Fictio', 'Cloud engineer', null, null, '[]', '[]', '[]', null, '2026-12-01T08:00:00Z', true);

insert into decision (id, need_id, person_id, __ROLE___id, at, sample, kind, reason) values
  ('d-1', 'n-1', 'p-1', 'm-ada', '2026-12-02T08:00:00Z', true, 'keep', null);

insert into factor_level (id, need_id, factor, importance, weight, set_by, sample) values
  ('fl-1', 'n-1', 'experience', 'Critical', 40, '__ROLE__', true),
  ('fl-2', 'n-1', 'languages', 'Minor', 10, 'model', true);

insert into pipeline_entry (id, person_id, need_id, __ROLE___id, stage, stage_dates, interview_at, notes, sample) values
  ('pe-1', 'p-1', 'n-1', 'm-ada', 'In __CRM_TITLE__', '{"Sourced": "2026-12-01", "In __CRM_TITLE__": "2026-12-03"}', null, null, true),
  ('pe-2', 'p-2', 'n-1', 'm-bo', 'Sourced', '{"Sourced": "2026-12-01"}', null, null, true);

insert into __CRM___record (id, kind, name, unit, bench_end, last_interview, interview_notes, recorded_at, sample) values
  ('cr-1', 'consultant', 'Eli Notreal', 'Data', null, null, null, null, true);

insert into connection (id, __ROLE___id, provider, product, unipile_account_id, state, last_sync_at, last_test_at, recruiter_contract, inmail_credits_left, sample) values
  ('c-1', 'm-ada', 'linkedin', 'LinkedIn', 'acc-example-1', 'connected', null, null, null, null, true);

insert into message (id, connection_id, thread_id, text, at, sample, direction, send_mode, unipile_id) values
  ('msg-1', 'c-1', 't-1', 'Hello', '2026-12-02T09:00:00Z', true, 'in', null, 'msg-example-1'),
  ('msg-2', 'c-1', 't-1', 'Thanks', '2026-12-02T10:00:00Z', true, 'out', 'dry run', null);

insert into team (id, name, entity_id, partner_id, sample) values ('tm-1', 'Team One', 'e-1', null, true);

insert into membership (id, __ROLE___id, team_id, role, effective_from, sample) values
  ('ms-1', 'm-ada', 'tm-1', '__ROLE__', '2026-01-01', true),
  ('ms-2', 'm-bo', 'tm-1', 'partner', '2026-01-01', true);

insert into __ROLE___industry (id, __ROLE___id, industry, focus, sample) values ('mi-1', 'm-ada', 'Energy', null, true);

insert into client (id, name, unit, decider, earlier_placements, __CLIENT_FLAG__, sample) values
  ('cl-1', 'Corvanto BV', 'Data', null, 2, true, true);

insert into source (id, person_id, thread_id, kind, detail, at, sample) values
  ('s-1', 'p-1', null, '__CRM_TITLE__', null, '2026-12-01T08:00:00Z', true),
  ('s-2', 'p-2', null, 'reply', null, '2026-12-01T08:00:00Z', true);

insert into campaign (id, need_id, team_id, schedule, state, pool_first, created_at, sample) values
  ('ca-1', 'n-1', 'tm-1', 'weekly', 'running', false, '2026-12-01T08:00:00Z', true);

insert into campaign___ROLE__ (id, campaign_id, __ROLE___id, is_owner, sample) values ('cm-1', 'ca-1', 'm-ada', true, true);

insert into campaign_person (id, campaign_id, person_id, source_kind, at, sample) values
  ('cp-1', 'ca-1', 'p-1', '__CRM_TITLE__', '2026-12-01T08:00:00Z', true);

insert into thread (id, connection_id, person_id, channel, source_kind, owner___ROLE___id, status, sample) values
  ('t-1', 'c-1', 'p-1', 'LinkedIn', '__CRM_TITLE__', 'm-ada', 'open', true);

insert into chat_conversation (id, owner___ROLE___id, title, pinned, need_id, person_id, started_in, deleted, created_at, sample) values
  ('cc-1', 'm-ada', 'A question', false, null, null, 'home', false, '2026-12-01T08:00:00Z', true);
insert into chat_message (id, conversation_id, author, text, steps, documents_read, results, at, sample) values
  ('cmsg-1', 'cc-1', '__ROLE__', 'Who fits?', '[]', '[]', '[]', '2026-12-01T08:00:00Z', true);
insert into chat_share (id, conversation_id, shared_by, at, read_only, sample, with___ROLE___id, with_team_id) values
  ('cs-1', 'cc-1', 'm-ada', '2026-12-01T08:00:00Z', true, true, 'm-bo', null);

insert into screen_change (id, screen, what, before, after, undone, kept, asked_by, conversation_id, at, sample) values
  ('sc-1', 'people', 'a column', null, '{"col": "name"}', false, true, 'm-ada', 'cc-1', '2026-12-01T08:00:00Z', true);

insert into preference (id, __ROLE___id, signature, language, sending_hours, weekly_targets, alerts, quiet_hours, sample) values
  ('pr-1', 'm-ada', 'Ada', 'en', '{}', '{}', '{}', null, true);

insert into __STATE__ (key, value, updated_at, updated_by) values
  ('@server/__CRM__-doubles.abc123', '{"pairs": [["p-1", "candidate:1"]]}', '2026-12-01T08:00:00Z', 'm-ada'),
  ('x.__CRM__', '{"mode": "sample", "open": []}', '2026-12-01T08:00:00Z', 'm-ada'),
  ('x.team', '{"people": [{"id": "resource:1", "role": "director"}, {"id": "resource:2", "role": "senior___ROLE__"}, {"id": "resource:3", "role": "__ROLE__"}]}', '2026-12-01T08:00:00Z', 'm-ada'),
  ('x.ui', '{"open": "n-1"}', '2026-12-01T08:00:00Z', null),
  ('@server/people-run.r1', '{"found": 3}', '2026-12-01T08:00:00Z', null),
  ('x.pdlraw.r1', '{"records": [{"id": "pr-1", "name": "Cleo Inventa"}]}', '2026-12-01T08:00:00Z', 'm-ada');

