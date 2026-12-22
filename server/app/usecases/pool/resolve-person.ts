/* Port step inside an action's transaction: turn an id the pool gave (a person id or a CRM record
   id) into the person row that stands for it.

   In: tx, the id, now (ISO).
   Computation:
     1. a person row with that id: when an active merge took it into another person, the winner;
        else itself.
     2. else a CRM record with that id: the person already linked to it (a `source` row of kind
        CRM whose detail is the record id), else a NEW person row copied from the CRM record
        (id `person-crm-<record id>`, name split at the first space, no LinkedIn facts, sample as
        the record) and its `source` row (id `source-crm-<record id>`, kind CRM, detail the
        record id). Fixed ids: a second copy of the same record is never made.
     3. else null.
   Out: { personId, crmId, created: Change[] } or null. `crmId` is the CRM record the person
   holds (from this step or an earlier link), or null. */

import type { Queryable, Rows } from "../../db/database.ts";
import type { Change } from "../../../../src/contracts/types.ts";
const PERSON_SQL = `select p.id, p.sample, pm.winner_person_id as winner
  from person p left join person_merge pm on pm.merged_person_id = p.id and not pm.undone
  where p.id = $1 order by pm.at desc limit 1`;
const LINK_SQL = `select s.person_id, s.detail as crm_id from source s where s.kind = 'CRM' and s.person_id = $1 order by s.at, s.id limit 1`;
const CRM_SQL = `select b.id, b.name, b.sample,
  (select s.person_id from source s where s.kind = 'CRM' and s.detail = b.id order by s.at, s.id limit 1) as person_id
  from crm_record b where b.id = $1`;
const INSERT_PERSON = `insert into person (id, first_name, last_name, headline, location, profile_url, languages, experiences, education, notice, fetched_at, sample)
  values ($1, $2, $3, null, null, null, '[]', '[]', '[]', null, $4, $5) on conflict (id) do nothing`;
const INSERT_SOURCE = `insert into source (id, person_id, thread_id, kind, detail, at, sample)
  values ($1, $2, null, 'CRM', $3, $4, true) on conflict (id) do nothing`;

export const crmPersonId = (crmId: string) => `person-crm-${crmId}`;

/** Split a CRM name at its first space: "Aurélie Nguyên-Lefèvre" -> "Aurélie", "Nguyên-Lefèvre". */
export function splitName(name: string) {
  const t = name.trim();
  const i = t.indexOf(" ");
  return i < 0 ? { firstName: t, lastName: "" } : { firstName: t.slice(0, i), lastName: t.slice(i + 1).trim() };
}

async function crmOf(tx: Queryable, personId: string) {
  const found: Rows<{ personId: string; crmId: string | null }> = await tx.query(LINK_SQL, [personId]);
  const link = found.rows[0];
  return link ? link.crmId : null;
}

export async function resolvePoolPerson(
  tx: Queryable,
  id: string,
  now: string
): Promise<null | { personId: string; crmId: string | null; created: Change[] }> {
  const people: Rows<{ id: string; winner: string | null }> = await tx.query(PERSON_SQL, [id]);
  const person = people.rows[0];
  if (person) {
    const personId = person.winner ?? person.id;
    return { personId, crmId: await crmOf(tx, personId), created: [] };
  }
  const crms: Rows<{ id: string; name: string; sample: boolean; personId: string | null }> = await tx.query(CRM_SQL, [
    id
  ]);
  const crm = crms.rows[0];
  if (!crm) return null;
  if (crm.personId) {
    const again = await resolvePoolPerson(tx, crm.personId, now);
    return again ? { ...again, crmId: again.crmId ?? crm.id } : null;
  }
  const personId = crmPersonId(crm.id);
  const sourceId = `source-crm-${crm.id}`;
  const { firstName, lastName } = splitName(crm.name);
  await tx.query(INSERT_PERSON, [personId, firstName, lastName, now, crm.sample]);
  await tx.query(INSERT_SOURCE, [sourceId, personId, crm.id, now]);
  return {
    personId,
    crmId: crm.id,
    created: [
      { record: "person", id: personId, field: "id", before: null, after: personId },
      { record: "source", id: sourceId, field: "kind", before: null, after: "CRM" }
    ]
  };
}
