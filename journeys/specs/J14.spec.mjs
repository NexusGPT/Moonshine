/* J14 · Read the full profile of a person (docs/JOURNEYS.md J14.1 to J14.7; rows: docs/test-plan/tests-criteria-people.md).
   Signed in: R1 (L3); current need N1 "Data engineer" at Brivane Group, ranked P01 to P10 (the ten invented people of sample/roster.json, in order).
   Planted at the head: P04 (score 80) in sequence S1 with 2 steps done, stopped on his reply in x.inbox; two team notes on P04 by R2;
   P04 not in the CRM; readings of P04 with two marked passages for "Data pipelines". Everything is invented.
   Red first today: J14#1, "J14: expected: Person in a need opens" (no person is signed in; the page draws its own sample need).

   Differences from the plan (findings, listed in HANDOFF.md):
     J14#4  signed 9 December 2026: the screen's sample line "AI not reached: sample shown" (screen-profile.js:41).
     J14#5  data home: the settled table of docs/DATA-MAP.md puts a note on a person in the document ui.person, field notes (screen-person.js:27); the row names the table note.
     J14#6  signed 9 December 2026: "Moonshine would create this candidate record" (screen-profile.js, crm tab);
            the head shows the button "CRM record" (screen-profile.js:98) and the table column "In CRM".
   This step needs a runner part the plan lists as lacking: J14#4 (L9).

   The block between LOC-BEGIN and LOC-END is read by the locator probe (out/probe, not committed): entry =
   [kind, value, "<file>|<token>", screen, built]. built false = of a part not built yet. */

import { test, expect, step } from "../lib/journey.mjs";
import { crmWord } from "../lib/crm-word.mjs";
import { productName } from "../lib/product-name.mjs";

const CRM_WORD = crmWord(process.cwd()); // the CRM product's word, found at run time (journeys/lib/crm-word.mjs); never written here

