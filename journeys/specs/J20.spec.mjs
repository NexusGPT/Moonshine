/* J20 · Find anyone in the People database (docs/JOURNEYS.md J20.1 to J20.11; rows: docs/test-plan/tests-criteria-people.md).
   Signed in: R1 (L3). Planted at the head: P01 to P10 (the ten invented people of sample/roster.json, in order) in the people document;
   N1 "Data engineer" (all ten) and N2 "Backend developer" at Brivane Group (P02, P05, P07); P02 Selected in N1 at 87; two duplicate pairs
   (P05 and P08, each with a CRM person who has the same e-mail); every experience under 30 years; no removed person. Everything is invented.
   Red first today: J20#1, "J20: expected: the filter opens" (no person is signed in; the People page draws no row of the planted people).

   Differences from the plan (findings, listed in HANDOFF.md):
     J20#1  the six tiles are "people in Moonshine", "Sources", "Furthest step", "CRM", "duplicates", "Removed" (screen-people.js:603 and the page); the quick filter reads "Need", not "Needs".
     J20#2  People has the quick filters CRM state, Skills, Location, Owner, Need (data-t-menu="qf:...") and no "Client" one: the row's second chip has no entry today.
     J20#4  the view tabs are All people, Consultants, On the bench, Free within 60 days, In a need, Not contacted: there is no "By need" tab.
     J20#7  the bulk bar draws Add to a need, Add to a sequence, Add to the CRM, Remove (screen-people.js:585) and "Export CSV" (screen-table.js:212).
     J20#3  the find box key "/" and the words "Find in every column" / "Field contains" are the plan's; the box is placed "Find a name, a title, a skill" (screen-people.js).
   The "Experience" filter value of the plan is "at least 40"; the builder of screen-table.js is used as the seed drive drive-need.mjs uses it.

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>|<token>", screen, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.mjs";
import { readFileSync } from "node:fs";
import { dropFoundDocs } from "../lib/plant-j20.mjs";
import { productName } from "../lib/product-name.mjs";

/** @type {{ [name: string]: [string, string, string, string, boolean] }} */
/*LOC-BEGIN*/
const LOC = {
  sideMenuPeople: ["css", '.side a[data-go="o01-people"]', "shell.js:11|o01-people", "home", true],
  tilePeople: ["text", "people in " + productName(), "screen-people.js:357|in Moonshine", "people", true],
  tileDup: ["css", '[data-pp-open="dup"]', "screen-people.js:603|data-pp-open", "people", true],
  tileRemoved: ["css", '[data-pp-open="removed"]', "screen-people.js:603|data-pp-open", "people", true],
  tileFurthest: ["text", "Furthest step", "screen-people.js:145|Furthest step", "people", true],
  restoreAll: ["text", "Restore all", "screen-people.js:685|Restore all", "people-removed", true],
  daysLeft: ["text", "days left", "screen-people.js:683|days left", "people-removed", true],
  noMatch: ["text", "No one matches", "screen-table.js:256|No one matches", "people-filter", true],
  tileCrm: ["text", "Sources", "screen-people.js:600|Sources", "people", true],
  row: ["css", ".o01pp-page .o01tb.ppl [data-t-row]", "screen-people.js:270|o01pp-page", "people", true],
  rowName: ["css", ".who .t", "journeys/seed-drives/drive-people.mjs:47|.who .t", "people", true],
  qfNeed: ["css", '[data-t-menu="qf:needs"]', "screen-table.js:147|qf:", "people", true],
  qfClient: ["css", '[data-t-menu="qf:client"]', "screen-table.js:147|qf:", "people", true],
  qValue: ["css", "[data-t-qv]", "screen-table.js:137|data-t-qv", "people-filter", true],
  chip: ["css", ".o01nt-fc", "screen-table.js:228|o01nt-fc", "people-filter", true],
  count: ["css", "[data-t-count]", "screen-table.js:349|data-t-count", "people", true],
  clearAll: ["css", "[data-t-fclr]", "screen-table.js:155|data-t-fclr", "people-filter", true],
  find: ["css", "[data-t-q]", "screen-table.js:118|data-t-q", "people", true],
  findEvery: [
    "text",
    "Find in every column",
    "docs/test-plan/tests-criteria-people.md:79|Find in every column",
    "people-find",
    true
  ],
  fieldContains: [
    "text",
    "Field contains",
    "docs/test-plan/tests-criteria-people.md:79|Field contains",
    "people-find",
    true
  ],
  viewAll: ["css", '[data-t-view="all"]', "screen-people.js:284|data-t-view", "people", true],
  viewByNeed: ["css", '[data-t-view="byneed"]', "docs/test-plan/tests-criteria-people.md:80|By need", "people", true],
  panel: ["css", "aside.o01pp-pn", "screen-people.js:533|o01pp-pn", "people-panel", true],
  panelNeed: ["css", ".o01pp-pnn", "screen-people.js:537|o01pp-pnn", "people-panel", true],
  panelFull: [
    "css",
    'aside.o01pp-pn .btn.pri[data-go="o01-person"]',
    'screen-people.js:612|data-go="o01-person"',
    "people-panel",
    true
  ],
  panelNext: ["css", '[data-pp-nav="1"]', "screen-people.js:534|data-pp-nav", "people-panel", true],
  personPage: ["css", ".v-o01-person", "screen-person.js:1|o01-person", "person", true],
  tick: ["css", "[data-t-tick]", "screen-table.js:214|data-t-tick", "people", true],
  bulkNeed: ["css", '[data-pp-bulk="need"]', "screen-people.js:585|data-pp-bulk", "people-bulk", true],
  bulkSeq: ["css", '[data-pp-bulk="seq"]', "screen-people.js:585|data-pp-bulk", "people-bulk", true],
  bulkCrm: ["css", '[data-pp-bulk="crm"]', "screen-people.js:585|data-pp-bulk", "people-bulk", true],
  bulkRemove: ["css", '[data-pp-bulk="rm"]', "screen-people.js:585|data-pp-bulk", "people-bulk", true],
  bulkCsv: ["css", '[data-t-csv="ticked"]', "screen-table.js:129|data-t-csv", "people-bulk", true],
  needCard: ["css", "[data-pp-to]", "screen-people.js:284|data-pp-to", "people-sheet", true],
  statusSourced: ["css", '[data-pp-ast="0"]', "screen-people.js:650|data-pp-ast", "people-sheet", true],
  addOk: ["css", "[data-pp-addok]", "screen-people.js:651|data-pp-addok", "people-sheet", true],
  reasonPop: ["css", "[data-rs-pop]", "reason.js|data-rs-pop", "people-sheet", true],
  reasonAll: ["css", "[data-rs-pop] [data-rs-all] input", "reason.js|data-rs-all", "people-sheet", true],
  dupMerge: ["css", "[data-pp-merge]", "screen-people.js:678|data-pp-merge", "people-dup", true],
  dupPickCrm: ["css", '[data-pp-pick][data-side="b"]', "screen-people.js|data-pp-pick", "people-dup", true],
  dupSame: ["css", "[data-pp-dsame]", "screen-people.js:775|data-pp-dsame", "people-dup", true],
  dupPair: ["text", "Pair 1 of 2", "screen-people.js:670|Pair ", "people-dup", true],
  removeOk: ["css", "[data-pp-rmok]", "screen-people.js:691|data-pp-rmok", "people-sheet", true],
  restore: ["css", "[data-pp-restore]", "screen-people.js:683|data-pp-restore", "people-removed", true],
  filterMenu: ["css", '[data-t-menu="filter"]', "screen-table.js:113|data-t-menu", "people", true],
  filterAdd: ["css", "[data-t-fadd]", "screen-table.js:166|data-t-fadd", "people-filter", true],
  filterCol: ["css", '[data-t-fc="0"]', "screen-table.js:155|data-t-fc", "people-filter", true],
  filterOp: ["css", '[data-t-fo="0"]', "screen-table.js:163|data-t-fo", "people-filter", true],
  filterVal: ["css", '[data-t-fv="0"]', "screen-table.js:158|data-t-fv", "people-filter", true],
  empty: ["css", ".o01nt-empty", "screen-table.js:255|o01nt-empty", "people", true],
  exportMenu: ["css", '[data-t-menu="export"]', "screen-table.js:113|data-t-menu", "people", true],
  csvView: ["css", '[data-t-csv="view"]', "screen-table.js:129|data-t-csv", "people-export", true]
};
/*LOC-END*/

