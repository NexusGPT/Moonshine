/* Screen `need`: the composer, in ONE statement.
   In: caller member id, optional clientId (from "New need for <client>").
   Out: needReadSchema payload. `client` = that client, or null. `pastNeeds` = needs in the caller's team scope
   (IN_TEAM_SCOPE), the chosen client's first, then newest first, at most PAST_NEEDS_MAX. `clients` = every client, by name. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @import { NeedHeadRow } from "./derive.mjs" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-need.mjs").needReadSchema>} Data */
import { NEED_FROM, IN_TEAM_SCOPE, ISO } from "./sql-fragments.mjs";
import { titleOf, clientRef } from "./derive.mjs";

export const PAST_NEEDS_MAX = 20;

export const NEED_SCREEN_SQL = `select
  (select json_build_object('id', c.id, 'name', c.name, 'unit', c.unit) from client c where c.id = $2) as client,
  (select coalesce(json_agg(x.j order by x.first desc, x.created_at desc, x.id), '[]'::json) from (
     select n.id, n.created_at, (n.client_id is not distinct from $2 and $2 is not null) as first,
       json_build_object('id', n.id, 'clientText', n.client_text, 'clientId', n.client_id, 'clientName', c.name, 'clientUnit', c.unit,
         'status', n.status, 'createdAt', ${ISO("n.created_at")}, 'sample', n.sample) as j
     from ${NEED_FROM}
     where ${IN_TEAM_SCOPE}
     order by (n.client_id is not distinct from $2 and $2 is not null) desc, n.created_at desc, n.id
     limit ${PAST_NEEDS_MAX}) x) as past_needs,
  (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'unit', c.unit) order by c.name, c.id), '[]'::json)
     from client c) as clients`;

/** @param {{ db: Database, memberId: string, clientId: string | null }} args */
export async function readNeedScreen({ db, memberId, clientId }) {
  /** @type {Rows<{ client: Data["client"], pastNeeds: { id: string, clientText: string, clientId: string | null, clientName: string | null, clientUnit: string | null, status: Data["pastNeeds"][number]["status"], createdAt: string, sample: boolean }[], clients: Data["clients"] }>} */
  const { rows } = await db.query(NEED_SCREEN_SQL, [memberId, clientId ?? null]);
  const r = rows[0];
  return {
    client: r.client ?? null,
    pastNeeds: r.pastNeeds.map(p => ({
      id: p.id,
      title: titleOf(p.clientText, p.clientName),
      clientText: p.clientText,
      client: clientRef(p.clientId, p.clientName, p.clientUnit),
      status: p.status,
      createdAt: p.createdAt,
      sample: p.sample
    })),
    clients: r.clients
  };
}
