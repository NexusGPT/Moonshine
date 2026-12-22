/* The gate every send function passes BEFORE any request (law of 3 Dec: every send is a dry run;
   plan choice 2: "A real send later needs your switch to live, then the member's click").
   - mode "dry run" → returns what would be sent; no request, the counter does not move.
   - mode "live"    → first the live-send switch: APP_LIVE_SENDS, read at call time, must be exactly
                      "on", else refused; then the member's click: `confirm` must be the contract's send
                      confirm { confirmed: true, by: <person who clicked>, at: <ISO time> }, else refused.
   - any other mode → invalid. */

import { sendConfirmSchema, SEND_MODES } from "../../../../src/contracts/index.mjs";
import { LIVE_SWITCH_ON, LIVE_SWITCH_VAR } from "./constants.mjs";
import { UnipileAdapterError } from "./errors.mjs";

/** True only for the exact value "on". */
export const liveSendsOn = (env = process.env) => env[LIVE_SWITCH_VAR] === LIVE_SWITCH_ON;

/**
 * @param {{ mode: 'dry run' | 'live', confirm: unknown }} gate
 * @param {{ channel: string, connectionId: string, target: string, text: string, subject?: string|null }} wouldSend
 * @param {Record<string, string|undefined>} env
 * @returns {null | { sent: false, mode: 'dry run', channel: string, connectionId: string, target: string, text: string, subject: string|null }}
 *   null = a switched-on, confirmed live send may go on.
 */
export function gateSend({ mode, confirm }, wouldSend, env = process.env) {
  if (!SEND_MODES.includes(mode)) {
    throw new UnipileAdapterError("invalid", `Not sent: the send mode must be one of ${SEND_MODES.join(", ")}`);
  }
  if (mode === "dry run") {
    return { sent: false, mode: "dry run", subject: null, ...wouldSend };
  }
  if (!liveSendsOn(env)) {
    throw new UnipileAdapterError("refused", "Not sent: live sends are switched off. Every send is a dry run");
  }
  if (!sendConfirmSchema.safeParse(confirm).success) {
    throw new UnipileAdapterError(
      "refused",
      "Not sent: a live send needs the confirm of the person who clicked (confirmed, by, at)"
    );
  }
  return null;
}

/** @param {unknown} value @param {string} what */
export function requireText(value, what) {
  if (typeof value !== "string" || value.trim() === "")
    throw new UnipileAdapterError("invalid", `Not sent: ${what} is empty`);
  return value;
}