/*LOC-BEGIN*/
const LOC = {
  sbNeed: [
    "css",
    '.side .o01cl-n:has-text("Data engineer")',
    "shell.js:104|the need line's title, as a person sees it",
    "home",
    true
  ],
  tabPeople: ["css", '[data-s-tab="people"]', "screen-need.js:236|data-s-tab", "need", true],
  tableRow: ["css", ".o01tb.ppl [data-t-row]", "screen-need.js:357|data-t-row", "need-people", true],
  rowName: ["css", ".who .t", "screen-need.js:152|who", "need-people", true],
  rowInCrm: ["css", ".o01ib:not(.o01na)", "screen-need.js:696|o01ib", "need-people", true],
  ring: ["css", ".ring b", "screen-need.js:14|ring", "need-people", true],
  panel: ["css", "aside.o01pn.person", "screen-need.js:324|o01pn", "need-panel", true],
  panelPlace: ["css", "aside.o01pn .o01nt-pg", "screen-need.js:324|o01nt-pg", "need-panel", true],
  expand: [
    "css",
    'aside.o01pn.person [data-go="o01-profile"]',
    'screen-need.js:325|data-go="o01-profile"',
    "need-panel",
    true
  ],
  who: ["css", ".o01pf-who h1", "screen-profile.js:89|o01pf-who", "profile", true],
  scoreCard: ["css", ".o01pf-sc", "screen-profile.js:93|o01pf-sc", "profile", true],
  tabScore: ["css", '.tab[data-pf-tab="score"]', "screen-profile.js:93|data-pf-tab", "profile", true], // .tab: the score card of the head carries data-pf-tab="score" too
  tabActivity: ["css", '.tab[data-pf-tab="activity"]', "screen-profile.js:93|data-pf-tab", "profile", true],
  tabMessages: ["css", '.tab[data-pf-tab="messages"]', "screen-profile.js:93|data-pf-tab", "profile", true],
  tabCrm: ["css", '.tab[data-pf-tab="crm"]', "screen-profile.js:93|data-pf-tab", "profile", true],
  tabNotes: ["css", '.tab[data-pf-tab="notes"]', "screen-profile.js:93|data-pf-tab", "profile", true],
  stepRow: ["css", "[data-sb-step]", "screen-profile.js:412|data-sb-step", "profile", true],
  critOpen: ["css", ".sb-h[data-sb-open]", "screen-profile.js:436|data-sb-open", "profile", true], // .sb-h: a client line of the side bar carries data-sb-open too (shell.js:179)
  see: ["css", ".sb-see[data-pf-pick]", "screen-profile.js:406|sb-see", "profile", true],
  markClear: ["css", ".o01pf-mb [data-pf-pick]", "screen-profile.js:132|o01pf-mb", "profile", true],
  hit: ["css", ".o01pf-prof .o01pf-hit", "screen-profile.js:116|o01pf-hit", "profile", true],
  hits: ["css", "[data-pf-hits]", "screen-profile.js:132|data-pf-hits", "profile", true],
  hitNext: ["css", '[data-pf-hitnav="1"]', "screen-profile.js:132|data-pf-hitnav", "profile", true],
  mustLine: ["text", "Passes the 2 must-haves", "screen-profile.js:81|Passes the", "profile", true],
  draft: ["css", "[data-pf-draft]", "screen-profile.js:195|data-pf-draft", "profile-messages", true],
  write: ["css", "[data-pf-write]", "screen-profile.js:195|data-pf-write", "profile-messages", true],
  sampleLine: [
    "text",
    "AI not reached: sample shown",
    "screen-profile.js:41|AI not reached: sample shown",
    "profile-messages",
    true
  ], // the profile's own sample line (the plan writes "Sample answer: no AI is connected")
  send: ["css", "[data-pf-send]", "screen-profile.js:195|data-pf-send", "profile-messages", true],
  dryMsg: ["css", ".o01pf-msg.dry", "screen-profile.js:199|o01pf-msg", "profile-messages", true],
  dryText: ["text", "Not sent: dry run", "screen-profile.js:199|Not sent: dry run", "profile-messages", true],
  noteBox: ["css", "[data-pf-note]", "screen-profile.js:257|data-pf-note", "profile-notes", true],
  noteAdd: ["css", "[data-pf-addnote]", "screen-profile.js:257|data-pf-addnote", "profile-notes", true],
  crmWould: [
    "text",
    productName() + " would create this candidate record",
    "screen-profile.js:219|would create this candidate record",
    "profile-crm",
    true
  ],
  crmAdd: ["css", ".o01pf-wide[data-pf-crm]", "screen-profile.js:222|o01pf-wide", "profile-crm", true],
  inCrm: ["css", '[data-pf-crm]:has-text("CRM record")', "screen-profile.js:98|CRM record", "profile-crm", true], // signed J14.6: the head shows the button "CRM record"
  nextToast: ["css", "[data-pf-nx]", "screen-profile.js:88|data-pf-nx", "profile", true],
  select: ["css", "[data-pf-select]", "screen-profile.js:95|data-pf-select", "profile", true],
  skip: ["css", "[data-pf-skip]", "screen-profile.js:96|data-pf-skip", "profile", true],
  journalCalls: ["css", "app.journal.calls", "docs/TEST-PLAN.md:27|L9", "runner", false]
};
/*LOC-END*/

const M = (n, t) => `J14: expected: ${t}`;
const NEED = "Data engineer",
  CLIENT = "Brivane Group";
const SCORES = [91, 87, 84, 80, 76, 71, 65, 65, 52, 47];
const NOTE = "Asked for a call on Tuesday";

