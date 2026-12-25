/* Erases what was copied about a person or a client 30 days after the CRM stopped listing them (removed.ts): for good. It comes back
   only when the CRM lists them again.

   Never erased: whoever the agency still works with (in-use.ts), the people of an imported file, the sample's lines, and whatever a
   recruiter wrote: notes, needs, messages, sequences, and the answers on duplicates. When it cannot be told who is in use, this throws and
   nobody is erased.

   Someone who must not be written to is emptied instead (KEEPS): a later search could find them again, and only their address and their
   mark say no.

   One batch at a time, in one transaction. The lines are locked while they still are removed, so one the CRM lists again meanwhile
   is either left alone or, once erased, written anew by the copy. */

import type { Database, Queryable, Rows } from "../db/database.ts";
import { forgetIndex } from "../match/store.ts";
import { optedOutInFile } from "./file-opt-outs.ts";
import { inUse } from "./in-use.ts";
import { forgetStamps } from "./person-photos.ts";
import { forgetKept } from "./read/kept.ts";
import { emptied, overBefore } from "./removed.ts";
import { LINES, ofACrm } from "./sources.ts";

/** The most lines of one table a batch takes. */
const BATCH = 200;
/** The marks that keep a line of crm_person: do not contact, and no e-mail, whether the CRM or an imported file says it. */
const KEEPS = `(do_not_contact or no_email is true or ${optedOutInFile("crm_person")})`;

/** Every column of crm_person an emptied line loses, with what it holds then. What stays: id, kind, crm_id, emails, linkedin_url, the
    marks, and the days of the copy. */
const EMPTY: readonly [columns: string, value: string][] = [
  [
    `first_name last_name title town country state type_of availability real_availability experience skills source evaluations
     main_manager_id hr_manager_id agency_id summary description training comments crm_created_at crm_updated_at raw_information
     raw_technical search detail_synced_at missing_since`,
    "null"
  ],
  ["phones tools languages diplomas expertise_areas activity_areas mobility_areas", "'[]'::jsonb"],
  ["name_search", "''"],
  /* whose line it is: the copy of that CRM fills it again */
  ["raw_list", "jsonb_strip_nulls(jsonb_build_object('connector', raw_list -> 'connector'))"]
];
const EMPTY_SQL = `update crm_person set erased_at = $2::timestamptz,
  linkedin_url = coalesce(nullif(btrim(linkedin_url), ''),
    (select value ->> 'url' from app_state where key = '@server/person-linkedin.' || crm_person.id)),
  ${EMPTY.flatMap(([columns, value]) => columns.split(/\s+/).map(c => `${c} = ${value}`)).join(", ")}
  where id = any($1::text[]) and removed_at < $3::timestamptz and ${KEEPS}`;

const [PEOPLE, CLIENTS, CONTACTS, REQUESTS, PROPOSALS, ACTIONS] = LINES;
/** A line of a CRM whose 30 days are over; $1 is the moment before which they are. */
const over = (line: (typeof LINES)[number]) => `removed_at < $1::timestamptz and ${ofACrm(line)}`;

/** The keys of the lines of each table that go now, for who is in use. `lock`: the lines are locked, and one a copy is writing is left
    for later. The lines that hang on someone, a client or a request have days of their own; those of one in use stay with them. */
async function due(
  db: Queryable,
  used: Awaited<ReturnType<typeof inUse>>,
  before: Date,
  { lock = false, most = BATCH }: { lock?: boolean; most?: number } = {}
) {
  const people = [...used.people],
    clients = [...used.clients],
    requests = [...used.requests];
  const keys = async (line: (typeof LINES)[number], free: string, args: unknown[], key = "crm_id") => {
    const { rows }: Rows<{ id: string }> = await db.query(
      `select ${key} as id from ${line.table} where ${over(line)} and ${free}
       order by removed_at, ${key} limit ${most}${lock ? " for update skip locked" : ""}`,
      [before, ...args]
    );
    return rows.map(r => r.id);
  };
  return {
    people: await keys(PEOPLE, `id <> all($2::text[]) and not ${emptied()}`, [people], "id"),
    clients: await keys(CLIENTS, "crm_id <> all($2::text[])", [clients]),
    requests: await keys(REQUESTS, "crm_id <> all($2::text[])", [requests]),
    contacts: await keys(
      CONTACTS,
      "not exists (select 1 from crm_opportunity o where o.crm_id = any($2::text[]) and o.contact_id = crm_contact.crm_id)",
      [requests]
    ),
    proposals: await keys(
      PROPOSALS,
      "coalesce(person_id <> all($2::text[]), true) and coalesce(opportunity_id <> all($3::text[]), true)",
      [people, requests]
    ),
    actions: await keys(
      ACTIONS,
      "coalesce(about_kind || ':' || about_id <> all($2::text[]), true) and coalesce(company_id <> all($3::text[]), true)",
      [[...people, ...clients.map(id => `company:${id}`), ...requests.map(id => `opportunity:${id}`)], clients]
    )
  };
}
const nobody = (lines: Awaited<ReturnType<typeof due>>) => Object.values(lines).every(ids => !ids.length);

