#!/usr/bin/env node
/* Live check (seed drive drive-renidly-full: the full record of a person found by the search).
   One search (KEYWORDS, default "planner"; 1 credit when anyone matches), then the full record of its first person (1 credit).
   Runs only with APP_RENIDLY_API_KEY set (live-check/_live.mjs); never in the public checks.
   Run: node connectors/people-search/renidly/live-check/drive-renidly-full.mjs */

import { liveConnector, check, shaped, end } from "./_live.mjs";
import { codeOf } from "../../../../server/connectors/errors.mjs";

const c = await liveConnector("drive-renidly-full");
const s = await c.search({ sections: {}, keywords: process.env.KEYWORDS || "planner" });
shaped("search", s);
check("search() found at least one person", s.people.length > 0);
if (s.people.length) {
  const p = await c.getProfile({ id: s.people[0].id });
  shaped("getProfile", p);
  check("getProfile() answers the person asked", p.id === s.people[0].id);
  check("no picture address is kept", !/\.(jpe?g|png|webp|gif)(\?|"|$)/i.test(JSON.stringify(p)));
  console.log(
    `read: ${p.positions.length} positions, ${p.education.length} schools, ${p.skills.length} skills, ${p.languages.length} languages`
  );
}
try {
  await c.getProfile({ id: "no-such-profile" });
  check("an unknown id throws not-found", false, "it answered");
} catch (e) {
  check("an unknown id throws not-found", codeOf(e) === "not-found", String(codeOf(e)));
}
end();
