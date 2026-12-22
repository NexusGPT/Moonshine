/* The connector's own writes switch, around one execute(action, input) of the CRM tool.
   - A read (an action that starts with "search" or "get") always passes.
   - Any other action changes the CRM: it passes only when the switch is on (CRM_WRITES "1"; off by default). Off, it
     is refused before any call.
   - An action that sends to a person (a send, an invitation, an InMail) is refused always, switch on or off: every
     send is a dry run (the same rule as lib/nexus/tool-tool.mjs).
   The refusal carries code "refused" and names the action only, never an input. */

import { NexusAdapterError } from "../../../../_lib/nexus-client/errors.mjs";
import { SEND_ACTION_RE } from "../../../../_lib/nexus-client/execute-tool.mjs";

export const WRITES_VAR = "CRM_WRITES";
export const READ_ACTION_RE = /^(search|get)[A-Z]/;
/** A change that sends: SEND_ACTION_RE reads words between separators; this one also reads camelCase ("sendEmail"). */
const SENDS_RE = /send|invit|inmail/i;
const sends = (/** @type {string} */ action) =>
  SEND_ACTION_RE.test(action) || (!READ_ACTION_RE.test(action) && SENDS_RE.test(action));

/** true when the environment turns the writes on: CRM_WRITES is exactly "1". */
export const writesOn = (/** @type {{ [name: string]: string | undefined }} */ env = {}) =>
  String(env[WRITES_VAR] ?? "").trim() === "1";

/** execute wrapped by the switch. */
/** @param {(action: string, input: { [name: string]: unknown }) => Promise<unknown>} execute @param {{ writes?: boolean }} [options] */
export function guardExecute(execute, { writes = false } = {}) {
  return async (/** @type {string} */ action, input = {}) => {
    if (sends(String(action)))
      throw new NexusAdapterError("refused", `Not sent: dry run. The action "${action}" sends to a person`);
    if (!READ_ACTION_RE.test(String(action)) && writes !== true) {
      throw new NexusAdapterError(
        "refused",
        `The action "${action}" changes the CRM and the connector's writes are off (${WRITES_VAR})`
      );
    }
    return execute(action, input);
  };
}
