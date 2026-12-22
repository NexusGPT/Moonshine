/* Test-only: the twin routes with a fake seed loader (records each call). */

import { createTwinRoutes } from "../../../twin-routes.ts";

export const routes = createTwinRoutes({ importSeed: () => import("./_fake-seed.mjs") });
