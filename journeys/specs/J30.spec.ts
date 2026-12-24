/* J30: search from a similar profile or CV (docs/test-plan/tests-search.md, rows J30#1 to J30#5).
   Invented data only: the people kept on the need are the invented roster of sample/roster.json (P01 to P10);
   P11 and P12 (ruled out by the rules of contact) are the two further invented people of sample/invented-names.json;
   the CRM person and the file are made up by the test. The companies are from sample/invented-names.json.
   Red first: J30#1 "J30: expected: the seed is listed" (the window "Find similar" does not list the planted people today).
   L3 (sign in as a cast account) is used when the runner has it (app.signIn); until then the app opens as it is today (rule T4).
   Round 2: every locator of a kept screen comes from the screen's code or from a seed click test (source beside it). */

import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, expect, step } from "../lib/journey.ts";
import { productName } from "../lib/product-name.ts";

/* LOCATORS: "<screen state>:<name>" -> css selector. The probe (out/probe-locators.mjs) opens each state in today's sample mode and counts them. */
const LOC = {
  "home:needEntry": 'nav a[data-sb-k="people"]', // side menu "People 10" under the current need: seen in the sample menu (public/app/ui/screen.ts nav)
  "need:newSearch": '#top .tacts [data-go="o01-search"]', // "New search" button in the Need page's head: public/app/ui/screen-need.ts:1199 (acts)
  "search:wayFind": '[data-s-way="similar"]', // the way "Find similar" (the window of the row): public/app/ui/screen.ts:316, drive-similar-pop.mjs:67
  "similar:window": 'dialog:has([data-s-sheet="similar"])', // public/app/ui/search/ways.tsx
  "similar:ways": "[data-s-pq], [data-sp-find], [data-s-cv]", // paste an address, find in our people, upload a resume: screen.ts:441-448, :1067
  "similar:find": "[data-sp-find]", // "Find in our people": screen.ts:448, drive-similar-pop.mjs:80
  "similar:findList": "[data-sp-flist]", // the list it opens: screen.ts:449, drive-similar-pop.mjs:80
  "similar:findAdd": "[data-sp-fadd]", // a person of the list: screen.ts:441, drive-similar-pop.mjs:80
  "similar:findQuery": "[data-sp-fq]", // the find box of that list: screen.ts:449
  "similar:kept": "[data-sp-kept]", // the people kept on this need: screen.ts:452, drive-similar-pop.mjs:86
  "similar:seed": "[data-sp-seed]", // a seed in the list: screen.ts:437, drive-similar-pop.mjs:91
  "similar:part": "[data-sp-part]", // one part of "What Moonshine takes from them": screen.ts:446, drive-similar-pop.mjs:95
  "similar:partKeywords": '[data-sp-part="key"]', // the part Keywords: drive-similar-pop.mjs:95
  "similar:editor": "[data-sp-ed]", // the open part's editor: screen.ts:447, drive-similar-pop.mjs:95
  "similar:value": "[data-sp-ed] [data-sp-v]", // a value of the part: screen.ts:447, drive-similar-pop.mjs:96
  "similar:valueRemove": "[data-sp-ed] [data-sp-vrm]", // its remove button: screen.ts:447, drive-similar-pop.mjs:96
  "similar:depth": "[data-sp-depth]", // the Depth slider: screen.ts:457, drive-similar-pop.mjs:104
  "similar:info": "[data-sp-i]", // the "i": screen.ts:456, drive-similar-pop.mjs:106
  "similar:pyramid": "[data-sp-pyr]", // the pyramid of dots: screen.ts:414, drive-similar-pop.mjs:106
  "similar:levelDot": "[data-sp-pyr] circle.lv.on", // a lit dot of a level (data-k = the level): screen.ts:412, drive-similar-pop.mjs:61
  "similar:max": "[data-sp-max]", // "Profiles at most": screen.ts:459, drive-similar-pop.mjs:109
  "similar:plus": "[data-sp-plus]", // screen.ts:459, drive-similar-pop.mjs:110
  "similar:minus": "[data-sp-minus]", // screen.ts:459, drive-similar-pop.mjs:110
  "similar:cost": "[data-sp-cost]", // the cost line: screen.ts:460
  "similar:foot": "[data-sp-foot]", // "Up to N people, D deep, from S profiles": screen.ts:432
  "similar:use": ".ms-win [data-s-run]", // "Use this search": public/app/ui/search/ways.tsx
  "need:peopleRow": ".o01tr[data-t-row]", // the need's people table rows: public/app/ui/screen-table.ts:246
  "results:person": ".o01tr[data-sr-person]" // the people of a search: public/app/ui/screen-searches.ts:1122
};
const WORDS = {
  "similar:parts": ["Location", "Languages", "Keywords", "Job titles", "Industries", "Years"], // row J30#2 (the six parts)
  "similar:fine": "What " + productName() + " takes from them" // signed J30.2, the window's words: public/app/ui/screen.ts:455 (o01lab)
};
const sel = (page, key) => page.locator(LOC[key]);
/** The first value stored under a key name anywhere inside a stored document, or undefined. */
function findKey(doc, name) {
  if (doc === null || typeof doc !== "object") return undefined;
  if (name in doc) return doc[name];
  for (const v of Object.values(doc)) {
    const r = findKey(v, name);
    if (r !== undefined) return r;
  }
  return undefined;
}
const SCORES = [91, 87, 84, 80, 76, 71, 65, 65, 52, 47];
const TWO =
  "J30: expected: it runs at the First search step; each level keeps only the people who pass the location, the languages and the rules of contact; it stops at the cap";

