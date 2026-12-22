/* Screen read `settings-alerts` (What Moonshine tells me, J25.2).

   In: db, the caller's Nexus identity ($1), the time zone ($2), the read moment ($3). ONE statement: the
   caller (CTE me), their alert choices and quiet hours, whether their Outlook is connected, the latest alert of
   each kind, the unread count, and replies (in) and messages (out) per day of this week (Monday to Sunday in
   the zone) over the messages of their own accounts. Scoped by the caller's identity.
   Then: quietNow and heldUntil from heldUntil() at the read moment (kind "reply", the common case).
   Out: null when Moonshine holds no member row; else { access, payload } (settingsAlertsPayloadSchema). */

import type { Database, Rows } from "../../db/database.ts";
import { ME_CTE, accessOf } from "./me.ts";
import { preferenceValues } from "./preference-values.ts";
import type { MeRow } from "./me.ts";
import type { PreferenceRow } from "./preference-values.ts";
import type { Payload } from "../types.ts";
export type Data = Payload<typeof import("../../../../src/contracts/screens/api-settings.ts").settingsAlertsReadSchema>;
import { heldUntil } from "./alert-hold.ts";
import { AT_ONCE_KINDS, DEFAULT_QUIET_HOURS } from "./constants.ts";

const ISO = `'YYYY-MM-DD"T"HH24:MI:SS"Z"'`;

export const SETTINGS_ALERTS_SQL = `${ME_CTE},
days as (
  select (date_trunc('week', $3::timestamptz at time zone $2::text))::date + g as day from generate_series(0, 6) g
)
select me.id as member_id, me.membership_role as role, me.team_id,
       pr.id as preference_id, pr.signature, pr.language, pr.sending_hours, pr.weekly_targets, pr.alerts, pr.quiet_hours,
       pr.sample as preference_sample,
       exists (select 1 from connection c where c.member_id = me.id and c.product = 'Outlook' and c.state = 'connected') as outlook_connected,
       coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'target', a.target, 'read', a.read,
                                                     'at', to_char(a.at at time zone 'UTC', ${ISO}), 'sample', a.sample) order by a.kind)
                   from (select distinct on (x.kind) x.* from alert x where x.member_id = me.id order by x.kind, x.at desc, x.id desc) a),
                '[]'::jsonb) as latest,
       (select count(*)::int from alert a where a.member_id = me.id and not a.read) as unread,
       (select jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'replies', coalesce(w.replies, 0), 'sent', coalesce(w.sent, 0)) order by d.day)
          from days d
          left join (
            select (m.at at time zone $2::text)::date as day,
                   count(*) filter (where m.direction = 'in')::int as replies,
                   count(*) filter (where m.direction = 'out')::int as sent
              from message m
              join connection c on c.id = m.connection_id
             where c.member_id = me.id
               and m.at >= ((select min(day) from days)::timestamp at time zone $2::text)
               and m.at < (((select max(day) from days) + 1)::timestamp at time zone $2::text)
             group by 1
          ) w on w.day = d.day) as week
  from me
  left join preference pr on pr.member_id = me.id`;

export async function readSettingsAlerts(
  db: Database,
  nexusIdentity: string | null,
  { timeZone, now }: { timeZone: string; now: Date }
) {
  const at = now.toISOString();
  const { rows }: Rows<MeRow & PreferenceRow & Pick<Data, "outlookConnected" | "latest" | "unread" | "week">> =
    await db.query(SETTINGS_ALERTS_SQL, [nexusIdentity, timeZone, at]);
  const row = rows[0];
  if (!row) return null;
  const pref = preferenceValues(row);
  const held = heldUntil({ at, kind: "reply", quietHours: pref.quietHours, timeZone });
  return {
    access: accessOf(row),
    payload: {
      memberId: row.memberId,
      role: row.teamId === null ? null : row.role,
      alerts: pref.alerts,
      quietHours: pref.quietHours,
      alertsAtNight: pref.quietHours === null,
      defaultQuietHours: { ...DEFAULT_QUIET_HOURS },
      atOnceKinds: [...AT_ONCE_KINDS],
      quietNow: held !== null,
      heldUntil: held,
      outlookConnected: row.outlookConnected,
      latest: row.latest,
      unread: row.unread,
      week: row.week,
      timeZone,
      saved: pref.saved
    }
  };
}
