/* Action routes of the pool: wiring only (the envelope is in _action.mjs, the work in usecases/pool). */

/** @import { Database } from "../../db/database.mjs" */
import { actionRoute } from "./_action.mjs";
import { addCampaignPerson } from "../../usecases/pool/add-campaign-person.mjs";
import { mergePerson } from "../../usecases/pool/merge-person.mjs";
import { undoPersonMerge } from "../../usecases/pool/undo-person-merge.mjs";

export const routes = [
  actionRoute("add-campaign-person", async (tx, args) => {
    const out = await addCampaignPerson(tx, args);
    return { changes: out.changes, undoId: null, event: { record: "campaign-person", id: args.input.campaignId } };
  }),
  actionRoute("merge-person", async (tx, args) => {
    const out = await mergePerson(tx, args);
    return { changes: out.changes, undoId: out.mergeId, event: { record: "person-merge", id: out.mergeId } };
  }),
  actionRoute("undo-person-merge", async (tx, args) => {
    const out = await undoPersonMerge(tx, args);
    return { changes: out.changes, undoId: null, event: { record: "person-merge", id: args.input.personMergeId } };
  })
];
