/* Sample connected accounts: three lines per member (LinkedIn, LinkedIn Recruiter, Outlook),
   sample: true, no secret column. `state` is one state for all three lines, or an object per product. */

import { row } from "../rows.mjs";
import { daysAgo, todayAt } from "./time.mjs";

export const LINES = [
  { key: "li", provider: "linkedin", product: "LinkedIn" },
  { key: "rec", provider: "linkedin", product: "LinkedIn Recruiter" },
  { key: "out", provider: "microsoft", product: "Outlook" }
];

export const connectionId = (/** @type {string} */ memberId, /** @type {string} */ key) => `conn-${memberId}-${key}`;

/**
 * @param {import("./time.mjs").Moment} now
 * @param {string} memberId
 * @param {string | Record<string,string>} state 'connected' | 'not connected' | 'stopped' | 'out of date', or per product
 * @param {{ stoppedAt?: string, stopReason?: string }} options
 */
export function connectionsOf(
  now,
  memberId,
  state = "connected",
  { stoppedAt = todayAt(now, "08:12"), stopReason = "credentials" } = {}
) {
  const out = [];
  for (const line of LINES) {
    const s = typeof state === "string" ? state : (state[line.product] ?? "connected");
    const id = connectionId(memberId, line.key);
    const live = s !== "not connected";
    out.push(
      row("connection", {
        id,
        memberId,
        provider: line.provider,
        product: line.product,
        messagingAccountId: live ? `sample-acc-${memberId}-${line.key}` : null,
        state: s,
        lastSyncAt: live ? (s === "connected" ? daysAgo(now, 0.01) : stoppedAt) : null,
        lastTestAt: s === "connected" ? daysAgo(now, 1) : null,
        recruiterContract: line.key === "rec" && live ? "Sample Recruiter contract" : null,
        inmailCreditsLeft: line.key === "rec" && live ? 120 : null,
        sample: true
      })
    );
    if (live) {
      out.push(
        row("connection-event", {
          id: `cev-${id}-connected`,
          connectionId: id,
          kind: "connected",
          reason: null,
          detail: null,
          at: daysAgo(now, 30),
          sample: true
        })
      );
    }
    if (s === "stopped" || s === "out of date") {
      out.push(
        row("connection-event", {
          id: `cev-${id}-stopped`,
          connectionId: id,
          kind: "stopped",
          reason: stopReason,
          detail: null,
          at: stoppedAt,
          sample: true
        })
      );
    }
  }
  return out;
}
