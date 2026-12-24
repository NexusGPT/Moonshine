/* One row of Connections: what the part of the app is, the service behind it, its state and the one thing to do next
   (public/app/ui/connector-row.ts). Invented data only.
   Run: node --test public/app/ui/connector-row.test.ts */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { tryConnector } from "../../../server/connectors/registry.ts";
import type { Mount } from "../../../server/connectors/contracts/_shapes.ts";
import { loadSettings } from "../../../server/settings/load.ts";
import { canTest, connectorGroups, connectorRow, partName, type Card, type RowView } from "./connector-row.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const K = {
  esc: (s: unknown) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
  ic: (name: string) => `<i data-lucide="${name}"></i>`
};
const VIEW: RowView = {
  admin: true,
  network: "LinkedIn",
  leaveWords: "You'll see invented clients and contacts again.",
  reason: (m, fallback) => String(m || fallback),
  when: at => at ?? ""
};
const CARD: Card = {
  kind: "crm",
  name: "folio",
  label: "Folio",
  state: "connected",
  source: "typed",
  last4: "7f3a",
  can: ["test", "put-key"]
};
function row(card: Partial<Card>, view: Partial<RowView> = {}) {
  const html = connectorRow(K, { ...CARD, ...card }, { ...VIEW, ...view });
  const doc = new JSDOM(`<!doctype html><body>${html}</body>`).window.document;
  const open = [...doc.querySelectorAll(".o01cx-do button")];
  const chip = doc.querySelector(".o01cx-chip");
  return {
    doc,
    /** the state as it is seen: its colour, its icon, its word */
    chip: [chip?.classList[1], chip?.querySelector("[data-lucide]")?.getAttribute("data-lucide"), chip?.textContent],
    /** under the name of the part: the service, and what the row says of it */
    by: [...(doc.querySelector(".o01cx-by")?.children ?? [])].map(n => n.textContent?.trim()),
    /** what a press of the button does: the window, or a test from the row */
    does: open.map(b => (b.hasAttribute("data-cx-try") ? "try" : b.hasAttribute("data-cx-open") ? "open" : "")),
    black: open.some(b => b.classList.contains("pri")),
    why: [...doc.querySelectorAll(".o01cx-why")].map(p => p.textContent),
    text: (doc.body.textContent ?? "").replace(/\s+/g, " "),
    said: doc.querySelector("[data-cx-tile]")?.getAttribute("aria-label"),
    main: open.map(b => b.textContent?.trim()),
    leaves: doc.querySelectorAll("[data-cx-leave]").length
  };
}

test("each state shows one main action", () => {
  const next = (state: string) => row({ state }).main;
  assert.deepEqual(next("not connected"), ["Connect"]);
  assert.deepEqual(next("waits for its key"), ["Connect"]);
  assert.deepEqual(next("switched off"), ["Connect"]);
  assert.deepEqual(next("connected"), ["Change"]);
  assert.deepEqual(next("failed"), ["Try again"]);
  assert.deepEqual(next("stopped"), ["Reconnect"]);
});

test("what is off can wait: its button is quiet, the ones to do first are not", () => {
  const leads = (state: string) => row({ state }).doc.querySelector("[data-cx-open]")?.classList.contains("pri");
  assert.deepEqual([leads("waits for its key"), leads("failed"), leads("switched off")], [true, true, false]);
});

const FAILED = { state: "failed", reason: "invented words of the service", account: "Invented agency" };

