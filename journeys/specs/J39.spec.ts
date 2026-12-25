/* J39: Prism, from the key to the way out, on an app of its own with an EMPTY database. One key connects the people search and the
   messages; the member signs in to their own account; nothing is sent before an administrator turns real sending on; a skip is told
   to the search that found the person; and once messages are stopped, no campaign is left sending at the service.
   Prism is a stand-in on 127.0.0.1 that answers in the shapes of its public description. Invented data only. */

import { createServer } from "node:http";
import path from "node:path";
import { expect, step, test } from "../lib/journey.ts";
import type { JourneyFixtures } from "../lib/journey.ts";
import { plantFor } from "../lib/plant.ts";
import { listenLocal } from "../lib/stand-ins.ts";
import { recorded, reply } from "../../connectors/people-search/prism/recorded/replay.ts";

type Page = import("@playwright/test").Page;
type Json = import("../../server/connectors/contracts/_shapes.ts").Json;

const LEAD = { name: "Maren Oldwick", email: "maren.oldwick@agency.example", password: "quay-lamp-3315" };
const KEY = ["invented", "key", "J39", "7c2a"].join("-");
const ACCOUNT = "acc_invented_1";
const IDLE = "acc_idle";
const INSTALL = "invented-install";
const TIME = "2026-12-01T09:00:00.000Z";
const PAGE: { id: string; results: { id: string; name: string }[] } = recorded("search-page1.json");
const [FOUND, ADDED] = PAGE.results;
/** A found person as the page keeps one. */
const personOf = (p: { name: string }) => ({
  name: p.name,
  short: p.name,
  headline: "Planner",
  positions: [],
  languages: [],
  skills: []
});

/** The service: its accounts, its campaigns, and what it was asked. */
async function startPrism() {
  const asked: { what: string; body: Json }[] = [];
  const prism = {
    url: "",
    signedIn: false,
    asked,
    campaigns: new Map([["cmp_1", "active"]]),
    stop: () => {}
  };
  const list = (data: object[]) => ({ data, has_more: false, next_cursor: null });
  const account = {
    id: ACCOUNT,
    channel: "linkedin",
    name: LEAD.name,
    profile_url: "https://www.linkedin.com/in/maren-oldwick-inv",
    status: "active",
    daily_limit: 20,
    message_daily_limit: 50,
    connected_at: TIME,
    usage: {},
    resting_until: null
  };
  const campaign = (id: string) => ({
    id,
    role_id: "rol_1",
    account_id: ACCOUNT,
    channel: "linkedin",
    name: "Planners",
    status: prism.campaigns.get(id),
    stop_reason: null,
    steps: [],
    schedule: null,
    people: {},
    metadata: { install: INSTALL, sequence: "s1", key: "invented" },
    created_at: TIME,
    updated_at: TIME
  });
  const answer = (method: string, route: string, body: { [name: string]: Json } | null) => {
    const link = {
      id: "cnl_1",
      status: prism.signedIn ? "used" : "pending",
      account_id: prism.signedIn ? ACCOUNT : null,
      expires_at: "2099-01-01T00:00:00.000Z"
    };
    if (route === "/accounts/connect-links") return { ...link, url: "https://sign-in.example.com/invented" };
    if (route.startsWith("/accounts/connect-links/")) return link;
    if (route === "/accounts") return list(prism.signedIn ? [account] : []);
    if (route === `/accounts/${ACCOUNT}`) return account;
    if (route === "/campaigns") return list([...prism.campaigns.keys()].map(campaign));
    const id = /^\/campaigns\/([^/]+)$/.exec(route)?.[1];
    if (id) {
      if (method === "PATCH") prism.campaigns.set(id, String(body?.status));
      return campaign(id);
    }
    if (route.startsWith("/campaigns/") || route === "/events" || route === "/opt-outs") return list([]);
    return null;
  };
  const server = createServer((req, res) => {
    let text = "";
    req.on("data", d => (text += d));
    req.on("end", () => {
      const method = req.method ?? "GET",
        route = new URL(req.url ?? "/", "http://127.0.0.1").pathname.replace("/api/v1", ""),
        body = text ? JSON.parse(text) : null;
      const say = (status: number, out: object) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(out));
      };
      if (req.headers.authorization !== `Bearer ${KEY}`) return say(401, recorded("error-401.json"));
      prism.asked.push({ what: `${method} ${route}`, body });
      const own = answer(method, route, body);
      if (own) return say(200, own);
      const r = reply(method, route, body);
      say(r.status, r.body);
    });
  });
  prism.url = `http://127.0.0.1:${await listenLocal(server)}/api/v1`;
  prism.stop = () => {
    server.closeAllConnections();
    server.close();
  };
  return prism;
}

