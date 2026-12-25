/* J20 · Find anyone in the People database.
   Signed in: R1 (L3). Planted at the head: P01 to P10 (the ten invented people of sample/roster.json, in order) in the people document;
   N1 "Data engineer" (all ten) and N2 "Backend developer" at Brivane Group (P02, P05, P07); P02 Selected in N1 at 87; two duplicate pairs
   (P05 and P08, each with a CRM person who has the same e-mail); every experience under 30 years; no removed person. Everything is invented.
   Red first today: J20#1, "J20: expected: the filter opens" (no person is signed in; the People page draws no row of the planted people).

   Differences from the plan:
     J20#1  the six tiles are "people", "Sources", "Furthest step", "CRM", "duplicates", "Removed" (screen-people.ts:603 and the page); the quick filter reads "Need", not "Needs".
     J20#2  People has the quick filters CRM state, Skills, Location, Owner, Need (data-t-menu="qf:...") and no "Client" one: the row's second chip has no entry today.
     J20#4  the view tabs are All people, Consultants, On the bench, Free within 60 days, In a need, Not contacted: there is no "By need" tab.
     J20#7  the bulk bar draws Add to a need, Add to a sequence, Add to the CRM, Remove (screen-people.ts:585) and "Export CSV" (screen-table.ts:212).
     J20#3  the find box key "/" and the words "Find in every column" / "Field contains" are the plan's; the box is placed "Find a name, a title, a skill" (screen-people.ts).
   The "Experience" filter value of the plan is "at least 40"; the builder of screen-table.ts is used as the seed drive drive-need.mjs uses it.

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>|<token>", screen, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.ts";
import { readFileSync } from "node:fs";
import { dropFoundDocs } from "../lib/plant-j20.ts";

/*LOC-BEGIN*/
const LOC: { [name: string]: [string, string, string, string, boolean] } = {
  sideMenuPeople: ["css", '.side a[data-go="o01-people"]', "shell.ts:11|o01-people", "home", true],
  tilePeople: ["css", "[data-pp-total]", "screen-people.ts|data-pp-total", "people", true],
  tileDup: ["css", '[data-pp-open="dup"]', "screen-people.ts:603|data-pp-open", "people", true],
  tileRemoved: ["css", '[data-pp-open="removed"]', "screen-people.ts:603|data-pp-open", "people", true],
  tileFurthest: ["text", "Furthest step", "screen-people.ts:145|Furthest step", "people", true],
  restoreAll: ["text", "Restore all", "screen-people.ts:685|Restore all", "people-removed", true],
  daysLeft: ["text", "days left", "screen-people.ts:683|days left", "people-removed", true],
  noMatch: ["text", "No one matches", "screen-table.ts:256|No one matches", "people-filter", true],
  tileCrm: ["text", "Sources", "screen-people.ts:600|Sources", "people", true],
  row: ["css", ".pp [data-t-row]", "table/table.tsx|data-t-row", "people", true],
  rowName: ["css", ".ms-open", "people/cells.tsx|ms-open", "people", true],
  qfNeed: ["css", '[data-t-menu="qf:needs"]', "screen-table.ts:147|qf:", "people", true],
  qfClient: ["css", '[data-t-menu="qf:client"]', "screen-table.ts:147|qf:", "people", true],
  qValue: ["css", "[data-t-qv]", "screen-table.ts:137|data-t-qv", "people-filter", true],
  chip: ["css", "[data-t-fx]", "table/bar.tsx|data-t-fx", "people-filter", true],
  count: ["css", "[data-t-count]", "screen-table.ts:349|data-t-count", "people", true],
  clearAll: ["css", "[data-t-fclr]", "screen-table.ts:155|data-t-fclr", "people-filter", true],
  find: ["css", "[data-t-q]", "screen-table.ts:118|data-t-q", "people", true],
  findEvery: ["text", "Find in every column", "the plan: Find in every column", "people-find", true],
  fieldContains: ["text", "Field contains", "the plan: Field contains", "people-find", true],
  viewAll: ["css", '[data-t-view="all"]', "screen-people.ts:284|data-t-view", "people", true],
  viewByNeed: ["css", '[data-t-view="byneed"]', "the plan: By need", "people", true],
  panel: ["css", "aside.pp-side", "people/panel.tsx|pp-side", "people-panel", true],
  panelNeed: ["css", "[data-pp-need]", "people/panel.tsx|data-pp-need", "people-panel", true],
  panelFull: ["css", "aside.pp-side [data-pp-full]", "people/panel.tsx|data-pp-full", "people-panel", true],
  panelNext: ["css", 'aside.pp-side [data-ms-walk="1"]', "side.tsx|data-ms-walk", "people-panel", true],
  personPage: ["css", ".v-o01-person", "screen-person.ts|o01-person", "person", true],
  tick: ["css", 'input[type="checkbox"]', "table/table.tsx|getIsItemSelected", "people", true],
  bulkNeed: ["css", '[data-pp-bulk="need"]', "screen-people.ts:585|data-pp-bulk", "people-bulk", true],
  bulkSeq: ["css", '[data-pp-bulk="seq"]', "screen-people.ts:585|data-pp-bulk", "people-bulk", true],
  bulkCrm: ["css", '[data-pp-bulk="crm"]', "screen-people.ts:585|data-pp-bulk", "people-bulk", true],
  bulkRemove: ["css", '[data-pp-bulk="rm"]', "screen-people.ts:585|data-pp-bulk", "people-bulk", true],
  bulkCsv: ["css", '[data-pp-bulk="csv"]', "people/people.tsx|data-pp-bulk", "people-bulk", true],
  needCard: ["css", "[data-pp-to]", "screen-people.ts:284|data-pp-to", "people-sheet", true],
  statusSourced: ["css", '[data-pp-ast="0"]', "screen-people.ts:650|data-pp-ast", "people-sheet", true],
  addOk: ["css", "[data-pp-addok]", "screen-people.ts:651|data-pp-addok", "people-sheet", true],
  reasonPop: ["css", "[data-rs-pop]", "reason.ts|data-rs-pop", "people-sheet", true],
  reasonAll: ["css", "[data-rs-pop] [data-rs-all] input", "reason.ts|data-rs-all", "people-sheet", true],
  dupMerge: ["css", "[data-pp-merge]", "screen-people.ts:678|data-pp-merge", "people-dup", true],
  dupPickCrm: ["css", '[data-pp-pick][data-side="b"]', "screen-people.ts|data-pp-pick", "people-dup", true],
  dupSame: ["css", "[data-pp-merge]", "people/double.tsx|data-pp-merge", "people-dup", true],
  dupPair: ["text", "Pair 1 of 2", "screen-people.ts:670|Pair ", "people-dup", true],
  removeOk: [
    "css",
    '[role="alertdialog"] >> role=button[name="Remove"]',
    "people/windows.tsx|actionLabel",
    "people-sheet",
    true
  ],
  restore: ["css", "[data-pp-restore]", "screen-people.ts:683|data-pp-restore", "people-removed", true],
  filterMenu: ["css", '[data-t-menu="filter"]', "screen-table.ts:113|data-t-menu", "people", true],
  filterAdd: ["css", "[data-t-fadd]", "screen-table.ts:166|data-t-fadd", "people-filter", true],
  filterCol: ["css", '[data-t-fc="0"]', "screen-table.ts:155|data-t-fc", "people-filter", true],
  filterOp: ["css", '[data-t-fo="0"]', "screen-table.ts:163|data-t-fo", "people-filter", true],
  filterVal: ["css", '[data-t-fv="0"]', "screen-table.ts:158|data-t-fv", "people-filter", true],
  empty: ["css", "[data-t-none]", "table/table.tsx|data-t-none", "people", true],
  exportMenu: ["css", '[data-t-menu="export"]', "screen-table.ts:113|data-t-menu", "people", true],
  csvView: ["css", '[data-t-csv="view"]', "screen-table.ts:129|data-t-csv", "people-export", true]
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
  /* the people of a need are its added entries { id, s } (s: the step, 0 Sourced), as People and the person page store them (screen-need.ts addedOf) */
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
    } /* its criteria confirmed: a score shows (screen-people.ts msAll) */,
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
  // contact.workEmail: the mail the page sends to the doubles check (screen-people.ts dMails); a CRM person with the same mail is the person's one line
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
  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  // a new agency: the ten people of the sample are in its sample CRM on purpose, so they are no duplicates
  await page.goto("/app/ui/index.html?view=o01-people");
  await expect(page.locator("[data-t-row]"), M("the sample's ten people")).toHaveCount(10);
  await expect(page.locator("#view"), M("no duplicate in the sample")).toContainText("No duplicates");
  const head = await plantHead({ plant, ids });
  const L = k => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  const stored = async key => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  const p = head.people;
  const rowOf = person => L("row").filter({ hasText: person.name });
  // the needs a row shows: the first need's chip, and "+N" whose tip names the others ("Also in ...", screen-people.ts In needs)
  const needsOf = async person => {
    const c = rowOf(person).first();
    return (await c.count())
      ? c.evaluate(r =>
          [
            "innerText" in r ? r.innerText : "",
            ...[...r.querySelectorAll("[data-pp-nds]")].map(e => e.getAttribute("data-pp-nds"))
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
  let dupTileBefore: string | null = null;

  await page.goto("/app/ui/index.html");

  await step("J20#1", async () => {
    const m = M("the filter opens");
    await reachPeople(m); // side menu Sourcing > People
    await expect(L("row"), m).toHaveCount(10); // the tile "people" equals the table's rows (compare)
    await expect(L("tilePeople"), m).toBeVisible();
    // compare: the tile and the rows; the tile's number rolls up to its value (screen-people.ts rollNums), so it is read until it settles
    await expect(page.locator("[data-pp-total]"), m).toHaveText("10");
    for (const t of ["tileDup", "tileRemoved"]) await expect(L(t), m).toBeVisible();
    for (const t of ["tileCrm", "tileFurthest"]) await expect(L(t).first(), m).toBeVisible();
    await expect(L("qValue"), m).toHaveCount(0); // absent before the click
    await expect(L("qfNeed"), m).toContainText("Need"); // signed J20.1: the quick filter "Need" (screen-people.ts:422)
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
    // signed J20.4: the views bar as it is (screen-people.ts:224); no grouping per need
    for (const v of ["All people", "Consultants", "On the bench", "Free within 60 days", "In a need", "Not contacted"])
      await expect(page.locator("[data-t-view]").filter({ hasText: v }).first(), m + " (" + v + ")").toBeVisible();
    await expect(L("viewByNeed"), m).toHaveCount(0);
    await expect(L("row"), m).toHaveCount(10);
    await expect(L("viewAll"), m).toHaveAttribute("aria-checked", "true");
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
    await expect(L("bulkCrm"), m).toContainText("Add to the CRM"); // signed J20.7 (screen-people.ts:585)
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
    // the add asks why per person first, as every choice of a person does (the reason pop-up of J22.1, reason.ts): one reason for all, then Enter saves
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
    await expect(L("tileRemoved"), m).toContainText("none yet");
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
    await L("filterCol").click();
    await page.getByRole("option", { name: "Experience", exact: true }).click();
    await L("filterOp").click();
    await page.getByRole("option", { name: "at least", exact: true }).click();
    await L("filterVal").fill("40");
    await L("filterVal").press("Tab");
    await expect(L("empty"), m).toBeVisible(); // this step is itself the empty state
    await expect(L("empty"), m).toContainText(LOC.noMatch[1]);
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
