/* The Connect kit (public/app/_kit/connect-kit.js) and the fixture CRM's window, rendered in jsdom.
   The key, the state and the answers are invented test data. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { el, input } from "../page-of.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const KIT = path.join(ROOT, "public/app/_kit/connect-kit.js");
const WIN = path.join(ROOT, "server/connectors/fixtures/crm/connect-window.js");

type Extra = {
  kind?: string;
  name?: string;
  services?: {
    name: string;
    label: string;
    loads: boolean;
    current: boolean;
    idle?: boolean;
    needsKey?: boolean;
    keyed?: boolean;
    logo?: { box: string; paths: string[][] };
  }[];
  pick?: (name: string) => void;
  leave?: { words: string; go: () => Promise<string | undefined> };
  mayType?: boolean;
  say?: (message: unknown, fallback: string) => string;
  state?: { state: string; last4?: string; reason?: string };
};
/** The window over an invented server; `answer` may be a promise, to look at the page while a test runs. */
async function render(answer: unknown, extra: Extra = {}, win: string | object = WIN) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: { url: RequestInfo | URL; body: unknown }[] = [];
  dom.window.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return Response.json(await answer);
  };
  dom.window.eval(readFileSync(KIT, "utf8"));
  const mod = typeof win === "string" ? await import(pathToFileURL(win).href) : win;
  const done: unknown[] = [];
  dom.window.ConnectKit.open(mod, {
    kind: "crm",
    name: "fixture",
    state: { state: "not-connected", last4: "invented7abc" },
    brand: { colour: "#336699" },
    done: a => done.push({ ...a }),
    ...extra
  });
  return { doc: dom.window.document, calls, done, dom };
}

