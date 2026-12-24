/* The Connect window of HubSpot (connect-window.js), drawn by the kit in jsdom: five steps beside one box, what a test that
   failed marks in them, and the account that was reached. The permissions asked for are compared with those the connector's own
   test names. Keys, accounts and answers are invented; the page's fetch and its clipboard are stand-ins.
   Run: node --test connectors/crm/hubspot/connect-window.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import type { WindowAnswer, WindowCtx } from "../../../server/connectors/contracts/_shapes.ts";
import { el, fetchInto, input } from "../../../server/page-of.ts";
import mount from "./connect-window.js";
import { createHubspot } from "./index.ts";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const KIT = ["connect-kit.js", "connect-kit-answers.js"].map(f => read(`../../../public/app/_kit/${f}`));
const TYPED = "invented-key-5555";
const PAGE = "https://app.hubspot.com/l/service-keys";
const [CONTACTS, COMPANIES, DEALS, OWNERS, WRITE] = [
  "crm.objects.contacts.read",
  "crm.objects.companies.read",
  "crm.objects.deals.read",
  "crm.objects.owners.read",
  "crm.objects.contacts.write"
];
const SCOPES = [CONTACTS, COMPANIES, DEALS, OWNERS, WRITE];
const NO_DEALS = {
  state: "failed",
  code: "refused" as const,
  missing: [DEALS],
  read: [CONTACTS, COMPANIES, OWNERS],
  reason: "invented words of the connector"
};
const wait = () => new Promise(r => setTimeout(r, 20));

/** The window as the Connections page opens it, each press of Connect answered with the next of `answers`. */
function open(answers: Partial<WindowAnswer>[] = [], given: { state?: WindowCtx["state"]; mayType?: boolean } = {}) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: Parameters<typeof fetchInto>[0] = [],
    done: object[] = [],
    copied: string[] = [];
  dom.window.fetch = fetchInto(calls, () => answers.shift());
  Object.defineProperty(dom.window.navigator, "clipboard", {
    value: { writeText: async (text: string) => copied.push(text) }
  });
  for (const file of KIT) dom.window.eval(file);
  dom.window.ConnectKit.open(
    { default: mount },
    {
      kind: "crm",
      name: "hubspot",
      state: given.state ?? { state: "not-connected" },
      brand: { name: "Moonshine" },
      mayType: given.mayType,
      services:
        given.mayType === false ? undefined : [{ name: "hubspot", label: "HubSpot", loads: true, current: false }],
      done: (a: object) => done.push({ ...a })
    }
  );
  const doc = dom.window.document;
  const texts = (sel: string) => [...doc.querySelectorAll(sel)].map(n => n.textContent);
  return {
    doc,
    calls,
    done,
    copied,
    texts,
    key: () => input(doc, ".ck-key"),
    press: async (sel: string) => {
      el(doc, sel).click();
      await wait();
    },
    connect: async (typed = TYPED) => {
      input(doc, ".ck-key").value = typed;
      el(doc, ".ck-test").click();
      await wait();
    },
    says: () => doc.querySelector(".ck-failed [role=alert]")?.textContent ?? "",
    /** the steps and the permissions in red, then the permissions with a check */
    marks: () => ({
      steps: texts(".ck-step.ck-bad > .ck-num"),
      missing: texts(".ck-perm.ck-bad code"),
      read: texts(".ck-perm.ck-read code"),
      box: input(doc, ".ck-key").getAttribute("aria-invalid")
    })
  };
}
const NOTHING = { steps: [], missing: [], read: [], box: null };

test("five steps at once, a link to HubSpot's page in a new tab, and one box that carries the last step's number", () => {
  const w = open();
  assert.deepEqual(w.texts(".ck-step > .ck-num"), ["1", "2", "3", "4", "5"]);
  const link = el(w.doc, ".ck-step a");
  assert.equal(w.doc.querySelectorAll(".ck-steps a").length, 1);
  assert.ok(el(w.doc, ".ck-step").contains(link), "the link is in the first step");
  assert.equal(link.textContent, "Open HubSpot");
  assert.equal(link.getAttribute("href"), PAGE);
  assert.equal(link.getAttribute("target"), "_blank");
  assert.equal(w.doc.querySelectorAll("input").length, 1);
  assert.equal(w.key().getAttribute("aria-label"), "Step 5: Service key");
  assert.equal(el(w.doc, ".ck-for").textContent, "For a HubSpot super admin");
  assert.equal(el(w.doc, ".ck-who button").textContent, "Copy these steps");
  assert.equal(el(w.doc, ".ck-test").textContent, "Connect");
});

test("the permissions, one per line in one order, are those the connector reads with, and the one that saves a person", async () => {
  const refused = async () => Response.json({ status: "error", category: "MISSING_SCOPES" }, { status: 403 });
  const answer = await createHubspot({ key: TYPED, fetch: refused }).connect.test();
  assert.ok("missing" in answer && answer.missing, "the connector names each permission of its table of reads");
  const w = open();
  assert.deepEqual(w.texts(".ck-perm code"), [...answer.missing, WRITE]);
  assert.deepEqual(w.texts(".ck-perm code"), SCOPES);
  for (const scope of SCOPES) await w.press(`[aria-label="Copy ${scope}"]`);
  assert.deepEqual(w.copied, SCOPES, "each has its own button, which copies its exact name");
});

test("Copy these steps: who can do it, the steps in HubSpot's words, the permissions and the link, never the typed key", async () => {
  const w = open();
  w.key().value = TYPED;
  await w.press(".ck-who button");
  assert.deepEqual(w.copied, [
    [
      "Connect your CRM",
      "For a HubSpot super admin, or someone with the Developer tools access permission.",
      `1. Open HubSpot: ${PAGE}`,
      "Go to Development › Keys › Service Keys.",
      '2. Press "Create service key", any name.',
      '3. Press "Add new scope". Tick:',
      ...SCOPES,
      'Press "Update".',
      '4. Press "Create", then again to confirm.',
      '5. Press "Copy", beside the hidden key.'
    ].join("\n")
  ]);
});

