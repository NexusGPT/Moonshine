/* J24 · Find anyone of the CRM on the People page (docs/JOURNEYS.md J24.1 to J24.6; rows: docs/test-plan/tests-criteria-people.md).
   Signed in: R1 (L3). Planted at the head: crm_person rows "Yara Pellinor" (consultant, on the bench), "Tomas Grenwald" (consultant, free in 30 days)
   and P01 (the first invented person of sample/roster.json) with the same e-mail as in the people document; crm_positioning and crm_action for Yara
   ("Interview with Brivane Group"); one crm_sync_run row that ended today at 08:00; N1 "Data engineer". Everything is invented.
   Red first today: J24#1, "J24: expected: the find box narrows the table" (no person is signed in; the People page draws no planted CRM person).

   Differences from the plan (findings, listed in HANDOFF.md):
     J24#1  the entry "side bar > People" is the side menu entry People (shell.js, data-go="o01-people"). The tiles are "people in Moonshine", "Sources", "Furthest step", a CRM tile with its "Sync now" button.
     J24#3  the views are All people, Consultants, On the bench, Free within 60 days, In a need, Not contacted (screen-people.js:224); the plan also names "Free within 60 days (from the connector)".
     J24#4  "Open in the CRM" is the plan's word; the panel's own wording is read from the screen at the probe.
     J24#6  the plan names the CRM tile's "Sync now"; the screen has the icon button data-pp-sync with the tip "Sync now" (screen-people.js).

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>|<token>", screen, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.mjs";
import { crmWord } from "../../scripts/cut/words.mjs";

const CRM_WORD = () => crmWord(process.cwd()); // the CRM product's word, found at run time as scripts/cut/words.mjs does; never written here

/*LOC-BEGIN*/
const LOC = {
  sideMenuPeople: ["css", '.side a[data-go="o01-people"]', "shell.js:11|o01-people", "home", true],
  row: ["css", ".o01pp-page .o01tb.ppl [data-t-row]", "screen-people.js:270|o01pp-page", "people", true],
  rowName: ["css", ".who .t", "journeys/seed-drives/drive-people.mjs:47|.who .t", "people", true],
  find: ["css", "[data-t-q]", "screen-table.js:118|data-t-q", "people", true],
  count: ["css", "[data-t-count]", "screen-table.js:349|data-t-count", "people", true],
  match: ["css", "[data-t-row] mark", "screen-table.js:107|mark", "people", true],
  tileSources: ["text", "Sources", "screen-people.js:600|Sources", "people", true],
  sync: ["css", "[data-pp-sync]", "screen-people.js:356|data-pp-sync", "people", true],
  syncLine: ["css", "[data-pp-total]", "screen-people.js:284|data-pp-total", "people", true],
  viewAll: ["css", '[data-t-view="all"]', "screen-people.js:284|data-t-view", "people", true],
  viewConsultants: ["css", '[data-t-view="consultants"]', "screen-people.js:284|data-t-view", "people", true],
  viewBench: ["css", '[data-t-view="bench"]', "screen-people.js:284|data-t-view", "people", true],
  viewFree: ["css", '[data-t-view="free60"]', "screen-people.js:284|data-t-view", "people", true],
  viewInNeed: ["css", '[data-t-view="inneed"]', "screen-people.js:284|data-t-view", "people", true],
  viewNotContacted: ["css", '[data-t-view="notcontacted"]', "screen-people.js:284|data-t-view", "people", true],
  chip: ["css", ".o01nt-fc", "screen-table.js:228|o01nt-fc", "people", true],
  panel: ["css", "aside.o01pp-pn", "screen-people.js:533|o01pp-pn", "people-panel", true],
  addToNeed: ["css", "aside.o01pp-pn [data-pp-addone]", "screen-people.js:538|data-pp-addone", "people-panel", true],
  openInCrm: ["text", "Open in the CRM", "screen-person.js:484|Open in the CRM", "person", true], // today on the full page of the person (screen-person.js), not in the panel
  panelNeed: ["css", ".o01pp-pnn", "screen-people.js:537|o01pp-pnn", "people-panel", true],
  needCard: ["css", "[data-pp-to]", "screen-people.js:284|data-pp-to", "people-sheet", true],
  statusSourced: ["css", '[data-pp-ast="0"]', "screen-people.js:650|data-pp-ast", "people-sheet", true],
  addOk: ["css", "[data-pp-addok]", "screen-people.js:651|data-pp-addok", "people-sheet", true],
};
/*LOC-END*/

