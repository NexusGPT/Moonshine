/* Who the agency still works with: which people of the copy are in a need, a conversation or a sequence, and which clients and requests
   its needs are about. The one place that says so. The erasing (erase.ts) leaves these alone, the lists give the others their days, and
   the screens mark these "No longer in the CRM".

   The ties are in the documents the screens save, not in a table. A document names a person by "bo:<key of the copy>", or by the id
   the page gave them ("id:<id>", or the id alone); "data" and "ui.people" say which line of the copy such an id is, and so do the
   duplicates (doubles.ts). A conversation of the messaging service has that id too, in the table thread. A number alone is an old place
   in a list and names nobody.

   What is erased does not come back, so in doubt somebody is in use: a document that is not in its shape makes this throw, and nobody
   is erased then. */

import { z } from "zod";
import type { Queryable, Rows } from "../db/database.ts";
import { handleOfValue, handleSql } from "../found/identity.ts";
import { plain } from "./common.ts";
import { CRM_ID, PERSON } from "./read/requests.ts";

const ref = z.union([z.string(), z.number()]).nullish();
const refs = z.array(ref).nullish();
const people = z
  .array(z.object({ id: ref, bo: z.object({ id: ref }).nullish() }).nullable())
  .nullish()
  .transform(l => l ?? []);
const SHAPES = {
  "x.needs": z
    .array(
      z
        .object({
          people: refs,
          added: z.array(z.union([ref, z.object({ who: ref, id: ref })])).nullish(),
          gone: refs,
          clientId: ref,
          boId: ref,
          client: z.string().nullish()
        })
        .nullable()
    )
    .nullable(),
  "x.inbox": z
    .object({
      c: z.record(z.string(), z.object({ who: ref }).nullable()),
      made: z.array(z.object({ who: ref }).nullable()).nullish()
    })
    .nullable(),
  "x.sequences": z
    .object({
      list: z.array(z.unknown()),
      enrolled: z.record(z.string(), refs).nullish(),
      runs: z.record(z.string(), z.record(z.string(), z.unknown()).nullable()).nullish()
    })
    .nullable(),
  data: z.object({ people }).nullable(),
  "ui.people": z.object({ added: people }).nullable()
};
type Docs = { [key: string]: unknown };
/** A document in its shape; one that is absent holds nothing. */
function read<S extends z.ZodType>(docs: Docs, key: keyof typeof SHAPES, shape: S): z.output<S> | null {
  if (docs[key] === undefined) return null;
  const { success, data } = shape.safeParse(docs[key]);
  /* the key only: what the document holds is about people */
  if (!success) throw new Error(`the document ${key} is not in its shape: who is in use is not known`);
  return data;
}

const COPY = "bo:";
const PAGE = "id:";
const BARE = new RegExp(`^${CRM_ID}$`);

/** What the documents name. `people`: keys of the copy. `numbers`: a record's number in its CRM, where the page kept no kind.
    `pages`: the ids of the page that are no key of the copy. */
type Named = { people: Set<string>; numbers: Set<string>; pages: Set<string> } & {
  [what in "clients" | "clientNames" | "requests"]: Set<string>;
};
/** `talked`: the ids of the page whose conversation came from the messaging service. */
export function namedIn(docs: Docs, talked: string[] = []): Named {
  const out: Named = {
    people: new Set(),
    numbers: new Set(),
    pages: new Set(),
    clients: new Set(),
    clientNames: new Set(),
    requests: new Set()
  };
  /* the line of the copy each id of a page stands for */
  const lineOf = new Map<string, string[]>();
  for (const p of [
    ...(read(docs, "data", SHAPES.data)?.people ?? []),
    ...(read(docs, "ui.people", SHAPES["ui.people"])?.added ?? [])
  ]) {
    if (p?.id == null || p.bo?.id == null) continue;
    const id = String(p.id);
    lineOf.set(id, [...(lineOf.get(id) ?? []), String(p.bo.id)]);
  }
  /** every name of a person: the id as the document has it, and the lines of the copy it stands for */
  const namesOf = (v: string | number) => {
    const said = String(v);
    if (said.startsWith(COPY)) return [said];
    const id = said.startsWith(PAGE) ? said.slice(PAGE.length) : said;
    return [`${PAGE}${id}`, ...(PERSON.test(id) ? [id] : []), ...(lineOf.get(id) ?? [])].map(x =>
      x.startsWith(PAGE) ? x : COPY + x
    );
  };
  const add = (v: z.output<typeof ref>, gone: Set<string> = new Set()) => {
    if (v == null || v === "") return;
    const names = namesOf(v);
    if (names.some(n => gone.has(n))) return;
    for (const n of names) {
      const id = n.slice(COPY.length);
      if (n.startsWith(PAGE)) out.pages.add(id);
      else if (PERSON.test(id)) out.people.add(id);
      else if (BARE.test(id)) out.numbers.add(id);
    }
  };

  for (const n of read(docs, "x.needs", SHAPES["x.needs"]) ?? []) {
    if (!n) continue;
    const gone = new Set((n.gone ?? []).flatMap(v => (v == null ? [] : namesOf(v))));
    for (const v of n.people ?? []) add(v, gone);
    for (const a of n.added ?? []) add(a && typeof a === "object" ? a.who || a.id : a, gone);
    if (n.clientId != null) out.clients.add(String(n.clientId).replace(/^company:/, ""));
    if (n.boId != null) out.requests.add(String(n.boId).replace(/^opportunity:/, ""));
    if (n.client?.trim()) out.clientNames.add(plain(n.client));
  }
  const inbox = read(docs, "x.inbox", SHAPES["x.inbox"]);
  for (const t of [...Object.values(inbox?.c ?? {}), ...(inbox?.made ?? [])]) add(t?.who);
  for (const id of talked) add(PAGE + id);
  const sequences = read(docs, "x.sequences", SHAPES["x.sequences"]);
  for (const enrolled of Object.values(sequences?.enrolled ?? {})) for (const v of enrolled ?? []) add(v);
  /* taken out of a sequence, but written to by it: what was sent stays with them */
  for (const runs of Object.values(sequences?.runs ?? {}))
    for (const who of Object.keys(runs ?? {})) if (!who.startsWith("@")) add(who);
  return out;
}

