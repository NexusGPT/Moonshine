/* J40: a CRM that copies itself. An agency connects its CRM, copies one list of it, and from then on looks at what the copy says: a list
   that became much shorter, the copy nobody started, and a key the CRM refused in the night. On an app of its own with an EMPTY database
   (app.startCopy), whose clock the test moves to the next mornings.
   Invented data only: the agency Harbour team, its CRM made in the copy (connectors/crm/quayside) and a stand-in of that CRM on
   127.0.0.1. No other service is asked. */

import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { expect, step, test } from "../lib/journey.ts";
import type { JourneyFixtures } from "../lib/journey.ts";
import { listenLocal } from "../lib/stand-ins.ts";

type Page = import("@playwright/test").Page;

const LEAD = { name: "Maren Oldwick", email: "maren.oldwick@agency.example", password: "quay-lamp-3315" };
const TEAM = "Harbour team";
const KEYS = { old: "invented-key-J40-5b1e", fresh: "invented-key-J40-9c27" };
/** the zone of the settings file, whose 05:00 starts the copy of the day */
const ZONE = "Europe/Brussels";

/** The agency's own CRM, as two files of the copy: the connector, which reads the stand-in, and its window. */
function ownCrm(root: string, url: string) {
  const dir = path.join(root, "connectors", "crm", "quayside");
  mkdirSync(dir);
  writeFileSync(
    path.join(dir, "index.ts"),
    `// Invented connector of the agency of journey J40.
import { ConnectorError } from "../../../server/connectors/errors.ts";
export default function create({ key: given = null } = {}) {
  let key = given ?? "";
  const ask = async (what, k = key) => {
    const r = await fetch(${JSON.stringify(url)} + what, { headers: { authorization: k } });
    if (!r.ok) throw new ConnectorError({ 401: "refused", 404: "not-found" }[r.status] ?? "unavailable");
    return r.json();
  };
  return {
    label: "Quayside CRM",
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
    groups: () => ask("/groups"),
    listNeeds: () => ask("/needs"),
    getNeed: async () => { throw new ConnectorError("not-found"); },
    listPeople: ({ group } = {}) => ask("/people?group=" + (group ?? "")),
    getPerson: async () => { throw new ConnectorError("not-found"); },
    listClients: () => ask("/clients")
  };
}
`
  );
  writeFileSync(
    path.join(dir, "connect-window.js"),
    `export default function mount(kit, ctx) {
  const frame = kit.frame({ title: "Connect Quayside CRM", onClose: () => ctx.done({ result: "closed" }) });
  const key = kit.keyBox({ label: "Key", last4: ctx.state.last4 });
  const failed = kit.failed({ service: "Quayside CRM", boxes: key });
  const words = {
    title: "People to copy", all: "Everybody", one: "One list", hint: "Pick the list of your candidates.",
    pick: "Pick a list", reading: "Reading your lists", none: "No list.", narrower: "People outside this list leave.",
    noAnswer: "Quayside did not answer.", permissionHint: "Add it to the key."
  };
  const test = kit.testButton(async () => {
    const answer = await ctx.call("test", { key: key.value() });
    if (answer.state !== "connected") return failed.set(answer);
    const panel = kit.connected({ ...answer, group: ctx.state.group }, {
      again() {},
      choice: { ...words, read: () => ctx.call("groups", {}), save: id => ctx.call("group", { id }) }
    });
    frame.body.replaceChildren(panel.el);
    panel.focus();
  });
  frame.body.append(key.el, failed.el, test.el);
  failed.set(ctx.state);
  return frame;
}
`
  );
}

/** The stand-in of that CRM: everybody, and the list "Candidates", which the test makes shorter. */
async function startCrm() {
  const crm = { key: KEYS.old, listed: 60, asked: 0, url: "", stop: () => {} };
  const person = (n: number) => ({
    id: `q${n}`,
    name: `Quay Person-${n}`,
    headline: "Quay planner",
    email: null,
    location: "Ghent",
    skills: [],
    positions: [],
    history: [],
    noEmail: n === 1,
    noCalls: false
  });
  const page = (items: object[]) => ({ items, next: null });
  const server = createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://127.0.0.1");
    crm.asked += 1;
    const n = u.searchParams.get("group") === "7" ? crm.listed : 90;
    const answers: { [what: string]: object } = {
      "/account": { account: TEAM },
      "/groups": [{ id: "7", label: "Candidates", people: crm.listed }],
      "/people": page(Array.from({ length: n }, (_, i) => person(i + 1))),
      "/clients": page([{ id: "qc1", name: "Northmere Quays", site: null, own: false }]),
      "/needs": page([
        {
          id: "qn1",
          title: "Quay planner",
          client: { id: "qc1", name: "Northmere Quays" },
          description: null,
          openedOn: null,
          owner: null,
          state: "open"
        }
      ])
    };
    const known = req.headers.authorization === crm.key;
    res.writeHead(known ? 200 : 401, { "content-type": "application/json" });
    res.end(JSON.stringify(known ? answers[u.pathname] : {}));
  });
  crm.url = `http://127.0.0.1:${await listenLocal(server)}`;
  crm.stop = () => {
    server.closeAllConnections();
    server.close();
  };
  return crm;
}

/** The next time after `from` that the clocks of the agency show this hour. */
function nextAt(hour: string, from: number) {
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });
  let t = Math.ceil(from / 60_000) * 60_000 + 60_000;
  while (clock.format(t) !== hour) t += 60_000;
  return t;
}

