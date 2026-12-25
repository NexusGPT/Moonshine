/* J38: the first day of an agency that starts with its own data, on an app of its own with an EMPTY database (app.startCopy), from
   the name of the team to the first copy of its CRM. Every screen is opened and read against the names of the sample agency, which
   are read from sample/ when the test runs: one invented person on an own-data installation fails here, with the screen's name.
   Invented data only: the agency Harbour team, its CRM made in the copy (connectors/crm/harbour) and a stand-in of that CRM on
   127.0.0.1. The services that come with the app are never called: every answer of theirs is planted (page.route), and their
   windows are found by what they draw, never by a name. Every request that would leave this machine is aborted and counted. */

import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { expect, step, test } from "../lib/journey.ts";
import type { JourneyFixtures } from "../lib/journey.ts";
import { plantFor } from "../lib/plant.ts";
import { listenLocal } from "../lib/stand-ins.ts";

type Page = import("@playwright/test").Page;
type Locator = import("@playwright/test").Locator;

const LEAD = { name: "Maren Oldwick", email: "maren.oldwick@agency.example", password: "quay-lamp-3315" };
const MEMBER = { name: "Joris Penhallow", email: "joris.penhallow@agency.example", password: "lamp-of-quays-92" };
const TEAM = "Harbour team";
const CLIENT = "Northmere Quays";
const PERSON = { id: "own-1", first: "Maelis", last: "Quarrington", name: "Maelis Quarrington", title: "Quay planner" };
const KEY = "invented-key-J38-5b1e";
const LAPTOP = { width: 1280, height: 720 };
/** 120 characters, the longest name a connector may answer */
const LONG = "An invented agency of the northern harbour towns ".repeat(3).slice(0, 119).concat("x");
const PAGE_OF_PEOPLE = 40;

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

/** The agency's own CRM, as two files of the copy: the connector, which reads the stand-in, and its window. */
function ownCrm(root: string, url: string) {
  const dir = path.join(root, "connectors", "crm", "harbour");
  mkdirSync(dir);
  writeFileSync(
    path.join(dir, "index.ts"),
    `// Invented connector of the agency of journey J38.
import { ConnectorError } from "../../../server/connectors/errors.ts";
export default function create({ key: given = null } = {}) {
  let key = given ?? "";
  const ask = async (what, k = key) => {
    const r = await fetch(${JSON.stringify(url)} + what, { headers: { authorization: k } });
    if (!r.ok) throw new ConnectorError({ 401: "refused", 404: "not-found" }[r.status] ?? "unavailable");
    return r.json();
  };
  const list = what => async ({ after } = {}) => ask(what + "?page=" + (after ?? "1"));
  return {
    label: "Harbour CRM",
    connect: {
      needsKey: true,
      test: async ({ key: typed } = {}) => {
        try {
          const { account } = await ask("/account", typed ?? key);
          if (typed) key = typed;
          return { state: "connected", account };
        } catch (e) {
          return { state: "failed", reason: "the CRM refused the key", code: e.code };
        }
      }
    },
    listNeeds: list("/needs"),
    getNeed: async () => { throw new ConnectorError("not-found"); },
    listPeople: list("/people"),
    getPerson: async () => { throw new ConnectorError("not-found"); },
    listClients: list("/clients")
  };
}
`
  );
  writeFileSync(
    path.join(dir, "connect-window.js"),
    `export default function mount(kit, ctx) {
  const frame = kit.frame({ title: "Connect Harbour CRM", onClose: () => ctx.done({ result: "closed" }) });
  const key = kit.keyBox({ label: "Key", last4: ctx.state.last4 });
  const failed = kit.failed({ service: "Harbour CRM", boxes: key });
  const test = kit.testButton(async () => {
    const answer = await ctx.call("test", { key: key.value() });
    if (answer.state !== "connected") return failed.set(answer);
    const panel = kit.connected(answer, { again() {} });
    frame.body.replaceChildren(panel.el);
    panel.focus();
  });
  frame.body.append(key.el, failed.el, test.el);
  return frame;
}
`
  );
}

