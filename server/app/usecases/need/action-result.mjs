/* The answer of a need action (ActionResult of docs/CONTRACT.md) and its live event.
   The event `record.changed` goes to the caller AFTER the write committed; a publish failure is logged at error
   level with the real reason and never undoes or fails a committed write. undoId is null: no undo store exists yet. */

import { ACTIONS } from "../../../../src/contracts/index.mjs";

const LOG = "[app:need]";

export const isoNow = now => new Date(now ?? Date.now()).toISOString().replace(/\.\d{3}Z$/, "Z");

/** @param {{ action: string, at: string, record: string, id: string, changes: object[], memberId: string, publish?: Function }} a */
export function actionDone({ action, at, record, id, changes, memberId, publish }) {
  const screens = [...ACTIONS[action].screens];
  if (publish) {
    try {
      publish(memberId, { event: "record.changed", payload: { record, id, screens } });
    } catch (e) {
      console.error(`${LOG} ${action}: the live event for ${record} ${id} was not published: ${e.message}`);
    }
  }
  return { ok: true, action, at, changes, undoId: null, screens };
}

export const change = (record, id, field, before, after) => ({
  record,
  id,
  field,
  before: before ?? null,
  after: after ?? null
});
