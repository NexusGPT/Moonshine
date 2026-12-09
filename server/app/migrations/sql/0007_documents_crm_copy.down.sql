-- Reverses 0007_documents_crm_copy. The runner refuses it while any of these tables holds a row.
-- The two extensions stay: another table may use them.
drop table crm_sync_error;
drop table crm_sync_run;
drop table crm_action;
drop table crm_positioning;
drop table crm_person;
drop table crm_opportunity;
drop table crm_contact;
drop table crm_company;
drop table app_state;