/** The stand-in of that CRM: three pages of people. A page waits until the test lets it go, so a copy is as slow as the test asks. */
async function startCrm() {
  const opened = new Set<string>(),
    waiting: (() => void)[] = [];
  const crm = {
    /** the page that answers an error */
    fails: "",
    url: "",
    lets(page: number) {
      opened.add(`/people?page=${page}`);
      for (const go of waiting.splice(0)) go();
    },
    holds: () => opened.clear(),
    stop: () => {}
  };
  const person = (n: number) => ({
    id: `h${n}`,
    name: `Invented Person-${n}`,
    headline: "Quay planner",
    email: null,
    location: "Ghent",
    skills: [],
    positions: [],
    history: []
  });
  const answers: { [what: string]: (page: number) => object } = {
    "/account": () => ({ account: TEAM }),
    "/people": page => ({
      items: Array.from({ length: PAGE_OF_PEOPLE }, (_, i) => person((page - 1) * PAGE_OF_PEOPLE + i + 1)),
      next: page < 3 ? String(page + 1) : null
    }),
    "/clients": () => ({ items: [{ id: "hc1", name: CLIENT, site: null, own: false }], next: null }),
    "/needs": () => ({ items: [], next: null })
  };
  const server = createServer(async (req, res) => {
    const u = new URL(req.url ?? "/", "http://127.0.0.1");
    const page = `${u.pathname}${u.search}`;
    while (page.startsWith("/people") && !opened.has(page)) await new Promise<void>(go => waiting.push(go));
    const status = req.headers.authorization !== KEY ? 401 : page === crm.fails ? 404 : 200;
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(status === 200 ? answers[u.pathname](Number(u.searchParams.get("page") ?? 1)) : {}));
  });
  crm.url = `http://127.0.0.1:${await listenLocal(server)}`;
  crm.stop = () => {
    server.closeAllConnections();
    server.close();
  };
  return crm;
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
/** How far the page scrolls sideways. */
const sideways = (p: Page) =>
  p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const win = (p: Page) => p.locator("[data-ck-veil]");
/** The services offered; "My CRM isn't listed" beside them opens the import of a file, which J41 follows. */
const tiles = (p: Page) => win(p).locator("[data-ck-pick]").filter({ hasNotText: "isn't listed" });
const row = (p: Page, kind: string) => p.locator(`[data-setup-row="${kind}"]`);
/** The line that says a part is not connected, beside an act that waits for it. */
const line = (p: Page, kind: string) => p.locator(`#nc-line-${kind}`);
const BLACK = '[data-variant="primary"]';

/** The parts of a window that stand outside what is seen of it with nothing scrolled, and how far it would scroll. */
const cut = (p: Page) =>
  win(p)
    .locator(".ck-card")
    .evaluate(card => {
      const c = card.getBoundingClientRect();
      const parts = [...card.querySelectorAll(".ck-step:last-child, input, .ck-test")];
      const out = parts.filter(e => {
        const r = e.getBoundingClientRect();
        return r.height === 0 || r.top < Math.max(c.top, 0) || r.bottom > Math.min(c.bottom, innerHeight);
      });
      return { seen: parts.length, out: out.map(e => e.className), scrolls: card.scrollHeight - card.clientHeight };
    });

