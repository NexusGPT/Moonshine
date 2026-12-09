/* J22: Give a reason with each Select and each Skip (docs/JOURNEYS.md; rows in docs/test-plan/tests-needs.md).
   Written before the parts it needs exist: today it is red at J22#1 ("J22: expected: a choice per person and the status kept").
   Invented data only: people from sample/roster.json (P01 to P10 in its order), clients from sample/invented-names.json.
   Sign-in (runner part L3) does not exist yet: as rule T4 says, the test opens the app as it is today.
   Locators come from the real screens (screen-need.js, screen-table.js, reason.js, need-doc.js) and journeys/seed-drives/drive-need-reasons.mjs. */

import { test, expect, step } from "../lib/journey.mjs";

/* L:start  locator table: name: [selector, view, source, flag, act]  (the probe reads it) */
const STAGES = ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]; // the six steps of the need's funnel, as the screens draw them (public/app/ui/screen-need.js line 76)
const V = "o01-need&tab=people";
const ROW0 = ".o01tb.ppl [data-t-row] >> nth=0";
const TICK0 = `.o01tb.ppl [data-t-row]:has(.o01stt:text-is("${STAGES[0]}")) [data-t-tick] >> nth=0`; // a Sourced row (the seed click test takes the same)
const TICK1 = `.o01tb.ppl [data-t-row]:has(.o01stt:text-is("${STAGES[0]}")) [data-t-tick] >> nth=1`;
const L = {
  needsList:    ['a.lnk[data-go="o01-needs"]', "o01-home", "screen.js:90"],
  needCard:     [".o01nc", "o01-needs", "drive-need.mjs:36"],
  row:          [".o01tb.ppl [data-t-row]", V, "drive-need.mjs:20"],
  tick:         ["[data-t-tick]", V, "drive-need.mjs:76"],
  markSelected: [`[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`, V, "screen-need.js:725", "after: a row is ticked", TICK0],
  bulkSkip:     ["[data-s-bskip]", V, "screen-need.js:725", "after: a row is ticked", TICK0],
  statusCell:   [".o01tb.ppl [data-t-row] .o01stt", V, "drive-need.mjs:21"],
  name:         [".o01tb.ppl [data-t-row] .who .t", V, "drive-need.mjs:62"],
  popup:        ["[data-rs-pop]", V, "reason.js:169", "after: Mark as selected is clicked on a ticked row", [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]],
  popupLayer:   [".o01ov.o01rs-ov", V, "reason.js:169; its darkening and blur on its ::backdrop, screen.css:1090", "after: Mark as selected is clicked on a ticked row", [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]],
  popupHead:    ["[data-rs-pop] .o01rs-dh b", V, "drive-need-reasons.mjs:141", "after: Mark as selected is clicked on a ticked row", [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]],
  popupLine:    ["[data-rs-pop] [data-rs-ln]", V, "drive-need-reasons.mjs:152", "after: Mark as selected is clicked on a ticked row", [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]],
  popupAll:     ["[data-rs-pop] [data-rs-all] input", V, "drive-need-reasons.mjs:153", "after: two rows are ticked", [TICK0, TICK1, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]],
  popupSave:    ["[data-rs-pop] [data-rs-ok]", V, "drive-need-reasons.mjs:154", "after: Mark as selected is clicked on a ticked row", [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]],
  popupIn:      ["[data-rs-pop] [data-rs-in]", V, "drive-need-reasons.mjs:143", "after: the status menu of a row, Selected", [`.o01tb.ppl [data-t-row]:has(.o01stt:text-is("${STAGES[0]}")) [data-t-menu^="st:"] >> nth=0`, `[data-t-cedit="status"][data-v="${STAGES[1]}"]`]],
  popupMenu:    ["[data-rs-menu] [data-rs-mi]", V, "drive-need-reasons.mjs:146", "after: a word is typed in the reason line"],
  popupToken:   ["[data-rs-pop] .o01rs-tk", V, "drive-need-reasons.mjs:147", "after: a criterion is picked in the reason line"],
  panel:        ["aside.o01pn.person", V, "drive-need.mjs:62", "after: a click on a person's name", ".o01tb.ppl [data-t-row] >> nth=2 >> .who .t"],
  panelLine:    ["aside.o01pn.person [data-s-rsline] [data-rs-line]", V, "drive-need-reasons.mjs:180", "after: key s in the panel", ".o01tb.ppl [data-t-row] >> nth=2 >> .who .t"],
  panelCrit:    ["aside.o01pn.person .o01cr[data-s-crow]", V, "drive-need-reasons.mjs:181", "after: a click on a person's name", ".o01tb.ppl [data-t-row] >> nth=2 >> .who .t"],
  panelSave:    ["[data-s-rssave]", V, "drive-need-reasons.mjs:180", "after: key s in the panel"],
  panelExpand:  ['aside.o01pn.person [data-go="o01-profile"]', V, "drive-need.mjs:65", "after: a click on a person's name", ".o01tb.ppl [data-t-row] >> nth=2 >> .who .t"],
  profSelect:   ["[data-pf-select]", "o01-profile&p=2", "drive-need-reasons.mjs:190"],
  profReason:   ["[data-pf-rs] [data-rs-in]", "o01-profile&p=2", "drive-need-reasons.mjs:190", "after: Select is clicked in the profile", "[data-pf-select]"],
  skipPill:     ["[data-s-pskip]", V, "screen-need.js:325", "after: a person is skipped"],
  suggestions:  ["[data-ned-sug]", V, "need-doc.js:698", "after: five choices exist (the block shows from five on)"],
  sugAccept:    ["[data-ned-sugok]", V, "drive-need-reasons.mjs:117", "after: five choices exist (the block shows from five on)"],
  sugRefuse:    ["[data-ned-sugno]", V, "drive-need-doc.mjs", "after: five choices exist (the block shows from five on)"],
  briefTab:     ['[data-s-tab="brief"]', V, "drive-need-6a.mjs"],
  funnelNum:    [".o01fc .num", V, "drive-need.mjs:107"],
};
/* L:end */
const sel = (k) => L[k][0];

