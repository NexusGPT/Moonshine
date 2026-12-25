/* A person of the pages' documents as a send reads them: where a step reaches them, and all that the CRM may know them by.
   The pages keep someone of the CRM with no address, and are never given it: it is read from the copy here, for the jobs alone. */
import { z } from "zod";
import type { Queryable, Rows } from "../db/database.ts";
import type { JobPerson } from "./stored-docs.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROFILE_RE = /^https?:\/\/([\w-]+\.)?linkedin\.com\/in\/[^/?#\s]+/i;
/* the words the screens write where a person has no name or a need no title (searches/base.ts, screen-need.ts) */
const NO_VALUE = new Set(["Name not given", "New need"]);
export const str = (v: unknown) => (typeof v === "string" && !NO_VALUE.has(v.trim()) ? v.trim() : "");

/** The person's record in the CRM, by what the app keeps of it. */
export const crmIdOf = (p: JobPerson) => (p.bo?.id == null ? null : String(p.bo.id));
/** The person as the contact rules read one: a LinkedIn handle, an e-mail address, their employers now, and by what else the app and
    the CRM may know them. */
export const ruleOf = (p: JobPerson, url: string | null, email: string | null) => ({
  url,
  email,
  crmId: crmIdOf(p),
  mails: everyMail(p),
  appId: str(String(p.id ?? "")) || null,
  experience: (Array.isArray(p.positions) ? p.positions : []).map(x => ({
    company: x?.company,
    current: x?.to == null
  }))
});
/** Adds the addresses the CRM holds of its people. Someone it no longer lists gets none from it. */
export async function addCrmMails(db: Queryable, people: Map<string, JobPerson>) {
  const ids = [...new Set([...people.values()].flatMap(p => crmIdOf(p) ?? []))];
  if (!ids.length) return;
  const { rows: tables }: Rows<{ crm: boolean }> = await db.query(
    "select to_regclass('crm_person') is not null as crm"
  );
  if (tables[0]?.crm !== true) return;
  const { rows }: Rows<{ id: string; emails: unknown }> = await db.query(
    "select id, emails from crm_person where id = any($1::text[]) and removed_at is null",
    [ids]
  );
  const mails = new Map(rows.map(r => [r.id, z.array(z.string()).catch([]).parse(r.emails)]));
  for (const [id, p] of people) {
    const crmMails = mails.get(crmIdOf(p) ?? "");
    if (crmMails) people.set(id, { ...p, crmMails });
  }
}
/** The first line of what a service answered, with no e-mail address in it: the pages and the log show these words. */
export const noMail = (words: string) => words.split("\n")[0].replace(/[^\s@<>"'(]+@[^\s@<>"')]+/g, "their address");
/** Every e-mail address known of a person: theirs, in the order the screens list them (searches/people-table.ts), then the CRM's. */
function mailsOf(p: JobPerson) {
  const c = p.contact || {};
  return [c.workEmail, c.personalEmails, c.recommendedPersonalEmail, c.emails, p.email, p.emails, p.crmMails]
    .flat()
    .map(v => str(typeof v === "string" ? v : v?.address))
    .filter(Boolean);
}
/** The same, with the address of a contact asked for since: to know the person by, not to write to. */
export const everyMail = (p: JobPerson) => [...mailsOf(p), str(p.contact?.email)];
/** Where a step goes: the person's first e-mail address, else their profile link. */
export function addressOf(p: JobPerson, channel: string) {
  if (channel !== "email") return PROFILE_RE.test(str(p.linkedin)) ? str(p.linkedin) : null;
  return mailsOf(p).find(v => EMAIL_RE.test(v)) ?? null;
}
