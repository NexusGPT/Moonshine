/* J24 · Find anyone of the CRM on the People page (docs/JOURNEYS.md J24.1 to J24.6; rows: docs/test-plan/tests-criteria-people.md).
   Signed in: R1 (L3). Planted at the head: crm_person rows "Yara Pellinor" (consultant, on the bench), "Tomas Grenwald" (consultant, free in 30 days)
   and P01 (the first invented person of sample/roster.json) with the same e-mail as in the people document; crm_positioning and crm_action for Yara
   ("Interview with Brivane Group"); one crm_sync_run row that ended yesterday at 08:00 (05:00 when the test runs between 07:00 and 09:00); N1 "Data engineer". Everything is invented.
   Red first today: J24#1, "J24: expected: the find box narrows the table" (no person is signed in; the People page draws no planted CRM person).

   Differences from the plan (findings, listed in HANDOFF.md):
     J24#1  the entry "side bar > People" is the side menu entry People (shell.ts, data-go="o01-people"). The tiles are "people", "Sources", "Furthest step", a CRM tile with its "Copy now" button.
     J24#3  the views are All people, Consultants, On the bench, Free within 60 days, In a need, Not contacted (screen-people.ts:224); the plan also names "Free within 60 days (from the connector)".
     J24#4  "Open in the CRM" is the plan's word; the panel's own wording is read from the screen at the probe.
     J24#6  the plan names the CRM tile's "Sync now"; the screen has an icon button with the tip "Copy now" (people/people.tsx).

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>|<token>", screen, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.ts";
import { crmWord } from "../lib/crm-word.ts";
import { CAST } from "../lib/signin.ts";

const CRM_WORD = () => crmWord(process.cwd()); // the CRM product's word, found at run time (journeys/lib/crm-word.ts); never written here

/*LOC-BEGIN*/
const LOC: { [name: string]: [string, string, string, string, boolean] } = {
  sideMenuPeople: ["css", '.side a[data-go="o01-people"]', "shell.ts:11|o01-people", "home", true],
  row: ["css", ".pp [data-t-row]", "table/table.tsx|data-t-row", "people", true],
  rowName: ["css", ".ms-open", "people/cells.tsx|ms-open", "people", true],
  find: ["css", "[data-t-q]", "screen-table.ts:118|data-t-q", "people", true],
  count: ["css", "[data-t-count]", "screen-table.ts:349|data-t-count", "people", true],
  match: ["css", "[data-t-row] mark", "screen-table.ts:107|mark", "people", true],
  tileSources: ["text", "Sources", "screen-people.ts:612|Sources", "people", true],
  sourcesLine: ["css", "[data-pp-sources]", "people/people.tsx|data-pp-sources", "people", true], // the sources, beside the count
  copyTime: ["css", "[data-pp-copy] small[data-tip]", "screen-people.ts:373|data-pp-copy", "people", true], // the copy tile; its tip names the time of the last copy
  sync: ["css", "[data-pp-sync]", "people/people.tsx|data-pp-sync", "people", true],
  syncLine: ["css", "[data-pp-total]", "screen-people.ts:284|data-pp-total", "people", true],
  viewAll: ["css", '[data-t-view="all"]', "screen-people.ts:284|data-t-view", "people", true],
  viewConsultants: ["css", '[data-t-view="consultants"]', "screen-people.ts:284|data-t-view", "people", true],
  viewBench: ["css", '[data-t-view="bench"]', "screen-people.ts:284|data-t-view", "people", true],
  viewFree: ["css", '[data-t-view="free60"]', "screen-people.ts:284|data-t-view", "people", true],
  viewInNeed: ["css", '[data-t-view="inneed"]', "screen-people.ts:284|data-t-view", "people", true],
  viewNotContacted: ["css", '[data-t-view="notcontacted"]', "screen-people.ts:284|data-t-view", "people", true],
  quickFilter: ["css", '[data-t-menu^="qf:"]', "table/bar.tsx|qf:", "people", true],
  quickValue: ["css", "[data-t-qv]", "screen-table.ts:137|data-t-qv", "people", true],
  reasonIn: ["css", "[data-rs-pop] [data-rs-in]", "reason.ts:130|data-rs-in", "people-sheet", true],
  chip: ["css", "[data-t-fx]", "table/bar.tsx|data-t-fx", "people", true],
  panel: ["css", "aside.pp-side", "people/panel.tsx|pp-side", "people-panel", true],
  addToNeed: ["css", "aside.pp-side [data-pp-addone]", "screen-people.ts:538|data-pp-addone", "people-panel", true],
  openInCrm: ["text", "Open in the CRM", "screen-person.ts:484|Open in the CRM", "person", true], // today on the full page of the person (screen-person.ts), not in the panel
  panelNeed: ["css", "[data-pp-need]", "people/panel.tsx|data-pp-need", "people-panel", true],
  needCard: ["css", "[data-pp-to]", "screen-people.ts:284|data-pp-to", "people-sheet", true],
  statusSourced: ["css", '[data-pp-ast="0"]', "screen-people.ts:650|data-pp-ast", "people-sheet", true],
  addOk: ["css", "[data-pp-addok]", "screen-people.ts:651|data-pp-addok", "people-sheet", true]
};
/*LOC-END*/

