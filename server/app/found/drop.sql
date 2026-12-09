-- Undo of the found store, BY HAND ONLY (never run by code): drops the two tables of server/app/found/schema.mjs and nothing else.
-- Their rows are lost; the run documents in app_state are not touched.
drop table if exists found_person_source;
drop table if exists found_person;
