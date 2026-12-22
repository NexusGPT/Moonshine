/* Server-sent event framing. Every frame carries one StreamEvent (docs/CONTRACT.md
   "Live event envelope") as JSON in `data:`, with its `seq` as the SSE `id:` so the
   browser sends it back as Last-Event-ID on reconnect. No `event:` field: every frame
   reaches EventSource.onmessage and the reader switches on `data.event`. */

import { RETRY_MS } from "./constants.mjs";

/** The headers of the stream answer. no-store and X-Accel-Buffering stop proxy buffering. */
export function streamHeaders(/** @type {string} */ requestId) {
  return {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-store",
    "x-accel-buffering": "no",
    connection: "keep-alive",
    "x-app-request-id": requestId
  };
}

/** The first bytes after the headers: the reconnect delay. Sent at once, so a proxy opens the stream. */
export const firstFlush = () => `retry: ${RETRY_MS}\n\n`;

/** One event as one frame. JSON.stringify never emits a raw newline, so `data:` stays one line. */
export const frameOf = (/** @type {{ seq: number }} */ event) => `id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`;
