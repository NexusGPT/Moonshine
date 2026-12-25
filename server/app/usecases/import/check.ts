/* What a file would add: the one function that reads the file, finds where its columns go, and says who is new, who is already
   here and which lines cannot be read. The check and the add both call it, so the figure on the button is the people added.

   A line is already here, the first match wins: by an e-mail address, by a LinkedIn address, and, when it has neither, by the same
   name and company. With no company either, only someone of an earlier import with none is the same person: two people of the CRM
   are never taken for one. The same comparisons inside the file make "twice", where the first line stays.
   Read against the people of the copy that are not removed (the CRM's and the earlier files') and the app's own people. */

import { z } from "zod";
import {
  type ImportCheck,
  type ImportColumn,
  type ImportField,
  type KnownBy,
  MAX_COLUMNS,
  MAX_LINES,
  MAX_SIGNS,
  type Unread
} from "../../../../src/contracts/import.ts";
import { positionsOf } from "../../../../src/contracts/crm-connector.ts";
import { plain } from "../../crm-copy/common.ts";
import { appKey, copyKey, linkKeys, mailKey } from "../../crm-copy/file-opt-outs.ts";
import { employerKey, nameKey } from "../../crm-copy/doubles.ts";
import { matchLinkSql } from "../../crm-copy/person-linkedin.ts";
import type { Queryable } from "../../crm-copy/schema.ts";
import { FILE_SOURCE } from "../../crm-copy/sources.ts";
import type { Rows } from "../../db/database.ts";
import { handleSql } from "../../found/identity.ts";
import { peopleOf } from "../../schedule/sequences.ts";
import { handleIn, isProtectedHeading, mailsOf, matchColumns, optedOut, saysOfMail } from "./columns.ts";
import { readCsv } from "./csv.ts";

/** A file that cannot be imported at all. The message is what the person reads. */
export class FileRefusal extends Error {}

/** A line of the file that holds. */
export type FilePerson = {
  line: number;
  first: string | null;
  last: string | null;
  name: string;
  emails: string[];
  /** the name its LinkedIn address ends with */
  handle: string | null;
  title: string | null;
  company: string | null;
  town: string | null;
  country: string | null;
  phone: string | null;
  skills: string | null;
  /** null when the file does not say */
  noEmail: boolean | null;
};

/** How many of a list the answer names. */
const SHOWN = 50;
const LONGEST = 500;
const LONGEST_NAME = 200;

/** A value as it is kept: on one line, with no control sign (Postgres refuses U+0000, and one would fail the whole import), cut.
    An apostrophe before = + - @ is the one our own export adds. */
function clean(value: string | undefined, longest = LONGEST): string | null {
  const said = (value ?? "")
    .slice(0, longest * 4)
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\p{Cs}]/gu, "")
    .replace(/ +/g, " ")
    .trim()
    .replace(/^'(?=[=+\-@])/, "")
    .slice(0, longest)
    .replace(/\p{Cs}$/u, "") /* a sign the cut parted in two */
    .trim();
  return said || null;
}

/** "Last, First", else the last word is the last name. */
function split(full: string): [string | null, string | null] {
  const comma = full.indexOf(",");
  if (comma > 0) return [full.slice(comma + 1).trim() || null, full.slice(0, comma).trim()];
  const words = full.split(" ");
  return words.length > 1 ? [words.slice(0, -1).join(" "), words[words.length - 1]] : [full, null];
}

/** The person of a line, or null when it names nobody. */
function personOf(line: number, cells: string[], at: Map<ImportField, number>): FilePerson | null {
  const cell = (field: ImportField) => {
      const place = at.get(field);
      return place === undefined ? undefined : cells[place];
    },
    value = (field: ImportField) => clean(cell(field)),
    named = (field: ImportField) => clean(cell(field), LONGEST_NAME),
    full = named("name"),
    lastName = named("lastName"),
    [first, last] = lastName || !full ? [named("firstName"), lastName] : split(full),
    name = [first, last].filter(Boolean).join(" ");
  if (!/[\p{L}\p{N}]/u.test(name)) return null;
  const emails = mailsOf(value("email") ?? "").map(mail => mail.toLowerCase());
  return {
    line,
    first,
    last,
    name,
    emails: [...new Set(emails)],
    handle: handleIn(value("linkedin") ?? ""),
    title: value("title"),
    company: value("company"),
    town: value("town"),
    country: value("country"),
    phone: value("phone"),
    /* a list in a cell can have a line for each */
    skills: clean(cell("skills")?.replace(/[\r\n]+/g, ", ")),
    noEmail: optedOut(value("noEmail"))
  };
}

/** The LinkedIn address of a handle, as it is stored. */
export const linkOf = (handle: string) => `https://www.linkedin.com/in/${encodeURIComponent(handle)}`;

const nameOf = (name: string | null | undefined) =>
  nameKey(
    plain(name)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
  );
const NOWHERE = "";
const employerOf = (company: string | null | undefined) => (company && employerKey(company)) || NOWHERE;
const both = (name: string, employer: string) => JSON.stringify([name, employer]);

