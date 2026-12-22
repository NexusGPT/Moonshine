/* J9: from a sentence to a ranked table of people (docs/test-plan/tests-search.md, rows J9#1 to J9#9).
   Invented data only: the people are the invented roster of sample/roster.json, the companies are
   from sample/invented-names.json, the file is made by the test, the account is the cast account R1.
   Red first: J9#1 "J9: expected: the fields light up in the text" (the open need "Data engineer" is not drawn today).
   Waits for the runner: J9#7 needs L1 (restart the app inside a step). L3 (sign in as a cast account)
   is used when the runner has it (app.signIn); until then the app opens as it is today (rule T4).
   Round 2: every locator of a kept screen comes from the screen's code or from a seed click test (source beside it). */

import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, expect, step } from "../lib/journey.mjs";

/* LOCATORS: "<screen state>:<name>" -> css selector. The probe (out/probe-locators.mjs) opens each state in today's sample mode and counts them. */
const LOC = {
  "home:needEntry": 'nav a[data-sb-k="people"]', // side menu "People 10" under the current need: public/app/ui/screen.js (nav), seen in the sample menu
  "need:newSearch": '#top .tacts [data-go="o01-search"]', // "New search" button in the Need page's head: public/app/ui/screen-need.js:1199 (acts)
  "search:sentence": "[data-s-q]", // the sentence box: public/app/ui/screen.js:788, journeys/seed-drives/drive-search.mjs:40
  "search:lit": ".o01hl mark", // fields lit inside the sentence: drive-search.mjs:44
  "search:source": "[data-s-src]", // the two sources: public/app/ui/screen.js:1053
  "search:paperclip": "[data-s-file]", // public/app/ui/screen.js:1073, drive-search.mjs:43
  "file:row": ".o01file", // the file in the box: screen.js:314, drive-search.mjs:43
  "file:remove": "[data-s-nofile]", // public/app/ui/screen.js:1074, drive-search.mjs:44
  "search:wayFind": '[data-s-way="similar"]', // public/app/ui/screen.js:316 and :726
  "search:wayJob": '[data-s-way="jd"]', // screen.js:316
  "search:wayBool": '[data-s-way="boolean"]', // screen.js:316
  "search:run": "[data-s-run]", // "Run search": drive-search-all.mjs:40, screen-need.js:1017
  "similar:sheet": ".o01sheet.w-similar", // screen.js:611 (class "o01sheet w-<way>")
  "jd:sheet": ".o01sheet.w-jd", // screen.js:611
  "jd:crmRow": "[data-s-crm], [data-s-boreq]", // the CRM requests of the sheet: the sample's rows, and a signed-in person's rows read from the copy of the CRM (screen.js boRows)
  "boolean:sheet": ".o01sheet.w-boolean", // screen.js:611
  "boolean:expr": "[data-s-bool]", // the expression: screen.js:488
  "crit:confirm": "[data-c-run]", // "Confirm and search", only when the need's criteria are not confirmed: public/app/ui/screen-searches.js:1261
  "search:go": "[data-s-go]", // "Run the search": public/app/ui/screen-search-read.js:34 (signed J9.6, J9.7)
  "crit:query": "[data-c-q]", // screen-searches.js:1546
  "results:stop": "[data-sr-stop], [data-run-stop]", // "Stop" while a run goes: screen-searches.js:1314
  "results:count": "[data-sr-count]", // "<n> of <total> read": screen-searches.js:1334
  "results:person": ".o01tr[data-sr-person]", // the people rows: screen-searches.js:1122, drive-search.mjs:128
  "results:crumbNeed": 'a[data-go="o01-need"]', // crumb "Needs > <need>": screen-searches.js:1390
  "searches:row": ".o01sr-row[data-sr-open]", // a search of the list: screen-searches.js:956
  "side:need": ".side .o01cl-n", // a need's line in the side menu: shell.js nline
  "side:nextRun": '.side [data-sb-k="run"]', // the open need's "Next run" line, to its Searches list: shell.js info
  "need:peopleTab": "[data-s-tab]", // tabs Brief, People, Searches, Notes: seen in the sample Need page (screen-need.js)
  "need:row": ".o01tr[data-t-row]" // the need's people table rows: public/app/ui/screen-table.js:246
};
/* WORDS: "<screen state>:<name>" -> the words the row names (a regular expression source). The plan row is the source where no code word is cited. */
const WORDS = {
  "search:sources": "people search", // row J9#1: sources "people search and CRM" (the screen says the connector's own name)
  "search:earlier": "Earlier searches always included", // public/app/ui/screen.js (text of the sentence box foot)
  "search:sampleLine": "^Sample answer", // row J9#1 / rule T8, the screen's words (public/app/ui/ai-badge.js:11), signed J9.6
  "similar:head": "From up to 5 profiles or a CV", // row J9#3 (the sheet's own words)
  "crit:confirmedOn": "confirmed on" // row J9#6
};
const sel = (page, key) => page.locator(LOC[key]);
const SCORES = [91, 87, 84, 80, 76, 71, 65, 65, 52, 47]; // P01 to P10 (their scores in N1)

