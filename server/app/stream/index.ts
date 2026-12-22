/* The live stream, as every server part uses it:

     import { publish } from "../stream/index.ts";
     publish(personId, { event: "decision.saved", payload: { needId, personId, kind: "keep" } });

   publish() checks the event against the contract (streamEventSchema) and throws
   StreamEventError on a bad one; it reaches only that person's live connections and keeps
   the event for a reconnect. streamStats() counts live connections (one per browser session). */

import { createStreamHub } from "./hub.ts";

export { createStreamHub, StreamEventError } from "./hub.ts";
export { createStreamRoutes } from "./route.ts";

/** The one hub of this process; GET /api/stream serves it. */
export const streamHub = createStreamHub();

export const publish = (personId: string, event: { event: string; payload: object }) =>
  streamHub.publish(personId, event);

export const streamStats = (): { connections: number; people: number } => streamHub.stats();