test("J38: the first day of an agency with its own data", async ({
  page,
  app,
  repoCopy
}: JourneyFixtures & { page: Page }) => {
  test.setTimeout(180_000);
  const copy = repoCopy();
  const NAMES = sampleNames(copy);
  const crm = await startCrm();
  ownCrm(copy, crm.url);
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
      lines.filter(l => !l.includes("Explore the demo")),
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
  /** Presses Connect on a row of Home. */
  async function fromHome(p: Page, kind: string) {
    await row(p, kind).locator("[data-nc-connect]").click();
    await expect(win(p), "J38: expected: the window opens over Home").toBeVisible();
  }
  async function closeWindow(p: Page, opener: Locator) {
    await p.keyboard.press("Escape");
    await expect(win(p), "J38: expected: Escape closes the window").toHaveCount(0);
    await expect(opener, "J38: expected: the button that opened the window has the focus again").toBeFocused();
  }

  await step("J38#1", async () => {
    const msg = "J38: expected: the first account names its team, and nothing else is asked";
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
    await expect(page.getByRole("radio"), msg).toHaveCount(0);
    await page.locator("#go").click();
    expect((await made).status(), msg).toBe(200);
    await expect(page.locator("[data-setup]"), msg).toBeVisible();
  });

  await step("J38#2", async () => {
    const msg = "J38: expected: Home offers five steps in order, one of them black, and the demo as a quiet link";
    await expect(page.locator("#view h1"), msg).toContainText("Maren");
    await expect(page.locator("[data-setup]"), msg).toHaveCount(1);
    const rows = await page.locator("[data-setup-row]").evaluateAll(l => l.map(e => e.getAttribute("data-setup-row")));
    expect(rows, msg).toEqual(["crm", "people-search", "messaging", "ai-steps", "need"]);
    await expect(page.locator(`#view ${BLACK}`), msg).toHaveCount(1);
    await expect(row(page, "crm").locator(BLACK), msg).toHaveText("Connect");
    await expect(page.getByRole("link", { name: "Explore the demo" }), msg).toHaveAttribute("href", /\?nostore=1$/);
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
      "o01-dash": "Your first need starts it all",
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
      "J38: expected: every part that is not connected asks which service first, or opens on the preferred one, and offers none that is invented";
    await page.goto(at("o01-connections"));
    for (const kind of ["crm", "ai-steps"]) {
      const opener = page.locator(`[data-cx-open^="${kind}/"]`);
      await opener.click();
      await expect(tiles(page).nth(1), `${msg} (${kind})`).toBeVisible();
      await expect(win(page).locator("input"), `${msg} (${kind})`).toHaveCount(0);
      await ownOnly(page, `the window of ${kind}`);
      await closeWindow(page, opener);
    }
    /* a preferred service is opened at once, with its reasons, and the others beside it */
    for (const kind of ["people-search", "messaging"]) {
      const opener = page.locator(`[data-cx-open^="${kind}/"]`);
      await opener.click();
      const services = win(page).locator("[data-ck-service]");
      await expect(services.first(), `${msg} (${kind})`).toHaveAttribute("aria-pressed", "true");
      await expect(services.first(), `${msg} (${kind})`).toContainText("Preferred");
      await expect(services.nth(1), `${msg} (${kind})`).toBeEnabled();
      await expect(win(page).locator(".ck-why-this li").first(), `${msg} (${kind})`).toBeVisible();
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
      await expect(row(page, next).locator("button, a").first(), `${msg} (the next step has the focus)`).toBeFocused();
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
    await row(page, "need").locator("[data-said-act]").click();
    const client = page.locator("[data-s-cq]");
    await client.click();
    const drawn = page.waitForResponse(LISTS);
    answers();
    await drawn;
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
    await page.locator("[data-owntop]").click();
    await page.locator('[data-cr-win] input[data-fid="name"]').fill("Plans crane work");
    await page.locator("[data-cr-save]").click();
    await expect(page.locator("[data-s-cname]", { hasText: "Plans crane work" }).first(), msg).toBeVisible();
    await expect(line(page, "people-search"), msg).toHaveText("No people search connected");
    await ownOnly(page, "New need, the criteria");
    await page.locator("[data-s-next]").click();
    await page.locator("[data-cal-later]").first().click();
    await expect(page.locator("[data-s-next]"), `${msg} (no search is promised)`).toHaveText("Create the need");
    await page.locator("[data-s-next]").click();
    await page.getByRole("button", { name: "Open the need" }).click();
    await expect(page.locator("#view h1"), msg).toContainText(PERSON.title);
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
    const sheet = page.getByRole("dialog");
    await expect(sheet.locator("[data-s-grp]").first(), msg).toBeVisible();
    for (const field of await sheet.locator("[data-s-grp]").all()) {
      await field.click();
      const words = await sheet.innerText();
      expect(words, `${msg} (no value of the sample's search)`).not.toMatch(/contract manager|claim manager|fidic/i);
      expect(words, `${msg} (no invented number of people)`).not.toMatch(/\d\s*people|\+\d/i);
    }
    await expect(sheet.locator("[data-s-src]"), `${msg} (no source is listed)`).toHaveCount(0);
    await expect(sheet.locator("[data-s-run]"), msg).toBeDisabled();
    await expect(sheet.locator(line(page, "people-search")), msg).toHaveText("No people search connected");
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
      await expect(button, `${msg} (${where})`).toHaveAttribute("aria-describedby", /\bnc-line-messaging\b/);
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
    await page.locator("[data-s-draft]").click();
    await expect(line(page, "ai-steps"), `${msg} (Draft in the Inbox)`).toHaveText("No AI connected");
    await expect(box, `${msg} (Draft gives the box the focus)`).toBeFocused();
    await page.keyboard.press("Control+Enter");
    await page.keyboard.press("Meta+Enter");
    await expect(box, `${msg} (Ctrl and Enter)`).toHaveValue(WORDS);
    /* Escape closes the window that opened over the conversation, and the conversation stays */
    const connect = page.locator('[data-nc-connect="messaging"]');
    await connect.click();
    await expect(win(page).locator("[data-ck-service]").first(), msg).toBeVisible();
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
    await page.locator("[data-sq-top]").first().click();
    await waits(page.locator("[data-sq-addok]"), "people to add to a sequence");
    await ownOnly(page, "a sequence");
    await kept();
    expect(await stored("x.sequences"), `${msg} (x.sequences is the same)`).toBe(sequences);
    expect(sent, `${msg} (no send and no draft was asked for)`).toEqual([]);
    /* the rest of the day starts from an installation that holds nothing again */
    await page.goto("about:blank");
    await plant.resetPageDocs();
  });

  await step("J38#9", async () => {
    const msg = "J38: expected: a member is never offered an act that would refuse them";
    await page.goto(at("o01-home"));
    const [team] = await plant.sql("select id from team");
    const invited = await page.request.post(`${started.url}/api/actions/add-member`, {
      headers: { origin: started.url },
      data: { name: MEMBER.name, email: MEMBER.email, teamId: team.id, industries: [] }
    });
    const code: unknown = (await invited.json()).once?.code;
    expect(invited.status(), `${msg} (the administrator invites a colleague)`).toBe(200);
    const browser = page.context().browser();
    if (!browser) throw new Error("J38: no browser");
    const theirs = await browser.newContext({ viewport: LAPTOP });
    const p = await theirs.newPage();
    await watch(p);
    const up = await theirs.request.post(`${started.url}/api/auth/sign-up/email`, {
      headers: { origin: started.url },
      data: { ...MEMBER, code }
    });
    expect(up.status(), `${msg} (the colleague makes an account)`).toBe(200);
    await p.goto(at("o01-home"));
    await expect(p.locator("#view h1"), msg).toContainText("Joris");
    await expect(p.locator("[data-setup]"), msg).toHaveCount(0);
    for (const view of ["o01-people", "o01-clients", "o01-newneed", "o01-connections"]) {
      await p.goto(at(view));
      await expect(p.locator("#view"), `${msg} (${view})`).toContainText("An administrator connects it.");
      await expect(p.locator("[data-nc-connect], [data-cx-open]"), `${msg} (${view})`).toHaveCount(0);
      await ownOnly(p, `${view}, as a member`);
    }
    await theirs.close();
  });

  /** The place of each of the CRMs offered whose window draws steps, and of those the ones with a single box. */
  const guided: number[] = [],
    single: number[] = [];
  /** Opens the window of the nth CRM offered on Home. */
  async function openCrm(n: number) {
    await fromHome(page, "crm");
    await tiles(page).nth(n).click();
    await expect(win(page).locator(".ck-test"), "J38: expected: the window of the CRM picked opens").toBeVisible();
  }
  const crmButton = () => row(page, "crm").locator("[data-nc-connect]");

  await step("J38#10", async () => {
    const msg = "J38: expected: the window of a CRM shows its steps, its boxes and Connect at once";
    await page.setViewportSize(LAPTOP);
    await page.goto(at("o01-home"));
    await fromHome(page, "crm");
    await expect(tiles(page).nth(1), msg).toBeVisible();
    const offered = await tiles(page).count();
    await closeWindow(page, crmButton());
    for (let n = 0; n < offered; n++) {
      await openCrm(n);
      if (await win(page).locator(".ck-step").count()) {
        guided.push(n);
        const { seen, out, scrolls } = await cut(page);
        expect(seen, msg).toBeGreaterThan(2);
        expect({ out, scrolls }, `${msg} (the CRM in place ${n + 1}, with nothing scrolled)`).toEqual({
          out: [],
          scrolls: 0
        });
        if ((await win(page).locator("input").count()) === 1) single.push(n);
      }
      await closeWindow(page, crmButton());
    }
    expect(guided.length, `${msg} (at least one draws steps)`).toBeGreaterThan(0);
    expect(single.length, `${msg} (at least one has a single box)`).toBeGreaterThan(0);

    const copies =
      "J38: expected: on a phone nothing scrolls sideways, and a permission copies when its line is pressed";
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(at("o01-home"));
      await expect(page.locator("[data-setup]"), copies).toBeVisible();
      expect(await sideways(page), `${copies} (Home at ${width})`).toBe(0);
      await page.evaluate(() => {
        const copied: string[] = [];
        Reflect.set(window, "copied", copied);
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: async (text: string) => void copied.push(text) }
        });
      });
      for (const n of guided) {
        await openCrm(n);
        const card = win(page).locator(".ck-card");
        expect(await sideways(page), `${copies} (the page at ${width})`).toBe(0);
        expect(await card.evaluate(c => c.scrollWidth - c.clientWidth), `${copies} (the window at ${width})`).toBe(0);
        const names: string[] = [];
        for (const permission of await win(page).locator(".ck-perm").all()) {
          const inside = await permission.evaluate(e => {
            const [line, words] = [e, e.querySelector("code")].map(x => x?.getBoundingClientRect());
            return !!line && !!words && words.left >= line.left && words.right <= line.right;
          });
          expect(inside, `${copies} (it wraps inside its line at ${width})`).toBe(true);
          const words = permission.locator("code");
          names.push((await words.textContent()) ?? "");
          await words.click({ force: true });
          await expect(permission.locator(".ck-copied"), `${copies} (at ${width})`).toBeVisible();
        }
        expect(names.length, copies).toBeGreaterThan(0);
        expect(
          await page.evaluate(() => Reflect.get(window, "copied").splice(0)),
          `${copies} (exactly its text)`
        ).toEqual(names);
        await closeWindow(page, crmButton());
      }
    }
  });

  /* what the CRM answers to a test, planted: no key is sent and no service is called */
  let answer: object = {};
  const TESTED = /^\/api\/v3\/connections\/crm\/[^/]+\/test$/;
  const plantTest = () =>
    page.route(
      u => TESTED.test(u.pathname),
      r => r.fulfill({ json: answer })
    );

  await step("J38#11", async () => {
    const msg = "J38: expected: the four failures of a CRM look different, and what was typed stays";
    await page.setViewportSize(LAPTOP);
    await page.goto(at("o01-home"));
    await plantTest();
    await openCrm(single[0]);
    const box = win(page).locator("input");
    await box.fill(KEY);
    const missing = (await win(page).locator(".ck-perm code").first().textContent()) ?? "";
    const icons = new Set<string>();
    for (const [given, says] of [
      [{ code: "refused" }, "refused this key."],
      [{ code: "refused", missing: [missing] }, `Missing: ${missing}`],
      [{ code: "unavailable" }, "did not answer."],
      [{ code: "rate-limited" }, "asks to wait."]
    ] as const) {
      answer = { state: "failed", reason: "invented", ...given };
      await win(page).locator(".ck-test").click();
      const alert = win(page).getByRole("alert");
      await expect(alert, msg).toContainText(says);
      await expect(alert, `${msg} (said once)`).toHaveCount(1);
      await expect(win(page).locator(".ck-test"), msg).toHaveText("Try again");
      await expect(box, `${msg} (the key is still in its box)`).toHaveValue(KEY);
      icons.add((await alert.locator("svg path").first().getAttribute("d")) ?? "");
    }
    expect(icons.size, `${msg} (four icons)`).toBe(4);
    await closeWindow(page, crmButton());
  });

  await step("J38#12", async () => {
    const msg = "J38: expected: an account with a name of 120 characters moves nothing";
    expect(LONG.length).toBe(120);
    answer = { state: "connected", account: LONG };
    for (const size of [LAPTOP, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await page.goto(at("o01-home"));
      await openCrm(single[0]);
      await win(page).locator("input").fill(KEY);
      await win(page).locator(".ck-test").click();
      const whose = win(page).locator(".ck-whose");
      await expect(whose, msg).toHaveAttribute("title", LONG);
      const lines = await whose.evaluate(
        e => e.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(e).lineHeight)
      );
      expect(Math.round(lines), `${msg} (the panel shows two lines at ${size.width})`).toBe(2);
      await expect(win(page).getByRole("button", { name: "Copy now" }), msg).toBeInViewport({ ratio: 1 });
      expect(await sideways(page), `${msg} (at ${size.width})`).toBe(0);
      await win(page).locator(".ck-close").click();
      await expect(win(page), msg).toHaveCount(0);
    }
    /* on Connections: the chip and the button stand where they stand with a short name */
    let account = "";
    const CARDS = `${started.url}/api/v3/connections`;
    await page.route(CARDS, async r => {
      const res = await r.fetch();
      const j = await res.json();
      const card = j.cards.find((c: { kind: string }) => c.kind === "crm");
      Object.assign(card, { state: "connected", last4: "5b1e", account });
      await r.fulfill({ response: res, json: j });
    });
    for (const size of [LAPTOP, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      const places: object[] = [];
      for (account of [TEAM, LONG]) {
        await page.goto(at("o01-connections"));
        const crmRow = page.locator('[data-cx-tile^="crm/"]');
        await expect(crmRow.locator(".o01cx-who"), msg).toHaveText(account);
        places.push(
          await crmRow.evaluate(e =>
            [".astryx-badge", "[data-cx-open]", ".o01cx-who"].map(q => {
              const r = e.querySelector(q)?.getBoundingClientRect();
              return r && [q === ".o01cx-who" ? 0 : r.left, r.top, r.height].map(Math.round);
            })
          )
        );
        expect(await sideways(page), `${msg} (Connections at ${size.width})`).toBe(0);
      }
      expect(places[1], `${msg} (Connections at ${size.width})`).toEqual(places[0]);
    }
    await page.goto("about:blank");
    await page.unrouteAll();
  });

  await step("J38#13", async () => {
    const msg = "J38: expected: a copy that lost a page says so, and is never told as whole";
    await page.setViewportSize(LAPTOP);
    await page.goto(at("o01-home"));
    await fromHome(page, "crm");
    await tiles(page).filter({ hasText: "Harbour CRM" }).click();
    await win(page).locator("input").fill(KEY);
    await win(page).locator(".ck-test").click();
    await expect(win(page).locator(".ck-whose"), msg).toHaveText(TEAM);
    crm.fails = "/people?page=2";
    crm.lets(1);
    crm.lets(2);
    await win(page).getByRole("button", { name: "Copy now" }).click();
    await expect(win(page), msg).toHaveCount(0);
    await expect(row(page, "crm"), msg).toContainText("Copied in part");
    await expect(row(page, "crm").locator(".warn"), `${msg} (no check)`).toHaveCount(1);
    await expect(row(page, "crm").locator("[data-said-act]"), msg).toHaveText("Copy now");
  });

  await step("J38#14", async () => {
    const msg = "J38: expected: the first copy runs up on Home, and the green check comes only at its end";
    const crmRow = row(page, "crm");
    const check = page.locator('[data-setup-row="crm"].done');
    crm.fails = "";
    crm.holds();
    await crmRow.locator("[data-said-act]").click();
    await expect(crmRow, msg).toContainText("Copying");
    for (const n of [1, 2]) {
      crm.lets(n);
      await expect(crmRow, `${msg} (page ${n} was read)`).toContainText(`${n * PAGE_OF_PEOPLE} people`);
      await expect(check, `${msg} (page ${n} was read)`).toHaveCount(0);
    }
    crm.lets(3);
    await expect(check, msg).toHaveCount(1);
    await expect(crmRow, msg).toContainText(TEAM);
    await expect(crmRow.locator("button"), `${msg} (nothing left to press)`).toHaveCount(0);
    await expect(row(page, "people-search").locator(BLACK), `${msg} (the next step is the black one)`).toHaveText(
      "Connect"
    );
    await page.locator('.side a[data-go="o01-people"]').click();
    await expect(page.locator("#view"), `${msg} (People lists them)`).toContainText("Invented Person-");
    await expect(page.locator("#view"), `${msg} (People counts them)`).toContainText(String(3 * PAGE_OF_PEOPLE));
  });

  await step("J38#15", async () => {
    expect(errs, "J38: expected: no page of the journey met an error").toEqual([]);
    expect(outside, "J38: expected: no request left this machine").toBe(0);
    crm.stop();
    await plant.close();
  });
});
