-- 0011 the opt-outs an imported file tells of people who were already here (server/app/usecases/import/). Not a column of crm_person:
-- a copy of the CRM would write over it, and someone found by a search has no line there. import_id is the import that brought it, so
-- the undo of that import takes it away. key is one of the four a person is known by: "copy:<key of the CRM copy>",
-- "app:<id of the page>", "mail:<address>", "link:<name their LinkedIn address ends with>", in lower case for the last two.

create table if not exists file_opt_out (
  import_id text not null,
  key       text not null,
  primary key (import_id, key)
);
create index if not exists file_opt_out_key on file_opt_out (key);
