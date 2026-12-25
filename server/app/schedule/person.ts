/* A person of the pages' documents as a send reads them: where a step reaches them, and all that the CRM may know them by. */
import type { JobPerson } from "./stored-docs.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROFILE_RE = /^https?:\/\/([\w-]+\.)?linkedin\.com\/in\/[^/?#\s]+/i;
/* the words the screens write where a person has no name or a need no title (searches/base.ts, screen-need.ts) */
const NO_VALUE = new Set(["Name not given", "New need"]);
export const str = (v: unknown) => (typeof v === "string" && !NO_VALUE.has(v.trim()) ? v.trim() : "");

/** The person's record in the CRM, by what the app keeps of it. */
export const crmIdOf = (p: JobPerson) => (p.bo?.id == null ? null : String(p.bo.id));
/** The person as the contact rules read one: a LinkedIn handle, an e-mail address, their employers now, and by what else the CRM
    may know them. */
export const ruleOf = (p: JobPerson, url: string | null, email: string | null) => ({
  url,
  email,
  crmId: crmIdOf(p),
  mails: everyMail(p),
  experience: (Array.isArray(p.positions) ? p.positions : []).map(x => ({
    company: x?.company,
    current: x?.to == null
  }))
});
/** Every e-mail address known of a person, in the order the screens list them (searches/people-table.ts). */
function mailsOf(p: JobPerson) {
  const c = p.contact || {};
  return [c.workEmail, c.personalEmails, c.recommendedPersonalEmail, c.emails, p.email, p.emails]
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
