#!/usr/bin/env node
/* Live check (seed drive drive-renidly-run: a run of pages): page 1 and, when there is one, page 2 of one search
   (KEYWORDS, default "planner"; LOC, default "Belgium"); at most 2 credits. No person is taken twice; every page has the
   contract's shape. Then one value of each of the seven sections (7 searches, at most 7 credits) unless SECTIONS=0.
   Runs only with APP_RENIDLY_API_KEY set (live-check/_live.mjs); never in the public checks.
   Run: node connectors/people-search/renidly/live-check/drive-renidly-run.mjs */

import { liveConnector, check, shaped, end } from "./_live.mjs";
import { codeOf, messageOf } from "../../../../server/connectors/errors.mjs";
import { sectionFirstValues } from "../../../../server/connectors/contract-tests/run.mjs";
import { SECTIONS } from "../../../../server/connectors/contracts/people-search.mjs";

const c = await liveConnector("drive-renidly-run");
const ask = { sections: { loc: [process.env.LOC || "Belgium"] }, keywords: process.env.KEYWORDS || "planner" };
const p1 = await c.search(ask);
shaped("search", p1);
console.log(`page 1: ${p1.people.length} people, next ${p1.next}`);
if (p1.next) {
  const p2 = await c.search({ ...ask, page: p1.next });
  shaped("search", p2);
  const one = new Set(p1.people.map(p => p.id));
  check(
    "page 2 takes nobody of page 1",
    p2.people.every(p => !one.has(p.id))
  );
  console.log(`page 2: ${p2.people.length} people, next ${p2.next}`);
}
if (process.env.SECTIONS !== "0") {
  const firsts = sectionFirstValues(SECTIONS);
  for (const s of SECTIONS) {
    try {
      if (!firsts[s].value) throw new Error("the page file lists.js has no value for it");
      const r = await c.search({ sections: { [s]: [firsts[s].value] } });
      check(`section ${s} (${firsts[s].label}): "${firsts[s].value}" answers people`, r.people.length > 0, "nobody");
    } catch (e) {
      check(`section ${s} (${firsts[s].label})`, false, `${codeOf(e)}: ${messageOf(e)}`);
    }
  }
}
end();