const M = t => `J24: expected: ${t}`;
/* The earlier copy ended yesterday: a time of today can lie after the test's own copy when the test runs early in the day.
   Its hour differs from the hour the test runs in, so the tile's time changes with the new copy. */
const PLANT_H = [7, 8].includes(new Date().getHours()) ? 5 : 8;
const PLANT_HM = `${String(PLANT_H).padStart(2, "0")}:00`;
const yesterdayAt = h => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(h, 0, 0, 0);
  return d;
};

async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next(),
    yara = ids.next(),
    tomas = ids.next(),
    mira = ids.next(),
    pos = ids.next(),
    act = ids.next(),
    run = ids.next();
  const crit = (id, name, w) => ({
    id,
    name,
    must: false,
    w,
    def: `${name} (invented definition)`,
    assess: [`Read ${name} (invented rule)`],
    keys: []
  });
  await plant.doc(
    "x.needs",
    await plant.criteria([
      {
        id: ids.next(),
        need: "Site buyer",
        client: "Brivane Group",
        clientTeam: "Purchasing",
        invented: true,
        crit: [crit("c1", "Negotiation", 100)]
      },
      {
        id: n1,
        need: "Data engineer",
        client: "Brivane Group",
        clientTeam: "Data platform",
        invented: true,
        crit: [crit("c1", "Python", 100)]
      }
    ])
  );
  await plant.data({
    invented: true,
    people: people.map(p => ({ id: p.id, name: p.name, headline: p.headline, email: p.email, stage: "Sourced" }))
  });
  const today = new Date().toISOString().slice(0, 10),
    in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  // state of a consultant: 1 on the bench, 2 on a mission (RESOURCE_STATE of the CRM connector's codes)
  const person = (n, kind, first, last, title, email, availability, state = 1) => ({
    id: `${kind}:${n}`,
    kind,
    crm_id: String(n),
    first_name: first,
    last_name: last,
    title,
    emails: [email],
    availability,
    real_availability: availability,
    state,
    name_search: `${first} ${last}`.toLowerCase()
  });
  await plant.rows("crm_person", [
    person(yara, "resource", "Yara", "Pellinor", "Consultant", "yara.pellinor@example.test", today),
    person(tomas, "resource", "Tomas", "Grenwald", "Consultant", "tomas.grenwald@example.test", in30, 2),
    person(mira, "candidate", people[0].firstName, people[0].lastName, people[0].headline, people[0].email, null)
  ]);
  await plant.rows("crm_positioning", [
    {
      crm_id: String(pos),
      person_id: `resource:${yara}`,
      opportunity_id: String(ids.next()),
      state: 1,
      comments: "Interview with Brivane Group"
    }
  ]);
  // an action is about a person by its kind and its plain crm_id (server/app/crm-copy/read/person.ts:57)
  await plant.rows("crm_action", [
    {
      crm_id: String(act),
      type_of: 1,
      about_kind: "resource",
      about_id: String(yara),
      body: "Interview with Brivane Group",
      action_date: new Date()
    }
  ]);
  await plant.rows("crm_sync_run", [
    {
      id: `run-${run}`,
      kind: "nightly",
      started_by: "journey-plant",
      started_at: yesterdayAt(PLANT_H - 1),
      ended_at: yesterdayAt(PLANT_H),
      state: "done",
      progress: { connector: "sample", objects: { people: { read: 3, written: 3, failed: 0 } } } // a whole copy of the CRM in use
    }
  ]);
  return { n1, people, yara, tomas, mira, run };
}

