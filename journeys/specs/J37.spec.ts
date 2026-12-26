/* J37: Found people keep their marks, and a paid search runs only when I ask. Real mode, invented people.
   The person page's "Add to a need" stores the person on the need; one found person stored on two lines shows once and keeps
   every mark of both; opening or reloading a search never asks the paid search, a double click on Run now asks it once, a
   search that is not confirmed asks nothing until Confirm. */
import { test, expect, step } from "../lib/journey.ts";
import { partsOf } from "../lib/typed.ts";
import { dropFoundDocs } from "../lib/plant-j20.ts";

const HOME = "/app/ui/index.html";
const CLIENT = "Brivane Group"; // sample/invented-names.json
const FOUND = "j37-found-1";
const OTHER = "j37-other-need"; // a decision kept for a need of the other line
const FOUND_NAME = "Odalys Fenmarrow"; // invented

export type Page = import("@playwright/test").Page;
export type Fixtures = { page: Page; app?: unknown; ids: { next: () => number } };

test("J37: Found people keep their marks", async ({ page, app, ids }: Fixtures) => {
  const { signIn, plant } = partsOf(app);
  const roster = plant.roster().people.slice(0, 3);
  const [a] = roster;
  const [n1, n2] = [ids.next(), ids.next()];
  await plant.resetPageDocs();
  await dropFoundDocs(plant);
  const need = (id: number, name: string) => ({
    id,
    need: name,
    client: CLIENT,
    clientTeam: "Data platform",
    state: "running",
    mine: true,
    invented: true,
    critOK: { at: "2026-12-01T09:00:00Z", by: "Invented recruiter" },
    added: [{ id: FOUND, s: 1 }]
  });
  await plant.doc("x.needs", [need(n1, "Data engineer"), need(n2, "Backend developer")]);
  const line = (marks: object) => ({ id: FOUND, pdl: true, xf: 1, name: null, ...marks });
  await plant.data({
    invented: true,
    people: [
      ...roster.map(p => ({ id: p.id, name: p.name, headline: p.headline, stage: "Sourced" })),
      line({ o01st: { [n1]: 2 }, o01seq: { [n2]: true } }),
      line({ o01st: { [n2]: 3 }, o01seq: { [n1]: true }, o01skip: { [OTHER]: { reason: "Invented reason", at: 1 } } })
    ]
  });
  await plant.doc("x.found", {
    [FOUND]: {
      person: {
        name: FOUND_NAME,
        short: FOUND_NAME,
        headline: "Invented planner",
        positions: [],
        languages: [],
        skills: []
      },
      search: "Invented search",
      at: "2026-12-06T09:00:00.000Z"
    }
  });
  await plant.sql("update app_state set key = 'x.found.0' where key = 'x.found'"); // the page reads the numbered documents
  const KEPT = roster.map(p => p.name);
  const kept = (p: (typeof roster)[number]) => ({
    id: p.id,
    pdl: true,
    name: p.name,
    short: p.name,
    initials: p.name
      .split(" ")
      .map(w => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
    headline: "Data engineer (invented)",
    positions: [{ title: "Data engineer", company: "Invented company", website: "", from: null, to: null }],
    languages: [],
    rawKey: null,
    open_to_work: null
  });
  const search = (id: number, name: string, more: object) => ({
    id,
    name,
    src: "people search",
    way: "sentence",
    text: name,
    at: "2026-12-01T09:00:00.000Z",
    fields: { titles: { inc: ["Data engineer"], exc: [], range: null } },
    need: 0,
    state: "Running",
    sched: "Once",
    found: roster.length,
    pdlPeople: roster.map(kept),
    runs: [["1 December 09:00", roster.length, roster.length]],
    fresh: 0,
    invented: true,
    ...more
  });
  const [sOk, sNew] = [ids.next(), ids.next()];
  await plant.doc("x.searches", [
    search(sOk, "Data engineers Ghent", { ok: { at: "2026-12-01T09:00:00.000Z", by: "" } }),
    search(sNew, "Data engineers Leuven", { found: 0, pdlPeople: [], runs: [] })
  ]);
  page.setDefaultTimeout(15_000);
  const errs: string[] = [];
  const paid: string[] = [];
  const stops: string[] = [];
  const outside: string[] = [];
  await page.route(
    u => !["127.0.0.1", "localhost"].includes(u.hostname),
    r => {
      outside.push(r.request().url());
      return r.abort();
    }
  );
  page.on("request", r => {
    const at = new URL(r.url());
    if (r.method() === "POST" && /^\/api\/v3\/people-search\/(run|person|contact)$/.test(at.pathname))
      paid.push(r.postData() ?? "");
    if (at.pathname === "/api/v3/people-search/run/stop") stops.push(r.postData() ?? "");
  });
  page.on("pageerror", e => errs.push(e.message));
  const addedOf = async (id: number) => {
    const [row] = await plant.sql("select value from app_state where key = 'x.needs'");
    const list = Array.isArray(row?.value) ? row.value : (row?.value?.d ?? []);
    return JSON.stringify(list.find((n: { id: number }) => n.id === id)?.added ?? []);
  };

  await signIn(page, "R1");

  await step("J37#1", async () => {
    const m = "J37: expected: the person page's Add to a need stores the person on the need";
    await page.goto(`${HOME}?view=o01-person&p=0`);
    await page.locator("[data-pn-add]").click();
    await page.locator(`[data-pp-to="0"]`).click();
    await page.locator("[data-pp-addok]").click();
    const why = page.locator("[data-rs-pop] [data-rs-all] input, [data-rs-pop] [data-rs-ln='0'] input").first();
    await why.fill("Builds data pipelines in the same stack");
    await why.press("Enter");
    await expect(page.locator("[data-rs-pop]"), m).toHaveCount(0);
    await expect.poll(() => addedOf(n1), { message: m }).toContain(a.id);
    await page.reload();
    await page.goto(`${HOME}?view=o01-need&tab=people`);
    await expect(page.locator("#view"), m).toContainText(a.name);
  });
  const rowsOf = (name: string) => page.locator('#view [data-tp="people"] [data-t-row]').filter({ hasText: name });
  const openNeed = async (title: string) => {
    await page.goto(`${HOME}?view=o01-needs`);
    await page.locator("#view [data-s-need]").filter({ hasText: title }).first().click();
    await page.goto(`${HOME}?view=o01-need&tab=people`);
    await expect(
      page.locator('#view [data-tp="people"] [data-t-row]').first(),
      "J37: expected: the need's People tab draws"
    ).toBeVisible();
  };

  await step("J37#2", async () => {
    const m = "J37: expected: the found person is one row on each need, with that need's own stage";
    await openNeed("Data engineer");
    await expect(rowsOf(FOUND_NAME), m).toHaveCount(1);
    await expect(rowsOf(FOUND_NAME), m).toContainText("Contacted");
    await openNeed("Backend developer");
    await expect(rowsOf(FOUND_NAME), m).toHaveCount(1);
    await expect(rowsOf(FOUND_NAME), m).toContainText("Replied");
  });

  await step("J37#3", async () => {
    const m = "J37: expected: every mark of both lines is stored after the person is skipped on the first need";
    await openNeed("Data engineer");
    await rowsOf(FOUND_NAME).click();
    await page.locator("#view [data-s-skip]").click();
    await page.locator("#view [data-rs-in]").fill("Invented reason to skip");
    await page.keyboard.press("Enter");
    const marks = async () => {
      const [row] = await plant.sql("select value from app_state where key = 'data'");
      const lines: { id: string; o01st?: object; o01skip?: object; o01seq?: object }[] = (
        row?.value?.d?.people ?? []
      ).filter((p: { id: string }) => p.id === FOUND);
      return JSON.stringify({
        st: Object.assign({}, ...lines.map(l => l.o01st)),
        seq: Object.assign({}, ...lines.map(l => l.o01seq)),
        skipped: Object.keys(Object.assign({}, ...lines.map(l => l.o01skip))).sort()
      });
    };
    await expect.poll(marks, { message: m }).toBe(
      JSON.stringify({
        st: { [n1]: 2, [n2]: 3 },
        seq: { [n1]: true, [n2]: true },
        skipped: [String(n1), OTHER].sort()
      })
    );
    await page.reload();
    await expect(rowsOf(FOUND_NAME), m).toHaveCount(1);
  });

  /** The people a search is asked for: POST people-search/run that starts a run (a follow-up of a run carries its runId). */
  const starts = () => paid.filter(b => !b.includes('"runId"')).length;
  const openSearch = async (name: string) => {
    await page.goto(`${HOME}?view=o01-searches`);
    await page.locator("#view tr[data-sr-open]").filter({ hasText: name }).click();
  };
  const people = page.locator("#view [data-t-row]");

  await step("J37#4", async () => {
    const m = "J37: expected: opening and reloading a search asks the paid search for nothing, and keeps its people";
    await openSearch("Data engineers Ghent");
    await expect(people, m).toHaveCount(KEPT.length);
    await page.reload();
    await expect(people, m).toHaveCount(KEPT.length);
    await openSearch("Data engineers Leuven");
    await expect(page.locator("#view [data-c-run]"), m).toBeVisible();
    expect(paid, m).toEqual([]);
  });

  const runDocs = async () =>
    Number(
      (await plant.sql("select count(*)::int as n from app_state where key ~ '^@server/people-run\\.[^.]+$'"))[0].n
    );
  const names = async () => (await people.locator(".ms-open").allInnerTexts()).map(t => t.trim()).sort();

  await step("J37#5", async () => {
    const m = "J37: expected: a double click on Run now asks for one run";
    await openSearch("Data engineers Ghent");
    await expect(people, m).toHaveCount(KEPT.length);
    const docsBefore = await runDocs();
    await page.locator("#view [data-sr-runnow]").first().dblclick();
    await expect.poll(runDocs, { message: m, timeout: 40_000 }).toBeGreaterThan(docsBefore);
    await expect(page.locator("#view [data-sr-stop], #view [data-run-stop]"), m).toHaveCount(0, { timeout: 40_000 });
    expect(starts(), m).toBe(1);
    expect(stops, m + " (the second click is not a Stop)").toEqual([]);
    expect(await runDocs(), m).toBe(docsBefore + 1);
    await expect(people, m + " (the run's people join the kept ones)").not.toHaveCount(KEPT.length);
    const after = await names();
    expect(new Set(after).size, m + " (every person once)").toBe(after.length);
    expect(after, m + " (the kept people stay)").toEqual(expect.arrayContaining(KEPT));
  });

  let kept6: string[] = [];
  let runsAfter = 0;
  await step("J37#6", async () => {
    const m = "J37: expected: a search whose criteria are not confirmed asks nothing until Confirm and search";
    await openSearch("Data engineers Leuven");
    await expect(page.locator("#view [data-c-count2]"), m).toContainText(/\d+ people match|up to \d+ people/);
    await expect(page.locator("#view [data-c-count2]"), m).toContainText(/credit/);
    expect(starts(), m).toBe(1);
    const docsBefore = await runDocs();
    await page.locator("#view [data-c-run]").click();
    await expect.poll(runDocs, { message: m, timeout: 40_000 }).toBe(docsBefore + 1);
    await expect(page.locator("#view [data-sr-stop], #view [data-run-stop]"), m).toHaveCount(0, { timeout: 40_000 });
    expect(starts(), m).toBe(2);
    kept6 = await names();
    runsAfter = await runDocs();
    expect(kept6.length, m).toBeGreaterThan(0);
  });

  await step("J37#7", async () => {
    const m = "J37: expected: the search that ran shows the same people after a reload, and nothing is asked again";
    const before = paid.length;
    await page.reload();
    await expect(people, m).toHaveCount(kept6.length);
    expect(await names(), m).toEqual(kept6);
    expect(starts(), m).toBe(2);
    expect(
      paid.slice(before).filter(b => b.includes('"runId"')),
      m
    ).toEqual([]);
    expect(await runDocs(), m).toBe(runsAfter);
    expect(outside, m).toEqual([]);
  });

  await step("J37#8", async () => {
    const m = "J37: expected: Stop pressed before the search answers reaches the server with that run's id";
    await openSearch("Data engineers Ghent");
    let started = "";
    let release = () => {};
    const held = new Promise(done => {
      release = () => done(undefined);
    });
    await page.route("**/api/v3/people-search/run", async r => {
      const answer = await r.fetch();
      started = (await answer.json()).runId;
      await held;
      await r.fulfill({ response: answer }).catch(() => {}); // the page may have let the request go
    });
    await page.locator("#view [data-sr-runnow]").first().click();
    await expect.poll(() => started, { message: m, timeout: 40_000 }).not.toBe("");
    await page.locator("#view [data-sr-stop], #view [data-run-stop]").first().click();
    await expect(page.locator("#view [data-sr-runnow]").first(), m).toBeVisible();
    release();
    await expect.poll(() => stops.map(b => JSON.parse(b).runId), { message: m }).toContain(started);
    await expect(page.locator("#view [data-sr-runnow]").first(), m + " (and it stays stopped)").toBeVisible();
    expect(starts(), m).toBe(3);
  });
  await step("J37#9", async () => {
    const m =
      "J37: expected: people left out only for what their profile does not mention come with one press, in one new run";
    await page.unroute("**/api/v3/people-search/run");
    /* the invented people search has no checks of its own: its answers are given those of one that has */
    let notShown = false;
    await page.route("**/api/v3/people-search/run", async r => {
      const answer = await r.fetch(),
        body = await answer.json(),
        asked = r.request().postDataJSON(),
        lb = [{ label: "Locations: Ghent", notMet: 6, notShown: 4 }];
      /* the request that starts a run says it; the run keeps it for its next pages */
      if (!asked.runId) notShown = asked.notShown === true;
      Object.assign(body.progress, { filtered: 10, leftOutBy: lb, asksNotShown: true, notShown });
      await r.fulfill({ response: answer, json: body });
    });
    await openSearch("Data engineers Ghent");
    await page.locator("#view [data-sr-runnow]").first().click();
    const offer = page.locator("#view [data-run-unsaid]");
    await expect(offer, m).toContainText("4 profiles do not mention Locations: Ghent.", { timeout: 40_000 });
    await expect(offer, m).toContainText("new paid run");
    const before = starts();
    await offer.locator("[data-run-unsaid-add]").click();
    await expect.poll(starts, { message: m }).toBe(before + 1);
    expect(JSON.parse(paid.filter(b => !b.includes('"runId"')).at(-1) ?? "{}").notShown, m).toBe(true);
    await expect(page.locator("#view [data-sr-runnow]").first(), m).toBeVisible({ timeout: 40_000 });
    await expect(offer, m + " (and they are not offered again)").toHaveCount(0);
  });
  expect(errs).toEqual([]);
  await plant.close();
});
