/* The ports of the connections routes, in one object a test may swap (a helper file: not loaded as
   a route). Production: the Unipile adapter, the stream's publish, the messaging connector, the process environment. */

import * as unipile from "../../../../connectors/messaging/unipile/lib/index.ts";
import { publish } from "../../stream/index.ts";
import type { MessagingConnector } from "../../../connectors/contracts/messaging.ts";
import { currentConnectors } from "../../../connectors/registry.ts";
import { loadSettings } from "../../../settings/load.ts";
import { withTyped } from "../../usecases/connections/config.ts";
import type { Database } from "../../db/database.ts";

export const deps: {
  unipile: typeof unipile;
  publish: typeof publish;
  messaging: () => Promise<{
    restsUntil?: MessagingConnector["restsUntil"];
    signInLink?: unknown;
    readSignInLink?: unknown;
  } | null>;
  env: NodeJS.ProcessEnv;
  now: () => Date;
  lastSelfTest: Promise<unknown> | null;
} = {
  unipile,
  publish,
  /** The messaging connector of the settings, read at call time: a LinkedIn sign-in uses its signInLink when it offers one. */
  messaging: async () => (await currentConnectors(loadSettings())).messaging?.connector ?? null,
  env: process.env,
  now: () => new Date(),
  /** The self test started by the last sign-in callback (awaited by tests; its result is a test line). */
  lastSelfTest: null
};

/** The environment the members' own accounts are read with (usecases/connections/config.ts withTyped). */
export const envOf = (db: Database) => withTyped(db, deps.env);
export const ports = () => ({ unipile: deps.unipile, publish: deps.publish, messaging: deps.messaging });
