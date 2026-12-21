/* Actions of the sequences editor: save-sequence-step, publish-sequence, pause-sequence. Thin: who is
   calling, the contract's input check, the use case, record.changed AFTER the write. */

import { saveSequenceStep, publishSequence, pauseSequence } from "../../usecases/sequences/index.mjs";
import { memberAction } from "./_http.mjs";

export const routes = [
  {
    method: "POST",
    path: "/api/actions/save-sequence-step",
    handler: memberAction("save-sequence-step", saveSequenceStep)
  },
  { method: "POST", path: "/api/actions/publish-sequence", handler: memberAction("publish-sequence", publishSequence) },
  { method: "POST", path: "/api/actions/pause-sequence", handler: memberAction("pause-sequence", pauseSequence) }
];
