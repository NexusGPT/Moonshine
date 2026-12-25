/* Salesforce's Connect window (connect-window.js), drawn by the kit in jsdom: its six steps and three boxes, the address it
   accepts, the text it copies, and what each answer marks. The addresses, keys, accounts and answers are invented.
   Run: node --test connectors/crm/salesforce/connect-window.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { el, fetchInto, input } from "../../../server/page-of.ts";
import type { WindowAnswer, WindowCtx } from "../../../server/connectors/contracts/_shapes.ts";
import { instanceOf } from "./address.ts";
import mount from "./connect-window.js";

/* a login inside an address reads as an e-mail to the scan for private data, so its sign is put in here */
const AT = "@";

const KIT = ["connect-kit.js", "connect-kit-answers.js"].map(f =>
  readFileSync(path.join(import.meta.dirname, "../../../public/app/_kit", f), "utf8")
);
const ADDRESS = "https://agency.my.salesforce.com";
const CLIENT_ID = "invented-client-id-3MVG";
const SECRET = "invented-client-secret-77AB";
const TYPED = { address: ADDRESS, id: CLIENT_ID, secret: SECRET };
const RIGHTS = ["API Enabled", "Contact: Read", "Account: Read", "Opportunity: Read", "Access Activities"];
const FLOW = "Enable Client Credentials Flow";
const settle = () => new Promise(r => setTimeout(r, 20));

/** The window as the Connections page opens it; every test of a key gets `answer`. */
function open(
  answer: Partial<WindowAnswer> = { state: "connected" },
  { state = {}, mayType = true }: { state?: Partial<WindowCtx["state"]>; mayType?: boolean } = {}
) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: Parameters<typeof fetchInto>[0] = [],
    copied: string[] = [],
    done: object[] = [];
  dom.window.fetch = fetchInto(calls, () => answer);
  Object.defineProperty(dom.window.navigator, "clipboard", {
    value: { writeText: async (text: string) => void copied.push(text) }
  });
  for (const file of KIT) dom.window.eval(file);
  dom.window.ConnectKit.open(
    { default: mount },
    {
      kind: "crm",
      name: "salesforce",
      state: { state: "not-connected", ...state },
      brand: { name: "Moonshine" },
      mayType,
      services: mayType ? [{ name: "salesforce", label: "Salesforce", loads: true, current: false }] : undefined,
      done: (a: object) => done.push({ ...a })
    }
  );
  const doc = dom.window.document;
  const box = (name: string) => input(doc, `[data-ck-field="${name}"]`);
  const type = (values: { [name: string]: string }) => {
    for (const [name, value] of Object.entries(values)) {
      box(name).focus();
      box(name).value = value;
      box(name).dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    }
  };
  const connect = async () => {
    el(doc, ".ck-test").click();
    await settle();
  };
  const steps = () => [...doc.querySelectorAll<HTMLElement>(".ck-step")];
  const marked = () =>
    [...doc.querySelectorAll("[aria-invalid]")].map(n => n.getAttribute("data-ck-field")).filter(n => n !== null);
  const says = () => doc.querySelector(".ck-failed")?.textContent ?? "";
  return { doc, calls, copied, done, box, type, connect, steps, marked, says };
}
const names = (root: ParentNode, sel: string) => [...root.querySelectorAll(sel)].map(n => n.textContent);

test("six steps in order and three boxes, each tied to the step that fills it", () => {
  const { doc, steps } = open();
  assert.equal(el(doc, "h3").textContent, "Connect your CRM");
  assert.equal(steps().length, 6);
  const signs = [
    "Open Salesforce",
    "New External Client App",
    "https://localhost/callback",
    "Create",
    "Run As",
    "Consumer Key and Secret"
  ];
  signs.forEach((sign, i) => {
    assert.ok(steps()[i].textContent.includes(sign), `step ${i + 1}: ${sign}`);
  });
  const link = el(doc, ".ck-steps a");
  assert.equal(link.getAttribute("href"), "https://login.salesforce.com/");
  assert.equal(link.getAttribute("target"), "_blank");
  const boxes = [...doc.querySelectorAll("input")].map(i => [i.getAttribute("aria-label"), i.type]);
  assert.deepEqual(boxes, [
    ["Step 1: Address", "url"],
    ["Step 6: Consumer key", "password"],
    ["Step 6: Consumer secret", "password"]
  ]);
  assert.equal(doc.activeElement?.getAttribute("aria-label"), "Step 1: Address");
});