const M = (t) => `J24: expected: ${t}`;
const todayAt = (h) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d; };

async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next(), yara = ids.next(), tomas = ids.next(), mira = ids.next(), pos = ids.next(), act = ids.next(), run = ids.next();
  const crit = (id, name, w) => ({ id, name, must: false, w, def: `${name} (invented definition)`, assess: [`Read ${name} (invented rule)`], keys: [] });
  await plant.doc("x.needs", [{ id: n1, need: "Data engineer", client: "Brivane Group", clientTeam: "Data platform", invented: true, crit: [crit("c1", "Python", 100)] }]);
  await plant.data({ invented: true, people: people.map((p) => ({ id: p.id, name: p.name, headline: p.headline, email: p.email, stage: "Sourced" })) });
  const today = new Date().toISOString().slice(0, 10), in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const person = (n, kind, first, last, title, email, availability) => ({ id: `${kind}:${n}`, kind, crm_id: String(n), first_name: first, last_name: last, title, emails: [email],
    availability, real_availability: availability, state: 1, name_search: `${first} ${last}`.toLowerCase() });
  await plant.rows("crm_person", [
    person(yara, "resource", "Yara", "Pellinor", "Consultant", "yara.pellinor@example.test", today),
    person(tomas, "resource", "Tomas", "Grenwald", "Consultant", "tomas.grenwald@example.test", in30),
    person(mira, "candidate", people[0].firstName, people[0].lastName, people[0].headline, people[0].email, null),
  ]);
  await plant.rows("crm_positioning", [{ crm_id: String(pos), person_id: `resource:${yara}`, opportunity_id: String(ids.next()), state: 1, comments: "Interview with Brivane Group" }]);
  await plant.rows("crm_action", [{ crm_id: String(act), type_of: 1, about_kind: "resource", about_id: `resource:${yara}`, body: "Interview with Brivane Group", action_date: new Date() }]);
  await plant.rows("crm_sync_run", [{ id: `run-${run}`, kind: "nightly", started_by: "journey-plant", started_at: todayAt(7), ended_at: todayAt(8), state: "done", progress: { crm_person: { total: 3, read: 3, written: 3, failed: 0 } } }]);
  return { n1, people, yara, tomas, mira, run };
}

