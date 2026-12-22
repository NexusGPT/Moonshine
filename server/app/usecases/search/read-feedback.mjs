/* Use case: the shared answers to acts (toasts, the confirm box, the banner).
   In: { db, memberId, draftId } (draftId optional: the draft the confirm box is about). One SQL statement.
   Out: the feedback payload.
   - banners: the caller's connections in state stopped or out of date, with the latest stop event
     (time, reason), and the caller's products still connected.
   - confirm: the draft, when its need is one the caller may see (or it has no need): the person, the
     caller's connection for its channel, the latest message to that person by anyone at the firm,
     and the criteria the person's evaluation marks "not stated" (to check before sending).
   - toastRules and words: fixed (drawing area system, state toasts; contract WORDS). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { Payload } from "../types.ts" */
/** @typedef {Payload<typeof import("../../../../src/contracts/screens/api-search.mjs").feedbackReadSchema>} Data */
import { WORDS } from "../../../../src/contracts/index.mjs";
import { VISIBLE_NEEDS_CTE, isoSql } from "./sql.mjs";
import { productName } from "../../../settings/load.mjs";

export const UNDO_SECONDS = 6;
export const TOAST_RULES = [
  { kind: "done", label: "Done, with Undo", seconds: 6, action: "Undo" },
  { kind: "saved", label: "Saved", seconds: 3, action: null },
  { kind: "warning", label: "Warning", seconds: null, action: null },
  { kind: "failure", label: "Failure, with Retry", seconds: null, action: "Retry" }
];
export const FEEDBACK_WORDS = {
  undone: "Undone",
  notSaved: WORDS.notSaved,
  dryRunLine: WORDS.dryRunLine,
  neverSendsAlone: `${productName()} never sends without this click.`
};
const PRODUCT_OF_CHANNEL = `case d.channel when 'LinkedIn' then 'LinkedIn' when 'InMail' then 'LinkedIn Recruiter' else 'Outlook' end`;

export const FEEDBACK_SQL = `
with ${VISIBLE_NEEDS_CTE},
my_conn as (select c.* from connection c where c.member_id = $1),
last_stop as (
  select distinct on (e.connection_id) e.connection_id, e.reason, e.at from connection_event e
  join my_conn c on c.id = e.connection_id where e.kind = 'stopped'
  order by e.connection_id, e.at desc, e.id desc
),
draft as (
  select d.* from message_draft d
  where $2::text is not null and d.id = $2 and (d.need_id is null or d.need_id in (select id from vis_need))
)
select
  (select coalesce(json_agg(json_build_object(
     'connectionId', c.id, 'product', c.product, 'state', c.state, 'since', ${isoSql("coalesce(s.at, c.last_sync_at)")},
     'reason', s.reason, 'sample', c.sample) order by c.product, c.id), '[]'::json)
   from my_conn c left join last_stop s on s.connection_id = c.id where c.state in ('stopped', 'out of date')) as banners,
  (select coalesce(json_agg(distinct c.product), '[]'::json) from my_conn c where c.state = 'connected') as working,
  (select json_build_object(
     'draftId', d.id, 'channel', d.channel, 'text', d.text, 'sample', d.sample,
     'to', json_build_object('personId', p.id, 'name', btrim(p.first_name || ' ' || p.last_name), 'headline', p.headline),
     'from', (select json_build_object('connectionId', c.id, 'product', c.product, 'state', c.state, 'lastSyncAt', ${isoSql("c.last_sync_at")})
              from my_conn c where c.product = ${PRODUCT_OF_CHANNEL} order by (c.state = 'connected') desc, c.id limit 1),
     'before', (select json_build_object('at', ${isoSql("m.at")}, 'byMember', b.name)
                from message m join thread t on t.id = m.thread_id left join member b on b.id = t.owner_member_id
                where t.person_id = d.person_id and m.direction = 'out' order by m.at desc, m.id desc limit 1),
     'toCheck', (select coalesce(json_agg(cr.text order by cr.id), '[]'::json)
                 from evaluation e cross join lateral jsonb_array_elements(e.marks) mk
                 join criterion cr on cr.id = mk->>'criterionId'
                 where e.need_id = d.need_id and e.person_id = d.person_id and mk->>'status' = 'not stated'))
   from draft d join person p on p.id = d.person_id) as confirm`;

/** @param {{ db: Database, memberId: string, draftId?: string | null }} args */
export async function readFeedback({ db, memberId, draftId = null }) {
  /** @type {Rows<{ banners: Omit<Data["banners"][number], "stillWorking" | "open">[], working: string[], confirm: Omit<NonNullable<Data["confirm"]>, "words"> & { text: string } | null }>} */
  const { rows } = await db.query(FEEDBACK_SQL, [memberId, draftId]);
  const r = rows[0];
  const banners = r.banners.map(b => ({
    ...b,
    stillWorking: r.working.filter(w => w !== b.product),
    open: { screen: "connections", id: b.connectionId }
  }));
  const confirm = r.confirm
    ? { ...r.confirm, words: r.confirm.text.trim() ? r.confirm.text.trim().split(/\s+/).length : 0 }
    : null;
  return { toastRules: TOAST_RULES, undoSeconds: UNDO_SECONDS, banners, confirm, words: FEEDBACK_WORDS };
}
