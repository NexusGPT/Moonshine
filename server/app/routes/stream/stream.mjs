/* GET /api/stream: the live connection (server-sent events).
   Person: the identity part says who is calling (edge headers on the hosted app, the signed twin session on the test twin). */

import { createStreamRoutes, streamHub } from "../../stream/index.mjs";
import { resolvePerson } from "../../identity/index.mjs";

export const routes = createStreamRoutes({ hub: streamHub, resolvePerson });