test("J30: search from a similar profile or CV", async ({ page, app, ids, plant }) => {
  // ---- plant at the head: N1 with P01 to P10, the CRM person, the rules of contact, the invented file
  const all = plant.roster().people.map(p => p.name);
  const seedName = all[0]; // P01 is the seed: the first roster person
  const ruledOut = "Ines Vandaal"; // P11: current employer Brivane Group, ruled out by the client rule
  const contacted = "Quillon Varga"; // P12: contacted by R2 ten days ago
  const [n1, crmId] = ids.take(2);
  await plant.doc("x.needs", [
    {
      id: n1,
      need: "Data engineer",
      client: "Brivane Group",
      clientTeam: "Data platform",
      critOK: { at: "1 December 2026" },
      state: "searching",
      found: all.length,
      added: plant.roster().people.map(p => p.id),
      people: all.map((name, i) => ({ name, score: SCORES[i], stage: "Sourced", kept: true, invented: true })),
      invented: true
    }
  ]);
  // each person with the fields the window takes from a seed (screen.ts spFrom): place, languages, skills, a position; the place as the
  // sample people search writes the same person (town, country: connectors/people-search/sample/index.ts), so the run can match it.
  // Only P01 to P05 are people of Moonshine: the others are new when the run finds them, so they join the found documents (x.found)
  await plant.data({
    invented: true,
    people: plant
      .roster()
      .people.slice(0, 5)
      .map((p, i) => ({
        id: p.id,
        name: p.name,
        headline: p.headline,
        email: p.email,
        score: SCORES[i],
        stage: "Sourced",
        linkedin: `https://www.linkedin.com/in/invented-${p.id}`,
        location: `${p.location}, Belgium`,
        languages: ["Dutch", "English"],
        skills: ["Python", "Airflow"],
        positions: [{ title: p.headline, company: p.company, to: "now" }]
      }))
  });
  await plant.doc("x.ui", { open: 0 });
  await plant.rows("crm_person", [
    {
      id: `candidate:${crmId}`,
      kind: "candidate",
      crm_id: String(crmId),
      first_name: "Yara",
      last_name: "Pellinor",
      title: "Data engineer",
      town: "Ghent",
      name_search: "yara pellinor"
    }
  ]);
  await plant.doc("x.team", {
    rules: {
      contact: [
        { person: ruledOut, rule: "Works at the client", company: "Brivane Group" },
        { person: contacted, rule: "Contacted in the last 90 days", by: "R2", daysAgo: 10 }
      ]
    },
    invented: true
  });
  const folder = mkdtempSync(path.join(app.runDir ?? os.tmpdir(), "j30-files-"));
  const pdf = path.join(folder, "seed-resume.pdf"); // the invented file of the head
  writeFileSync(pdf, "%PDF-1.4\ninvented resume: Data engineer in Ghent, Python, Dutch and English.\n%%EOF\n");

  // a run document is the key @server/people-run.{run} itself; its people are kept beside it in @server/people-run.{run}.p<k> (people-run.ts RUN_KEY_RE)
  const RUN_KEY = "'^@server/people-run\\.[a-z0-9-]+$'";
  const runDocs = async () =>
    Number((await plant.sql(`select count(*)::int as n from app_state where key ~ ${RUN_KEY}`))[0].n);
  const lastSearch = async () => {
    const v = (await plant.sql("select value from app_state where key = 'x.searches'"))[0]?.value;
    const l = Array.isArray(v) ? v : Array.isArray(v?.d) ? v.d : [];
    return l.at(-1);
  }; // the page stores its documents as { v, d } (plant.ts)
  if (typeof app.signIn === "function") await app.signIn(page, "R1"); // L3, when the runner has it
  let removedValue = "";

  await step("J30#1", async () => {
    const M = "J30: expected: the seed is listed";
    await page.goto("/app/ui/index.html");
    await expect(sel(page, "home:needEntry").first(), M).toBeVisible();
    await sel(page, "home:needEntry").first().click();
    await expect(sel(page, "need:newSearch").first(), M).toBeVisible(); // signed J30.1: "New search" on the Need page, then the way "Find similar"
    await sel(page, "need:newSearch").first().click();
    await expect(sel(page, "search:wayFind"), M).toBeVisible();
    await sel(page, "search:wayFind").click();
    await expect(sel(page, "similar:window"), M).toBeVisible();
    await expect(sel(page, "similar:ways"), M).toHaveCount(3); // the three ways to give a seed (drive-similar-pop.mjs: address, find, resume)
    await expect(sel(page, "search:wayFind"), M).toContainText(/up to 5/i); // "From up to 5 profiles or a CV": public/app/ui/screen.ts:316
    await expect(sel(page, "similar:kept").first(), M).toBeVisible(); // the people kept on N1 are offered
    await expect(sel(page, "similar:window").getByText(all[1]).first(), M).toBeVisible();
    await expect(sel(page, "similar:seed").filter({ hasText: seedName }), M).toHaveCount(0); // absent before the act
    await sel(page, "similar:find").click(); // "Find in our people"
    await expect(sel(page, "similar:findList"), M).toBeVisible();
    await sel(page, "similar:findQuery").fill(seedName.split(" ")[0]);
    await sel(page, "similar:findAdd").filter({ hasText: seedName }).first().click(); // the pick
    await expect(sel(page, "similar:seed").filter({ hasText: seedName }), M).toHaveCount(1); // listed as a seed, once
    // the store groups its writes 0.4 s after the last change (store.ts save): the test waits for the write
    await expect
      .poll(async () => JSON.stringify((await lastSearch()) ?? {}), { message: M, timeout: 5000 })
      .toContain(seedName); // x.searches: the seed
  });

  await step("J30#2", async () => {
    const M = "J30: expected: the part without that value";
    await expect(sel(page, "similar:window").getByText(WORDS["similar:fine"]).first(), M).toBeVisible();
    for (const part of WORDS["similar:parts"])
      await expect(sel(page, "similar:part").filter({ hasText: part }).first(), M).toBeVisible();
    await sel(page, "similar:partKeywords").click(); // the part opens
    await expect(sel(page, "similar:editor"), M).toBeVisible();
    const first = sel(page, "similar:value").first();
    await expect(first, M).toBeVisible();
    removedValue = (await first.innerText()).replace(/\s+/g, " ").trim();
    expect(removedValue.length, M).toBeGreaterThan(0);
    await sel(page, "similar:valueRemove").first().click(); // drive-similar-pop.mjs:96
    await expect(sel(page, "similar:value").filter({ hasText: removedValue }), M).toHaveCount(0); // gone from the part
    const kwNow = async () => {
      const s = await lastSearch();
      return findKey(s, "keywords") ?? findKey(s, "key");
    };
    // the store groups its writes 0.4 s after the last change (store.ts save): the test waits for the write; the part is there, without the value
    await expect
      .poll(
        async () => {
          const kw = await kwNow();
          return Array.isArray(kw) && !JSON.stringify(kw).includes(removedValue);
        },
        { message: M, timeout: 5000 }
      )
      .toBe(true); // x.searches: the part without it
  });

  await step("J30#3", async () => {
    const M = "J30: expected: the depth kept";
    await expect(sel(page, "similar:depth"), M).toBeVisible(); // "Depth", 1 to 10
    await expect(sel(page, "similar:pyramid"), M).toHaveCount(0); // absent before
    await sel(page, "similar:info").click(); // the "i" opens a pyramid of dots, the profile on top
    await expect(sel(page, "similar:pyramid"), M).toBeVisible();
    await sel(page, "similar:info").click(); // closed again
    await sel(page, "similar:depth").fill("4");
    await sel(page, "similar:info").click();
    const lit = await sel(page, "similar:levelDot").evaluateAll(
      els => new Set(els.map(e => e.getAttribute("data-k"))).size
    );
    expect(lit, M).toBe(4); // 4 levels lit
    await expect.poll(async () => findKey(await lastSearch(), "depth"), { message: M, timeout: 5000 }).toBe(4); // x.searches: depth 4 (the store's grouped write)
  });

  await step("J30#4", async () => {
    const M = "J30: expected: the cap kept";
    await expect(sel(page, "similar:max"), M).toBeVisible();
    await expect(sel(page, "similar:plus"), M).toBeVisible();
    await expect(sel(page, "similar:minus"), M).toBeVisible(); // the two buttons
    const cap = async () => Number((await sel(page, "similar:max").inputValue()).replace(/\D/g, ""));
    // the server's answer for a cap (POST /api/v3/similar/estimate): its ceiling credits, the most the search can spend
    const answerFor = n =>
      page.waitForResponse(
        r => r.url().endsWith("/api/v3/similar/estimate") && JSON.parse(r.request().postData() || "{}").max === n,
        { timeout: 10000 }
      );
    const ceilingOf = async res => {
      const j = await res.json();
      expect(res.ok(), M).toBe(true);
      expect(Number.isFinite(j.ceiling), M).toBe(true);
      return j.ceiling;
    };
    // signed J30.4 (amended): the cap, with the maximum credits as the people-search connector answers it; one line, no cost per profile, no amount left
    const maxShown = n =>
      expect(sel(page, "similar:cost"), M).toHaveText(new RegExp(`^\\s*At most ${n} credits?\\.?\\s*$`, "i"));
    for (let i = 0; i < 60 && (await cap()) !== 40; i++)
      await ((await cap()) < 40 ? sel(page, "similar:plus") : sel(page, "similar:minus")).click();
    expect(await cap(), M).toBe(40);
    await expect(sel(page, "similar:window").getByText(/left|remaining|per profile|each profile/i), M).toHaveCount(0);
    const totalLine = (await sel(page, "similar:foot").innerText()).replace(/\s+/g, " ");
    expect(Number((/(\d+)/.exec(totalLine) ?? [])[1]), M).toBe(40); // the foot shows the cap
    // it follows the cap: one more step of the cap shows the server's answer for that cap, one step back the answer for 40
    const up = answerFor(50);
    await sel(page, "similar:plus").click();
    expect(await cap(), M).toBe(50);
    await maxShown(await ceilingOf(await up));
    const back = answerFor(40);
    await sel(page, "similar:minus").click();
    expect(await cap(), M).toBe(40);
    await maxShown(await ceilingOf(await back));
    await expect
      .poll(
        async () => {
          const s = await lastSearch();
          return findKey(s, "max") ?? findKey(s, "cap");
        },
        { message: M, timeout: 5000 }
      )
      .toBe(40); // x.searches: cap 40 (the store's grouped write)
  });

  await step("J30#5", async () => {
    const before = await runDocs();
    await expect(sel(page, "similar:use").filter({ hasText: /Use this search/i }), TWO).toBeVisible();
    await sel(page, "similar:use")
      .filter({ hasText: /Use this search/i })
      .click();
    await expect(
      page
        .locator("#view")
        .getByText(/similar search/i)
        .first(),
      TWO
    ).toBeVisible(); // the need's search reads as a similar search
    await expect(page.locator("#view").getByText(seedName).first(), TWO).toBeVisible();
    await expect(
      page
        .locator("#view")
        .getByText(/depth\s*4/i)
        .first(),
      TWO
    ).toBeVisible();
    await expect(page.locator("#view").getByText(/40/).first(), TWO).toBeVisible();
    await expect(
      page
        .locator("#view")
        .getByText(/First search/i)
        .first(),
      TWO
    ).toBeVisible(); // it runs at the First search step
    await expect.poll(runDocs, { message: TWO, timeout: 30000 }).toBe(before + 1); // one click, one run
    const rows = sel(page, "results:person");
    await expect(rows.first(), TWO).toBeVisible({ timeout: 40000 });
    expect(await rows.count(), TWO).toBeLessThanOrEqual(40); // stops at the cap
    for (const name of [ruledOut, contacted]) await expect(rows.filter({ hasText: name }), TWO).toHaveCount(0); // rules of contact
    const placeOf = s =>
      [findKey(s, "location") ?? findKey(s, "locations") ?? []]
        .flat()
        .map(l => (typeof l === "string" ? l : (l?.name ?? l?.value ?? "")))
        .filter(Boolean);
    await expect.poll(async () => placeOf(await lastSearch()).length, { message: TWO }).toBeGreaterThan(0); // read until the page's write has landed
    const s = await lastSearch();
    const place = placeOf(s);
    for (const t of await rows.allInnerTexts())
      expect(
        place.some(p => t.includes(p)),
        TWO
      ).toBe(true); // lives in the search's location
    const langs = [findKey(s, "languages") ?? []]
      .flat()
      .map(l => (typeof l === "string" ? l : (l?.name ?? l?.value ?? "")))
      .filter(Boolean);
    for (const t of await rows.allInnerTexts())
      expect(langs.length === 0 || langs.some(l => t.includes(l)), TWO).toBe(true); // speaks its languages
    await page.reload();
    await expect(
      page
        .locator("#view")
        .getByText(/similar search/i)
        .first(),
      TWO
    ).toBeVisible(); // reload check
    expect(JSON.stringify(s), TWO).toContain(seedName);
    expect(findKey(s, "depth"), TWO).toBe(4);
    expect(findKey(s, "max") ?? findKey(s, "cap"), TWO).toBe(40);
    const runNow = async () =>
      (await plant.sql(`select value from app_state where key ~ ${RUN_KEY} order by updated_at desc limit 1`))[0]
        ?.value;
    await expect.poll(runNow, { message: TWO }).toBeTruthy(); // read until the run's write has landed
    const run = await runNow();
    expect(
      (run.docs ?? []).reduce((n, d) => n + (Number(d.n) || 0), 0),
      TWO
    ).toBeLessThanOrEqual(40); // @server/people-run: at most 40 people kept
    // x.found: the people of the run are kept by their id in the found documents (x.found, or its parts x.found.<k>: data.ts keepFound),
    // each record naming the search that found it (the sample agency's own records name other searches)
    const ofThis = async () =>
      (await plant.sql("select value from app_state where key = 'x.found' or key like 'x.found.%'"))
        .map(r => r.value?.d ?? r.value)
        .flatMap(d => (d && typeof d === "object" ? Object.values<{ search?: string }>(d) : []))
        .filter(r => r && r.search === s.name).length;
    await expect.poll(ofThis, { message: TWO, timeout: 5000 }).toBeGreaterThan(0);
  });
});
