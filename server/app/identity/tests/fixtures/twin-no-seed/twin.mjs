/* Test-only: the twin routes when the seed module does not exist. */

import { createTwinRoutes } from "../../../twin-routes.mjs";

const ABSENT = "./_absent-seed-module.mjs"; /* a name held in a variable: the file is absent on purpose */
export const routes = createTwinRoutes({ importSeed: () => import(ABSENT) });
