/* Whether each part of the app may be asked now, for the start answer (server/app/routes/v3/boot.ts) and so for every screen.
   It is the refusal that every call of the service meets (server/connectors/gate.ts) that is asked here, so a screen never
   offers what the server would refuse. "ready" says that the service may be asked, not that its last test passed: a service
   that did not answer today is still connected, and its row on Connections tells the rest. No outside call is made. */

import type { ServiceState } from "../../../../src/contracts/setup.ts";
import type { Loaded, LoadedMap } from "../../../connectors/registry.ts";
import type { Database } from "../../db/database.ts";
import { sampleChosen } from "../setup/start.ts";

async function stateOf({ connector, refused }: Loaded, chosen: boolean): Promise<ServiceState> {
  /* one that does nothing, and a sample on an installation that works on its own data: nobody picked a service */
  if (connector.off === true || (connector.sample === true && !chosen)) return "none";
  return (await refused?.()) ? "waiting" : "ready";
}

/** The state of every part. sample: its answers are the sample agency's, which this installation chose. */
export async function serviceStates({
  db,
  connectors
}: {
  db: Database | null;
  connectors: LoadedMap;
}): Promise<{ [kind: string]: { state: ServiceState; sample: boolean } }> {
  const chosen = db ? await sampleChosen(db) : false;
  return Object.fromEntries(
    await Promise.all(
      Object.entries(connectors).map(async ([kind, c]) => {
        const state = await stateOf(c, chosen);
        return [kind, { state, sample: state !== "none" && c.connector.sample === true }] as const;
      })
    )
  );
}
