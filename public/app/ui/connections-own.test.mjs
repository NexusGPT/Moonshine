/* The Connections screen shows the signed-in member's own network account from its connection row, and Connect (or Sign in
   again) asks the sign-in action for a link and opens it, naming only the product: the server takes the member from the
   session. Invented data only.
   Run: node --test public/app/ui/connections-own.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const K = { esc, ic: () => "", kbd: () => "", toast() {} };
const tick = () => new Promise((r) => setImmediate(r));

/** The page file in a context of its own: answers by address, the requests it made, the windows it opened, its timers. */
function screen(answers) {
  const asked = [], opened = [], timers = [];
  const fetch = async (url, init = {}) => {
    asked.push({ url, method: init.method || "GET", body: init.body ? JSON.parse(init.body) : undefined });
    const [status, body] = answers[`${init.method || "GET"} ${url}`]?.() ?? [404, { error: { code: "not-found", message: "no route" } }];
    return { ok: status < 400, status, json: async () => body };
  };
  const win = {
    APPSERVICE: { networkHead: "The network", emailHead: "E-mail" }, APPBRAND: { name: "The app" },
    AppStore: { off: false, get: (k, make) => make(), save() {}, flush: async () => {} },
    open: (url) => { opened.push(url); return {}; },
  };
  const document = { addEventListener() {}, querySelector: () => null };
  vm.runInContext(fs.readFileSync(path.join(HERE, "screen-connections.js"), "utf8"),
    vm.createContext({ window: win, document, fetch, console, setTimeout: (fn) => timers.push(fn), clearTimeout() {}, CSS: { escape: (v) => v } }));
  const s = win.SCREENS["o01-connections"];
  let click = null;
  s.mount({ addEventListener: (type, fn) => { if (type === "click") click = click || fn; }, querySelector: () => null }, K);
  return { s, win, asked, opened, timers, press: () => click({ target: { closest: (sel) => (sel.startsWith("[data-cx-me]") ? {} : null) } }) };
}
const own = (state, extra = {}) => () => [200, { screen: "connect-signin", at: "2026-12-19T10:00:00Z", data: { product: "LinkedIn", provider: "LinkedIn", connectionId: "conn-invented", state, kind: state === "not connected" ? "create" : "reconnect", stoppedAt: null, stopReason: null, unipile: { ok: true, missing: [] }, sample: false, ...extra } }];
const base = (state, more = {}) => ({ "GET /api/v3/connections": () => [200, { cards: [], me: { admin: false } }], "GET /api/screens/connect-signin?a=li": own(state), ...more });
async function drawn(t) { t.s.html(K); await tick(); t.s.html(K); await tick(); await tick(); return t.s.html(K); }

test("the member's own account: not connected shows Connect, stopped shows Sign in again, connected shows no button", async () => {
  let html = await drawn(screen(base("not connected")));
  assert.match(html, /Your The network account/);
  assert.match(html, /Not connected/);
  assert.match(html, /data-cx-me [^>]*>Connect</);
  html = await drawn(screen(base("stopped")));
  assert.match(html, /Needs signing in again/);
  assert.match(html, />Sign in again</);
  html = await drawn(screen(base("connected")));
  assert.match(html, /Your own account is connected/);
  assert.doesNotMatch(html, /data-cx-me /);
});

test("Connect asks the action for a link with the product only, opens it, and reads the line again until it is connected", async () => {
  let state = "not connected";
  const t = screen(base(state, {
    "GET /api/screens/connect-signin?a=li": () => own(state)(),
    "POST /api/actions/connect-connection": () => [200, { ok: true, action: "connect-connection", changes: [{ record: "connection", id: "conn-invented", field: "signInLink", before: null, after: { url: "https://example.com/sign-in/invented", expiresAt: "2099-01-01T00:00:00Z", kind: "create", product: "LinkedIn" } }] }],
  }));
  await drawn(t);
  await t.press();
  const sent = t.asked.find((a) => a.method === "POST");
  assert.deepEqual([sent.url, sent.body], ["/api/actions/connect-connection", { product: "LinkedIn" }], "the page never names a member");
  assert.deepEqual(t.opened, ["https://example.com/sign-in/invented"]);
  assert.match(t.s.html(K), /Finish signing in/);
  state = "connected";
  t.timers.shift()();
  await tick(); await tick();
  assert.match(t.s.html(K), /Your own account is connected/);
});

test("a server with no public address says so in plain words; a server not set up for sign-in says so too", async () => {
  for (const [error, words] of [
    [{ code: "unavailable", message: "set APP_PUBLIC_URL", field: "origin" }, /no public address yet/],
    [{ code: "unavailable", message: "the environment variable APP_UNIPILE_DSN is not set", field: null }, /not set up on this server yet/],
  ]) {
    const t = screen(base("not connected", { "POST /api/actions/connect-connection": () => [503, { ok: false, action: "connect-connection", error }] }));
    await drawn(t);
    await t.press();
    const html = t.s.html(K);
    assert.match(html, words);
    assert.doesNotMatch(html, /APP_/, "a setting's name never shows");
    assert.deepEqual(t.opened, []);
  }
});

test("one source: the screens that read window.O01CONN (Inbox, Sequences, Team) see the member's own row, connected once it is", async () => {
  let state = "not connected";
  const t = screen(base(state, { "GET /api/screens/connect-signin?a=li": () => own(state)() }));
  const li = () => t.win.O01CONN.accounts().find((a) => a.id === "li");
  await t.win.O01CONN.refresh();
  assert.deepEqual([li().live, li().state, t.win.O01CONN.live("linkedin")], [false, "off", false]);
  state = "connected";
  const again = screen(base(state, { "GET /api/screens/connect-signin?a=li": () => own(state)() }));
  await again.win.O01CONN.refresh();
  const on = again.win.O01CONN.accounts().find((a) => a.id === "li");
  assert.deepEqual([on.live, on.state, on.sample, again.win.O01CONN.live("linkedin")], [true, "ok", false, true]);
  const sample = screen(base("connected", { "GET /api/screens/connect-signin?a=li": own("connected", { sample: true }) }));
  await sample.win.O01CONN.refresh();
  assert.equal(sample.win.O01CONN.live("linkedin"), false, "a sample row is never a real connection");
});
