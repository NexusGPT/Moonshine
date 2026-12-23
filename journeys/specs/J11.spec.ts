/* J11: the searches of a need, with a schedule (docs/test-plan/tests-search.md, rows J11#1 to J11#6).
   Invented data only: the need is the invented "Data engineer" at Brivane Group (sample/invented-names.json);
   the people of the planted runs are the invented roster of sample/roster.json.
   Red first: J11#1 "J11: expected: the state shows Paused, then Running" (Searches does not draw the planted x.searches today).
   Waits for the runner: J11#2 needs L7 (run a scheduled job now, set the clock); J11#3 needs L1 (restart the app inside a step).
   L3 (sign in as a cast account) is used when the runner has it (app.signIn); until then the app opens as it is today (rule T4).
   Round 2: every locator of a kept screen comes from the screen's code or from a seed click test (source beside it). */

import { test, expect, step } from "../lib/journey.ts";

/* LOCATORS: "<screen state>:<name>" -> css selector. The probe (out/probe-locators.mjs) opens each state in today's sample mode and counts them. */
const LOC = {
  "home:searchesEntry": 'nav a[data-go="o01-searches"]', // side menu "Next run ..." under the current need: seen in the sample menu (public/app/ui/screen.ts nav)
  "searches:row": ".o01sr-row[data-sr-open]", // one search of the list: public/app/ui/screen-searches.ts:956
  "searches:runNow": "[data-sr-runnow]", // "Run now": screen-searches.ts:964
  "searches:pause": "[data-sr-pause]", // pause / resume: screen-searches.ts:964
  "searches:sched": "[data-sr-sched]", // the schedule button of a row: screen-searches.ts:1313
  "sched:sheet": ".o01sr-sh", // the schedule sheet: screen-searches.ts:1043
  "sched:rep": "[data-sr-rep]", // Once, Hourly, Daily, Weekly, Monthly: screen-searches.ts:1046
  "sched:more": '[data-sr-n="1"]', // "More" of "Every n": screen-searches.ts:1048
  "sched:preset": "[data-sr-pre]", // presets: screen-searches.ts:1049
  "sched:at": "[data-sr-at]", // the hour chips: screen-searches.ts:1052
  "sched:next": ".o01sr-nx .r span", // the next runs: screen-searches.ts:1053
  "sched:save": "[data-sr-save]", // "Save the schedule": screen-searches.ts:1055
  "results:person": ".o01tr[data-sr-person]", // the people of a search: screen-searches.ts:1122, journeys/seed-drives/drive-search.mjs:128
  "results:name": ".o01tr[data-sr-person] b.nm .e", // the name of a person of the table (the row's first line is the avatar's initials): screen-searches.ts:1126
  "results:nameIn": "b.nm .e", // the same, inside one row
  "results:panel": "aside.o01sr-pp", // the person beside the table: screen-searches.ts:1638
  "results:panelNav": "aside.o01sr-pp [data-sr-nav]", // previous and next: screen-searches.ts:1638
  "results:panelSkip": "aside.o01sr-pp [data-sr-skip]", // "Skip": screen-searches.ts:1236
  "results:stop": "[data-sr-stop], [data-run-stop]", // "Stop" while a run goes: screen-searches.ts:1314
  "results:count": "[data-sr-count]", // people count / "<n> of <total> read": screen-searches.ts:1334
  "loosen:go": "[data-sr-loosego]", // "Loosen n and run": screen-searches.ts:1329
  "loosen:total": "[data-sr-tot]" // the total shown: screen-searches.ts:1329
};
/* WORDS (the plan row is the source where no code word is cited) */
const WORDS = {
  "searches:tiles": ["people found", "new today", "put in the need", "next run"], // row J11#1; sample text "People found 10 ... Put in the need 5 of 10 found Next run" (screen-searches.ts)
  "sched:units": ["Once", "Hourly", "Daily", "Weekly", "Monthly"] // row J11#2
};
const sel = (page, key) => page.locator(LOC[key]);
const rowOf = (page, name) => sel(page, "searches:row").filter({ hasText: name }).first();
/** The number beside a key-number label of the need's head ("people found"). */
async function keyNumber(page, label) {
  const tile = page
    .locator("#view div, #view section")
    .filter({ hasText: new RegExp(label, "i") })
    .filter({ hasText: /\d/ })
    .last();
  const text = (await tile.innerText()).replace(/\s+/g, " ");
  const m = new RegExp(`${label}\\s*(\\d+)|(\\d+)\\s*${label}`, "i").exec(text);
  return m ? Number(m[1] ?? m[2]) : NaN;
}

