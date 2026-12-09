-- 0004 outreach: message, message_draft, sequence (docs/DATA-MAP.md rows numbered 0004).
-- `message` is created under its new name; `conversation-message` is its old name, same table.
-- On an empty database there is no `conversation_message` table to rename.

create table message (
  id text primary key,
  connection_id text not null,
  thread_id text not null,
  text text not null,
  at timestamptz not null,
  sample boolean not null,
  direction text not null,
  send_mode text,
  provider_message_id text,
  constraint message_id_filled check (id <> ''),
  constraint message_direction_check check (direction in ('in', 'out')),
  constraint message_send_mode_check check (send_mode is null or send_mode in ('dry run', 'live')),
  -- Invariant 5: incoming = the provider's id and no send mode; dry run = no provider id; live = the provider's id.
  constraint message_direction_mode_check check (
    (direction = 'in' and send_mode is null and provider_message_id is not null and btrim(provider_message_id) <> '')
    or (direction = 'out' and send_mode = 'dry run' and provider_message_id is null)
    or (direction = 'out' and send_mode = 'live' and provider_message_id is not null and btrim(provider_message_id) <> '')
  )
);
comment on column message.send_mode is 'OUTSIDE THE SIGNED DATA MAP (data_model_notes b): dry run or live; null on an incoming message.';
create index message_thread_at_idx on message (thread_id, at);
create index message_connection_id_idx on message (connection_id);
create unique index message_connection_provider_message_id_key on message (connection_id, provider_message_id) where provider_message_id is not null;

create table message_draft (
  id text primary key,
  person_id text not null,
  need_id text,
  step integer not null,
  channel text not null,
  text text not null,
  status text not null,
  template_id text,
  sample boolean not null,
  constraint message_draft_id_filled check (id <> ''),
  constraint message_draft_step_check check (step > 0),
  constraint message_draft_channel_check check (channel in ('LinkedIn', 'InMail', 'email')),
  constraint message_draft_status_check check (status in ('draft', 'approved', 'sent'))
);
create index message_draft_person_id_idx on message_draft (person_id);
create index message_draft_need_id_idx on message_draft (need_id);
create index message_draft_template_id_idx on message_draft (template_id);

create table sequence (
  id text primary key,
  need_id text not null,
  status text not null,
  owner_member_id text not null,
  default_delay_days integer not null,
  sample boolean not null,
  constraint sequence_id_filled check (id <> ''),
  constraint sequence_status_check check (status in ('draft', 'published', 'paused')),
  constraint sequence_default_delay_days_check check (default_delay_days >= 0)
);
create index sequence_need_id_idx on sequence (need_id);
create index sequence_owner_member_id_idx on sequence (owner_member_id);
