/*
   In: needId (null: the latest open need the caller may see, own first: TARGET_NEED), the caller's member id.
   Out: needCriteriaReadSchema payload, or null when no need matches.
   - criteria: must-haves first, added last, then by id.
   - pastCriteria: the criteria of the OTHER needs of the same client, newest need first (empty with no client).
   - history: the client's other needs (count); presented = pipeline_entry rows of the client's needs whose stage dates
     hold Presented; accepted = rows whose stage dates hold Accepted; the team notes on the client, newest first. */

/** @import { NeedHeadRow } from "./derive.mjs" */
/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-need.mjs").needCriteriaReadSchema>} Data */
import { NEED_FROM, NEED_HEAD_COLUMNS, ISO, TARGET_NEED, VISIBLE_NEEDS } from "./sql-fragments.mjs";
import { needHeadOf, titleOf } from "./derive.mjs";

export const CLIENT_NOTES_JSON = (
  /** @type {string} */ clientIdExpr
) => `(select coalesce(json_agg(json_build_object('id', nt.id,
     'author', json_build_object('id', nt.author_id, 'name', coalesce(au.name, nt.author_id)), 'text', nt.text,
     'mentions', nt.mentions, 'at', ${ISO("nt.at")}, 'sample', nt.sample) order by nt.at desc, nt.id), '[]'::json)
     from note nt left join member au on au.id = nt.author_id
     where nt.subject->>'kind' = 'client' and nt.subject->>'id' = ${clientIdExpr})`;

export const CLIENT_PIPELINE = (/** @type {string} */ clientIdExpr) =>
  `pipeline_entry p join need cn on cn.id = p.need_id where cn.client_id = ${clientIdExpr}`;

export const NEED_CRITERIA_SQL = `with ${VISIBLE_NEEDS} select ${NEED_HEAD_COLUMNS},
  (select coalesce(json_agg(json_build_object('id', cr.id, 'text', cr.text, 'priority', cr.priority, 'factor', cr.factor,
     'origin', cr.origin, 'quote', cr.quote, 'confirmedByClient', cr.confirmed_by_client, 'sample', cr.sample)
     order by cr.priority = 'nice-to-have', cr.origin = 'added', cr.id), '[]'::json) from criterion cr where cr.need_id = n.id) as criteria,
  (select coalesce(json_agg(json_build_object('needId', pn.id, 'needText', pn.client_text, 'needCreatedAt', ${ISO("pn.created_at")},
     'text', pc.text, 'priority', pc.priority, 'factor', pc.factor) order by pn.created_at desc, pn.id, pc.id), '[]'::json)
     from need pn join criterion pc on pc.need_id = pn.id where pn.client_id = n.client_id and pn.id <> n.id) as past_criteria,
  (select count(*)::int from need pn where pn.client_id = n.client_id and pn.id <> n.id) as past_needs,
  (select count(*)::int from ${CLIENT_PIPELINE("n.client_id")} and p.stage_dates ? 'Presented') as presented,
  (select count(*)::int from ${CLIENT_PIPELINE("n.client_id")} and p.stage_dates ? 'Accepted') as accepted,
  ${CLIENT_NOTES_JSON("n.client_id")} as notes
  from ${NEED_FROM}
  where ${TARGET_NEED}`;

/** @param {{ db: Database, needId: string | null, memberId: string }} args */
export async function readNeedCriteriaScreen({ db, needId, memberId }) {
  /** @type {Rows<NeedHeadRow & { criteria: Data["criteria"], pastCriteria: (Omit<Data["pastCriteria"][number], "needTitle"> & { needText: string })[], pastNeeds: number, presented: number, accepted: number, notes: (Data["history"]["notes"][number] & { mentions: unknown })[] }>} */
  const { rows } = await db.query(NEED_CRITERIA_SQL, [memberId, needId ?? null]);
  const r = rows[0];
  if (!r) return null;
  const head = needHeadOf(r);
  return {
    need: head,
    criteria: r.criteria,
    pastCriteria: r.pastCriteria.map(c => ({
      needId: c.needId,
      needTitle: titleOf(c.needText, head.client?.name ?? null),
      needCreatedAt: c.needCreatedAt,
      text: c.text,
      priority: c.priority,
      factor: c.factor
    })),
    history: {
      pastNeeds: r.pastNeeds,
      presented: r.presented,
      accepted: r.accepted,
      notes: r.notes.map(({ mentions: _m, ...n }) => n)
    }
  };
}
