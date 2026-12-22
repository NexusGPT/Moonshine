/* raiseAlert: the one way a server part tells a person something happened (DATA-MAP alert: "written when it
   happens"). Other parts (inbox, connections, campaigns) call it; it never runs on a screen read.

   In: db, { memberId, kind, target: { record, id }, at, id?, sample? }, { publish, timeZone? }.
   Computation, in one transaction: read the person's alert choices and quiet hours (defaults when no row),
   insert the alert row with `at` = when it happened, read = false. After the commit: when the kind is
   switched on AND the alert is not held, publish `alert.raised` to that person.
   Out: { alert, told, heldUntil }. told = the kind is on; heldUntil = the morning hour, or null.
   A held alert is NOT published here: the alerts list shows it from `heldUntil` on (arrivesAt), and the
   release at the morning hour needs a ticker that no part owns yet (handoff, question 3). */

/** @import { Database, Queryable, Rows } from "../../db/database.mjs" */
/** @import { Alert, Preference } from "../../../../src/contracts/types.ts" */
/** @import { Publish } from "../types.ts" */
import { randomUUID } from "node:crypto";
import { alertSchema } from "../../../../src/contracts/index.mjs";
import { DEFAULT_PREFERENCE, DEFAULT_TIME_ZONE } from "./constants.mjs";
import { heldUntil } from "./alert-hold.mjs";
import { isoSeconds } from "./clock.mjs";

/** @param {Pick<Database, "transaction">} db @param {{ id?: string, memberId: string, kind: Alert["kind"], target: Alert["target"], at: string, sample?: boolean }} input
    @param {{ publish: Publish, timeZone?: string }} ports */
export async function raiseAlert(db, input, { publish, timeZone = DEFAULT_TIME_ZONE }) {
  const alert = alertSchema.parse({
    id: input.id ?? `alert-${randomUUID()}`,
    memberId: input.memberId,
    kind: input.kind,
    target: input.target,
    read: false,
    at: isoSeconds(Date.parse(input.at)),
    sample: input.sample ?? false
  });
  const choice = await db.transaction(async (/** @type {Queryable} */ tx) => {
    /** @type {Rows<Pick<Preference, "alerts" | "quietHours">>} */
    const { rows } = await tx.query("select alerts, quiet_hours from preference where member_id = $1", [
      alert.memberId
    ]);
    await tx.query(
      "insert into alert (id, member_id, kind, target, read, at, sample) values ($1, $2, $3, $4, $5, $6, $7)",
      [alert.id, alert.memberId, alert.kind, JSON.stringify(alert.target), alert.read, alert.at, alert.sample]
    );
    return rows[0] ?? { alerts: DEFAULT_PREFERENCE.alerts, quietHours: DEFAULT_PREFERENCE.quietHours };
  });
  const told = choice.alerts?.[alert.kind] !== false;
  const held = heldUntil({ at: alert.at, kind: alert.kind, quietHours: choice.quietHours, timeZone });
  if (told && held === null) {
    try {
      publish(alert.memberId, { event: "alert.raised", payload: { alertId: alert.id, kind: alert.kind } });
    } catch (e) {
      console.error(`[settings] alert ${alert.id} written but not published: ${e instanceof Error ? e.message : e}`);
    }
  }
  return { alert, told, heldUntil: held };
}