/** The lines of the copy a recruiter or a shared address made one with these people of the page (doubles.ts keeps the rows). */
const MERGED_SQL = `select value ->> 'copy' as id from app_state
  where (left(key, 22) = '@server/crm-doubles.p.' and value ->> 'linked' = 'true' and value ->> 'ref' = any($1::text[]))
     or (left(key, 22) = '@server/crm-doubles.d.' and value ->> 'decision' = 'same' and substr(key, 23, 24) = any(
       select left(encode(sha256(convert_to('crm-doubles|id:' || r, 'UTF8')), 'hex'), 24) from unnest($1::text[]) r))`;
/** The lines with one of these LinkedIn handles, their own address or the one read from a file of theirs (person-linkedin.ts). */
const HANDLE_SQL = `select id from crm_person where ${handleSql("linkedin_url")} = any($1::text[])
  union select substr(key, 25) from app_state where left(key, 24) = '@server/person-linkedin.' and ${handleSql("value ->> 'url'")} = any($1::text[])`;

/** The people whose conversation came from the messaging service: the id the page gave them, and the handle of their address as each
    side may have written it. A CRM read through its connector keeps no address, so the id alone may tell. */
async function talkedTo(db: Queryable): Promise<{ ids: string[]; handles: string[] }> {
  const { rows: made } = await db.query(
    "select 1 as made where to_regclass('thread') is not null and to_regclass('person') is not null"
  );
  if (!made.length) return { ids: [], handles: [] };
  const { rows }: Rows<{ id: string; url: string | null }> = await db.query(
    `select distinct t.person_id as id, p.profile_url as url from thread t left join person p on p.id = t.person_id
     where t.person_id is not null`
  );
  return {
    ids: rows.map(r => r.id),
    handles: rows.flatMap(({ url }) => {
      const h = handleOfValue(url);
      return h ? [h, encodeURIComponent(h).toLowerCase()] : [];
    })
  };
}

type InUse = { people: Set<string>; clients: Set<string>; requests: Set<string> };
/** The keys in use: "candidate:<number>", and the numbers of the clients and the requests. `lock`: no page changes these documents
    before the end of the caller's transaction. */
export async function inUse(db: Queryable, { lock = false }: { lock?: boolean } = {}): Promise<InUse> {
  const { rows }: Rows<{ key: string; doc: unknown }> = await db.query(
    `select key, coalesce(value -> 'd', value) as doc from app_state where key = any($1::text[]) order by key${lock ? " for share" : ""}`,
    [Object.keys(SHAPES)]
  );
  const talked = await talkedTo(db);
  const named = namedIn(Object.fromEntries(rows.map(r => [r.key, r.doc])), talked.ids);
  const ids = async (sql: string, values: Iterable<string>) => {
    const list = [...values];
    if (!list.length) return [];
    const { rows: found }: Rows<{ id: string | null }> = await db.query(sql, [list]);
    return found.flatMap(r => r.id ?? []);
  };
  const people = new Set([
    ...named.people,
    ...(await ids(
      "select id from crm_person where regexp_replace(crm_id, '^s[1-9][0-9]*-', '') = any($1::text[])",
      named.numbers
    )),
    ...(await ids(MERGED_SQL, named.pages)),
    ...(await ids(HANDLE_SQL, talked.handles))
  ]);
  const clients = new Set([
    ...named.clients,
    ...(await ids("select crm_id as id from crm_company where name_search = any($1::text[])", named.clientNames)),
    ...(await ids("select company_id as id from crm_opportunity where crm_id = any($1::text[])", named.requests))
  ]);
  return { people, clients, requests: named.requests };
}