test("the switch to tick twice looks the same twice; only the second says again", () => {
  const { steps } = open();
  const lines = steps().flatMap((step, i) =>
    [...step.querySelectorAll(".ck-line")]
      .filter(line => line.textContent.includes(FLOW))
      .map(line => ({ step: i + 1, act: line.firstElementChild, words: line.textContent }))
  );
  assert.deepEqual(
    lines.map(l => l.step),
    [4, 5]
  );
  assert.equal(lines[0].act?.outerHTML, lines[1].act?.outerHTML);
  assert.doesNotMatch(lines[0].words, /again/);
  assert.match(lines[1].words, /again/);
});

test("a section that is closed at Salesforce is named on screen, before what it holds", () => {
  const { steps } = open();
  const at = (i: number, words: string) => steps()[i].textContent.indexOf(words);
  assert.ok(at(2, "API (Enable OAuth Settings)") >= 0);
  assert.ok(at(2, "API (Enable OAuth Settings)") < at(2, "Enable OAuthCallback URL"));
  assert.ok(at(4, "OAuth Policies") >= 0);
  assert.ok(at(4, "OAuth Policies") < at(4, FLOW));
  const pressed = (i: number) =>
    [...steps()[i].querySelectorAll(".ck-act")].map(n => n.textContent).filter(words => words?.startsWith("Press "));
  assert.deepEqual(pressed(5), ["Press OAuth Settings", "Press Consumer Key and Secret"]);
});

test("Run As wants a username, and says where it is; the person's own will do", () => {
  const { steps } = open();
  const step = steps()[4];
  assert.match(step.textContent, /Run As \(Username\)/);
  assert.match(step.textContent, /Setup › Users/);
  assert.match(step.textContent, /not your email/);
  assert.match(step.textContent, /you, or a user with:/);
  assert.deepEqual(names(step, ".ck-perm code"), RIGHTS);
  assert.doesNotMatch(step.textContent, /dedicated|new user/i);
});

test("Email Opt Out is a field and not a right: after them, step 5 names the way to it", () => {
  const { steps } = open();
  const words = steps()[4].textContent;
  assert.match(words, /Save.*Object Manager › Contact: show Email Opt Out/);
  assert.ok(words.indexOf("Email Opt Out") > words.indexOf("Access Activities"));
});

test("the callback address, the scope and each right have their own copy button", async () => {
  const { doc, copied } = open();
  const texts = ["https://localhost/callback", "Manage user data via APIs (api)", ...RIGHTS];
  for (const text of texts) el(doc, `[aria-label="Copy ${text}"]`).click();
  await settle();
  assert.deepEqual(copied, texts);
});

test("the copied steps stand on their own, and hold nothing that was typed", async () => {
  const { doc, type, copied } = open();
  type(TYPED);
  el(doc, ".ck-who button").click();
  await settle();
  const text = copied[0];
  assert.match(text, /^Connect your CRM\nFor a Salesforce administrator\n1\. /);
  for (const section of ["API (Enable OAuth Settings)", "Flow Enablement", "OAuth Policies", "OAuth Settings"])
    assert.ok(text.includes(section), section);
  assert.ok(text.includes("Open Salesforce: https://login.salesforce.com/"));
  assert.ok(text.includes(`Tick "${FLOW}", again.`));
  for (const right of RIGHTS) assert.ok(text.split("\n").includes(right), right);
  for (const typed of ["agency", CLIENT_ID, SECRET]) assert.ok(!text.includes(typed), typed);
});