const win = (p: Page) => p.locator("[data-ck-veil]");
const tile = (p: Page, kind: string) => p.locator(`[data-cx-tile^="${kind}"]`);

test("J39: Prism, from the key to the way out", async ({ page, app, repoCopy }: JourneyFixtures & { page: Page }) => {
  test.setTimeout(120_000);
  const copy = repoCopy();
  const prism = await startPrism();
  const started = await app.startCopy(copy, {
    settings: path.join(copy, "moonshine.settings.yaml"),
    env: { APP_PRISM_BASE: prism.url, APP_PRISM_KEY_FILE: "/nonexistent", APP_LIVE_SENDS: "" }
  });
  const plant = plantFor(started.databaseUrl);
  const at = (view: string) => `${started.url}/app/ui/index.html?view=${view}`;
  const doc = (key: string, value: object) =>
    plant.sql(
      `insert into app_state (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [key, JSON.stringify(value)]
    );
  /** A sequence whose campaign runs at the service, as the sequences job leaves one. */
  const running = async () => {
    prism.campaigns.set("cmp_1", "active");
    await doc("@server/install", { id: INSTALL });
    await doc("x.sequences", {
      v: 1,
      d: {
        list: [
          {
            id: "s1",
            name: "Planners",
            need: null,
            owner: IDLE,
            state: "active",
            sent: 0,
            steps: [{ ch: "inv", d: 0, b: "" }]
          }
        ],
        enrolled: { s1: [] },
        runs: {
          s1: {
            "@campaign": {
              client: "cli_1",
              role: "rol_1",
              campaign: "cmp_1",
              status: "active",
              owner: IDLE,
              account: ACCOUNT,
              by: "prism"
            }
          }
        },
        tests: []
      }
    });
  };
  page.setDefaultTimeout(8000);
  await page.context().route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname),
    r => r.abort()
  );
  await page.goto(at("o01-home"));
  await page.locator("#go").click();
  await page.locator("#x-name").fill(LEAD.name);
  await page.locator("#x-email").fill(LEAD.email);
  await page.locator("#x-password").fill(LEAD.password);
  await page.locator("#go").click();
  await page.locator("#x-team").fill("Harbour team");
  await page.locator("#go").click();
  await expect(page.locator("[data-setup]")).toBeVisible();

  const pickPrism = async (kind: string) => {
    await tile(page, kind)
      .getByRole("button", { name: /^(Connect|Change)/ })
      .click();
    await win(page).getByText("Prism", { exact: true }).first().click();
  };
  const connect = async (key: string) => {
    await win(page).locator("input[type=password]").fill(key);
    await win(page).locator(".ck-test").first().click();
  };

  /** the verdicts the service was told of a person, at the search that found them */
  const told = (id: string) =>
    prism.asked
      .filter(a => a.what === `POST /searches/${PAGE.id}/people/${id}/feedback`)
      .map(a => (a.body && typeof a.body === "object" && "verdict" in a.body ? a.body.verdict : null));

  await step("J39#1", async () => {
    const msg = "J39: expected: a wrong key is refused in words, and nothing is connected";
    await page.goto(at("o01-connections"));
    await pickPrism("people-search");
    await connect("invented-wrong-key");
    await expect(win(page), msg).toContainText("refused the key");
    await expect(tile(page, "people-search"), msg).toHaveAttribute("data-state", "not connected");
  });

  await step("J39#2", async () => {
    const msg = "J39: expected: one key connects the people search and the messages, and the credits left are said";
    await connect(KEY);
    await expect(tile(page, "people-search"), msg).toHaveAttribute("data-state", "connected");
    await expect(tile(page, "messaging"), msg).toContainText("Your own account is not connected yet");
    await expect(tile(page, "people-search"), msg).toContainText("1,840 credits left");
  });

  await step("J39#3", async () => {
    const msg = "J39: expected: the member signs in on Prism's page, and the line says that nothing is sent yet";
    const popup = page.waitForEvent("popup");
    await win(page)
      .getByRole("button", { name: /^Sign in to/ })
      .click();
    await popup;
    prism.signedIn = true;
    const own = page.locator("[data-cx-me-card]");
    await expect(own, msg).toContainText("once real sending is on", { timeout: 20_000 });
    await expect(page.locator('[data-cx-sending="off"]'), msg).toContainText("nothing is sent");
  });

  await step("J39#4", async () => {
    const msg = "J39: expected: real sending is turned on with two presses, and turning it off pauses what runs";
    const off = page.locator('[data-cx-sending="off"]'),
      on = page.locator('[data-cx-sending="on"]');
    await off.getByRole("button", { name: "Turn on real sending" }).click();
    await expect(off, msg).toContainText("start writing to people");
    await off.getByRole("button", { name: "Turn it on" }).click();
    await expect(on, msg).toBeVisible();
    await expect(page.locator("[data-cx-me-card]"), msg).toContainText("Messages are sent from your account");
    await running();
    await on.getByRole("button", { name: "Turn off real sending" }).click();
    await expect(off, msg).toBeVisible();
    expect(prism.campaigns.get("cmp_1"), msg).toBe("paused");
  });

  await step("J39#5", async () => {
    const msg = "J39: expected: a found person who is skipped is told to the search that found them, with no reason";
    const run = await page.evaluate(async () => {
      const r = await fetch("/api/v3/people-search/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ criteria: { fields: { titles: { inc: ["Planner"] } } }, max: 3 })
      });
      return r.json();
    });
    expect(run.people?.[0]?.id, msg).toBe(FOUND.id);
    await plant.doc("x.needs", [
      {
        id: 1390001,
        need: "Quay planner",
        client: "Northmere Quays",
        state: "running",
        mine: true,
        critOK: { at: TIME, by: LEAD.name },
        added: [{ id: FOUND.id, s: 0 }]
      }
    ]);
    await plant.data({ people: [{ id: FOUND.id, pdl: true, xf: 1, name: null }] });
    await plant.doc("x.found", { [FOUND.id]: { person: personOf(FOUND), search: "Planners", at: TIME } });
    await plant.sql("update app_state set key = 'x.found.0' where key = 'x.found'"); // the page reads the numbered documents
    await page.goto(at("o01-needs"));
    await page.locator("#view [data-s-need]").filter({ hasText: "Quay planner" }).first().click();
    await page.goto(at("o01-need&tab=people"));
    await page.locator('#view [data-tp="people"] [data-t-row]').filter({ hasText: FOUND.name }).click();
    await page.locator("#view [data-s-skip]").click();
    await page.locator("#view [data-rs-in]").fill("Invented reason that stays here");
    await page.keyboard.press("Enter");
    await expect.poll(() => told(FOUND.id), { message: msg }).toEqual(["rejected"]);
  });

  await step("J39#6", async () => {
    const msg = "J39: expected: a person added from the search's own page is told as one who fits";
    await plant.doc("x.searches", [
      {
        id: 1390002,
        name: "Planners",
        src: "people search",
        way: "sentence",
        text: "Planners",
        ok: { at: TIME, by: LEAD.name },
        at: TIME,
        fields: { titles: { inc: ["Planner"], exc: [], range: null } },
        need: 0,
        state: "Running",
        sched: "Once",
        found: 1,
        pdlPeople: [{ ...personOf(ADDED), id: ADDED.id, pdl: true }],
        runs: [["1 December 09:00", 1, 1]],
        fresh: 0
      }
    ]);
    await page.goto(at("o01-searches"));
    await page.locator("#view tr[data-sr-open]").filter({ hasText: "Planners" }).click();
    await page.locator("#view [data-t-row]").filter({ hasText: ADDED.name }).click();
    await page.locator("[data-sr-add]").click();
    await page.locator("[data-rs-in]").fill("Invented reason that stays here too");
    await page.keyboard.press("Enter");
    await expect.poll(() => told(ADDED.id), { message: msg }).toEqual(["accepted"]);
  });

  await step("J39#7", async () => {
    const msg =
      "J39: expected: once messages are stopped, no campaign is left sending at Prism, and the search still works";
    await running();
    await page.goto(at("o01-connections"));
    await pickPrism("messaging");
    await win(page).getByRole("button", { name: "Stop using it" }).click();
    await expect(win(page), msg).toContainText("Running sequences are paused");
    await win(page).getByRole("button", { name: "Stop using it" }).click();
    await expect(tile(page, "messaging"), msg).toHaveAttribute("data-state", "not connected");
    expect(prism.campaigns.get("cmp_1"), msg).toBe("paused");
    await expect(tile(page, "people-search"), msg).toHaveAttribute("data-state", "connected");
  });

  await step("J39#8", async () => {
    const msg = "J39: expected: messages come back with the box left empty";
    await pickPrism("messaging");
    await win(page).locator(".ck-test").first().click();
    await expect(tile(page, "messaging"), msg).toHaveAttribute("data-state", "connected");
  });
  prism.stop();
});
