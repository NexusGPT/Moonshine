/* J29: Set the search of a new need (docs/JOURNEYS.md; rows in docs/test-plan/tests-needs.md).
   Written before the parts it needs exist: today it is red at J29#1 ("J29: expected: the other filters open").
   Invented data only: the client is from sample/invented-names.json; the brief file is made by the test.
   Sign-in (runner part L3) does not exist yet: as rule T4 says, the test opens the app as it is today.
   Locators come from the real Criteria step of New need (public/app/ui/screen-newneed.ts:504-545) and journeys/seed-drives/drive-newneed.mjs. */

import { test, expect, step } from "../lib/journey.ts";

/* L:start  locator table: name: [selector, view, source, flag, act]  (the probe reads it) */
const V = "o01-newneed";
const RQ = '[data-s-req="1"]'; // Next stays off until a request is picked (drive-newneed.mjs:48)
const TO3 = [RQ, "[data-s-next]", "[data-s-next]"]; // the Criteria step of a request that has a job text
const L = {
  homeNew: ["[data-s-new]", "o01-home", "home/home.tsx"],
  createNeed: [
    '[role="menuitem"][data-go="o01-newneed"]',
    "o01-home",
    "home/home.tsx",
    "after: Create new is clicked",
    "[data-s-new]"
  ],
  clientCard: ["[data-s-client]", V, "drive-newneed.mjs:28"],
  request: ["[data-s-req]", V, "drive-newneed.mjs:48"],
  next: ["[data-s-next]", V, "drive-newneed.mjs:51"],
  searchCard: [
    '[data-s-scard="manual"]',
    V,
    "screen-newneed.ts:504",
    "after: the Criteria step is open on a request with a job text",
    TO3
  ],
  emptyCard: [
    '[data-s-scard="empty"]',
    V,
    "screen-newneed.ts:509",
    "after: the Criteria step is open on a request with no job text (the planted Store manager; the sample's requests all have a text)"
  ],
  locationRow: ['[data-s-row="location"]', V, "drive-newneed.mjs:58", "after: the Criteria step is open", TO3],
  chip: ["[data-s-row] [data-s-value]", V, "drive-newneed.mjs:58", "after: the Criteria step is open", TO3],
  rules: ["[data-s-rules]", V, "screen-newneed.ts:519", "after: the Criteria step is open", TO3],
  more: ["[data-s-smore]", V, "screen-newneed.ts:539", "after: the Criteria step is open", TO3],
  seg: ["[data-s-sv]", V, "screen-newneed.ts:521", "after: the Criteria step is open", TO3],
  boolText: [
    "[data-s-bool2]",
    V,
    "screen-newneed.ts:522",
    "after: the Boolean tab is picked",
    [...TO3, '[data-s-sv="bool"]']
  ],
  tweakIn: ["[data-s-twq]", V, "screen-newneed.ts:522", "after: the Criteria step is open", TO3],
  tweakDiff: ["[data-s-twd]", V, "screen-newneed.ts:521", "after: a tweak is sent"],
  tweakApply: ["[data-s-twok]", V, "screen-newneed.ts:521", "after: a tweak is sent"],
  waysPop: ["[data-s-pop]", V, "screen-newneed.ts:505", "after: the Criteria step is open", TO3],
  popLayer: [
    "dialog:has([data-s-win])",
    V,
    "screen-newneed.ts:544",
    "after: a way is picked (A prompt or A Boolean)",
    [...TO3, '[data-s-pop="jd"]']
  ],
  popSheet: [
    "dialog:has([data-s-win])",
    V,
    "screen-newneed.ts:544",
    "after: a way is picked (A prompt or A Boolean)",
    [...TO3, '[data-s-pop="jd"]']
  ],
  emptyAsk: ["[data-s-sq]", V, "screen-newneed.ts:509", "after: a request with no job text (the planted Store manager)"]
};
/* L:end */
const sel = k => L[k][0];