/** The people of the open search put in the need: the count of its "In the need" tab (screen-searches-cols.ts bar), beside the person. */
async function inNeedCount(page) {
  return Number((await page.locator('#view [data-sr-seg="need"] small').first().innerText()).replace(/\D/g, ""));
}

const GHENT = "Data engineers Ghent";
const CRMS = "CRM data people";
const RUST = "Rust engineers in Bruges";

test("J11: the searches of a need, with a schedule", async ({ page, app, ids, plant }) => {
  // ---- plant at the head: N1, its three searches and their runs
  const roster = plant.roster().people.map(p => p.name);
  const [n1, sGhent, sCrm, sRust, r1, r2, r3, rCrm, rRust] = ids.take(9);
  const FOUND = { ghent: 24, crm: 6, rust: 0 }; // found by the runs of each search
  await plant.doc("x.needs", [
    {
      id: n1,
      need: "Data engineer",
      client: "Brivane Group",
      clientTeam: "Data platform",
      critOK: { at: "1 December 2026" },
      people: [],
      invented: true
    }
  ]);
  await plant.doc("x.ui", { open: 0 });
  // as the page's writer stores a search (screen-searches.ts:247-253 savePdl, :798 CRM lines, :904-905 runs): its people, found = their count, runs = [when, new, total]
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
    headline: "Data engineer (invented)",
    positions: [{ title: "Data engineer", company: "Invented company", website: "", from: null, to: null }],
    languages: [],
    rawKey: null,
    open_to_work: null
  });
  const rosterIds = plant.roster().people.map(p => p.id);
  const ghentPeople = Array.from({ length: FOUND.ghent }, (_, i) =>
    i < rosterIds.length ? line(rosterIds[i], roster[i]) : line(`j11-g${i + 1}`, `Invented person G${i + 1}`)
  );
  const crmLines = Array.from({ length: FOUND.crm }, (_, i) => ({
    id: `j11-c${i + 1}`,
    name: `Invented contact C${i + 1}`,
    title: "Data engineer"
  }));
  const DISTINCT = new Set([...ghentPeople.map(p => p.id), ...crmLines.map(l => l.id)]).size; // the people found, each counted once (M17, ruling of 9 December 2026)
  // the Ghent search as the page's writer stores a search with a sentence (screen.ts addRead): way and text, at (the time it was made, from
  // which "every n months" counts) and its fields; the searches job (server/app/schedule/searches.ts) searches with these fields
  // its criteria confirmed as the page keeps a confirmation (data.ts confirmSearch: ok = { at, by }), so Run now runs it at once (J11.3)
  const OK = { at: "2026-12-01T09:00:00.000Z", by: "" };
  const sentence = {
    way: "sentence",
    text: GHENT,
    at: "2026-12-01T09:00:00.000Z",
    fields: { titles: { inc: ["Data engineer"], exc: [], range: null } }
  };
  await plant.doc("x.searches", [
    {
      id: sGhent,
      name: GHENT,
      src: "people search",
      ...sentence,
      need: 0,
      state: "Running",
      sched: "Weekly Monday 09:00",
      ok: OK,
      found: ghentPeople.length,
      pdlPeople: ghentPeople,
      runs: [
        ["1 December 09:00", 8, 8],
        ["2 December 09:00", 8, 16],
        ["3 December 09:00", 8, 24]
      ],
      fresh: 4,
      invented: true
    },
    {
      id: sCrm,
      name: CRMS,
      src: "CRM",
      need: 0,
      state: "Running",
      sched: "Once",
      found: crmLines.length,
      blines: crmLines,
      btotal: crmLines.length,
      bpage: 1,
      runs: [["1 December 09:00", 6, 6]],
      fresh: 0,
      invented: true
    },
    // the Rust search with its fields as the page stores them (screen-searches.ts fieldsOf): no sample person holds the skill Rust, so its run finds nobody (J11.6)
    {
      id: sRust,
      name: RUST,
      src: "people search",
      need: 0,
      state: "Running",
      ok: OK,
      found: 0,
      pdlPeople: [],
      runs: [],
      fresh: 0,
      invented: true,
      fields: {
        titles: { inc: ["Engineer"], exc: [], range: null },
        loc: { inc: ["Antwerp Area, Belgium"], exc: [], range: null },
        lang: { inc: ["Dutch"], exc: [], range: null },
        skills: { inc: ["Rust"], exc: [], range: null }
      }
    }
  ]);
  for (const [run, search, taken] of [
    [r1, sGhent, 8],
    [r2, sGhent, 8],
    [r3, sGhent, 8],
    [rCrm, sCrm, 6],
    [rRust, sRust, 0]
  ]) {
    await plant.state(`@server/people-run.${run}`, {
      v: 2,
      search,
      status: "done",
      taken,
      total: taken,
      pages: 1,
      docs: roster.slice(0, Math.min(taken, 10)),
      invented: true
    });
  }
  const runDocs = async () =>
    Number(
      (await plant.sql("select count(*)::int as n from app_state where key ~ '^@server/people-run\\.[^.]+$'"))[0].n
    );
  // the page's writer stores x.searches as { v, d: [...] } (store.ts); the plant stores the bare list: read either
  const stored = async () => {
    const v = (await plant.sql("select value from app_state where key = 'x.searches'"))[0]?.value;
    return Array.isArray(v) ? v : Array.isArray(v?.d) ? v.d : [];
  };
  const storedSearch = async name => (await stored()).find(s => s?.name === name);
  if (typeof app.signIn === "function") await app.signIn(page, "R1"); // L3, when the runner has it
  let firstPerson = "";
  let putBefore = NaN;

  await step("J11#1", async () => {
    const M = "J11: expected: the state shows Paused, then Running";
    await page.goto("/app/ui/index.html");
    await expect(sel(page, "home:searchesEntry").first(), M).toBeVisible(); // signed J11.1: the open need's line "Next run" in the side menu
    await sel(page, "home:searchesEntry").first().click();
    await expect(page.locator("#view").getByText("Data engineer").first(), M).toBeVisible(); // the need's head
    for (const label of WORDS["searches:tiles"])
      await expect(page.locator("#view").getByText(new RegExp(label, "i")).first(), M).toBeVisible();
    for (const name of [GHENT, CRMS, RUST]) await expect(rowOf(page, name), M).toBeVisible();
    // compare (M17): "people found" equals the distinct people of the planted searches (ruling of 9 December 2026)
    expect(await keyNumber(page, "people found"), M).toBe(DISTINCT);
    await expect(rowOf(page, GHENT).getByText(/Weekly/), M).toBeVisible(); // schedule
    await expect(rowOf(page, GHENT).getByText(String(FOUND.ghent)), M).toBeVisible(); // found
    await expect(rowOf(page, GHENT).getByText(/Running/), M).toBeVisible();
    // the state is the row's pill "Paused" (its next-run line reads "Paused by you" too): the pill's exact word
    await expect(rowOf(page, GHENT).getByText("Paused", { exact: true }), M).toHaveCount(0); // absent before the act
    await rowOf(page, GHENT).locator(LOC["searches:pause"]).click();
    await expect(rowOf(page, GHENT).getByText("Paused", { exact: true }), M).toBeVisible();
    await page.reload();
    await expect(rowOf(page, GHENT).getByText("Paused", { exact: true }), M).toBeVisible(); // reload check
    await rowOf(page, GHENT).locator(LOC["searches:pause"]).click(); // resume
    await expect(rowOf(page, GHENT).getByText(/Running/), M).toBeVisible();
    await page.reload();
    await expect(rowOf(page, GHENT).getByText(/Running/), M).toBeVisible();
    expect((await storedSearch(GHENT))?.state, M).toMatch(/running/i); // data home: x.searches
  });

  await step("J11#2", async () => {
    const M = "J11: expected: the row shows the new schedule; the timer runs it";
    // L7: run a scheduled job now and set the clock the next-run times are computed from
    expect(
      typeof app.clock?.runJob,
      "J11#2: needs the runner part L7: run a scheduled job now and set the clock the next-run times are computed from"
    ).toBe("function");
    await rowOf(page, GHENT).locator(LOC["searches:sched"]).click(); // the schedule button of the row
    await expect(sel(page, "sched:sheet"), M).toBeVisible();
    for (const w of WORDS["sched:units"])
      await expect(sel(page, "sched:rep").filter({ hasText: w }).first(), M).toBeVisible();
    await expect(sel(page, "sched:preset").first(), M).toBeVisible(); // presets
    await expect(rowOf(page, GHENT).getByText(/Every 3 months/), M).toHaveCount(0); // absent before
    await sel(page, "sched:rep").filter({ hasText: "Monthly" }).click();
    await sel(page, "sched:more").click();
    await sel(page, "sched:more").click(); // n = 3
    await sel(page, "sched:at").filter({ hasText: "12:00" }).click();
    await expect(sel(page, "sched:next"), M).toHaveCount(3); // the next 3 runs
    await expect(sel(page, "sched:next").filter({ hasText: /12:00/ }), M).toHaveCount(3); // each at 12:00
    await sel(page, "sched:save").click();
    await expect(rowOf(page, GHENT).getByText(/3 months/), M).toBeVisible();
    await page.reload();
    await expect(rowOf(page, GHENT).getByText(/3 months/), M).toBeVisible(); // reload check
    // the save can reach the database after the reload: the page shows its own copy meanwhile
    const sched = async () => JSON.stringify((await storedSearch(GHENT))?.sched ?? "");
    await expect.poll(sched, { message: M }).toMatch(/3.*month|month.*3/i);
    expect(await sched(), M).toContain("12:00");
    // the timer is the server's job "searches" (server/app/schedule/index.ts JOB_NAMES): with the clock at the search's next time, it starts the run
    await app.clock?.set("2027-03-01T12:05:00");
    await app.clock?.runJob?.("searches");
    await expect.poll(runDocs, { message: M, timeout: 20000 }).toBeGreaterThan(5);
  });

  await step("J11#3", async () => {
    const M = "J11: expected: the new rows of the run";
    // L1: restart the running app inside a step, on the same scratch database
    expect(
      typeof app.restart,
      "J11#3: needs the runner part L1: restart the running app inside a step and wait until it answers again"
    ).toBe("function");
    const before = await runDocs();
    await rowOf(page, GHENT).locator(LOC["searches:runNow"]).click();
    await expect(sel(page, "results:stop").first(), M).toBeVisible(); // the run line
    await expect(sel(page, "results:count").first(), M).toContainText("3"); // 3 rows read
    await app.restart?.();
    await expect(sel(page, "results:stop"), M).toHaveCount(0, { timeout: 40000 }); // it ends by itself
    expect(await runDocs(), M).toBe(before + 1); // one click, one run
    const names = (await sel(page, "results:name").allInnerTexts()).map(t => t.trim());
    expect(names.length, M).toBeGreaterThan(0);
    expect(new Set(names).size, M).toBe(names.length); // every person once
    // data home: the page keeps the run's people with the search (x.searches: its run, by the id of the run document); a person's record
    // joins the found documents (x.found.<k>, data.ts keepFound) when the person is put in the need, checked in J11#5
    const runId = (await storedSearch(GHENT))?.run?.id;
    expect(typeof runId, M).toBe("string");
    expect(
      Number(
        (await plant.sql(`select count(*)::int as n from app_state where key = '@server/people-run.${runId}'`))[0].n
      ),
      M
    ).toBe(1);
  });

  await step("J11#4", async () => {
    const M = "J11: expected: the person opens beside the table";
    await sel(page, "home:searchesEntry").first().click(); // back on the list: J11#3 left the search open on its run
    await rowOf(page, GHENT).click(); // a click on the row
    // criteria chips on one line: the criteria line at rest ("All 8" of the seed is a search of 8 criteria; the line counts the search's own,
    // here the planted job title: "Criteria 1", screen-searches-crit.ts line()), every chip it shows on one row
    const critLine = page.locator("#view [data-crit-line]:not([data-crit-open])");
    await expect(critLine, M).toBeVisible();
    await expect(critLine.locator(".o01sr-crl-t"), M).toContainText(/Criteria\s*1/);
    await expect(critLine.locator(".o01sr-crl-g[data-cl='titles']"), M).toContainText("Data engineer");
    const tops = await critLine
      .locator(".o01sr-crl-g:visible")
      .evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top)));
    expect(tops.length, M).toBeGreaterThan(0);
    expect(new Set(tops).size, M).toBe(1); // one line
    const first = sel(page, "results:person").first();
    await expect(first, M).toBeVisible(); // its people in the big table
    firstPerson = (await first.locator(LOC["results:nameIn"]).innerText()).trim();
    await expect(sel(page, "results:panel"), M).toHaveCount(0); // absent before the click
    await first.click();
    await expect(sel(page, "results:panel").filter({ hasText: firstPerson }), M).toBeVisible();
    await expect(sel(page, "results:person").first(), M).toBeVisible(); // beside the table: the table stays
  });

  await step("J11#5", async () => {
    const M = "J11: expected: the person is in the need";
    const panel = sel(page, "results:panel").filter({ hasText: firstPerson });
    await expect(panel, M).toBeVisible(); // the person opened by the click of J11#4
    await expect(panel.getByText(/Add to the need/i).first(), M).toBeVisible();
    await expect(sel(page, "results:panelSkip"), M).toBeVisible();
    await expect(sel(page, "results:panelNav"), M).toHaveCount(2); // previous and next
    putBefore = await inNeedCount(page);
    expect(Number.isNaN(putBefore), M).toBe(false);
    await expect(
      sel(page, "results:person")
        .filter({ hasText: firstPerson })
        .getByText(/in the need/i),
      M
    ).toHaveCount(0); // absent before
    // the run of J11#3 wrote its people as found people of the need, at step 0 (screen-searches.ts runToNeed, addPeople meta.s 0)
    const needAdded = async () => {
      const v = (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value;
      return (Array.isArray(v) ? v : Array.isArray(v?.d) ? v.d : []).find(n => n?.id === n1)?.added ?? [];
    };
    await page.evaluate(
      () => window.moonshine.AppStore && window.moonshine.AppStore.flush && window.moonshine.AppStore.flush()
    );
    const addedBefore = await needAdded();
    await page.keyboard.press("s"); // Add to the need (S)
    // the add asks why, as every choice of a person does (the reason popup of J22.1, reason.ts): one written reason, then save
    const why = page.locator("[data-rs-pop] [data-rs-in]").first();
    await expect(why, M).toBeVisible();
    await expect(why, M).toHaveValue(""); // the key S opened it and is not typed into it
    await why.fill("Builds data pipelines in the same stack");
    await why.press("Enter"); // the reason of the one person: Enter saves it (reason.ts)
    const ok = page.locator("[data-rs-pop] [data-rs-ok]");
    if ((await ok.isVisible()) && (await ok.isEnabled())) await ok.click();
    await expect(page.locator("[data-rs-pop]"), M).toHaveCount(0);
    await expect(panel.getByText(/In the need/i).first(), M).toBeVisible();
    await page.keyboard.press("Escape"); // the panel closes
    await expect(sel(page, "results:panel"), M).toHaveCount(0);
    await expect.poll(() => inNeedCount(page), { message: M }).toBe(putBefore + 1); // compare, before and after
    await page.reload();
    await expect(sel(page, "results:person").filter({ hasText: firstPerson }).first(), M).toBeVisible(); // reload check
    // x.found: the person of the search is kept once, by its id, in a found document x.found.<k> (data.ts keepFound)
    const found = (await plant.sql("select value from app_state where key = 'x.found' or key like 'x.found.%'")).map(
      r => r.value
    );
    const doc = v =>
      (v && typeof v === "object" && !Array.isArray(v) && v.d && typeof v.d === "object" ? v.d : v) || {};
    const foundId = found
      .flatMap(v => Object.entries<{ person?: { name?: string; short?: string } }>(doc(v)))
      .find(([, r]) => r?.person?.name === firstPerson || r?.person?.short === firstPerson)?.[0];
    expect(typeof foundId, M).toBe("string");
    // the need holds the person (x.needs: the need's added, screen-searches.ts addPeople), never the table pipeline_entry
    const addedOfNeed = async () => {
      const v = (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value;
      return JSON.stringify(
        (Array.isArray(v) ? v : Array.isArray(v?.d) ? v.d : []).find(n => n?.id === n1)?.added ?? []
      );
    };
    await expect.poll(addedOfNeed, { message: M }).toContain(foundId);
    // the key S moved the person up to step 1 (in the need): below step 1 before S (found by the run: step 0; not held: no entry)
    const entryOf = list => list.find(a => a && typeof a === "object" && String(a.id) === foundId);
    expect(Number(entryOf(addedBefore)?.s ?? 0), M + " (below step 1 before S)").toBe(0);
    await expect.poll(async () => entryOf(await needAdded())?.s, { message: M + " (step 1 after S)" }).toBe(1);
    // status home: the people document "data": the person's line carries no later step, so the person stands at the first step of the need's
    // funnel, the plan's stage word "Sourced" (screen-need.ts:76)
    const lines: { stage?: string }[] = [];
    const walk = o => {
      if (o && typeof o === "object") {
        if (String(o.id) === foundId && o.xf) lines.push(o);
        Object.values(o).forEach(walk);
      }
    };
    walk((await plant.sql("select value from app_state where key = 'data'"))[0]?.value ?? {});
    expect(
      lines.every(p => p.stage == null || p.stage === "Sourced"),
      M
    ).toBe(true);
  });

  await step("J11#6", async () => {
    const M = "J11: expected: the run finds people";
    await expect(sel(page, "home:searchesEntry").first(), M).toBeVisible();
    await sel(page, "home:searchesEntry").first().click();
    const before = await runDocs();
    await rowOf(page, RUST).locator(LOC["searches:runNow"]).click(); // a run that finds nobody
    await expect(
      page
        .locator("#view")
        .getByText(/loosen/i)
        .first(),
      M
    ).toBeVisible(); // what to loosen
    await expect(page.locator("#view input[type=checkbox]"), M).toHaveCount(4); // 4 changes
    await expect(page.locator("#view input[type=checkbox]:checked"), M).toHaveCount(2); // 2 pre-ticked
    const total = Number((await sel(page, "loosen:total").innerText()).replace(/\D/g, ""));
    expect(total, M).toBeGreaterThan(0);
    await expect(sel(page, "results:person"), M).toHaveCount(0);
    await sel(page, "loosen:go").click(); // "Loosen 2 and run"
    await expect.poll(runDocs, { message: M, timeout: 20000 }).toBe(before + 2); // the empty run and the loosened run
    await expect(sel(page, "results:person").first(), M).toBeVisible();
    await expect(sel(page, "results:stop"), M).toHaveCount(0, { timeout: 20000 }); // the run ends by itself, as in J11.3, before the rows are counted
    expect(await sel(page, "results:person").count(), M).toBe(total); // as many people as the shown total (compare)
    expect(JSON.stringify((await storedSearch(RUST)) ?? {}), M).toMatch(/loosen/i); // x.searches: the search with the two loosenings
  });
});
