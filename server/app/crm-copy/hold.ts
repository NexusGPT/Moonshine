/* Who a copy kept although the CRM no longer lists them (contract-copy.ts closeList decides it): how many, a few of their names, and
   their removal, which only an administrator's press makes.

   A press removes exactly the lines its question counted. The question carries a token of those lines; the removal reads them again
   under a lock, and another token removes nobody. While the last list of the CRM is empty nobody is on hold: a permission or a filter
   is the usual cause, and it is fixed in the CRM. */

import { createHash } from "node:crypto";
import type { CopyState, Held } from "../../../src/contracts/setup.ts";
import type { Rows } from "../db/database.ts";
import { forgetIndex } from "../match/store.ts";
import { type CopyObject, LISTS, OPEN_STATE } from "./contract-copy.ts";
import { forgetKept } from "./read/kept.ts";
import type { Database, Queryable } from "./schema.ts";
import { ofACrm } from "./sources.ts";

const NAMES = 3;

/** The lines of one CRM that are not removed; $1 is its name. */
const live = (object: CopyObject) => `removed_at is null and ${LISTS[object].raw} ->> 'connector' = $1`;
/** How many lines of a list were kept by an empty one: those there, when the last list read to its end held nothing. The former CRM's
    count too: a new one's empty list removes none of that kind, whatever its other lists hold (engine.ts). */
const emptySql = (object: CopyObject, only = "") =>
  `case when (select progress -> 'objects' -> '${object}' ->> 'read' from crm_sync_run
     where progress ->> 'connector' = $1 and progress -> 'objects' -> '${object}' ->> 'whole' = 'true'
     order by started_at desc limit 1) = '0'
   then (select count(*) from ${LISTS[object].table} where removed_at is null and ${ofACrm(LISTS[object])}${only}) else 0 end::int`;
const EMPTY_SQL = `select ${emptySql("people")} as people, ${emptySql("clients")} as clients,
  ${emptySql("needs", ` and state = ${OPEN_STATE}`)} as requests`;

async function emptyOf(db: Queryable, name: string): Promise<CopyState["empty"]> {
  const {
    rows: [kept]
  }: Rows<NonNullable<CopyState["empty"]>> = await db.query(EMPTY_SQL, [name]);
  return kept.people || kept.clients || kept.requests ? kept : undefined;
}

/** What the last copies of this CRM kept, for the state every screen reads: figures only. Nothing to say: no field. */
export async function holdOf(db: Queryable, name: string): Promise<Pick<CopyState, "hold" | "empty">> {
  const empty = await emptyOf(db, name);
  if (empty) return { empty };
  const {
    rows: [hold]
  }: Rows<NonNullable<CopyState["hold"]>> = await db.query(
    `select (select count(*)::int from crm_person where ${live("people")} and missing_since is not null) as people,
       (select count(*)::int from crm_company where ${live("clients")} and missing_since is not null) as clients`,
    [name]
  );
  return hold.people || hold.clients ? { hold } : {};
}

type Line = { id: string; name: string };
async function linesHeld(db: Queryable, name: string, lock = "") {
  if (await emptyOf(db, name)) return { people: [], clients: [] };
  const people: Rows<Line> = await db.query(
    `select id, concat_ws(' ', first_name, last_name) as name from crm_person
     where ${live("people")} and missing_since is not null order by id ${lock}`,
    [name]
  );
  const clients: Rows<Line> = await db.query(
    `select crm_id as id, name from crm_company where ${live("clients")} and missing_since is not null order by crm_id ${lock}`,
    [name]
  );
  return { people: people.rows, clients: clients.rows };
}
const idsOf = (lines: Line[]) => lines.map(l => l.id);
const namesOf = (lines: Line[]) =>
  lines
    .map(l => l.name)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "en"));
function question({ people, clients }: { people: Line[]; clients: Line[] }): Held {
  return {
    people: people.length,
    clients: clients.length,
    names: [...namesOf(people), ...namesOf(clients)].slice(0, NAMES),
    token: createHash("md5")
      .update(JSON.stringify([idsOf(people), idsOf(clients)]))
      .digest("hex")
  };
}

/** What the question says: how many, three names at most (people first, then clients, by the alphabet), and the token. */
export const heldNames = async (db: Queryable, name: string): Promise<Held> => question(await linesHeld(db, name));

/** Removes the people and clients the token stands for, or nobody: `now` is then what is on hold instead. */
export async function removeHeld(
  db: Pick<Database, "transaction">,
  name: string,
  token: string
): Promise<{ removed: { people: number; clients: number } } | { now: Held }> {
  const done = await db.transaction(async tx => {
    const lines = await linesHeld(tx, name, "for update"),
      now = question(lines);
    if (now.token !== token || !(now.people || now.clients)) return { now };
    /* by number, not by the mark: a copy may put others on hold at this moment */
    await tx.query("update crm_person set removed_at = now(), missing_since = null where id = any($1::text[])", [
      idsOf(lines.people)
    ]);
    await tx.query("update crm_company set removed_at = now(), missing_since = null where crm_id = any($1::text[])", [
      idsOf(lines.clients)
    ]);
    return { removed: { people: now.people, clients: now.clients } };
  });
  if ("removed" in done) {
    /* no run of a copy tells these two that its lines changed */
    forgetKept(db);
    forgetIndex();
  }
  return done;
}