test("the fixture CRM window is under 30 lines and uses the kit only", () => {
  const src = readFileSync(WIN, "utf8");
  assert.ok(src.trimEnd().split("\n").length < 30, `${src.trimEnd().split("\n").length} lines`);
  assert.doesNotMatch(src, /\/api\//, "the window names no route");
  assert.doesNotMatch(src, /document\.|innerHTML|fetch\(/, "the window draws through the kit only");
});

test("a render shows the key box with only the last 4 characters, the Connect button and the state line; the backdrop blurs and darkens", async () => {
  const { doc } = await render({ state: "connected" });
  const key = doc.querySelector(".ck-key");
  assert.ok(key, "key box");
  assert.equal(key.getAttribute("type"), "password");
  assert.equal(key.getAttribute("placeholder"), "•••• 7abc");
  assert.equal(el(doc, ".ck-last4").textContent, "Kept key ends in 7abc");
  assert.ok(!doc.body.innerHTML.includes("invented7abc"), "the whole key is never in the page");
  assert.equal(el(doc, ".ck-test").textContent, "Connect");
  assert.equal(el(doc, ".ck-state").textContent, "", "the Connect button says it already");
  const veil = el(doc, "[data-ck-veil]").getAttribute("style") ?? "";
  assert.match(veil, /backdrop-filter:blur\(6px\)/);
  assert.match(veil, /background:rgba\(15,17,21,\.5\)/);
});

test("Connect calls the connector's own route only, shows the state in words and answers connected once", async () => {
  const { doc, calls, done } = await render({ state: "connected" });
  input(doc, ".ck-key").value = "invented-key";
  el(doc, ".ck-test").click();
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(calls, [{ url: "/api/v3/connections/crm/fixture/test", body: { key: "invented-key" } }]);
  assert.equal(el(doc, ".ck-state").textContent, "Connected");
  assert.deepEqual(done, [{ result: "connected" }]);
});

const wait = () => new Promise(r => setTimeout(r, 20));
const REFUSED = { state: "failed", reason: "the key was refused" };

test("a refused key: the reason, that nothing changed, Try again and Cancel; the window stays", async () => {
  const { doc, done } = await render(REFUSED);
  assert.equal(doc.querySelector("[data-ck-cancel]"), null, "nothing to cancel before a test");
  input(doc, ".ck-key").value = "invented-wrong";
  el(doc, ".ck-test").click();
  assert.equal(el(doc, ".ck-test").textContent, "Testing…");
  await wait();
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the key was refused. Nothing has changed.");
  assert.equal(el(doc, ".ck-test").textContent, "Try again");
  assert.deepEqual(done, []);
  el(doc, "[data-ck-cancel]").click();
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
  assert.deepEqual(done, [{ result: "closed" }]);
});

test("the key in use fails its own test: the reason only, for the state did change", async () => {
  const { doc } = await render({ state: "failed", reason: "the account is out of credits." });
  el(doc, ".ck-test").click();
  await wait();
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the account is out of credits.");
});

test("the services of the kind: the one of this window is marked, another one is picked by its name", async () => {
  const picked: string[] = [];
  const { doc } = await render(REFUSED, {
    pick: name => picked.push(name),
    services: [
      { name: "fixture", label: "Fixture CRM", loads: true, current: false },
      { name: "other", label: "Other <CRM>", loads: true, current: true },
      { name: "bare", label: "Bare", loads: false, current: false }
    ]
  });
  assert.equal(el(doc, '[data-ck-service="fixture"]').getAttribute("aria-pressed"), "true");
  assert.match(el(doc, '[data-ck-service="other"]').textContent, /Other <CRM>.*In use/);
  assert.equal(el(doc, '[data-ck-service="bare"]').hasAttribute("disabled"), true);
  assert.match(el(doc, '[data-ck-service="bare"]').textContent, /needs setting up on the server/);
  el(doc, '[data-ck-service="fixture"]').click();
  assert.deepEqual(picked, [], "the one shown is not opened again");
  el(doc, '[data-ck-service="other"]').click();
  assert.deepEqual(picked, ["other"]);
});

test("a service whose test passes is the one in use from then on, in a window that stays open too", async () => {
  const { doc } = await render(
    { state: "connected" },
    {
      services: [
        { name: "other", label: "Other CRM", loads: true, current: true },
        { name: "fixture", label: "Fixture CRM", loads: true, current: false }
      ]
    }
  );
  assert.match(el(doc, '[data-ck-service="other"]').textContent, /In use/);
  el(doc, ".ck-test").click();
  await wait();
  assert.doesNotMatch(el(doc, '[data-ck-service="other"]').textContent, /In use/);
  assert.match(el(doc, '[data-ck-service="fixture"]').textContent, /In use/);
});

test("on the sample in use there is nothing to connect: the window points at the services above, its button is gone", async () => {
  const sample = { name: "fixture", label: "Sample", loads: true, current: true, idle: true };
  const real = { name: "other", label: "Other", loads: true, current: false };
  const { doc } = await render(REFUSED, { state: { state: "connected" }, services: [sample, real] });
  assert.equal(doc.querySelector(".ck-test"), null);
  assert.match(el(doc, ".ck-card").textContent, /Pick a service above to connect your own\./);
  assert.equal(doc.querySelectorAll("[data-ck-service]").length, 1, "the sample is not one to pick");
  const alone = await render(REFUSED, { services: [sample, { ...real, loads: false }] });
  assert.ok(alone.doc.querySelector(".ck-test"), "with nothing else to pick the button stays");
});

test("a connector that says it needs a key and draws no box for it gets one from the kit, and the key goes with its test", async () => {
  const sampleWindow = path.join(ROOT, "server/connectors/fixtures/messaging/connect-window.js");
  const services = (needsKey: boolean) => [{ name: "fixture", label: "Mine", loads: true, current: true, needsKey }];
  const { doc, calls } = await render({ state: "connected" }, { services: services(true) }, sampleWindow);
  input(doc, ".ck-key").value = "invented-key-0003";
  el(doc, ".ck-test").click();
  await wait();
  assert.deepEqual(calls[0].body, { key: "invented-key-0003" });
  const none = await render(REFUSED, { services: services(false) }, sampleWindow);
  assert.equal(none.doc.querySelector(".ck-key"), null, "one that needs none is asked for none");
  const member = await render(REFUSED, { services: services(true), mayType: false }, sampleWindow);
  assert.equal(member.doc.querySelector(".ck-key"), null);
  const own = await render(REFUSED, { services: services(true) });
  assert.equal(own.doc.querySelectorAll(".ck-key").length, 1, "a window with its own box keeps that one only");
});

test("a service not in use yet fails with no key typed: nothing has changed either", async () => {
  const { doc } = await render(REFUSED, {
    services: [
      { name: "fixture", label: "Fixture CRM", loads: true, current: false },
      { name: "other", label: "Other", loads: true, current: true }
    ]
  });
  el(doc, ".ck-test").click();
  await wait();
  assert.match(el(doc, ".ck-state").textContent, /Nothing has changed\.$/);
});

test("Stop using it says first what it means, and acts on the second click only", async () => {
  let gone = 0;
  const { doc, done } = await render(REFUSED, {
    leave: {
      words: "You'll see invented people again.",
      go: async () => {
        gone++;
        return undefined;
      }
    }
  });
  assert.ok(!doc.body.textContent?.includes("invented people again"));
  el(doc, "[data-ck-leave]").click();
  assert.match(doc.body.textContent ?? "", /You'll see invented people again\./);
  assert.equal(gone, 0);
  el(doc, "[data-ck-stay]").click();
  assert.ok(!doc.body.textContent?.includes("invented people again"));
  el(doc, "[data-ck-leave]").click();
  el(doc, "[data-ck-leave-yes]").click();
  await wait();
  assert.equal(gone, 1);
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
  assert.deepEqual(done, [{ result: "closed" }]);
});

test("a service that cannot be left says why and the window stays", async () => {
  const { doc } = await render(REFUSED, { leave: { words: "w", go: async () => "It could not be stopped." } });
  el(doc, "[data-ck-leave]").click();
  el(doc, "[data-ck-leave-yes]").click();
  await wait();
  assert.match(el(doc, "[data-ck-veil]").textContent, /It could not be stopped\./);
});

test("two quick clicks ask once; a window closed during its test draws nothing more, and says so only when it did connect", async () => {
  let answer = (_: unknown) => {};
  const r = await render(new Promise(ok => (answer = ok)));
  el(r.doc, ".ck-test").click();
  el(r.doc, ".ck-test").click();
  el(r.doc, ".ck-close").click();
  assert.equal(r.calls.length, 1);
  answer({ state: "connected" });
  await wait();
  assert.equal(r.doc.querySelector("[data-ck-veil]"), null);
  assert.deepEqual(r.done, [{ result: "closed" }, { result: "connected" }], "the list behind must tell the truth");
  const f = await render(new Promise(ok => (answer = ok)));
  el(f.doc, ".ck-test").click();
  el(f.doc, ".ck-close").click();
  answer(REFUSED);
  await wait();
  assert.deepEqual(f.done, [{ result: "closed" }]);
});

test("a person who may not type a key sees no key box, no service list and no Stop using it; the reason is the page's own words", async () => {
  const { doc } = await render(
    { state: "failed", reason: "set APP_INVENTED first" },
    {
      mayType: false,
      say: (_message, fallback) => fallback,
      leave: { words: "w", go: async () => undefined },
      services: [
        { name: "fixture", label: "Fixture CRM", loads: true, current: true },
        { name: "other", label: "Other", loads: true, current: false }
      ]
    }
  );
  assert.equal(doc.querySelectorAll("input, [data-ck-service], [data-ck-leave]").length, 0);
  el(doc, ".ck-test").click();
  await wait();
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the test failed.");
});

test("a server that does not answer is said in words, and the button can be pressed again", async () => {
  const { doc } = await render(Promise.reject(new Error("invented network failure")));
  el(doc, ".ck-test").click();
  await wait();
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the server does not answer; try again in a moment.");
  assert.equal(el(doc, ".ck-test").textContent, "Try again");
});

test("a service that already failed opens on its reason", async () => {
  const { doc } = await render(REFUSED, { state: { state: "failed", reason: "the account is closed" } });
  assert.equal(el(doc, ".ck-state").textContent, "Not connected: the account is closed.");
});

test("the keyboard stays in the window: with no box the first service to pick has the focus, and Tab goes round", async () => {
  const sample = { name: "fixture", label: "Sample", loads: true, current: true, idle: true };
  const real = { name: "other", label: "Other", loads: true, current: false };
  const noBox = path.join(ROOT, "server/connectors/fixtures/messaging/connect-window.js");
  const { doc, dom } = await render(REFUSED, { state: { state: "connected" }, services: [sample, real] }, noBox);
  const at = () => doc.activeElement;
  assert.equal(at(), el(doc, '[data-ck-service="other"]'));
  const tab = (shiftKey = false) => {
    const e = new dom.window.KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
    (at() ?? doc.body).dispatchEvent(e);
    return e.defaultPrevented;
  };
  assert.equal(tab(), true, "from the last one");
  assert.equal(at(), el(doc, ".ck-close"), "back to the first");
  assert.equal(tab(true), true, "and the other way");
  assert.equal(at(), el(doc, '[data-ck-service="other"]'));
  el(doc, '[data-ck-service="other"]').blur();
  tab();
  assert.ok(el(doc, ".ck-card").contains(at()), "a focus that was lost comes back in the window");
});

test("a choice in a window: Tab stops at its select, and Enter on one of its answers tests nothing", async () => {
  const { doc, calls, dom } = await render(REFUSED);
  const answer = doc.createElement("input"),
    select = doc.createElement("select");
  answer.type = "radio";
  el(doc, ".ck-body").append(answer, select);
  const press = (from: HTMLElement, key: string) => {
    from.focus();
    const e = new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    from.dispatchEvent(e);
    return e.defaultPrevented;
  };
  press(answer, "Enter");
  await wait();
  assert.equal(calls.length, 0);
  assert.equal(press(select, "Tab"), true, "the last one of the window");
  assert.equal(doc.activeElement, el(doc, ".ck-close"));
});

test("Escape closes the window, Enter in a box connects, and the first box has the focus", async () => {
  const { doc, calls, done, dom } = await render(REFUSED);
  assert.equal(doc.activeElement, el(doc, ".ck-key"));
  const press = (key: string) =>
    el(doc, ".ck-key").dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true }));
  press("Enter");
  await wait();
  assert.equal(calls.length, 1);
  press("Escape");
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
  assert.deepEqual(done, [{ result: "closed" }]);
});

