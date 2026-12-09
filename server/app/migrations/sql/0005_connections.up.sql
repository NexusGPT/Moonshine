-- 0005 connected accounts: connection, connection_event (docs/DATA-MAP.md rows numbered 0005).
-- connection-test is not a table: the rows of connection_event of kind test, with `detail`.

-- Invariant 8: no password, cookie or mailbox secret column. The messaging provider holds the session.
create table connection (
  id text primary key,
  member_id text not null,
  provider text not null,
  product text not null,
  provider_account_id text,
  state text not null,
  last_sync_at timestamptz,
  last_test_at timestamptz,
  recruiter_contract text,
  inmail_credits_left integer,
  sample boolean not null,
  constraint connection_id_filled check (id <> ''),
  constraint connection_provider_check check (provider in ('linkedin', 'microsoft')),
  constraint connection_product_check check (product in ('LinkedIn', 'LinkedIn Recruiter', 'Outlook')),
  constraint connection_state_check check (state in ('connected', 'not connected', 'stopped', 'out of date')),
  constraint connection_inmail_credits_left_check check (inmail_credits_left is null or inmail_credits_left >= 0)
);
create index connection_member_id_idx on connection (member_id);
create index connection_provider_account_id_idx on connection (provider_account_id);

-- Invariant 6: a test event carries a detail; the other kinds carry none.
create table connection_event (
  id text primary key,
  connection_id text not null,
  reason text,
  at timestamptz not null,
  sample boolean not null,
  kind text not null,
  detail jsonb,
  constraint connection_event_id_filled check (id <> ''),
  constraint connection_event_kind_check check (kind in ('connected', 'stopped', 'test passed', 'test failed')),
  constraint connection_event_detail_check check ((kind in ('test passed', 'test failed')) = (detail is not null)),
  constraint connection_event_detail_shape check (detail is null or jsonb_typeof(detail) = 'object')
);
create index connection_event_connection_at_idx on connection_event (connection_id, at);
