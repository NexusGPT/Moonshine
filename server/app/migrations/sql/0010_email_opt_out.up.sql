-- 0010 e-mail opt-outs: what a CRM or an imported file says of a person: no_email, they opted out of e-mail; no_calls, they asked not
-- to be called. Null is "it does not say", which is not "no". Neither is do_not_contact, which stops every channel.
-- The index holds only the people who opted out of e-mail: they are looked up before an e-mail leaves.
-- The way back drops both columns, and the opt-outs with them: a copy of the CRM brings its own back, a file's are lost.

alter table crm_person add column if not exists no_email boolean, add column if not exists no_calls boolean;
create index if not exists crm_person_no_email on crm_person (id) where no_email;
