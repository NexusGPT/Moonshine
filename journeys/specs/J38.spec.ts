/* J38: the first day of an agency that starts with its own data, on an app of its own with an EMPTY database (app.startCopy).
   Every screen is opened and read against the names of the sample agency, which are read from sample/ when the test runs: one
   invented person on an own-data installation fails here, with the screen's name.
   Invented data only: the agency Harbour team, one client and one person. No service is called, and every request that would leave
   this machine is aborted and counted. */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, step, test } from "../lib/journey.ts";
import type { JourneyFixtures } from "../lib/journey.ts";
import { plantFor } from "../lib/plant.ts";

type Page = import("@playwright/test").Page;
type Locator = import("@playwright/test").Locator;

const LEAD = { name: "Maren Oldwick", email: "maren.oldwick@agency.example", password: "quay-lamp-3315" };
const TEAM = "Harbour team";
const CLIENT = "Northmere Quays";
const PERSON = { id: "own-1", first: "Maelis", last: "Quarrington", name: "Maelis Quarrington", title: "Quay planner" };

/** The names of the sample agency, its people and its clients: those of the list of invented names that its files hold. */
function sampleNames(root: string) {
  const dir = path.join(root, "sample");
  const list: { names: string[]; people: string[] } = JSON.parse(
    readFileSync(path.join(dir, "invented-names.json"), "utf8")
  );
  const held = readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter(f => f.endsWith(".json") && f !== "invented-names.json")
    .map(f => readFileSync(path.join(dir, f), "utf8"))
    .join("\n");
  return [...list.names, ...list.people].filter(name => held.includes(name));
}

/** All a person can read on the page: its words, the tips and the labels, and what stands in the boxes. */
const readable = (p: Page) =>
  p.evaluate(() => {
    const said = [document.body.innerText];
    for (const e of document.querySelectorAll("[data-tip], [title], [aria-label], [placeholder]"))
      for (const a of ["data-tip", "title", "aria-label", "placeholder"]) said.push(e.getAttribute(a) ?? "");
    for (const e of document.querySelectorAll("input, textarea")) if ("value" in e) said.push(String(e.value));
    return said.join("\n");
  });
/** The figures above zero that stand alone on the screen: in a tile, a tab or a cell. */
const figures = (p: Page) =>
  p.locator("#view").evaluate(view =>
    [...view.querySelectorAll("*")]
      .filter(e => !e.children.length && /^\d[\d.,]*%?$/.test(e.textContent?.trim() ?? "") && e.getClientRects().length)
      .map(e => e.textContent?.trim() ?? "")
      .filter(t => Number.parseFloat(t.replaceAll(",", "")) > 0)
  );
const win = (p: Page) => p.locator("[data-ck-veil]");
const tiles = (p: Page) => win(p).locator("[data-ck-pick]");
const row = (p: Page, kind: string) => p.locator(`[data-setup-row="${kind}"]`);
/** The line that says a part is not connected, beside an act that waits for it. */
const line = (p: Page, kind: string) => p.locator(`#nc-line-${kind}`);

