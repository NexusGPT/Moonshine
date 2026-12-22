/* Screen read `settings` (My preferences, J25.1).

   In: db, the caller's Nexus identity. ONE statement: the caller (CTE me), their partner, industries,
   preference row and Outlook account. Scoped by the caller's identity: it can read no one else's row.
   Out: null when Moonshine holds no member row for the caller; else the payload of settingsPayloadSchema, the
   preference being the stored row (saved: true) or the defaults (saved: false). */

/** @import { Database, Rows } from "../../db/database.mjs" */
/** @import { MeRow } from "./me.mjs" */
/** @import { PreferenceRow } from "./preference-values.mjs" */
import { ME_CTE, PERSON_COLUMNS, PARTNER_JOIN, personBlock, accessOf } from "./me.mjs";
import { preferenceValues } from "./preference-values.mjs";
import { SIGNATURE_MAX, DEFAULT_SEQUENCE, DEFAULT_TIME_ZONE } from "./constants.mjs";

export const SETTINGS_SQL = `${ME_CTE}
select ${PERSON_COLUMNS},
       pr.id as preference_id, pr.signature, pr.language, pr.sending_hours, pr.weekly_targets, pr.alerts, pr.quiet_hours,
       pr.sample as preference_sample,
       (select c.state from connection c where c.member_id = me.id and c.product = 'Outlook' order by c.id limit 1) as outlook_state
  from me
  ${PARTNER_JOIN}
  left join preference pr on pr.member_id = me.id`;

/** @param {Database} db @param {string | null} nexusIdentity */
export async function readSettings(db, nexusIdentity) {
  /** @type {Rows<MeRow & PreferenceRow & { outlookState: string | null }>} */
  const { rows } = await db.query(SETTINGS_SQL, [nexusIdentity]);
  const row = rows[0];
  if (!row) return null;
  return {
    access: accessOf(row),
    payload: {
      person: personBlock(row),
      preference: preferenceValues(row),
      signatureMax: SIGNATURE_MAX,
      defaultSequence: { ...DEFAULT_SEQUENCE },
      timeZone: DEFAULT_TIME_ZONE,
      outlook: row.outlookState ?? null
    }
  };
}
