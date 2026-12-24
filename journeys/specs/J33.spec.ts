/* J33: The words a person reads. On the pages' own sample data (?nostore=1), every screen says the role and stage words of the
   settings and the names the settings give the connected services; with none given it says the product's own words and never an outside
   service's name. Then the labels of the Clients, Client, People, Team and Dashboard screens, and the threads of the Inbox: whose each
   one is and which can be answered. It took over drive-words, drive-service-names, drive-small-texts, drive-labels-two,
   drive-small-three, drive-dash-names and drive-inbox-threads of journeys/seed-drives. */
import { test, expect, step } from "../lib/journey.ts";
import { partsOf } from "../lib/typed.ts";
import { crmWord } from "../lib/crm-word.ts";
import { REPO } from "../lib/repo-copy.ts";

export type Page = import("@playwright/test").Page;
export type Locator = import("@playwright/test").Locator;
export type Fixtures = { page: Page; app?: unknown };

const PRODUCT = {
  recruiter: "Recruiter",
  lead: "Team lead",
  stages: ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"],
  search: "people search",
  network: "network",
  email: "e-mail"
};
const GIVEN = {
  recruiter: "Scout",
  lead: "Squad lead",
  stages: ["Found", "Picked", "Written to", "Answered", "Met", "Sent on"],
  search: "Scoutbase",
  network: "Pigeon",
  email: "Inkwell"
};
const SETTINGS = {
  words: { roles: { recruiter: GIVEN.recruiter, lead: GIVEN.lead }, stages: GIVEN.stages },
  connectors: { "people-search": { label: GIVEN.search }, messaging: { label: "Relaybox" }, crm: { label: "CRM" } },
  messaging: {
    channels: [
      { id: "network", label: GIVEN.network },
      { id: "email", label: GIVEN.email }
    ]
  }
};
const SERVICES = [
  "LinkedIn",
  "Outlook",
  "Microsoft",
  "Unipile",
  "Sales Navigator",
  "People Data Labs",
  "Nexus",
  "renidly"
];
/* not a role, a stage or a service the settings name: the paid seat's own name, and sentences that use a plain verb */
const PLAIN = /LinkedIn Recruiter|Recruiter seat|Found by |Contacted (by the firm|in the last)/g;

/** What each screen draws of them on opening. at: where, when it is not the screen's own part. */
const SCREENS: { q: string; says: (w: typeof PRODUCT) => string[]; at?: string; press?: string; click?: string }[] = [
  { q: "view=o01-home", says: w => [w.stages[3], w.search] },
  { q: "view=o01-home", says: w => [w.recruiter], at: ".side" },
  { q: "view=o01-needs", says: w => [w.stages[0]] },
  { q: "view=o01-need", says: w => [w.stages[4], w.search] },
  { q: "view=o01-need&tab=people", says: w => [w.stages[2], w.search] },
  { q: "view=o01-need&tab=searches", says: w => [w.search] },
  { q: "view=o01-people", says: w => [w.search] },
  { q: "view=o01-person", says: w => [w.stages[5], w.search] },
  { q: "view=o01-profile", says: w => [w.stages[3], w.network] },
  { q: "view=o01-searches", says: w => [w.search] },
  { q: "view=o01-criteria", says: w => [w.search] },
  { q: "view=o01-search&state=manual", says: w => [w.search] },
  { q: "view=o01-sequences", says: w => [w.stages[3], w.email] },
  { q: "view=o01-inbox", says: w => [w.search] },
  { q: "view=o01-inbox", says: w => [w.stages[3]], click: "[data-s-prof]", at: "[data-ib-needs]" },
  { q: "view=o01-team", says: w => [w.lead], at: "[data-ta-rolew]" },
  { q: "view=o01-team", says: w => [w.recruiter], press: "i", at: "[data-tm-roles]" },
  { q: "view=o01-dash", says: w => [w.stages[2]] }
];

