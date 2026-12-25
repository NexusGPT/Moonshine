-- 0009 removals on hold: a person or a client that a suddenly shorter list of the CRM no longer names stays, marked with the time
-- it went missing, until the CRM lists them again or an administrator removes them (server/app/crm-copy/hold.ts). erased_at is the
-- time what was copied about someone marked "do not contact" was emptied.
-- What was copied about somebody removed is erased after 30 days. Lines removed before this step start their 30 days now, so nobody
-- is erased before the app has said so; their old date is lost.

alter table crm_person add column if not exists missing_since timestamptz, add column if not exists erased_at timestamptz;
alter table crm_company add column if not exists missing_since timestamptz;

update crm_person set removed_at = now() where removed_at is not null;
update crm_company set removed_at = now() where removed_at is not null;
update crm_contact set removed_at = now() where removed_at is not null;
update crm_opportunity set removed_at = now() where removed_at is not null;
update crm_positioning set removed_at = now() where removed_at is not null;
update crm_action set removed_at = now() where removed_at is not null;
