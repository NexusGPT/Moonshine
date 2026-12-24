/* J28: See my true clients in the side bar (docs/JOURNEYS.md J28; rows: docs/test-plan/tests-outreach-team.md).
   Written before sign-in and the match by e-mail exist: today no one is signed in, the state routes answer 401 and the side bar
   lists the clients of the page's own sample needs, so J28#1 is red. Every locator carries its source line. */
import { test, expect, step } from "../lib/journey.ts";

// LOC-BEGIN
const KAD = '.o01cl-c[data-sb-c="Kadenwyck Foods SA"]';
const LOC = {
  clientLines: { sel: ".side .o01cl-c", src: "public/app/ui/shell.ts:122", screen: "o01-home", pre: [] },
  clientNames: { sel: ".side .o01cl-c .nm", src: "public/app/ui/shell.ts:122", screen: "o01-home", pre: [] },
  groupTitle: { sel: ".side .o01cl-h b", src: "public/app/ui/shell.ts:121", screen: "o01-home", pre: [] },
  kad: {
    sel: KAD,
    probe: '.o01cl-c[data-sb-c="Northvale Grid"]',
    src: "public/app/ui/shell.ts:122",
    screen: "o01-home",
    pre: []
  },
  kadArrow: {
    sel: KAD + " .o01cl-tg",
    probe: '.o01cl-c[data-sb-c="Northvale Grid"] .o01cl-tg',
    src: "public/app/ui/shell.ts:122",
    screen: "o01-home",
    pre: []
  },
  kadPlus: {
    sel: KAD + " .add",
    probe: '.o01cl-c[data-sb-c="Northvale Grid"] .add',
    src: "public/app/ui/shell.ts:122",
    screen: "o01-home",
    pre: []
  },
  kadBody: {
    sel: '.o01cl-b[data-sb-b="Kadenwyck Foods SA"]',
    probe: '.o01cl-b[data-sb-b="Northvale Grid"]',
    src: "public/app/ui/shell.ts:123",
    screen: "o01-home",
    pre: []
  },
  firstClientArrow: { sel: ".side .o01cl-c .o01cl-tg", src: "public/app/ui/shell.ts:122", screen: "o01-home", pre: [] },
  firstClientBody: {
    sel: ".side .o01cl-b",
    src: "public/app/ui/shell.ts:123",
    screen: "o01-home",
    pre: ["first-arrow"]
  },
  crmRequestsLine: {
    sel: "text=requests in the CRM, not started",
    src: 'not built: the side bar\'s line of CRM requests not started (public/app/ui/shell.ts:125 draws only "open requests in the CRM" when no client exists)',
    screen: "o01-home",
    pre: []
  },
  noMatchLine: {
    sel: "text=most open requests",
    src: "not built: the side bar's line that says the person is not in the CRM",
    screen: "o01-home",
    pre: []
  },
  newNeedClient: {
    sel: "[data-s-client]:has(:checked)",
    src: "journeys/seed-drives/drive-newneed.mjs:44",
    screen: "o01-home",
    pre: ['hover:.o01cl-c[data-sb-c="Northvale Grid"]', '.o01cl-c[data-sb-c="Northvale Grid"] .add']
  },
  secondSignIn: {
    sel: "app.secondPerson",
    src: "not built: a second signed-in browser context (runner part L3, docs/TEST-PLAN.md)",
    screen: "none",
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

test("J28: See my true clients in the side bar", async ({ page, app, ids, plant }) => {
  const roster = plant.roster().people;
  const n = ids.next();
  const names = [
    "Brivane Group",
    "Ibervane NV",
    "Kadenwyck Foods SA",
    "Lumenhal SAS",
    "Ostrelle SA",
    "Sorrelune Systems",
    "Talmerei Systems",
    "Invented Client Eight SA",
    "Invented Client Nine SA",
    "Invented Client Ten SA"
  ]; // the first 7: sample/invented-names.json
  const manager = `invented-manager-${n}`;
  // plant at the head: Ilse Marvent in the CRM copy with the e-mail of her sign-in, the manager of Kadenwyck and Lumenhal
  await plant.rows("crm_person", [
    {
      id: `resource:${n}`,
      kind: "resource",
      crm_id: String(n),
      first_name: "Ilse",
      last_name: "Marvent",
      title: "Invented CRM manager",
      state: 1,
      emails: ["ilse@example.com"],
      name_search: "ilse marvent",
      main_manager_id: manager
    }
  ]);
  // the tests share one database: the rows of these clients another test planted go first, so each client shows once
  await plant.clearClients(names);
  await plant.rows(
    "crm_company",
    names.map((nm, i) => ({
      crm_id: `${n}${i}`,
      name: nm,
      state: 1,
      town: "Ghent",
      main_manager_id: nm === "Kadenwyck Foods SA" || nm === "Lumenhal SAS" ? manager : `invented-other-${i}`,
      name_search: nm.toLowerCase()
    }))
  );
  // open requests: 2 at Kadenwyck, 1 at Lumenhal, and one or more at every other client (more than eight clients with open requests); none started in the app
  const req = (company, k, title) => ({
    crm_id: `${n}9${company}${k}`,
    title,
    state: 1,
    company_id: `${n}${company}`,
    main_manager_id: `invented-other-${company}`
  });
  await plant.rows("crm_opportunity", [
    { ...req(2, 0, "Invented request A"), main_manager_id: manager },
    { ...req(2, 1, "Invented request B"), main_manager_id: manager },
    { ...req(3, 0, "Invented request C"), main_manager_id: manager },
    ...names
      .map((_, i) => i)
      .filter(i => ![2, 3].includes(i))
      .flatMap(i => Array.from({ length: i + 1 }, (_, k) => req(i, k, `Invented request ${i}-${k}`)))
  ]);
  // R1 works N1 at Brivane Group
  const me = { n: "Ilse Marvent", i: "IM", me: true, ind: [], rev: 0, rep: 0, int: 0 };
  await plant.doc("x.needs", [
    {
      need: "Data engineer",
      client: "Brivane Group",
      found: 10,
      new: 0,
      kept: 2,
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
      week: 1,
      tone: "ink",
      col: "#0078d7"
    },
    // signed J28.1: the side bar lists the clients of the needs the person works in the app; R1 also works N2 at Kadenwyck Foods SA
    {
      need: "Store planner",
      client: "Kadenwyck Foods SA",
      found: 0,
      new: 0,
      kept: 0,
      contacted: 0,
      replied: 0,
      interview: 0,
      last_run: "not run yet",
      state: "draft",
      own: [me],
      closes: "31 December",
      team: "Retail",
      mine: true,
      clientTeam: "Retail",
      submitted: 0,
      i: 1,
      g: 0,
      domain: "kadenwyck-foods.example",
      week: 1,
      tone: "ink",
      col: "#0078d7"
    }
  ]);
  const openNames = async () => (await at(page, "clientNames").allInnerTexts()).map(t => t.trim());

  await step("J28#1", async () => {
    MSG = "J28: expected: the client unfolds";
    // entry: the side bar on any page; signed in as R1 Ilse Marvent once the runner can (L3)
    if (typeof app.signIn === "function") await app.signIn(page, "R1");
    else await page.goto("/app/ui/index.html");
    // signed J28.1: the clients of the needs R1 works in the app (shell.ts:121-122), and no other client: no CRM matching, no eight busiest
    // the signed step names the clients, not their order: the names are compared sorted
    await expect
      .poll(async () => (await openNames()).sort(), { message: MSG })
      .toEqual(["Brivane Group", "Kadenwyck Foods SA"]);
    await expect(at(page, "groupTitle"), "J28: expected: the client unfolds (the group title Clients)").toHaveText(
      /Clients/
    );
    await expect(
      at(page, "kadBody"),
      "J28: expected: the client unfolds (absent before the click: Kadenwyck Foods SA is folded)"
    ).toHaveAttribute("data-sb-b", "Kadenwyck Foods SA");
    await expect(at(page, "kad"), "J28: expected: the client unfolds (folded before the arrow)").toHaveAttribute(
      "data-exp",
      "false"
    );
    await go(at(page, "kadArrow"));
    await expect(at(page, "kad"), MSG).toHaveAttribute("data-exp", "true");
  });

  await step("J28#2", async () => {
    MSG = "J28: expected: the open clients are kept";
    // signed J28.2: its needs in the app; no line of CRM requests (shell.ts:125)
    await expect(at(page, "kadBody"), "J28: expected: the open clients are kept (its need in the app)").toContainText(
      "Store planner"
    );
    await expect(
      at(page, "crmRequestsLine"),
      "J28: expected: the open clients are kept (no line of CRM requests)"
    ).toHaveCount(0);
    await expect(at(page, "kad"), MSG).toBeVisible();
    await at(page, "kad").hover();
    await expect(at(page, "kadPlus"), MSG).toBeVisible();
    await at(page, "kadPlus").hover();
    // the page writes x.ui 0.4 s after the last change (store.ts save): the reload waits for the stored open clients
    await expect
      .poll(
        async () =>
          JSON.stringify(
            (await plant.sql("select value from app_state where key = 'x.ui'"))[0]?.value?.d?.sbOpen ?? null
          ),
        { message: MSG }
      )
      .toContain("Kadenwyck Foods SA");
    await page.reload();
    await expect(at(page, "kad"), MSG).toHaveAttribute("data-exp", "true");
    const stored = (await plant.sql("select value from app_state where key = 'x.ui'"))[0]?.value?.d;
    expect(
      stored?.sbOpen,
      "J28: expected: the open clients are kept (data home x.ui: Kadenwyck Foods SA among the open clients)"
    ).toContain("Kadenwyck Foods SA");
  });

  await step("J28#3", async () => {
    MSG = "J28: expected: the client filled";
    await expect(at(page, "newNeedClient"), "J28: expected: the client filled (absent before the click)").toHaveCount(
      0
    );
    await expect(at(page, "kad"), MSG).toBeVisible();
    await at(page, "kad").hover();
    await go(at(page, "kadPlus"));
    await expect(at(page, "newNeedClient"), MSG).toHaveAttribute("data-s-client", "Kadenwyck Foods SA");
  });
});