test("a failed CRM tells its four failures apart by icon and word, with one thing to do and no sentence", () => {
  const refused = row({ ...FAILED, code: "refused" });
  assert.deepEqual(refused.chip, ["bad", "key-round", "Key refused"]);
  assert.deepEqual([refused.main, refused.does, refused.black], [["Reconnect"], ["open"], true]);
  assert.deepEqual(refused.by, ["Folio"]);
  assert.equal(refused.said, "Your CRM: Key refused");

  const missing = row({ ...FAILED, code: "refused", missing: ["b.read"] });
  assert.deepEqual(missing.chip, ["bad", "lock", "Permission missing"]);
  assert.deepEqual([missing.main, missing.does, missing.black], [["Reconnect"], ["open"], true]);
  assert.deepEqual(missing.by, ["Folio", "b.read"]);
  assert.deepEqual(row({ ...FAILED, code: "refused", missing: ["b.read", "c.read", "d.read"] }).by, [
    "Folio",
    "b.read +2"
  ]);
  assert.deepEqual(row({ ...FAILED, code: "refused", missing: [] }).chip, refused.chip, "no permission is named");

  const none = row({ ...FAILED, code: "unavailable" });
  assert.deepEqual(none.chip, ["warn", "cloud-off", "No answer"]);
  assert.deepEqual([none.main, none.does, none.black], [["Try again"], ["try"], false]);
  assert.deepEqual(none.by, ["Folio", "Invented agency"]);

  const many = row({ ...FAILED, code: "rate-limited", retryAfter: 42 });
  assert.deepEqual(many.chip, ["warn", "clock", "Asked to wait"]);
  assert.deepEqual([many.main, many.does, many.black], [["Try again"], ["try"], false]);
  assert.deepEqual(many.by, ["Folio", "Invented agency"]);

  for (const r of [refused, missing, none, many]) assert.deepEqual(r.why, [], "the chip says it");
});

test("the row and the window show the same failure with the same icon and the same colour", () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  for (const file of ["_vendor/lucide.min.js", "_kit/connect-kit.js", "_kit/connect-kit-answers.js"])
    dom.window.eval(readFileSync(path.join(ROOT, "public/app", file), "utf8"));
  const mount: Mount = (kit, ctx) => {
    const frame = kit.frame({ title: "Connect your CRM" });
    const failed = kit.failed({ service: "Folio", boxes: kit.keyBox({ label: "Key" }) });
    failed.set(ctx.state);
    frame.body.append(failed.el);
    return frame;
  };
  const icons = (
    [
      { code: "refused" },
      { code: "refused", missing: ["b.read"] },
      { code: "unavailable" },
      { code: "rate-limited" }
    ] as const
  ).map(({ code, ...more }) => {
    const facts = { state: "failed", code, missing: "missing" in more ? [...more.missing] : undefined };
    const [tone, name] = row({ ...FAILED, ...facts }).chip;
    const window = dom.window.ConnectKit.open({ default: mount }, { kind: "crm", name: "folio", state: facts });
    const line = window.el.querySelector(".ck-failed p");
    const drawn = line?.querySelector("path")?.getAttribute("d") ?? "";
    /* the kit draws an icon as one path: the strokes of the app's own icon are in it */
    const strokes: unknown = dom.window.eval(
      `lucide.icons[${JSON.stringify(name)}.replace(/(^|-)(.)/g, (all, dash, first) => first.toUpperCase())][2].map(([, s]) => s.d || (s.points && "M" + s.points.split(" ").slice(0, 2).join(" "))).filter(Boolean)`
    );
    assert.ok(Array.isArray(strokes));
    assert.ok(
      strokes.some(d => drawn.includes(String(d))),
      `${code}: ${name}`
    );
    assert.equal({ bad: "bad", wait: "warn" }[line?.getAttribute("data-tone") ?? ""], tone);
    window.close();
    return name;
  });
  assert.deepEqual(icons, ["key-round", "lock", "cloud-off", "clock"]);
});

test("a failure of no known kind says why in one sentence, and its window is where it is put right", () => {
  const old = row({ ...FAILED });
  assert.deepEqual(old.chip, ["bad", "circle-alert", "Failed"]);
  assert.deepEqual([old.main, old.does], [["Try again"], ["open"]], "it may be the key: the window has the box for it");
  assert.deepEqual(old.why, ["The last test failed: invented words of the service."]);
  const waits = row({ ...FAILED, code: "not-connected", reason: "waits for its settings" });
  assert.deepEqual(waits.why, ["Waits for its settings."], "no test failed");
  assert.deepEqual(row({ ...FAILED, code: "not-connected", reason: "This key is not complete." }).why, [
    "This key is not complete."
  ]);
});

