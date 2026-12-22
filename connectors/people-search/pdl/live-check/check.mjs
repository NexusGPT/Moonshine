#!/usr/bin/env node
/* The live check of the People Data Labs connector, carried from the seed's drive-pdl-store
   (journeys/seed-drives/_vendor-live/drive-pdl-store.mjs). It runs ONLY with the paid switch on and a key:
     APP_PDL_LIVE=1 APP_PDL_KEY=<the key> node connectors/people-search/pdl/live-check/check.mjs [keywords]
   Without both it calls nothing and says so. It spends at most 2 pages of LIVE_PAGE people (10 credits) and one free
   key test. It prints no person's name, no record and never the key: only counts, sizes and OK or BAD.

   The checks of the drive that belong to the connector:
     T1  a page of 5 people is small: the answer is under 1 MB, and each person under 50 KB (the drive measured the
         records of 5 people against the store's 1 MB limit)
     T3  no answer carries a person's gender, birth date or age, under any name (the drive checked the judge's bodies;
         here the connector's answer itself never holds them, so nothing after it can send them)
     run pages: page 2 by the vendor's scroll token holds other people; a profile of a person found costs no call
     the key test answers connected
   The drive's checks of the screens (T2, U1 to U4, V1, V5, W2: the store's documents, the reload, the "Not used by this
   search" line) are not the connector's: they stay with the screens. */

import { pathToFileURL } from "node:url";
import create from "../index.mjs";
import { protectedPaths } from "../../../../server/connectors/protected.mjs";

export const LIVE_PAGE = 5;
const MB = 1048576;

/** @param {{ env?: import("../../../../server/connectors/contracts/_shapes.mjs").Env, keywords?: string, say?: (line: string) => void }} [given]
    @returns {Promise<{ ran: false, reason: string } | { ran: true, checks: { ok: boolean, words: string }[] }>} */
export async function checkLive({ env = process.env, keywords = "planner", say = () => {} } = {}) {
  if (env.APP_PDL_LIVE !== "1" || !(typeof env.APP_PDL_KEY === "string" && env.APP_PDL_KEY.trim())) {
    return {
      ran: false,
      reason:
        "not run: the live check needs the paid switch APP_PDL_LIVE=1 and a key in APP_PDL_KEY; nothing was called"
    };
  }
  const c = create({ env: { ...env, APP_PDL_PAGE_SIZE: String(LIVE_PAGE) } });
  /** @type {{ ok: boolean, words: string }[]} */
  const checks = [];
  const check = (
    /** @type {boolean} */ ok,
    /** @type {string} */ words,
    /** @type {unknown} */ numbers = undefined
  ) => {
    checks.push({ ok, words });
    say(`${ok ? "OK " : "BAD"} ${words}${numbers ? " " + JSON.stringify(numbers) : ""}`);
  };

  const t = await c.connect.test({});
  check(
    t.state === "connected",
    "the key test answers connected",
    t.state === "connected" ? undefined : { reason: t.reason }
  );
  if (t.state !== "connected") return { ran: true, checks };

  const p1 = await c.search({ sections: {}, keywords });
  const bytes = Buffer.byteLength(JSON.stringify(p1)),
    each = p1.people.map(p => Buffer.byteLength(JSON.stringify(p)));
  check(p1.people.length > 0, "T1 the search answers people", { people: p1.people.length, total: p1.total });
  check(bytes < MB && each.every(b => b < 50 * 1024), "T1 the page is under 1 MB and each person under 50 KB", {
    bytes,
    largest: Math.max(0, ...each)
  });
  const leaks = protectedPaths(p1);
  check(
    leaks.length === 0 && !/"(sex|gender|birth_?date|birth_?year|age)"/i.test(JSON.stringify(p1)),
    "T3 no person carries a gender, a birth date or an age",
    { found: leaks.length }
  );

  if (p1.next) {
    const p2 = await c.search({ sections: {}, keywords, page: p1.next });
    check(
      p2.people.length > 0 && !p2.people.some(x => p1.people.some(y => y.id === x.id)),
      "run pages: page 2 holds other people",
      { people: p2.people.length }
    );
    check(protectedPaths(p2).length === 0, "T3 page 2: no gender, birth date or age");
  } else check(true, "run pages: one page holds every match", { total: p1.total });

  if (p1.people.length) {
    const p = await c.getProfile({ id: p1.people[0].id });
    check(
      p.id === p1.people[0].id && protectedPaths(p).length === 0,
      "a profile of a person found is answered without a gender, birth date or age"
    );
  }
  return { ran: true, checks };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const r = await checkLive({
    keywords: process.argv[2] || "planner",
    say: (/** @type {string} */ l) => console.log(l)
  });
  if (!r.ran) {
    console.log(r.reason);
    process.exit(2);
  }
  const bad = r.checks.filter(x => !x.ok).length;
  console.log(bad ? `RESULT: ${bad} check(s) fail` : "RESULT: all checks OK");
  process.exit(bad ? 1 : 0);
}
