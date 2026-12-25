/* A messaging service may run whole sequences by itself (its campaigns), so stopping here is not enough: they are paused there and
   then, on the press, and the sequences job does it again for one that did not answer. */

import { currentConnectors, loadConnector } from "../../../connectors/registry.ts";
import { loadSettings } from "../../../settings/load.ts";
import type { Database } from "../../db/database.ts";
import { pauseSends } from "../../schedule/sequences.ts";

/** How many campaigns may still be sending. */
export async function pauseAll(db: Database) {
  const settings = loadSettings(),
    { connector, name } = (await currentConnectors(settings)).messaging;
  return pauseSends({
    db,
    messaging: connector,
    name,
    load: left => loadConnector("messaging", left, { settings, db })
  });
}
