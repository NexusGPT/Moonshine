/* One row of Connections: what the part of the app is, the service behind it, its state and the one thing to do next
   (public/app/ui/connector-row.ts). Invented data only.
   Run: node --test public/app/ui/connector-row.test.ts */
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { tryConnector } from "../../../server/connectors/registry.ts";
import { loadSettings } from "../../../server/settings/load.ts";
import { connectorRow, partName, type Card, type RowView } from "./connector-row.ts";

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
  const open = [...doc.querySelectorAll("[data-cx-open]")];
  return {
    doc,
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
  assert.equal(button?.getAttribute("aria-label"), "Change: Your CRM");
  assert.equal(said, "Your CRM: Connected");
});

test("a connected row says whose account is in use, when the service told it", () => {
  assert.match(row({ account: "noor@example.com" }).text, /Connected as noor@example\.com\./);
  assert.doesNotMatch(row({}).text, /Connected as/);
  assert.doesNotMatch(
    row({ account: "noor@example.com" }, { admin: false }).text,
    /Connected as/,
    "not a member's own account"
  );
  assert.doesNotMatch(row({ state: "failed", account: "noor@example.com" }).text, /Connected as/);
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
  assert.deepEqual(row({ state: "failed" }, member).main, ["Try again"]);
  assert.deepEqual(row({ state: "stopped", kind: "messaging" }, member).main, ["Reconnect"]);
});

test("while it is tested the row says so and its button waits", () => {
  const r = row({}, { testing: true });
  assert.match(r.text, /Testing/);
  assert.ok(r.doc.querySelector(".o01cx-chip .o01cx-spin"));
  assert.equal(r.doc.querySelector(".o01cx-chip [data-lucide]"), null, "the state it had is not shown beside it");
  assert.equal(r.doc.querySelector("[data-cx-open]")?.hasAttribute("disabled"), true);
});

test("a connector's own words are text, never HTML", () => {
  const { doc } = row({ label: "<img src=x>", state: "failed", reason: "<b>no</b>" });
  assert.equal(doc.querySelectorAll("img, p b").length, 0);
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

test("a row shows the logo of the service in use, and nothing of it once it is off", () => {
  const logo = { box: "0 0 9 9", paths: [["#123456", 'M0 0"><script>']] };
  const { doc } = row({ logo });
  assert.equal(doc.querySelector(".o01cx-tile path")?.getAttribute("fill"), "#123456");
  assert.equal(doc.querySelector("script"), null, "a connector's words never become HTML");
  assert.equal(row({}).doc.querySelector(".o01cx-tile svg"), null);
});
