/* J35: Start a need from a text or a CRM request, and keep what I typed. Real mode, invented clients and texts, the AI's answers canned in the page.
   New need reads a typed text by itself, once (localhost needs autoread=1 only in sample mode; in real mode it always does); an answer to an older
   text that arrives late never replaces the reading of the newer one; criteria changed or added by hand are kept until the person asks for a new
   draft; a failed reading is not tried again by itself; a need started from a CRM request keeps its link and its text, is not started twice, and
   Use / Undo of the need's Job card fill and empty them. "Draft again from the job text" of a need's page: Keep, Replace, a failed read. */
import { test, expect, step } from "../lib/journey.ts";
import { partsOf } from "../lib/typed.ts";

const NO_REQUESTS = "Vardelune Works"; // sample/invented-names.json
const WITH_REQUEST = "Tindrabel Freight";
const TEXT_A = "Invented ALPHA planner for invented rail works, with a degree in invented studies.";
const TEXT_B = "Invented BETA analyst for invented records, with a degree in invented figures.";
const TEXT_NONE = "Invented NONE text that gives no criteria at all.";
const TEXT_FAIL = "Invented FAIL text that cannot be read.";
const REQUEST_TEXT_2 = "Invented text of the depot request: run the invented night depot.";
const REQUEST_TEXT = "Invented text of the freight request: plan loads across invented depots.";

export type Page = import("@playwright/test").Page;
export type Route = import("@playwright/test").Route;
export type Fixtures = { page: Page; app?: unknown; ids: { take(n: number): number[] } };

/** The canned answer of the reader for a text: one hard criterion and one scored, named after the text. */
const answer = (text: string) => {
  if (/NONE/.test(text)) return { title: null, criteria: [], search: null };
  const tag = /ALPHA/.test(text) ? "Alpha" : "Beta";
  return {
    title: null,
    criteria: [
      { name: `${tag} degree`, type: "hard", weight: 0, assess: "Stated in the need" },
      { name: `${tag} planning`, type: "soft", weight: 5, assess: "Stated in the need" }
    ],
    search: {
      location: [],
      languages: [],
      keywords: [{ concept: `${tag}kw`, fr: [`${tag}kw`], nl: [`${tag}kw`], en: [`${tag}kw`], from: `${tag}kw` }],
      pastCompanies: [],
      currentCompanies: [],
      schools: [],
      fieldsOfStudy: [],
      years: { min: null, max: 6 },
      notes: []
    }
  };
};