test("a CRM nobody connected: Connect for the administrator, and for a member who does it", () => {
  const mine = row({
    state: "not connected",
    source: null,
    last4: null,
    label: "Invented clients",
    logo: { box: "0 0 9 9" }
  });
  assert.deepEqual(mine.chip, ["plain", "unplug", "Not connected"]);
  assert.deepEqual([mine.main, mine.does, mine.black, mine.why], [["Connect"], ["open"], true, []]);
  assert.deepEqual(mine.by, [], "a service nobody chose is not named");
  assert.equal(mine.doc.querySelector(".o01cx-tile svg"), null);
  assert.deepEqual(row({ state: "not connected", source: "environment" }).by, ["Folio"], "set up on the server");
  const member = row({ state: "not connected", source: null }, { admin: false, leaveWords: null });
  assert.deepEqual([member.main, member.why], [[], ["An administrator connects it."]]);
  const practice = { kind: "messaging", state: "not connected", source: null, noAccount: true };
  assert.deepEqual(row(practice).why, [], "a practice service has no account of anybody");
  assert.deepEqual(row(practice, { admin: false }).why, ["An administrator connects it."]);
  const account = row({ kind: "messaging", state: "not connected", source: null }, { admin: false });
  assert.deepEqual([account.main, account.why], [["Connect"], ["Your own account is not connected yet."]]);
  assert.deepEqual(account.by, ["Folio"]);
});

test("a member who sees a failed CRM reads who connects it, and is offered nothing", () => {
  for (const code of ["refused", "unavailable", "rate-limited", undefined] as const) {
    const r = row({ ...FAILED, code, missing: ["b.read"] }, { admin: false, leaveWords: null });
    assert.deepEqual([r.main, r.why, r.by], [[], ["An administrator connects it."], ["Folio"]], `${code}`);
  }
  const working = row({ account: "Invented agency", testAccount: true }, { admin: false });
  assert.deepEqual([working.main, working.why], [[], []]);
});

test("a CRM without its key says that it waits for it, in words and with a key, and offers one way on", () => {
  const { doc, said, main } = row({ state: "waits for its key" });
  const chip = doc.querySelector(".o01cx-chip");
  assert.equal(chip?.textContent, "Waiting for its key");
  assert.equal(chip?.querySelector("[data-lucide]")?.getAttribute("data-lucide"), "key-round");
  assert.equal(chip?.classList.contains("warn"), true);
  assert.equal(said, "Your CRM: Waiting for its key");
  assert.deepEqual(main, ["Connect"]);
  assert.equal(doc.querySelector("[data-cx-open]")?.classList.contains("pri"), true);

  const member = row({ state: "waits for its key" }, { admin: false, leaveWords: null });
  assert.match(member.text, /Waiting for its key .*An administrator connects it\./);
  assert.equal(member.doc.querySelectorAll("button").length, 0);
});

test("no state is told by its colour alone: each chip has an icon of its own and words", () => {
  const states = ["connected", "waits for its key", "not connected", "failed", "stopped", "switched off"];
  const icons = [...states.map(state => row({ state })), row({ sample: true })].map(r => {
    const chip = r.doc.querySelector(".o01cx-chip");
    assert.ok(chip?.textContent?.trim());
    return chip?.querySelector("[data-lucide]")?.getAttribute("data-lucide");
  });
  assert.ok(icons.every(Boolean), `${icons}`);
  assert.equal(new Set(icons).size, icons.length, `${icons}`);
});