test("a typed key goes to the connector's own test and nowhere else; with an empty box nothing is sent", async () => {
  const w = open([{ state: "connected" }]);
  await w.connect("");
  assert.deepEqual(w.calls, []);
  assert.equal(w.key().getAttribute("aria-invalid"), "true");
  await w.connect();
  assert.deepEqual(w.calls, [{ url: "/api/v3/connections/crm/hubspot/test", method: "POST", body: { key: TYPED } }]);
});

test("a missing permission is marked in its step, the ones that were read get a check, and the key stays", async () => {
  const w = open([NO_DEALS]);
  await w.connect();
  assert.equal(w.says(), `Missing: ${DEALS}`);
  assert.deepEqual(w.marks(), { steps: ["3"], missing: [DEALS], read: [CONTACTS, COMPANIES, OWNERS], box: null });
  assert.equal(w.key().value, TYPED);
  assert.equal(el(w.doc, ".ck-test").textContent, "Try again");
  assert.deepEqual(w.done, []);
});

test("reading contacts and saving one are two permissions: neither a mark nor a check on the first touches the second", async () => {
  const w = open([
    { ...NO_DEALS, missing: [CONTACTS], read: [COMPANIES, DEALS, OWNERS] },
    { ...NO_DEALS, missing: [OWNERS], read: [CONTACTS, COMPANIES, DEALS] }
  ]);
  const write = () => el(w.doc, `.ck-perm:has([aria-label="Copy ${WRITE}"])`).outerHTML;
  const before = write();
  await w.connect();
  assert.deepEqual(w.marks().missing, [CONTACTS]);
  assert.equal(write(), before);
  await w.connect();
  assert.deepEqual(w.marks().read, [CONTACTS, COMPANIES, DEALS]);
  assert.equal(write(), before, "the test does not write, so it cannot know");
});

test("a permission still missing at the next test: HubSpot may need a few minutes, and the mark stays", async () => {
  const w = open([NO_DEALS, NO_DEALS]);
  await w.connect();
  await w.connect();
  assert.equal(w.says(), "HubSpot can take a few minutes to apply a permission.");
  assert.deepEqual(w.marks().missing, [DEALS]);
});

test("a wrong key marks the box; no answer and a wait mark nothing; the connector's own words are never shown", async () => {
  const reason = "invented words of the connector";
  const w = open([
    { state: "failed", code: "refused", reason },
    { state: "failed", code: "unavailable", reason },
    { state: "failed", code: "rate-limited", reason }
  ]);
  await w.connect();
  assert.equal(w.says(), "HubSpot refused this key.");
  assert.deepEqual(w.marks(), { ...NOTHING, box: "true" });
  assert.equal(w.key().value, TYPED);
  await w.connect();
  assert.equal(w.says(), "HubSpot did not answer.");
  assert.deepEqual(w.marks(), NOTHING);
  await w.connect();
  assert.equal(w.says(), "HubSpot asks to wait.");
  assert.deepEqual(w.marks(), NOTHING);
  assert.ok(!el(w.doc, ".ck-card").textContent.includes(reason));
});

test("connected: the account in place of the steps and the box; Copy now ends the window and asks for the copy", async () => {
  const w = open([{ state: "connected", account: "Invented Talent", testAccount: true }]);
  await w.connect();
  assert.equal(w.doc.querySelectorAll(".ck-steps, .ck-key").length, 0);
  assert.equal(el(w.doc, ".ck-whose").textContent, "Invented Talent");
  assert.equal(el(w.doc, ".ck-pill").textContent, "Test account");
  assert.deepEqual(w.done, [], "it stays open");
  assert.equal(w.doc.activeElement?.textContent, "Copy now");
  await w.press(".ck-actions button");
  assert.deepEqual(w.done, [{ result: "connected", next: "copy" }]);
});

test("opened on a connected service: the account first, and Use another key brings the steps and the box back", async () => {
  const w = open([], { state: { state: "connected", last4: "4d2e", account: "Invented Talent" } });
  assert.equal(w.doc.querySelectorAll(".ck-steps, .ck-key").length, 0);
  assert.deepEqual(w.texts(".ck-actions button"), ["Copy now", "Use another key"]);
  await w.press(".ck-actions button:last-child");
  assert.equal(w.doc.querySelectorAll(".ck-step").length, 5);
  assert.equal(w.key().value, "");
  assert.equal(w.key().getAttribute("placeholder"), "•••• 4d2e");
});

test("opened with a kept key that failed: the steps are marked at once, and the kept key can be tried again", async () => {
  const w = open([{ state: "connected" }], { state: { ...NO_DEALS, last4: "4d2e" } });
  assert.equal(w.says(), `Missing: ${DEALS}`);
  assert.deepEqual(w.marks(), { steps: ["3"], missing: [DEALS], read: [CONTACTS, COMPANIES, OWNERS], box: null });
  await w.connect("");
  assert.deepEqual(w.calls[0].body, {});
});

test("a member sees no step and no box", () => {
  const w = open([], { mayType: false });
  assert.equal(w.doc.querySelectorAll(".ck-step, .ck-who, input").length, 0);
  assert.equal(el(w.doc, ".ck-test").textContent, "Connect");
});

test("the window draws through the kit only and names no route", () => {
  const source = read("./connect-window.js");
  assert.doesNotMatch(source, /document\.|innerHTML|fetch\(/);
  assert.doesNotMatch(source, /\/api\//);
});
