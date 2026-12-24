/* J12 · Set the criteria of a need, on the Criteria screen, and see the AI read its people on them.
   Signed in: R1 (L3); current need N1 "Data engineer" at Brivane Group. Planted at the head: N1 confirmed by R1 with its criteria (two must-haves,
   three scored), the team's saved criterion "Learns fast", and its ten people (P01 to P10, the ten invented people of sample/roster.json, in
   order; P10 found by a people search), none read yet; N3 with drafted, unconfirmed criteria and 4 people. Everything is invented.
   A criterion is a name, a description in plain words (what the AI reads it by), must-have or scored, and a weight. No AI is set up in the
   app of steps 1 to 7, so nobody has a score; from step 8 the same database is served by an app whose AI steps go to the runner's own AI
   stand-in (app.standIn.ai), which counts what it is asked: once per person and set of words, never for a weight or a reload.

   The way in (F1): the side menu has no "Criteria" entry. A person opens the need in the side bar, clicks "Calibrate" in the top bar,
   which opens the choices, then "Back to the criteria", which shows the criteria list.

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>:<line>|<token>", screen state, built]. built false = of a part not built yet. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, expect, step } from "../lib/journey.ts";
import { REPO } from "../lib/repo-copy.ts";

/*LOC-BEGIN*/
const LOC = {
  sbNeed: [
    "css",
    '.side .o01cl-n:has-text("Data engineer")',
    "shell.ts:104|the need line's title, as a person sees it",
    "home",
    true
  ],
  sbNeedN3: [
    "css",
    '.side .o01cl-n:has-text("Product analyst")',
    "shell.ts:104|the need line's title, as a person sees it",
    "home",
    true
  ],
  calibrate: ["css", '[data-go="o01-criteria"]', 'screen-need.ts:314|data-go="o01-criteria"', "need", true],
  stop: ["css", "[data-s-stop]", "screen-criteria.ts:889|data-s-stop", "criteria-round", true],
  confirmedLine: ["text", "Confirmed on", "screen-criteria.ts:62|Confirmed on", "criteria-list", true],
  rowAny: ["css", "[data-cr-row]", "screen-criteria.ts:561|data-cr-row", "criteria-list", true],
  rowMust: ["css", '[data-cr-row][data-type="must"]', "screen-criteria.ts:561|data-type", "criteria-list", true],
  rowNice: ["css", '[data-cr-row][data-type="nice"]', "screen-criteria.ts:561|data-type", "criteria-list", true],
  rowWeight: ["css", "[data-cr-row] td.nr b", 'screen-criteria.ts:561|td class="nr"', "criteria-list", true],
  weightNote: ["css", "[data-cr-wnote]", "screen-criteria.ts:66|data-cr-wnote", "criteria-list", true],
  detail: ["css", "[data-detail]", "screen-criteria.ts:561|data-detail", "criteria-detail", true],
  edit: ["css", "[data-cr-edit]", "screen-criteria.ts:561|data-cr-edit", "criteria-detail", true],
  addCriterion: ["css", "[data-cr-add]", "screen-criteria.ts:176|data-cr-add", "criteria-list", true],
  note: ["css", ".o01ya .mh .note", 'screen-criteria.ts:562|class="note"', "criteria-saved", true],
  win: ["css", "[data-cr-win]", "screen-criteria.ts:557|data-cr-win", "criteria-window", true],
  nameField: [
    "css",
    '[data-cr-win] [data-fid="name"]',
    'screen-criteria.ts:535|data-fid="name"',
    "criteria-window",
    true
  ],
  gateText: [
    "text",
    "no weight: it is a gate",
    "screen-criteria.ts:353|no weight: it is a gate",
    "criteria-window-must",
    true
  ],
  description: ["css", '[data-cr-win] [data-fid="desc"]', "screen-criteria.ts:470|data-fid", "criteria-window", true],
  weight: ["css", "[data-cr-win] [data-cr-w]", "screen-criteria.ts:473|data-cr-w", "criteria-window", true],
  weightMore: [
    "css",
    '[data-cr-win] [data-a="w"][data-v="5"]',
    "screen-criteria.ts:473|data-a",
    "criteria-window",
    true
  ],
  kinds: ["css", '[data-cr-win] [data-a="type"]', "screen-criteria.ts:473|data-a", "criteria-window", true],
  noScore: ["css", '[data-tp="people"] [data-t-row] [data-noscore]', "data.ts:1390|data-noscore", "need-people", true],
  personRow: ["css", '[data-tp="people"] [data-t-row]', "screen-table.ts:246|data-t-row", "need-people", true],
  close: ["css", '[data-cr-win] .ed-foot [data-a="close"]', "screen-criteria.ts:398|ed-foot", "criteria-window", true],
  save: ["css", "[data-cr-win] [data-cr-save]", "screen-criteria.ts:398|data-cr-save", "criteria-window", true],
  keep: ["css", '[data-cr-win] [data-ch="keep"]', 'screen-criteria.ts:398|data-ch="keep"', "criteria-window", true],
  finder: ["css", '[data-cr-win] [data-fid="q"]', 'screen-criteria.ts:555|data-fid="q"', "criteria-picker", true],
  ownTop: ["css", "[data-cr-win] [data-owntop]", "screen-criteria.ts:555|data-owntop", "criteria-picker", true],
  savedCriterion: [
    "css",
    "[data-cr-win] [data-libadd]",
    "screen-criteria.ts:553|data-libadd",
    "criteria-picker-saved",
    true
  ],
  savedWord: [
    "text",
    "Saved criteria, ready to reuse",
    "screen-criteria.ts:553|Saved criteria, ready to reuse",
    "criteria-picker-saved",
    true
  ],
  yours: ["css", "[data-cr-win] .o01cr-yours", "screen-criteria.ts:269|o01cr-yours", "criteria-picker-saved", true],
  confirm: ["css", "[data-cr-confirm]", "screen-criteria.ts:62|data-cr-confirm", "criteria-unconfirmed", true],
  noScoreLine: [
    "text",
    "No person of this need has a score yet.",
    "screen-criteria.ts:62|No person of this need has a score yet.",
    "criteria-unconfirmed",
    true
  ],
  needTabPeople: ["css", '[data-s-tab="people"]', "screen-need.ts:236|data-s-tab", "need", true],
  peopleBack: ["css", '[data-go="o01-need"]', 'screen-criteria.ts:789|data-go="o01-need"', "criteria-list", true],
  toCheck: ["text", "Must-have to check", "screen-need.ts:2533|Must-have to check", "need-people", true],
  rowRing: [
    "css",
    '[data-tp="people"] [data-t-row] .ring b',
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
/* R1 on the need, as the page keeps a need's members (n.own, the signed-in one marked me: data.ts:55, :463) */
const R1OWN = { n: "Ilse Marvent", i: "IM", me: true };
const WHAT = "Has built data pipelines that ran in production (invented definition)";

/* What the stand-in finds for each of the ten people, criterion by criterion in the order the page sends them (the two must-haves, the
   three scored ones, then a criterion added): P02 fits best but fails the first must-have, P08 leaves the second one open, the others go down from P01 to P10. */
const FOUND = [
  ["met", "met", "met", "met", "met", "met"],
  ["not met", "met", "met", "met", "met", "met"],
  ["met", "met", "met", "met", "likely", "met"],
  ["met", "met", "met", "likely", "likely", "met"],
  ["met", "met", "likely", "likely", "likely", "met"],
  ["met", "met", "likely", "likely", "not met", "met"],
  ["met", "met", "likely", "not met", "not met", "met"],
  ["met", "not stated", "not met", "likely", "not met", "met"],
  ["met", "met", "not met", "not met", "likely", "met"],
  ["met", "met", "not met", "not met", "not met", "met"]
];
const FACTORS = [
  "experience",
  "studies",
  "languages",
  "location",
  "certifications",
  "sector",
  "seniority",
  "availability"
];
const markOf = (i: number) => `Invented mark ${i + 1} of ten`;
/** The stand-in's answer to judge-profile: the person is known by their invented mark, the line quoted is the line that holds it. */
function judge(input: { criteria: Array<{ id: string }>; profileLines: string[] }) {
  const i = FOUND.findIndex((_, k) => input.profileLines.some(l => l.includes(markOf(k)))),
    line = input.profileLines.find(l => l.includes(markOf(i)));
  return {
    marks: input.criteria.map((c, k) => ({
      criterionId: c.id,
      status: FOUND[i][k],
      profileLine: FOUND[i][k] === "not stated" ? null : line
    })),
    traits: [],
    factorMarks: FACTORS.map(factor => ({ factor, mark: null, basisLine: null })),
    reasonLine: "Invented reason."
  };
}

/** Plants the head of the journey (invented records). */
async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next(),
    n3 = ids.next();
  const crit = (id: string, name: string, w: number, must: boolean, def = `${name} (invented definition)`) => ({
    id,
    name,
    must: !!must,
    w,
    def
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
      crit("m1", "Python in production", 0, true),
      crit("m2", "Works in Dutch", 0, true),
      crit("c1", "Data pipelines", 50, false, WHAT),
      crit("c2", "Cloud platforms", 30, false),
      crit("c3", "Mentoring", 20, false)
    ],
    spec: {
      _mine: [
        {
          id: "u0",
          mine: true,
          name: "Learns fast",
          def: "Picks up new tools quickly (invented definition)",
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
      crit("m1", "Works with SQL daily", 0, true),
      crit("c1", "Dashboards", 60, false),
      crit("c2", "Stakeholders", 40, false)
    ]
  };
  await plant.doc("x.needs", await plant.criteria([need1, need3])); // the criteria where the page's writer stores them
  await plant.data({
    invented: true,
    people: people.slice(0, 9).map((p, i) => ({
      id: p.id,
      name: p.name,
      headline: p.headline,
      email: p.email,
      skills: [markOf(i)],
      stage: "Sourced"
    }))
  });
  /* P10 came from a people search: the record is kept in x.found, and "data" keeps only the page's own marks on the person */
  const last = people[9];
  await plant.sql("delete from app_state where key like 'x.found%'");
  await plant.doc("x.found", {
    [last.id]: {
      person: {
        name: last.name,
        short: last.name,
        headline: last.headline,
        skills: [markOf(9)],
        positions: [],
        languages: [],
        education: []
      },
      search: "Invented search",
      at: "2026-12-01T09:00:00Z",
      by: "Ilse Marvent"
    }
  });
  return { n1, n3, people };
}

test("J12: Set the criteria of a need", async ({ page, app, ids, plant, repoCopy }) => {
  const head = await plantHead({ plant, ids });
  const L = k => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  /** The entry a person has today to the criteria list of a need: the need in the side bar (its client's group opened
      with the arrow when it is closed, shell.ts:179), "Calibrate", then "Stop" when the 10 choices open. */
  const reachList = async (sbKey, msg) => {
    const client = sbKey === "sbNeedN3" ? N3CLIENT : CLIENT;
    const closed = page.locator(`.side .o01cl-c[data-sb-c="${client}"] [data-sb-tg][aria-expanded="false"]`);
    if (await closed.count()) await closed.click();
    await expect(L(sbKey), msg).toBeVisible();
    await L(sbKey).click();
    await expect(L("calibrate").first(), msg).toBeVisible();
    await L("calibrate").first().click();
    if (sbKey !== "sbNeedN3") {
      // the 10 choices open only on a need whose criteria are confirmed (screen-need.ts:440)
      await expect(L("stop"), msg).toBeVisible();
      await L("stop").click();
    }
    await expect(L("addCriterion"), msg).toBeVisible();
  };
  const openWindow = async (name, msg) => {
    const row = L("rowAny").filter({ hasText: name });
    await expect(row, msg).toBeVisible();
    if ((await row.getAttribute("aria-expanded")) !== "true") await row.click(); // the line opens on its description
    await expect(L("detail"), msg).toBeVisible();
    await L("edit").click(); // the window of the criterion
    await expect(L("win"), msg).toBeVisible();
  };
  /** Waits until the page's store has written every change it holds (store.ts groups the writes 0.4 s after the last change). */
  const written = () => page.evaluate(() => window.moonshine.AppStore.flush());
  const stored = async key => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  type Doc = { id?: string; need?: string; mine?: boolean; critOK?: { by?: string; at?: string } };
  const deepFind = (doc, test2) => {
    const out: Doc[] = [];
    const walk = o => {
      if (o && typeof o === "object") {
        if (test2(o)) out.push(o);
        Object.values(o).forEach(walk);
      }
    };
    walk(doc);
    return out;
  };
  /** The people of the open need, as the table ranks them. */
  const ranking = async () =>
    (await L("personRow").allInnerTexts()).map(t => head.people.findIndex(p => t.includes(p.name)) + 1);
  const people = async (m: string) => {
    await L("peopleBack").first().click();
    await L("needTabPeople").click();
    await expect(L("personRow").first(), m).toBeVisible();
  };
  const editing = async (name: string, m: string) => {
    await openWindow(name, m);
    await expect(L("description"), m).toBeVisible();
  };

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J12#1", async () => {
    const m = M("the window of the criterion opens");
    await expect(L("sbNeed"), m).toBeVisible();
    await reachList("sbNeed", m);
    await expect(L("confirmedLine").first(), m).toBeVisible();
    await expect(L("rowMust"), m).toHaveCount(2);
    await expect(L("rowNice"), m).toHaveCount(3);
    const weights = (await L("rowWeight").allInnerTexts()).map(Number);
    expect(
      weights.reduce((a, b) => a + b, 0),
      m
    ).toBe(100);
    await expect(L("detail"), m).toHaveCount(0); // absent before
    await editing("Data pipelines", m);
    await expect(L("nameField"), m).toHaveValue("Data pipelines");
    await expect(L("description"), m).toHaveValue(WHAT);
    await expect(L("weight"), m).toHaveText("50");
    await expect(L("kinds"), m).toHaveCount(2); // must-have or scored
  });

  await step("J12#2", async () => {
    const m = M("a must-have has no weight");
    await L("close").click();
    await expect(L("win"), m).toHaveCount(0);
    await editing("Python in production", m);
    await expect(L("gateText"), m).toBeVisible();
    await expect(L("weight"), m).toHaveCount(0);
    await L("close").click();
    await expect(L("win"), m).toHaveCount(0);
  });

  await step("J12#3", async () => {
    const m = M("the description and the weight are kept");
    await editing("Cloud platforms", m);
    await L("description").fill("Has run software on a public cloud (invented definition)");
    await L("weightMore").click();
    await expect(L("weight"), m).toHaveText("35");
    await L("save").click();
    await expect(L("win"), m).toHaveCount(0);
    await expect(L("note"), m).toContainText("Cloud platforms");
    await written();
    await page.reload();
    await expect(L("rowNice").filter({ hasText: "Cloud platforms" }), m).toContainText(
      "Has run software on a public cloud"
    );
    const weights = (await L("rowWeight").allInnerTexts()).map(Number);
    expect(weights, m).toContain(35);
    expect(
      weights.reduce((a, b) => a + b, 0),
      m + " (the weights total 100)"
    ).toBe(100);
  });

  await step("J12#4", async () => {
    const m = M("the saved criteria of the team");
    await L("addCriterion").click();
    await expect(L("savedWord"), m).toBeVisible();
    await expect(L("savedCriterion").filter({ hasText: "Learns fast" }), m).toBeVisible();
    await expect(L("yours").first(), m).toBeVisible();
  });

  await step("J12#5", async () => {
    const m = M("the list again, still 5 criteria");
    await L("finder").fill("Explains technical work to people outside the field, in plain words");
    await L("ownTop").click();
    await expect(L("nameField"), m).toHaveValue("Explains technical work to people"); // the first words name it
    await expect(L("description"), m).toHaveValue(
      "Explains technical work to people outside the field, in plain words"
    );
    await expect(L("save"), m).toHaveText("Add criterion");
    await expect(L("close"), m).toHaveText("Cancel");
    await L("close").click();
    await expect(L("win"), m).toHaveCount(0);
    await expect(L("rowAny"), m).toHaveCount(5);
  });

  await step("J12#6", async () => {
    const m = M("the criterion in the list, and saved for other needs");
    await L("addCriterion").click();
    await L("finder").fill("Explains technical work to people outside the field, in plain words");
    await L("ownTop").click();
    await L("nameField").fill("Explains clearly");
    await expect(L("keep"), m).toBeChecked();
    await L("save").click();
    await expect(L("note"), m).toContainText("Explains clearly");
    await expect(L("rowNice"), m).toHaveCount(4);
    const weights = (await L("rowWeight").allInnerTexts()).map(Number);
    expect(
      weights.reduce((a, b) => a + b, 0),
      m
    ).toBe(100);
    await written();
    const spec = await stored("x.spec"); // data home: the need's criterion in x.spec._add, the team's own in _mine
    const made = deepFind(spec, o => o.name === "Explains clearly");
    expect(made.filter(o => o.mine === true).length, m).toBe(1);
    expect(made.filter(o => o.mine !== true).length, m).toBe(1);
  });

  await step("J12#7", async () => {
    const m = M("no score, and why");
    await people(m);
    await expect(L("personRow"), m).toHaveCount(10);
    await expect(L("rowRing"), m).toHaveCount(0);
    await expect(L("noScore"), m).toHaveCount(10);
    await expect(L("noScore").first(), m).toHaveAttribute("data-tip", /the AI reads and scores people. Connect one/);
  });

  /* from here the same database is served by an app with an AI: the runner's stand-in, which counts what it is asked */
  let ai: Awaited<ReturnType<typeof app.standIn.ai>> | null = null,
    root = "";
  const asked = () => ai?.calls().filter(c => (c.step ?? c.note?.step) === "judge-profile").length;

  await step("J12#8", async () => {
    const m = M("every person read once, the one who fails a must-have last");
    ai = await app.standIn.ai({ key: "invented-stand-in-key", answers: { "judge-profile": judge } });
    root = repoCopy();
    const settings = path.join(root, "settings-direct.yaml");
    writeFileSync(
      settings,
      readFileSync(path.join(REPO, "moonshine.settings.yaml"), "utf8")
        .replace(/^(\s*ai-steps:\s*)canned/m, "$1direct")
        .replace(/\{ runner: canned \}/g, "{ runner: direct }")
    );
    const other = await app.startCopy(root, {
      settings,
      databaseUrl: app.databaseUrl,
      env: {
        MOONSHINE_AI_DIRECT_ADDRESS: `${ai.url}/v1`,
        MOONSHINE_AI_DIRECT_KEY: "invented-stand-in-key",
        MOONSHINE_AI_DIRECT_MODEL: "invented-model"
      }
    });
    await app.signIn(page, "R1", { url: other.url }); // opens the app; a second load would cut off its first reads and ask them again
    await expect(L("sbNeed"), m).toBeVisible();
    await L("sbNeed").click();
    await L("needTabPeople").click();
    await expect(L("rowRing"), m).toHaveCount(10);
    expect(asked(), m + " (each person asked once)").toBe(10);
    expect((await ranking()).join(" "), m).toBe("1 3 4 5 6 7 9 10 8 2");
    await expect(L("toCheck"), m).toHaveCount(1);
  });

  await step("J12#9", async () => {
    const m = M("nobody is read again");
    await written();
    await page.reload();
    await L("needTabPeople").click();
    await expect(L("rowRing"), m).toHaveCount(10);
    await reachList("sbNeed", m);
    await editing("Mentoring", m);
    const before = Number(await L("weight").innerText());
    await L("weightMore").click();
    await expect(L("weight"), m).toHaveText(String(before + 5));
    await L("save").click();
    await people(m);
    await expect(L("rowRing"), m).toHaveCount(10);
    expect(asked(), m + " (a reload and a weight ask for nothing, for a person found by a search too)").toBe(10);
  });

  await step("J12#10", async () => {
    const m = M("everyone read again on the new words");
    await reachList("sbNeed", m);
    await editing("Mentoring", m);
    await L("description").fill("Has coached two or more juniors (invented definition)");
    await L("save").click();
    await people(m);
    await expect.poll(asked, { message: m }).toBe(20);
    await expect(L("rowRing"), m).toHaveCount(10);
    await written();
    const doc = JSON.stringify(await stored("data")); // data home: the readings on the person, by need (people[].verdicts)
    expect(doc, m).toContain('"verdicts"');
  });

  await step("J12#11", async () => {
    const m = M("the people of the need have a score");
    await reachList("sbNeedN3", m);
    await expect(L("noScoreLine"), m).toBeVisible();
    await expect(L("confirm"), m).toBeVisible();
    await expect(L("confirmedLine"), m).toHaveCount(0);
    expect(asked(), m + " (nobody read before the criteria are confirmed)").toBe(20);
    await L("confirm").click();
    await expect(page.getByText(/Confirmed on .* by Ilse Marvent/), m).toBeVisible();
    await people(m);
    await expect(L("rowRing"), m).toHaveCount(4); // a score for each of the 4 people
    expect(asked(), m + " (only the 4 people of this need)").toBe(24);
    await written();
    const doc = await stored("x.needs"); // data home: N3 confirmed by R1 with a date (critOK)
    const n3 = deepFind(doc, o => o.id === head.n3 && o.need === N3NAME)[0];
    expect(n3?.critOK?.by, m).toBe("Ilse Marvent");
    expect(Number.isNaN(Date.parse(n3?.critOK?.at ?? "")), m).toBe(false);
  });
});