// T14: an action waits inside an expect with the step's message, so a missing part shows that message, never a bare time-out.
const hit = async (loc, m, method, ...args) => {
  await (method === "setInputFiles" ? expect(loc, m).toBeAttached() : expect(loc, m).toBeVisible());
  await loc[method](...args);
};

test("J29: Set the search of a new need", async ({ page, app, ids, plant }) => {
  const [co, mobile, store, n1] = ids.take(4);
  await plant.doc("x.needs", [
    {
      uid: `need-${n1}`,
      need: "Data engineer",
      client: "Brivane Group",
      clientTeam: "Data platform",
      own: ["Ilse Marvent"],
      state: "searching",
      mine: true,
      found: 0,
      note: "invented record for journey J29"
    }
  ]);
  // a client no other journey plants: the journeys share one scratch database, and a second client of the same name gives two cards;
  // CRM ids are numbers, as the copy's reads ask (opportunity:<number>, company:<number>: server/app/crm-copy/read/requests.ts)
  await plant.rows("crm_company", [{ crm_id: String(co), name: "Quessmoor Labs", name_search: "quessmoor labs" }]);
  // open requests: state 5 "Open" (OPPORTUNITY_STATE of the CRM connector's codes; 1 is "GO", a won request)
  await plant.rows("crm_opportunity", [
    {
      crm_id: String(mobile),
      title: "Mobile developer",
      state: 5,
      company_id: String(co),
      description:
        "Mobile developer at Quessmoor Labs, based in Ghent. You write Kotlin for our apps. You speak Dutch and English."
    },
    { crm_id: String(store), title: "Store manager", state: 5, company_id: String(co), description: null }
  ]);
  // two rules of contact, in the shape the Team screen saves and the server reads (server/app/rules/contact-rules.ts): a client list
  // saved with a client (a person at a client ruled out); a wait of 30 days (a person a colleague contacted in the last 30 days)
  await plant.doc("x.team", { rules: { wait: 30, cliEdited: true, clients: ["Quessmoor Labs"] } });
  const brief = {
    name: "quessmoor-store-brief.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(
      "%PDF-1.4\n% invented brief for journey J29: a store manager in Bruges with retail experience\n"
    )
  };
  const searchDoc = async () =>
    JSON.stringify((await plant.sql("select value from app_state where key = 'x.searches'"))[0]?.value ?? null);
  const toJobDescription = async (request, m, text: string | null = null) => {
    await page.goto("/app/ui/index.html");
    await hit(page.locator(sel("homeNew")), m, "click");
    await hit(page.locator(sel("createNeed")), m, "click");
    await hit(page.locator(sel("clientCard")).filter({ hasText: "Quessmoor Labs" }), m, "click");
    await hit(page.locator(sel("request")).filter({ hasText: request }).first(), m, "click");
    await hit(page.locator(sel("next")), m, "click"); // the Job description step
    // the request is read from the CRM copy after the click (screen-newneed.ts readReq): its text shows before the next step
    if (text)
      await expect(page.locator("[data-s-jd]"), m + " (the job description of the request)").toHaveValue(
        new RegExp(text)
      );
  };
  // the keywords row draws groups (newneed/keywords.tsx): a word of a required group is a [data-kw]; an offered group is one button
  // [data-kopen] under "Narrow with" (the server's required-groups rule decides which). The other rows draw [data-s-value]
  const chipOf = (field, value) =>
    page
      .locator(
        `[data-s-row="${field}"] ${field === "keywords" ? "[data-kw], [data-s-row=keywords] [data-kopen]" : "[data-s-value]"}`
      )
      .filter({ hasText: value });

  // runner part L3: signed in as the cast account R1. Not called before the part exists, so the journey's planned red-first step stays the first failure today;
  // the assertion that asks for the part is the first line of step 2.
  if (typeof app.signIn === "function") await app.signIn(page, "R1");

  await step("J29#1", async () => {
    const m = "J29: expected: the other filters open";
    await toJobDescription("Mobile developer", m, "write Kotlin");
    await hit(page.locator(sel("next")), m, "click"); // the Criteria step: the search is drafted from the job text
    for (const [field, value, words] of [
      ["location", "Ghent", "based in Ghent"],
      ["languages", "Dutch", "speak Dutch"],
      ["languages", "English", "and English"],
      ["keywords", "Kotlin", "write Kotlin"]
    ]) {
      await expect(chipOf(field, value), m + " (" + value + ")").toHaveCount(1);
      await chipOf(field, value).hover();
      // the Criteria step shows the words behind a value as its quote in the field's row ([data-s-quote]); the job text with its marks is the step before
      await expect(
        page
          .locator(`[data-s-row="${field}"] [data-s-quote], [data-s-doc] mark, [data-s-hl] mark`)
          .filter({ hasText: words })
          .first(),
        m + " (the words of the job text behind " + value + ")"
      ).toBeVisible();
    }
    await expect(page.locator(sel("rules")), m).toContainText("Always left out");
    await expect(page.locator(sel("rules")), m).toContainText("A person at a client we have ruled out");
    await expect(page.locator(sel("rules")), m).toContainText("A person a colleague contacted in the last 30 days");
    // the live counts (screen-newneed.ts cntHtml): the people search's count of the drafted search, asked for a number only, then the CRM's
    await expect(page.locator("[data-s-counts]"), m + " (counts in the people search and the CRM)").toBeVisible();
    await expect(page.locator("[data-s-count-ps]"), m + " (the people search's count, a number)").toHaveText(
      /^\d[\d,]*$/
    );
    await expect(page.locator("[data-s-counts]"), m + " (the CRM's count)").toContainText("in the CRM");
    await expect(page.getByText("Sample answer: no AI is connected").first(), m).toBeVisible();
    await expect(page.getByText("Past companies"), m + " (the other filters are closed before)").toHaveCount(0);
    await hit(page.locator(sel("more")), m, "click");
    // the other filters open as rows of the card (screen-newneed.ts SMORE), above the line that folds them again
    await expect(page.locator("[data-s-smore][aria-expanded=true]"), m).toBeVisible();
    await expect(page.locator('[data-s-row="pastCompanies"]'), m).toContainText("Past companies");
    for (const v of ["Ghent", "Dutch", "English", "Kotlin"])
      await expect.poll(searchDoc, { message: m + " (x.searches holds the drafted search: " + v + ")" }).toContain(v); // read until the page's write has landed
  });

  await step("J29#2", async () => {
    expect(
      typeof app.signIn,
      "J29#2: needs the runner part L3: a page signed in as a cast account (app.signIn(page, account))"
    ).toBe("function");
    const m = "J29: expected: the Boolean view";
    const order = [
      "Past companies",
      "Current companies",
      "Schools",
      "Fields of study",
      "Years of experience",
      "Years in the current company",
      "Seniority",
      "Industries",
      "Degrees"
    ];
    const flat = await page.locator('[data-s-scard="manual"]').innerText();
    let at = -1;
    for (const f of order) {
      const i = flat.indexOf(f);
      expect(i, m + " (" + f + " is listed, after the one before it)").toBeGreaterThan(at);
      at = i;
    }
    await expect(
      page.locator('[data-s-scard="manual"] :is([data-s-ymin], [data-s-ymax])'),
      m + " (years of experience: two controls)"
    ).toHaveCount(2);
    await expect(page.locator('[data-s-scard="manual"]'), m).toContainText(/Add a|none yet|nothing/i);
    await hit(page.locator(sel("seg")).filter({ hasText: "Boolean" }), m, "click");
    await expect(page.locator(sel("boolText")), m).toBeVisible();
    for (const v of ["Ghent", "Dutch", "English", "Kotlin"])
      await expect.poll(searchDoc, { message: m + " (opening the filters changes no value: " + v + ")" }).toContain(v); // read until the page's write has landed
  });

  await step("J29#3", async () => {
    const m = "J29: expected: the Boolean text kept";
    await expect.poll(searchDoc, { message: m + " (no Jetpack before)" }).not.toContain("Jetpack");
    await hit(page.locator(sel("seg")).filter({ hasText: "Manual" }), m, "click");
    await hit(page.locator(sel("seg")).filter({ hasText: "Boolean" }), m, "click");
    const box = page.locator(sel("boolText"));
    await expect(box, m).toBeVisible();
    await box.press("End");
    await box.pressSequentially(" AND Jetpack");
    await hit(page.locator(sel("seg")).filter({ hasText: "Manual" }), m, "click");
    await hit(page.locator(sel("seg")).filter({ hasText: "Boolean" }), m, "click");
    await expect(page.locator(sel("boolText")), m).toHaveValue(/Jetpack/);
    await page.reload();
    await expect(page.locator(sel("boolText")), m + " (the reload check)").toHaveValue(/Jetpack/);
    await expect.poll(searchDoc, { message: m + " (x.searches holds Jetpack)" }).toContain("Jetpack"); // read until the page's write has landed
  });

  await step("J29#4", async () => {
    const m = "J29: expected: the search changed";
    await expect.poll(searchDoc, { message: m + " (Antwerp absent before)" }).not.toContain("Antwerp");
    await hit(page.locator(sel("seg")).filter({ hasText: "Manual" }), m, "click");
    await hit(page.locator(sel("tweakIn")), m, "fill", "also Antwerp");
    await page.keyboard.press("Enter");
    await expect(page.locator(sel("tweakDiff")), m + " (the change is shown before it applies)").toContainText(
      "Antwerp"
    );
    await expect(page.locator(sel("tweakDiff")), m + " (with the new count)").toContainText(/\d/);
    await expect(page.getByText("Sample answer: no AI is connected").first(), m).toBeVisible();
    await hit(page.locator(sel("tweakApply")), m, "click");
    await expect(chipOf("location", "Ghent"), m).toHaveCount(1);
    await expect(chipOf("location", "Antwerp"), m).toHaveCount(1);
    await expect.poll(searchDoc, { message: m + " (x.searches holds both locations)" }).toContain("Antwerp"); // read until the page's write has landed
    await expect.poll(searchDoc, { message: m }).toContain("Ghent");
  });

  await step("J29#5", async () => {
    const m = "J29: expected: the empty search with its three starts";
    await toJobDescription("Store manager", m); // the request with no job text
    await hit(page.locator(sel("next")), m, "click");
    await expect(page.locator(sel("emptyCard")), m).toBeVisible();
    await expect(page.locator(sel("emptyAsk")), m).toHaveAttribute("placeholder", /Describe who you are looking for/); // the words are the placeholder of the box
    await expect(page.locator(sel("emptyCard")), m + " (a place to attach a brief)").toContainText(/brief/i);
    // signed J29.5: three starts, a similar profile or CV, a Boolean, filters by hand (screen-newneed.ts:504-509); "A prompt" is on a drafted search only
    await expect(page.locator(sel("emptyCard")), m).toContainText("Or start");
    await expect(
      page.locator(sel("emptyCard")).locator('[data-s-pop="similar"]'),
      m + " (a similar profile or CV)"
    ).toContainText("A similar profile or CV");
    await expect(page.locator(sel("emptyCard")).locator('[data-s-pop="boolean"]'), m + " (a Boolean)").toContainText(
      "A Boolean"
    );
    await expect(page.locator(sel("emptyCard")).locator("[data-s-hand]"), m + " (filters by hand)").toContainText(
      "Filters by hand"
    );
    await expect(
      page.locator(sel("emptyCard")).locator('[data-s-pop="jd"]'),
      m + ' (no "A prompt" on an empty search)'
    ).toHaveCount(0);
  });

  // the live count of the search J29#6 puts in place, held until J29#7 has typed: it then answers while the window is open
  let answerCount = () => {};
  const held = new Promise(r => (answerCount = () => r(undefined)));
  await step("J29#6", async () => {
    const m = "J29: expected: the search is replaced";
    // signed J29.6: "Or start over from" › "A prompt" on the card of a drafted search (a need with a job description, as in J29.1)
    await toJobDescription("Mobile developer", m, "write Kotlin");
    await hit(page.locator(sel("next")), m, "click"); // the Criteria step: the search is drafted from the job text
    await expect(page.locator(sel("popLayer")), m + " (absent before the pick)").toHaveCount(0);
    await hit(page.locator(sel("searchCard")).locator('[data-s-pop="jd"]'), m, "click"); // "A prompt" (screen-newneed.ts:505)
    await expect(page.locator(sel("popSheet")), m).toBeVisible();
    const layer = await page.locator(sel("popLayer")).evaluate(e => {
      const c = getComputedStyle(e, "::backdrop");
      return {
        blur: c.backdropFilter || ("webkitBackdropFilter" in c ? c.webkitBackdropFilter : undefined),
        bg: c.backgroundColor
      };
    });
    expect(layer.blur, m + " (the window behind is blurred)").toMatch(/blur/);
    expect(layer.bg, m + " (and darkened)").toMatch(/rgba/);
    await hit(
      page.locator(sel("popSheet") + " textarea").first(),
      m,
      "fill",
      "Store manager in Bruges with retail experience"
    );
    await hit(page.locator(sel("popSheet") + ' input[type="file"]'), m, "setInputFiles", brief);
    await expect(page.locator(sel("popSheet")), m).toContainText("quessmoor-store-brief.pdf");
    await expect(page.locator(sel("popSheet")), m + " (the filters detected)").toContainText(/Bruges/);
    await expect(page.locator(sel("popSheet")).getByText("Sample answer: no AI is connected").first(), m).toBeVisible();
    await page.route("**/api/v3/people-search/count", async r => {
      await held;
      await r.continue();
    });
    await hit(page.locator(sel("popSheet")).getByRole("button", { name: /Use this search/ }), m, "click");
    await expect(page.locator(sel("popSheet")), m + " (the pop-up closes)").toHaveCount(0);
    await expect(chipOf("location", "Bruges"), m).toHaveCount(1);
    // the page writes x.searches once the new search is drawn: the check waits for that write (expect.poll)
    await expect.poll(searchDoc, { message: m + " (x.searches holds Bruges)" }).toContain("Bruges");
  });

  await step("J29#7", async () => {
    const m = "J29: expected: the search is replaced";
    const boolean = '"store manager" AND retail';
    await hit(page.locator('[data-s-pop="boolean"]'), m, "click");
    await expect(page.locator(sel("popSheet")), m).toBeVisible();
    await hit(page.locator(sel("popSheet") + " textarea").first(), m, "fill", boolean);
    const counted = page.waitForResponse("**/api/v3/people-search/count");
    answerCount();
    await counted;
    await page.waitForTimeout(300); // the page takes the count
    await expect(page.locator(sel("popSheet") + " textarea").first(), m + " (what was typed stays)").toHaveValue(
      boolean
    );
    await hit(page.locator(sel("popSheet")).getByRole("button", { name: /Use this search/ }), m, "click");
    await expect(page.locator(sel("popSheet")), m + " (the pop-up closes)").toHaveCount(0);
    await hit(page.locator(sel("seg")).filter({ hasText: "Boolean" }), m, "click");
    await expect(page.locator(sel("boolText")), m).toHaveValue(boolean);
    await expect.poll(searchDoc, { message: m + " (x.searches holds the Boolean)" }).toContain("store manager");
  });
});
