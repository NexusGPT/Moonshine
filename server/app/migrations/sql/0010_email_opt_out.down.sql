-- Reverses 0010_email_opt_out. THE OPT-OUTS ARE LOST: who asked for no e-mail or no calls reads as unknown again, so they can be
-- written to. A copy of the CRM brings back what the CRM says; what an imported file said does not come back.
drop index crm_person_no_email;
alter table crm_person drop column no_calls, drop column no_email;
