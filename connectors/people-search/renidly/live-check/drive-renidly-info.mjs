#!/usr/bin/env node
/* Live check (seed drive drive-renidly-info: what the Connections card and the "Get full info" button rely on): the key
   test (a title nobody has: free by the provider's notes), a wrong key refused with a reason that does not hold it, the cost
   words. Runs only with APP_RENIDLY_API_KEY set (live-check/_live.mjs); never in the public checks.
   Run: node connectors/people-search/renidly/live-check/drive-renidly-info.mjs */

import { liveConnector, check, end } from "./_live.mjs";

const c = await liveConnector("drive-renidly-info");
const t = await c.connect.test({});
check("connect.test() with the key of the environment answers connected", t.state === "connected", t.reason);
const wrong = ["invented", "wrong", "key", String(Date.now())].join("-");
const w = await c.connect.test({ key: wrong });
check("a wrong key answers failed with a reason", w.state === "failed" && typeof w.reason === "string", w.state);
check("the reason does not hold the key", !String(w.reason).includes(wrong));
/** @type {("search" | "profile")[]} */
const actions = ["search", "profile"];
for (const action of actions) {
  const k = await c.cost({ action });
  check(`cost(${action}) answers an amount in credits`, typeof k.amount === "number" && k.unit === "credits");
}
end();
