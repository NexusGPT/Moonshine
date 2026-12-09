/* Test route folder: the real stream route over a hub with a 200 ms heartbeat and a clock
   the test moves. Never under server/app/routes, so the app never loads it. */

import { createStreamHub, createStreamRoutes } from "../../../index.mjs";
import { resolvePersonPlaceholder } from "../../../placeholder-person.mjs";

export const SHORT_HEARTBEAT_MS = 200;
export const clock = { t: Date.parse("2026-12-03T08:00:00Z") };
export const hub = createStreamHub({ heartbeatMs: SHORT_HEARTBEAT_MS, now: () => clock.t });
export const routes = createStreamRoutes({ hub, resolvePerson: resolvePersonPlaceholder });