test("J24: Find anyone of the CRM on the People page", async ({ page, app, ids, plant }) => {
  const head = await plantHead({ plant, ids });
  const L = (k) => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  const stored = async (key) => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  const rowOf = (name) => L("row").filter({ hasText: name });
  const YARA = "Yara Pellinor", TOMAS = "Tomas Grenwald", MIRA = head.people[0].name;

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J24#1", async () => {
    const m = M("the find box narrows the table");
    await expect(L("sideMenuPeople"), m).toBeVisible();
    await L("sideMenuPeople").click();
    await expect(rowOf(YARA), m).toBeVisible(); // every person of the CRM copy and of the searches
    await expect(rowOf(TOMAS), m).toBeVisible();
    await expect(L("tileSources"), m).toBeVisible();
    await expect(page.locator("#view"), m).toContainText("08:00"); // the tile's time of the last copy (compare with the planted run)
    await expect(rowOf(MIRA), m).toHaveCount(1); // Mira Talvesk listed once (M38)
    const before = await L("row").count();
    await L("find").fill("Pell");
    await expect(L("row"), m).toHaveCount(1);
    expect(before, m).toBeGreaterThan(1);
    await expect(rowOf(YARA), m).toBeVisible();
  });

  await step("J24#2", async () => {
    const m = M("the matching lines");
    await L("find").fill("Pellinor");
    await expect(rowOf(YARA), m).toBeVisible();
    await expect(L("row"), m).toHaveCount(1);
    await expect(L("count"), m).toHaveText("1");
    await expect(L("match").first(), m).toContainText(/pellinor/i); // the matched letters marked
    await L("find").fill("");
  });

  await step("J24#3", async () => {
    const m = M("the view and filters kept for the person");
    for (const v of ["viewAll", "viewConsultants", "viewBench", "viewFree", "viewInNeed", "viewNotContacted"]) await expect(L(v), m).toBeVisible();
    await expect(rowOf(TOMAS), m).toBeVisible();
    await L("viewBench").click();
    await expect(L("viewBench"), m).toHaveClass(/on/);
    await expect(rowOf(YARA), m).toBeVisible();
    await expect(rowOf(TOMAS), m).toHaveCount(0);
    await expect(L("chip").first(), m).toBeVisible(); // the filters shown, removable
    await page.reload();
    await L("sideMenuPeople").click();
    await expect(L("viewBench"), m).toHaveClass(/on/); // kept for the person
    await expect(rowOf(TOMAS), m).toHaveCount(0);
    const ui = await stored("ui.people"); // data home: ui.people, the view "bench"
    expect(JSON.stringify(ui), m).toContain("bench");
  });

  await step("J24#4", async () => {
    const m = M("the need picker");
    await expect(L("panel"), m).toHaveCount(0);
    await rowOf(YARA).locator(LOC.rowName[1]).first().click();
    await expect(L("panel"), m).toContainText(YARA);
    await expect(L("panel"), m).toContainText("Interview with Brivane Group"); // the CRM history
    await expect(L("addToNeed"), m).toBeVisible();
    await expect(L("panel"), m).not.toContainText("Open in the CRM"); // signed J24.4: "Open in the CRM" is on the person's full page (screen-person.js:484)
    expect(await L("panel").innerText(), m).not.toMatch(new RegExp(CRM_WORD(), "i")); // never the product's name
    await expect(L("needCard"), m).toHaveCount(0);
    await L("addToNeed").click();
    await expect(L("needCard").first(), m).toBeVisible();
  });

  await step("J24#5", async () => {
    const m = M("the person joins the need at the step Sourced");
    await expect(L("panelNeed").filter({ hasText: "Data engineer" }), m).toHaveCount(0); // absent before
    await L("needCard").filter({ hasText: "Data engineer" }).click();
    await L("statusSourced").click();
    await L("addOk").click();
    await expect(L("panelNeed").filter({ hasText: "Data engineer" }), m).toContainText("Sourced");
    await page.reload();
    await L("sideMenuPeople").click();
    await rowOf(YARA).locator(LOC.rowName[1]).first().click();
    await expect(L("panelNeed").filter({ hasText: "Data engineer" }), m).toContainText("Sourced");
    const data = await stored("data"); // status home: the people document, the person's stage in N1
    expect(JSON.stringify(data), m).toContain(YARA);
    expect(JSON.stringify(data), m).toContain(String(head.n1));
  });

  await step("J24#6", async () => {
    const m = M("the time of the last copy changes");
    await page.keyboard.press("Escape");
    const [{ n: before }] = await plant.sql("select count(*)::int as n from crm_sync_run");
    const lineBefore = (await page.locator("#view").innerText()).match(/\b\d{2}:\d{2}\b/g) ?? [];
    await expect(L("sync").first(), m + " (the icon button whose tip is \"Sync now\")").toHaveAttribute("data-tip", "Sync now"); // signed J24.6
    await L("sync").first().click();
    await expect(L("syncLine"), m).toBeVisible(); // a progress line
    await L("find").fill("Pell"); // typing still narrows during the copy
    await expect(L("row"), m).toHaveCount(1);
    await L("find").fill("");
    await expect.poll(async () => (await plant.sql("select count(*)::int as n from crm_sync_run"))[0].n, { message: m, timeout: 60000 }).toBe(before + 1);
    await expect.poll(async () => (await plant.sql("select state from crm_sync_run order by started_at desc limit 1"))[0].state, { message: m, timeout: 60000 }).toBe("done");
    const [last] = await plant.sql("select started_by, ended_at, progress from crm_sync_run order by started_at desc limit 1");
    expect(last.started_by, m).toBe("R1"); // started by R1
    expect(last.ended_at, m).not.toBeNull();
    expect(Object.keys(last.progress ?? {}).length, m).toBeGreaterThan(0); // per-object counts
    const shown = (await page.locator("#view").innerText()).match(/\b\d{2}:\d{2}\b/g) ?? [];
    expect(shown.join(","), m).not.toBe(lineBefore.join(",")); // the tile's time is later than 08:00
  });
});