/** A window with several fields, as a connector writes it. */
const FIELDS = {
  default(kit: import("./contracts/_shapes.ts").WindowKit, ctx: import("./contracts/_shapes.ts").WindowCtx) {
    const frame = kit.frame({ title: "Connect invented", onClose: () => ctx.done({ result: "closed" }) });
    const fields = kit.fields([
      { name: "host", label: "Mail server", type: "text", placeholder: "smtp.example.com" },
      { name: "note", label: "Note", type: "text", optional: true },
      {
        name: "secret",
        label: "Password",
        type: "secret",
        help: { words: "In your account.", url: "https://example.com" }
      }
    ]);
    const line = kit.stateLine();
    const test = kit.testButton(async () => {
      const missing = fields.missing();
      if (missing) return line.set("missing", missing);
      const v = fields.values();
      const r = await ctx.call("test", { key: kit.pack([v.host, v.note, v.secret]) });
      line.set(r.state, r.reason);
    });
    frame.body.append(fields.el, test.el, line.el);
    return frame;
  }
};

test("several fields of a service set up on the server: untouched, what the server has is tested", async () => {
  const mine = { name: "fixture", label: "Mine", loads: true, current: true, keyed: true };
  const { doc, calls } = await render(REFUSED, { services: [mine] }, FIELDS);
  assert.match(el(doc, ".ck-last4").textContent, /Set up already/);
  el(doc, ".ck-test").click();
  await wait();
  assert.equal(calls.length, 1);
  input(doc, '[data-ck-field="secret"]').value = "x";
  el(doc, ".ck-test").click();
  await wait();
  assert.equal(calls.length, 1, "half filled is not sent");
  assert.equal(el(doc, ".ck-state").textContent, "Type the mail server, such as smtp.example.com.");
});

