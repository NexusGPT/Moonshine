/* The channels of the prism messaging connector, as the screens name them.
   Run: node --test connectors/messaging/prism/channels.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CHANNELS } from "./index.ts";

test("the network has its own name, so the screens say LinkedIn once this service is connected", async () => {
  const [network] = CHANNELS;
  assert.deepEqual([network.id, network.label], ["network", "LinkedIn"]);
});
