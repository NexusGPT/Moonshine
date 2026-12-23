/* J18: Run the team and its rules of contact (docs/JOURNEYS.md J18; rows: docs/test-plan/tests-outreach-team.md).
   Written before sign-in exists: today no one is signed in, the state routes answer 401 and the Team screen draws its own sample
   members, so the first assertion on the planted member is red (J18#1, the plan's changed red-first step). Every locator carries its source line. */
import { test, expect, step } from "../lib/journey.ts";
import { scriptOf } from "../../scripts/lib/module-as-script.ts";

// LOC-BEGIN
const LOC = {
  menuTeam: {
    sel: '.side .nav a.ni[data-go="o01-team"]',
    src: "public/app/ui/shell.js:16",
    screen: "o01-home",
    pre: []
  },
  menuConnections: {
    sel: '.side .nav a.ni[data-go="o01-connections"]',
    src: "public/app/ui/shell.js:16",
    screen: "o01-team",
    pre: []
  },
  figures: { sel: ".o01tm-k", src: "public/app/ui/screen-team.js:117", screen: "o01-team", pre: [] },
  memberRows: {
    sel: ".o01tm-tr:not(.o01tm-th)",
    src: "journeys/seed-drives/drive-team.mjs:29",
    screen: "o01-team",
    pre: []
  },
  accountDots: { sel: ".o01tm-ac", src: "journeys/seed-drives/drive-team.mjs:31", screen: "o01-team", pre: [] },
  memberPanel: {
    sel: "aside.o01tm-pn",
    src: "journeys/seed-drives/drive-team.mjs:32",
    screen: "o01-team",
    pre: [".o01tm-tr:not(.o01tm-th) >> nth=2"]
  },
  panelName: {
    sel: "aside.o01tm-pn header .tt b",
    src: "journeys/seed-drives/drive-team.mjs:33",
    screen: "o01-team",
    pre: [".o01tm-tr:not(.o01tm-th) >> nth=2"]
  },
  weekChart: {
    sel: "aside .o01tm-bars.o01tm-big i",
    src: "journeys/seed-drives/drive-team.mjs:34",
    screen: "o01-team",
    pre: [".o01tm-tr:not(.o01tm-th) >> nth=2"]
  },
  panelAccounts: {
    sel: "aside .o01tm-ar",
    src: "journeys/seed-drives/drive-team.mjs:34",
    screen: "o01-team",
    pre: [".o01tm-tr:not(.o01tm-th) >> nth=2"]
  },
  panelNeeds: {
    sel: "aside .o01tm-nr",
    src: "journeys/seed-drives/drive-team.mjs:34",
    screen: "o01-team",
    pre: [".o01tm-tr:not(.o01tm-th) >> nth=2"]
  },
  keyFigures: { sel: ".o01tm-ks", src: "public/app/ui/screen-team.js:120", screen: "o01-team", pre: [] },
  invite: { sel: ".o01tm-inv", src: "journeys/seed-drives/drive-team.mjs:39", screen: "o01-team", pre: ["key:i"] },
  send: { sel: "[data-s-send]", src: "public/app/ui/screen-team.js:292", screen: "o01-team", pre: ["key:i"] },
  mail: { sel: "[data-s-mail]", src: "public/app/ui/screen-team.js:283", screen: "o01-team", pre: ["key:i"] },
  roleFirst: { sel: '[data-s-role="0"]', src: "public/app/ui/screen-team.js:284", screen: "o01-team", pre: ["key:i"] },
  shareBoxes: {
    sel: "[data-s-share]",
    src: "journeys/seed-drives/drive-team.mjs:41",
    screen: "o01-team",
    pre: ["key:i"]
  },
  toast: { sel: "#toast", src: "journeys/seed-drives/drive-team.mjs:42", screen: "o01-team", pre: [] },
  tabRules: {
    sel: '.o01tm-tabs [data-s-tab="rules"]',
    src: "journeys/seed-drives/drive-team.mjs:43",
    screen: "o01-team",
    pre: []
  },
  ruleCards: {
    sel: ".o01tm-rc",
    src: "journeys/seed-drives/drive-team.mjs:43",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]']
  },
  editWait: {
    sel: '[data-rule="wait"] [data-s-edit="wait"]',
    src: "journeys/seed-drives/drive-team.mjs:47",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]']
  },
  editor: {
    sel: ".o01tm-ed",
    src: "journeys/seed-drives/drive-team.mjs:46",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]', '[data-rule="wait"] [data-s-edit="wait"]']
  },
  wait14: {
    sel: '[data-s-wait="14"]',
    src: "public/app/ui/screen-team.js:234,234",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]', '[data-rule="wait"] [data-s-edit="wait"]']
  },
  willStop: {
    sel: '[data-rule="wait"] .o01tm-stop .o01tm-mv',
    src: "journeys/seed-drives/drive-team.mjs:47",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]', '[data-rule="wait"] [data-s-edit="wait"]', '[data-s-wait="14"]']
  },
  waitValue: {
    sel: '[data-rule="wait"] .o01tm-tt b',
    src: "journeys/seed-drives/drive-team.mjs:47",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]']
  },
  limitRows: {
    sel: '[data-rule="lim"] .o01tm-lr',
    src: "journeys/seed-drives/drive-team.mjs:46",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]']
  },
  ruledOut: {
    sel: ".o01tm-or",
    src: "journeys/seed-drives/drive-team.mjs:49",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]']
  },
  bringBackRow: {
    sel: ".o01tm-or >> nth=1 >> button",
    src: "journeys/seed-drives/drive-team.mjs:59",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]']
  },
  bringPanel: {
    sel: "aside.o01tm-ro",
    src: "journeys/seed-drives/drive-team.mjs:59",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]', ".o01tm-or >> nth=1 >> button"]
  },
  reason: {
    sel: "[data-s-reason]",
    src: "public/app/ui/screen-team.js:270",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]', ".o01tm-or >> nth=1 >> button"]
  },
  broughtBack: {
    sel: ".o01tm-done",
    src: "journeys/seed-drives/drive-team.mjs:60",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]', ".o01tm-or >> nth=1 >> button", "key:b"]
  },
  backRow: {
    sel: ".o01tm-or.o01tm-bk2",
    src: "journeys/seed-drives/drive-team.mjs:60",
    screen: "o01-team",
    pre: ['.o01tm-tabs [data-s-tab="rules"]', ".o01tm-or >> nth=1 >> button", "key:b"]
  },
  connTabTeam: {
    sel: '[data-cn-tab="team"]',
    src: "public/app/ui/screen-connections.js (the tabs of the page head)",
    screen: "o01-connections",
    pre: []
  },
  connMemberRows: {
    sel: ".o01cn-trw:not(.th)",
    src: "journeys/seed-drives/drive-connections.mjs:56",
    screen: "o01-connections&state=team",
    pre: []
  },
  connNeedsAttention: {
    sel: '[data-cn-tf="need"]',
    src: "journeys/seed-drives/drive-connections.mjs:57",
    screen: "o01-connections&state=team",
    pre: []
  },
  connRemind: {
    sel: "[data-cn-remind]",
    src: "journeys/seed-drives/drive-connections.mjs:58",
    screen: "o01-connections&state=team",
    pre: ['[data-cn-tf="need"]']
  },
  connToast: {
    sel: ".toast, #toast",
    src: "journeys/seed-drives/drive-connections.mjs:54",
    screen: "o01-connections",
    pre: []
  },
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

