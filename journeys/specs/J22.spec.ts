/* J22: Give a reason with each Select and each Skip (docs/JOURNEYS.md; rows in docs/test-plan/tests-needs.md).
   Written before the parts it needs exist: today it is red at J22#1 ("J22: expected: a choice per person and the status kept").
   Invented data only: people from sample/roster.json (P01 to P10 in its order), clients from sample/invented-names.json.
   Sign-in (runner part L3) does not exist yet: as rule T4 says, the test opens the app as it is today.
   Locators come from the real screens (screen-need.ts, screen-table.ts, reason.ts, need-doc.ts) and journeys/seed-drives/drive-need-reasons.mjs. */

import { test, expect, step } from "../lib/journey.ts";

/* L:start  locator table: name: [selector, view, source, flag, act]  (the probe reads it) */
const STAGES = ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"]; // the six steps of the need's funnel, as the screens draw them (public/app/ui/screen-need.ts line 76)
const V = "o01-need&tab=people";
const ROW0 = '[data-tp="people"] [data-t-row] >> nth=0';
const TICK0 = `[data-tp="people"] [data-t-row]:has([data-t-menu^="st:"]:text-is("${STAGES[0]}")) input[type="checkbox"] >> nth=0`; // a Sourced row (the seed click test takes the same)
const TICK1 = `[data-tp="people"] [data-t-row]:has([data-t-menu^="st:"]:text-is("${STAGES[0]}")) input[type="checkbox"] >> nth=1`;
const L = {
  needsList: ['a.lnk[data-go="o01-needs"]', "o01-home", "screen.ts:90"],
  needCard: [".o01nl-card", "o01-needs", "drive-need.mjs:36"],
  row: ['[data-tp="people"] [data-t-row]', V, "drive-need.mjs:20"],
  tick: ['[data-tp="people"] [data-t-row] input[type="checkbox"]', V, "drive-need.mjs:76"],
  markSelected: [
    `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`,
    V,
    "screen-need.ts:725",
    "after: a row is ticked",
    TICK0
  ],
  bulkSkip: ["[data-s-bskip]", V, "screen-need.ts:725", "after: a row is ticked", TICK0],
  statusCell: ['[data-tp="people"] [data-t-row] [data-t-menu^="st:"]', V, "drive-need.mjs:21"],
  name: ['[data-tp="people"] [data-t-row] .ms-open', V, "drive-need.mjs:62"],
  popup: [
    "[data-rs-pop]",
    V,
    "reason.ts:169",
    "after: Mark as selected is clicked on a ticked row",
    [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]
  ],
  popupLayer: [
    ".o01ov.o01rs-ov",
    V,
    "reason.ts:169; its darkening and blur on its ::backdrop, screen.css:1090",
    "after: Mark as selected is clicked on a ticked row",
    [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]
  ],
  popupHead: [
    "[data-rs-pop] .o01rs-dh b",
    V,
    "drive-need-reasons.mjs:141",
    "after: Mark as selected is clicked on a ticked row",
    [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]
  ],
  popupLine: [
    "[data-rs-pop] [data-rs-ln]",
    V,
    "drive-need-reasons.mjs:152",
    "after: Mark as selected is clicked on a ticked row",
    [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]
  ],
  popupAll: [
    "[data-rs-pop] [data-rs-all] input",
    V,
    "drive-need-reasons.mjs:153",
    "after: two rows are ticked",
    [TICK0, TICK1, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]
  ],
  popupSave: [
    "[data-rs-pop] [data-rs-ok]",
    V,
    "drive-need-reasons.mjs:154",
    "after: Mark as selected is clicked on a ticked row",
    [TICK0, `[data-t-bedit="status"][data-v="${STAGES[1]}"][data-s-keep]`]
  ],
  popupIn: [
    "[data-rs-pop] [data-rs-in]",
    V,
    "drive-need-reasons.mjs:143",
    "after: the status menu of a row, Selected",
    [
      `[data-tp="people"] [data-t-row]:has([data-t-menu^="st:"]:text-is("${STAGES[0]}")) [data-t-menu^="st:"] >> nth=0`,
      `[data-t-cedit="status"][data-v="${STAGES[1]}"]`
    ]
  ],
  popupMenu: [
    "[data-rs-menu] [data-rs-mi]",
    V,
    "drive-need-reasons.mjs:146",
    "after: a word is typed in the reason line"
  ],
  popupToken: [
    "[data-rs-pop] .o01rs-tk",
    V,
    "drive-need-reasons.mjs:147",
    "after: a criterion is picked in the reason line"
  ],
  panel: [
    "aside.person",
    V,
    "drive-need.mjs:62",
    "after: a click on a person's name",
    '[data-tp="people"] [data-t-row] >> nth=2 >> .ms-open'
  ],
  panelLine: [
    "aside.person [data-s-rsline] [data-rs-line]",
    V,
    "drive-need-reasons.mjs:180",
    "after: key s in the panel",
    '[data-tp="people"] [data-t-row] >> nth=2 >> .ms-open'
  ],
  panelCrit: [
    "aside.person [data-s-crow]",
    V,
    "drive-need-reasons.mjs:181",
    "after: a click on a person's name",
    '[data-tp="people"] [data-t-row] >> nth=2 >> .ms-open'
  ],
  panelSave: ["[data-s-rssave]", V, "drive-need-reasons.mjs:180", "after: key s in the panel"],
  panelExpand: [
    'aside.person [data-go="o01-profile"]',
    V,
    "drive-need.mjs:65",
    "after: a click on a person's name",
    '[data-tp="people"] [data-t-row] >> nth=2 >> .ms-open'
  ],
  profSelect: ["[data-pf-select]", "o01-profile&p=2", "drive-need-reasons.mjs:190"],
  profReason: [
    "[data-pf-rs] [data-rs-in]",
    "o01-profile&p=2",
    "drive-need-reasons.mjs:190",
    "after: Select is clicked in the profile",
    "[data-pf-select]"
  ],
  skipPill: ["[data-s-pskip]", V, "screen-need.ts:325", "after: a person is skipped"],
  suggestions: ["[data-ned-sug]", V, "need-doc.ts:698", "after: five choices exist (the block shows from five on)"],
  sugAccept: [
    "[data-ned-sugok]",
    V,
    "drive-need-reasons.mjs:117",
    "after: five choices exist (the block shows from five on)"
  ],
  sugRefuse: ["[data-ned-sugno]", V, "drive-need-doc.mjs", "after: five choices exist (the block shows from five on)"],
  briefTab: ['[data-s-tab="brief"]', V, "drive-need-6a.mjs"],
  funnelNum: ["[data-s-step] .num", V, "drive-need.mjs:107"]
};
/* L:end */
const sel = k => L[k][0];