test("several fields: the first empty one is named and nothing is sent; then each value is packed on its own", async () => {
  const { doc, calls } = await render(REFUSED, {}, FIELDS);
  assert.equal(input(doc, '[data-ck-field="secret"]').type, "password");
  assert.equal(el(doc, "details a").getAttribute("href"), "https://example.com");
  assert.match(el(doc, "details").textContent, /Where do I find this\?.*In your account\./s);
  el(doc, ".ck-test").click();
  await wait();
  assert.equal(el(doc, ".ck-state").textContent, "Type the mail server, such as smtp.example.com.");
  assert.equal(calls.length, 0);
  input(doc, '[data-ck-field="host"]').value = " smtp.example.com ";
  input(doc, '[data-ck-field="secret"]').value = "a|b %é c";
  el(doc, ".ck-test").click();
  await wait();
  assert.deepEqual(calls[0].body, { key: "smtp.example.com||a%7Cb%20%25%C3%A9%20c" });
});

test("what a use of the service costs is said in the window, as the connector writes it", async () => {
  const { doc } = await render(
    { state: "connected" },
    {},
    {
      default(kit: import("./contracts/_shapes.ts").WindowKit, ctx: import("./contracts/_shapes.ts").WindowCtx) {
        const frame = kit.frame({ title: "Connect invented", onClose: () => ctx.done({ result: "closed" }) });
        frame.body.append(kit.cost("Each <b>costs</b> 1 credit.").el);
        return frame;
      }
    }
  );
  assert.equal(el(doc, "p.ck-cost").textContent, "Each <b>costs</b> 1 credit.");
});