test("the button names its connector, for the screen and for a screen reader", () => {
  const { doc, said } = row({});
  const button = doc.querySelector("[data-cx-open]");
  assert.equal(button?.getAttribute("data-cx-open"), "crm/folio");
  assert.equal(button?.getAttribute("aria-label"), "Change your CRM");
  const named = (card: Partial<Card>) => row(card).doc.querySelector(".o01cx-do button")?.getAttribute("aria-label");
  assert.equal(named({ state: "waits for its key" }), "Connect your CRM");
  assert.equal(named({ ...FAILED, code: "refused" }), "Reconnect your CRM");
  assert.equal(named({ ...FAILED, code: "unavailable" }), "Try again: Your CRM");
  assert.equal(named({ state: "stopped", kind: "messaging" }), "Reconnect LinkedIn messages");
  assert.equal(named({ state: "not connected", kind: "people-search" }), "Connect people search");
  assert.equal(named({ state: "not connected", kind: "ai-steps" }), "Connect AI");
  assert.equal(said, "Your CRM: Connected");
});

test("a connected row says whose account is in use, when the service told it", () => {
  const working = row({ account: "noor@example.com" });
  assert.deepEqual([working.by, working.why], [["Folio", "noor@example.com"], []]);
  assert.deepEqual(working.chip, ["good", "check", "Connected"]);
  assert.deepEqual(row({}).by, ["Folio"]);
  assert.deepEqual(row({ account: "noor@example.com" }, { admin: false }).by, ["Folio"], "not a member's own account");
  const tried = row({ account: "Invented sandbox", testAccount: true });
  assert.deepEqual(tried.by, ["Folio", "Invented sandbox", "Test account"]);
  assert.equal(tried.doc.querySelector(".o01cx-by [data-lucide]")?.getAttribute("data-lucide"), "flask-conical");
  assert.deepEqual(row({ testAccount: false }).by, ["Folio"], "nothing is said of a real one");
});

test("a failed or stopped row says why, and offers a way out; a working one does not", () => {
  const failed = row({ state: "failed", reason: "the key was refused" });
  assert.match(failed.text, /The last test failed: the key was refused\./);
  assert.equal(failed.leaves, 1);
  const stopped = row({ state: "stopped", kind: "messaging", reason: "signed out", downAt: "14:05" });
  assert.match(stopped.text, /Stopped at 14:05: signed out\./);
  assert.match(stopped.text, /On hold: messages, replies/);
  assert.equal(stopped.leaves, 1);
  assert.equal(row({ state: "connected" }).leaves, 0);
  assert.equal(row({ state: "failed" }, { leaveWords: null }).leaves, 0, "nothing to go back to");
});

