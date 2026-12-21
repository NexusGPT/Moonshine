/* J15: Follow up with a sequence (docs/JOURNEYS.md J15; rows: docs/test-plan/tests-outreach-team.md).
   Written before sign-in exists: today no one is signed in, the state routes answer 401 and the page draws its own sample,
   so the first assertion on the planted sequence is red (J15#1). Every locator below carries its source line (rule: nothing is a guess). */
import { readFileSync } from "node:fs";
import { test, expect, step } from "../lib/journey.mjs";
import { scriptOf } from "../../scripts/lib/module-as-script.mjs";

// LOC-BEGIN
const LOC = {
  menuSequences: {
    sel: '.side .nav a.ni[data-go="o01-sequences"]',
    src: "public/app/ui/shell.js:16",
    screen: "o01-home",
    pre: []
  },
  kpiBox: { sel: ".o01sq-k", src: "public/app/ui/screen-sequences.js:195", screen: "o01-sequences", pre: [] },
  limits: { sel: ".o01sq-lim", src: "public/app/ui/screen-sequences.js:203", screen: "o01-sequences", pre: [] },
  row: { sel: "[data-sq-row]", src: "public/app/ui/screen-sequences.js:209", screen: "o01-sequences", pre: [] },
  panel: {
    sel: "aside.o01sq-pn",
    src: "public/app/ui/screen-sequences.js:218",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]']
  },
  panelSteps: {
    sel: "aside.o01sq-pn .o01sq-mini li",
    src: "public/app/ui/screen-sequences.js:218",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]']
  },
  panelNext: {
    sel: "aside.o01sq-pn .o01pl .li",
    src: "public/app/ui/screen-sequences.js:218",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]']
  },
  expand: {
    sel: "aside.o01sq-pn [data-sq-open]",
    src: "public/app/ui/screen-sequences.js:218",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]']
  },
  timelineStep: {
    sel: ".o01sq-st",
    src: "public/app/ui/screen-sequences.js:251",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0"]
  },
  wait: {
    sel: ".o01sq-wp",
    src: "journeys/seed-drives/drive-sequences.mjs:44",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0"]
  },
  editStep2: {
    sel: '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0',
    src: "public/app/ui/screen-sequences.js:251",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0"]
  },
  editor: {
    sel: ".o01sq-ed",
    src: "journeys/seed-drives/drive-sequences.mjs:52",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  channels: {
    sel: "[data-sq-ch]",
    src: "public/app/ui/screen-sequences.js:466",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  days: {
    sel: "[data-sq-days]",
    src: "public/app/ui/screen-sequences.js:316",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  daysPlus: {
    sel: '[data-sq-d="1"]',
    src: "public/app/ui/screen-sequences.js:316",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  varButtons: {
    sel: "[data-sq-var]",
    src: "public/app/ui/screen-sequences.js:319",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  varCompany: {
    sel: '[data-sq-var="company"]',
    src: "public/app/ui/screen-sequences.js:319",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  varChip: {
    sel: ".o01sq-tx .o01sq-var",
    src: "public/app/ui/screen-sequences.js:320",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  charCount: {
    sel: "[data-sq-cnt] b",
    src: "public/app/ui/screen-sequences.js:308",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  stepList: {
    sel: ".o01sq-slw",
    src: "public/app/ui/screen-sequences.js:310",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  previewBtn: {
    sel: ".o01sq-ed > footer [data-sq-prev]",
    src: "journeys/seed-drives/drive-sequences.mjs:52",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  preview: {
    sel: ".o01sq-pv",
    src: "journeys/seed-drives/drive-sequences.mjs:55",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0',
      ".o01sq-ed > footer [data-sq-prev]"
    ]
  },
  previewDry: {
    sel: ".o01sq-pv .o01sq-dry",
    src: "public/app/ui/screen-sequences.js:331",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0',
      ".o01sq-ed > footer [data-sq-prev]"
    ]
  },
  previewFilled: {
    sel: ".o01sq-pv .o01sq-bub .o01sq-fv",
    src: "public/app/ui/screen-sequences.js:331",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0',
      ".o01sq-ed > footer [data-sq-prev]"
    ]
  },
  looksRight: {
    sel: "[data-sq-okpv]",
    src: "public/app/ui/screen-sequences.js:344",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0',
      ".o01sq-ed > footer [data-sq-prev]"
    ]
  },
  stepChecked: {
    sel: ".o01sq-si.on.ok",
    src: "public/app/ui/screen-sequences.js:310",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0',
      ".o01sq-ed > footer [data-sq-prev]",
      "[data-sq-okpv]"
    ]
  },
  allSteps: {
    sel: "[data-sq-back]",
    src: "public/app/ui/screen-sequences.js:322",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '.o01sq-st >> nth=1 >> [data-sq-step="1"] >> nth=0'
    ]
  },
  tabPeople: {
    sel: '[data-sq-tab="people"]',
    src: "public/app/ui/screen-sequences.js:244",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0"]
  },
  personRow: {
    sel: "[data-sq-pp]",
    src: "public/app/ui/screen-sequences.js:273",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0", '[data-sq-tab="people"]']
  },
  filterAll: {
    sel: '[data-sq-flt="all"]',
    src: "public/app/ui/screen-sequences.js:271",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0", '[data-sq-tab="people"]']
  },
  filterDue: {
    sel: '[data-sq-flt="due"]',
    src: "public/app/ui/screen-sequences.js:271",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0", '[data-sq-tab="people"]']
  },
  filterWait: {
    sel: '[data-sq-flt="wait"]',
    src: "public/app/ui/screen-sequences.js:271",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0", '[data-sq-tab="people"]']
  },
  filterStop: {
    sel: '[data-sq-flt="stop"]',
    src: "public/app/ui/screen-sequences.js:271",
    screen: "o01-sequences",
    pre: ['[data-sq-row="s1"]', "aside.o01sq-pn [data-sq-open] >> nth=0", '[data-sq-tab="people"]']
  },
  stopBtn: {
    sel: "[data-sq-stopp]:not([disabled])",
    src: "public/app/ui/screen-sequences.js:287",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '[data-sq-tab="people"]',
      "[data-sq-pp] >> nth=5"
    ]
  },
  personOn: {
    sel: "[data-sq-pp].on",
    src: "public/app/ui/screen-sequences.js:273",
    screen: "o01-sequences",
    pre: [
      '[data-sq-row="s1"]',
      "aside.o01sq-pn [data-sq-open] >> nth=0",
      '[data-sq-tab="people"]',
      "[data-sq-pp] >> nth=5"
    ]
  },
  newSheet: {
    sel: ".o01sq-nw",
    src: "journeys/seed-drives/drive-sequences.mjs:63",
    screen: "o01-sequences",
    pre: ["key:n"]
  },
  readyCard: {
    sel: ".o01sq-rc2",
    src: "journeys/seed-drives/drive-sequences.mjs:64",
    screen: "o01-sequences",
    pre: ["key:n"]
  },
  readyPick: {
    sel: '[data-sq-pick="r1"]',
    src: "public/app/ui/screen-sequences.js:361",
    screen: "o01-sequences",
    pre: ["key:n"]
  },
  useBtn: {
    sel: "[data-sq-use]",
    src: "public/app/ui/screen-sequences.js:378",
    screen: "o01-sequences",
    pre: ["key:n", '[data-sq-pick="r1"]']
  },
  guide: {
    sel: ".o01sq-guide",
    src: "public/app/ui/screen-sequences.js:235",
    screen: "o01-sequences",
    pre: ["key:n", '[data-sq-pick="r1"]', "[data-sq-use]"]
  },
  guideNow: {
    sel: ".o01sq-gp.now",
    src: "public/app/ui/screen-sequences.js:233",
    screen: "o01-sequences",
    pre: ["key:n", '[data-sq-pick="r1"]', "[data-sq-use]"]
  },
  guideCheckBtn: {
    sel: ".o01sq-guide [data-sq-step]",
    src: "public/app/ui/screen-sequences.js:235",
    screen: "o01-sequences",
    pre: ["key:n", '[data-sq-pick="r1"]', "[data-sq-use]"]
  },
  markChecked: {
    sel: "[data-sq-ok]",
    src: "public/app/ui/screen-sequences.js:322",
    screen: "o01-sequences",
    pre: ["key:n", '[data-sq-pick="r1"]', "[data-sq-use]", ".o01sq-guide [data-sq-step]"]
  },
  guideAddPeople: {
    sel: ".o01sq-guide [data-sq-addp]",
    src: "public/app/ui/screen-sequences.js:235",
    screen: "o01-sequences",
    pre: [
      "key:n",
      '[data-sq-pick="r1"]',
      "[data-sq-use]",
      ".o01sq-guide [data-sq-step]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]"
    ]
  },
  addSheet: {
    sel: ".o01sq-as",
    src: "journeys/seed-drives/drive-sequences.mjs:69",
    screen: "o01-sequences",
    pre: [
      "key:n",
      '[data-sq-pick="r1"]',
      "[data-sq-use]",
      ".o01sq-guide [data-sq-step]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      ".o01sq-guide [data-sq-addp]"
    ]
  },
  addCount: {
    sel: "[data-sq-addn]",
    src: "public/app/ui/screen-sequences.js:353",
    screen: "o01-sequences",
    pre: [
      "key:n",
      '[data-sq-pick="r1"]',
      "[data-sq-use]",
      ".o01sq-guide [data-sq-step]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      ".o01sq-guide [data-sq-addp]"
    ]
  },
  addTick: {
    sel: "[data-sq-addt]",
    src: "public/app/ui/screen-sequences.js:529",
    screen: "o01-sequences",
    pre: [
      "key:n",
      '[data-sq-pick="r1"]',
      "[data-sq-use]",
      ".o01sq-guide [data-sq-step]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      ".o01sq-guide [data-sq-addp]"
    ]
  },
  addStart: {
    sel: "[data-sq-addok]",
    src: "public/app/ui/screen-sequences.js:353",
    screen: "o01-sequences",
    pre: [
      "key:n",
      '[data-sq-pick="r1"]',
      "[data-sq-use]",
      ".o01sq-guide [data-sq-step]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      ".o01sq-guide [data-sq-addp]"
    ]
  },
  addDry: {
    sel: ".o01sq-as footer .muted",
    src: "public/app/ui/screen-sequences.js:352",
    screen: "o01-sequences",
    pre: [
      "key:n",
      '[data-sq-pick="r1"]',
      "[data-sq-use]",
      ".o01sq-guide [data-sq-step]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      ".o01sq-guide [data-sq-addp]"
    ]
  },
  reasonPop: {
    sel: "[data-rs-pop]",
    src: "journeys/seed-drives/drive-sequences.mjs:29",
    screen: "o01-sequences",
    pre: [
      "key:n",
      '[data-sq-pick="r1"]',
      "[data-sq-use]",
      ".o01sq-guide [data-sq-step]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      "[data-sq-ok]",
      ".o01sq-guide [data-sq-addp]",
      "[data-sq-addok]"
    ]
  },
  head: {
    sel: ".o01sq-hd",
    src: "public/app/ui/screen-sequences.js:239",
    screen: "o01-sequences",
    pre: ["key:n", '[data-sq-pick="r1"]', "[data-sq-use]"]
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
// stage words of the settings file; P04 has replied, which stops him in the sequence
const STAGES = [
  "Contacted",
  "Contacted",
  "Contacted",
  "Replied",
  "Contacted",
  "Contacted",
  "Selected",
  "Selected",
  "Selected",
  "Selected"
];

/* The people document: the shape of the page's own sample file (public/app/_data/data.js), with the people of sample/roster.json. */
function plantedData(roster, needTitle) {
  const win = {};
  new Function("window", scriptOf(new URL("../../public/app/_data/data.js", import.meta.url)))(win);
  const D = JSON.parse(JSON.stringify(win.DATA));
  D.need = { ...D.need, title: needTitle, client: "Brivane Group", unit: "Data platform" };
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
      stage: STAGES[i],
      kept: STAGES[i] !== "Sourced",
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

test("J15: Follow up with a sequence", async ({ page, app, ids, plant }) => {
  const roster = plant.roster().people;
  const P = roster.slice(0, 10); // P01 to P10 of the plan, in the roster's order
  const seqId = `seq-${ids.next()}`;
  const S1_NAME = "Data engineer first contact";
  const WAIT_TEXT = "Wait 3 days, once the invitation is accepted";
  const me = { n: "Ilse Marvent", i: "IM", me: true, ind: [], rev: 0, rep: 1, int: 0 };
  // plant at the head (rule T3): the people, the need, the sequence S1 with its 10 enrolments, the reply of P04, the daily limit
  /* the sample agency's found people (x.found.<k>, sample/state/x.found.0.json; read at load, data.js:526-531) would join
     the planted people of N1 as ten more people; the planted world holds only P01 to P10 */
  await plant.sql("delete from app_state where key = 'x.found' or key like 'x.found.%'");
  await plant.doc("data", plantedData(roster, "Data engineer"));
  await plant.doc("x.needs", [need1(me)]);
  await plant.doc("x.sequences", {
    list: [
      {
        id: seqId,
        name: S1_NAME,
        need: 0,
        own: [0],
        state: "active",
        people: 10,
        sent: 14,
        replied: 1,
        steps: [
          { ch: "inv", d: 0, b: "Hello {first}, we look for a {title} at {company}. Can we connect?" },
          { ch: "msg", d: 3, b: "Thank you for connecting, {first}.", cond: "Once the invitation is accepted" },
          { ch: "out", d: 4, b: "Hello {first}, a short mail about the {title} role.", subj: "{title}" }
        ]
      }
    ],
    enrolled: { [seqId]: P.map(p => p.id) },
    runs: { [seqId]: { [P[3].id]: { steps: { 0: { ch: "inv" } }, stopped: true } } },
    tests: []
  });
  await plant.doc("x.inbox", {
    c: {
      "p04-reply": {
        unread: false,
        own: 0,
        status: "waiting",
        snooze: null,
        archived: false,
        need: 0,
        added: false,
        person: 3,
        replies: []
      }
    }
  });
  await plant.doc("x.team", {
    teams: ["Data platform"],
    members: [
      {
        id: "m0",
        n: "Ilse Marvent",
        i: "IM",
        role: "Member",
        team: "Data platform",
        active: true,
        target: 5,
        ind: [],
        kit: 0
      }
    ],
    invites: [],
    rules: { lim: { inv: 40, msg: 40, inm: 40, mail: 40 }, wait: 7, who: 1, free: 2, clients: null, back: [], why: {} },
    seq: 0
  });

  await step("J15#1", async () => {
    MSG = "J15: expected: the sequence opens beside the list";
    // entry: side menu Outreach > Sequences (shell.js:12). Signed in as R1 through the runner's sign-in once it exists (L3).
    if (typeof app.signIn === "function") await app.signIn(page, "R1");
    else await page.goto("/app/ui/index.html");
    await expect(
      at(page, "menuSequences"),
      "J15: expected: the sequence opens beside the list (the menu entry Outreach > Sequences)"
    ).toBeVisible();
    await go(at(page, "menuSequences"));
    await expect(at(page, "kpiBox"), "J15: expected: the sequence opens beside the list (four numbers)").toHaveCount(4);
    await expect(
      at(page, "limits"),
      "J15: expected: the sequence opens beside the list (the limits of the week)"
    ).toBeVisible();
    // the planted S1 is in the list (red today: the page draws its own sample)
    await expect(
      page.locator("[data-sq-row]", { hasText: S1_NAME }),
      "J15: expected: the sequence opens beside the list"
    ).toHaveCount(1);
    const peopleK = await at(page, "kpiBox").first().locator("b.num").innerText();
    const rowPeople = await at(page, "row").locator(".r.num").first().innerText();
    expect(
      Number(peopleK),
      "J15: expected: the sequence opens beside the list (people = the rows' people, compare M17)"
    ).toBe(Number(rowPeople));
    await expect(
      at(page, "panel"),
      "J15: expected: the sequence opens beside the list (absent before the click)"
    ).toHaveCount(0);
    await go(page.locator("[data-sq-row]", { hasText: S1_NAME }));
    await expect(at(page, "panel"), "J15: expected: the sequence opens beside the list").toHaveCount(1);
  });

  await step("J15#2", async () => {
    MSG = "J15: expected: the sequence on the whole area";
    await expect(
      at(page, "panelSteps"),
      "J15: expected: the sequence on the whole area (3 steps and the stop line in the panel)"
    ).toHaveCount(4);
    await expect(
      at(page, "timelineStep"),
      "J15: expected: the sequence on the whole area (absent before expand)"
    ).toHaveCount(0);
    await go(at(page, "expand").first());
    await expect(at(page, "timelineStep"), "J15: expected: the sequence on the whole area").toHaveCount(4);
  });

  await step("J15#3", async () => {
    MSG = "J15: expected: the step editor";
    // the wait line draws "Wait <b>3 days</b>" and its condition in its own <em> (screen-sequences.js:253)
    const [waitWords, waitCond] = WAIT_TEXT.split(", ");
    await expect(
      at(page, "wait").filter({ hasText: waitWords }).locator("em"),
      "J15: expected: the step editor (the timeline holds the wait)"
    ).toHaveText(new RegExp(`^${waitCond}$`, "i"));
    await expect(at(page, "editor"), "J15: expected: the step editor (absent before Edit)").toHaveCount(0);
    await go(at(page, "editStep2"));
    await expect(at(page, "editor"), "J15: expected: the step editor").toHaveCount(1);
  });

  await step("J15#4", async () => {
    MSG = "J15: expected: the step with its new wait";
    await expect(at(page, "channels"), "J15: expected: the step with its new wait (four channels)").toHaveCount(4);
    await expect(at(page, "varButtons"), "J15: expected: the step with its new wait (6 variables)").toHaveCount(6);
    await expect(at(page, "days"), "J15: expected: the step with its new wait (3 days before)").toHaveText("3 days");
    const before = Number(await at(page, "charCount").first().innerText());
    await go(at(page, "daysPlus"));
    await go(at(page, "varCompany"));
    await expect(at(page, "days"), "J15: expected: the step with its new wait").toHaveText("4 days");
    await expect(
      at(page, "stepList").first(),
      "J15: expected: the step with its new wait (Wait 4 days in the list of steps)"
    ).toContainText("4 days");
    expect(
      Number(await at(page, "charCount").first().innerText()),
      "J15: expected: the step with its new wait (the character count grows)"
    ).toBeGreaterThan(before);
    await page.evaluate(() => window.moonshine.AppStore.flush()); // the store writes its changes grouped, 0.4 s after the last one (store.js:128)
    await page.reload();
    // a reload draws the list of sequences: the sequence is opened again (row, expand) and its timeline read
    await go(page.locator("[data-sq-row]", { hasText: S1_NAME }));
    await go(at(page, "expand").first());
    await expect(at(page, "wait").nth(0), "J15: expected: the step with its new wait (after a reload)").toContainText(
      "Wait 4 days"
    );
    await go(at(page, "editStep2")); // back in the editor of step 2, where J15.5 begins
    await expect(at(page, "editor"), "J15: expected: the step with its new wait (the editor again)").toHaveCount(1);
    const rows = await plant.sql("select value from app_state where key = $1", ["x.sequences"]);
    const s1 = rows[0].value.d.list.find(s => s.id === seqId);
    expect(s1.steps[1].d, "J15: expected: the step with its new wait (data home x.sequences: wait 4)").toBe(4);
    expect(
      s1.steps[1].b,
      "J15: expected: the step with its new wait (data home x.sequences: the variable in the text)"
    ).toContain("{company}");
  });

  await step("J15#5", async () => {
    MSG = "J15: expected: the step marked checked";
    expect(
      typeof app.journal?.calls,
      "J15#5: needs the runner part L9: the journal of the outside calls the server made, per connector"
    ).toBe("function");
    await expect(at(page, "preview"), "J15: expected: the step marked checked (absent before Preview)").toHaveCount(0);
    await go(at(page, "previewBtn"));
    await expect(
      at(page, "previewFilled").first(),
      "J15: expected: the step marked checked (the message filled for P01)"
    ).toBeVisible();
    await expect(page.locator(".o01sq-pv"), "J15: expected: the step marked checked (P01 by name)").toContainText(
      P[0].firstName
    );
    await expect(at(page, "previewDry"), "J15: expected: the step marked checked (Not sent: dry run)").toContainText(
      "Not sent: dry run"
    );
    expect(
      (await app.journal.calls("messaging")).length,
      "J15: expected: the step marked checked (no send in the journal)"
    ).toBe(0);
    await go(at(page, "looksRight"));
    await expect(at(page, "stepChecked"), "J15: expected: the step marked checked").toHaveCount(1);
  });

  await step("J15#6", async () => {
    MSG = 'J15: expected: the person shows "Stopped by you"';
    await go(at(page, "allSteps"));
    await go(at(page, "tabPeople"));
    await expect(at(page, "personRow"), 'J15: expected: the person shows "Stopped by you" (the 10 people)').toHaveCount(
      10
    );
    const row = page.locator("[data-sq-pp]", { hasText: P[5].name });
    await expect(row, 'J15: expected: the person shows "Stopped by you" (absent before the stop)').not.toContainText(
      "Stopped"
    );
    await go(row);
    await go(at(page, "stopBtn"));
    await expect(page.locator("[data-sq-pp].on"), 'J15: expected: the person shows "Stopped by you"').toContainText(
      "Stopped by you"
    );
    await go(at(page, "filterStop"));
    await expect(
      at(page, "personRow"),
      'J15: expected: the person shows "Stopped by you" (the filter Stopped lists P04 and P06)'
    ).toHaveCount(2);
    await page.evaluate(() => window.moonshine.AppStore.flush()); // the store writes its changes grouped, 0.4 s after the last one (store.js:128)
    await page.reload();
    // a reload draws the list of sequences: the sequence and its tab People are opened again
    await go(page.locator("[data-sq-row]", { hasText: S1_NAME }));
    await go(at(page, "expand").first());
    await go(at(page, "tabPeople"));
    await expect(
      page.locator("[data-sq-pp]", { hasText: P[5].name }),
      'J15: expected: the person shows "Stopped by you" (after a reload)'
    ).toContainText("Stopped by you");
    const rows = await plant.sql("select value from app_state where key = $1", ["x.sequences"]);
    expect(
      rows[0].value.d.runs[seqId][P[5].id].stopped,
      'J15: expected: the person shows "Stopped by you" (data home x.sequences: P06 stopped)'
    ).toBe(true);
  });

  await step("J15#7", async () => {
    MSG = "J15: expected: the draft opens";
    await expect(at(page, "newSheet"), "J15: expected: the draft opens (absent before key N)").toHaveCount(0);
    await page.keyboard.press("n");
    await expect(at(page, "newSheet"), "J15: expected: the draft opens (New sequence)").toHaveCount(1);
    await expect(
      at(page, "readyCard"),
      "J15: expected: the draft opens (6 ready sequences, the first one picked)"
    ).toHaveCount(6);
    await go(at(page, "readyPick"));
    await expect(at(page, "useBtn"), "J15: expected: the draft opens (Use this sequence)").toBeEnabled();
    await expect(at(page, "guide"), "J15: expected: the draft opens (absent before Use this sequence)").toHaveCount(0);
    await go(at(page, "useBtn"));
    await expect(at(page, "head"), "J15: expected: the draft opens").toContainText("Draft");
  });

  await step("J15#8", async () => {
    MSG = 'J15: expected: "N of N checked"';
    await expect(at(page, "guideNow"), 'J15: expected: "N of N checked" (the guide at 0 of N)').toContainText(
      "0 of 4 checked"
    );
    await go(at(page, "guideCheckBtn"));
    for (let k = 0; k < 4; k++) await go(at(page, "markChecked")); // one mark per step: the draft of the first ready sequence has 4 steps
    await expect(at(page, "guide"), 'J15: expected: "N of N checked"').toContainText("4 of 4 checked");
  });

  await step("J15#9", async () => {
    MSG = "J15: expected: the people are in the sequence, every send a dry run";
    expect(
      typeof app.journal?.calls,
      "J15#9: needs the runner part L9: the journal of the outside calls the server made, per connector"
    ).toBe("function");
    expect(
      typeof app.clock?.runJob,
      "J15#9: needs the runner part L7: the app's clock and timer (run the sequence's sends now)"
    ).toBe("function");
    await go(at(page, "guideAddPeople"));
    await expect(
      at(page, "addSheet"),
      "J15: expected: the people are in the sequence, every send a dry run (the people of N1)"
    ).toHaveCount(1);
    await expect(
      at(page, "addCount"),
      "J15: expected: the people are in the sequence, every send a dry run (9 ticked, P04 left out)"
    ).toHaveText("9");
    await expect(
      at(page, "addDry"),
      "J15: expected: the people are in the sequence, every send a dry run (step 1 goes today in dry run)"
    ).toContainText("dry run");
    await go(at(page, "addTick").nth(9)); // P10 unticked by the test
    await go(at(page, "addStart"));
    // signed J15.9: after "Start" a window asks a reason (screen-sequences.js:495, drive-sequences.mjs:28); the person gives it
    await expect(
      at(page, "reasonPop"),
      "J15: expected: the people are in the sequence, every send a dry run (a window asks a reason)"
    ).toHaveCount(1);
    await go(page.locator("[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input").first());
    await page.keyboard.type("Invented reason");
    await go(page.locator("[data-rs-pop] [data-rs-ok]"));
    await expect(
      at(page, "personRow"),
      "J15: expected: the people are in the sequence, every send a dry run"
    ).toHaveCount(8);
    await app.clock.runJob("sequences"); // the job of the due steps (server/app/schedule/index.mjs:17): the sends run now, every one a dry run
    expect(
      (await app.journal.calls("messaging")).length,
      "J15: expected: the people are in the sequence, every send a dry run (no send in the journal)"
    ).toBe(0);
    await page.evaluate(() => window.moonshine.AppStore.flush()); // the page's grouped writes reach the database (store.js:128)
    const rows = await plant.sql("select value from app_state where key = $1", ["x.sequences"]);
    const mine = rows[0].value.d.list.find(s => s.id !== seqId);
    expect(
      rows[0].value.d.enrolled[mine.id].length,
      "J15: expected: the people are in the sequence, every send a dry run (data home x.sequences: 8 people)"
    ).toBe(8);
    expect(
      rows[0].value.d.enrolled[mine.id],
      "J15: expected: the people are in the sequence, every send a dry run (P04 not in it)"
    ).not.toContain(P[3].id);
  });
});