/** The word whole, not a part of another. */
const whole = (w: string, flags?: string) =>
  new RegExp(`(^|[^A-Za-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z]|$)`, flags);

test("J33: The words a person reads", async ({ page, app }: Fixtures) => {
  test.setTimeout(240_000);
  const { signIn, plant } = partsOf(app);
  await plant.close();
  page.setDefaultTimeout(15_000); // a missing button names its step at once, not at the end of the test
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const open = async (query: string) => {
    await page.goto(`/app/ui/index.html?${query}&nostore=1&nopdl=1`);
    await expect(page.locator("#view .scr"), `J33: expected: the page of ${query} draws`).toBeVisible();
  };
  const word = crmWord(REPO);
  const names = [...SERVICES, word[0].toUpperCase() + word.slice(1), word.toUpperCase()];
  /** Every screen says its words of `say` and none of `never`. */
  const readScreens = async (say: typeof PRODUCT, never: string[]) => {
    for (const s of SCREENS) {
      await open(s.q);
      if (s.press) await page.keyboard.press(s.press);
      if (s.click) await page.locator(s.click).first().click();
      const place = page.locator(s.at ?? "#view");
      for (const w of s.says(say))
        await expect
          .poll(async () => (await place.allInnerTexts()).join(" | "), { message: `J33: expected: ${s.q} says "${w}"` })
          .toMatch(whole(w, "i"));
      const text = (await page.locator("body").innerText()).replace(PLAIN, "");
      const wrong = never.filter(w => whole(w).test(text));
      expect(wrong, `J33: expected: ${s.q} draws no replaced word and no outside name (it draws ${wrong})`).toEqual([]);
    }
  };
  const settings = "**/api/v3/boot/app";

  await signIn(page, "R1");

  await step("J33#1", async () => {
    await page.route(settings, r => r.fulfill({ json: SETTINGS }));
    await readScreens(GIVEN, [PRODUCT.recruiter, PRODUCT.lead, ...PRODUCT.stages, ...names]);
    await page.unroute(settings);
  });

  await step("J33#2", async () => {
    await page.route(settings, r => r.fulfill({ json: { connectors: {}, messaging: { channels: [] } } }));
    await readScreens(PRODUCT, names);
    await page.unroute(settings);
  });

  await step("J33#3", async () => {
    const msg = "J33: expected: the label a person reads";
    // the Clients list: its foot is the count and the sort
    await open("view=o01-clients");
    await expect(page.locator("[data-cls-ft]"), msg).toHaveText(/^\d[\d,]* clients?( · sorted by [a-z ]+)?$/);
    // a client nobody holds: plain words, the name asked for, and the way back
    for (const [q, said] of [
      ["view=o01-client", /not found/i],
      ["view=o01-client&client=Sorrelune+Systems", /This client was not found.*Sorrelune Systems/s]
    ]) {
      await open(`${q}`);
      const none = page.locator("[data-cl2-state='missing']");
      await expect(none, msg).toContainText(said);
      await expect(none, msg).not.toContainText(/\bcopy\b|address/i);
      await none.locator('[data-go="o01-clients"]').click();
      await expect(page.locator(".o01cls-page"), `${msg} (Back to Clients)`).toBeVisible();
    }
    // a client: since when, and where its contacts come from
    await open("view=o01-client&client=Brivane+Group");
    await expect(page.locator('[data-tip="The day the client entered the CRM"]').first(), msg).toHaveText(
      /^\s*In the CRM since \d{4}\s*$/
    );
    await page.locator('.o01cl2-menu [data-cl2-tab="contacts"]').click();
    await expect(page.locator(".o01cl2r-foot").first(), msg).toHaveText(/^\s*From the CRM(\. .+)?\.\s*$/);
    // Team: the sends nobody counted yet are marked as a sample, on the card and on the column
    await open("view=o01-team");
    for (const at of ["[data-tm-figures] .ms-fig", "[data-tm-members] th"])
      await expect(page.locator(at).filter({ hasText: "Sends this week" }).first(), msg).toContainText("sample");
    // Dashboard: a name that may be cut carries itself whole in its tip
    await open("view=o01-dash");
    const cut = page.locator(".o01ds-mr .who b, .o01ds-cr .who b, .o01ds-ndr .who b");
    await expect(cut.first(), msg).toBeVisible();
    expect(
      // the first text is the name; the reader's own is followed by a small "you"
      await cut.evaluateAll(es =>
        es.map(e => e.firstChild?.textContent).filter((n, i) => n !== es[i].getAttribute("title"))
      ),
      `${msg} (the names with no tip)`
    ).toEqual([]);
  });

  await step("J33#4", async () => {
    const msg = "J33: expected: a group's label stands over two columns or more, and one column has its own label only";
    await open("view=o01-clients");
    const list = page.locator(".o01cls-page");
    const heads = async () => {
      await expect(list.locator(".o01tr.th.grp"), msg).toBeVisible();
      const wrong = await list.evaluate(el => {
        const cells = (row: string) => [...(el.querySelector(row)?.children ?? [])];
        const groups = cells(".o01tr.th.grp")
          .filter(c => !c.classList.contains("bs0"))
          .map(c => ({
            span: Number(/span (\d+)/.exec(c.getAttribute("style") ?? "")?.[1] ?? 1),
            label: (c.textContent ?? "").trim()
          }));
        const columns = cells(".o01tr.th:not(.grp)").filter(
          c => !c.classList.contains("bs0") && !c.classList.contains("bs1")
        );
        return [
          ...groups.filter(g => g.span > 1 !== Boolean(g.label)),
          ...columns.filter(c => !(c.textContent ?? "").trim()).map(() => "a column with no label"),
          ...(groups.reduce((n, g) => n + g.span, 0) === columns.length ? [] : ["the groups do not cover the columns"])
        ];
      });
      expect(wrong, `${msg} (Clients)`).toEqual([]);
    };
    await heads();
    // the first group of two columns or more is brought down to one, then every column is shown
    await list.locator('[data-t-menu="cols"]').click();
    const ids = await list
      .locator(".o01nt-cm [data-t-cg]")
      .evaluateAll(gs =>
        gs
          .map(g => [...g.querySelectorAll("[data-t-ci].on")].map(i => i.getAttribute("data-t-ci") ?? ""))
          .find(on => on.length > 1)
      );
    expect(ids, `${msg} (Clients: a group with two columns)`).toBeTruthy();
    for (const id of (ids ?? []).slice(1)) {
      await list.locator(`[data-t-col="${id}"]`).click();
      await expect(list.locator(`[data-t-ci="${id}"]`), msg).not.toHaveClass(/\bon\b/);
    }
    await heads();
    await list.locator("[data-t-colall]").click();
    await heads();

    // People draws its columns with no label over them: each column keeps its own, with one column less and with every column
    await open("view=o01-people");
    const people = page.locator(".pp");
    const named = async () => {
      const heads = people.locator("thead th").filter({ hasNot: page.getByRole("checkbox") });
      await expect(heads.first(), msg).toBeVisible();
      const words = (await heads.allInnerTexts()).map(t => t.trim());
      expect(words.length, `${msg} (People)`).toBeGreaterThan(1);
      expect(
        words.filter(t => !t),
        `${msg} (People: a column with no label)`
      ).toEqual([]);
      return words.length;
    };
    const shown = await named();
    await people.locator('[data-t-menu="cols"]').click();
    await page.locator("[data-t-ci] input:checked").first().click();
    await expect.poll(named, { message: `${msg} (People: one column less)` }).toBe(shown - 1);
    await page.locator("[data-t-colall]").click();
    await expect.poll(named, { message: `${msg} (People: every column)` }).toBeGreaterThan(shown);
  });

  // the Inbox: the sample person of the open thread also has a thread a colleague holds
  const own = page.locator("[data-ib-conversation]"); // the conversation in the middle
  const beside = page.locator(".o01ib-beside"); // the one read beside it
  const lines = page.locator("[data-ib-list] [data-ib-under]"); // the open person's threads, one line each
  const threads = page.locator("[data-ib-list] [data-s-th]");

  await step("J33#5", async () => {
    const msg = "J33: expected: the colleague's thread is read beside my own, and only mine can be answered";
    await open("view=o01-inbox&state=thread");
    await page.keyboard.press("Escape"); // the address opens the profile too
    await expect(lines, msg).toHaveCount(2);
    for (const part of ["[data-ib-channel]", "[data-ib-need]", "[data-held]"])
      await expect(lines.locator(`[data-ib-facts] ${part}`), `${msg} (its channel, need and holder)`).toHaveCount(2);
    await expect(own.locator('[data-ib-by="colleague"]'), msg).toHaveCount(0);
    await own.getByRole("button", { name: /^Read beside/ }).click();
    await page.getByRole("menuitem").filter({ hasText: "turn" }).first().click();
    await expect(beside, msg).toContainText("Read-only");
    await expect(beside.locator('[data-ib-by="colleague"]'), msg).not.toHaveCount(0);
    await expect(beside.locator("textarea"), msg).toHaveCount(0);
    await expect(own.locator("textarea"), msg).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(beside, msg).toHaveCount(0);
    // on a narrow window the column takes the list's place, and a button brings the list back
    await page.setViewportSize({ width: 1280, height: 800 });
    await open("view=o01-inbox&state=beside");
    await expect(beside, msg).toBeVisible();
    await expect(page.locator("[data-ib-list]"), msg).toBeHidden();
    await own.locator("[data-s-list]").click();
    await expect(page.locator("[data-ib-list]"), msg).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await step("J33#6", async () => {
    const msg = "J33: expected: my own thread with the person, empty, on the channel I picked";
    await open("view=o01-inbox&state=thread");
    await page.keyboard.press("Escape");
    await lines.nth(1).click();
    await expect(own.locator("[data-s-ask]"), `${msg} (a colleague's: ask for it, no reply box)`).toHaveCount(1);
    await expect(own.locator("textarea"), msg).toHaveCount(0);
    await own.locator("[data-s-nt]").click();
    await page.locator('[data-s-ntch="ol"]').click();
    await page.locator("[data-s-ntok]").click();
    await expect(lines, msg).toHaveCount(3);
    await expect(page.locator("[data-ib-under][data-selected]"), msg).toHaveCount(1);
    await expect(own.locator("[data-ib-new]"), msg).toHaveCount(1);
    await expect(own.locator("textarea"), msg).toHaveCount(1);
    await expect(own.locator("[data-ib-by-channel]"), msg).toContainText(/e-mail|outlook/i);
    await own.locator("[data-s-prof]").first().click();
    await expect(page.locator(".o01ib-profile [data-ib-with]"), `${msg} (the profile lists all three)`).toHaveCount(3);
  });

  await step("J33#7", async () => {
    const msg = "J33: expected: only the threads that colleague holds, and one click brings the rest back";
    const every = await threads.count();
    await page.locator('[data-ib-filter="who"]').click();
    await page.getByRole("option", { name: "Camille Rostavane" }).click();
    await expect(threads, msg).not.toHaveCount(every);
    const held = threads.locator("[data-ib-facts] [data-held]");
    await expect(held, msg).not.toHaveCount(0);
    await expect(held.and(page.locator(':not([data-held="colleague"])')), msg).toHaveCount(0);
    await expect(page.locator(".o01ib-hidden"), `${msg} (my open thread is hidden: the list says so)`).toContainText(
      "hidden by the filters"
    );
    await page.locator("[data-s-clear]").click();
    await expect(page.locator("[data-s-clear]"), msg).toHaveCount(0);
    await expect(threads, msg).toHaveCount(every);
    expect(errs, "J33: expected: no page error on the way").toEqual([]);
  });
});