test("an off service in use still says what it does", async () => {
  const off = { name: "off", label: "Off", loads: true, current: true, idle: true };
  const real = { name: "smtp", label: "Your mail server", loads: true, current: false };
  const { doc } = await render(
    {},
    { name: "off", kind: "email", services: [off, real] },
    path.join(ROOT, "connectors/email/off/connect-window.js")
  );
  assert.match(el(doc, ".ck-card").textContent, /The app sends no email\./);
});

test("the list holds the services to choose from: no sample, no off, and no list for one alone", async () => {
  const off = { name: "off", label: "Off", loads: true, current: false, idle: true };
  const real = { name: "fixture", label: "The only one", loads: true, current: true };
  const one = await render({}, { services: [off, real] });
  assert.equal(one.doc.querySelectorAll("[data-ck-service]").length, 0);
  const two = await render({}, { services: [off, real, { ...real, name: "second", current: false }] });
  assert.equal(two.doc.querySelectorAll("[data-ck-service]").length, 2);
});

test("each service of the list shows its logo, or its first letter", async () => {
  const one = { name: "fixture", label: "Mine", loads: true, current: true };
  const logo = { box: "0 0 9 9", paths: [["#123456", "M0 0h9"]] };
  const { doc } = await render(
    {},
    {
      services: [
        { ...one, logo },
        { ...one, name: "second", label: "Second" }
      ]
    }
  );
  assert.equal(doc.querySelector('[data-ck-service="fixture"] path')?.getAttribute("fill"), "#123456");
  assert.equal(el(doc, '[data-ck-service="second"] .ck-letter').textContent, "S");
  assert.equal(el(doc, '[data-ck-service="second"] .ck-letter').getAttribute("aria-hidden"), "true");
});
