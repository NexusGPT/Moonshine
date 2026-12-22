/* J32: What was stored stays with its person, and a document that cannot be read never blanks a page. Real mode, invented people.
   A conversation, a client's list of conversations and a note are opened again with the people in another order (as after a new
   search or a merge): each shows under the person it was written for, or under nobody when that person is gone. It took over
   drive-inbox-made.mjs, drive-stored-places.mjs and the page half of check-page-store.mjs of journeys/seed-drives. The rules without
   a browser are in public/app/ui/inbox-who.test.mjs and public/app/ui/store-read.test.mjs. */
import { test, expect, step } from "../lib/journey.mjs";
import { partsOf } from "../lib/typed.mjs";

const HOME = "/app/ui/index.html";
const CLIENT = "Brivane Group"; // sample/invented-names.json
const NOTE = "Prefers mornings (invented note)";
const APP_LINE = "The app's data could not be read.";
const CRM_LINE = "The CRM's state could not be read. Your own data is shown.";

/** @typedef {import("@playwright/test").Page} Page */
/** @typedef {{ page: Page, app?: unknown }} Fixtures */

test("J32: What was stored stays with its person", /** @param {Fixtures} f */ async ({ page, app }) => {
  const { signIn, plant } = partsOf(app);
  /** @type {{ id: string, name: string, headline: string }[]} */
  const roster = plant.roster().people.slice(0, 5);
  const [first, second] = roster;
  /** The people document, in this order. @param {typeof roster} people */
  const plantPeople = people =>
    plant.data({
      people: people.map(p => ({ id: p.id, name: p.name, headline: p.headline, stage: "Contacted", kept: true }))
    });
  const reversed = [...roster].reverse();

  await plant.clearClients([CLIENT]);
  await plant.rows("crm_company", [{ crm_id: "1320001", name: CLIENT, state: 1, name_search: CLIENT.toLowerCase() }]);
  await plantPeople(roster);
  await plant.doc("x.needs", [
    { need: "Data engineer", client: CLIENT, clientTeam: "Data platform", state: "running", mine: true, i: 0 }
  ]);
  await plant.doc("x.inbox", {
    c: { "nt-seed": { own: 1, status: "waiting", need: 0, person: 0, replies: [] } },
    made: [{ id: "nt-seed", p: 0, ch: "ol", need: 0, who: `id:${second.id}`, mode: "real" }]
  });

  page.setDefaultTimeout(15_000); // a missing button names its step at once, not at the end of the test
  /** @type {string[]} */
  const errs = [];
  /** @type {string[]} */
  const writes = [];
  page.on("pageerror", e => errs.push(e.message));
  page.on("request", r => {
    if (r.method() === "PUT" && r.url().includes("/api/v3/state/")) writes.push(r.url());
  });
  const badge = page.locator("#app-store-badge");
  const rows = page.locator("#view .o01ib-r[data-s-th]");
  const talks = page.locator("#view [data-o01cl2t-thread]");
  const open = async (/** @type {string} */ query) => {
    await page.goto(`${HOME}?${query}`);
    await expect(page.locator("#view .scr"), `J32: expected: the page of ${query} draws`).toBeVisible();
  };
  const openClient = async () => {
    await open(`view=o01-client&client=${encodeURIComponent(CLIENT)}`);
    await page.locator('.o01cl2-menu [data-cl2-tab="conversations"]').click();
    await expect(page.locator(".o01cl2-panel.on"), "J32: expected: the tab Conversations opens").toBeVisible();
  };
  const openNotes = async (/** @type {number} */ place) => {
    await open(`view=o01-person&p=${place}`);
    await page.locator('#view [data-pn-tab="notes"]').click();
    await expect(page.locator("#view [data-pn-note]"), "J32: expected: the tab Notes opens").toBeVisible();
  };
  const notes = page.locator("#view .o01pn-note p");

  await signIn(page, "R1");

  await step("J32#1", async () => {
    const msg = "J32: expected: one plain line, and the page draws what it could read";
    const start = "**/api/v3/boot?*";
    // the CRM's part of the start read fails: the line names the CRM's part, not the person's own data
    await page.route(start, async r => {
      const res = await r.fetch();
      await r.fulfill({ response: res, json: { ...(await res.json()), crm: { status: 500, body: null } } });
    });
    await open("view=o01-inbox");
    await expect(badge, msg).toHaveText(CRM_LINE);
    await expect(rows, msg).toHaveCount(1);
    await page.unroute(start);
    // stored lists that hold what is no record: the sound conversation still shows
    await page.route(start, async r => {
      const res = await r.fetch();
      const answer = await res.json();
      answer.docs["x.tasks"] = { v: "1.2", d: "nonsense" };
      answer.docs["x.needs"].d.push(42, null, "x");
      await r.fulfill({ response: res, json: answer });
    });
    await open("view=o01-inbox");
    await expect(badge, msg).toHaveText(APP_LINE);
    await expect(rows, msg).toHaveCount(1);
    await page.unroute(start);
    // the Clients list is told of more clients, and the page that holds them does not answer: its foot says so
    const clients = "**/api/v3/copy/clients";
    await page.route(clients, async r => {
      if (r.request().postDataJSON()?.offset)
        return r.fulfill({ json: { mode: "real", available: false, reason: "no answer (test)" } });
      const res = await r.fetch();
      const answer = await res.json();
      return r.fulfill({ response: res, json: { ...answer, total: answer.clients.length + 400 } });
    });
    await open("view=o01-clients");
    await expect(page.locator("[data-cls-ft]"), msg).toContainText(
      /^\d+ clients?.* · some clients could not be read; reload to try again$/
    );
    await page.unroute(clients);
    // no start read at all
    const all = /\/api\/v3\/(boot|state)\?/;
    await page.route(all, r => r.fulfill({ status: 500, json: { error: "invented" } }));
    await open("view=o01-home");
    await expect(badge, msg).toHaveText(APP_LINE);
    await page.unroute(all);
    // and a start that reads everything shows no line
    await open("view=o01-inbox");
    await expect(rows, msg).toHaveCount(1);
    await expect(badge, msg).toBeHidden();
  });

  await step("J32#2", async () => {
    const msg = "J32: expected: the new thread is stored with the person it is for";
    await rows.first().click();
    // a stored holder who is not the reader is a place in a list, so nobody is guessed at
    await expect(page.locator("#view .o01ib-cv .o01ib-ch"), msg).toContainText("Held by A colleague");
    await page.locator("#view .o01ib-cv [data-s-prof]").first().click();
    await page.locator("#view .o01ib-pp [data-s-nt]").click();
    await page.locator('.o01ov [data-s-ntch="li"]').click();
    await page.locator(".o01ov [data-s-ntok]").click();
    await expect(rows, msg).toHaveCount(2);
    await expect
      .poll(
        async () => {
          const [doc] = await plant.sql("select value from app_state where key = 'x.inbox'");
          return doc?.value?.d?.made?.map((/** @type {{ who: string, mode: string }} */ m) => [m.who, m.mode]);
        },
        { message: msg }
      )
      .toEqual([
        [`id:${second.id}`, "real"],
        [`id:${second.id}`, "real"]
      ]);
  });

  await step("J32#3", async () => {
    const msg = "J32: expected: both threads are still the same person's";
    await plantPeople(reversed);
    await open("view=o01-inbox");
    await expect(rows, msg).toHaveCount(2);
    await rows.first().click();
    await expect(page.locator("#view .o01ib-cv .o01ib-ch"), msg).toContainText(second.name);
    await expect(page.locator("#view .o01ib-lc"), msg).not.toContainText(reversed[0].name);
    await openClient();
    await expect(talks, msg).toHaveCount(2);
    for (const i of [0, 1]) await expect(talks.nth(i), msg).toContainText(second.name);
  });

  await step("J32#4", async () => {
    const msg = "J32: expected: the note is on the same person, and on nobody else";
    await plantPeople(roster);
    await openNotes(0);
    await page.locator("#view [data-pn-note]").fill(NOTE);
    await page.locator("#view [data-pn-addnote]").click();
    await expect(notes, msg).toHaveText([NOTE]);
    await expect
      .poll(async () => JSON.stringify(await plant.sql("select value from app_state where key like '%ui.person'")), {
        message: msg
      })
      .toContain(NOTE);
    await plantPeople(reversed);
    await openNotes(0); // another person stands at the first place now
    await expect(notes, msg).toHaveCount(0);
    await openNotes(roster.length - 1);
    await expect(page.locator("#view"), msg).toContainText(first.name);
    await expect(notes, msg).toHaveText([NOTE]);
  });

  await step("J32#5", async () => {
    const msg =
      "J32: expected: what was kept for a person who is gone shows under nobody, and opening a page writes nothing";
    await plantPeople(roster.slice(2));
    writes.length = 0;
    await open("view=o01-inbox");
    await expect(page.locator('#view [data-e29-empty="inbox"]'), msg).toBeVisible();
    await expect(rows, msg).toHaveCount(0);
    await openClient();
    await expect(talks, msg).toHaveCount(0);
    await openNotes(0);
    await expect(notes, msg).toHaveCount(0);
    await open("view=o01-home");
    expect(writes, msg).toEqual([]);
    expect(errs, "J32: expected: no page error on the way").toEqual([]);
  });
  await plant.close();
});