test("Stop using it says what comes back, then waits for a second click", () => {
  const asked = row({ state: "failed" }, { leaving: { problem: "" } });
  assert.match(asked.text, /You'll see invented clients and contacts again\./);
  assert.equal(asked.doc.querySelectorAll('[data-cx-leave-yes="crm"]').length, 1);
  assert.equal(asked.doc.querySelectorAll("[data-cx-stay]").length, 1);
  assert.equal(asked.leaves, 0);
  assert.match(row({ state: "failed" }, { leaving: { problem: "no address" } }).text, /no address/);
});

test("sign-in and scheduled jobs are set on the server: no button, whoever looks", () => {
  for (const kind of ["sign-in", "scheduled-jobs"])
    for (const state of ["connected", "failed", "waits for its key"]) {
      const r = row({ kind, state });
      assert.match(r.text, /Set on the server/);
      assert.deepEqual([r.main.length, r.leaves], [0, 0], `${kind}, ${state}`);
    }
});

test("a member is offered only what a member can do", () => {
  const member = { admin: false, leaveWords: null };
  assert.deepEqual(row({ state: "connected" }, member).main, []);
  assert.deepEqual(row({ state: "waits for its key" }, member).main, []);
  assert.match(row({ state: "waits for its key" }, member).text, /An administrator connects it\./);
  assert.deepEqual(row({ state: "switched off" }, member).main, []);
  assert.deepEqual(row({ state: "not connected", kind: "messaging" }, member).main, ["Connect"], "their own account");
  assert.deepEqual(row({ state: "failed", kind: "messaging" }, member).main, ["Try again"]);
  assert.deepEqual(row({ state: "stopped", kind: "messaging" }, member).main, ["Reconnect"]);
});

test("while it is tested the row says so and its button waits", () => {
  const r = row({}, { testing: true });
  assert.match(r.text, /Testing/);
  assert.ok(r.doc.querySelector(".o01cx-chip .o01cx-spin"));
  assert.equal(r.doc.querySelector(".o01cx-chip [data-lucide]"), null, "the state it had is not shown beside it");
  assert.equal(r.doc.querySelector("[data-cx-open]")?.hasAttribute("disabled"), true);
  assert.equal(r.said, "Your CRM: Testing");
  const again = row({ ...FAILED, code: "unavailable" }, { testing: true });
  assert.equal(again.doc.querySelector("[data-cx-try]")?.hasAttribute("disabled"), true);
  assert.equal(again.chip[0], "plain", "what it was before says nothing of this test");
});

test("a connector's own words are text, never HTML", () => {
  const { doc } = row({ label: "<img src=x>", state: "failed", reason: "<b>no</b>" });
  assert.equal(doc.querySelectorAll("img, p b").length, 0);
  assert.deepEqual(row({ account: "<img src=x>" }).by, ["Folio", "<img src=x>"]);
  assert.deepEqual(row({ ...FAILED, code: "refused", missing: ["<img src=x>"] }).by, ["Folio", "<img src=x>"]);
});

test("a recruiter's words: no row names a protocol, a runner or a dry run", async () => {
  assert.equal(partName("messaging", "LinkedIn"), "LinkedIn messages", 'not to be taken for "Your LinkedIn account"');
  assert.deepEqual(
    ["crm", "email", "ai-steps", "typing-suggestions"].map(k => partName(k, "LinkedIn")),
    ["Your CRM", "Email", "AI", "Typing help"]
  );
  const folders = (dir: string) =>
    readdirSync(path.join(ROOT, "connectors", dir), { withFileTypes: true })
      .filter(d => d.isDirectory() && !d.name.startsWith("_"))
      .map(d => d.name);
  const settings = loadSettings("server/connectors/fixtures/settings.yaml");
  let seen = 0;
  for (const kind of folders("."))
    for (const name of folders(kind)) {
      const { label } = await tryConnector(kind, name, { settings });
      if (label === undefined) continue; /* one that needs the server's settings to load */
      seen++;
      assert.doesNotMatch(row({ kind, name, label }).text, /smtp|runner|canned|dry run|e-mail/i, `${kind}/${name}`);
    }
  assert.ok(seen > 20, `${seen} connectors were read`);
});

test("invented data never reads Connected: it says so, and the next thing to do is to connect your own", () => {
  const r = row({ name: "sample", label: "Sample clients", sample: true });
  assert.equal(r.said, "Your CRM: Sample data");
  assert.doesNotMatch(r.text, /Connected/);
  assert.deepEqual(r.main, ["Connect"]);
  assert.deepEqual(row({ sample: true }, { admin: false }).main, [], "a member cannot connect it");
  assert.equal(row({ sample: true, state: "failed" }).said, "Your CRM: Failed", "a failure still says so");
});

/** The groups as they are read: the title of each, what it says, and its rows with their buttons. */
function groups(cards: Partial<Card>[], view: Partial<RowView> = {}) {
  const html = connectorGroups(
    K,
    cards.map(c => ({ ...CARD, source: null, last4: null, ...c })),
    () => ({ ...VIEW, ...view })
  );
  const { document } = new JSDOM(`<!doctype html><body>${html}</body>`).window;
  return [...document.querySelectorAll(".o01cx-card")].map(g => ({
    title: g.querySelector(".o01cx-lab")?.firstChild?.textContent?.trim(),
    says: g.querySelector(".o01cx-none")?.textContent ?? "",
    rows: [...g.querySelectorAll("[data-cx-tile]")].map(r => r.getAttribute("aria-label")),
    named: [...g.querySelectorAll(".o01cx-by span")].map(n => n.textContent),
    icons: [...g.querySelectorAll(".o01cx-tile [data-lucide]")].map(n => n.getAttribute("data-lucide")),
    black: [...g.querySelectorAll(".o01cx-do button.pri")].map(b => b.getAttribute("aria-label")),
    buttons: g.querySelectorAll(".o01cx-do button").length,
    why: [...g.querySelectorAll(".o01cx-why")].map(n => n.textContent)
  }));
}
/* the four services of a new installation, as the server says them for each start */
const FOUR = ["crm", "people-search", "messaging", "ai-steps"].map(kind => ({
  kind,
  name: "sample",
  label: "Invented sample",
  noAccount: true
}));
const OWN = FOUR.map(c => ({ ...c, state: "not connected", sample: false }));

test("your own data: what is not connected is one group, with no sentence, no service's name and one black button", () => {
  const [none, connected, ...more] = groups(OWN);
  assert.deepEqual([none.title, none.says, more.length], ["Not connected", "", 0]);
  assert.deepEqual(none.rows, [
    "Your CRM: Not connected",
    "People search: Not connected",
    "LinkedIn messages: Not connected",
    "AI: Not connected"
  ]);
  assert.deepEqual([none.named, none.why], [[], []]);
  assert.deepEqual(none.icons.slice(0, 4), ["database", "search", "send", "sparkles"]);
  assert.deepEqual([none.black, none.buttons], [["Connect your CRM"], 4]);
  assert.equal(connected.title, "Connected");
});

test("someone who is not the administrator reads who connects each part, and gets no button", () => {
  const [none] = groups(OWN, { admin: false, leaveWords: null });
  assert.deepEqual([none.why, none.buttons], [Array(4).fill("An administrator connects it."), 0]);
});

test("the sample agency keeps its group and its sentence", () => {
  const [sample] = groups(FOUR.map(c => ({ ...c, state: "connected", sample: true })));
  assert.deepEqual(
    [sample.title, sample.says],
    ["Sample data", "Invented, so you can look around. Connect your own to start working."]
  );
  assert.equal(sample.rows.length, 4);
});

test("Needs attention holds only what broke: a service that waits for its key was never connected", () => {
  const seen = groups([
    { state: "failed", code: "refused" },
    { kind: "messaging", state: "stopped" },
    { kind: "people-search", label: "Harbour", state: "waits for its key" },
    { kind: "ai-steps", state: "not connected" }
  ]);
  assert.deepEqual(
    seen.map(g => [g.title, g.rows]),
    [
      ["Needs attention", ["Your CRM: Key refused", "LinkedIn messages: Stopped"]],
      ["Not connected", ["People search: Waiting for its key", "AI: Not connected"]],
      ["Connected", []]
    ]
  );
  assert.deepEqual(seen[1].named, ["Harbour"], "a service that was picked keeps its name");
  assert.deepEqual(seen[1].black, ["Connect people search"]);
});

test("a row shows the logo of the service in use, and nothing of it once it is off", () => {
  const logo = { box: "0 0 9 9", paths: [["#123456", 'M0 0"><script>']] };
  const { doc } = row({ logo });
  assert.equal(doc.querySelector(".o01cx-tile path")?.getAttribute("fill"), "#123456");
  assert.equal(doc.querySelector("script"), null, "a connector's words never become HTML");
  assert.equal(row({}).doc.querySelector(".o01cx-tile svg"), null);
});

test("only a service that was set up can be tested: Test all never counts another as connected", () => {
  const card = (state: string, more: { sample?: boolean; can?: string[] } = {}): Card => ({
    kind: "crm",
    name: "x",
    source: null,
    last4: null,
    state,
    can: ["test"],
    ...more
  });
  assert.deepEqual(
    [card("connected"), card("failed"), card("not connected"), card("waits for its key"), card("switched off")].map(
      canTest
    ),
    [true, true, false, false, false]
  );
  assert.equal(canTest(card("connected", { sample: true })), false, "a sample service would always pass");
  assert.equal(canTest(card("connected", { can: [] })), false);
});