test("J35: Start a need from a text or a CRM request", async ({ page, app, ids }: Fixtures) => {
  const { signIn, plant } = partsOf(app);
  const [coPlain, coFreight, reqId, reqId2, needId] = ids.take(5);
  await plant.clearClients([NO_REQUESTS, WITH_REQUEST]);
  await plant.rows("crm_company", [
    { crm_id: String(coPlain), name: NO_REQUESTS, state: 1, name_search: NO_REQUESTS.toLowerCase() },
    { crm_id: String(coFreight), name: WITH_REQUEST, state: 1, name_search: WITH_REQUEST.toLowerCase() }
  ]);
  await plant.rows("crm_opportunity", [
    {
      crm_id: String(reqId),
      title: "Freight planner",
      state: 5,
      crm_created_at: "2026-12-20T09:00:00Z",
      company_id: String(coFreight),
      description: REQUEST_TEXT
    }
  ]);
  await plant.doc("x.needs", [
    { need: "Data engineer", client: NO_REQUESTS, clientTeam: "Data platform", state: "running", mine: true, i: 0 }
  ]);

  page.setDefaultTimeout(15_000);
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  /** The texts the reader was asked to read, in order; a text matching `hold` is answered only when `release()` runs. */
  const reads: string[] = [];
  let hold: RegExp | null = null;
  const held: (() => Promise<void>)[] = [];
  await page.route("**/api/v3/ai/read-need", async (r: Route) => {
    const text = String(r.request().postDataJSON()?.text ?? "");
    reads.push(text);
    if (/FAIL/.test(text))
      return r.fulfill({ status: 503, json: { error: { code: "unavailable", message: "not reached (test)" } } });
    if (hold?.test(text)) {
      held.push(() => r.fulfill({ json: answer(text) }));
      return;
    }
    await r.fulfill({ json: answer(text) });
  });

  const rows = page.locator("[data-s-cname]");
  const stale = page.getByText("The job text changed since Moonshine drafted these criteria.");
  const next = page.locator("[data-s-next]");
  const toTextStep = async (client: string) => {
    await page.goto("about:blank");
    await plant.sql("delete from app_state where key like 'own/%/ui.newneed'"); // the form keeps its writer's draft: a step starts from an empty form
    await page.goto("/app/ui/index.html?view=o01-newneed&autoread=1");
    await page.locator("[data-s-client]").filter({ hasText: client }).click();
    await next.click();
    await expect(page.locator("[data-s-jd]").or(page.locator('[data-s-tab="paste"]')).first()).toBeVisible();
  };
  const typeText = async (text: string) => {
    const paste = page.locator('[data-s-tab="paste"]');
    if (await paste.count()) await paste.click();
    await page.locator("[data-s-jd]").fill(text);
    const title = page.locator("[data-s-title]");
    if (!(await title.inputValue()).trim()) await title.fill("Invented role");
  };
  const back = () => page.locator("[data-s-back]").click();

  await signIn(page, "R1");

  await step("J35#1", async () => {
    const msg = "J35: expected: a typed text is read once by itself, and not again for the same text";
    await toTextStep(NO_REQUESTS);
    await typeText(TEXT_A);
    await next.click();
    await expect(rows.filter({ hasText: "Alpha degree" }), msg).toHaveCount(1);
    expect(reads, msg).toEqual([TEXT_A]);
    await back();
    await next.click();
    await expect(rows.filter({ hasText: "Alpha degree" }), msg).toHaveCount(1);
    expect(reads, msg + " (back and forward, text unchanged)").toEqual([TEXT_A]);
  });

  await step("J35#2", async () => {
    const msg = "J35: expected: the late answer to the older text does not replace the newer text's reading";
    reads.length = 0;
    await back();
    await typeText(TEXT_B);
    hold = /BETA|ALPHA/;
    await next.click();
    await expect.poll(() => held.length, { message: msg }).toBe(1);
    await back();
    await typeText(`${TEXT_A} Also invented depots.`);
    await next.click();
    await held.splice(0)[0]();
    await expect.poll(() => held.length, { message: msg + " (the newer text is read next)" }).toBe(1);
    await expect(rows.filter({ hasText: "Beta degree" }), msg).toHaveCount(0);
    hold = null;
    await held.splice(0)[0]();
    await expect(rows.filter({ hasText: "Alpha degree" }), msg).toHaveCount(1);
    expect(reads.at(-1), msg).toContain("Also invented depots.");
  });

  await step("J35#3", async () => {
    const msg = "J35: expected: criteria changed by hand are kept until the person asks for a new reading";
    await page.locator("[data-s-cname]").filter({ hasText: "Alpha planning" }).click();
    await page.locator('#view [data-cr-win] [data-fid="name"]').fill("Alpha planning by hand");
    await page.locator("#view [data-cr-save]").click();
    await expect(rows.filter({ hasText: "Alpha planning by hand" }), msg).toHaveCount(1);
    const before = reads.length;
    await back();
    await typeText(TEXT_B);
    await next.click();
    await expect(stale, msg).toBeVisible();
    expect(reads.length, msg + " (no new reading by itself)").toBe(before);
    await expect(rows.filter({ hasText: "Alpha planning by hand" }), msg).toHaveCount(1);
    await page.getByRole("button", { name: "Draft again from the text" }).click();
    await expect(rows.filter({ hasText: "Beta degree" }), msg).toHaveCount(1);
    expect(reads.length, msg).toBe(before + 1);
  });

  await step("J35#4", async () => {
    const msg = "J35: expected: the need keeps its link to the request and its text";
    await page.goto("/app/ui/index.html?view=o01-needs");
    await page.locator("[data-s-bgrow]").filter({ hasText: "Freight planner" }).locator("[data-s-bgnew]").click();
    await expect(page.locator("#view .scr.v-o01-need"), msg).toBeVisible();
    await expect(page.locator('[data-tp="brief"] .ned-job'), msg).toContainText(REQUEST_TEXT);
    const { person } = await (await page.request.get("/api/v3/boot")).json();
    await expect
      .poll(async () => (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value?.d?.at(-1), {
        message: msg
      })
      .toMatchObject({
        need: "Freight planner",
        client: WITH_REQUEST,
        boId: `opportunity:${reqId}`,
        jobText: REQUEST_TEXT,
        own: [{ n: person.body.name }]
      });
    /* the person who made it owns it: Mine shows it, and not a need nobody owns */
    await page.goto("/app/ui/index.html?view=o01-needs");
    await page.locator('#view [data-s-scope="0"]').click();
    await expect(page.locator("#view .o01nl-card"), msg).toHaveCount(1);
    await expect(page.locator("#view .o01nl-card"), msg).toContainText("Freight planner");
    await page.locator('#view [data-s-scope="2"]').click();
    await expect(page.locator("#view .o01nl-card"), msg).toHaveCount(2);
  });

  await step("J35#5", async () => {
    const msg = "J35: expected: a request that is a need already is not offered or started again";
    await page.goto("/app/ui/index.html?view=o01-needs");
    await expect(page.locator("#view .scr"), msg).toBeVisible();
    await expect(page.locator("[data-s-bgrow]").filter({ hasText: "Freight planner" }), msg).toHaveCount(0);
    await page.goto("/app/ui/index.html?view=o01-newneed");
    await page.locator("[data-s-client]").filter({ hasText: WITH_REQUEST }).click();
    await expect(page.locator("[data-s-req]").first(), msg).toBeVisible();
    await expect(page.locator("[data-s-req]").filter({ hasText: "Freight planner" }), msg).toHaveCount(0);
    const [{ n }] = await plant.sql(
      "select count(*)::int as n from app_state, jsonb_array_elements(value->'d') e where key = 'x.needs' and e->>'boId' = $1",
      [`opportunity:${reqId}`]
    );
    expect(n, msg).toBe(1);
  });

  const addByHand = async (name: string) => {
    await page.locator("#view [data-s-addwin]").first().click();
    await page.locator("#view [data-owntop]").click();
    await page.locator('#view [data-cr-win] [data-fid="name"]').fill(name);
    await page.locator("#view [data-cr-save]").click();
  };

  await step("J35#6", async () => {
    const msg =
      "J35: expected: a criterion added by hand stays through a draft, a later draft and the removal of another";
    await toTextStep(NO_REQUESTS);
    await typeText(TEXT_NONE);
    hold = /NONE/;
    reads.length = 0;
    await next.click();
    await expect.poll(() => held.length, { message: msg }).toBe(1);
    await addByHand("Hand licence");
    await expect(rows.filter({ hasText: "Hand licence" }), msg + " (added while the drafting runs)").toHaveCount(1);
    hold = null;
    await held.splice(0)[0]();
    await expect(page.locator("#view [data-s-scard][aria-busy=true]"), msg).toHaveCount(0);
    await expect(rows.filter({ hasText: "Hand licence" }), msg + " (the draft ended with nothing)").toHaveCount(1);
    await back();
    await typeText(TEXT_A);
    await next.click();
    await page.getByRole("button", { name: "Draft again from the text" }).click();
    await expect(rows.filter({ hasText: "Alpha degree" }), msg).toHaveCount(1);
    await expect(rows.filter({ hasText: "Hand licence" }), msg + " (kept by the later draft)").toHaveCount(1);
    await page.locator("[data-s-line]").filter({ hasText: "Alpha planning" }).locator("[data-s-crm]").click();
    await expect(rows.filter({ hasText: "Alpha planning" }), msg).toHaveCount(0);
    await expect(rows.filter({ hasText: "Alpha degree" }), msg + " (only the removed one went)").toHaveCount(1);
    await expect(rows.filter({ hasText: "Hand licence" }), msg + " (only the removed one went)").toHaveCount(1);
  });

  await step("J35#7", async () => {
    const msg = "J35: expected: a failed reading is not tried again by itself, and Read again is offered";
    await toTextStep(NO_REQUESTS);
    await typeText(TEXT_FAIL);
    reads.length = 0;
    await next.click();
    const again = page.getByRole("button", { name: /Read again/ });
    await expect(again, msg).toBeVisible();
    await back();
    await next.click();
    await expect(again, msg).toBeVisible();
    expect(reads, msg + " (one try only)").toEqual([TEXT_FAIL]);
    await again.click();
    await expect.poll(() => reads.length, { message: msg + " (the button reads again)" }).toBe(2);
  });

  const crits = page.locator('.ned-b[data-t="crit"] [data-crit]');
  const redraftNeed = async () => {
    const edit = page.locator('.ned-b[data-t="crit"] [data-ned-edit]');
    if (await edit.count()) await edit.click();
    await page.locator('.ned-b[data-t="crit"] [data-o01cc-redraft]').click();
  };

  await step("J35#8", async () => {
    const msg = "J35: expected: Draft again on a need's page changes the list only when the person replaces it";
    const crit = (id: string, name: string, w: number, must: boolean) => ({
      id,
      name,
      must,
      w,
      def: `${name} (invented definition)`
    });
    await plant.doc(
      "x.needs",
      await plant.criteria([
        {
          id: needId,
          need: "Invented tunnel planner",
          client: NO_REQUESTS,
          clientTeam: "Data platform",
          state: "running",
          mine: true,
          started: true,
          invented: true,
          own: [{ n: "Ilse Marvent", i: "IM", me: true }],
          jobText: TEXT_A,
          critOK: null,
          crit: [crit("m1", "Tunnel licence", 0, true), crit("c1", "Tunnel planning", 100, false)]
        }
      ])
    );
    await page.goto("/app/ui/index.html?view=o01-need");
    await expect(crits.filter({ hasText: "Tunnel licence" }), msg).toHaveCount(1);
    // the text the page sends is TEXT_A, answered by the Alpha draft
    await page.locator('.ned-b[data-t="crit"] [data-ned-edit]').click();
    const before = await crits.allInnerTexts();
    await redraftNeed();
    await expect(page.locator(".o01cc-dlg"), msg).toBeVisible();
    await page.locator(".o01cc-dlg [data-o01cc-keep]").click();
    await expect(page.locator(".o01cc-dlg"), msg).toHaveCount(0);
    await expect.poll(() => crits.allInnerTexts(), { message: msg + " (Keep changes nothing)" }).toEqual(before);
    await redraftNeed();
    await page.locator(".o01cc-dlg [data-o01cc-replace]").click();
    await expect(crits.filter({ hasText: "Alpha degree" }), msg + " (Replace swaps the list)").toHaveCount(1);
    await expect(crits.filter({ hasText: "Tunnel" }), msg).toHaveCount(0);
    await page.goto("/app/ui/index.html?view=o01-need");
    await expect(crits.filter({ hasText: "Alpha degree" }), msg + " (kept after opening again)").toHaveCount(1);
    await plant.doc("x.needs", [
      { ...(await plant.sql("select value from app_state where key = 'x.needs'"))[0].value.d[0], jobText: TEXT_FAIL }
    ]);
    await page.goto("/app/ui/index.html?view=o01-need");
    await expect(crits.filter({ hasText: "Alpha degree" })).toHaveCount(1);
    await page.locator('.ned-b[data-t="crit"] [data-ned-edit]').click();
    const kept = await crits.allInnerTexts();
    await redraftNeed();
    await expect(
      page.locator('.ned-b[data-t="crit"] [data-o01cc-fail]'),
      msg + " (a failed read says so)"
    ).toBeVisible();
    await expect(page.locator(".o01cc-dlg"), msg).toHaveCount(0);
    await expect.poll(() => crits.allInnerTexts(), { message: msg + " (a failed read changes nothing)" }).toEqual(kept);
  });

  await step("J35#9", async () => {
    const msg = "J35: expected: Use fills the need from the request with its link and text, and Undo takes them out";
    await plant.rows("crm_opportunity", [
      {
        crm_id: String(reqId2),
        title: "Depot controller",
        state: 5,
        crm_created_at: "2026-12-21T09:00:00Z",
        company_id: String(coFreight),
        description: REQUEST_TEXT_2
      }
    ]);
    await plant.doc("x.needs", [
      { need: "Untitled need", client: "No client", clientTeam: "", state: "running", mine: true, started: false, i: 0 }
    ]);
    await plant.doc("x.searches", [
      {
        name: "Invented first search",
        src: "LinkedIn",
        ic: "linkedin",
        sched: "Once",
        found: 0,
        fresh: 0,
        state: "Scheduled",
        need: 0,
        at: "2026-12-08T07:00:00.000Z"
      }
    ]);
    await page.goto("/app/ui/index.html?view=o01-need");
    await page.locator('#view .ned-start[data-way="crm"]').click();
    await page
      .locator("#view .ned-b [data-s-rq]")
      .filter({ hasText: "Depot controller" })
      .locator("[data-s-use]")
      .click();
    await expect(page.locator("#view [data-s-filled]"), msg).toBeVisible();
    const stored = async () => (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value?.d?.[0];
    await expect.poll(stored, { message: msg }).toMatchObject({
      need: "Depot controller",
      boId: `opportunity:${reqId2}`,
      jobText: REQUEST_TEXT_2
    });
    await page.locator("#view [data-s-undo]").click();
    await expect(page.locator("#view [data-s-filled]"), msg).toHaveCount(0);
    await expect.poll(async () => (await stored())?.boId ?? null, { message: msg + " (the link is out)" }).toBeNull();
    expect((await stored())?.jobText ?? null, msg + " (the text is out)").toBeNull();
    expect((await stored())?.need, msg).toBe("Untitled need");
  });

  await step("J35#10", "types a text while the text of the CRM request is still on its way", async () => {
    const msg = "J35: expected: a text typed while the CRM's own is still being fetched stays, and neither is lost";
    const late: (() => Promise<void>)[] = [];
    await page.route("**/request?id=*", async (r: Route) => {
      late.push(() => r.continue());
    });
    await toTextStep(WITH_REQUEST);
    await expect.poll(() => late.length, { message: msg }).toBe(1);
    await typeText(TEXT_B);
    await late[0]();
    const area = page.locator("[data-s-jd]"),
      swap = page.locator("[data-s-spare]");
    await expect(swap, msg).toHaveText("Use the CRM's text");
    await expect(area, msg).toHaveValue(TEXT_B);
    await swap.click();
    await expect(area, msg).toHaveValue(REQUEST_TEXT_2);
    await expect(swap, msg).toHaveText("Put it back");
    await swap.click();
    await expect(area, msg + " (the typed text is back)").toHaveValue(TEXT_B);
  });

  await step("J35#11", "reloads the page after a reading, then types another text", async () => {
    const msg = "J35: expected: a search nobody changed by hand still gives way to the reading of a newer text";
    await toTextStep(NO_REQUESTS);
    await typeText(TEXT_A);
    await next.click();
    await expect(page.locator("#view").getByText("Alphakw").first(), msg).toBeVisible();
    await expect
      .poll(async () =>
        JSON.stringify(await plant.sql("select value from app_state where key like 'own/%/ui.newneed'"))
      )
      .toContain("Alphakw");
    await page.reload();
    await expect(page.locator("#view").getByText("Alphakw").first(), msg + " (it is there again)").toBeVisible();
    await back();
    await typeText(TEXT_B);
    await next.click();
    await expect(page.locator("#view").getByText("Betakw").first(), msg).toBeVisible();
    await expect(page.locator("#view").getByText("Alphakw"), msg).toHaveCount(0);
  });

  await step("J35#12", "opens Calibration while the people are still being searched", async () => {
    const msg = "J35: expected: nobody is said to match before the search of the database answered";
    await expect(page.getByText("Weights drafted with the criteria"), msg + " (whose weights these are)").toBeVisible();
    const late: (() => Promise<void>)[] = [];
    await page.route("**/api/v3/copy/match", async (r: Route) => {
      late.push(() => r.fulfill({ json: { available: true, people: [] } }));
    });
    await next.click();
    await expect.poll(() => late.length, { message: msg }).toBe(1);
    await expect(page.locator("[data-cal-wait]"), msg).toBeVisible();
    await expect(page.getByText("Nobody to review yet"), msg).toHaveCount(0);
    await late[0]();
    await expect.poll(() => late.length, { message: msg + " (asked once more, without a CV)" }).toBe(2);
    await late[1]();
    await expect(page.getByRole("heading", { name: "Nobody to review yet" }), msg).toBeVisible();
    expect(errs, "J35: expected: no page error on the way").toEqual([]);
  });
  await plant.close();
});
