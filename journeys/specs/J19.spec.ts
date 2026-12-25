/* J19: Read the team dashboard.
   Signed in as L1; the Dashboard reads the planted needs, their added people and the conversations of x.inbox.
   Every locator carries its source line. */
import { test, expect, step } from "../lib/journey.ts";
import { scriptOf } from "../../scripts/lib/module-as-script.ts";

// LOC-BEGIN
const LOC = {
  menuDash: { sel: '.side .nav a[data-go="o01-dash"]', src: "public/app/ui/shell.ts", screen: "o01-home", pre: [] },
  figures: { sel: '[data-s-k="step"] b', src: "public/app/ui/dash/tiles.tsx", screen: "o01-dash", pre: [] },
  selected: {
    sel: '[data-s-k="step"][data-s-a="1"]',
    src: "public/app/ui/dash/tiles.tsx",
    screen: "o01-dash",
    pre: []
  },
  headline: { sel: ".o01ds-say", src: "public/app/ui/dash/dashboard.tsx", screen: "o01-dash", pre: [] },
  needRows: { sel: ".o01ds-ndr", src: "public/app/ui/dash/dashboard.tsx", screen: "o01-dash", pre: [] },
  memberRows: { sel: ".o01ds-mr", src: "public/app/ui/dash/dashboard.tsx", screen: "o01-dash", pre: [] },
  panel: {
    sel: "aside.o01ds-pn",
    src: "public/app/ui/dash/panel.tsx",
    screen: "o01-dash",
    pre: ['[data-s-k="step"][data-s-a="1"]']
  },
  panelCount: {
    sel: "aside.o01ds-pn .o01ds-pc",
    src: "public/app/ui/dash/panel.tsx",
    screen: "o01-dash",
    pre: ['[data-s-k="step"][data-s-a="1"]']
  },
  panelClose: {
    sel: "aside.o01ds-pn [data-s-close]",
    src: "public/app/ui/dash/panel.tsx",
    screen: "o01-dash",
    pre: ['[data-s-k="step"][data-s-a="1"]']
  },
  panelNeedValues: {
    sel: "aside.o01ds-pn .o01ds-nv b",
    src: "public/app/ui/dash/panel.tsx",
    screen: "o01-dash",
    pre: ['[data-s-k="step"][data-s-a="1"]']
  },
  panelPeopleFirst: {
    sel: "aside.o01ds-pn .o01ds-nb >> nth=0 >> .o01ds-pr",
    src: "public/app/ui/dash/panel.tsx",
    screen: "o01-dash",
    pre: ['[data-s-k="step"][data-s-a="1"]']
  },
  panelNeeds: {
    sel: "aside.o01ds-pn .o01ds-nb",
    src: "public/app/ui/dash/panel.tsx",
    screen: "o01-dash",
    pre: [".o01ds-mr"]
  },
  onlyMember: {
    sel: 'aside.o01ds-pn footer button:has-text("Show only this")',
    src: "public/app/ui/dash/panel.tsx",
    screen: "o01-dash",
    pre: [".o01ds-mr"]
  },
  everyone: {
    sel: '.o01ds-fil button:has-text("Ilse Marvent")',
    src: "public/app/ui/dash/dashboard.tsx",
    screen: "o01-dash",
    pre: [".o01ds-mr", 'aside.o01ds-pn footer button:has-text("Show only this")']
  },
  splitSource: { sel: '[data-s-split="source"]', src: "public/app/ui/dash/tiles.tsx", screen: "o01-dash", pre: [] },
  legend: { sel: ".o01ds-leg b", src: "public/app/ui/dash/tiles.tsx", screen: "o01-dash", pre: [] },
  periodWeek: { sel: '[data-s-per="week"]', src: "public/app/ui/dash/dashboard.tsx", screen: "o01-dash", pre: [] },
  client: {
    sel: ".o01ds-fil button[aria-haspopup]",
    src: "public/app/ui/dash/dashboard.tsx",
    screen: "o01-dash",
    pre: []
  },
  signInNotBuilt: {
    sel: "app.signIn",
    src: "not built: sign-in (runner part L3)",
    screen: "none",
    pre: []
  }
};
// LOC-END
const at = (page, k) => page.locator(LOC[k].sel);
let MSG = "";
// every wait for a screen element is inside an expect() with the row's message (rule T14), also the one before a click
const go = async loc => {
  await expect(loc, MSG).toBeVisible();
  await loc.click();
};

