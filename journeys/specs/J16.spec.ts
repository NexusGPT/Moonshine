/* J16: Answer in the Inbox.
   Written before sign-in exists: today no one is signed in, the state routes answer 401 and the page draws its own sample,
   so the first assertion on the planted waiting rows is red (J16#1). Every locator carries its source line. */
import { test, expect, step } from "../lib/journey.ts";
import { scriptOf } from "../../scripts/lib/module-as-script.ts";

// LOC-BEGIN
const MENU = '.side .nav a.ni[data-go="o01-inbox"]';
const LOC = {
  menuInbox: { sel: MENU, src: "public/app/ui/shell.ts:12", screen: "o01-home", pre: [] },
  list: { sel: "[data-ib-list]", src: "public/app/ui/inbox/list.tsx", screen: "o01-inbox", pre: [] },
  rows: {
    sel: "[data-ib-list] [data-s-th]",
    src: "public/app/ui/inbox/list.tsx",
    screen: "o01-inbox",
    pre: []
  },
  turnMe: {
    sel: '[data-s-turn="me"]',
    src: "public/app/ui/inbox/inbox.tsx",
    screen: "o01-inbox",
    pre: []
  },
  yourTurn: {
    sel: '[data-ib-list] [data-ib-turn="me"]',
    src: "public/app/ui/inbox/parts.tsx",
    screen: "o01-inbox",
    pre: []
  },
  personGroup: { sel: "[data-s-fold]", src: "public/app/ui/inbox/list.tsx", screen: "o01-inbox", pre: [] },
  conversation: { sel: "[data-ib-conversation]", src: "public/app/ui/inbox/thread.tsx", screen: "o01-inbox", pre: [] },
  convName: { sel: "[data-ib-top] .ms-open", src: "public/app/ui/inbox/thread.tsx", screen: "o01-inbox", pre: [] },
  stateLine: {
    sel: "[data-ib-conversation] .o01ib-stands",
    src: "public/app/ui/inbox/parts.tsx",
    screen: "o01-inbox",
    pre: []
  },
  needChip: { sel: "[data-ib-chip]", src: "public/app/ui/inbox/thread.tsx", screen: "o01-inbox", pre: [] },
  colleagueLetter: {
    sel: '[data-ib-by="colleague"]',
    src: "public/app/ui/inbox/parts.tsx",
    screen: "o01-inbox",
    pre: ['[data-s-th="rietje"]']
  },
  profileOpen: { sel: ".o01ib-who [data-s-prof]", src: "public/app/ui/inbox/thread.tsx", screen: "o01-inbox", pre: [] },
  profile: {
    sel: ".o01ib-profile",
    src: "public/app/ui/inbox/profile.tsx",
    screen: "o01-inbox",
    pre: [".o01ib-who [data-s-prof]"]
  },
  profileRing: {
    sel: ".o01ib-profile [data-ib-needs] .num",
    src: "public/app/ui/inbox/profile.tsx",
    screen: "o01-inbox",
    pre: [".o01ib-who [data-s-prof]"]
  },
  profileCriteria: {
    sel: ".o01ib-profile [data-ib-crit]",
    src: "public/app/ui/inbox/profile.tsx",
    screen: "o01-inbox",
    pre: [".o01ib-who [data-s-prof]"]
  },
  draftBtn: {
    sel: "[data-ib-box] [data-s-draft]",
    src: "public/app/ui/inbox/composer.tsx",
    screen: "o01-inbox",
    pre: []
  },
  draftText: { sel: "[data-s-text]", src: "public/app/ui/inbox/composer.tsx", screen: "o01-inbox", pre: [] },
  draftOn: {
    sel: '[data-ib-box="draft"]',
    src: "public/app/ui/inbox/composer.tsx",
    screen: "o01-inbox",
    pre: ["key:u"]
  },
  draftReasons: {
    sel: '[data-ib-box="draft"] [data-ib-why]',
    src: "public/app/ui/inbox/composer.tsx",
    screen: "o01-inbox",
    pre: ["key:u"]
  },
  draftDry: {
    sel: '[data-ib-box="draft"] [data-ib-goes]',
    src: "public/app/ui/inbox/composer.tsx",
    screen: "o01-inbox",
    pre: ["key:u"]
  },
  sampleAnswer: {
    sel: "[data-ai-sample]",
    src: "public/app/ui/inbox/composer.tsx",
    screen: "o01-inbox",
    pre: ["key:u"]
  },
  sendBtn: { sel: "[data-s-send]", src: "public/app/ui/inbox/composer.tsx", screen: "o01-inbox", pre: ["key:u"] },
  dryLetter: {
    sel: "[data-ib-conversation] [data-ib-dry]",
    src: "public/app/ui/inbox/parts.tsx",
    screen: "o01-inbox",
    pre: ["key:u", "[data-s-send]"]
  },
  dryLetterLabel: {
    sel: "[data-ib-conversation] [data-ib-dry] .o01ib-dry",
    src: "public/app/ui/inbox/parts.tsx",
    screen: "o01-inbox",
    pre: ["key:u", "[data-s-send]"]
  },
  doneBtn: { sel: "[data-s-done]", src: "public/app/ui/inbox/thread.tsx", screen: "o01-inbox", pre: [] },
  application: {
    sel: '[data-s-th="fahd"]',
    src: "public/app/ui/inbox/list.tsx",
    screen: "o01-inbox",
    pre: []
  },
  noNeedChip: {
    sel: '[data-ib-chip="none"]',
    src: "public/app/ui/inbox/thread.tsx",
    screen: "o01-inbox",
    pre: ['[data-s-th="fahd"]']
  },
  cvCard: {
    sel: "[data-ib-conversation] [data-ib-file]",
    src: "public/app/ui/inbox/parts.tsx",
    screen: "o01-inbox",
    pre: ['[data-s-th="fahd"]']
  },
  addToNeed: {
    sel: ".o01ib-profile [data-s-add]",
    src: "public/app/ui/inbox/profile.tsx",
    screen: "o01-inbox",
    pre: ['[data-s-th="fahd"]', "[data-ib-chip]"]
  },
  needOption: {
    sel: "[data-s-pick]",
    src: "public/app/ui/inbox/windows.tsx",
    screen: "o01-inbox",
    pre: ['[data-s-th="fahd"]', "[data-ib-chip]", ".o01ib-profile [data-s-add]"]
  },
  addOk: {
    sel: "[data-s-addok]",
    src: "public/app/ui/inbox/windows.tsx",
    screen: "o01-inbox",
    pre: ['[data-s-th="fahd"]', "[data-ib-chip]", ".o01ib-profile [data-s-add]"]
  },
  profileNeeds: {
    sel: ".o01ib-profile [data-ib-needs]",
    src: "public/app/ui/inbox/profile.tsx",
    screen: "o01-inbox",
    pre: [".o01ib-who [data-s-prof]"]
  },
  readingZone: {
    sel: "#view h1",
    src: "public/app/ui/inbox/inbox.tsx",
    screen: "o01-inbox",
    pre: []
  },
  seeEvery: {
    sel: "[data-ib-every]",
    src: "public/app/ui/inbox/inbox.tsx",
    screen: "o01-inbox&state=empty",
    pre: ['[data-s-turn="me"]']
  },
  figuresRow: {
    sel: ".o01ib-k",
    src: "public/app/ui/screen-inbox.ts:4 (the screen has no row of figures: listed)",
    screen: "o01-inbox",
    pre: []
  },
  applicationsTab: {
    sel: '[data-s-tab="apps"]',
    src: "public/app/ui/screen-inbox.ts:138 (no tab Applications, the group is New people: listed)",
    screen: "o01-inbox",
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
function plantedData(roster, applicant) {
  const win: { DATA?: object } = {};
  new Function("window", scriptOf(new URL("../../public/app/_data/data.ts", import.meta.url)))(win);
  const D = JSON.parse(JSON.stringify(win.DATA));
  D.need = { ...D.need, title: "Data engineer", client: "Brivane Group", unit: "Data platform" };
  const who = roster.slice(0, 10).map((r, i) => (i === 2 ? applicant : r)); // the application of the sample is the person at place 2
  D.people = who.map((r, i) => {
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
      stage: i === 2 ? "Sourced" : "Contacted",
      kept: i !== 2,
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

test("J16: Answer in the Inbox", async ({ page, app, ids, plant }) => {
  const roster = plant.roster().people;
  const n = ids.next();
  const petra = {
    id: `applicant-${n}`,
    name: "Petra Quillane",
    firstName: "Petra",
    lastName: "Quillane",
    headline: "Data engineer",
    company: "Brivane"
  }; // P30, invented
  const P04 = roster[3],
    P06 = roster[5]; // P04 and P06 of the plan: the people of the sample threads "dragos" and "esra" (screen-inbox.ts:33, places 3 and 5)
  const me = { n: "Ilse Marvent", i: "IM", me: true, ind: [], rev: 0, rep: 1, int: 0 };
  await plant.doc("data", plantedData(roster, petra));
  // the open need with its criteria where the page's writer stores them (plant.criteria, as J13 and J25): the fit of an application
  // asks the AI step with the open needs and their criteria (screen-inbox.ts fitAsk)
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
      { ...need1(me), crit: [crit("c1", "Data pipelines", 60), crit("c2", "Cloud platforms", 40)] }
    ])
  );
  // x.inbox keeps only the state of each conversation (screen-inbox.ts:96): waiting on R1: P04 and P06; the application waits for nobody yet; the rest answered
  // each conversation stores its person's id as the page stores it when a thread is started (screen-inbox.ts whoOf: "id:<p.id>")
  // the Inbox stores who holds a conversation and who wrote by their member id: both recruiters have an account first
  await app.signIn(page, "R2");
  await app.signOut(page);
  await app.signIn(page, "R1");
  const idOf = async (name: string) => (await plant.sql("select id from member where name = $1", [name]))[0]?.id;
  const R1 = await idOf("Ilse Marvent"),
    R2 = await idOf("Jodie Varn");
  const placed = roster.slice(0, 10).map((r, i) => (i === 2 ? petra : r));
  const answered0 = {
    unread: false,
    own: R1,
    status: "answered",
    snooze: null,
    archived: false,
    need: 0,
    added: false,
    replies: []
  };
  const answeredBy = person => ({ ...answered0, person, who: "id:" + placed[person].id });
  const waiting = person => ({ ...answeredBy(person), status: "waiting" });
  // the messages of the three waiting conversations (signed J16.3: the reply, an earlier contact by a colleague; J16.5: the application with its CV)
  const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
  const dragosMsgs = [
    { by: R2, at: ago(400), t: `Hello ${P04.firstName}, a client looks for a data engineer. Open to talk?` },
    { by: "them", at: ago(390), t: "Not now, thank you." },
    {
      by: R1,
      at: ago(30),
      t: `Hello ${P04.firstName}, Brivane Group is looking for a Data engineer. Open to a short call?`
    },
    { by: "them", at: ago(5), t: "Is it a fixed role, and how many days in the office?" }
  ];
  const esraMsgs = [
    { by: R1, at: ago(28), t: `Hello ${P06.firstName}, Brivane Group is looking for a Data engineer. Open to a call?` },
    { by: "them", at: ago(3), t: "Happy to talk. Thursday or Friday morning works for me." }
  ];
  const fahdMsgs = [{ by: "them", at: ago(2), t: "Hello, I apply for data roles. My CV is attached." }];
  await plant.doc("x.inbox", {
    c: {
      dragos: { ...waiting(3), msgs: dragosMsgs },
      esra: { ...waiting(5), msgs: esraMsgs },
      fahd: {
        ...waiting(2),
        own: null,
        need: null,
        msgs: fahdMsgs,
        application: { via: "Website form", at: ago(2), file: ["petra-quillane-cv.pdf, 2 pages", "180 KB"] }
      },
      amelie: answeredBy(8),
      bernard: answeredBy(1),
      steven: answeredBy(9),
      kevin: answeredBy(4),
      ronny: answeredBy(6),
      reginald: answeredBy(0),
      rietje: { ...answeredBy(7), own: R2 }
    }
  });

  const waitingN = async () => Number(await at(page, "list").getAttribute("data-n-me"));
  await step("J16#1", async () => {
    MSG = "J16: expected: the waiting rows";
    // entry: side menu Outreach > Inbox (shell.ts:12), as R1
    await page.goto("/app/ui/index.html");
    await go(at(page, "menuInbox"));
    await expect(at(page, "list"), "J16: expected: the waiting rows (the list)").toBeVisible();
    await expect(
      page.locator('[data-s-th="rietje"] [data-held]'),
      "J16: expected: the waiting rows (a colleague's conversation names the colleague)"
    ).toHaveAttribute("aria-label", "Held by Jodie Varn");
    // the two waiting people are the planted P04 and P06 (red today: the page draws its own sample people)
    // one list, one row per conversation (signed J16.1); each planted person holds one conversation
    await expect(at(page, "rows").filter({ hasText: P04.name }), "J16: expected: the waiting rows").toHaveCount(1);
    await expect(at(page, "rows").filter({ hasText: P06.name }), "J16: expected: the waiting rows (P06)").toHaveCount(
      1
    );
    await expect(
      at(page, "yourTurn").filter({ hasText: "Your turn" }),
      "J16: expected: the waiting rows (waiting on you 2)"
    ).toHaveCount(2);
    // signed J16.1: no figures on top; the waiting rows are reached by "My turn"
    await go(at(page, "turnMe"));
    await expect(
      at(page, "yourTurn").filter({ hasText: "Your turn" }),
      "J16: expected: the waiting rows (the filter My turn shows 2 rows)"
    ).toHaveCount(2);
  });

  await step("J16#2", async () => {
    MSG = "J16: expected: the conversation opens beside the list";
    const names = await page.locator("[data-ib-list] [data-s-th] .o01ib-name b").allInnerTexts();
    expect(
      names.indexOf(P04.name),
      "J16: expected: the conversation opens beside the list (P04, the longest wait, first)"
    ).toBeLessThan(names.indexOf(P06.name));
    const wait = (id: string) => page.locator(`[data-s-th="${id}"] [data-ib-late]`);
    await expect(wait("dragos"), "J16: expected: how long P04 has waited").toHaveText("5 h");
    await expect(wait("esra"), "J16: expected: how long P06 has waited").toHaveText("3 h");
    const bar = async (id: string) => (await wait(id).locator("i").boundingBox())?.width ?? 0;
    expect(await bar("dragos"), "J16: expected: the longer wait has the longer bar").toBeGreaterThan(await bar("esra"));
    await expect(
      at(page, "conversation"),
      "J16: expected: the conversation opens beside the list (absent before the click)"
    ).toHaveCount(0);
    await go(at(page, "rows").first());
    await expect(at(page, "conversation"), "J16: expected: the conversation opens beside the list").toHaveCount(1);
    await expect(at(page, "convName"), "J16: expected: the conversation opens beside the list (P04's own)").toHaveText(
      P04.name
    );
    // the need keeps P04 at Contacted; the reply of 5 hours ago moves them on
    await go(page.getByRole("button", { name: "Profile", exact: true }));
    await expect(at(page, "profileNeeds"), "J16: expected: a person who replied stands at Replied").toContainText(
      "Replied"
    );
    await go(page.getByRole("button", { name: "Profile", exact: true }));
  });

  await step("J16#3", async () => {
    MSG = "J16: expected: the draft box";
    await expect(
      at(page, "colleagueLetter"),
      "J16: expected: the draft box (the earlier contact by Jodie Varn)"
    ).not.toHaveCount(0);
    await expect(at(page, "draftOn"), "J16: expected: the draft box (absent before key U)").toHaveCount(0);
    await page.keyboard.press("u");
    await expect(at(page, "draftOn"), "J16: expected: the draft box").toHaveCount(1);
    await expect(
      at(page, "sampleAnswer").first(),
      "J16: expected: the draft box (Sample answer line beside the reading)"
    ).toContainText("Sample answer");
  });

  await step("J16#4", async () => {
    MSG = 'J16: expected: a dashed "dry run" message shows; the person still waits until E';
    expect(
      typeof app.journal?.calls,
      "J16#4: needs the runner part L9: the journal of the outside calls the server made, per connector"
    ).toBe("function");
    const before = await waitingN();
    await expect(
      at(page, "draftReasons"),
      'J16: expected: a dashed "dry run" message shows; the person still waits until E (two reasons)'
    ).toHaveCount(2);
    await expect(
      at(page, "draftDry"),
      'J16: expected: a dashed "dry run" message shows; the person still waits until E (Not sent: dry run)'
    ).toContainText("Not sent: dry run");
    await expect(
      at(page, "dryLetter"),
      'J16: expected: a dashed "dry run" message shows; the person still waits until E (absent before Send)'
    ).toHaveCount(0);
    await page.keyboard.press("Meta+Enter");
    await expect(
      at(page, "dryLetter"),
      'J16: expected: a dashed "dry run" message shows; the person still waits until E'
    ).toHaveCount(1);
    expect(
      await waitingN(),
      'J16: expected: a dashed "dry run" message shows; the person still waits until E (still waiting)'
    ).toBe(before);
    await page.keyboard.press("e");
    await expect
      .poll(waitingN, {
        message: 'J16: expected: a dashed "dry run" message shows; the person still waits until E (after E: one less)'
      })
      .toBe(before - 1);
    expect(
      (await app.journal?.calls("messaging"))?.length,
      'J16: expected: a dashed "dry run" message shows; the person still waits until E (no send in the journal)'
    ).toBe(0);
    await page.reload();
    expect(
      await waitingN(),
      'J16: expected: a dashed "dry run" message shows; the person still waits until E (after a reload)'
    ).toBe(before - 1);
    // read until the page's write has landed (the store writes a moment after the change)
    const dragos = async () =>
      (await plant.sql("select value from app_state where key = $1", ["x.inbox"]))[0]?.value?.d?.c?.dragos;
    await expect
      .poll(async () => (await dragos())?.status, {
        message:
          'J16: expected: a dashed "dry run" message shows; the person still waits until E (data home x.inbox: answered)'
      })
      .toBe("done");
    await expect
      .poll(async () => (await dragos())?.replies?.length, {
        message:
          'J16: expected: a dashed "dry run" message shows; the person still waits until E (data home x.inbox: the dry-run message)'
      })
      .toBe(1);
  });

  await step("J16#5", async () => {
    MSG = "J16: expected: the person is in the need";
    // signed J16.5: the application is a row of the group "New people" (screen-inbox.ts:138)
    await go(at(page, "application"));
    await expect(
      at(page, "noNeedChip"),
      "J16: expected: the person is in the need (the application has no need yet)"
    ).toBeVisible();
    await expect(
      at(page, "cvCard"),
      "J16: expected: the person is in the need (the CV of petra-quillane-cv.pdf)"
    ).toBeVisible();
    await go(at(page, "noNeedChip"));
    await expect(
      at(page, "sampleAnswer").first(),
      "J16: expected: the person is in the need (Sample answer line beside the fit)"
    ).toContainText("Sample answer");
    await page.keyboard.press("a");
    await expect(at(page, "needOption"), "J16: expected: the person is in the need (the open needs)").not.toHaveCount(
      0
    );
    await go(at(page, "addOk"));
    await expect(
      at(page, "profileNeeds").first(),
      "J16: expected: the person is in the need (In 1 need)"
    ).toContainText("In 1 need");
    await expect(at(page, "profile"), "J16: expected: the person is in the need (Data engineer)").toContainText(
      "Data engineer"
    );
    await page.reload();
    await expect(at(page, "needChip"), "J16: expected: the person is in the need (after a reload)").toContainText(
      "Data engineer"
    );
    // read until the page's write has landed (the store writes a moment after the change)
    await expect
      .poll(
        async () =>
          ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"].includes(
            (await plant.sql("select value from app_state where key = 'data'"))[0]?.value?.d?.people?.find(
              p => p.name === "Petra Quillane"
            )?.stage
          ),
        { message: "J16: expected: the person is in the need (data home data: her stage is one of the six words)" }
      )
      .toBe(true);
  });

  await step("J16#6", async () => {
    MSG = "J16: expected: every conversation listed";
    // the other waiting reply is answered as in J16#4 (U, mod Enter, E), Q11
    await go(page.locator('[data-s-th="esra"]'));
    // each key waits for what the one before drew, as in J16#3 and J16#4: the draft's text in the box (U draws the box at once and
    // fills it when the AI answer comes), then its dry-run letter, then E marks it done
    await page.keyboard.press("u");
    await expect(
      at(page, "draftDry"),
      "J16: expected: every conversation listed (the draft of the other reply)"
    ).toContainText("Not sent: dry run");
    await expect(
      at(page, "sampleAnswer").first(),
      "J16: expected: every conversation listed (the draft of the other reply: Sample answer line)"
    ).toContainText("Sample answer");
    await expect(
      at(page, "draftText"),
      "J16: expected: every conversation listed (the draft of the other reply: its text in the box)"
    ).toHaveValue(/\S/);
    await page.keyboard.press("Meta+Enter");
    await expect(
      at(page, "dryLetter"),
      "J16: expected: every conversation listed (the other reply as a dry run)"
    ).toHaveCount(1);
    await page.keyboard.press("e");
    await page.keyboard.press("Escape");
    await expect(at(page, "readingZone"), "J16: expected: every conversation listed (nobody waits on you)").toHaveText(
      /Nobody waits on you|wait on you/
    );
    // under a filter that hides them, one button brings every conversation back
    await go(at(page, "turnMe"));
    await expect(at(page, "seeEvery"), "J16: expected: every conversation listed (See every thread)").toBeVisible();
    await go(at(page, "seeEvery"));
    await expect(at(page, "rows"), "J16: expected: every conversation listed (the 10 planted threads)").toHaveCount(10);
  });
});