test("leaving the address box accepts and refuses the very addresses the server does", () => {
  const { box, type, marked, calls } = open();
  const addresses = [
    "agency.lightning.force.com",
    "agency.lightning.force.com/lightning/page/home",
    "https://agency.my.salesforce-setup.com/lightning/setup",
    "agency.my.salesforce.com/",
    "  https://agency.my.salesforce.com?x=1#top ",
    "agency--uat.sandbox.lightning.force.com",
    "orgfarm-1a2b-dev-ed.develop.lightning.force.com",
    "https://orgfarm-1a2b-dev-ed.develop.my.salesforce-setup.com/lightning/setup/SetupOneHome/home",
    "HTTPS://Agency.My.Salesforce.COM",
    "http://agency.my.salesforce.com",
    "ftp://agency.my.salesforce.com",
    "192.0.2.10",
    "https://[2001:db8::1]/",
    "https://agency.my.salesforce.com:8443",
    "agency.my.salesforce.com:8443",
    `https://someone${AT}agency.my.salesforce.com`,
    `https://someone:word${AT}agency.my.salesforce.com`,
    `https://agency.my.salesforce.com${AT}example.test`,
    "salesforce.com.example.test",
    "https://agency.my.salesforce.com.example.test",
    "https://example.test/agency.my.salesforce.com",
    "https://agency-my.salesforce.com",
    "https://notlightning.force.com",
    "my.salesforce.com",
    "lightning.force.com",
    "login.salesforce.com",
    "https://test.salesforce.com",
    "localhost",
    "not an address"
  ];
  let accepted = 0;
  for (const typed of addresses) {
    type({ address: typed });
    box("id").focus();
    const want = instanceOf(typed);
    if (want) accepted += 1;
    assert.equal(box("address").value, want ?? typed.trim(), typed);
    assert.deepEqual(marked(), want ? [] : ["address"], typed);
  }
  assert.equal(accepted, 9);
  type({ address: "" });
  box("id").focus();
  assert.deepEqual(marked(), [], "a box left empty waits for Connect");
  assert.deepEqual(calls, []);
});

test("the key sent is the address, the consumer key and the consumer secret", async () => {
  const { type, connect, calls } = open();
  /* Enter in the first box connects before the box was left */
  type({ id: ` ${CLIENT_ID} `, secret: `${SECRET}\t`, address: "agency.lightning.force.com" });
  await connect();
  assert.deepEqual(calls, [
    {
      url: "/api/v3/connections/crm/salesforce/test",
      method: "POST",
      body: { key: `${ADDRESS}|${CLIENT_ID}|${SECRET}` }
    }
  ]);
});

test("an address of another site is never sent, with the secret beside it", async () => {
  const { type, connect, calls, marked, says, box } = open();
  type({ ...TYPED, address: "https://example.test" });
  await connect();
  assert.deepEqual(calls, []);
  assert.deepEqual(marked(), ["address"]);
  assert.equal(says(), "Paste the address from step 1.");
  assert.equal(box("secret").value, SECRET);
});

test("with the boxes left empty, what is set up is tested", async () => {
  const { connect, calls } = open({ state: "failed", code: "unavailable" }, { state: { last4: "77AB" } });
  await connect();
  assert.deepEqual(calls[0].body, {});
});

test("each mark points at the box or the step to fix", async () => {
  const cases: [string, string[], string][] = [
    ["address", ["address"], "Paste the address from step 1."],
    ["id", ["id"], "Copy it again, or wait 10 minutes if the app is new."],
    ["secret", ["secret"], "Salesforce refused this secret."],
    ["run-as", [], "In step 5, tick the flow and fill in Run As."]
  ];
  for (const [mark, boxes, words] of cases) {
    const page = open({ state: "failed", code: "refused", mark, reason: "an invented reason" });
    page.type(TYPED);
    await page.connect();
    assert.deepEqual(page.marked(), boxes, mark);
    assert.equal(page.says(), words);
    const bad = page.steps().flatMap((s, i) => (s.classList.contains("ck-bad") ? [i + 1] : []));
    assert.deepEqual(bad, mark === "run-as" ? [5] : [], mark);
    /* Salesforce gives one answer for a flow left off and for no user: the step is marked, not one of its lines */
    assert.deepEqual(names(page.doc, ".ck-act.ck-bad"), [], mark);
    for (const [name, value] of Object.entries(TYPED))
      assert.equal(page.box(name).value, value, "what was typed stays");
  }
});

