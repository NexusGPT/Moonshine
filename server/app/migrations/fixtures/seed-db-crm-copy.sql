-- Invented data: no real person or company.
-- Rows of the seed's CRM copy tables, loaded by seed-db.mjs unless --no-crm-copy (placeholders as in seed-db.sql).

insert into __CRM___company (__CRM___id, name, town, raw, name_search) values
  ('1', 'Corvanto BV', 'Ghent', '{}', 'corvanto bv'),
  ('2', 'Halvering BV', 'Leuven', '{}', 'halvering bv');
insert into __CRM___contact (__CRM___id, company_id, first_name, last_name, email) values ('10', '1', 'Fay', 'Imaginary', 'fay@example.com');
insert into __CRM___opportunity (__CRM___id, title, company_id, contact_id, state) values ('20', 'Data engineer', '1', '10', 0);
insert into __CRM___person (id, kind, __CRM___id, first_name, last_name, name_search) values
  ('candidate:1', 'candidate', '1', 'Cleo', 'Inventa', 'cleo inventa'),
  ('resource:2', 'resource', '2', 'Gus', 'Pretend', 'gus pretend');
insert into __CRM___positioning (__CRM___id, person_id, opportunity_id, state) values ('30', 'candidate:1', '20', 1);
insert into __CRM___action (__CRM___id, about_kind, about_id, body) values ('40', 'candidate', '1', 'Called');
insert into __CRM___sync_run (id, kind, state) values ('run-1', 'manual', 'done');
insert into __CRM___sync_error (run_id, object, __CRM___id, code) values ('run-1', 'candidate', '9', 'not_found');
