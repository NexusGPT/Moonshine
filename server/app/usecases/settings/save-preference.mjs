/* Action save-preference (J25.1, J25.2): a person saves their own preference.

   In: db, the caller's member id, the parsed input (envelopes.mjs ACTIONS['save-preference']: any of signature,
   language, sendingHours, weeklyTargets, alerts, quietHours; an absent key = unchanged, quietHours null = none).
   Checks, before any write: the signature is at most SIGNATURE_MAX characters; sending hours start before
   they end; quiet hours start and end differ. A failure throws SettingsRefusal (field named).
   Computation, ONE transaction: create the row with the defaults when the person has none (unique member_id,
   so two first saves cannot make two rows), lock it, merge the input (alerts merge kind by kind), check the
   whole row with preferenceSchema, write it.
   Out: { id, changes }: one change per field whose value changed, with before and after. */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { ActionInput } from "../types.ts" */
/** @import { Preference } from "../../../../src/contracts/types.ts" */
import { isDeepStrictEqual } from "node:util";
import { preferenceSchema } from "../../../../src/contracts/index.mjs";
import { DEFAULT_PREFERENCE, PREFERENCE_FIELDS, SIGNATURE_MAX } from "./constants.mjs";
import { clockMinutes } from "./clock.mjs";
import { SettingsRefusal } from "./refusal.mjs";

const COLUMNS = "id, member_id, signature, language, sending_hours, weekly_targets, alerts, quiet_hours, sample";

/** @param {ActionInput<"save-preference">} input */
function check(input) {
  if (input.signature !== undefined && input.signature.length > SIGNATURE_MAX) {
    throw new SettingsRefusal(
      "invalid",
      `the signature has ${input.signature.length} characters; at most ${SIGNATURE_MAX}`,
      "signature"
    );
  }
  if (input.sendingHours && clockMinutes(input.sendingHours.from) >= clockMinutes(input.sendingHours.to)) {
    throw new SettingsRefusal("invalid", "sending hours must start before they end", "sendingHours");
  }
  if (input.quietHours && input.quietHours.from === input.quietHours.to) {
    throw new SettingsRefusal("invalid", "quiet hours need a start and an end that differ", "quietHours");
  }
}

/** @param {Database} db @param {{ memberId: string, input: ActionInput<"save-preference"> }} args */
export async function savePreference(db, { memberId, input }) {
  check(input);
  return db.transaction(async (/** @type {Queryable} */ tx) => {
    const id = `pref-${memberId}`;
    await tx.query(
      `insert into preference (${COLUMNS}) values ($1, $2, $3, $4, $5, $6, $7, $8, false) on conflict (member_id) do nothing`,
      [
        id,
        memberId,
        DEFAULT_PREFERENCE.signature,
        DEFAULT_PREFERENCE.language,
        JSON.stringify(DEFAULT_PREFERENCE.sendingHours),
        JSON.stringify(DEFAULT_PREFERENCE.weeklyTargets),
        JSON.stringify(DEFAULT_PREFERENCE.alerts),
        null
      ]
    );
    /** @type {Rows<Preference>} */
    const { rows } = await tx.query(`select ${COLUMNS} from preference where member_id = $1 for update`, [memberId]);
    const before = rows[0];
    const after = { ...before };
    for (const f of PREFERENCE_FIELDS)
      if (input[f] !== undefined)
        Object.assign(after, { [f]: f === "alerts" ? { ...before.alerts, ...input.alerts } : input[f] });
    preferenceSchema.parse(after);
    await tx.query(
      "update preference set signature = $2, language = $3, sending_hours = $4, weekly_targets = $5, alerts = $6, quiet_hours = $7 where id = $1",
      [
        before.id,
        after.signature,
        after.language,
        JSON.stringify(after.sendingHours),
        JSON.stringify(after.weeklyTargets),
        JSON.stringify(after.alerts),
        after.quietHours === null ? null : JSON.stringify(after.quietHours)
      ]
    );
    const changes = PREFERENCE_FIELDS.filter(f => !isDeepStrictEqual(before[f] ?? null, after[f] ?? null)).map(f => ({
      record: "preference",
      id: before.id,
      field: f,
      before: before[f] ?? null,
      after: after[f] ?? null
    }));
    return { id: before.id, changes };
  });
}
