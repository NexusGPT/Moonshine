/* Action route of notes: add-note (a note on a person, a client or a thread; one alert per mention).
   Wiring only: the envelope is the People part's _action.mjs, the work usecases/notes/add-note.mjs. The
   alert events raiseAlert queued inside the transaction are sent after the commit, with record.changed. */

/** @import { Database } from "../../db/database.mjs" */
import { actionRoute, recordChanged } from "../people/_action.mjs";
import { addNote } from "../../usecases/notes/add-note.mjs";

export const routes = [
  actionRoute("add-note", async (tx, args) => {
    const out = await addNote(tx, args);
    return {
      changes: out.changes,
      undoId: null,
      events: [...out.outbox, recordChanged(args.memberId, "add-note", "note", out.noteId)]
    };
  })
];