// T14: an action waits inside an expect with the step's message, so a missing part shows that message, never a bare time-out.
const hit = async (loc, m, method, ...args) => {
  await (method === "setInputFiles" ? expect(loc, m).toBeAttached() : expect(loc, m).toBeVisible());
  await loc[method](...args);
};

test("J22: Give a reason with each Select and each Skip", async ({ page, app, ids, plant }) => {
  const people = plant.roster().people; // P05 is the 5th of the roster, P10 the 10th
  const [p05, p06, p07, p08, p09, p10] = people.slice(4);
  const n1 = ids.next();
  const needUid = `need-${n1}`;
  /* the need as the page stores one: its people by id in "added", each with the step stored with the add (a.s: P01 and P02
     Selected, P03 and P04 Contacted, the others Sourced; screen-need.ts:410-412), its criteria where the page's writer keeps them */
  const crit = (id, name, w) => ({
    id,
    name,
    must: false,
    w,
    def: `${name} (invented definition)`
  });
  await plant.doc(
    "x.needs",
    await plant.criteria([
      {
        uid: needUid,
        need: "Data engineer",
        client: "Brivane Group",
        clientTeam: "Data platform",
        own: ["Ilse Marvent"],
        closes: "2027-03-31",
        state: "searching",
        mine: true,
        found: 10,
        note: "invented record for journey J22",
        added: people.map((p, i) => ({ id: p.id, s: i < 2 ? 1 : i < 4 ? 2 : 0 })),
        crit: [crit("c1", "Data pipelines", 50), crit("c2", "Cloud platforms", 30), crit("c3", "Mentoring", 20)],
        critOK: { at: "2026-12-01T09:00:00.000Z", by: "Ilse Marvent" }
      }
    ])
  ); // the criteria confirmed, as confirmCrit stores it (data.ts:465): the people are scored
  // what the AI found for P01 to P10 on the three criteria: the scores go down from P01 to P10
  const [Y, L, O, N] = ["met", "probable", "not_stated", "not_met"];
  const FOUND = [
    [Y, Y, Y],
    [Y, Y, L],
    [Y, L, L],
    [Y, L, O],
    [L, L, L],
    [L, L, N],
    [L, O, N],
    [L, N, N],
    [O, O, N],
    [N, N, N]
  ];
  await plant.data({
    invented: true,
    people: people.map((p, i) => ({
      id: p.id,
      name: p.name,
      headline: p.headline,
      email: p.email,
      evaluation: plant.found({ c1: FOUND[i][0], c2: FOUND[i][1], c3: FOUND[i][2] }),
      stage: "Sourced"
    }))
  });
  const row = p => page.locator(sel("row")).filter({ hasText: p.name }).first();
  const popup = () => page.locator(sel("popup"));
  const panel = () => page.locator(sel("panel"));
  /* the page keys a need by its id, else "<client>|<need>" (screen-need.ts:50, NKEY), and stores its choices under
     "choices.<that key, lower case, every other sign a dash>.<n>" (reason.ts:25-26 and :34) */
  const choiceKey = "Brivane Group|Data engineer".toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  // the choices stored for the need, one entry per choice: a document holds up to 50 of them, in the envelope { v, d: [...] }
  const choices = async () =>
    (
      await plant.sql("select key, value from app_state where key ~ $1 order by key", [
        `^choices\\.${choiceKey.replace(/[.]/g, "\\.")}\\.[0-9]+$`
      ])
    ).flatMap(r => (Array.isArray(r.value?.d) ? r.value.d : []).map(c => ({ key: r.key, value: c })));
  // waits until the database holds n choices: the page's store writes 0.4 s after the last change (store.ts:7)
  const stored = (n, msg) => expect.poll(async () => (await choices()).length, { message: msg }).toBe(n);
  // status home (docs/DATA-MAP.md, rule T7): the people document `data`, the person's marks per need ("o01st"); never the table pipeline_entry
  const stepHome = async p => {
    const d = (await plant.sql("select value from app_state where key = 'data'"))[0]?.value;
    const find = o => {
      if (o && typeof o === "object") {
        if (o.id === p.id) return o;
        for (const v of Object.values(o)) {
          const r = find(v);
          if (r) return r;
        }
      }
      return null;
    };
    const person = find(d);
    return person ? Object.values(person.o01st ?? {}).filter(Number.isFinite) : [];
  };
  const card = () => page.locator(sel("needCard")).filter({ hasText: "Data engineer" }).first();
  const tick = (p, m) => hit(row(p).locator('input[type="checkbox"]'), m, "check");
  /* "Mark as selected" keeps the ticks (data-s-keep, screen-table.ts:492) and a reload keeps them too (ui.table): the bar's "Clear"
     drops them first, so the skip is of this one person only */
  const untick = async m => {
    const clear = page.locator("[data-t-untick]");
    if (await clear.count()) await hit(clear.first(), m, "click");
    await expect(page.locator('[data-tp="people"] [data-t-row] input[type="checkbox"]:checked'), m).toHaveCount(0);
  };
  const openSkip = async (p, m) => {
    await untick(m);
    await tick(p, m);
    await hit(page.locator(sel("bulkSkip")), m, "click");
  }; // signed J22.2: tick the row, then "Skip" in the bar (screen-need.ts:725)
  let proposed: string | undefined;

  // runner part L3: signed in as the cast account R1. Not called before the part exists, so the journey's planned red-first step stays the first failure today;
  // the assertion that asks for the part is the first line of step 2.
  if (typeof app.signIn === "function") await app.signIn(page, "R1");

  await step("J22#1", async () => {
    const m = "J22: expected: a choice per person and the status kept";
    await page.goto("/app/ui/index.html");
    await hit(page.locator(sel("needsList")), m, "click");
    await expect(card(), m).toBeVisible(); // the planted need
    await hit(card(), m, "click");
    await page.getByRole("tab", { name: /^People/ }).click(); // the step's screen is the People tab; the need opens on its Brief (screen-need.ts:1208)
    await expect(row(p05), m).toBeVisible();
    await stored(0, m + " (no choice before)");
    for (const p of [p05, p06]) await tick(p, m);
    await hit(page.locator(sel("markSelected")), m, "click"); // "Mark as selected" in the bar of the ticked
    await expect(popup(), m).toBeVisible();
    const layer = await page.locator(sel("popupLayer")).evaluate(e => {
      const c = getComputedStyle(e, "::backdrop");
      return {
        blur: c.backdropFilter || ("webkitBackdropFilter" in c ? c.webkitBackdropFilter : undefined),
        bg: c.backgroundColor
      };
    });
    expect(layer.blur, m + " (the page behind is blurred)").toMatch(/blur/);
    expect(layer.bg, m + " (and darkened)").toMatch(/rgba/);
    await expect(popup(), m).toContainText(p05.name);
    await expect(popup(), m).toContainText(p06.name);
    const save = page.locator(sel("popupSave"));
    await expect(save, m + " (Save is off until each line has a reason)").toBeDisabled();
    await hit(page.locator(sel("popupAll")), m, "fill", "Strong pipeline work"); // "Same reason for all"
    await expect(save, m).toBeEnabled();
    // the typed words open the menu of criteria over Save (Escape there cancels the pop-up, reason.ts:182); Save's own key, Enter in the
    // reason line, saves (reason.ts:151)
    await page.keyboard.press("Enter");
    await expect(popup(), m + " (the pop-up closes on Save)").toHaveCount(0);
    await stored(2, m + " (two choices stored)");
    for (const p of [p05, p06]) await expect(row(p).locator('[data-t-menu^="st:"]'), m).toHaveText(STAGES[1]);
    await hit(row(p05).locator(".ms-open"), m, "click");
    await expect(panel(), m + " (compare: the side panel says Selected too)").toContainText(STAGES[1]);
    await page.reload();
    for (const p of [p05, p06]) await expect(row(p).locator('[data-t-menu^="st:"]'), m).toHaveText(STAGES[1]); // the reload check
    const found = await choices();
    expect(found.length, m + " (two choices stored)").toBe(2);
    expect(JSON.stringify(found.map(c => c.value)), m).toContain("Strong pipeline work");
    for (const p of [p05, p06])
      await expect
        .poll(() => stepHome(p), {
          message: m + " (status home: the people document holds the person at " + STAGES[1] + ", step 1)"
        })
        .toContain(1); // read until the page's write has landed
  });

  await step("J22#2", async () => {
    expect(
      typeof app.signIn,
      "J22#2: needs the runner part L3: a page signed in as a cast account (app.signIn(page, account))"
    ).toBe("function");
    const m = "J22: expected: a choice per person";
    expect((await choices()).length, m + " (2 choices before)").toBe(2);
    await openSkip(p10, m);
    await expect(popup(), m).toContainText(p10.name);
    // one person: the pop-up draws that person's line only ("Same reason for all" comes with two or more, reason.ts:171)
    await hit(page.locator(sel("popupIn")), m, "fill", "Too junior for the team");
    await expect(page.locator(sel("popupSave")), m).toBeEnabled();
    await page.keyboard.press("Enter"); // Save's key in the reason line (reason.ts:151); the menu of criteria covers the button
    await expect(popup(), m + " (the pop-up closes on Save)").toHaveCount(0);
    await expect(
      row(p10).locator('[data-t-menu^="st:"]'),
      m + " (the row's status reads Skipped; the pill data-s-pskip is the side panel's, screen-need.ts:326)"
    ).toContainText("Skipped");
    await expect(row(p10), m).toContainText(/skipped/i);
    await stored(3, m + " (a third choice)");
    const found = await choices();
    expect(found.length, m + " (a third choice)").toBe(3);
    expect(JSON.stringify(found.map(c => c.value)), m).toContain("Too junior for the team");
  });

  await step("J22#3", async () => {
    const m = "J22: expected: the reason names criteria good or weak, and own words";
    await openSkip(p09, m);
    // typing in the reason line offers the criteria of the need; a picked criterion becomes a token and empties the line (reason.ts:142-144),
    // so the own words are typed after the pick
    await hit(page.locator(sel("popupIn")), m, "fill", "Cloud");
    await expect(
      page.locator(sel("popupMenu")),
      m + " (the criteria of the need, good or weak for P09)"
    ).not.toHaveCount(0);
    await expect(page.locator("[data-rs-menu]"), m).toContainText("Cloud platforms");
    await expect(page.locator("[data-rs-menu]"), m).toContainText(/New criterion/);
    // the sample-answer line: the app's one copy is AiBadge.badge (ai-badge.ts:13, data-ai-sample), in the pop-up or its menu
    await expect(
      page.locator("[data-rs-pop] [data-ai-sample]").or(page.getByText("Sample answer: no AI is connected")).first(),
      m + " (the sample-answer line)"
    ).toBeVisible();
    await hit(page.locator(sel("popupMenu")).filter({ hasText: "Cloud platforms" }), m, "click");
    await expect(page.locator(sel("popupToken")), m).toContainText("Cloud platforms");
    await hit(page.locator(sel("popupIn")), m, "fill", "Wants remote only");
    await expect(page.locator(sel("popupSave")), m).toBeEnabled();
    await page.keyboard.press("Enter"); // Save's key in the reason line (reason.ts:151); the menu of criteria covers the button
    await expect(popup(), m + " (the pop-up closes on Save)").toHaveCount(0);
    await stored(4, m + " (the skip of P09 stored)");
    const mine = (await choices()).map(c => JSON.stringify(c.value)).find(t => t.includes("Wants remote only"));
    expect(mine, m + " (the skip of P09 is stored with the own words)").toBeTruthy();
    expect(mine, m).toContain("Cloud platforms");
    expect(mine?.toLowerCase(), m).toContain("weak");
  });

  await step("J22#4", async () => {
    const m = "J22: expected: the choice saved and the next person open";
    const before = (await choices()).length;
    await hit(row(p07).locator(".ms-open"), m, "click");
    await expect(panel(), m).toContainText(p07.name);
    await page.keyboard.press("s");
    await expect(page.locator(sel("panelLine")), m + " (the buttons become one reason line)").toBeVisible();
    await hit(page.locator(sel("panelCrit")).filter({ hasText: "Data pipelines" }), m, "click");
    await expect(page.locator("aside.person .o01rs-tk"), m).toContainText("Data pipelines");
    await page.keyboard.press("Enter");
    await expect(panel(), m + " (the next person opens)").toContainText(p08.name);
    await stored(before + 1, m + " (one more choice)");
    const found = await choices();
    expect(found.length, m + " (one more choice)").toBe(before + 1);
    expect(JSON.stringify(found.map(c => c.value)), m).toContain("Data pipelines");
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
    // signed J22.5 asks for "a choice saved" (checked below); after the skip the profile moves on to the next person, as the side panel does in J22.4
    await expect(page.locator(".o01pf-who h1"), m + " (the next person opens)").not.toContainText(p08.name);
    await stored(before + 1, m + " (one more choice)");
    const found = await choices();
    expect(found.length, m + " (one more choice)").toBe(before + 1);
    expect(JSON.stringify(found.map(c => c.value)), m).toContain("Salary above the range");
  });

  await step("J22#6", async () => {
    const m = "J22: expected: the change in the criteria (only on Accept)";
    expect((await choices()).length, m + " (the choices of J22#1 to J22#5: 6)").toBe(6);
    await page.keyboard.press("Escape");
    await expect(page.locator(".o01pf-who h1"), m + " (Escape leaves the person)").toHaveCount(0);
    await expect(page.locator(".nd .ms-head h1"), m + " (Escape is back on the Need page)").toContainText(
      "Data engineer"
    );
    await hit(page.locator(sel("briefTab")), m, "click"); // signed J22.6: the Brief tab shows "From your choices" once five choices exist (need-doc.ts:698)
    await expect(page.locator(sel("suggestions")), m).toContainText("From your choices");
    const changes = page.locator(".ned-sug-l");
    await expect(changes, m + " (three kinds: a weight, a criterion's text, a new criterion)").toHaveCount(3);
    await expect(page.locator(sel("sugAccept")), m).toHaveCount(3);
    await expect(page.locator(sel("sugRefuse")), m).toHaveCount(3);
    const weight = changes.filter({ hasText: /weight/i }).first();
    await expect(weight, m).toBeVisible();
    proposed = (await weight.innerText()).match(/(\d+)/g)?.pop();
    const weightName = (await weight.locator(".ned-sug-t b").innerText()).trim();
    const refused = changes.filter({ hasText: /new criterion/i }).first();
    const refusedName = (await refused.locator(".ned-sug-t b").innerText()).trim();
    await hit(refused.locator("[data-ned-sugno]"), m, "click");
    await hit(weight.locator("[data-ned-sugok]"), m, "click");
    await expect(page.getByText(new RegExp(`${proposed}`)).first(), m).toBeVisible();
    await page.reload();
    await expect(page.getByText(new RegExp(`${proposed}`)).first(), m).toBeVisible(); // the reload check
    // each read of what "Accept" saved is repeated until it holds (expect.poll): the page's store writes a moment after the change
    const mineNow = async () => {
      const stored = (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value;
      return (Array.isArray(stored) ? stored : stored.d).find(n => n.uid === needUid);
    };
    // where the page keeps a need's criteria (journeys/lib/plant.ts criteria): n.cr { ids, so, S.w } on the need, each criterion whole in x.spec._add
    const cid = { "Data pipelines": "c1", "Cloud platforms": "c2", Mentoring: "c3" }[weightName];
    expect(cid, m + " (the weight line names a criterion of the need)").toBeTruthy();
    await expect
      .poll(async () => Number((await mineNow()).cr?.S?.w?.[cid ?? ""]), {
        message: m + " (x.needs holds the accepted weight)"
      })
      .toBe(Number(proposed));
    const mine = await mineNow();
    expect(
      Object.values<number>(mine.cr.S.w).reduce((a, v) => a + Number(v), 0),
      m + " (the weights still total 100)"
    ).toBe(100);
    await expect
      .poll(
        async () => {
          const spec = (await plant.sql("select value from app_state where key = 'x.spec'"))[0]?.value;
          return ((spec?.d ?? spec)?._add ?? []).filter(c => (mine.cr.ids ?? []).includes(c.id)).map(c => c.name);
        },
        { message: m + " (the refused change is not applied)" }
      )
      .not.toContain(refusedName);
    expect(mine.cr.ids, m + " (the refused change is not applied)").toHaveLength(3);
  });
});