async function plantHead({ plant, ids }) {
  const people = plant.roster().people.slice(0, 10);
  const n1 = ids.next(),
    seq = ids.next(),
    thread = ids.next();
  /* The criteria as the page stores them (plant.criteria), confirmed, each with a computed rule on the profile's words: the
     page computes every score from these rules (data.js computed, decide.js calc), so the words of each profile give its score:
     P01 to P03 all three scored criteria (100), P04 "Data pipelines" and "Cloud platforms" (50 + 30 = 80), the others less. */
  const found = words => ({
    kind: "calc",
    measure: "found",
    groups: [{ words }],
    steps: [
      { at: 0, s: 0 },
      { at: 1, s: 10 }
    ]
  });
  const crit = (id, name, w, must, words) => ({
    id,
    name,
    must: !!must,
    w,
    def: `${name} (invented definition)`,
    assess: [`Read ${name} (invented rule)`],
    keys: [],
    scale: Array.from({ length: 11 }, (_, n) => [n, `${name}: level ${n} (invented text)`, ""]), // the levels as the sample's stored criteria carry them (sample/state/x.spec.json)
    rule: { parts: [{ ...found(words), ...(must ? { min: 1 } : {}) }], gate: "all", mix: "avg", rules: [] }
  });
  const need = {
    id: n1,
    need: NEED,
    client: CLIENT,
    clientTeam: "Data platform",
    invented: true,
    added: people.map(p => p.id),
    own: [{ n: "Ilse Marvent", i: "IM", me: true }],
    critOK: { at: "2026-12-01T09:00:00Z", by: "Ilse Marvent" },
    crit: [
      crit("m1", "Python in production", 0, true, ["python"]),
      crit("m2", "Works in Dutch", 0, true, ["dutch"]),
      crit("c1", "Data pipelines", 50, false, ["pipeline", "pipelines"]),
      crit("c2", "Cloud platforms", 30, false, ["cloud"]),
      crit("c3", "Mentoring", 20, false, ["mentor", "mentoring"])
    ]
  };
  const p4 = people[3];
  const aboutOf = i =>
    i === 3
      ? "Built data pipelines for two teams in Python (invented). Moved a data pipeline to production on a cloud platform; works in Dutch (invented)."
      : i < 3
        ? "Python and Dutch; pipeline work on a cloud platform; mentoring of juniors (invented)."
        : i < 6
          ? "Python and Dutch; pipeline work; mentoring of juniors (invented)."
          : "Python and Dutch; pipeline work (invented).";
  await plant.doc("x.needs", await plant.criteria([need]));
  /* the sample agency's found people (x.found.<k>, sample/state/x.found.0.json) would join the planted need in the place of
     the sample need: N1's people are the ten planted ones only */
  await plant.sql("delete from app_state where key = 'x.found' or key like 'x.found.%'");
  await plant.data({
    invented: true,
    people: people.map((p, i) => ({
      id: p.id,
      name: p.name,
      headline: p.headline,
      email: p.email,
      score: SCORES[i],
      stage: i === 3 ? "Replied" : "Sourced",
      kept: i === 3,
      bo: false, // P04 kept and stopped on the reply (the stage keys: words.js:39-40; app.js:31)
      about: aboutOf(i),
      /* the two team notes on P04 where the Person page reads and writes them: p.pf[<place of the need>].notes in "data"
       (screen-profile.js:31-35, :253, :368), each { t, at, by: { userId, email } } */
      ...(i === 3
        ? {
            pf: {
              0: {
                st: null,
                out: false,
                seq: null,
                bo: false,
                draft: null,
                sent: [],
                act: [],
                notes: [
                  {
                    t: "Spoke with him in 2025 for another role (invented note)",
                    at: "2026-12-02T10:05:00Z",
                    by: { userId: null, email: "jodie@example.com" }
                  },
                  {
                    t: "Dutch to check before we present (invented note)",
                    at: "2026-12-03T10:05:00Z",
                    by: { userId: null, email: "jodie@example.com" }
                  }
                ]
              }
            }
          }
        : {}),
      judged: {
        [n1]: {
          c1: {
            v: i === 3 ? 7 : 5,
            passages: i === 3 ? ["Built data pipelines for two teams", "Moved a data pipeline to production"] : []
          }
        }
      }
    }))
  });
  await plant.doc("x.inbox", {
    [p4.id]: {
      id: thread,
      need: n1,
      seq: { id: seq, name: "Data engineer first contact", done: 2, stoppedOnReply: true },
      replies: [{ from: p4.name, text: "Thanks, I am open to a call next week", at: "2026-12-08T09:00:00Z" }],
      draft: null,
      dry: []
    }
  });
  await plant.doc("ui.person", {
    notes: {
      [p4.id]: [
        {
          by: "Jodie Varn",
          text: "Spoke with him in 2025 for another role (invented note)",
          at: "2026-12-02T10:05:00Z"
        },
        { by: "Jodie Varn", text: "Dutch to check before we present (invented note)", at: "2026-12-03T10:05:00Z" }
      ]
    }
  });
  return { n1, people, p4, thread };
}

