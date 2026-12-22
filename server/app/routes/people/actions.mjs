/* Action routes of the People list: wiring only (the envelope is in _action.mjs, the work in usecases/people).
   save-decision: keep or skip (keep also writes the 'Sourced' pipeline row) · bring-back-ruled-out ·
   save-saved-view · delete-saved-view. Events go to the caller after the commit. */

/** @import { Database } from "../../db/database.mjs" */
import { actionRoute, recordChanged } from "./_action.mjs";
import { saveDecision } from "../../usecases/people/save-decision.mjs";
import { bringBackRuledOut } from "../../usecases/people/bring-back-ruled-out.mjs";
import { saveSavedView, deleteSavedView } from "../../usecases/people/save-saved-view.mjs";

export const routes = [
  actionRoute("save-decision", async (tx, args) => {
    const out = await saveDecision(tx, args);
    /** @type {{ to: string, event: { event: string, payload: object } }[]} */
    const events = [
      {
        to: args.memberId,
        event: {
          event: "decision.saved",
          payload: { needId: out.needId, personId: out.personId, kind: args.input.kind }
        }
      },
      recordChanged(args.memberId, "save-decision", "decision", out.decisionId)
    ];
    if (out.entry) {
      events.push({
        to: args.memberId,
        event: {
          event: "pipeline-entry.moved",
          payload: { entryId: out.entry.id, needId: out.needId, personId: out.personId, from: null, to: "Sourced" }
        }
      });
    }
    return { changes: out.changes, undoId: null, events };
  }),
  actionRoute("bring-back-ruled-out", async (tx, args) => {
    const out = await bringBackRuledOut(tx, args);
    return {
      changes: out.changes,
      undoId: null,
      events: [recordChanged(args.memberId, "bring-back-ruled-out", "ruled-out", args.input.ruledOutId)]
    };
  }),
  actionRoute("save-saved-view", async (tx, args) => {
    const out = await saveSavedView(tx, args);
    return {
      changes: out.changes,
      undoId: null,
      events: [recordChanged(args.memberId, "save-saved-view", "saved-view", out.viewId)]
    };
  }),
  actionRoute("delete-saved-view", async (tx, args) => {
    const out = await deleteSavedView(tx, args);
    return {
      changes: out.changes,
      undoId: null,
      events: [recordChanged(args.memberId, "delete-saved-view", "saved-view", out.viewId)]
    };
  })
];
