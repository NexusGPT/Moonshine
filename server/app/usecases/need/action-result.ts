/* The answer of a need action (ActionResult of docs/CONTRACT.md) and its live event.
   The event `record.changed` goes to the caller AFTER the write committed; a publish failure is logged at error
   level with the real reason and never undoes or fails a committed write. undoId is null: no undo store exists yet. */

import type { Change, JsonValue } from "../../../../src/contracts/types.ts";
import type { Publish } from "../types.ts";
import { ACTIONS } from "../../../../src/contracts/index.ts";

const LOG = "[app:need]";

export const isoNow = (now?: Date | string | number) =>
  new Date(now ?? Date.now()).toISOString().replace(/\.\d{3}Z$/, "Z");

export function actionDone({
  action,
  at,
  record,
  id,
  changes,
  memberId,
  publish
}: {
  action: keyof typeof ACTIONS;
  at: string;
  record: string;
  id: string;
  changes: Change[];
  memberId: string;
  publish?: Publish;
}) {
  const screens = [...ACTIONS[action].screens];
  if (publish) {
    try {
      publish(memberId, { event: "record.changed", payload: { record, id, screens } });
    } catch (e) {
      console.error(
        `${LOG} ${action}: the live event for ${record} ${id} was not published: ${e instanceof Error ? e.message : e}`
      );
    }
  }
  return { ok: true, action, at, changes, undoId: null, screens };
}

export const change = (record: string, id: string, field: string, before: JsonValue, after: JsonValue): Change => ({
  record,
  id,
  field,
  before: before ?? null,
  after: after ?? null
});