/** Who is known, by each of the three. */
type Known<Who> = { mails: Map<string, Who[]>; handles: Map<string, Who[]>; names: Map<string, Who[]> };
const nobody = <Who>(): Known<Who> => ({ mails: new Map(), handles: new Map(), names: new Map() });
function put<Who>(by: Map<string, Who[]>, key: string, who: Who) {
  const had = by.get(key);
  if (had) had.push(who);
  else by.set(key, [who]);
}
/** What names someone with neither address. */
const namedAs = (p: FilePerson) => both(nameOf(p.name), employerOf(p.company));
/** What says that this person is known, and everybody an address or the name of theirs stands for. */
function knownBy<Who>(p: FilePerson, known: Known<Who>): { by: KnownBy; who: Who[] } | null {
  const mails = p.emails.flatMap(mail => known.mails.get(mail) ?? []),
    handles = (p.handle && known.handles.get(p.handle)) || [],
    names = (!p.emails.length && !p.handle && known.names.get(namedAs(p))) || [],
    who = [...new Set([...mails, ...handles, ...names])];
  return who.length ? { by: mails.length ? "email" : handles.length ? "linkedin" : "name", who } : null;
}
function remember(p: FilePerson, known: Known<FilePerson>) {
  for (const mail of p.emails) put(known.mails, mail, p);
  if (p.handle) put(known.handles, p.handle, p);
  put(known.names, namedAs(p), p);
}

/** Those of the copy that are one of these people, by the key an opt-out of theirs is kept under (file-opt-outs.ts). */
async function inCopy(db: Queryable, people: FilePerson[], known: Known<string>) {
  const mails = people.flatMap(p => p.emails),
    handles = new Set(people.flatMap(p => p.handle ?? [])),
    names = new Set(people.flatMap(p => (p.emails.length || p.handle ? [] : nameOf(p.name))));
  if (mails.length) {
    const { rows }: Rows<{ mail: string; id: string }> = await db.query(
      `select distinct f.mail, b.id from crm_person b
         cross join lateral jsonb_array_elements_text(case when jsonb_typeof(b.emails) = 'array' then b.emails else '[]'::jsonb end) e
         join unnest($1::text[]) f(mail) on f.mail = lower(btrim(e))
       where b.removed_at is null`,
      [mails]
    );
    for (const { mail, id } of rows) put(known.mails, mail, copyKey(id));
  }
  if (handles.size) {
    /* a CRM keeps an address with an accent as it is or as %C3%A9 */
    const written = [...handles].flatMap(h => [h, encodeURIComponent(h).toLowerCase()]);
    const { rows }: Rows<{ handle: string; id: string }> = await db.query(
      `select distinct f.handle, b.id from crm_person b
         join unnest($1::text[]) f(handle) on f.handle = ${handleSql(matchLinkSql("b.linkedin_url", "b.id"))}
       where b.removed_at is null`,
      [written]
    );
    for (const { handle, id } of rows) put(known.handles, handleIn(`linkedin.com/in/${handle}`) ?? handle, copyKey(id));
  }
  if (!names.size) return;
  const { rows: all }: Rows<{ id: string; nameSearch: string }> = await db.query(
      "select id, name_search from crm_person where removed_at is null"
    ),
    same = all.filter(r => names.has(nameOf(r.nameSearch))).map(r => r.id);
  if (!same.length) return;
  const { rows }: Rows<{ id: string; nameSearch: string; company: string | null; file: boolean; jobs: unknown }> =
    await db.query(
      `select id, name_search, raw_list -> 'positions' -> 0 ->> 'company' as company,
       coalesce(raw_list ->> 'connector' = $2, false) as file, raw_technical #> '{attributes,references}' as jobs
     from crm_person where id = any($1::text[])`,
      [same, FILE_SOURCE]
    );
  for (const r of rows) {
    const now = positionsOf({ references: r.jobs }).find((job: { to: string | null }) => job.to === null),
      employer = employerOf(r.company ?? now?.company);
    if (employer || r.file) put(known.names, both(nameOf(r.nameSearch), employer), copyKey(r.id));
  }
}

/** The app's own people, found by a search or added by hand, the same way. Answers what else each is known by. */
async function inApp(db: Queryable, known: Known<string>): Promise<Map<string, string[]>> {
  const also = new Map<string, string[]>();
  for (const [id, p] of await peopleOf(db)) {
    if (p.removed) continue;
    const who = appKey(id),
      keys: string[] = [];
    also.set(who, keys);
    const c = p.contact ?? {};
    for (const v of [c.workEmail, c.personalEmails, c.recommendedPersonalEmail, c.emails, p.email, p.emails].flat()) {
      const mail = typeof v === "string" ? v : v?.address;
      const address = typeof mail === "string" ? mail.trim().toLowerCase() : "";
      if (!address) continue;
      put(known.mails, address, who);
      keys.push(mailKey(address));
    }
    for (const link of [p.linkedin, p.linkedin_url, p.url]) {
      const handle = typeof link === "string" ? handleIn(link) : null;
      if (!handle) continue;
      put(known.handles, handle, who);
      keys.push(...linkKeys(handle));
    }
    const employer = employerOf(p.positions?.[0]?.company);
    if (employer) put(known.names, both(nameOf(p.name), employer), who);
  }
  return also;
}

