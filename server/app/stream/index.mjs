/* The live stream, as every server part uses it:

     import { publish } from "../stream/index.mjs";
     publish(personId, { event: "decision.saved", payload: { needId, personId, kind: "keep" } });

   publish() checks the event against the contract (streamEventSchema) and throws
   StreamEventError on a bad one; it reaches only that person's live connections and keeps
   the event for a reconnect. streamStats() counts live connections (one per browser session). */

import { createStreamHub } from "./hub.mjs";

export { createStreamHub, StreamEventError } from "./hub.mjs";
export { createStreamRoutes } from "./route.mjs";

/** The one hub of this process; GET /api/stream serves it. */
export const streamHub = createStreamHub();

/** @param {string} personId @param {{ event: string, payload: object }} event */
export const publish = (personId, event) => streamHub.publish(personId, event);

/** @returns {{ connections: number, people: number }} */
export const streamStats = () => streamHub.stats();