test("J38: the first day of an agency with its own data", async ({
  page,
  app,
  repoCopy
}: JourneyFixtures & { page: Page }) => {
  test.setTimeout(180_000);
  const copy = repoCopy();
  const NAMES = sampleNames(copy);
  const started = await app.startCopy(copy, { settings: path.join(copy, "moonshine.settings.yaml") });
  const plant = plantFor(started.databaseUrl);
  const at = (view: string) => `${started.url}/app/ui/index.html?view=${view}`;
  const stored = async (key: string) =>
    JSON.stringify(await plant.sql("select value from app_state where key = $1", [key]));

  let outside = 0;
  const errs: string[] = [];
  const watch = async (p: Page) => {
    p.on("pageerror", e => errs.push(String(e).slice(0, 200)));
    await p.context().route(
      u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname),
      r => {
        outside += 1;
        return r.abort();
      }
    );
  };
  page.setDefaultTimeout(8000);
  await watch(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  /** Nothing of the sample agency can be read on this screen, and with figures: none but zero stands on it. */
  async function ownOnly(p: Page, where: string, o: { figures?: boolean } = {}) {
    const text = await readable(p);
    const why = `J38: expected: nothing invented on ${where}`;
    expect(
      NAMES.filter(name => text.includes(name)),
      `${why}: no name of the sample agency`
    ).toEqual([]);
    const lines = text.split("\n").filter(l => /\bsample|invented|practice/i.test(l));
    expect(
      lines.filter(l => l.trim() !== "Look around with a sample agency"),
      `${why}: no word of a sample`
    ).toEqual([]);
    if (o.figures) expect(await figures(p), `${why}: no figure above zero`).toEqual([]);
  }
  /** The screen has said what it says with nothing in it, or shows somebody invented: then it is read whole. */
  async function opens(where: string, words: string, o: { figures?: boolean }) {
    const drawn = async () => {
      const text = await readable(page);
      return text.includes(words) || NAMES.some(name => text.includes(name));
    };
    await expect.poll(drawn, { message: `J38: expected: ${where} opens and says "${words}"` }).toBe(true);
    await ownOnly(page, where, o);
  }
  async function closeWindow(p: Page, opener: Locator) {
    await p.keyboard.press("Escape");
    await expect(win(p), "J38: expected: Escape closes the window").toHaveCount(0);
    await expect(opener, "J38: expected: the button that opened the window has the focus again").toBeFocused();
  }

  await step("J38#1", async () => {
    const msg = "J38: expected: the first account names its team, and its own data is the start already chosen";
    expect(NAMES.length, "J38: the names of the sample agency are read from sample/").toBeGreaterThan(10);
    await page.goto(at("o01-home"));
    await page.locator("#go").click();
    await page.locator("#x-name").fill(LEAD.name);
    await page.locator("#x-email").fill(LEAD.email);
    await page.locator("#x-password").fill(LEAD.password);
    await page.locator("#go").click();
    await expect(page.locator("body"), msg).toHaveAttribute("data-state", "team");
    await page.locator("#x-team").fill(TEAM);
    const made = page.waitForResponse(r => r.url().endsWith("/api/welcome/first-team"));
    await expect(page.getByRole("radio", { name: "My own data" }), msg).toBeChecked();
    await page.locator("#go").click();
    expect((await made).status(), msg).toBe(200);
    await expect(page.locator(".setup-card"), msg).toBeVisible();
  });

  await step("J38#2", async () => {
    const msg =
      "J38: expected: Home offers five steps in order, one of them black, and the sample agency as a quiet link";
    await expect(page.locator("#view h1"), msg).toContainText("Maren");
    await expect(page.locator(".setup-card"), msg).toHaveCount(1);
    const rows = await page.locator(".setup-card li").evaluateAll(l => l.map(e => e.getAttribute("data-setup-row")));
    expect(rows, msg).toEqual(["crm", "people-search", "messaging", "ai-steps", "need"]);
    await expect(page.locator("#view .btn.pri"), msg).toHaveCount(1);
    await expect(row(page, "crm").locator(".btn.pri"), msg).toHaveText("Connect");
    await expect(page.locator("[data-setup-sample]"), msg).toHaveText("Look around with a sample agency");
    await expect(page.locator(".sample-tag"), msg).toHaveCount(0);
    await ownOnly(page, "Home", { figures: true });
  });

  await step("J38#3", async () => {
    /* a copy asked for with no CRM: the sample CRM that comes with the app may bring nothing in. The screens below say it if it does */
    const COPY = `${started.url}/api/v3/crm-sync`;
    await page.request.post(`${COPY}/start`, { headers: { origin: started.url }, data: { kind: "manual" } });
    const copyNow = async () => (await (await page.request.get(COPY)).json()).copy?.state;
    await expect.poll(copyNow, { message: "J38: no copy is under way" }).not.toBe("copying");
    /* what each screen of the menu says with nothing in it: its words are there, so all it had to say was read */
    const says: { [view: string]: string } = {
      "o01-home": "Get set up",
      "o01-dash": "No figure yet",
      "o01-needs": "No need yet",
      "o01-people": "No CRM connected",
      "o01-sequences": "No sequence yet",
      "o01-inbox": "No conversation yet",
      "o01-connections": "Not connected",
      "o01-team": LEAD.email
    };
    const menu = await page
      .locator(".side .nav a[data-go]")
      .evaluateAll(l => l.map(a => a.getAttribute("data-go") ?? ""));
    expect(menu, "J38: expected: every screen of the menu is known to this journey").toEqual(Object.keys(says));
    for (const view of menu) {
      await page.locator(`.side .nav a[data-go="${view}"]`).click();
      /* Connections counts the services and Team its people and its rules, which are real */
      await opens(view, says[view], { figures: !/connections|team/.test(view) });
    }
    /* and those the menu does not hold */
    for (const [view, words] of Object.entries({
      "o01-clients": "No CRM connected",
      "o01-searches": "No need yet",
      "o01-search": "Create a need"
    })) {
      await page.goto(at(view));
      await opens(view, words, { figures: true });
    }
  });

  await step("J38#4", async () => {
    const msg =
      "J38: expected: every part that is not connected asks which service first, and offers none that is invented";
    await page.goto(at("o01-connections"));
    for (const kind of ["crm", "people-search", "messaging", "ai-steps"]) {
      const opener = page.locator(`[data-cx-open^="${kind}/"]`);
      await opener.click();
      await expect(tiles(page).nth(1), `${msg} (${kind})`).toBeVisible();
      await expect(win(page).locator("input"), `${msg} (${kind})`).toHaveCount(0);
      await ownOnly(page, `the window of ${kind}`);
      await closeWindow(page, opener);
    }
    /* one real service alone is no choice: its window opens on its box */
    const opener = page.locator('[data-cx-open^="typing-suggestions/"]');
    await opener.click();
    await expect(win(page).locator("input").first(), `${msg} (one service alone)`).toBeVisible();
    await expect(tiles(page), `${msg} (one service alone)`).toHaveCount(0);
    await closeWindow(page, opener);
    /* "Test all" counts what the page lists as connected, and no part that nobody set up */
    const tested = await page.locator('[data-cx-tile][aria-label$=": Connected"]').count();
    await page.locator("[data-cx-all]").click();
    await expect(page.locator("#toast"), msg).toContainText(`${tested} tested`);
  });

  await step("J38#5", async () => {
    const msg = "J38: expected: an agency without a CRM or an AI says so once, and can still connect one later";
    await page.goto(at("o01-home"));
    for (const [kind, words, next] of [
      ["crm", "We don't use a CRM", "people-search"],
      ["ai-steps", "Work without AI", "need"]
    ]) {
      const skip = page.locator(`[data-setup-skip="${kind}"]`);
      await expect(skip, msg).toHaveText(words);
      const saved = page.waitForResponse(r => r.url().endsWith("/setup/skip"));
      await skip.click();
      await expect(row(page, kind), msg).toHaveCount(0);
      await expect(row(page, next).locator(".btn"), `${msg} (the next step has the focus)`).toBeFocused();
      expect((await saved).status(), msg).toBe(200);
    }
    await page.locator('.side a[data-go="o01-people"]').click();
    await expect(page.locator("#view"), msg).toContainText("No one here yet");
    await expect(page.locator("#view"), msg).not.toContainText("No CRM connected");
    await page.locator('.side a[data-go="o01-connections"]').click();
    await expect(page.locator('[data-cx-open^="crm/"]'), msg).toHaveText("Connect");
    /* the agency changes its mind: the next steps start from Home with the CRM still to connect */
    await plant.sql("delete from app_state where key = '@server/setup'");
  });

  await step("J38#6", async () => {
    const msg = "J38: expected: a need is written by hand, with no CRM, no people search and no AI";
    const asked: string[] = [];
    const listen = (r: import("@playwright/test").Request) => {
      if (/\/api\/v3\/(ai|people-search)\//.test(r.url())) asked.push(new URL(r.url()).pathname);
    };
    page.on("request", listen);
    await page.goto(at("o01-home"));
    /* the lists of the CRM answer once the person is in the box: drawn again, the page leaves them there */
    let answers = () => {};
    const held = new Promise<void>(go => {
      answers = go;
    });
    const LISTS = /\/api\/v3\/copy\/(clients|requests)$/;
    await page.route(LISTS, async r => {
      await held;
      await r.continue();
    });
    await row(page, "need").locator(".btn").click();
    const client = page.locator("[data-s-cq]");
    await client.click();
    await client.evaluate(e => e.setAttribute("data-first", ""));
    answers();
    await expect(page.locator("[data-s-cq][data-first]"), `${msg} (the lists are drawn)`).toHaveCount(0);
    await expect(client, `${msg} (the box keeps the focus)`).toBeFocused();
    await page.keyboard.type(CLIENT);
    await expect(client, `${msg} (every letter is there)`).toHaveValue(CLIENT);
    await page.unroute(LISTS);
    await expect(line(page, "crm"), msg).toHaveText("No CRM connected");
    await page.locator("[data-s-cnew]").click();
    await page.locator("[data-s-next]").click();
    /* the ready-made descriptions say what they are, and not how often somebody used them */
    await page.locator('[data-s-tab="ready"]').click();
    await expect(page.locator("[data-s-tpl]").first(), msg).toBeVisible();
    for (const words of await page.locator("[data-s-tpl]").allInnerTexts())
      expect(words, `${msg} (no invented count of uses)`).not.toMatch(/\d|used/i);
    await page.locator('[data-s-tab="paste"]').click();
    await page
      .locator("[data-s-jd]")
      .fill("We look for a quay planner in Ghent. English and Dutch required. Five years experience in planning.");
    await page.locator("[data-s-title]").fill(PERSON.title);
    await expect(line(page, "ai-steps"), msg).toHaveText("No AI connected");
    await ownOnly(page, "New need, the job description");
    await page.locator("[data-s-next]").click();
    await page.locator("[data-s-addwin]").first().click();
    await page.locator("[data-cr-win] [data-owntop]").click();
    await page.locator('[data-cr-win] input[data-fid="name"]').fill("Plans crane work");
    await page.locator("[data-cr-win] [data-cr-save]").click();
    await expect(page.locator("[data-s-cname]", { hasText: "Plans crane work" }).first(), msg).toBeVisible();
    await expect(line(page, "people-search"), msg).toHaveText("No people search connected");
    await ownOnly(page, "New need, the criteria");
    await page.locator("[data-s-next]").click();
    await page.locator("[data-cal-later]").first().click();
    await expect(page.locator("[data-s-next]"), `${msg} (no search is promised)`).toHaveText("Create the need");
    await page.locator("[data-s-next]").click();
    await page.locator('#view [data-go="o01-need"]').click();
    await expect(page.locator("#view h1"), msg).toHaveText(PERSON.title);
    await ownOnly(page, "the need");
    await expect.poll(() => stored("x.needs"), { message: `${msg} (it is kept)` }).toContain(CLIENT);
    expect(asked, `${msg} (nothing asks a service that is not there)`).toEqual([]);
    page.off("request", listen);
  });

  await step("J38#7", async () => {
    const msg = "J38: expected: a search with no people search asks for one, keeps its sentence and calls nothing";
    const asked: string[] = [];
    const listen = (r: import("@playwright/test").Request) => {
      if (/people-search|copy\/match|crm\/people/.test(r.url())) asked.push(new URL(r.url()).pathname);
    };
    page.on("request", listen);
    await page.goto(at("o01-search"));
    /* with nothing connected "Select manually" holds nothing: no value, no number of people, no source to search in */
    await page.locator('[data-s-way="manual"]').click();
    const sheet = page.locator(".o01sheet");
    await expect(sheet.locator("[data-s-grp]").first(), msg).toBeVisible();
    for (const field of await sheet.locator("[data-s-grp]").all()) {
      await field.click();
      const words = await sheet.innerText();
      expect(words, `${msg} (no value of the sample's search)`).not.toMatch(/contract manager|claim manager|fidic/i);
      expect(words, `${msg} (no invented number of people)`).not.toMatch(/\d\s*people|\+\d/i);
    }
    await expect(sheet.locator("[data-s-src]"), `${msg} (no source is listed)`).toHaveCount(0);
    await expect(sheet.locator("[data-s-run]"), msg).toBeDisabled();
    await expect(sheet.locator("footer").locator(line(page, "people-search")), msg).toHaveText(
      "No people search connected"
    );
    await page.keyboard.press("Escape");
    await expect(sheet, msg).toHaveCount(0);
    /* a sentence of their own */
    const sentence = "Quay planners in Ghent, 5 years of planning";
    await page.locator("[data-s-q]").fill(sentence);
    await page.locator("[data-s-run]").click();
    await expect(line(page, "people-search"), `${msg} (where the count goes)`).toHaveText("No people search connected");
    await expect(page.locator("[data-s-go], [data-c-run]"), `${msg} (nothing to run)`).toHaveCount(0);
    await expect(page.locator("#view"), msg).toContainText("Ghent");
    await page.keyboard.press("Control+Enter");
    await ownOnly(page, "New search");
    expect(asked, msg).toEqual([]);
    page.off("request", listen);
  });

  await step("J38#8", async () => {
    const msg =
      "J38: expected: with no messaging and no AI nothing is sent, nothing is drafted and what was typed stays";
    /* what an agency holds after some weeks: a person in a need, their answer, a sequence that was paused */
    await plant.doc("x.needs", [
      {
        need: PERSON.title,
        client: CLIENT,
        state: "open",
        mine: true,
        own: [{ n: LEAD.name, i: "MO", me: true }],
        people: [`id:${PERSON.id}`],
        added: [{ id: `id:${PERSON.id}`, s: 1, at: "2026-12-20T07:00:00Z" }]
      }
    ]);
    await plant.data({
      invented: true,
      people: [
        {
          id: PERSON.id,
          name: PERSON.name,
          firstName: PERSON.first,
          lastName: PERSON.last,
          headline: PERSON.title,
          location: "Ghent",
          stage: "Selected",
          kept: true,
          positions: [{ title: PERSON.title, company: CLIENT, from: 2021, to: "now", description: "Plans the quays." }]
        }
      ]
    });
    await plant.doc("x.inbox", {
      c: {
        "t-own-1": {
          who: `id:${PERSON.id}`,
          mode: "real",
          ch: "msg",
          need: 0,
          own: 0,
          unread: true,
          status: "waiting",
          added: true,
          person: 0,
          replies: [],
          msgs: [{ by: "them", day: "21 December", at: "17:40", t: "Hello, how many days on site?" }]
        }
      }
    });
    await plant.doc("x.sequences", {
      list: [
        {
          id: "d1",
          name: "Quay planners",
          need: 0,
          own: [0],
          state: "paused",
          people: 1,
          sent: 0,
          replied: 0,
          real: true,
          steps: [{ ch: "msg", d: 0, b: "Hello {first}, these are my own words." }]
        }
      ],
      enrolled: { d1: [PERSON.id] },
      runs: { d1: {} },
      tests: []
    });
    const WORDS = "My own words";
    const sent: string[] = [];
    page.on("request", r => {
      if (/\/api\/(v3\/ai|actions)\//.test(r.url())) sent.push(new URL(r.url()).pathname);
    });
    /** What the page still had to save is saved. */
    const kept = () => page.evaluate(() => Reflect.get(window, "moonshine").AppStore.flush());
    /** Disabled, described by the one line on messaging, and a press does nothing. */
    async function waits(button: Locator, where: string) {
      await expect(button, `${msg} (${where})`).toBeDisabled();
      await expect(button, `${msg} (${where})`).toHaveAttribute("aria-describedby", "nc-line-messaging");
      await expect(line(page, "messaging"), `${msg} (${where})`).toHaveText("No messaging connected");
      await button.click({ force: true });
    }

    await page.goto(at("o01-inbox"));
    await page.locator("[data-s-th]").first().click();
    const box = page.locator("[data-s-text]");
    await box.fill(WORDS);
    /* opened, it is read: what is stored from here on may not change */
    await kept();
    const inbox = await stored("x.inbox");
    await waits(page.locator("[data-s-send]"), "Inbox");
    await page.locator("[data-s-suggest]").click();
    await expect(line(page, "ai-steps"), `${msg} (Draft in the Inbox)`).toHaveText("No AI connected");
    await expect(box, `${msg} (Draft gives the box the focus)`).toBeFocused();
    await page.keyboard.press("Control+Enter");
    await page.keyboard.press("Meta+Enter");
    await expect(box, `${msg} (Ctrl and Enter)`).toHaveValue(WORDS);
    /* Escape closes the window that opened over the conversation, and the conversation stays */
    const connect = page.locator('[data-nc-connect="messaging"]');
    await connect.click();
    await expect(tiles(page).first(), msg).toBeVisible();
    await closeWindow(page, connect);
    await expect(box, `${msg} (the conversation stays open)`).toHaveValue(WORDS);
    await ownOnly(page, "a conversation");
    await kept();
    expect(await stored("x.inbox"), `${msg} (x.inbox is the same)`).toBe(inbox);

    const people = await stored("data");
    await page.goto(at("o01-profile"));
    await page.locator('[data-pf-tab="messages"]').first().click();
    await page.locator("[data-pf-write]").click();
    await expect(line(page, "ai-steps"), `${msg} (Draft on a profile)`).toHaveText("No AI connected");
    await page.locator("[data-pf-draft]").fill(WORDS);
    await waits(page.locator("[data-pf-send]"), "a profile");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator("[data-pf-draft]"), msg).toHaveValue(WORDS);
    await ownOnly(page, "a profile");
    await kept();
    expect(JSON.parse(await stored("data"))[0].value.d.people[0].pf?.[0]?.sent ?? [], msg).toEqual([]);
    expect(people, msg).toContain(PERSON.name);

    const sequences = await stored("x.sequences");
    await page.goto(at("o01-sequences&state=open"));
    await waits(page.locator("[data-sq-pause]"), "a paused sequence");
    await page.locator("[data-sq-addp]").first().click();
    await waits(page.locator("[data-sq-addok]"), "people to add to a sequence");
    await ownOnly(page, "a sequence");
    await kept();
    expect(await stored("x.sequences"), `${msg} (x.sequences is the same)`).toBe(sequences);
    expect(sent, `${msg} (no send and no draft was asked for)`).toEqual([]);
    /* the rest of the day starts from an installation that holds nothing again */
    await page.goto("about:blank");
    await plant.resetPageDocs();
  });

  expect(errs, "J38: expected: no page of the journey met an error").toEqual([]);
  expect(outside, "J38: expected: no request left this machine").toBe(0);
  await plant.close();
});