test("J9: from a sentence to a ranked table of people", async ({ page, app, ids, plant }) => {
  // ---- plant at the head: N1, N3 with one planted search, x.ui, the CRM request, the invented file
  const roster = plant.roster().people.map(p => p.name); // P01 to P10 in the roster's order
  const [n1, n3, s3, crmId] = [ids.next(), ids.next(), ids.next(), ids.next()];
  const n1People = roster.map((name, i) => ({ name, score: SCORES[i], stage: "Sourced", invented: true }));
  const n3People = roster.slice(6, 10).map(name => ({ name, stage: "Sourced", invented: true })); // 4 people, no score
  // N1 has two assessment criteria, confirmed: each counts its words in a profile, so the people found score apart
  const calc = (words, steps) => ({
    kind: "calc",
    measure: "found",
    groups: words.map(w => ({ words: [w] })),
    steps: steps.map(([at, s]) => ({ at, s }))
  });
  const crit = (id, name, w, words) => ({
    id,
    name,
    must: false,
    w,
    def: `${name} (invented definition)`,
    assess: [`Read ${name} (invented rule)`],
    keys: [],
    rule: {
      parts: [
        calc(words, [
          [0, 0],
          [1, 5],
          [2, 8],
          [3, 10]
        ])
      ],
      gate: "all",
      mix: "avg",
      rules: []
    }
  });
  const n1Crit = [
    crit("c1", "Planning", 60, ["planning", "scheduling", "critical path"]),
    crit("c2", "Site work", 40, ["site", "safety", "concrete"])
  ];
  await plant.doc(
    "x.needs",
    await plant.criteria([
      {
        id: n1,
        need: "Data engineer",
        client: "Brivane Group",
        clientTeam: "Data platform",
        crit: n1Crit,
        critOK: { at: "1 December 2026" },
        state: "searching",
        found: n1People.length,
        people: n1People,
        invented: true
      },
      { id: n3, need: "Product analyst", client: "Ibervane NV", critOK: null, people: n3People, invented: true }
    ])
  ); // the criteria where the page's writer stores them (x.spec, x.rules, n.cr)
  await plant.doc("x.ui", { open: 0 });
  // N3's search as the page's writer stores a search that ran (as J11 plants its searches): its people found (pdlPeople, found = their count),
  // its runs [when, new, total], and the run's own document @server/people-run.<run> (v 2, done), which real mode reads
  const rosterIds = plant.roster().people.map(p => p.id);
  const line = (id, name) => ({
    id,
    pdl: true,
    name,
    short: name,
    initials: name
      .split(" ")
      .map(w => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
    headline: "Product analyst (invented)",
    positions: [{ title: "Product analyst", company: "Invented company", website: "", from: null, to: null }],
    languages: [],
    rawKey: null,
    open_to_work: null
  });
  const n3Found = n3People.map((p, i) => line(rosterIds[6 + i], p.name));
  const r3 = ids.next();
  await plant.doc("x.searches", [
    {
      id: s3,
      name: "Product analysts",
      src: "people search",
      need: 1,
      found: n3Found.length,
      pdlPeople: n3Found,
      runs: [["1 December 09:00", n3Found.length, n3Found.length]],
      fresh: 0,
      state: "Done",
      invented: true,
      fields: { titles: { inc: ["Product analyst"], exc: [], range: null } }
    }
  ]);
  await plant.state(`@server/people-run.${r3}`, {
    v: 2,
    search: s3,
    status: "done",
    taken: n3Found.length,
    total: n3Found.length,
    pages: 1,
    docs: n3People.map(p => p.name),
    invented: true
  });
  const coId = ids.next(); // the request's client: the copy lists a request only with a client it holds (server/app/crm-copy/read/open-requests.mjs)
  await plant.rows("crm_company", [{ crm_id: String(coId), name: "Brivane Group", name_search: "brivane group" }]);
  await plant.rows("crm_opportunity", [
    {
      crm_id: String(crmId),
      title: "Platform engineer",
      description: "Invented request: platform engineer at Brivane Group.",
      state: 0,
      company_id: String(coId)
    }
  ]); // state 0: an open request (OPEN_OPPORTUNITY_STATES)
  const folder = mkdtempSync(path.join(app.runDir ?? os.tmpdir(), "j9-files-"));
  const pdf = path.join(folder, "ghent-data-engineer.pdf"); // the invented file of the head, given to the paperclip's file chooser at J9#2
  writeFileSync(pdf, "%PDF-1.4\ninvented resume: Data engineer in Ghent, Python and Airflow.\n%%EOF\n");

  // the sample people search holds construction staff and needs every word of the title and the keywords in a person
  const SENTENCE = "Engineer in Ghent with Airflow, speaks Dutch";
  // the sentence that runs (J9#6): one criterion removed (the skill Airflow), one added (the industry construction)
  const RUN_SENTENCE = "Engineer in Belgium with construction, speaks Dutch"; // the country: a town now finds its own people only, too few to watch a run
  let total = 0; // the people the run finds: "<n> of <total> read"
  const runDocs = async () =>
    Number(
      (await plant.sql("select count(*)::int as n from app_state where key ~ '^@server/people-run\\.[^.]+$'"))[0].n
    );
  const usageNow = async () =>
    await plant.sql("select key, value from app_state where key like '@server/people-search-usage.%' order by key");
  let runsBefore = 0;
  let usageBefore = [];
  let newPeople = []; // [{ name, score }] read from the search table at J9#8
  const closeSheet = async M => {
    await page.keyboard.press("Escape");
    await expect(page.locator(".o01sheet"), M).toHaveCount(0); // drive-search.mjs:50: Escape closes the sheet
    await expect(sel(page, "search:sentence"), M).toBeVisible();
  };

  if (typeof app.signIn === "function") await app.signIn(page, "R1"); // L3, when the runner has it

  await step("J9#1", async () => {
    const M = "J9: expected: the fields light up in the text";
    await page.goto("/app/ui/index.html");
    await expect(sel(page, "home:needEntry").first(), M).toBeVisible(); // the side menu entry of the current need (a person reaches New search by it)
    await sel(page, "home:needEntry").first().click();
    await expect(sel(page, "need:newSearch").first(), M).toBeVisible(); // "New search" on the Need page (signed J9.1)
    await sel(page, "need:newSearch").first().click();
    const box = sel(page, "search:sentence");
    await expect(box, M).toBeVisible();
    await box.fill("");
    await expect(sel(page, "search:lit"), M).toHaveCount(0); // before the typing: nothing lit
    await box.click();
    await page.keyboard.type(SENTENCE);
    for (const w of [/Engineer/i, /Ghent/i, /Dutch/i, /Airflow/i])
      await expect(sel(page, "search:lit").filter({ hasText: w }).first(), M).toBeVisible(); // title, place, language, skill; Airflow lit at once
    await expect(
      sel(page, "search:source")
        .filter({ hasText: new RegExp(WORDS["search:sources"], "i") })
        .first(),
      M
    ).toBeVisible();
    await expect(sel(page, "search:source").filter({ hasText: /CRM/ }).first(), M).toBeVisible();
    await expect(page.locator("#view").getByText(new RegExp(WORDS["search:earlier"], "i")).first(), M).toBeVisible();
    await expect(page.getByText(new RegExp(WORDS["search:sampleLine"], "i")), M).toHaveCount(0); // local reader: no "Sample answer" line
  });

  await step("J9#2", async () => {
    const M = "J9: expected: the sentence again";
    await expect(sel(page, "file:row"), M).toHaveCount(0); // absent before the act
    const chooser = page.waitForEvent("filechooser"); // the paperclip opens the file chooser of this computer (signed J9.2)
    await sel(page, "search:paperclip").click(); // drive-search.mjs:43
    await (await chooser).setFiles(pdf); // the invented file of the head
    await expect(sel(page, "file:row"), M).toHaveCount(1);
    await expect(sel(page, "file:row").getByText("ghent-data-engineer.pdf"), M).toBeVisible(); // the invented file of the head
    await sel(page, "file:remove").click(); // drive-search.mjs:44
    await expect(sel(page, "file:row"), M).toHaveCount(0);
    await expect(sel(page, "search:sentence"), M).toHaveValue(SENTENCE);
  });

  await step("J9#3", async () => {
    const M = "J9: expected: the box again";
    await expect(sel(page, "similar:sheet"), M).toHaveCount(0); // absent before
    await sel(page, "search:wayFind").click();
    await expect(sel(page, "similar:sheet"), M).toBeVisible();
    await expect(sel(page, "similar:sheet").getByText(new RegExp(WORDS["similar:head"], "i")).first(), M).toBeVisible();
    await closeSheet(M);
  });

  await step("J9#4", async () => {
    const M = "J9: expected: the box again";
    await sel(page, "search:wayJob").click();
    await expect(page.locator(LOC["jd:sheet"]), M).toBeVisible();
    await expect(
      page.locator(LOC["jd:sheet"]).locator(LOC["jd:crmRow"]).filter({ hasText: "Platform engineer" }).first(),
      M
    ).toBeVisible(); // from the CRM: the planted request
    await expect(page.locator(LOC["jd:sheet"]).getByText(/paste/i).first(), M).toBeVisible();
    await expect(
      page
        .locator(LOC["jd:sheet"])
        .getByText(/upload/i)
        .first(),
      M
    ).toBeVisible();
    await closeSheet(M);
  });

  await step("J9#5", async () => {
    const M = "J9: expected: the box again";
    await sel(page, "search:wayBool").click();
    await expect(sel(page, "boolean:sheet"), M).toBeVisible();
    await expect(sel(page, "boolean:expr"), M).toHaveValue(/Engineer/); // the expression holds the title and the words (screen.js boolFrom), not the language
    await expect(sel(page, "boolean:expr"), M).toHaveValue(/Airflow/);
    await closeSheet(M);
  });

  await step("J9#6", async () => {
    const M = "J9: expected: the run starts";
    runsBefore = await runDocs();
    usageBefore = await usageNow();
    const box = sel(page, "search:sentence");
    await expect(box, M).toBeVisible();
    await box.fill(RUN_SENTENCE); // "Airflow" removed, "construction" added
    await box.dispatchEvent("input"); // drive-search.mjs:112
    await page.keyboard.press("ControlOrMeta+Enter"); // Run search (mod Enter)
    await expect(page.getByText(new RegExp(WORDS["search:sampleLine"], "i")).first(), M).toBeVisible(); // the read criteria, canned runner
    await expect(page.locator("#view").getByText(new RegExp(WORDS["crit:confirmedOn"], "i")).first(), M).toBeVisible(); // N1's criteria "confirmed on <date>"
    await expect(
      page
        .locator("#view")
        .getByText(/construction/i)
        .first(),
      M
    ).toBeVisible();
    await expect(page.locator("#view").getByText(/Airflow/), M).toHaveCount(0);
    await expect(sel(page, "results:person"), M).toHaveCount(0); // no person listed yet
    expect(await runDocs(), M).toBe(runsBefore); // no run before the click
    await expect(sel(page, "search:go").filter({ hasText: "Run the search" }).first(), M).toBeVisible(); // N1's criteria are confirmed: "Run the search"
    await sel(page, "search:go").filter({ hasText: "Run the search" }).first().click();
    await expect.poll(runDocs, { message: M, timeout: 15000 }).toBe(runsBefore + 1); // one click, one run
    expect(await runDocs(), M).toBe(runsBefore + 1);
    await page.reload();
    await expect(
      page
        .locator("#view")
        .getByText(/construction/i)
        .first(),
      M
    ).toBeVisible(); // reload check
    const stored = (await plant.sql("select value from app_state where key = 'x.searches'"))[0]?.value;
    const searches = Array.isArray(stored) ? stored : Array.isArray(stored?.d) ? stored.d : []; // the page stores its documents as { v, d } (plant.mjs)
    const mine = searches.find(s => JSON.stringify(s).toLowerCase().includes("construction"));
    expect(mine, M).toBeTruthy();
    expect(JSON.stringify(mine), M).not.toContain("Airflow");
  });
  await step("J9#7", async () => {
    const M = "J9: expected: the run ends by itself";
    // L1: restart the running app inside a step, on the same scratch database
    expect(
      typeof app.restart,
      "J9#7: needs the runner part L1: restart the running app inside a step and wait until it answers again"
    ).toBe("function");
    await expect(sel(page, "results:count").first(), M).toContainText(/\d+/);
    await expect(
      page
        .locator("#view")
        .getByText(/\d+ of \d+/)
        .first(),
      M
    ).toBeVisible(); // "a run at 6 of 10": rows read of the people found
    total = Number(/\d+ of (\d+)/.exec(await page.locator("#view").innerText())?.[1] ?? 0);
    expect(total, M).toBeGreaterThanOrEqual(3);
    await expect(sel(page, "results:stop").first(), M).toBeVisible();
    await expect(sel(page, "results:count").first(), M).toContainText("3"); // 3 rows read
    await app.restart();
    await expect(sel(page, "results:stop"), M).toHaveCount(0, { timeout: 40000 }); // ends by itself
    await expect(sel(page, "results:person"), M).toHaveCount(total);
    const names = (await sel(page, "results:person").locator("b.nm .e").allInnerTexts()).map(t => t.trim()); // the name cell (the row's first line is the avatar's initials)
    expect(new Set(names).size, M).toBe(total); // each name once
    const runs = await plant.sql("select key, value from app_state where key ~ '^@server/people-run\\.[^.]+$'");
    expect(runs.length, M).toBe(runsBefore + 1);
    const made = runs.filter(r => r.key !== `@server/people-run.${r3}`).at(-1); // the run of J9#6 (not N3's planted run)
    const run = made.value,
      runId = made.key.replace("@server/people-run.", "");
    expect(
      (run.docs ?? []).reduce((n, d) => n + (Number(d?.n) || 0), 0),
      M
    ).toBe(total); // the run's people, kept in its page documents ({ k, n }: server/app/routes/v3/people-run.mjs savePeople)
    // the run wrote its people as found people of the need (the first step): a person of the sample agency is that person (its roster id),
    // anyone else a found record (x.found.<k>); the need holds each once, at step 0, with the run that found it
    const foundOfN1 = async () => {
      const v = (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value;
      const n = (Array.isArray(v) ? v : Array.isArray(v?.d) ? v.d : []).find(x => x?.id === n1);
      return (n?.added ?? []).filter(a => a && a.run === runId && a.s === 0).length;
    };
    await expect.poll(foundOfN1, { message: M, timeout: 15000 }).toBe(total);
    expect(JSON.stringify(await usageNow()), M).not.toBe(JSON.stringify(usageBefore)); // usage grew by one run's calls
  });

  await step("J9#8", async () => {
    const M = "J9: expected: the Need page opens";
    await expect(page.locator("#view [data-crit-line] .o01sr-crl-g[data-cl='titles']").first(), M).toContainText(
      /engineer/i
    ); // the criteria as chips (the criteria line, screen-searches-crit.js line())
    const rows = sel(page, "results:person");
    await expect(rows.first(), M).toBeVisible();
    newPeople = [];
    for (const r of await rows.all()) {
      const cells = (await r.innerText())
        .split(/\t|\n/)
        .map(c => c.trim())
        .filter(Boolean);
      const score = cells.map(c => /^\d{1,3}$/.exec(c)).find(Boolean);
      newPeople.push({
        name: (await r.locator("b.nm .e").first().innerText()).trim(),
        score: score ? Number(score[0]) : null
      }); // the name cell (the row's first line is the avatar's initials)
    }
    expect(
      newPeople.every(p => p.score != null),
      M
    ).toBe(true);
    const scores = newPeople.map(p => p.score);
    expect(new Set(scores).size, M + " (N1's criteria score the people apart)").toBeGreaterThan(1);
    expect(scores, M).toEqual([...scores].sort((a, b) => b - a)); // ranked by score (N1 confirmed)
    // N3: a planted search whose need's criteria are not confirmed: no score, no criterion answer, one line to the Criteria page.
    // The Searches list shows the searches of the open need only (screen-searches.js ofNeed): a person opens N3 by its line of the
    // side menu, then its "Next run" line (shell.js info), which shows N3's Searches list
    const openSide = async (client, need) => {
      const c = page.locator(`.side .o01cl-c[data-sb-c="${client}"]`);
      await expect(c, M + ` (the client ${client} in the side menu)`).toBeVisible();
      if ((await c.getAttribute("data-exp")) !== "true") await c.locator("[data-sb-tg]").click(); // the client's needs unfold
      await expect(
        page.locator(LOC["side:need"]).filter({ hasText: need }).first(),
        M + ` (the need ${need} in the side menu)`
      ).toBeVisible();
      await page.locator(LOC["side:need"]).filter({ hasText: need }).first().click();
      await expect(page.locator(LOC["side:nextRun"]).first(), M + " (its line Next run)").toBeVisible();
      await page.locator(LOC["side:nextRun"]).first().click();
    };
    await openSide("Ibervane NV", "Product analyst");
    await expect(
      sel(page, "searches:row").filter({ hasText: "Product analysts" }).first(),
      M + " (the search Product analysts in N3's list)"
    ).toBeVisible();
    await sel(page, "searches:row").filter({ hasText: "Product analysts" }).first().click();
    await expect(page.locator("#view").getByText(n3People[0].name).first(), M + " (N3: its people)").toBeVisible();
    await expect(page.locator("#view .o01tr[data-sr-person]").filter({ hasText: /\b\d{2,3}\b/ }), M).toHaveCount(0);
    await expect(
      page.locator('#view a[data-go="o01-criteria"]').first(),
      M + " (N3: the line to the Criteria page)"
    ).toBeVisible();
    // back to N1's Searches the same way; its crumb "Needs > Data engineer" opens the need
    await openSide("Brivane Group", "Data engineer");
    await expect(sel(page, "searches:row").first(), M + " (N1's list of searches)").toBeVisible();
    await sel(page, "results:crumbNeed").filter({ hasText: "Data engineer" }).first().click(); // the crumb "Needs > Data engineer"
    await expect(sel(page, "need:peopleTab").first(), M + " (the Need page)").toBeVisible();
  });

  await step("J9#9", async () => {
    const M = "J9: expected: the new people in the ranking";
    // a reading step: the "New" marks come from J9#7; read before any other click
    expect(newPeople.length, M).toBe(total);
    await sel(page, "need:peopleTab")
      .filter({ hasText: /People/ })
      .first()
      .click();
    const rows = sel(page, "need:row");
    await expect(rows.first(), M).toBeVisible();
    await expect(rows.filter({ hasText: /\bNew\b/ }), M).toHaveCount(total);
    const scores = (await rows.allInnerTexts()).map(t =>
      Number(
        t
          .split(/\t|\n/)
          .map(x => x.trim())
          .filter(Boolean)
          .slice(1)
          .find(x => /^\d{1,3}$/.test(x))
      )
    ); // the score cell (the row's first cell is its rank)
    expect(scores, M).toEqual([...scores].sort((a, b) => b - a)); // the table is ranked by score
    for (const p of newPeople) {
      const row = rows.filter({ hasText: p.name });
      await expect(row, M).toHaveCount(1);
      await expect(
        row.getByText(String(p.score), { exact: true }),
        `${M} (the score of ${p.name} equals the search table's)`
      ).toBeVisible(); // compare M2
    }
  });
});