const SCORES = [91, 87, 84, 80, 76, 71, 65, 65, 52, 47];
/* The people document in the shape of the page's own sample file; the last two people work at the client of the need (the client rule rules them out). */
function plantedData(roster, ruledOutNames) {
  const win: { DATA?: object } = {};
  new Function("window", scriptOf(new URL("../../public/app/_data/data.js", import.meta.url)))(win);
  const D = JSON.parse(JSON.stringify(win.DATA));
  D.need = { ...D.need, title: "Data engineer", client: "Brivane Group", unit: "Data platform" };
  D.people = roster.slice(0, 10).map((r, i) => {
    const out = i >= 8 ? ruledOutNames[i - 8] : null;
    const name = out || r.name,
      company = out ? "Brivane Group" : r.company,
      [f, l] = name.split(" ");
    const p = D.people[i];
    return {
      ...p,
      id: r.id,
      name,
      short: name,
      headline: r.headline,
      current: `${r.headline} at ${company}`,
      initials: f[0] + l[0],
      positions: [{ ...p.positions[0], title: r.headline, company, to: "now" }],
      score: SCORES[i],
      rank: i + 1,
      stage: "Contacted",
      kept: true,
      source: "Invented sample profile"
    };
  });
  return D;
}
const need1 = me => ({
  need: "Data engineer",
  client: "Brivane Group",
  found: 10,
  new: 0,
  kept: 6,
  contacted: 4,
  replied: 1,
  interview: 0,
  last_run: "today 07:00",
  state: "running",
  own: [me],
  closes: "11 December",
  team: "Data platform",
  mine: true,
  clientTeam: "Data platform",
  submitted: 0,
  i: 0,
  g: 0,
  domain: "brivane-group.example",
  week: 2,
  tone: "ink",
  col: "#0078d7"
});
// "14 December" or "14 Dec" to a day number of the current year, to compare two dates of "What it will stop"
const dayNo = s => {
  const m = /(\d{1,2})\s+([A-Za-z]{3})/.exec(s);
  if (!m) throw new Error(`dayNo: no day and month in "${s}"`);
  return (
    Date.UTC(
      new Date().getFullYear(),
      ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[2].toLowerCase()),
      Number(m[1])
    ) / 86400000
  );
};