/* The people document in the shape of the page's own sample file. P01 and P02 are Selected (kept) in N1; the other eight are to review. */
function plantedData(roster) {
  const win: { DATA?: object; DATA_VERSION?: number } = {};
  new Function("window", scriptOf(new URL("../../public/app/_data/data.ts", import.meta.url)))(win);
  const D = JSON.parse(JSON.stringify(win.DATA));
  D.need = { ...D.need, title: "Data engineer", client: "Brivane Group", unit: "Data platform" };
  const SCORES = [91, 87, 84, 80, 76, 71, 65, 65, 52, 47];
  D.people = roster.slice(0, 10).map((r, i) => {
    const p = D.people[i];
    return {
      ...p,
      id: r.id,
      name: r.name,
      short: r.name,
      headline: r.headline,
      current: `${r.headline} at ${r.company}`,
      initials: r.firstName[0] + r.lastName[0],
      positions: [{ ...p.positions[0], title: r.headline, company: r.company, to: "now" }],
      score: SCORES[i],
      rank: i + 1,
      stage: i < 2 ? "Selected" : null,
      kept: i < 2,
      source: "Invented sample profile",
      src: i === 4 ? "crm" : "found"
    }; /* P05 came from the CRM, the others from the people search */
  });
  return { v: win.DATA_VERSION || 1, d: D };
}
const needOf = (i, need, client, own, f) => ({
  need,
  client,
  found: 0,
  new: 0,
  kept: 0,
  contacted: 0,
  replied: 0,
  interview: 0,
  last_run: "today 07:00",
  state: "running",
  own: [own],
  closes: "",
  team: "Data platform",
  mine: true,
  clientTeam: "Data platform",
  submitted: 0,
  i,
  g: i,
  domain: `${client.toLowerCase().replace(/\W+/g, "-")}.example`,
  week: 0,
  tone: "ink",
  col: "#0078d7",
  ...f
});

