/* The one rule on e-mail opt-outs, asked right before an e-mail leaves: by the sequences job and by a reply on an e-mail
   conversation. It stops e-mail only; "Do not contact", which stops every channel, is a rule of contact (routes/v3/similar.ts).
   A line the CRM no longer lists counts: leaving the CRM is no consent. It throws when the database does not answer, and its
   callers send nothing then. */

import type { Queryable, Rows } from "../../db/database.ts";
import { handleSql } from "../../found/identity.ts";

/** Why an e-mail does not go. The screens say the same words (public/app/ui/contact-marks.ts). */
export const OPTED_OUT = "opted out of e-mail in the CRM";

/* The address kept from a person's files counts when the CRM holds none. Its key is written here as text, so that what sends reaches
   no module of these addresses (L9 of crm-copy/person-linkedin.test.ts); no-email.test.ts compares the two. */
const LINK = (line: string, files: boolean) =>
  files
    ? `coalesce(nullif(btrim(${line}.linkedin_url), ''), (select value ->> 'url' from app_state where key = '@server/person-linkedin.' || ${line}.id))`
    : `${line}.linkedin_url`;
const MAIL = (text: string) => `lower(btrim(${text}, E' \\t\\r\\n'))`;
const MAILS = (line: string) =>
  `select ${MAIL("e")} from jsonb_array_elements_text(case when jsonb_typeof(${line}.emails) = 'array' then ${line}.emails else '[]'::jsonb end) e`;
/* $1 their record, $2 their handle as people write it and as an address encodes it, $3 their addresses. What their own record holds is
   compared too: the CRM may have them twice, and only one of the two opted out. */
const SQL = (files: boolean) => `with own as (select id, emails, linkedin_url from crm_person where id = $1::text),
  handles as (select unnest($2::text[]) as h union select ${handleSql(LINK("own", files))} from own),
  mails as (select ${MAIL("m")} as m from unnest($3::text[]) m union select x.m from own, lateral (${MAILS("own")}) x(m))
  select exists (select 1 from crm_person b where b.no_email and (b.id = $1::text
    or ${handleSql(LINK("b", files))} in (select h from handles where h <> '')
    or exists (select 1 from (${MAILS("b")}) x(m) join mails on mails.m = x.m where x.m <> ''))) as no`;

/** Whether the CRM, or a file, says that this person opted out of e-mail: by their record, their LinkedIn handle, or any of their
    addresses, whatever their case and the spaces around them. Someone with none of the three is not in the CRM as far as anyone can
    tell: false. */
export async function noEmail(
  db: Queryable,
  { crmId, handle, mails }: { crmId: string | null; handle: string | null; mails: string[] }
): Promise<boolean> {
  const { rows: tables }: Rows<{ people: boolean; files: boolean }> = await db.query(
    "select to_regclass('crm_person') is not null as people, to_regclass('app_state') is not null as files"
  );
  if (tables[0]?.people !== true) return false;
  const written = handle?.trim().toLowerCase();
  const { rows }: Rows<{ no: boolean }> = await db.query(SQL(tables[0].files), [
    crmId,
    written ? [written, encodeURIComponent(written).toLowerCase()] : [],
    mails.map(m => m.trim())
  ]);
  /* anything but a clear "no" stops the e-mail */
  return rows[0]?.no !== false;
}