test("J14: Read the full profile of a person", async ({ page, app, ids, plant }) => {
  const head = await plantHead({ plant, ids });
  const L = k => (LOC[k][0] === "css" ? page.locator(LOC[k][1]) : page.getByText(LOC[k][1]));
  const stored = async key => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value;
  const stages = async () => Object.fromEntries(((await stored("data"))?.d?.people ?? []).map(p => [p.id, p.stage]));
  const name4 = head.p4.name,
    name5 = head.people[4].name;
  let tableScore4 = null,
    stagesAtHead = null;

  if (typeof app.signIn === "function") await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html");

  await step("J14#1", async () => {
    const m = M(1, "Person in a need opens");
    await expect(L("sbNeed"), m).toBeVisible();
    await L("sbNeed").click();
    await L("tabPeople").click();
    await expect(L("tableRow"), m).toHaveCount(10);
    tableScore4 = Number(await L("tableRow").nth(3).locator(LOC.ring[1]).innerText());
    stagesAtHead = await stages();
    await expect(L("panel"), m).toHaveCount(0); // absent before the act
    await L("tableRow").nth(3).locator(LOC.rowName[1]).click(); // the fourth person of the table
    await expect(L("panel"), m).toBeVisible();
    await expect(L("panel"), m).toContainText(name4);
    await expect(L("panelPlace"), m).toHaveText("4 of 10");
    await expect(L("who"), m).toHaveCount(0);
    await L("expand").click();
    await expect(L("who"), m).toHaveText(name4); // Person in a need for the planted person
  });

  await step("J14#2", async () => {
    const m = M(2, "the points of each criterion");
    await expect(L("scoreCard"), m).toContainText("80");
    expect(Number(tableScore4), m).toBe(80); // compare: the score ring equals the Need table
    await expect(L("scoreCard"), m).toContainText("Rank 4 of 10");
    await expect(L("mustLine"), m).toBeVisible();
    for (const t of [L("tabScore"), L("tabActivity"), L("tabMessages"), L("tabCrm"), L("tabNotes")])
      await expect(t, m).toBeVisible();
    await expect(L("critOpen"), m).toHaveCount(3);
    const points = (await L("stepRow").allInnerTexts()).map(t => Number((/\+(\d+(?:\.\d+)?)/.exec(t) || [])[1]));
    expect(points.length, m).toBe(3);
    expect(Math.round(points.reduce((a, b) => a + b, 0)), m).toBe(80); // the points add up to the score
    for (const t of await L("critOpen").allInnerTexts()) expect(t, m).toMatch(/weight \d+/);
  });

  await step("J14#3", async () => {
    const m = M(3, "the marks cleared");
    const crit = L("critOpen").filter({ hasText: "Data pipelines" });
    await expect(L("hit"), m).toHaveCount(0);
    await crit.click(); // the criterion opens
    await expect(L("see").first(), m).toBeVisible();
    await L("see").first().click(); // "Show in the profile": the passages are marked
    await expect(L("hit"), m).toHaveCount(2); // two passages marked in the profile
    await expect(L("hits"), m).toContainText("2 passages");
    await L("hitNext").click(); // "next passage" moves to the second
    await expect(L("hit").nth(1), m).toBeInViewport();
    await L("markClear").click(); // the marks are cleared (the cross of the mark bar, the same act as a second click on the criterion)
    await expect(L("hit"), m).toHaveCount(0);
  });

  await step("J14#4", async () => {
    const m = M(4, "the reply shows as a dry run; nothing leaves (messaging connector, dry run)");
    expect(
      typeof app.journal?.calls,
      "J14#4: needs the runner part L9: a journal of the outside calls the server made during a step, per connector"
    ).toBe("function");
    await L("tabMessages").click();
    await expect(page.getByText("Thanks, I am open to a call next week"), m).toBeVisible(); // the reply that stopped the sequence
    await expect(L("draft"), m).toBeVisible();
    await L("write").click(); // the AI step "write a message" drafts the reply
    await expect(L("sampleLine").first(), m).toBeVisible();
    await expect(L("dryMsg"), m).toHaveCount(0);
    await L("send").click();
    await expect(L("dryMsg"), m).toHaveCount(1);
    await expect(L("dryText").first(), m).toBeVisible();
    expect((await app.journal.calls("messaging")).length, m).toBe(0); // the outside-call journal shows 0 sends (L9)
    await page.reload();
    await L("tabMessages").click();
    await expect(L("dryText").first(), m).toBeVisible();
    await expect.poll(async () => JSON.stringify(await stored("x.inbox")), { message: m }).toMatch(/dry/i); // data home: P04's thread with the dry-run message (read until the page's write has landed)
  });

  await step("J14#5", async () => {
    const m = M(5, "the note in the list");
    await L("tabNotes").click();
    await expect(page.getByText("Jodie Varn").first(), m).toBeVisible();
    await expect(page.getByText(NOTE), m).toHaveCount(0); // 2 notes before
    await L("noteBox").fill(NOTE);
    await L("noteAdd").click();
    await expect(page.getByText(NOTE), m).toBeVisible();
    await expect(page.getByText("Ilse Marvent").first(), m).toBeVisible(); // signed by R1
    await page.reload();
    await L("tabNotes").click();
    await expect(page.getByText(NOTE), m).toBeVisible();
    await expect.poll(async () => JSON.stringify(await stored("ui.person")), { message: m }).toContain(NOTE); // data home (settled table): ui.person, field notes (read until the page's write has landed)
  });

  await step("J14#6", async () => {
    const m = M(6, 'the head shows the button "CRM record"; the table\'s column "In CRM" says so');
    await L("tabCrm").click();
    await expect(L("crmWould"), m).toBeVisible();
    await expect(L("inCrm"), m).toHaveCount(0);
    await L("crmAdd").click();
    await expect(L("inCrm").first(), m).toBeVisible();
    await page.reload();
    await L("tabCrm").click();
    await expect(L("inCrm").first(), m).toBeVisible(); // read back from the CRM connector, not the preview
    await expect(L("crmWould"), m).toHaveCount(0);
    const shown = (await page.locator("body").innerText()).toLowerCase();
    expect(shown.includes(CRM_WORD), m).toBe(false); // every word says "CRM", never the product's name (read at run time)
    await expect
      .poll(async () => (await plant.sql("select count(*)::int as n from crm_record"))[0].n, { message: m })
      .toBeGreaterThan(0); // the row's data home: table crm_record (read until the write has landed)
  });

  await step("J14#7", async () => {
    const m = M(7, "the Need page again");
    await expect(L("nextToast"), m).toHaveCount(0); // absent before the key
    await page.keyboard.press("j");
    await expect(L("nextToast"), m).toContainText("Next person: 5 of 10");
    await expect(L("who"), m).toHaveText(name5);
    await expect(L("select"), m).toBeVisible(); // S and X are only shown
    await expect(L("skip"), m).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(L("tableRow"), m).toHaveCount(10);
    /* compare with J14#6: the row's cell of the column "In CRM" holds the in-CRM mark ("In CRM", or "Since <year>" when the record
       has a date, screen-need.js:696), never "Not in the CRM" */
    await expect(L("tableRow").nth(3).locator(LOC.rowInCrm[1]), m).toHaveCount(1); // a text check, as the row's: the column may sit past the table's right edge
    await expect(L("tableRow").nth(3), m).not.toContainText("Not in the CRM");
    await expect.poll(stages, { message: m }).toEqual(stagesAtHead); // J and Escape save nothing
  });
});
