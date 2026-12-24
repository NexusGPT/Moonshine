/* One row of Connections: what the part of the app is, the service behind it, its state and the one thing to do next
   (public/app/ui/connector-row.ts). Invented data only.
   Run: node --test public/app/ui/connector-row.test.ts */
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tryConnector } from "../../../server/connectors/registry.ts";
import { loadSettings } from "../../../server/settings/load.ts";
import { connectorGroups, connectorRow, partName, type Card, type RowView } from "./connector-row.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const VIEW: RowView = {
  admin: true,
  network: "LinkedIn",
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
const row = (card: Partial<Card>, view: Partial<RowView> = {}) =>
  connectorRow({ ...CARD, ...card }, { ...VIEW, ...view });

test("each state has one main action", () => {
  const next = (state: string) => row({ state }).action;
  assert.deepEqual(["not connected", "waits for its key", "switched off", "connected", "failed", "stopped"].map(next), [
    "Connect",
    "Connect",
    "Connect",
    "Change",
    "Try again",
    "Reconnect"
  ]);
});

test("a connected row says whose account is in use, to an administrator, when the service told it", () => {
  assert.equal(row({ account: "noor@example.com" }).why, "Connected as noor@example.com.");
  assert.equal(row({}).why, "");
  assert.equal(row({ account: "noor@example.com" }, { admin: false }).why, "");
  assert.doesNotMatch(row({ state: "failed", account: "noor@example.com" }).why, /Connected as/);
});

test("a failed or stopped row says why, and can be left; a working one cannot", () => {
  const failed = row({ state: "failed", reason: "the key was refused" });
  assert.equal(failed.why, "The last test failed: the key was refused.");
  const stopped = row({ state: "stopped", kind: "messaging", reason: "signed out", downAt: "14:05" });
  assert.equal(stopped.why, "Stopped at 14:05: signed out. On hold: messages, replies.");
  assert.deepEqual([failed.broken, stopped.broken, row({}).broken], [true, true, false]);
});

test("sign-in and scheduled jobs are set on the server: nothing to press, whoever looks", () => {
  for (const kind of ["sign-in", "scheduled-jobs"])
    for (const state of ["connected", "failed", "waits for its key"]) {
      const { fixed, action, broken } = row({ kind, state });
      assert.deepEqual([fixed, action, broken], [true, "", false], `${kind}, ${state}`);
    }
});

test("a member is offered only what a member can do", () => {
  const member = (card: Partial<Card>) => row(card, { admin: false });
  assert.equal(member({ state: "connected" }).action, "");
  assert.equal(member({ state: "waits for its key" }).action, "");
  assert.equal(member({ state: "waits for its key" }).why, "An administrator connects it.");
  assert.equal(member({ state: "switched off" }).action, "");
  assert.equal(member({ state: "not connected", kind: "messaging" }).action, "Connect", "their own account");
  assert.equal(member({ state: "failed" }).action, "Try again");
  assert.equal(member({ state: "stopped", kind: "messaging" }).action, "Reconnect");
});

test("scheduled searches that wait say so, and who can let them run", () => {
  const held = { kind: "people-search", held: true };
  assert.match(row(held).why, /^Scheduled searches wait: they cost money\. Press Change/);
  assert.equal(row(held, { admin: false }).why, "Scheduled searches wait for an administrator.");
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
      assert.doesNotMatch(
        JSON.stringify(row({ kind, name, label })),
        /smtp|runner|canned|dry run|e-mail/i,
        `${kind}/${name}`
      );
    }
  assert.ok(seen > 20, `${seen} connectors were read`);
});

test("invented data never reads Connected: it says so, and the next thing to do is to connect your own", () => {
  const { state, action } = row({ name: "sample", sample: true });
  assert.deepEqual([state, action], ["Sample data", "Connect"]);
  assert.equal(row({ sample: true }, { admin: false }).action, "", "a member cannot connect it");
  assert.equal(row({ sample: true, state: "failed" }).state, "Failed", "a failure still says so");
});

test("what is left to do comes first; each card is in one group", () => {
  const cards = [{}, { state: "failed" }, { sample: true }, { state: "switched off" }].map(c => ({ ...CARD, ...c }));
  const g = connectorGroups(cards);
  assert.deepEqual([g.attention, g.sample, g.off, g.connected], [[cards[1]], [cards[2]], [cards[3]], [cards[0]]]);
});
