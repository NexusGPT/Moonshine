/* Test-only: the twin routes when the seed module does not exist. */

import { createTwinRoutes } from "../../../twin-routes.mjs";

export const routes = createTwinRoutes({ importSeed: () => import("./_absent-seed-module.mjs") });
