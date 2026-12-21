/* J12 · Set the criteria of a need, on today's Criteria screen (rows: the amended rows of round 2, J12-amended-rows.md in the lane's out folder;
   the signed rows of docs/JOURNEYS.md J12.1 to J12.11 and docs/test-plan/tests-criteria-people.md for the intents).
   Signed in: R1 (L3); current need N1 "Data engineer" at Brivane Group. Planted at the head: N1 confirmed by R1 with its criteria (two must-haves,
   three scored: "Data pipelines" judged by the decision model with the levels 1, 3, 5, 7, 10), the team's saved criterion "Learns fast",
   the readings of P01 to P10 (the ten invented people of sample/roster.json, in order); N3 with drafted, unconfirmed criteria and 4 people with no score.
   Everything is invented.
   Red first today: J12#1, "J12: expected: the scale opens" (no person is signed in; the page draws its own sample need).

   The way in (F1): the side menu has no "Criteria" entry. A person opens the need in the side bar, clicks "Calibrate" in the top bar
   (screen-need.js:1199), which opens the 10 choices, then "Stop", which shows the criteria list.
   Dropped parts of steps (the screen has no control, see the rows file): the people read in each band (J12#3), Enter making a second paragraph
   in a level (J12#4), "Create the intrinsic" off until both fields are written (J12#7), a "New intrinsic" button (J12#6).

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>:<line>|<token>", screen state, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.mjs";

/*LOC-BEGIN*/
const LOC = {
  sbNeed: [
    "css",
    '.side .o01cl-n:has-text("Data engineer")',
    "shell.js:104|the need line's title, as a person sees it",
    "home",
    true
  ],
  sbNeedN3: [
    "css",
    '.side .o01cl-n:has-text("Product analyst")',
    "shell.js:104|the need line's title, as a person sees it",
    "home",
    true
  ],
  calibrate: ["css", '[data-go="o01-criteria"]', 'screen-need.js:314|data-go="o01-criteria"', "need", true],
  stop: ["css", "[data-s-stop]", "screen-criteria.js:889|data-s-stop", "criteria-round", true],
  confirmedLine: ["text", "Confirmed on", "screen-criteria.js:62|Confirmed on", "criteria-list", true],
  rowAny: ["css", "[data-cr-row]", "screen-criteria.js:561|data-cr-row", "criteria-list", true],
  rowMust: ["css", '[data-cr-row][data-type="must"]', "screen-criteria.js:561|data-type", "criteria-list", true],
  rowNice: ["css", '[data-cr-row][data-type="nice"]', "screen-criteria.js:561|data-type", "criteria-list", true],
  rowWeight: ["css", "[data-cr-row] td.nr b", 'screen-criteria.js:561|td class="nr"', "criteria-list", true],
  weightNote: ["css", "[data-cr-wnote]", "screen-criteria.js:66|data-cr-wnote", "criteria-list", true],
  detail: ["css", "[data-detail]", "screen-criteria.js:561|data-detail", "criteria-detail", true],
  edit: ["css", "[data-cr-edit]", "screen-criteria.js:561|data-cr-edit", "criteria-detail", true],
  addCriterion: ["css", "[data-cr-add]", "screen-criteria.js:176|data-cr-add", "criteria-list", true],
  note: ["css", ".o01ya .mh .note", 'screen-criteria.js:562|class="note"', "criteria-saved", true],
  win: ["css", "[data-cr-win]", "screen-criteria.js:557|data-cr-win", "criteria-window", true],
  nameField: [
    "css",
    '[data-cr-win] [data-fid="name"]',
    'screen-criteria.js:535|data-fid="name"',
    "criteria-window",
    true
  ],
  scaleLine: ["css", "[data-cr-win] [data-cr-scale]", "screen-criteria.js:533|data-cr-scale", "criteria-window", true],
  leastLine: [
    "css",
    "[data-cr-win] [data-cr-least]",
    "screen-criteria.js:533|data-cr-least",
    "criteria-window-must",
    true
  ],
  gateText: [
    "text",
    "no weight: it is a gate",
    "screen-criteria.js:353|no weight: it is a gate",
    "criteria-window-must",
    true
  ],
  tab: ["css", "[data-cr-win] .g5-tab", "screen-criteria.js:532|g5-tab", "criteria-window", true],
  formula: [
    "css",
    '[data-cr-win] [data-live="formula"]',
    'screen-criteria.js:541|data-live="formula"',
    "criteria-window",
    true
  ],
  close: ["css", '[data-cr-win] .ed-foot [data-a="close"]', "screen-criteria.js:398|ed-foot", "criteria-window", true],
  save: ["css", "[data-cr-win] [data-cr-save]", "screen-criteria.js:398|data-cr-save", "criteria-window", true],
  keep: ["css", '[data-cr-win] [data-ch="keep"]', 'screen-criteria.js:398|data-ch="keep"', "criteria-window", true],
  addPartJudged: [
    "css",
    '[data-cr-win] [data-a="addpart"][data-v="read"]',
    'screen-criteria.js:399|data-a="addpart"',
    "criteria-window",
    true
  ],
  levelInput: [
    "css",
    '[data-cr-win] [data-in="lv"]',
    'screen-criteria.js:388|data-in="lv"',
    "criteria-window-judged",
    true
  ],
  lvRemove: [
    "css",
    '[data-cr-win] [data-a="lvrm"]',
    'screen-criteria.js:388|data-a="lvrm"',
    "criteria-window-judged",
    true
  ],
  levelAdd: [
    "css",
    '[data-cr-win] [data-a="lvadd"]',
    'screen-criteria.js:388|data-a="lvadd"',
    "criteria-window-judged",
    true
  ],
  askField: [
    "css",
    '[data-cr-win] [data-in="ask"]',
    'screen-criteria.js:372|data-in="ask"',
    "criteria-window-judged",
    true
  ],
  finder: ["css", '[data-cr-win] [data-fid="q"]', 'screen-criteria.js:555|data-fid="q"', "criteria-picker", true],
  ownTop: ["css", "[data-cr-win] [data-owntop]", "screen-criteria.js:555|data-owntop", "criteria-picker", true],
  savedCriterion: [
    "css",
    "[data-cr-win] [data-libadd]",
    "screen-criteria.js:553|data-libadd",
    "criteria-picker-saved",
    true
  ],
  savedWord: [
    "text",
    "Saved criteria, ready to reuse",
    "screen-criteria.js:553|Saved criteria, ready to reuse",
    "criteria-picker-saved",
    true
  ],
  yours: ["css", "[data-cr-win] .o01cr-yours", "screen-criteria.js:269|o01cr-yours", "criteria-picker-saved", true],
  templateYears: [
    "css",
    '[data-cr-win] [data-tpl="years"]',
    "screen-criteria.js:551|data-tpl",
    "criteria-picker",
    true
  ],
  templateRead: ["css", '[data-cr-win] [data-tpl="read"]', "screen-criteria.js:551|data-tpl", "criteria-picker", true],
  genMark: [
    "css",
    "[data-cr-win] [data-cr-genmark]",
    "screen-criteria.js:497|data-cr-genmark",
    "criteria-sentence",
    true
  ],
  pill: ["css", ".o01cr-smp", "screen-criteria.js:171|o01cr-smp", "criteria-added", true],
  confirm: ["css", "[data-cr-confirm]", "screen-criteria.js:62|data-cr-confirm", "criteria-unconfirmed", true],
  noScoreLine: [
    "text",
    "No person of this need has a score yet.",
    "screen-criteria.js:62|No person of this need has a score yet.",
    "criteria-unconfirmed",
    true
  ],
  needTabPeople: ["css", '[data-s-tab="people"]', "screen-need.js:236|data-s-tab", "need", true],
  peopleBack: ["css", '[data-go="o01-need"]', 'screen-criteria.js:789|data-go="o01-need"', "criteria-list", true],
  columnHead: ["css", '[data-t-sort^="c-"]', "screen-table.js:169|data-t-sort", "need-people", true],
  rowRing: [
    "css",
    ".o01tb.ppl [data-t-row] .ring b",
    "journeys/seed-drives/drive-need.mjs:23|.ring b",
    "need-people",
    true
  ]
};
/*LOC-END*/

