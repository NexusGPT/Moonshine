/* The recorded replies of the similar-people tool (recorded/replies.json: invented, written by hand, never from a live
   call), answered in the process.

   replay({ action, input }) -> the tool's answer { success, statusCode, message, errors, data }: the first entry whose
     action is `action` and whose `match` fields all equal the input's; none fits: the tool's own not-found refusal.
   recordedExecute: the same, in the form of the tool call (lib/index.mjs `execute`), for the connector with no tool set. */

import { readFileSync } from "node:fs";

/** @type {readonly { action: string, match?: Record<string, unknown>, reply: object }[]} */
export const REPLIES = Object.freeze(
  JSON.parse(readFileSync(new URL("./recorded/replies.json", import.meta.url), "utf8")).replies
);
const NOT_FOUND = Object.freeze({ success: false, statusCode: 404, message: "Not found", errors: null, data: null });

/** @param {unknown} a @param {unknown} b */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** @param {{ action?: string, input?: Record<string, unknown> }} [asked] */
export function replay({ action, input = {} } = {}) {
  const hit = REPLIES.find(
    r => r.action === action && Object.entries(r.match || {}).every(([k, v]) => same(input?.[k], v))
  );
  return structuredClone(hit ? hit.reply : NOT_FOUND);
}

/** @type {import("./index.mjs").Execute} */
export const recordedExecute = async args => replay(args);
