/* The messaging port of the outreach use cases: send() of the connector the settings name for the kind
   "messaging" (server/connectors/contracts/messaging.mjs), checked against the contract on the way in and out.
   A connector's error is never shown as is: its code becomes the core's words (SAY_SEND) and an error of the
   outreach contract. The route gives the connector (loaded by server/connectors/registry.mjs). */

import messaging from "../../../connectors/contracts/messaging.mjs";
import { OutreachError } from "./errors.mjs";

const { input: SEND_INPUT, output: SEND_OUTPUT } = messaging.functions.send;

export const SAY_SEND = {
  notConnected: "Not sent: messaging is not connected yet. Open Connections to connect it.",
  refused: "Not sent: the messaging service refused the message. Check the connection in Connections.",
  unavailable: "Not sent: the messaging service did not answer. Try again in a few minutes.",
  outsideContract: "Not sent: the messaging connector answered outside its contract"
};

/** A connector's error → the OutreachError a person reads (the connector's own words go to the log only). */
export function sendError(err) {
  if (err instanceof OutreachError) return err;
  switch (err?.name === "ConnectorError" ? err.code : null) {
    case "not-connected":
      return new OutreachError("refused", SAY_SEND.notConnected, null);
    case "refused":
      return new OutreachError("refused", SAY_SEND.refused, null);
    case "unavailable":
    case "rate-limited":
      return new OutreachError("unavailable", SAY_SEND.unavailable, null);
    default:
      return new OutreachError("internal", SAY_SEND.outsideContract, null);
  }
}

/**
 * The send port over one connector object: (input) -> { id, state: "sent"|"dry-run" } or throws OutreachError.
 * @param {() => Promise<{ send: Function }>} connectorOf  the messaging connector, read at call time
 */
export function messagingSend(connectorOf) {
  return async input => {
    const asked = SEND_INPUT.safeParse(input);
    if (!asked.success)
      throw new OutreachError("internal", `${SAY_SEND.outsideContract}: the message is outside the send input`, null);
    let answer;
    try {
      answer = await (await connectorOf()).send(asked.data);
    } catch (err) {
      const out = sendError(err);
      if (out !== err)
        console.error(`[app:outreach] messaging send failed: ${err?.name ?? "Error"} ${err?.code ?? ""}`.trim());
      throw out;
    }
    const got = SEND_OUTPUT.safeParse(answer);
    if (!got.success) throw new OutreachError("internal", SAY_SEND.outsideContract, null);
    return got.data;
  };
}