test("J18: Run the team and its rules of contact", async ({ page, app, ids, plant }) => {
  const roster = plant.roster().people;
  const n = ids.next();
  const names = ["Hugo Strandel", "Lena Morrow"]; // P11 and P12, invented, with the current employer Brivane Group
  const members = [
    ["m0", "Noor Example", "NE", "Team lead"],
    ["m1", "Ilse Marvent", "IM", "Member"],
    ["m2", "Jodie Varn", "JV", "Member"],
    ["m3", "Bram Tollen", "BT", "Team lead"]
  ].map(([id, nm, i, role], k) => ({
    id,
    n: nm,
    i,
    role,
    team: "Data platform",
    active: true,
    target: role === "Team lead" ? 0 : 5,
    ind: [],
    kit: k,
    ...(role === "Team lead" ? { partner: true } : {})
  }));
  const me = { n: "Bram Tollen", i: "BT", me: true, ind: [], rev: 0, rep: 0, int: 0 };
  await plant.doc("data", plantedData(roster, names));
  await plant.doc("x.needs", [need1(me)]);
  await plant.doc("x.team", {
    teams: ["Data platform"],
    members,
    invites: [],
    seq: n,
    rules: { lim: { inv: 40, msg: 40, inm: 40, mail: 40 }, wait: 7, who: 1, free: 2, clients: null, back: [], why: {} }
  });
  const seqId = `seq-${n}`;
  await plant.doc("x.sequences", {
    list: [
      {
        id: seqId,
        name: "Data engineer first contact",
        need: 0,
        own: [0],
        state: "active",
        people: 10,
        sent: 14,
        replied: 1,
        steps: [
          { ch: "inv", d: 0, b: "Hello {first}" },
          { ch: "msg", d: 7, b: "A second message for {first}", cond: "Once the invitation is accepted" }
        ]
      }
    ],
    enrolled: { [seqId]: roster.slice(0, 2).map(p => p.id) },
    runs: {},
    tests: []
  }); // second messages due for P01 and P02
  const acc = (kind, state) => ({
    kind,
    state,
    real: false,
    paused: false,
    lim: [80, 150, 150],
    rules: { spread: true, wait: true }
  });
  // x.connections is a person's own document, one row per person (server/app/routes/v3/state.ts PERSONAL): L1's own, under the
  // test identity L1 signs in with (journeys/lib/signin.ts CAST.L1.fixture); R2 has none, so R2's accounts read not connected
  await plant.doc("own/partner-helene/x.connections", {
    accounts: { li: acc("linkedin", "off"), ol: acc("outlook", "off"), bd: acc("crm", "ok"), pd: acc("people", "ok") },
    log: [],
    range: "7 days",
    team: "Data platform"
  }); // R2's messaging account not connected
  const team = async () => (await plant.sql("select value from app_state where key = 'x.team'"))[0].value.d;

  await step("J18#1", async () => {
    MSG = "J18: expected: the member beside the list";
    // entry: side menu Setup > Team (shell.js:14); signed in as L1 Bram Tollen through the runner's sign-in once it exists (L3)
    if (typeof app.signIn === "function") await app.signIn(page, "L1");
    else await page.goto("/app/ui/index.html");
    /* The signed-in Team screen reads the people of the team from the server's members and memberships (GET /api/screens/team),
       not from x.team: R1 and R2 are planted there, in the team the sign-in made (signed J18.1: "the members" of the team). */
    const teamRow = (await plant.sql("select id from team where not sample order by id limit 1"))[0];
    expect(teamRow, "J18: expected: the member beside the list (a team made by the sign-in)").toBeTruthy();
    for (const [id, nm] of [
      ["member-plant-r1", "Ilse Marvent"],
      ["member-plant-r2", "Jodie Varn"]
    ]) {
      await plant.sql(
        "insert into member (id, identity, identity_kind, name, unit, sample) values ($1, $2, 'nexus', $3, null, false) on conflict (id) do nothing",
        [id, `${id}-identity`, nm]
      );
      await plant.sql(
        "insert into membership (id, member_id, team_id, role, effective_from, sample) values ($1, $2, $3, 'member', current_date, false) on conflict (id) do nothing",
        [`mem-${id}`, id, teamRow.id]
      );
    }
    await go(at(page, "menuTeam"));
    await expect(at(page, "figures"), "J18: expected: the member beside the list (5 figures)").toHaveCount(5);
    // the planted members are in the list (red today: the page draws its own sample team)
    await expect(at(page, "memberRows").filter({ hasText: "Ilse Marvent" }), MSG).toHaveCount(1);
    await expect(
      at(page, "memberPanel"),
      "J18: expected: the member beside the list (absent before the click)"
    ).toHaveCount(0);
    await go(at(page, "memberRows").filter({ hasText: "Ilse Marvent" }));
    await expect(at(page, "memberPanel"), MSG).toHaveCount(1);
    await expect(at(page, "panelName"), MSG).toHaveText("Ilse Marvent");
  });

  await step("J18#2", async () => {
    MSG = "J18: expected: the list again";
    await expect(at(page, "weekChart"), "J18: expected: the list again (the week chart)").toHaveCount(5);
    await expect(
      at(page, "panelAccounts"),
      "J18: expected: the list again (the accounts with today's use)"
    ).not.toHaveCount(0);
    const first = await at(page, "panelName").innerText();
    await page.keyboard.press("j");
    await expect(at(page, "panelName"), "J18: expected: the list again (J moves to the next member)").not.toHaveText(
      first
    );
    await page.keyboard.press("k");
    await expect(at(page, "panelName"), "J18: expected: the list again (K moves back)").toHaveText(first);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(at(page, "memberPanel"), MSG).toHaveCount(0);
    await expect(at(page, "keyFigures"), MSG).toBeVisible();
  });

  await step("J18#3", async () => {
    MSG = "J18: expected: the member listed as invited; nothing leaves";
    expect(
      typeof app.journal?.calls,
      "J18#3: needs the runner part L9: the journal of the outside calls the server made, per connector"
    ).toBe("function");
    await expect(
      at(page, "invite"),
      "J18: expected: the member listed as invited; nothing leaves (absent before key I)"
    ).toHaveCount(0);
    await page.keyboard.press("i");
    await expect(at(page, "invite"), MSG).toHaveCount(1);
    await expect(
      at(page, "send"),
      "J18: expected: the member listed as invited; nothing leaves (Send is off before the address)"
    ).toBeDisabled();
    await put(at(page, "mail"), "new.member@example.com");
    await expect(at(page, "send"), MSG).toBeEnabled();
    await go(at(page, "roleFirst"));
    await go(at(page, "send"));
    await expect(at(page, "toast"), MSG).toContainText("dry run");
    await expect(at(page, "memberRows").filter({ hasText: "new.member@example.com" }), MSG).toContainText("nvited");
    expect(
      (await app.journal?.calls("messaging"))?.length,
      "J18: expected: the member listed as invited; nothing leaves (no send in the journal)"
    ).toBe(0);
    await page.reload();
    await expect(
      at(page, "memberRows").filter({ hasText: "new.member@example.com" }),
      "J18: expected: the member listed as invited; nothing leaves (after a reload)"
    ).toHaveCount(1);
    await expect
      .poll(async () => JSON.stringify((await team()).invites), {
        message:
          "J18: expected: the member listed as invited; nothing leaves (data home x.team: the invited member and the role)"
      })
      .toContain("new.member@example.com"); // read until the page's write has landed
  });

  await step("J18#4", async () => {
    MSG = "J18: expected: the rule editor";
    await go(at(page, "tabRules"));
    await expect(at(page, "ruleCards"), "J18: expected: the rule editor (4 rule cards)").toHaveCount(4);
    await expect(at(page, "limitRows").first(), "J18: expected: the rule editor (daily limit 40)").toContainText("40");
    await expect(at(page, "waitValue"), "J18: expected: the rule editor (wait 7 days)").toHaveText("7 days");
    await expect(at(page, "editor"), "J18: expected: the rule editor (absent before Change)").toHaveCount(0);
    await go(at(page, "editWait"));
    await expect(at(page, "editor"), MSG).toHaveCount(1);
  });

  await step("J18#5", async () => {
    MSG = "J18: expected: the card shows 14 days";
    await go(at(page, "wait14"));
    await expect(
      at(page, "willStop"),
      "J18: expected: the card shows 14 days (What it will stop: the second messages of P01 and P02)"
    ).toHaveCount(2);
    for (const line of await at(page, "willStop").allInnerTexts()) {
      const days = line.match(/\d{1,2}\s+[A-Za-z]{3}[a-z]*/g) || [];
      expect(
        days.length,
        "J18: expected: the card shows 14 days (old and new date on each line)"
      ).toBeGreaterThanOrEqual(2);
      expect(
        dayNo(days[1]) - dayNo(days[0]),
        "J18: expected: the card shows 14 days (each new date is 7 days after the old one, compare M2)"
      ).toBe(7);
    }
    await page.keyboard.press("Enter");
    await expect(at(page, "editor"), MSG).toHaveCount(0);
    await expect(at(page, "waitValue"), MSG).toHaveText("14 days");
    await page.reload();
    await go(at(page, "tabRules"));
    await expect(
      at(page, "waitValue"),
      "J18: expected: the card shows 14 days (after a reload: 14, not the settings file's value)"
    ).toHaveText("14 days");
    await expect
      .poll(async () => (await team()).rules.wait, {
        message: "J18: expected: the card shows 14 days (data home x.team: the wait is 14)"
      })
      .toBe(14); // read until the page's write has landed
  });

  await step("J18#6", async () => {
    MSG = "J18: expected: the person is back in the need";
    await expect(
      at(page, "ruledOut").filter({ hasText: "Lena Morrow" }),
      "J18: expected: the person is back in the need (the client rule lists P12 with her employer)"
    ).toHaveCount(1);
    await go(at(page, "ruledOut").filter({ hasText: "Lena Morrow" }).locator("button"));
    await expect(
      at(page, "bringPanel"),
      "J18: expected: the person is back in the need (the person beside the rules)"
    ).toHaveCount(1);
    await put(at(page, "reason"), "Left that client in November");
    await expect(
      at(page, "broughtBack"),
      "J18: expected: the person is back in the need (absent before B)"
    ).toHaveCount(0);
    /* the reason is typed in a field, where B is a letter: Escape leaves the field (public/app/_kit/app.js: Escape while typing blurs), then B */
    await page.keyboard.press("Escape");
    await page.keyboard.press("b");
    await expect(at(page, "broughtBack"), MSG).toHaveCount(1);
    await expect(at(page, "backRow"), MSG).toHaveCount(1);
    await page.reload();
    await go(at(page, "tabRules"));
    await expect(at(page, "backRow"), "J18: expected: the person is back in the need (after a reload)").toHaveCount(1);
    // read until the page's write has landed (the store writes a moment after the change)
    const id = roster[9].id;
    await expect
      .poll(async () => (await team()).rules.back, {
        message: "J18: expected: the person is back in the need (data home x.team: P12 brought back)"
      })
      .toContain(id);
    await expect
      .poll(async () => (await team()).rules.why?.[id]?.reason, {
        message: "J18: expected: the person is back in the need (data home x.team: the reason)"
      })
      .toBe("Left that client in November");
    await expect
      .poll(async () => (await team()).rules.why?.[id]?.scope, {
        message: "J18: expected: the person is back in the need (data home x.team: for this need)"
      })
      .toBe("Data engineer");
    await expect
      .poll(
        async () =>
          ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"].includes(
            (await plant.sql("select value from app_state where key = 'data'"))[0].value.d.people.find(p => p.id === id)
              ?.stage
          ),
        {
          message: "J18: expected: the person is back in the need (status home data: her step is one of the six words)"
        }
      )
      .toBe(true);
  });

  await step("J18#7", async () => {
    MSG = "J18: expected: the reminder shows as a dry run";
    expect(
      typeof app.journal?.calls,
      "J18#7: needs the runner part L9: the journal of the outside calls the server made, per connector"
    ).toBe("function");
    await go(at(page, "menuConnections"));
    await go(at(page, "connTabTeam"));
    await expect(
      at(page, "connMemberRows"),
      "J18: expected: the reminder shows as a dry run (one line per member)"
    ).toHaveCount(4);
    await go(at(page, "connNeedsAttention"));
    await expect(
      at(page, "connMemberRows").filter({ hasText: "Jodie Varn" }),
      "J18: expected: the reminder shows as a dry run (R2 under Needs attention)"
    ).toHaveCount(1);
    await go(at(page, "connMemberRows").filter({ hasText: "Jodie Varn" }));
    await expect(
      at(page, "connToast"),
      "J18: expected: the reminder shows as a dry run (absent before Remind)"
    ).not.toContainText("dry run");
    await expect(
      at(page, "connRemind"),
      'J18: expected: the reminder shows as a dry run (the button "Remind")'
    ).toHaveText(/^Remind/); // signed J18.7 "Remind": the button reads "Remind to sign in" or "Remind to connect" (screen-connections.js:612)
    await go(at(page, "connRemind"));
    await expect(at(page, "connToast"), MSG).toContainText("Not sent: dry run");
    expect(
      (await app.journal?.calls("messaging"))?.length,
      "J18: expected: the reminder shows as a dry run (no send in the journal)"
    ).toBe(0);
  });
});