const M = t => `J12: expected: ${t}`;
const NEED = "Data engineer",
  CLIENT = "Brivane Group",
  N3NAME = "Product analyst",
  N3CLIENT = "Ibervane NV";
const QUESTION = "Has the person built data pipelines in production?";
const SCALE = [
  [1, "One pipeline named, no detail (invented text)"],
  [3, "Pipelines built for one team (invented text)"],
  [5, "Pipelines run in production for one team (invented text)"],
  [7, "Pipelines run in production for several teams (invented text)"],
  [10, "Owns the platform of pipelines of a company (invented text)"]
];
/* R1 on the need, as the page keeps a need's members (n.own, the signed-in one marked me: data.js:55, :463) */
const R1OWN = { n: "Ilse Marvent", i: "IM", me: true };
const SCORES = [91, 87, 84, 80, 76, 71, 65, 65, 52, 47];

/** Plants the head of the journey (invented records). */
async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next(),
    n3 = ids.next();
  const calc = (words, steps) => ({
    kind: "calc",
    measure: "found",
    groups: [{ words }],
    steps: steps.map(([at, s]) => ({ at, s }))
  });
  const judged = { kind: "read", secs: ["exp"], ask: QUESTION, levels: SCALE.map(([s, t]) => ({ s, t })) };
  const crit = (id, name, w, must, part) => ({
    id,
    name,
    must: !!must,
    w,
    def: `${name} (invented definition)`,
    assess: [`Read ${name} (invented rule)`],
    keys: [],
    rule: { parts: [part], gate: "all", mix: "avg", rules: [] }
  });
  const need1 = {
    id: n1,
    need: NEED,
    client: CLIENT,
    clientTeam: "Data platform",
    invented: true,
    own: [R1OWN],
    added: people.map(p => p.id),
    critOK: { at: "2026-12-01T09:00:00Z", by: "Ilse Marvent" },
    crit: [
      crit("m1", "Python in production", 0, true, {
        ...calc(
          ["python"],
          [
            [0, 0],
            [1, 10]
          ]
        ),
        min: 1
      }),
      crit("m2", "Works in Dutch", 0, true, {
        ...calc(
          ["dutch"],
          [
            [0, 0],
            [1, 10]
          ]
        ),
        min: 1
      }),
      crit("c1", "Data pipelines", 50, false, judged),
      crit(
        "c2",
        "Cloud platforms",
        30,
        false,
        calc(
          ["cloud", "aws"],
          [
            [0, 0],
            [1, 5],
            [2, 10]
          ]
        )
      ),
      crit(
        "c3",
        "Mentoring",
        20,
        false,
        calc(
          ["mentor", "coach"],
          [
            [0, 0],
            [1, 6],
            [2, 10]
          ]
        )
      )
    ],
    spec: {
      _mine: [
        {
          id: "u0",
          mine: true,
          name: "Learns fast",
          def: "Picks up new tools quickly (invented definition)",
          assess: [],
          keys: [],
          must: false
        }
      ]
    }
  };
  const need3 = {
    id: n3,
    need: N3NAME,
    client: N3CLIENT,
    clientTeam: "Analytics",
    invented: true,
    own: [R1OWN],
    added: people.slice(6, 10).map(p => p.id),
    critOK: null,
    crit: [
      crit("m1", "Works with SQL daily", 0, true, {
        ...calc(
          ["sql"],
          [
            [0, 0],
            [1, 10]
          ]
        ),
        min: 1
      }),
      crit(
        "c1",
        "Dashboards",
        60,
        false,
        calc(
          ["dashboard"],
          [
            [0, 0],
            [1, 10]
          ]
        )
      ),
      crit(
        "c2",
        "Stakeholders",
        40,
        false,
        calc(
          ["stakeholder"],
          [
            [0, 0],
            [1, 10]
          ]
        )
      )
    ]
  };
  await plant.doc("x.needs", await plant.criteria([need1, need3])); // the criteria where the page's writer stores them
  await plant.data({
    invented: true,
    people: people.map((p, i) => ({ id: p.id, name: p.name, email: p.email, score: SCORES[i], stage: "Sourced" }))
  });
  return { n1, n3, people };
}

