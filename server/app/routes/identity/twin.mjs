/* The test twin's three routes: GET /api/test/identities, POST /api/test/sign-in,
   POST /api/test/reset. Registered only with APP_TWIN=1 (twin: true). */

import { createTwinRoutes, importSeedModule } from "../../identity/twin-routes.mjs";

export const routes = createTwinRoutes({ importSeed: importSeedModule });
