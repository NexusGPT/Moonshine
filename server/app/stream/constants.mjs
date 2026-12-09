/* The numbers of the live stream. Each one is defined here and nowhere else.
   The heartbeat period itself is the contract's (HEARTBEAT_SECONDS, docs/CONTRACT.md
   "Live event envelope"); this file derives the milliseconds from it. */

import { HEARTBEAT_SECONDS } from "../../../src/contracts/index.mjs";

/** One heartbeat event per connection every 15 s. */
export const HEARTBEAT_MS = HEARTBEAT_SECONDS * 1000;
/** Events kept per person for a reconnect: at most this many ... */
export const KEEP_EVENTS = 200;
/** ... and none older than 5 minutes. */
export const KEEP_MS = 5 * 60 * 1000;
/** The reconnect delay the server asks the browser to use (SSE `retry:` field). */
export const RETRY_MS = 2000;
/** How often kept events past KEEP_MS are dropped for people with no live connection. */
export const SWEEP_MS = 60 * 1000;
/** A browser session id: 8 to 128 letters, digits, "-" or "_". */
export const SID_RE = /^[A-Za-z0-9_-]{8,128}$/;