test("J12: Set the criteria of a need", async ({ page, app, ids, plant }) => {
  const head = await plantHead({ plant, ids });
  const L = k => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  /** The entry a person has today to the criteria list of a need: the need in the side bar (its client's group opened
      with the arrow when it is closed, shell.js:179), "Calibrate", then "Stop" when the 10 choices open. */
  const reachList = async (sbKey, msg) => {
    const client = sbKey === "sbNeedN3" ? N3CLIENT : CLIENT;
    const closed = page.locator(`.side .o01cl-c[data-sb-c="${client}"] [data-sb-tg][aria-expanded="false"]`);
    if (await closed.count()) await closed.click();
    await expect(L(sbKey), msg).toBeVisible();
    await L(sbKey).click();
    await expect(L("calibrate").first(), msg).toBeVisible();
    await L("calibrate").first().click();
    if (sbKey !== "sbNeedN3") {
      // the 10 choices open only on a need whose criteria are confirmed (screen-need.js:440)
      await expect(L("stop"), msg).toBeVisible();
      await L("stop").click();
    }
    await expect(L("addCriterion"), msg).toBeVisible();
  };
  const openWindow = async (name, msg) => {
    const row = L("rowAny").filter({ hasText: name });
    await expect(row, msg).toBeVisible();
    await row.click(); // the formula detail of the line
    await expect(L("detail"), msg).toBeVisible();
    await L("edit").click(); // the window of the criterion
    await expect(L("win"), msg).toBeVisible();
  };
  /** Waits until the page's store has written every change it holds (store.js groups the writes 0.4 s after the last change). */
  const written = () => page.evaluate(() => window.moonshine.AppStore.flush());
  const stored = async key => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  /** The documents that hold the criteria of the needs (docs/DATA-MAP.md): the needs, the criteria's texts and their rules. */
  const criteriaDocs = async () => ({
    needs: await stored("x.needs"),
    spec: await stored("x.spec"),
    rules: await stored("x.rules")
  });
  const deepFind = (doc, test2) => {
    const out = [];
    const walk = o => {
      if (o && typeof o === "object") {
        if (test2(o)) out.push(o);
        Object.values(o).forEach(walk);
      }
    };
    walk(doc);
    return out;
  };
  const levelsOf = (doc, text) =>
    deepFind(doc, o => Array.isArray(o.levels) && o.levels.some(l => l && l.t === text)).map(o =>
      o.levels.map(l => l.s).sort((a, b) => a - b)
    );

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J12#1", async () => {
    const m = M("the criterion's window opens, with its scale line");
    await reachList("sbNeed", m);
    await expect(L("rowMust"), m).toHaveCount(2);
    await expect(L("rowNice"), m).toHaveCount(3);
    for (const name of ["Python in production", "Works in Dutch", "Data pipelines", "Cloud platforms", "Mentoring"])
      await expect(page.getByText(name).first(), m).toBeVisible();
    const weights = (await L("rowWeight").allInnerTexts()).map(Number);
    expect(
      weights.reduce((a, b) => a + b, 0),
      m
    ).toBe(100);
    await expect(L("weightNote"), m).toHaveCount(0);
    await expect(L("confirmedLine"), m).toBeVisible();
    await expect(L("win"), m).toHaveCount(0); // absent before the act
    await openWindow("Data pipelines", m);
    await expect(L("nameField"), m).toHaveValue("Data pipelines");
    await expect(L("scaleLine"), m).toBeVisible();
  });

  await step("J12#2", async () => {
    const m = M("the must-have window open: a gate with its least to pass, no scale");
    await L("close").click();
    await expect(L("win"), m).toHaveCount(0);
    await openWindow("Python in production", m);
    await expect(L("leastLine"), m).toBeVisible(); // the least to pass
    await expect(L("gateText").first(), m).toBeVisible(); // a gate, no weight
    await expect(L("scaleLine"), m).toHaveCount(0); // no scale
    await expect(L("tab").filter({ hasText: "Result" }), m).toBeVisible();
    await L("close").click();
    await expect(L("win"), m).toHaveCount(0);
  });

  await step("J12#3", async () => {
    const m = M("the levels 1, 3, 5, 7, 10 with their planted texts");
    await openWindow("Data pipelines", m);
    await L("tab").filter({ hasText: "Judged" }).click();
    await expect(L("levelInput"), m).toHaveCount(5);
    const numbers = await L("levelInput").evaluateAll(els => els.map(e => Number(e.dataset.j)));
    expect(numbers, m).toEqual(SCALE.map(([n]) => n));
    expect(await L("levelInput").evaluateAll(els => els.map(e => e.value)), m).toEqual(SCALE.map(([, t]) => t));
    await expect(L("lvRemove"), m).toHaveCount(3); // 1 and 10 have no remove control
    await expect(L("levelAdd"), m).toHaveText(["2", "4", "6", "8", "9"]); // the free numbers
  });

  await step("J12#4", async () => {
    const m = M("the scale with level 8 and without level 3, kept after a reload");
    await expect(L("note"), m).toHaveCount(0);
    await L("levelAdd").filter({ hasText: /^8$/ }).click(); // "Add a level": 8
    await expect(L("levelInput"), m).toHaveCount(6);
    await page.locator('[data-cr-win] [data-in="lv"][data-j="8"]').fill("Has run pipelines for several teams");
    await page.locator('[data-cr-win] [data-a="lvrm"][data-v="3"]').click(); // remove level 3
    expect(await L("levelInput").evaluateAll(els => els.map(e => Number(e.dataset.j))), m).toEqual([1, 5, 7, 8, 10]);
    await L("save").click();
    await expect(L("win"), m).toHaveCount(0);
    await expect(L("note"), m).toContainText("Data pipelines");
    await expect(L("note"), m).toContainText("is saved");
    await written();
    await page.reload();
    await reachList("sbNeed", m);
    await openWindow("Data pipelines", m);
    await L("tab").filter({ hasText: "Judged" }).click();
    expect(await L("levelInput").evaluateAll(els => els.map(e => Number(e.dataset.j))), m).toEqual([1, 5, 7, 8, 10]);
    const doc = await criteriaDocs(); // data home: the need's rules in x.rules, level 8 with its text
    expect(
      levelsOf(doc, "Has run pipelines for several teams").some(s => s.join(",") === "1,5,7,8,10"),
      m
    ).toBe(true);
    await L("close").click();
  });

  await step("J12#5", async () => {
    const m = M("the list again, still 5 criteria");
    await expect(L("win"), m).toHaveCount(0);
    await L("addCriterion").click(); // the picker
    await expect(L("finder"), m).toBeVisible();
    await expect(L("ownTop"), m).toBeVisible();
    await expect(L("savedWord"), m).toBeVisible();
    await L("templateYears").click(); // the window of a new criterion
    await expect(L("nameField"), m).toBeVisible();
    await expect(L("formula"), m).toBeVisible();
    await expect(L("save"), m).toHaveText("Add criterion");
    await expect(L("close"), m).toHaveText("Cancel");
    await L("close").click();
    await expect(L("win"), m).toHaveCount(0);
    await expect(L("rowMust"), m).toHaveCount(2);
    await expect(L("rowNice"), m).toHaveCount(3); // still 5 criteria
  });

  await step("J12#6", async () => {
    const m = M("the editor of a judged criterion (the intrinsic's box)");
    await L("addCriterion").click();
    await expect(L("savedCriterion").filter({ hasText: "Learns fast" }), m).toBeVisible(); // the team's saved criterion
    await expect(L("yours").first(), m).toBeVisible();
    await expect(L("nameField"), m).toHaveCount(0);
    await L("templateRead").click(); // "A judgement in your words"
    await expect(L("nameField"), m).toBeVisible();
    await expect(L("askField"), m).toBeVisible(); // the question box of a judged criterion
    await expect(L("tab").filter({ hasText: "Judged" }), m).toBeVisible();
  });

  await step("J12#7", async () => {
    const m = M("the formula shows the question written (absent before)");
    await expect(L("formula"), m).not.toContainText("Explains technical work");
    await L("nameField").fill("Explains clearly");
    await L("askField").fill("Explains technical work to people outside the field");
    await expect(L("formula"), m).toContainText("Explains technical work to people outside the field");
  });

  await step("J12#8", async () => {
    const m = M("the criterion added and kept for the team, with its level 6");
    await expect(L("note"), m).toHaveCount(0);
    await L("levelAdd").filter({ hasText: /^6$/ }).click();
    await page.locator('[data-cr-win] [data-in="lv"][data-j="6"]').fill("Explains a design to a client alone");
    await expect(L("keep"), m).toBeChecked(); // "Save it for other needs"
    await L("save").click();
    await expect(L("win"), m).toHaveCount(0);
    await expect(L("note"), m).toContainText("Explains clearly");
    await expect(L("note"), m).toContainText("is added");
    await expect(L("rowNice"), m).toHaveCount(4);
    await written();
    await page.reload();
    await reachList("sbNeed", m);
    await expect(L("rowAny").filter({ hasText: "Explains clearly" }), m).toBeVisible();
    await L("addCriterion").click();
    await expect(L("savedCriterion").filter({ hasText: "Explains clearly" }), m).toBeVisible(); // among the team's saved criteria
    await expect(L("savedCriterion").filter({ hasText: "Explains clearly" }).locator(".o01cr-yours"), m).toBeVisible();
    await page.keyboard.press("Escape");
    const doc = await criteriaDocs(); // data home: the spec (_mine, _add) in x.spec; level 6 with its text in x.rules
    expect(deepFind(doc, o => o.name === "Explains clearly" && o.mine === true).length, m).toBeGreaterThan(0);
    expect(
      levelsOf(doc, "Explains a design to a client alone").some(s => s.includes(6)),
      m
    ).toBe(true);
  });

  await step("J12#9", async () => {
    const m = M("the draft is shown with its sample mark and nothing is added: the list keeps its criteria");
    await expect(L("win"), m).toHaveCount(0);
    await L("addCriterion").click();
    await L("finder").fill("Has worked in a regulated field");
    await L("ownTop").click();
    await expect(L("genMark").first(), m).toBeVisible();
    await expect(L("genMark").first(), m).toContainText("sample: written by fixed rules"); // no AI is connected
    await L("close").click();
    await expect(L("win"), m).toHaveCount(0);
    await expect(L("rowNice"), m).toHaveCount(4); // nothing added
    await expect(L("rowMust"), m).toHaveCount(2);
  });

  await step("J12#10", async () => {
    const m = M("the new column in the table of the need");
    const row = L("rowAny").filter({ hasText: "Explains clearly" });
    await expect(row, m).toBeVisible();
    await expect(row.locator(".o01cr-smp"), m).toBeVisible(); // its "sample" pill
    const weights = (await L("rowWeight").allInnerTexts()).map(Number);
    expect(weights.length, m).toBe(4);
    await expect(L("weightNote"), m).toHaveCount(0); // the weights read and added: 100
    await L("peopleBack").first().click(); // the people of the need
    await L("needTabPeople").click();
    await expect(L("columnHead").filter({ hasText: "Explains clearly" }), m).toBeVisible(); // the same name as in the list
    await written();
    const doc = await criteriaDocs(); // the criterion of the need in x.spec._add
    const added = deepFind(doc, o => o.name === "Explains clearly" && typeof o.id === "string" && o.mine !== true);
    expect(added.length, m).toBeGreaterThan(0);
    expect(JSON.stringify(await stored("data")), m).toContain(added[0].id); // data home: the readings under the new criterion (people[].judged)
  });

  await step("J12#11", async () => {
    const m = M("the page shows who confirmed and when; the people of the need get their scores");
    await reachList("sbNeedN3", m);
    await expect(L("noScoreLine"), m).toBeVisible();
    await expect(L("confirm"), m).toBeVisible();
    await expect(L("confirmedLine"), m).toHaveCount(0);
    await L("confirm").click();
    await expect(page.getByText(/Confirmed on .* by Ilse Marvent/), m).toBeVisible();
    await L("peopleBack").first().click();
    await L("needTabPeople").click();
    await expect(L("rowRing"), m).toHaveCount(4); // a score for each of the 4 people
    await written();
    const doc = await stored("x.needs"); // data home: N3 confirmed by R1 with a date (critOK)
    expect(JSON.stringify(doc), m).toContain("Ilse Marvent");
    /* N3 itself carries the confirmation; its criteria are computed ones, so the scores are computed on the page and no
       reading of a judged part is written (screen-criteria.js:1062, data.js:465) */
    const n3 = deepFind(doc, o => o.id === head.n3 && o.need === N3NAME)[0];
    expect(n3?.critOK?.by, m).toBe("Ilse Marvent");
    expect(Number.isNaN(Date.parse(n3?.critOK?.at ?? "")), m).toBe(false);
  });
});
