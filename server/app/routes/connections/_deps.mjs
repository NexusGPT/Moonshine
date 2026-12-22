/* The ports of the connections routes, in one object a test may swap (a helper file: not loaded as
   a route). Production: the Unipile adapter, the stream's publish, the messaging connector, the process environment. */

import * as unipile from "../../../../connectors/messaging/unipile/lib/index.mjs";
import { publish } from "../../stream/index.mjs";
import { currentConnectors } from "../../../connectors/registry.mjs";
import { loadSettings } from "../../../settings/load.mjs";

export const deps = {
  unipile,
  publish,
  /** The messaging connector of the settings, read at call time: a LinkedIn sign-in uses its signInLink when it offers one.
      @type {() => Promise<unknown>} */
  messaging: async () => (await currentConnectors(loadSettings())).messaging?.connector ?? null,
  env: process.env,
  now: () => new Date(),
  /** The self test started by the last sign-in callback (awaited by tests; its result is a test line).
      @type {Promise<unknown> | null} */
  lastSelfTest: null
};

export const ports = () => ({ unipile: deps.unipile, publish: deps.publish, messaging: deps.messaging });
