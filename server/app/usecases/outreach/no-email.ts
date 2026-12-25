/* The one rule on e-mail opt-outs, asked right before an e-mail leaves: by the sequences job and by a reply on an e-mail
   conversation. It stops e-mail only; "Do not contact", which stops every channel, is a rule of contact (routes/v3/similar.ts).
   A line the CRM no longer lists counts: leaving the CRM is no consent. It throws when the database does not answer, and its
   callers send nothing then. */

import { appKey, linkKeys, mailKey } from "../../crm-copy/file-opt-outs.ts";
import { FILE_SOURCE } from "../../crm-copy/sources.ts";
import type { Queryable, Rows } from "../../db/database.ts";
import { handleSql } from "../../found/identity.ts";

/** Why an e-mail does not go. The screens say the same words (public/app/ui/contact-marks.ts). */
export const OPTED_OUT = "opted out of e-mail in the CRM";
/** The same, when only an imported file says it. */
export const OPTED_OUT_IN_FILE = "opted out of e-mail in an imported file";

/* The address kept from a person's files counts when the CRM holds none. Its key is written here as text, so that what sends reaches
   no module of these addresses (L9 of crm-copy/person-linkedin.test.ts); no-email.test.ts compares the two. */
const LINK = (line: string, files: boolean) =>
  files
    ? `coalesce(nullif(btrim(${line}.linkedin_url), ''), (select value ->> 'url' from app_state where key = '@server/person-linkedin.' || ${line}.id))`
    : `${line}.linkedin_url`;
const MAIL = (text: string) => `lower(btrim(${text}, E' \\t\\r\\n'))`;
const MAILS = (line: string) =>
  `select ${MAIL("e")} from jsonb_array_elements_text(case when jsonb_typeof(${line}.emails) = 'array' then ${line}.emails else '[]'::jsonb end) e`;
/* $1 their record, $2 their handle as people write it and as an address encodes it, $3 their addresses, $4 what a file may name them by.
   What their own record holds is compared too: the CRM may have them twice, and only one of the two opted out. The lines to compare with
   are those that opted out, in the CRM or in a file, so the copy is never read whole. */
const SQL = (files: boolean) => `with own as (select id, emails, linkedin_url from crm_person where id = $1::text),
  handles as (select unnest($2::text[]) as h union select ${handleSql(LINK("own", files))} from own),
  mails as (select ${MAIL("m")} as m from unnest($3::text[]) m union select x.m from own, lateral (${MAILS("own")}) x(m)),
  named as (select unnest($4::text[]) as key union select 'mail:' || m from mails where m <> '' union select 'link:' || h from handles where h <> ''),
  outs as (select id, emails, linkedin_url, raw_list ->> 'connector' is distinct from '${FILE_SOURCE}' as crm from crm_person where no_email
    union all select id, emails, linkedin_url, false from crm_person
      where id in (select substr(key, 6) from file_opt_out where left(key, 5) = 'copy:')),
  met as (select b.crm from outs b where b.id = $1::text
    or ${handleSql(LINK("b", files))} in (select h from handles where h <> '')
    or exists (select 1 from (${MAILS("b")}) x(m) join mails on mails.m = x.m where x.m <> ''))
  select exists (select 1 from met where crm) as crm,
    exists (select 1 from met) or exists (select 1 from file_opt_out f join named on named.key = f.key) as file`;

/** Whom an e-mail would go to: their record in the CRM, the id a page has for them, their LinkedIn handle, their addresses. */
type Who = { crmId: string | null; id?: string | null; handle: string | null; mails: string[] };

/** Why no e-mail may go to this person, null when one may: the CRM, or an imported file, says that they opted out, by their record, their
    LinkedIn handle, or any of their addresses, whatever their case and the spaces around them. Someone with none of these is not in the
    CRM as far as anyone can tell: null. */
export async function whyNoEmail(
  db: Queryable,
  { crmId, id = null, handle, mails }: Who
): Promise<typeof OPTED_OUT | typeof OPTED_OUT_IN_FILE | null> {
  const { rows: tables }: Rows<{ people: boolean; files: boolean }> = await db.query(
    "select to_regclass('crm_person') is not null as people, to_regclass('app_state') is not null as files"
  );
  if (tables[0]?.people !== true) return null;
  const written = handle?.trim().toLowerCase(),
    addresses = mails.map(m => m.trim());
  const { rows }: Rows<{ crm: boolean; file: boolean }> = await db.query(SQL(tables[0].files), [
    crmId,
    written ? [written, encodeURIComponent(written).toLowerCase()] : [],
    addresses,
    [
      ...(id ? [appKey(id)] : []),
      ...(written ? linkKeys(written) : []),
      ...addresses.filter(Boolean).map(m => mailKey(m.toLowerCase()))
    ]
  ]);
  /* anything but a clear "no" stops the e-mail */
  if (rows[0]?.crm !== false) return OPTED_OUT;
  return rows[0].file !== false ? OPTED_OUT_IN_FILE : null;
}

/** Whether this person opted out of e-mail. */
export const noEmail = async (db: Queryable, who: Who): Promise<boolean> => (await whyNoEmail(db, who)) !== null;