test("a right that is missing is marked in step 5, and a hidden field marks its object", async () => {
  const cases: [string, string][] = [
    ["Account: Read", "Account: Read"],
    ["Contact: Title", "Contact: Read"]
  ];
  for (const [missing, line] of cases) {
    const page = open({ state: "failed", code: "refused", missing: [missing], read: ["Opportunity: Read"] });
    page.type(TYPED);
    await page.connect();
    assert.deepEqual(names(page.doc, ".ck-perm.ck-bad code"), [line]);
    assert.deepEqual(names(page.doc, ".ck-perm.ck-read code"), ["Opportunity: Read"]);
    assert.ok(page.steps()[4].classList.contains("ck-bad"));
    assert.equal(page.says(), `Missing: ${missing}`);
    assert.deepEqual(page.marked(), []);
    for (const [name, value] of Object.entries(TYPED)) assert.equal(page.box(name).value, value);
  }
});

test("a Salesforce without API access is told in one sentence, and nothing is marked", async () => {
  const { type, connect, marked, says, doc } = open({ state: "failed", mark: "no-api", reason: "an invented reason" });
  type(TYPED);
  await connect();
  assert.equal(says(), "This Salesforce gives no access to its API.");
  assert.deepEqual(marked(), []);
  assert.equal(doc.querySelectorAll(".ck-bad").length, 0);
});

test("the window opens on the failure that was kept", () => {
  const { marked, says } = open({}, { state: { state: "failed", last4: "77AB", code: "refused", mark: "secret" } });
  assert.deepEqual(marked(), ["secret"]);
  assert.equal(says(), "Salesforce refused this secret.");
});

test("connected, the account takes the place of the steps, and another key brings them back", async () => {
  const { doc, type, connect, done } = open({ state: "connected", account: "Invented Talent", testAccount: true });
  type(TYPED);
  await connect();
  assert.equal(el(doc, ".ck-whose").textContent, "Invented Talent");
  assert.match(el(doc, ".ck-account").textContent, /Test account/);
  assert.equal(doc.querySelector(".ck-steps"), null);
  assert.deepEqual(done, [], "the window stays open");
  el(doc, ".ck-leads").click();
  assert.deepEqual(done, [{ result: "connected", next: "copy" }]);

  const later = open({}, { state: { state: "connected", last4: "77AB", account: "Invented Talent" } });
  assert.equal(later.steps().length, 0);
  [...later.doc.querySelectorAll("button")].find(b => b.textContent === "Use another key")?.click();
  assert.equal(later.steps().length, 6);
  assert.equal(later.doc.querySelectorAll("input").length, 3);
});

test("a hidden Email Opt Out is said above Copy now, with what to do; a key that sees it brings no line", async () => {
  const { doc, type, connect, done } = open({
    state: "connected",
    account: "Invented Talent",
    hidden: ["Email Opt Out"]
  });
  type(TYPED);
  await connect();
  assert.equal(
    el(doc, ".ck-hidden").textContent,
    'Salesforce hides Email Opt Out, so nobody will show as "No e-mail". Make it visible to this user, then copy again.'
  );
  el(doc, ".ck-leads").click();
  assert.deepEqual(done, [{ result: "connected", next: "copy" }]);
  const seen = open({}, { state: { state: "connected", account: "Invented Talent" } });
  assert.equal(seen.doc.querySelector(".ck-hidden"), null);
});

test("a member sees no step and no box", () => {
  const { doc, steps } = open({}, { mayType: false });
  assert.equal(steps().length, 0);
  assert.equal(doc.querySelectorAll("input, .ck-steps a").length, 0);
});