const M = t => `J20: expected: ${t}`;
const SCORE1 = 87;
const CRM_TITLE5 = "Lead contract manager (invented)";

async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next(),
    n2 = ids.next(),
    crm5 = ids.next(),
    crm8 = ids.next(),
    run = ids.next();
  // the sample agency's page documents (its people document, its found people, its need) give way to the planted ten
  await plant.resetPageDocs();
  await dropFoundDocs(plant);
  // the sample CRM's people (the same ten, same e-mails, raw_list.connector "sample") give way too: the two CRM persons planted below are the only doubles
  await plant.sql("delete from crm_person where raw_list ->> 'connector' = 'sample'");
  const crit = (id, name, w) => ({
    id,
    name,
    must: false,
    w,
    def: `${name} (invented definition)`,
    assess: [`Read ${name} (invented rule)`],
    keys: []
  });
  /* the people of a need are its added entries { id, s } (s: the step, 0 Sourced), as People and the person page store them (screen-need.js addedOf) */
  const need = (id, name, team, members) => ({
    id,
    need: name,
    client: "Brivane Group",
    clientTeam: team,
    invented: true,
    crit: [crit("c1", "Python", 100)],
    critOK: {
      at: "2026-12-01T09:00:00Z",
      by: "Invented recruiter"
    } /* its criteria confirmed: a score shows (screen-people.js msAll) */,
    added: members.map(m => (typeof m === "object" ? m : { id: m, s: 0 }))
  });
  /* P02 is Selected on N1 with its score there (the step and score stored with the add: s 1, sc) */
  await plant.doc("x.needs", [
    need(
      n1,
      "Data engineer",
      "Data platform",
      people.map((p, i) => (i === 1 ? { id: p.id, s: 1, sc: SCORE1 } : p.id))
    ),
    need(n2, "Backend developer", "Backend", [people[1].id, people[4].id, people[6].id])
  ]);
  // contact.workEmail: the mail the page sends to the doubles check (screen-people.js dMails); a CRM person with the same mail is the person's one line
  await plant.data({
    invented: true,
    people: people.map((p, i) => ({
      id: p.id,
      name: p.name,
      headline: p.headline,
      email: p.email,
      contact: { workEmail: p.email },
      years: 3 + i * 2,
      score: [91, 87, 84, 80, 76, 71, 65, 65, 52, 47][i],
      stage: i === 1 ? "Selected" : "Sourced",
      marks: { [n1]: i === 1 ? { stage: "Selected", score: SCORE1 } : {} }
    }))
  });
  const crmPerson = (n, p, title = p.headline) => ({
    id: `candidate:${n}`,
    kind: "candidate",
    crm_id: String(n),
    first_name: p.firstName,
    last_name: p.lastName,
    title,
    emails: [p.email],
    name_search: p.name.toLowerCase()
  });
  await plant.rows("crm_person", [crmPerson(crm5, people[4], CRM_TITLE5), crmPerson(crm8, people[7])]); // the duplicate pairs: a CRM person with the same e-mail (P05's CRM record has another job title: a line to pick)
  return { n1, n2, people, crm5, crm8, run };
}