test("J19: Read the team dashboard", async ({ page, app, ids, plant }) => {
  const roster = plant.roster().people;
  const n = ids.next();
  const r1 = { n: "Ilse Marvent", i: "IM", ind: [], rev: 0, rep: 0, int: 0 },
    r2 = { n: "Jodie Varn", i: "JV", ind: [], rev: 0, rep: 0, int: 0 };
  const D = plantedData(roster).d;
  /* P02 was found three weeks ago and selected yesterday: Home counts the day of the choice */
  D.people[1].o01on = { "0": { 1: new Date(Date.now() - 864e5).toISOString() } };
  await plant.data({ invented: true, people: D.people });
  /* stages over N1 (Selected P01, P02), N2 (Selected P05), N3 (none selected); this week: P01 from the people search, P05 from the CRM.
     The people of a need are its added entries { id, s } (s: the step, 1 Selected), as People and the person page store them (screen-need.ts addedOf). */
  /* each add carries its date (x.found ← J1.2: when the person was found): P01 and P05 this week, the others three weeks ago */
  const ago = days => new Date(Date.now() - days * 864e5).toISOString();
  const add = (ids: number[], sel: number[], week: number[] = []) =>
    ids.map(k => ({ id: roster[k].id, s: sel.includes(k) ? 1 : 0, at: week.includes(k) ? ago(1) : ago(21) }));
  await plant.doc("x.needs", [
    needOf(0, "Data engineer", "Brivane Group", r1, {
      found: 10,
      kept: 2,
      week: 1,
      own: [r1],
      added: add([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [0, 1], [0])
    }),
    needOf(1, "Backend developer", "Brivane Group", r1, {
      found: 3,
      kept: 1,
      week: 1,
      own: [r1],
      added: add([4, 5, 6], [4], [4])
    }),
    needOf(2, "Product analyst", "Ibervane NV", r2, {
      found: 4,
      kept: 0,
      own: [r2],
      closes: "2026-12-01",
      added: add([6, 7, 8, 9], [])
    })
  ]);
  /* 2 replies waiting (P04, P06 on N1): two conversations started on the person (x.inbox made, by identity, real mode) whose status is waiting
     (screen-inbox.ts doc, madeAt and waitIds) */
  const c = person => ({
    unread: false,
    own: 0,
    status: "waiting",
    snooze: null,
    archived: false,
    need: 0,
    added: false,
    person,
    replies: []
  });
  const made = k => ({ id: `nt-${k}-li-0`, p: k, ch: "li", need: 0, who: `id:${roster[k].id}`, mode: "real" });
  await plant.doc("x.inbox", { c: { "nt-3-li-0": c(3), "nt-5-li-0": c(5) }, made: [made(3), made(5)] });
  await plant.doc("x.team", {
    teams: ["Data platform"],
    members: [
      ["m1", "Ilse Marvent", "IM"],
      ["m2", "Jodie Varn", "JV"],
      ["m3", "Bram Tollen", "BT"]
    ].map(([id, nm, i], k) => ({
      id,
      n: nm,
      i,
      role: k === 2 ? "Team lead" : "Member",
      team: "Data platform",
      active: true,
      target: 5,
      ind: [],
      kit: k
    })),
    invites: [],
    rules: { lim: { inv: 40, msg: 40, inm: 40, mail: 40 }, wait: 7, who: 1, free: 2, clients: null, back: [], why: {} },
    seq: n
  });
  await plant.doc("ui.dash", { by: {} }); // no period and no client chosen yet
  const figures = async () => (await at(page, "figures").allInnerTexts()).map(Number);

  await step("J19#1", async () => {
    MSG = "J19: expected: the panel of that step";
    // entry: side menu Dashboard (the journey's start); signed in as L1 Bram Tollen once the runner can (L3)
    if (typeof app.signIn === "function") await app.signIn(page, "L1");
    else await page.goto("/app/ui/index.html");
    await go(at(page, "menuDash"));
    await expect(at(page, "figures"), `${MSG} (the six steps)`).toHaveCount(6);
    await expect(at(page, "headline"), `${MSG} (2 replies wait)`).toContainText("2 people wait for an answer");
    await expect.poll(async () => (await figures())[1], { message: MSG }).toBe(3);
    await expect(at(page, "panel"), `${MSG} (absent before the click)`).toHaveCount(0);
    await expect(
      page.locator('[data-s-k="state"][data-s-a="late"] b'),
      "J19: expected: the one open need past its closing day is counted as overdue"
    ).toHaveText("1");
    await go(at(page, "selected"));
    await expect(at(page, "panel"), MSG).toHaveCount(1);
    expect(Number(await at(page, "panelCount").innerText()), `${MSG} (the panel counts the figure's 3)`).toBe(3);
  });

  await step("J19#2", async () => {
    MSG = "J19: expected: the people behind the figure";
    const split = (await at(page, "panelNeedValues").allInnerTexts()).map(Number);
    expect(split, `${MSG} (by need: N1 2, N2 1, together the figure's 3)`).toEqual([2, 1]);
    await expect(at(page, "panelPeopleFirst"), `${MSG} (the first need's people: P01 and P02)`).toHaveCount(2);
    await expect(at(page, "panel"), `${MSG} (P01)`).toContainText(roster[0].name);
  });

  await step("J19#3", async () => {
    MSG = "J19: expected: the page again";
    await page.keyboard.press("Escape");
    await expect(at(page, "panel"), MSG).toHaveCount(0);
    await expect(at(page, "figures"), MSG).toHaveCount(6);
  });

  await step("J19#4", async () => {
    MSG = "J19: expected: the member beside the page, then the page again";
    const row = at(page, "memberRows").filter({ hasText: "Ilse Marvent" });
    await go(row);
    await expect(at(page, "panel"), MSG).toHaveCount(1);
    expect(Number(await at(page, "panelCount").innerText()), `${MSG} (selected 3 = N1 2 + N2 1)`).toBe(3);
    await expect(at(page, "panelNeeds"), `${MSG} (her needs N1 and N2)`).toHaveCount(2);
    await go(row);
    await expect(at(page, "panel"), MSG).toHaveCount(0);
    await go(row);
    await go(at(page, "onlyMember"));
    await expect(at(page, "needRows"), `${MSG} (only N1 and N2)`).toHaveCount(2);
    await go(at(page, "everyone"));
    await expect(at(page, "needRows"), `${MSG} (every need again)`).toHaveCount(3);
    // the last row is far down the page: its panel opens beside it, not up at the page's top
    await go(at(page, "needRows").last());
    await expect(at(page, "panelClose"), `${MSG} (the panel is in view)`).toBeInViewport();
    await page.keyboard.press("Escape");
  });

  await step("J19#5", async () => {
    MSG = "J19: expected: the figures of this week";
    await go(at(page, "periodWeek"));
    await expect.poll(figures, { message: `${MSG} (P01 and P05 were added and selected)` }).toEqual([2, 2, 0, 0, 0, 0]);
    await go(at(page, "splitSource"));
    await expect(at(page, "legend"), `${MSG} (people search 1, CRM 1)`).toHaveText(["1", "1"]);
  });

  await step("J19#6", async () => {
    MSG = "J19: expected: the figures of one client";
    await expect(at(page, "needRows"), `${MSG} (every need before)`).toHaveCount(3);
    await go(at(page, "client"));
    await go(page.getByRole("option", { name: "Ibervane NV" }));
    await expect(at(page, "needRows"), MSG).toHaveCount(1);
    await expect.poll(figures, { message: `${MSG} (nobody added this week)` }).toEqual([0, 0, 0, 0, 0, 0]);
  });

  await step("J19#7", async () => {
    MSG = "J19: expected: the period and the client kept after a reload";
    // read until the page's write has landed (the store writes a moment after the change)
    await expect
      .poll(
        async () =>
          Object.values((await plant.sql("select value from app_state where key = 'ui.dash'"))[0].value.d.by)[0],
        { message: MSG }
      )
      .toEqual({ per: "week", client: "Ibervane NV", member: "", split: "source" });
    await page.reload();
    await expect(at(page, "needRows"), MSG).toHaveCount(1);
    await expect.poll(figures, { message: MSG }).toEqual([0, 0, 0, 0, 0, 0]);
  });

  await step("J19#8", async () => {
    MSG = "J19: expected: Home counts the people in the week they were selected, and a late need says so";
    await page.goto("/app/ui/index.html?view=o01-home");
    const weeks = page.locator(".o01hm-bars > span");
    await expect(weeks, MSG).toHaveCount(8);
    await expect(weeks.last().locator("b"), `${MSG} (P01, P02 and P05)`).toHaveText("3");
    await expect(weeks.last(), `${MSG} (P05 is from the CRM)`).toHaveAttribute(
      "data-tip",
      /: 2 from .*, 1 from the CRM$/
    );
    await go(page.locator("[data-hm-recent] tr[data-s-open]", { hasText: "Product analyst" }));
    await expect(page.locator("#view"), MSG).toContainText("was due 1 December 2026");
  });
});