// T14: an action waits inside an expect with the step's message, so a missing part shows that message, never a bare time-out.
const hit = async (loc, m, method, ...args) => { await (method === "setInputFiles" ? expect(loc, m).toBeAttached() : expect(loc, m).toBeVisible()); await loc[method](...args); };

const SCORES = [91, 87, 84, 80, 76, 71, 65, 65, 52, 47];

test("J22: Give a reason with each Select and each Skip", async ({ page, app, ids, plant }) => {
  const people = plant.roster().people; // P05 is the 5th of the roster, P10 the 10th
  const [p05, p06, p07, p08, p09, p10] = people.slice(4);
  const n1 = ids.next();
  const needUid = `need-${n1}`;
  await plant.doc("x.needs", [{ uid: needUid, need: "Data engineer", client: "Brivane Group", clientTeam: "Data platform", own: ["Ilse Marvent"], closes: "2027-03-31", state: "searching", mine: true, found: 10, added: people.map((p) => p.id), note: "invented record for journey J22",
    criteria: [{ name: "Data pipelines", weight: 50 }, { name: "Cloud platforms", weight: 30 }, { name: "Mentoring", weight: 20 }],
    people: people.map((p, i) => ({ id: p.id, name: p.name, score: SCORES[i], stage: i < 4 ? (i < 2 ? STAGES[1] : STAGES[2]) : STAGES[0], readings: { "Data pipelines": i % 2 ? "weak" : "good", "Cloud platforms": i === 8 ? "weak" : "good", "Mentoring": "good" } })) }]);
  await plant.data({ invented: true, people: people.map((p) => ({ id: p.id, name: p.name, headline: p.headline, email: p.email, stage: "Sourced" })) });
  const row = (p) => page.locator(sel("row")).filter({ hasText: p.name }).first();
  const popup = () => page.locator(sel("popup"));
  const panel = () => page.locator(sel("panel"));
  const choices = async () => (await plant.sql("select key, value from app_state where key like $1 order by key", [`choices.${needUid}.%`]));
  // status home (docs/DATA-MAP.md, rule T7): the people document `data`, the person's marks per need ("o01st"); never the table pipeline_entry
  const stepHome = async (p) => {
    const d = (await plant.sql("select value from app_state where key = 'data'"))[0]?.value;
    const find = (o) => { if (o && typeof o === "object") { if (o.id === p.id) return o; for (const v of Object.values(o)) { const r = find(v); if (r) return r; } } return null; };
    const person = find(d);
    return person ? Object.values(person.o01st ?? {}).filter(Number.isFinite) : [];
  };
  const card = () => page.locator(sel("needCard")).filter({ hasText: "Data engineer" }).first();
  const tick = (p, m) => hit(row(p).locator("[data-t-tick]"), m, "check");
  const openSkip = async (p, m) => { await tick(p, m); await hit(page.locator(sel("bulkSkip")), m, "click"); }; // signed J22.2: tick the row, then "Skip" in the bar (screen-need.js:725)
  let proposed = null;

  // runner part L3: signed in as the cast account R1. Not called before the part exists, so the journey's planned red-first step stays the first failure today;
  // the assertion that asks for the part is the first line of step 2.
  if (typeof app.signIn === "function") await app.signIn(page, "R1");

  await step("J22#1", async () => {
    const m = "J22: expected: a choice per person and the status kept";
    await page.goto("/app/ui/index.html");
    await hit(page.locator(sel("needsList")), m, "click");
    await expect(card(), m).toBeVisible(); // the planted need
    await hit(card(), m, "click");
    await page.getByRole("tab", { name: /^People/ }).click(); // the step's screen is the People tab; the need opens on its Brief (screen-need.js:1208)
    await expect(row(p05), m).toBeVisible();
    expect((await choices()).length, m + " (no choice before)").toBe(0);
    for (const p of [p05, p06]) await tick(p, m);
    await hit(page.locator(sel("markSelected")), m, "click"); // "Mark as selected" in the bar of the ticked
    await expect(popup(), m).toBeVisible();
    const layer = await page.locator(sel("popupLayer")).evaluate((e) => { const c = getComputedStyle(e, "::backdrop"); return { blur: c.backdropFilter || c.webkitBackdropFilter, bg: c.backgroundColor }; });
    expect(layer.blur, m + " (the page behind is blurred)").toMatch(/blur/);
    expect(layer.bg, m + " (and darkened)").toMatch(/rgba/);
    await expect(popup(), m).toContainText(p05.name);
    await expect(popup(), m).toContainText(p06.name);
    const save = page.locator(sel("popupSave"));
    await expect(save, m + " (Save is off until each line has a reason)").toBeDisabled();
    await hit(page.locator(sel("popupAll")), m, "fill", "Strong pipeline work"); // "Same reason for all"
    await expect(save, m).toBeEnabled();
    await save.click();
    for (const p of [p05, p06]) await expect(row(p).locator(".o01stt"), m).toHaveText(STAGES[1]);
    await hit(row(p05).locator(".who .t"), m, "click");
    await expect(panel(), m + " (compare: the side panel says Selected too)").toContainText(STAGES[1]);
    await page.reload();
    for (const p of [p05, p06]) await expect(row(p).locator(".o01stt"), m).toHaveText(STAGES[1]); // the reload check
    const found = await choices();
    expect(found.length, m + " (two choices stored)").toBe(2);
    expect(JSON.stringify(found.map((c) => c.value)), m).toContain("Strong pipeline work");
    for (const p of [p05, p06]) expect(await stepHome(p), m + " (status home: the people document holds the person at " + STAGES[1] + ", step 1)").toContain(1);
  });

  await step("J22#2", async () => {
    expect(typeof app.signIn, "J22#2: needs the runner part L3: a page signed in as a cast account (app.signIn(page, account))").toBe("function");
    const m = "J22: expected: a choice per person";
    expect((await choices()).length, m + " (2 choices before)").toBe(2);
    await openSkip(p10, m);
    await expect(popup(), m).toContainText(p10.name);
    await hit(page.locator(sel("popupAll")), m, "fill", "Too junior for the team");
    await hit(page.locator(sel("popupSave")), m, "click");
    await expect(row(p10).locator(sel("skipPill")), m).toBeVisible();
    await expect(row(p10), m).toContainText(/skipped/i);
    const found = await choices();
    expect(found.length, m + " (a third choice)").toBe(3);
    expect(JSON.stringify(found.map((c) => c.value)), m).toContain("Too junior for the team");
  });

  await step("J22#3", async () => {
    const m = "J22: expected: the reason names criteria good or weak, and own words";
    await openSkip(p09, m);
    await hit(page.locator(sel("popupAll")), m, "fill", "Wants remote only");
    await expect(page.locator(sel("popupMenu")), m + " (the criteria of the need, good or weak for P09)").not.toHaveCount(0);
    await expect(page.locator("[data-rs-menu]"), m).toContainText("Cloud platforms");
    await expect(page.locator("[data-rs-menu]"), m).toContainText(/New criterion/);
    await expect(page.locator(".o01ov [data-ai-badge], .o01ov .ai-note").or(page.getByText("Sample answer: no AI is connected")).first(), m + " (the sample-answer line)").toBeVisible();
    await hit(page.locator(sel("popupMenu")).filter({ hasText: "Cloud platforms" }), m, "click");
    await expect(page.locator(sel("popupToken")), m).toContainText("Cloud platforms");
    await hit(page.locator(sel("popupSave")), m, "click");
    const mine = (await choices()).map((c) => JSON.stringify(c.value)).find((t) => t.includes("Wants remote only"));
    expect(mine, m + " (the skip of P09 is stored with the own words)").toBeTruthy();
    expect(mine, m).toContain("Cloud platforms");
    expect(mine.toLowerCase(), m).toContain("weak");
  });

  await step("J22#4", async () => {
    const m = "J22: expected: the choice saved and the next person open";
    const before = (await choices()).length;
    await hit(row(p07).locator(".who .t"), m, "click");
    await expect(panel(), m).toContainText(p07.name);
    await page.keyboard.press("s");
    await expect(page.locator(sel("panelLine")), m + " (the buttons become one reason line)").toBeVisible();
    await hit(page.locator(sel("panelCrit")).filter({ hasText: "Data pipelines" }), m, "click");
    await expect(page.locator("aside.o01pn .o01rs-tk"), m).toContainText("Data pipelines");
    await page.keyboard.press("Enter");
    await expect(panel(), m + " (the next person opens)").toContainText(p08.name);
    const found = await choices();
    expect(found.length, m + " (one more choice)").toBe(before + 1);
    expect(JSON.stringify(found.map((c) => c.value)), m).toContain("Data pipelines");
  });

  await step("J22#5", async () => {
    const m = "J22: expected: a choice saved";
    const before = (await choices()).length;
    await hit(page.locator(sel("panelExpand")), m, "click");
    await expect(page.locator(".o01pf-who h1"), m + " (Person in a need)").toContainText(p08.name);
    await page.keyboard.press("x"); // Skip under the buttons of the head: the same reason line
    await expect(page.locator("[data-pf-rs] [data-rs-in]"), m).toBeVisible();
    await hit(page.locator("[data-pf-rs] [data-rs-in]"), m, "fill", "Salary above the range");
    await page.keyboard.press("Enter");
    await expect(page.locator(".o01pf-who"), m).toContainText(/skipped/i);
    const found = await choices();
    expect(found.length, m + " (one more choice)").toBe(before + 1);
    expect(JSON.stringify(found.map((c) => c.value)), m).toContain("Salary above the range");
  });

  await step("J22#6", async () => {
    const m = "J22: expected: the change in the criteria (only on Accept)";
    expect((await choices()).length, m + " (the choices of J22#1 to J22#5: 6)").toBe(6);
    await page.keyboard.press("Escape");
    await hit(page.locator('a:not(.ni)[data-go="o01-need"]:visible').first(), m, "click"); // back to the Need page
    await hit(page.locator(sel("briefTab")), m, "click"); // signed J22.6: the Brief tab shows "From your choices" once five choices exist (need-doc.js:698)
    await expect(page.locator(sel("suggestions")), m).toContainText("From your choices");
    const changes = page.locator(".ned-sug-l");
    await expect(changes, m + " (three kinds: a weight, a criterion's text, a new criterion)").toHaveCount(3);
    await expect(page.locator(sel("sugAccept")), m).toHaveCount(3);
    await expect(page.locator(sel("sugRefuse")), m).toHaveCount(3);
    const weight = changes.filter({ hasText: /weight/i }).first();
    await expect(weight, m).toBeVisible();
    proposed = (await weight.innerText()).match(/(\d+)/g)?.pop();
    const refused = changes.filter({ hasText: /new criterion/i }).first();
    await hit(refused.locator("[data-ned-sugno]"), m, "click");
    await hit(weight.locator("[data-ned-sugok]"), m, "click");
    await expect(page.getByText(new RegExp(`${proposed}`)).first(), m).toBeVisible();
    await page.reload();
    await expect(page.getByText(new RegExp(`${proposed}`)).first(), m).toBeVisible(); // the reload check
    const stored = (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value;
    const mine = (Array.isArray(stored) ? stored : stored.d).find((n) => n.uid === needUid);
    expect(JSON.stringify(mine.criteria), m + " (x.needs holds the accepted weight)").toContain(String(proposed));
    expect(JSON.stringify(mine.criteria), m + " (the refused change is not applied)").not.toMatch(/new criterion/i);
  });
});