test("J20: Find anyone in the People database", async ({ page, app, ids, plant }) => {
  const head = await plantHead({ plant, ids });
  const L = k => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  const stored = async key => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  const p = head.people;
  const rowOf = person => L("row").filter({ hasText: person.name });
  // the needs a row shows: the first need's chip, and "+N" whose tip names the others ("Also in ...", screen-people.js In needs)
  const needsOf = async person => {
    const c = rowOf(person).first();
    return (await c.count())
      ? c.evaluate(r =>
          [
            "innerText" in r ? r.innerText : "",
            ...[...r.querySelectorAll(".o01pp-nds [data-tip]")].map(e => e.getAttribute("data-tip"))
          ]
            .join(" ")
            .replace(/\s+/g, " ")
        )
      : "";
  };
  const peopleDoc = async () => (await stored("data"))?.d?.people ?? [];
  const reachPeople = async m => {
    await expect(L("sideMenuPeople"), m).toBeVisible();
    await L("sideMenuPeople").click();
    await expect(L("row").first(), m).toBeVisible();
  };
  let dupTileBefore = null;

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J20#1", async () => {
    const m = M("the filter opens");
    await reachPeople(m); // side menu Sourcing > People
    await expect(L("row"), m).toHaveCount(10); // the tile "people" equals the table's rows (compare)
    await expect(L("tilePeople"), m).toBeVisible();
    // compare: the tile and the rows; the tile's number rolls up to its value (screen-people.js rollNums), so it is read until it settles
    await expect(page.locator("[data-pp-total]"), m).toHaveText("10");
    for (const t of ["tileDup", "tileRemoved"]) await expect(L(t), m).toBeVisible();
    for (const t of ["tileCrm", "tileFurthest"]) await expect(L(t).first(), m).toBeVisible();
    await expect(L("qValue"), m).toHaveCount(0); // absent before the click
    await expect(L("qfNeed"), m).toContainText("Need"); // signed J20.1: the quick filter "Need" (screen-people.js:422)
    await L("qfNeed").click();
    await expect(L("qValue").first(), m).toBeVisible();
  });

  await step("J20#2", async () => {
    const m = M("every person again");
    await L("qValue").filter({ hasText: "Backend developer" }).click(); // N2, the second need at the sample client
    await page.keyboard.press("Escape");
    await expect(L("qfClient"), m).toHaveCount(0); // signed J20.2: "Need" only; there is no "Client" quick filter
    await expect(L("chip"), m).toHaveCount(1);
    await expect(L("row"), m).toHaveCount(3);
    await expect(page.locator("#view"), m).toContainText("3 of 10");
    for (const i of [1, 4, 6]) await expect(rowOf(p[i]), m).toBeVisible();
    await L("clearAll").first().click();
    await expect(L("row"), m).toHaveCount(10);
  });

  await step("J20#3", async () => {
    const m = M("every row again");
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("/");
    await expect(L("find"), m).toBeFocused();
    await page.keyboard.type(p[2].lastName.slice(0, 4)); // narrows as one types
    await expect(L("findEvery"), m).toHaveCount(0); // signed J20.3: the find box narrows the rows; no suggestions
    await expect(L("fieldContains"), m).toHaveCount(0);
    await page.keyboard.type(p[2].lastName.slice(4));
    await expect(L("row"), m).toHaveCount(1);
    await expect(rowOf(p[2]), m).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(L("row"), m).toHaveCount(10);
  });

  await step("J20#4", async () => {
    const m = M('the view "All people"');
    // signed J20.4: the views bar as it is (screen-people.js:224); no grouping per need
    for (const v of ["All people", "Consultants", "On the bench", "Free within 60 days", "In a need", "Not contacted"])
      await expect(page.locator("[data-t-view]").filter({ hasText: v }).first(), m + " (" + v + ")").toBeVisible();
    await expect(L("viewByNeed"), m).toHaveCount(0);
    await expect(L("row"), m).toHaveCount(10);
    await expect(L("viewAll"), m).toHaveClass(/on/);
  });

  await step("J20#5", async () => {
    const m = M("the list again");
    await expect(L("panel"), m).toHaveCount(0);
    await L("row").nth(1).locator(LOC.rowName[1]).first().click(); // the second person of the table
    await expect(L("panel"), m).toContainText(p[1].name);
    const needs = await L("panelNeed").allInnerTexts();
    expect(needs.length, m).toBe(2); // every need of the person (compare with the plant)
    expect(needs.join(" "), m).toContain("Selected");
    expect(needs.join(" "), m).toContain(String(SCORE1));
    await expect(L("panelNext"), m).toBeVisible();
    await L("panelNext").click();
    await expect(L("panel"), m).toContainText("3 of 10");
    await page.keyboard.press("k");
    await page.keyboard.press("Escape");
    await expect(L("panel"), m).toHaveCount(0);
  });

  await step("J20#6", async () => {
    const m = M("People again");
    await L("row").nth(1).locator(LOC.rowName[1]).first().click(); // the panel opened again on P02
    await expect(L("panel"), m).toContainText(p[1].name);
    await expect(L("personPage"), m).toHaveCount(0);
    await L("panelFull").click(); // "Full profile"
    await expect(L("personPage"), m).toBeVisible();
    await expect(page.locator("#view"), m).toContainText(p[1].name);
    await page.keyboard.press("Escape");
    await expect(L("row").first(), m).toBeVisible();
    await expect(L("row"), m).toHaveCount(10);
  });

  await step("J20#7", async () => {
    const m = M("the add sheet opens");
    await page.keyboard.press("Escape");
    await expect(L("bulkNeed"), m).toHaveCount(0); // absent before the ticks
    for (const i of [7, 8, 9]) await rowOf(p[i]).locator(LOC.tick[1]).check(); // P08, P09, P10 by name: the table does not keep the roster's order (key x on a row does the same)
    for (const b of ["bulkNeed", "bulkSeq", "bulkCrm", "bulkRemove", "bulkCsv"]) await expect(L(b), m).toBeVisible();
    await expect(L("bulkCrm"), m).toContainText("Add to the CRM"); // signed J20.7 (screen-people.js:585)
    await L("bulkNeed").click();
    await expect(L("needCard").first(), m).toBeVisible();
  });

  await step("J20#8", async () => {
    const m = M("the three people are in the need");
    await expect(L("needCard").filter({ hasText: "Backend developer" }), m).not.toContainText("already in it"); // N2: 0 already in it
    await L("needCard").filter({ hasText: "Backend developer" }).click();
    await L("statusSourced").click();
    await expect(L("addOk"), m).toContainText("Add 3 to Backend developer");
    await L("addOk").click();
    // the add asks why per person first, as every choice of a person does (the reason pop-up of J22.1, reason.js): one reason for all, then Enter saves
    await L("reasonAll").fill("Same backend stack as the need");
    await page.keyboard.press("Enter");
    await expect(L("reasonPop"), m).toHaveCount(0);
    for (const i of [7, 8, 9]) await expect.poll(() => needsOf(p[i]), { message: m }).toContain("Backend developer");
    await page.reload();
    await L("sideMenuPeople").click();
    for (const i of [7, 8, 9]) await expect.poll(() => needsOf(p[i]), { message: m }).toContain("Backend developer");
    // status home: the people document, stage and the mark per need (read until the page's write has landed)
    for (const i of [7, 8, 9])
      await expect
        .poll(async () => JSON.stringify((await peopleDoc()).find(x => x.id === p[i].id)), { message: m })
        .toContain(String(head.n2));
    // the need's own people: N2's added entries in x.needs hold the three (the single document "x.found" is read by the page, never written; it keeps only what a search found)
    const n2Added = async () =>
      JSON.stringify(((await stored("x.needs"))?.d ?? []).find(n => n.id === head.n2)?.added ?? []);
    for (const i of [7, 8, 9]) await expect.poll(n2Added, { message: m }).toContain(p[i].id);
  });

  await step("J20#9", async () => {
    const m = M("one record in place of two");
    dupTileBefore = (await L("tileDup").innerText()).replace(/\s+/g, " ");
    await expect(L("tileDup"), m).toContainText("2 duplicates");
    await L("tileDup").click();
    await expect(L("dupPair"), m).toBeVisible();
    await expect(page.getByText(p[4].email).first(), m).toBeVisible(); // the reason: the same e-mail
    await expect(L("row").filter({ hasText: p[4].name }), m).toHaveCount(1);
    await L("dupPickCrm").filter({ hasText: CRM_TITLE5 }).click(); // picks the CRM value of the job title line
    await expect(L("dupPickCrm").filter({ hasText: CRM_TITLE5 }), m).toHaveClass(/on/);
    await L("dupMerge").click();
    await page.keyboard.press("Escape");
    await expect(L("row").filter({ hasText: p[4].name }), m).toHaveCount(1); // stands once, not twice
    await expect(L("tileDup"), m).toContainText("1 duplicate");
    // each read of what "Merge" saved is repeated until it holds (expect.poll): the write may land a moment after the page moves on
    const merged = async () =>
      JSON.stringify(await plant.sql("select key, value from app_state where key like $1", ["@server/crm-doubles.%"]));
    await expect.poll(merged, { message: m }).toContain("merged"); // the pair decided "merged" by R1
    await expect.poll(merged, { message: m }).toContain("Ilse Marvent");
    await expect.poll(async () => JSON.stringify(await peopleDoc()), { message: m }).toContain(String(head.crm5));
    await expect
      .poll(async () => JSON.stringify((await peopleDoc()).find(x => x.id === p[4].id)), { message: m })
      .toContain(CRM_TITLE5); // the picked CRM value is kept
    await expect
      .poll(
        async () =>
          (
            await plant.sql("select count(*)::int as n from crm_person where id = $1 and removed_at is null", [
              `candidate:${head.crm5}`
            ])
          )[0].n,
        { message: m }
      )
      .toBe(1); // the CRM record stays
  });

  await step("J20#10", async () => {
    const m = M("the person is back in the table");
    await rowOf(p[9]).locator(LOC.tick[1]).check(); // P10, by name
    await L("bulkRemove").click();
    await L("removeOk").click(); // confirms
    await expect(L("row").filter({ hasText: p[9].name }), m).toHaveCount(0);
    await L("tileRemoved").click();
    await expect(page.getByText(p[9].name).first(), m).toBeVisible();
    await expect(page.getByText("Ilse Marvent").first(), m).toBeVisible();
    await expect(L("daysLeft").first(), m).toBeVisible();
    await expect(L("restoreAll").first(), m).toBeVisible();
    await L("restore").first().click();
    await page.keyboard.press("Escape");
    await expect(L("row").filter({ hasText: p[9].name }), m).toHaveCount(1);
    await expect(L("tileRemoved"), m).toContainText("None yet");
    // data home: ui.people, field removed, no longer holds P10 (the page's store writes a moment after the change: read until it has)
    await expect
      .poll(
        async () => {
          const ui = await stored("ui.people");
          return JSON.stringify(ui?.d?.removed ?? ui?.removed ?? {});
        },
        { message: m }
      )
      .not.toContain(p[9].id);
  });

  await step("J20#11", async () => {
    const m = M("a CSV file of the view");
    await L("filterMenu").click();
    await L("filterAdd").click();
    await L("filterCol").selectOption("exp");
    await L("filterOp").selectOption("gte");
    await L("filterVal").fill("40");
    await L("filterVal").press("Tab");
    await expect(L("empty"), m).toBeVisible(); // this step is itself the empty state
    await expect(L("noMatch"), m).toBeVisible();
    await page.keyboard.press("Escape");
    await L("clearAll").first().click();
    await expect(L("row"), m).toHaveCount(10);
    await L("exportMenu").click();
    const [download] = await Promise.all([page.waitForEvent("download"), L("csvView").click()]);
    const lines = readFileSync(await download.path(), "utf8")
      .split(/\r?\n/)
      .filter(Boolean);
    expect(lines.length, m).toBe(11); // a header and 10 lines
  });
});
