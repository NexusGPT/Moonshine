/* J19: Read the team dashboard (docs/JOURNEYS.md J19; rows: docs/test-plan/tests-outreach-team.md).
   Signed in as L1; the Dashboard reads the planted needs, their added people and the conversations of x.inbox.
   Every locator carries its source line. */
import { test, expect, step } from "../lib/journey.ts";
import { scriptOf } from "../../scripts/lib/module-as-script.ts";

// LOC-BEGIN
const LOC = {
  menuDash: {
    sel: '.side .nav a[data-go="o01-dash"]',
    src: "journeys/seed-drives/drive-dash.mjs:31",
    screen: "o01-home",
    pre: []
  },
  tiles: { sel: ".o01ds-t", src: "journeys/seed-drives/drive-dash.mjs:31", screen: "o01-dash", pre: [] },
  funnelValues: {
    sel: ".t-funnel .o01fc .v b",
    src: "journeys/seed-drives/drive-dash.mjs:22",
    screen: "o01-dash",
    pre: []
  },
  funnelSteps: { sel: ".t-funnel .o01fc", src: "journeys/seed-drives/drive-dash.mjs:34", screen: "o01-dash", pre: [] },
  funnelSelected: {
    sel: '.t-funnel .o01fc[data-s-a="1"]',
    src: "journeys/seed-drives/drive-dash.mjs:34",
    screen: "o01-dash",
    pre: []
  },
  statesTile: { sel: ".t-states", src: "journeys/seed-drives/drive-dash.mjs:45", screen: "o01-dash", pre: [] },
  repliesTile: {
    sel: ".t-replies",
    src: "public/app/ui/screen-dash.ts:300 (the class is t-<tile id>, the id replies is in the library at line 67)",
    screen: "o01-dash",
    pre: []
  },
  panel: {
    sel: "aside.o01ds-pn",
    src: "journeys/seed-drives/drive-dash.mjs:34",
    screen: "o01-dash",
    pre: ['.t-funnel .o01fc[data-s-a="1"]']
  },
  panelCount: {
    sel: "aside.o01ds-pn .o01ds-pc",
    src: "journeys/seed-drives/drive-dash.mjs:35",
    screen: "o01-dash",
    pre: ['.t-funnel .o01fc[data-s-a="1"]']
  },
  panelNeedValues: {
    sel: "aside.o01ds-pn .o01ds-nv b",
    src: "journeys/seed-drives/drive-dash.mjs:35",
    screen: "o01-dash",
    pre: ['.t-funnel .o01fc[data-s-a="1"]']
  },
  panelPeopleFirst: {
    sel: "aside.o01ds-pn .o01ds-nb >> nth=0 >> .o01ds-pr",
    src: "journeys/seed-drives/drive-dash.mjs:36",
    screen: "o01-dash",
    pre: ['.t-funnel .o01fc[data-s-a="1"]']
  },
  expand: {
    sel: "aside.o01ds-pn [data-s-full]",
    src: "journeys/seed-drives/drive-dash.mjs:39",
    screen: "o01-dash",
    pre: ['.t-funnel .o01fc[data-s-a="1"]']
  },
  panelFull: {
    sel: "aside.o01ds-pn.full",
    src: "journeys/seed-drives/drive-dash.mjs:41",
    screen: "o01-dash",
    pre: ['.t-funnel .o01fc[data-s-a="1"]', "aside.o01ds-pn [data-s-full]"]
  },
  places: {
    sel: "aside.o01ds-pn .o01ds-pr .o01ds-x",
    src: "journeys/seed-drives/drive-dash.mjs:40",
    screen: "o01-dash",
    pre: ['.t-funnel .o01fc[data-s-a="1"]', "aside.o01ds-pn [data-s-full]"]
  },
  grid: { sel: ".o01ds-g", src: "journeys/seed-drives/drive-dash.mjs:39", screen: "o01-dash", pre: [] },
  memberRow: {
    sel: '.o01ds-mr[data-s-a="1"]',
    src: "journeys/seed-drives/drive-dash.mjs:43",
    screen: "o01-dash",
    pre: []
  },
  memberRowAny: { sel: ".o01ds-mr:not(.th)", src: "public/app/ui/screen-dash.ts:184", screen: "o01-dash", pre: [] },
  memberNeeds: {
    sel: "aside.o01ds-pn .o01ds-nb",
    src: "journeys/seed-drives/drive-dash.mjs:43",
    screen: "o01-dash",
    pre: ['.o01ds-mr[data-s-a="1"]']
  },
  periodWeek: {
    sel: '[data-s-per="week"]',
    src: "journeys/seed-drives/drive-dash.mjs:46",
    screen: "o01-dash",
    pre: []
  },
  splitSource: {
    sel: '[data-s-split="source"]',
    src: "journeys/seed-drives/drive-dash.mjs:47",
    screen: "o01-dash",
    pre: ['[data-s-per="week"]']
  },
  legend: {
    sel: ".o01ds-leg b",
    src: "journeys/seed-drives/drive-dash.mjs:47",
    screen: "o01-dash",
    pre: ['[data-s-per="week"]', '[data-s-split="source"]']
  },
  editBar: { sel: ".o01ds-eh", src: "journeys/seed-drives/drive-dash.mjs:48", screen: "o01-dash", pre: ["key:e"] },
  editTools: { sel: ".o01ds-et", src: "journeys/seed-drives/drive-dash.mjs:48", screen: "o01-dash", pre: ["key:e"] },
  fitText: { sel: "[data-s-fit]", src: "journeys/seed-drives/drive-dash.mjs:48", screen: "o01-dash", pre: ["key:e"] },
  addTileBtn: {
    sel: "[data-s-lib]",
    src: "journeys/seed-drives/drive-dash.mjs:54",
    screen: "o01-dash",
    pre: ["key:e"]
  },
  resetBtn: {
    sel: "[data-s-reset]",
    src: "journeys/seed-drives/drive-dash.mjs:64",
    screen: "o01-dash",
    pre: ["key:e"]
  },
  cancelBtn: {
    sel: "[data-s-cancel]",
    src: "journeys/seed-drives/drive-dash.mjs:63",
    screen: "o01-dash",
    pre: ["key:e"]
  },
  sizeMemberLarge: {
    sel: '[data-s-size="member:l"]',
    src: "journeys/seed-drives/drive-dash.mjs:50",
    screen: "o01-dash",
    pre: ["key:e"]
  },
  memberTile: { sel: ".t-member", src: "journeys/seed-drives/drive-dash.mjs:50", screen: "o01-dash", pre: [] },
  memberLarge: {
    sel: ".o01ds-mb.l",
    src: "journeys/seed-drives/drive-dash.mjs:50",
    screen: "o01-dash",
    pre: ["key:e", '[data-s-size="member:l"]']
  },
  removeWeek: {
    sel: '[data-s-rm="week"]',
    src: "journeys/seed-drives/drive-dash.mjs:53",
    screen: "o01-dash",
    pre: ["key:e"]
  },
  weekTile: { sel: ".t-week", src: "journeys/seed-drives/drive-dash.mjs:53", screen: "o01-dash", pre: [] },
  library: {
    sel: "aside.o01ds-lib",
    src: "journeys/seed-drives/drive-dash.mjs:55",
    screen: "o01-dash",
    pre: ["key:e", "[data-s-lib]"]
  },
  librarySearch: {
    sel: "[data-s-lq]",
    src: "journeys/seed-drives/drive-dash.mjs:56",
    screen: "o01-dash",
    pre: ["key:e", "[data-s-lib]"]
  },
  addRate: {
    sel: '[data-s-add="rate"]',
    src: "journeys/seed-drives/drive-dash.mjs:56",
    screen: "o01-dash",
    pre: ["key:e", "[data-s-lib]"]
  },
  rateTile: {
    sel: ".t-rate",
    src: "journeys/seed-drives/drive-dash.mjs:56",
    screen: "o01-dash",
    pre: ["key:e", "[data-s-lib]", '[data-s-add="rate"]']
  },
  done: { sel: "[data-s-done]", src: "journeys/seed-drives/drive-dash.mjs:62", screen: "o01-dash", pre: ["key:e"] },
  signInNotBuilt: {
    sel: "app.signIn",
    src: "not built: sign-in (runner part L3, docs/TEST-PLAN.md)",
    screen: "none",
    pre: []
  }
};
// LOC-END
const at = (page, k) => page.locator(LOC[k].sel);
let MSG = "";
// every wait for a screen element is inside an expect() with the row's message (rule T14), also the one before a click or a fill
const go = async loc => {
  await expect(loc, MSG).toBeVisible();
  await loc.click();
};
const put = async (loc, text) => {
  await expect(loc, MSG).toBeVisible();
  await loc.fill(text);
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
  closes: "11 December",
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
    r2 = { n: "Jodie Varn", i: "JV", ind: [], rev: 0, rep: 0, int: 0 },
    l1 = { n: "Bram Tollen", i: "BT", me: true, ind: [], rev: 0, rep: 0, int: 0 };
  const D = plantedData(roster).d;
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
    needOf(2, "Product analyst", "Ibervane NV", r2, { found: 4, kept: 0, own: [r2], added: add([6, 7, 8, 9], []) })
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
  await plant.doc("ui.dash", { by: {} }); // the 7 default tiles: no layout chosen yet
  const funnel = async () => (await at(page, "funnelValues").allInnerTexts()).map(Number);

  await step("J19#1", async () => {
    MSG = "J19: expected: the panel of that step";
    // entry: side menu Dashboard (the journey's start); signed in as L1 Bram Tollen once the runner can (L3)
    if (typeof app.signIn === "function") await app.signIn(page, "L1");
    else await page.goto("/app/ui/index.html");
    await go(at(page, "menuDash"));
    await expect(at(page, "tiles"), "J19: expected: the panel of that step (7 tiles)").toHaveCount(7);
    await expect(
      at(page, "funnelSteps"),
      "J19: expected: the panel of that step (the funnel of six steps)"
    ).toHaveCount(6);
    await expect(at(page, "repliesTile"), "J19: expected: the panel of that step (replies waiting 2)").toContainText(
      "2"
    );
    // the funnel's Selected reads the planted 3 (red today: the page draws its own sample)
    await expect.poll(async () => (await funnel())[1], { message: MSG }).toBe(3);
    await expect(at(page, "panel"), "J19: expected: the panel of that step (absent before the click)").toHaveCount(0);
    await go(at(page, "funnelSelected"));
    await expect(at(page, "panel"), MSG).toHaveCount(1);
    expect(
      Number(await at(page, "panelCount").innerText()),
      "J19: expected: the panel of that step (the panel counts the tile's 3, compare M17)"
    ).toBe(3);
  });

  await step("J19#2", async () => {
    MSG = "J19: expected: the panel on the whole area";
    const split = (await at(page, "panelNeedValues").allInnerTexts()).map(Number);
    expect(split, "J19: expected: the panel on the whole area (the split bar by need: N1 2, N2 1)").toEqual([2, 1]);
    expect(
      split.reduce((a, b) => a + b, 0),
      "J19: expected: the panel on the whole area (the needs add up to the tile's 3, compare M2)"
    ).toBe(3);
    await expect(
      at(page, "panelPeopleFirst"),
      "J19: expected: the panel on the whole area (the first need's people: P01 and P02)"
    ).toHaveCount(2);
    await expect(at(page, "panel"), "J19: expected: the panel on the whole area (P01 91)").toContainText(
      roster[0].name
    );
    await expect(
      at(page, "panelFull"),
      "J19: expected: the panel on the whole area (absent before expand)"
    ).toHaveCount(0);
    await go(at(page, "expand"));
    await expect(at(page, "panelFull"), MSG).toHaveCount(1);
  });

  await step("J19#3", async () => {
    MSG = "J19: expected: the tiles again";
    await expect(
      at(page, "places"),
      "J19: expected: the tiles again (the place of each of the 3 people, compare with 3)"
    ).toHaveCount(3);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(at(page, "panel"), MSG).toHaveCount(0);
    await expect(at(page, "tiles"), MSG).toHaveCount(7);
  });

  await step("J19#4", async () => {
    MSG = "J19: expected: the tiles again";
    const row = at(page, "memberRowAny").filter({ hasText: "Ilse Marvent" });
    await expect(at(page, "panel"), "J19: expected: the tiles again (absent before the click)").toHaveCount(0);
    await go(row);
    await expect(at(page, "panel"), "J19: expected: the tiles again (the member beside the tiles)").toHaveCount(1);
    expect(
      Number(await at(page, "panelCount").innerText()),
      "J19: expected: the tiles again (selected 3 = N1 2 + N2 1, compare M17)"
    ).toBe(3);
    await expect(at(page, "memberNeeds"), "J19: expected: the tiles again (her needs N1 and N2)").toHaveCount(2);
    await go(row);
    await expect(at(page, "panel"), MSG).toHaveCount(0);
  });

  await step("J19#5", async () => {
    MSG = "J19: expected: the ribbon split by source";
    await go(at(page, "periodWeek"));
    await expect
      .poll(async () => (await funnel())[1], {
        message: "J19: expected: the ribbon split by source (selected 2 this week)"
      })
      .toBe(2);
    await go(at(page, "splitSource"));
    expect(
      (await at(page, "legend").allInnerTexts()).map(Number),
      "J19: expected: the ribbon split by source (people search 1, CRM 1, compare with the plant)"
    ).toEqual([1, 1]);
  });

  await step("J19#6", async () => {
    MSG = "J19: expected: the tiles in their new sizes";
    await page.keyboard.press("e");
    await expect(at(page, "editBar"), MSG).toHaveCount(1);
    await expect(at(page, "fitText"), "J19: expected: the tiles in their new sizes (Fits one screen)").toContainText(
      "Fits one screen"
    );
    await expect(
      at(page, "editTools"),
      "J19: expected: the tiles in their new sizes (a small bar per tile)"
    ).toHaveCount(7);
    const before = Number(
      await at(page, "memberTile").evaluate(e => getComputedStyle(e).getPropertyValue("--w").trim())
    );
    await go(at(page, "sizeMemberLarge"));
    await expect
      .poll(
        async () =>
          Number(await at(page, "memberTile").evaluate(e => getComputedStyle(e).getPropertyValue("--w").trim())),
        { message: "J19: expected: the tiles in their new sizes (Per member wider than before)" }
      )
      .toBeGreaterThan(before);
    await expect(
      at(page, "weekTile"),
      "J19: expected: the tiles in their new sizes (the week tile before its removal)"
    ).toHaveCount(1);
    await go(at(page, "removeWeek"));
    await expect(at(page, "weekTile"), MSG).toHaveCount(0);
    await expect(at(page, "tiles"), MSG).toHaveCount(6);
  });

  await step("J19#7", async () => {
    MSG = "J19: expected: the new tile on the dashboard";
    await expect(
      at(page, "library"),
      "J19: expected: the new tile on the dashboard (absent before Add a tile)"
    ).toHaveCount(0);
    await page.keyboard.press("a"); // key A in the edit mode opens the library (screen-dash.ts:406)
    await expect(
      at(page, "library"),
      "J19: expected: the new tile on the dashboard (the library beside the tiles)"
    ).toHaveCount(1);
    await put(at(page, "librarySearch"), "Reply rate");
    await go(at(page, "addRate"));
    await go(at(page, "done"));
    await expect(at(page, "rateTile"), MSG).toHaveCount(1);
    await page.reload();
    await expect(
      at(page, "rateTile"),
      "J19: expected: the new tile on the dashboard (after a reload: Reply rate present)"
    ).toHaveCount(1);
    await expect(
      at(page, "memberLarge"),
      "J19: expected: the new tile on the dashboard (after a reload: Per member Large)"
    ).toHaveCount(1);
    await expect(
      at(page, "weekTile"),
      "J19: expected: the new tile on the dashboard (after a reload: the week tile absent)"
    ).toHaveCount(0);
    // read until the page's write has landed (the store writes a moment after the change)
    const mine = async () =>
      Object.values<{ tiles: { id: string; sz?: string }[] }>(
        (await plant.sql("select value from app_state where key = 'ui.dash'"))[0].value.d.by
      )[0];
    await expect
      .poll(async () => (await mine()).tiles.map(t => t.id), {
        message:
          "J19: expected: the new tile on the dashboard (data home ui.dash: the tiles hold Reply rate, no week tile)"
      })
      .toEqual(expect.arrayContaining(["rate"]));
    await expect
      .poll(async () => (await mine()).tiles.map(t => t.id), {
        message: "J19: expected: the new tile on the dashboard (data home ui.dash: no week tile)"
      })
      .not.toContain("week");
    await expect
      .poll(async () => (await mine()).tiles.find(t => t.id === "member")?.sz, {
        message: "J19: expected: the new tile on the dashboard (data home ui.dash: Per member Large)"
      })
      .toBe("l");
  });
});