test("J40: a CRM that copies itself", async ({ page, app, repoCopy }: JourneyFixtures & { page: Page }) => {
  test.setTimeout(120_000);
  const copy = repoCopy();
  const crm = await startCrm();
  ownCrm(copy, crm.url);
  const { url } = await app.startCopy(copy, { settings: path.join(copy, "moonshine.settings.yaml") });
  const at = (view: string) => `${url}/app/ui/index.html?view=${view}`;
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  page.setDefaultTimeout(8000);
  await page.setViewportSize({ width: 1280, height: 720 });

  const win = page.locator("[data-ck-veil]");
  const crmRow = page.locator("[data-cx-copy]");
  /** the line of Home about the copy: on the CRM's row of "Get set up", or alone once nothing is left to set up there */
  const home = page.locator('[data-setup-row="crm"], [data-hm-copy]');
  /** The test opening of the app this journey started: its clock, and its jobs. */
  const hook = async (what: string, data: object) => {
    const r = await page.request.post(`${url}/api/test-hooks/${what}`, { data });
    expect(r.status(), `J40: the app answers its test opening (${what})`).toBe(200);
    return r.json();
  };
  const job = async (now: number) => {
    await hook("clock", { now: new Date(now).toISOString() });
    return String((await hook("jobs/crm-copy/run", {})).note);
  };
  const ended = () =>
    expect
      .poll(async () => (await (await page.request.get(`${url}/api/v3/crm-sync`)).json()).run, {
        message: "J40: the copy ends"
      })
      .toBeNull();

  await step("J40#1", async () => {
    const msg = "J40: expected: the window offers the lists of the CRM, and nothing is said of a sample nobody added";
    await page.goto(at("o01-home"));
    await page.locator("#go").click();
    await page.locator("#x-name").fill(LEAD.name);
    await page.locator("#x-email").fill(LEAD.email);
    await page.locator("#x-password").fill(LEAD.password);
    await page.locator("#go").click();
    await page.locator("#x-team").fill(TEAM);
    await page.locator("#go").click();
    await page.locator('[data-setup-row="crm"] [data-nc-connect]').click();
    await win.locator("[data-ck-pick]").filter({ hasText: "Quayside CRM" }).click();
    await win.locator("input").fill(KEYS.old);
    await win.locator(".ck-test").click();
    await expect(win.locator(".ck-whose"), msg).toHaveText(TEAM);
    await expect(win.locator(".ck-leaves"), msg).toHaveCount(0);
    await win.locator('.ck-way input[value="one"]').click();
    await expect(win.locator("select.ck-list option"), msg).toHaveText(["Candidates (60)"]);
  });

  await step("J40#2", async () => {
    const msg = "J40: expected: the row says when it was copied, what it brought, and that it is copied again each day";
    await win.getByRole("button", { name: "Copy now" }).click();
    await expect(win, msg).toHaveCount(0);
    await expect(page.locator('[data-setup-row="crm"].done'), msg).toHaveCount(1);
    await page.goto(at("o01-connections"));
    await expect(crmRow, msg).toContainText(
      /Copied \d\d:\d\d\. 60 people, 1 client, 1 request\. Copied again each day\./
    );
    await page.goto(at("o01-people"));
    await expect(page.locator("#view"), msg).toContainText("Quay Person-");
  });

  await step("J40#3", async () => {
    const msg = "J40: expected: a list that lost a third of its people removes nobody, and one line says so";
    crm.listed = 40;
    await page.goto(at("o01-connections"));
    await crmRow.getByRole("button", { name: "Copy now" }).click();
    await expect(crmRow, msg).toContainText("The CRM lists 20 fewer people. Nobody was removed.");
    await page.goto(at("o01-home"));
    await expect(home, msg).toContainText("The CRM lists 20 fewer people. Nobody was removed.");
  });

  await step("J40#4", async () => {
    const msg = "J40: expected: they leave when an administrator says so, and the line goes";
    await page.locator("[data-held]").click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove 20 people" }).click();
    await expect(home.filter({ hasText: "fewer people" }), msg).toHaveCount(0);
    await page.goto(at("o01-connections"));
    await expect(crmRow, msg).toContainText("40 people, 1 client, 1 request.");
  });

  const morning = nextAt("05:00", Date.now());
  await step("J40#5", async () => {
    const msg = "J40: expected: the CRM was copied at 05:00 with nobody there, once";
    crm.listed = 45;
    const before = crm.asked;
    expect(await job(morning - 60_000), `${msg} (04:59)`).toBe("no run due");
    expect(crm.asked, `${msg} (04:59)`).toBe(before);
    expect(await job(morning), msg).toMatch(/^nightly run \S+ started$/);
    await ended();
    await page.goto(at("o01-connections"));
    await expect(crmRow, msg).toContainText(/Copied .*45 people, 1 client, 1 request\. Copied again each day\./);
  });

  await step("J40#6", async () => {
    const msg =
      "J40: expected: a refused key is said on Home, is not tried again each night, and a new one starts over";
    crm.key = KEYS.fresh;
    const next = nextAt("05:00", morning);
    expect(await job(next), msg).toMatch(/^nightly run \S+ started$/);
    await ended();
    await page.goto(at("o01-home"));
    await expect(home, msg).toContainText("refused the key");
    const before = crm.asked;
    expect(await job(nextAt("05:00", next)), msg).toBe("no run due");
    expect(crm.asked, `${msg} (the CRM is not asked again)`).toBe(before);
    await home.getByRole("button", { name: "Reconnect" }).click();
    await win.locator("input").first().fill(KEYS.fresh);
    await win.locator(".ck-test").click();
    await win.getByRole("button", { name: "Copy now" }).click();
    await expect(home.filter({ hasText: "refused" }), msg).toHaveCount(0);
    await ended();
    await page.goto(at("o01-connections"));
    await expect(crmRow, msg).toContainText("45 people, 1 client, 1 request. Copied again each day.");
    expect(errs, "J40: expected: no page of the journey met an error").toEqual([]);
    crm.stop();
  });
});
