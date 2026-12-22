/* Use cases: save and delete a view of the People table (actions `save-saved-view`, `delete-saved-view`).

   save   In: tx, { memberId, input { viewId | null, name, list }, now }. viewId null -> a new row owned by the
          caller; else the caller's own row (another person's or an unknown id -> not-found), name and list
          replaced. The list is checked by the contract's listStateSchema before it is stored.
          Out: { viewId, changes }.
   delete In: { viewId }. The caller's own row only (else not-found); the row is removed.
          Out: { viewId, changes }. */

import type { Queryable, Rows } from "../../db/database.ts";
import type { ActionInput } from "../types.ts";
import type { Change, SavedView } from "../../../../src/contracts/types.ts";
import { randomUUID } from "node:crypto";
import { PeopleRefusal } from "./refusal.ts";

const OWN_SQL = `select id, name, list from saved_view where id = $1 and owner_member_id = $2 for update`;
const INSERT_SQL = `insert into saved_view (id, owner_member_id, name, list, sample) values ($1, $2, $3, $4, false)`;
const UPDATE_SQL = `update saved_view set name = $3, list = $4 where id = $1 and owner_member_id = $2`;
const DELETE_SQL = `delete from saved_view where id = $1 and owner_member_id = $2`;

export async function saveSavedView(
  tx: Queryable,
  { memberId, input }: { memberId: string; input: ActionInput<"save-saved-view"> }
) {
  const name = input.name.trim();
  if (input.viewId === null) {
    const viewId = `view-${randomUUID()}`;
    await tx.query(INSERT_SQL, [viewId, memberId, name, JSON.stringify(input.list)]);
    return { viewId, changes: [{ record: "saved-view", id: viewId, field: "name", before: null, after: name }] };
  }
  const owned: Rows<Pick<SavedView, "id" | "name" | "list">> = await tx.query(OWN_SQL, [input.viewId, memberId]);
  const own = owned.rows[0];
  if (!own) throw new PeopleRefusal("not-found", "No saved view of yours has this id", "viewId");
  await tx.query(UPDATE_SQL, [own.id, memberId, name, JSON.stringify(input.list)]);
  const changes: Change[] = [];
  if (own.name !== name)
    changes.push({ record: "saved-view", id: own.id, field: "name", before: own.name, after: name });
  if (JSON.stringify(own.list) !== JSON.stringify(input.list))
    changes.push({ record: "saved-view", id: own.id, field: "list", before: own.list, after: input.list });
  return { viewId: own.id, changes };
}

export async function deleteSavedView(
  tx: Queryable,
  { memberId, input }: { memberId: string; input: ActionInput<"delete-saved-view"> }
) {
  const owned: Rows<Pick<SavedView, "id" | "name" | "list">> = await tx.query(OWN_SQL, [input.viewId, memberId]);
  const own = owned.rows[0];
  if (!own) throw new PeopleRefusal("not-found", "No saved view of yours has this id", "viewId");
  await tx.query(DELETE_SQL, [own.id, memberId]);
  return {
    viewId: own.id,
    changes: [{ record: "saved-view", id: own.id, field: "name", before: own.name, after: null }]
  };
}
