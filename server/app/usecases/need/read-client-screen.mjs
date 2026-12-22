/*
   In: clientId. Out: clientReadSchema payload, or null when no client has that id.
   - needs: every need of the client, newest first, with found (evaluation rows) and interviews (pipeline_entry rows whose
     stage dates hold Interview).
   - presented / accepted: pipeline_entry rows of the client's needs whose stage dates hold Presented / Accepted.
   - byYear: the same two counts by the UTC year of those stage dates, oldest year first.
   - notes: the notes whose subject is this client, newest first, with their author. */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-need.mjs").clientReadSchema>} Data */
import { ISO } from "./sql-fragments.mjs";
import { CLIENT_NOTES_JSON, CLIENT_PIPELINE } from "./read-need-criteria-screen.mjs";
import { titleOf } from "./derive.mjs";

const YEAR = (/** @type {string} */ stage) =>
  `extract(year from ((p.stage_dates->>'${stage}')::timestamptz at time zone 'UTC'))::int`;

export const CLIENT_SQL = `select c.id, c.name, c.unit, c.decider, c.earlier_placements, c.own_client, c.sample,
  (select coalesce(json_agg(json_build_object('id', n.id, 'clientText', n.client_text, 'status', n.status, 'deadline', n.deadline,
     'owner', json_build_object('id', n.owner_member_id, 'name', coalesce(b.name, n.owner_member_id)),
     'found', (select count(*)::int from evaluation e where e.need_id = n.id),
     'interviews', (select count(*)::int from pipeline_entry p where p.need_id = n.id and p.stage_dates ? 'Interview'),
     'createdAt', ${ISO("n.created_at")}, 'sample', n.sample) order by n.created_at desc, n.id), '[]'::json)
     from need n left join member b on b.id = n.owner_member_id where n.client_id = c.id) as needs,
  (select count(*)::int from ${CLIENT_PIPELINE("c.id")} and p.stage_dates ? 'Presented') as presented,
  (select count(*)::int from ${CLIENT_PIPELINE("c.id")} and p.stage_dates ? 'Accepted') as accepted,
  (select coalesce(json_agg(json_build_object('year', y.year, 'presented', y.presented, 'accepted', y.accepted) order by y.year), '[]'::json)
     from (select yy.year, sum(yy.presented)::int as presented, sum(yy.accepted)::int as accepted from (
       select ${YEAR("Presented")} as year, 1 as presented, 0 as accepted from ${CLIENT_PIPELINE("c.id")} and p.stage_dates ? 'Presented'
       union all
       select ${YEAR("Accepted")}, 0, 1 from ${CLIENT_PIPELINE("c.id")} and p.stage_dates ? 'Accepted') yy group by yy.year) y) as by_year,
  ${CLIENT_NOTES_JSON("c.id")} as notes
  from client c where c.id = $1`;

/** @param {{ db: Database, clientId: string }} args */
export async function readClientScreen({ db, clientId }) {
  /** @type {Rows<Pick<Data["client"], "id" | "name" | "unit" | "decider" | "earlierPlacements" | "ownClient" | "sample"> & { needs: (Omit<Data["needs"][number], "title"> & { clientText: string })[], presented: Data["presented"], accepted: Data["accepted"], byYear: Data["byYear"], notes: Data["notes"] }>} */
  const { rows } = await db.query(CLIENT_SQL, [clientId]);
  const r = rows[0];
  if (!r) return null;
  return {
    client: {
      id: r.id,
      name: r.name,
      unit: r.unit,
      decider: r.decider,
      earlierPlacements: r.earlierPlacements,
      ownClient: r.ownClient,
      sample: r.sample
    },
    needs: r.needs.map(({ clientText, ...n }) => ({ ...n, title: titleOf(clientText, r.name) })),
    presented: r.presented,
    accepted: r.accepted,
    byYear: r.byYear,
    notes: r.notes
  };
}