/** What hangs on the keys of these people in app_state: photo, link, files with their pieces and texts, links and waiting pairs. */
async function dropKept(tx: Queryable, ids: string[]) {
  const { rows }: Rows<{ key: string }> = await tx.query(
    `select key from app_state where case when key ~ '^@server/person-(file|file-text|cv)\\.[0-9a-f]{16}$'
       or left(key, 22) in ('@server/crm-doubles.l.', '@server/crm-doubles.p.')
     then coalesce(value ->> 'person', value ->> 'copy') = any($1::text[]) else false end`,
    [ids]
  );
  const keys = [
    ...rows.map(r => r.key),
    ...ids.flatMap(id => [
      `@server/person-photo.${id}`,
      `@server/person-photo.${id}.d`,
      `@server/person-linkedin.${id}`,
      `@server/person-cvs.${id}`
    ])
  ];
  await tx.query(
    `delete from app_state where key = any($1::text[])
       or substring(key from '^(@server/person-file\\.[0-9a-f]{16})\\.p[0-9]+$') = any($1::text[])`,
    [keys]
  );
}

/** What the page saved of them in "data": the entry of a person of the copy goes; one found elsewhere that was made one with a line of
    the copy stays, without what it had of the CRM but a mark that is kept. */
const PAGES_SQL = `update app_state set updated_at = now(), updated_by = 'crm-copy', value = (
    with doc as (select coalesce(value -> 'd', value) as d)
    select case when value ? 'd' then jsonb_set(value, '{d,people}', left_in) else jsonb_set(value, '{people}', left_in) end
    from doc, lateral (
      select coalesce(jsonb_agg(
        case when p #>> '{bo,id}' = any($2::text[]) then jsonb_set(p, '{bo}', jsonb_build_object(
               'id', p #> '{bo,id}', 'kind', p #> '{bo,kind}', 'doNotContact', p #> '{bo,doNotContact}'))
             when p #>> '{bo,id}' = any($1::text[]) then p - 'bo'
             else p end order by i), '[]'::jsonb) as left_in
      from jsonb_array_elements(d -> 'people') with ordinality t(p, i)
      where not (coalesce(p ->> 'id' = any($1::text[]), false) and coalesce(p #>> '{bo,id}', p ->> 'id') = p ->> 'id')) l)
  where key = 'data' and jsonb_typeof(coalesce(value -> 'd', value) -> 'people') = 'array'
    and exists (select 1 from jsonb_array_elements(coalesce(value -> 'd', value) -> 'people') p
      where p ->> 'id' = any($1::text[]) or p #>> '{bo,id}' = any($1::text[]))`;

async function erasePeople(tx: Queryable, ids: string[], now: Date) {
  const before = overBefore(now);
  const { rows: spared }: Rows<{ id: string }> = await tx.query(
    `select id from crm_person where id = any($1::text[]) and ${KEEPS}`,
    [ids]
  );
  await tx.query(EMPTY_SQL, [ids, now, before]);
  await tx.query(
    `delete from crm_person where id = any($1::text[]) and removed_at < $2::timestamptz and not ${KEEPS}`,
    [ids, before]
  );
  await tx.query("delete from crm_positioning where person_id = any($1::text[])", [ids]);
  await tx.query(
    `delete from crm_action where (about_kind, about_id) in
       (select split_part(k, ':', 1), substr(k, strpos(k, ':') + 1) from unnest($1::text[]) k)`,
    [ids]
  );
  await dropKept(tx, ids);
  await tx.query(PAGES_SQL, [ids, spared.map(r => r.id)]);
}

async function eraseClients(tx: Queryable, ids: string[], now: Date) {
  await tx.query("delete from crm_company where crm_id = any($1::text[]) and removed_at < $2::timestamptz", [
    ids,
    overBefore(now)
  ]);
  await tx.query("delete from app_state where key = any($1::text[])", [
    ids.flatMap(id => [`client-logo.${id}`, `@server/client-logo.none.${id}`])
  ]);
}

type Erased = { people: number; clients: number };
/** Erases one batch: at most BATCH people, BATCH clients, and as many of each other kind of line. Answers how many people and clients. */
export async function eraseGone(db: Pick<Database, "query" | "transaction">, now: Date): Promise<Erased> {
  const none = { people: 0, clients: 0 },
    before = overBefore(now);
  const { rows: made } = await db.query(
    "select 1 as made where to_regclass('crm_sync_run') is not null and to_regclass('app_state') is not null"
  );
  if (!made.length) return none;
  /* most ticks end here: nothing is read, and no document is locked */
  const { rows: first }: Rows<{ due: boolean }> = await db.query(
    `select ${LINES.map(l => `exists (select 1 from ${l.table} where ${over(l)}${l === PEOPLE ? ` and not ${emptied()}` : ""})`).join(" or ")} as due`,
    [before]
  );
  if (!first[0].due) return none;
  /* someone in use stays for as long as they are: their being over is no reason to lock a document at every tick */
  if (nobody(await due(db, await inUse(db), before, { most: 1 }))) return none;

  const erased = await db.transaction(async tx => {
    /* the lock every writer of these tables takes, before the documents': the clearing of the sample takes the two in this order */
    await tx.query(`lock table ${LINES.map(l => l.table).join(", ")} in row exclusive mode`);
    const used = await inUse(tx, { lock: true });
    const lines = await due(tx, used, before, { lock: true });
    if (lines.people.length) await erasePeople(tx, lines.people, now);
    if (lines.clients.length) await eraseClients(tx, lines.clients, now);
    for (const [{ table }, ids] of [
      [REQUESTS, lines.requests],
      [CONTACTS, lines.contacts],
      [PROPOSALS, lines.proposals],
      [ACTIONS, lines.actions]
    ] as const)
      if (ids.length)
        await tx.query(`delete from ${table} where crm_id = any($1::text[]) and removed_at < $2::timestamptz`, [
          ids,
          before
        ]);
    return lines;
  });
  if (nobody(erased)) return none;
  /* no run of a copy tells these that its lines changed */
  forgetStamps(db);
  forgetKept(db);
  forgetIndex();
  return { people: erased.people.length, clients: erased.clients.length };
}
