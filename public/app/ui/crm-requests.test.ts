/* What stands in the place of the CRM's open requests while there is none to show (public/app/ui/crm-requests.ts): no CRM, nothing
   copied yet, a copy that runs or stopped. Invented data only. Run: node --test public/app/ui/crm-requests.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { saidHtml } from "../../../scripts/lib/said-html.ts";
import { requestsRead, requestsWait } from "./crm-requests.ts";
import { readAnew } from "./read-ahead.ts";
import { APPBOOT, start as startStore, startAddresses } from "./store.ts";
import { start as startWords } from "./words.ts";

const settle = (ms = 30) => new Promise(ok => setTimeout(ok, ms));

/** A list of requests that holds none, drawn as New need draws it, with the state of the CRM and of its copy. */
async function list(
  crm: { state: string; sample?: boolean; admin?: boolean },
  copy: { state: string; people?: number }
) {
  requestsRead();
  const { window } = new JSDOM(`<!doctype html><body><div id="view"></div></body>`, { url: "http://localhost/" });
  const { document } = window;
  const at = { copy, asked: 0, started: 0, read: 0 };
  const part = { status: 200, body: {} },
    { admin = true, ...service } = crm,
    app = { connectors: { crm: { name: "folio", label: "Folio", ...service } }, skipped: [], admin };
  const fetched = async (url: string, init?: { method?: string }) => {
    if (url === "/api/v3/crm-sync/start") {
      at.started++;
      at.copy = { state: "copying", people: 1240 };
      return Response.json({ started: true });
    }
    if (url === "/api/v3/crm-sync") {
      at.asked++;
      return Response.json({ available: true, copy: { people: 0, at: null, ...at.copy } });
    }
    return init?.method === "PUT"
      ? Response.json({ ok: true })
      : Response.json({ status: 200, docs: {}, at: {}, crm: part, signin: part, app });
  };
  const put = {
    window,
    document,
    location: { search: "" },
    CustomEvent: window.CustomEvent,
    Element: window.Element,
    HTMLElement: window.HTMLElement,
    sessionStorage: window.sessionStorage,
    localStorage: window.localStorage,
    fetch: fetched
  };
  for (const [name, value] of Object.entries(put))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const [START] = startAddresses();
  await readAnew(START);
  startStore();
  startWords();
  const view = document.querySelector("#view");
  assert.ok(view);
  const draw = () => {
    const said = requestsWait("#view", () => at.read++, draw);
    view.innerHTML = saidHtml(said) || "<p>No open request in the CRM</p>";
    const { press, busy } = said?.act ?? {};
    if (press && !busy) view.querySelector("button")?.addEventListener("click", press);
  };
  draw();
  await settle();
  return { view, at, draw, button: () => view.querySelector("button"), says: () => view.textContent };
}

test("no CRM: the one line, with Connect, and the copy is not asked", async () => {
  const h = await list({ state: "none" }, { state: "none" });
  assert.equal(h.says(), "No CRM connectedConnect");
  assert.equal(h.button()?.dataset.ncConnect, "crm");
  assert.equal(h.at.asked, 0);
});

test("a CRM that was never copied: the place says so, and Copy now starts the copy, whose figure follows; the requests are read when it ends", async () => {
  const h = await list({ state: "ready" }, { state: "none" });
  assert.equal(h.says(), "Nothing copied yetCopy now");
  h.button()?.focus();
  h.button()?.click();
  await settle();
  assert.equal(h.at.started, 1);
  assert.match(h.says() ?? "", /^Copying/);
  assert.equal(h.button()?.hasAttribute("aria-busy"), true, "one copy at a time");
  assert.equal(document.activeElement, h.button(), "the focus waits on the button");
  assert.match(h.says() ?? "", /^Copying 1,240 people/);
  h.at.copy = { state: "whole", people: 2480 };
  await settle(1100);
  assert.equal(h.at.read, 1);
  assert.equal(h.says(), "No open request in the CRM", "copied whole: the list has the word");
  h.draw();
  await settle();
  assert.equal(h.at.read, 1, "read once for a copy");
});

test("nothing flashes before the state of the copy is known", async () => {
  const h = await list({ state: "ready" }, { state: "whole" });
  assert.equal(h.says(), "No open request in the CRM");
  requestsRead();
  h.draw();
  assert.equal(h.says(), "No open request in the CRM", "what was known stands while it is asked again");
  h.at.copy = { state: "partial" };
  requestsRead();
  h.draw();
  await settle();
  assert.equal(h.says(), "Copied in partCopy now", "and it is asked again");
});

test("a refused key: Reconnect opens the CRM's window, for the administrator alone", async () => {
  const h = await list({ state: "ready" }, { state: "refused" });
  assert.equal(h.says(), "Key refusedReconnect");
  assert.equal(h.button()?.dataset.ncConnect, "crm");
  const member = await list({ state: "ready", admin: false }, { state: "refused" });
  assert.equal(member.says(), "Key refused");
});

test("the sample agency's CRM is never copied: its list has the word", async () => {
  const h = await list({ state: "ready", sample: true }, { state: "none" });
  assert.equal(h.says(), "No open request in the CRM");
  assert.equal(h.at.asked, 0);
  assert.equal(APPBOOT?.app?.connectors?.crm?.sample, true);
});