test("J24: Find anyone of the CRM on the People page", async ({ page, app, ids, plant }) => {
  const head = await plantHead({ plant, ids });
  const L = k => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  const stored = async key => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  const rowOf = name => L("row").filter({ hasText: name });
  const YARA = "Yara Pellinor",
    TOMAS = "Tomas Grenwald",
    MIRA = head.people[0].name;

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J24#1", async () => {
    const m = M("the find box narrows the table");
    await expect(L("sideMenuPeople"), m).toBeVisible();
    await L("sideMenuPeople").click();
    await expect(rowOf(YARA), m).toBeVisible(); // every person of the CRM copy and of the searches
    await expect(rowOf(TOMAS), m).toBeVisible();
    await expect(L("tileSources").or(L("sourcesLine")).filter({ visible: true }).first(), m).toContainText(/CRM/); // the sources: the Sources tile, or its line on the count tile when the window is narrow
    await expect(L("copyTime"), m).toHaveAttribute("data-tip", new RegExp(PLANT_HM)); // the tile's time of the last copy (compare with the planted run)
    // P01 of the CRM copy has its own line, beside P01 of the searches (signed J24.1: every person of the CRM copy and of the searches; two records with one e-mail are merged on the duplicates tile, J20)
    await expect(L("row").and(page.locator(`[data-t-row="candidate:${head.mira}"]`)), m).toHaveCount(1);
    await expect(rowOf(MIRA).first(), m).toBeVisible();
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
    for (const v of ["viewAll", "viewConsultants", "viewBench", "viewFree", "viewInNeed", "viewNotContacted"])
      await expect(L(v), `${m} (${v})`).toBeVisible();
    await expect(rowOf(TOMAS), m).toBeVisible();
    await L("viewBench").click();
    await expect(L("viewBench"), m).toHaveAttribute("aria-checked", "true");
    await expect(rowOf(YARA), m).toBeVisible();
    await expect(rowOf(TOMAS), m).toHaveCount(0);
    // a quick filter: the filter set is shown as a chip and can be removed (a view sets no filter chip: screen-table.ts:228 draws S.f)
    await expect(L("chip"), m).toHaveCount(0);
    await L("quickFilter").first().click();
    await expect(L("quickValue").first(), m).toBeVisible();
    await L("quickValue").first().click();
    await page.keyboard.press("Escape");
    await expect(L("chip").first(), m).toBeVisible(); // the filters shown, removable
    await L("chip").first().getByRole("button").click();
    await expect(L("chip"), m).toHaveCount(0);
    // the page writes its documents 0.4 s after the last change (store.ts save): the reload waits for the stored view
    await expect
      .poll(
        async () =>
          JSON.stringify(
            (await plant.sql("select value from app_state where key like 'own/%/ui.table'"))[0]?.value ?? null
          ),
        { message: m }
      )
      .toMatch(/"view":"bench"/);
    await page.reload();
    await L("sideMenuPeople").click();
    await expect(L("viewBench"), m).toHaveAttribute("aria-checked", "true"); // kept for the person
    await expect(rowOf(TOMAS), m).toHaveCount(0);
    await expect.poll(async () => JSON.stringify(await stored("ui.people")), { message: m }).toContain("bench"); // data home: ui.people, the view "bench" (read until the page's write has landed)
  });

  await step("J24#4", async () => {
    const m = M("the need picker");
    await expect(L("panel"), m).toHaveCount(0);
    await rowOf(YARA).locator(LOC.rowName[1]).first().click();
    await expect(L("panel"), m).toContainText(YARA);
    await expect(L("panel"), m).toContainText("Interview with Brivane Group"); // the CRM history
    await expect(L("addToNeed").first(), m).toBeVisible(); // the panel has "Add to a need" in its body and in its footer
    await expect(L("panel"), m).not.toContainText("Open in the CRM"); // signed J24.4: "Open in the CRM" is on the person's full page (screen-person.ts:484)
    expect(await L("panel").innerText(), m).not.toMatch(new RegExp(CRM_WORD(), "i")); // never the product's name
    await expect(L("needCard"), m).toHaveCount(0);
    await L("addToNeed").first().click();
    await expect(L("needCard").first(), m).toBeVisible();
  });

  await step("J24#5", async () => {
    const m = M("the person joins the need at the step Sourced");
    await expect(L("panelNeed").filter({ hasText: "Data engineer" }), m).toHaveCount(0); // absent before
    await L("needCard").filter({ hasText: "Data engineer" }).click();
    await L("statusSourced").click();
    await L("addOk").click();
    // the add asks "Why Selected?" for a person with no saved yes on the need (screen-people.ts:906, reason.ts): a reason, then Save
    await expect(L("reasonIn").first(), m).toBeVisible();
    await L("reasonIn").first().fill("Knows the data platform (invented reason)");
    await L("reasonIn").first().press("Enter"); // Enter saves a valid reason (the Save button's key)
    await expect(page.locator("[data-rs-pop]"), m).toHaveCount(0);
    // the choice is kept with the criteria of the need it is about, not of the need opened last ("Site buyer", the first)
    const kept = async () =>
      JSON.stringify((await plant.sql("select value from app_state where key like '%choices.%'")).map(r => r.value));
    await expect.poll(kept, { message: m }).toContain('"name":"Python"');
    expect(await kept(), m).not.toContain("Negotiation");
    await expect(L("panelNeed").filter({ hasText: "Data engineer" }), m).toContainText("Sourced");
    await page.reload();
    await L("sideMenuPeople").click();
    await rowOf(YARA).locator(LOC.rowName[1]).first().click();
    await expect(L("panelNeed").filter({ hasText: "Data engineer" }), m).toContainText("Sourced");
    // status home: the people document, the person's stage in N1 (read until the page's write has landed)
    await expect.poll(async () => JSON.stringify(await stored("data")), { message: m }).toContain(YARA);
    await expect.poll(async () => JSON.stringify(await stored("data")), { message: m }).toContain(String(head.n1));
  });

  await step("J24#6", async () => {
    const m = M("the time of the last copy changes");
    await page.keyboard.press("Escape");
    const [{ n: before }] = await plant.sql("select count(*)::int as n from crm_sync_run");
    const lineBefore = (await page.locator("#view").innerText()).match(/\b\d{2}:\d{2}\b/g) ?? [];
    await expect(L("sync").first(), m + ' (the icon button whose tip is "Copy now")').toHaveAttribute(
      "data-tip",
      "Copy now"
    );
    await L("sync").first().click();
    await expect(L("syncLine"), m).toBeVisible(); // a progress line
    await L("find").fill("Pell"); // typing still narrows during the copy
    await expect(L("row"), m).toHaveCount(1);
    await L("find").fill("");
    await expect
      .poll(async () => (await plant.sql("select count(*)::int as n from crm_sync_run"))[0].n, {
        message: m,
        timeout: 60000
      })
      .toBe(before + 1);
    await expect
      .poll(async () => (await plant.sql("select state from crm_sync_run order by started_at desc limit 1"))[0].state, {
        message: m,
        timeout: 60000
      })
      .toBe("done");
    const [last] = await plant.sql(
      "select started_by, ended_at, progress from crm_sync_run order by started_at desc limit 1"
    );
    expect(["R1", CAST.R1.email], m).toContain(last.started_by); // started by R1: its id (the built-in copy) or its e-mail (the copy through a CRM connector, routes/v3/crm-sync.ts)
    expect(last.ended_at, m).not.toBeNull();
    expect(Object.keys(last.progress ?? {}).length, m).toBeGreaterThan(0); // per-object counts
    // the person waits: the page shows the end of the copy on its next read of the copy's status
    await expect
      .poll(async () => ((await page.locator("#view").innerText()).match(/\b\d{2}:\d{2}\b/g) ?? []).join(","), {
        message: m
      })
      .not.toBe(lineBefore.join(",")); // the tile's time is the new copy's
  });
});