/** What the lines of the copy are known by besides their key: an opt-out has to outlive a line that is erased. */
async function addressesOf(db: Queryable, who: string[]): Promise<string[]> {
  if (!who.length) return [];
  const { rows }: Rows<{ mails: unknown; handle: string | null }> = await db.query(
    `select b.emails as mails, ${handleSql(matchLinkSql("b.linkedin_url", "b.id"))} as handle
     from crm_person b join unnest($1::text[]) k on k = 'copy:' || b.id`,
    [who]
  );
  return rows.flatMap(r => {
    const handle = r.handle && (handleIn(`linkedin.com/in/${r.handle}`) ?? r.handle),
      mails = z.array(z.string()).catch([]).parse(r.mails);
    return [
      ...mails.flatMap(mail => (mail.trim() ? [mailKey(mail.trim().toLowerCase())] : [])),
      ...(handle ? linkKeys(handle) : [])
    ];
  });
}
/** Which of these the CRM or an earlier file already says opted out. */
async function alreadyOut(db: Queryable, who: string[]): Promise<Set<string>> {
  if (!who.length) return new Set();
  const { rows }: Rows<{ key: string }> = await db.query(
    `select key from file_opt_out where key = any($1::text[])
     union select 'copy:' || id from crm_person where no_email and 'copy:' || id = any($1::text[])`,
    [who]
  );
  return new Set(rows.map(r => r.key));
}

/** What the file would add, the people themselves, and the keys under which the opt-outs of those already here are kept. */
export async function checkFile(
  db: Queryable,
  { text, columns }: { text: string; columns?: (ImportField | null)[] }
): Promise<{ answer: ImportCheck; people: FilePerson[]; optOuts: string[] }> {
  if (text.length > MAX_SIGNS) throw new FileRefusal("This file is over 5 MB.");
  const { headings, lines } = readCsv(text, MAX_LINES);
  if (!lines.length) throw new FileRefusal("This file is empty.");
  if (lines.length > MAX_LINES) throw new FileRefusal("This file is over 20,000 lines.");
  if (headings.length > MAX_COLUMNS) throw new FileRefusal("This file has over 500 columns.");

  const good = lines.filter(l => !l.broken).map(l => l.cells),
    kept = headings.map(h => isProtectedHeading(h)),
    to = columns ? headings.map((_, i) => (kept[i] ? null : (columns[i] ?? null))) : matchColumns(headings, good),
    at = new Map(to.flatMap((field, i): [ImportField, number][] => (field ? [[field, i]] : [])));

  const unread: { line: number; why: Unread }[] = [],
    inFile = nobody<FilePerson>(),
    once: FilePerson[] = [];
  for (const { line, cells, broken } of lines) {
    const p = broken ? null : personOf(line, cells, at);
    if (!p) unread.push({ line, why: broken ? "broken" : "no-name" });
    else {
      const twice = knownBy(p, inFile);
      if (twice) {
        unread.push({ line, why: "twice" });
        /* the line goes, the opt-out it holds does not */
        if (p.noEmail) for (const kept of twice.who) kept.noEmail = true;
      } else {
        remember(p, inFile);
        once.push(p);
      }
    }
  }

  const known = nobody<string>(),
    here: ImportCheck["here"]["first"] = [],
    people: FilePerson[] = [],
    out: { p: FilePerson; who: string[] }[] = [];
  let also = new Map<string, string[]>();
  if (once.length) {
    await inCopy(db, once, known);
    also = await inApp(db, known);
  }
  for (const p of once) {
    const had = knownBy(p, known);
    if (!had) people.push(p);
    else {
      here.push({ name: p.name, by: had.by });
      if (p.noEmail) out.push({ p, who: had.who });
    }
  }
  const who = out.flatMap(o => o.who),
    already = await alreadyOut(db, who),
    optOuts = [
      ...who,
      ...who.flatMap(key => also.get(key) ?? []),
      ...(await addressesOf(db, who)),
      ...out.flatMap(({ p }) => [...p.emails.map(mailKey), ...(p.handle ? linkKeys(p.handle) : [])])
    ];

  const answer: ImportCheck = {
    columns: headings.flatMap((h, i): ImportColumn[] => {
      const sample = clean(good.find(cells => cells[i]?.trim())?.[i]) ?? "",
        heading = clean(h) ?? "";
      if (!heading && !sample) return [];
      if (kept[i]) return [{ at: i, heading, sample: "", to: null, protected: true }];
      const aboutMail =
        !to[i] &&
        saysOfMail(
          h,
          good.map(cells => cells[i] ?? "")
        );
      return [{ at: i, heading, sample, to: to[i], ...(aboutMail ? { aboutMail } : {}) }];
    }),
    add: people.length,
    here: { n: here.length, first: here.slice(0, SHOWN) },
    optOuts: out.filter(o => o.who.some(key => !already.has(key))).length,
    unread: { n: unread.length, first: unread.slice(0, SHOWN) }
  };
  return { answer, people, optOuts: [...new Set(optOuts)] };
}
