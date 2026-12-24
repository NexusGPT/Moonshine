/* The window of a connector, opened from its row (public/app/ui/connector-window.ts), with the real kit and windows.
   Invented data only. Run: node --test public/app/ui/connector-window.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { openConnector, windowKit, type WindowDeps } from "./connector-window.ts";
import type { Card } from "./connector-row.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const option = (name: string, idle = false) => ({ name, label: `The ${name}`, loads: true, idle });
const CRMS = { current: "folio", file: "folio", options: [option("sample", true), option("folio"), option("hubspot")] };
const CARD: Card = { kind: "crm", name: "folio", state: "connected", source: "typed", last4: "7f3a", can: ["test"] };
const settle = () => new Promise(ok => setTimeout(ok, 30));

async function opened(
  card: Partial<Card> = {},
  more: Partial<WindowDeps> = {},
  answer: object = { state: "connected" }
) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const doc = dom.window.document;
  const posts: { url: string; body: string }[] = [];
  dom.window.fetch = async (url, init) => {
    posts.push({ url: String(url), body: String(init?.body) });
    return Response.json(answer);
  };
  for (const file of ["connect-kit.js", "connect-kit-answers.js"])
    dom.window.eval(readFileSync(path.join(ROOT, "public/app/_kit", file), "utf8"));
  const answers: object[] = [];
  const before = globalThis.document;
  globalThis.document = doc; /* a few windows write a paragraph with the page's own document */
  await openConnector(
    { ...CARD, ...card },
    {
      kit: async () => dom.window.ConnectKit,
      load: (kind, name) => import(pathToFileURL(path.join(ROOT, "connectors", kind, name, "connect-window.js")).href),
      brand: {},
      admin: true,
      choices: CRMS,
      leave: { words: "You'll see invented clients and contacts again.", go: async () => undefined },
      say: (m, fallback) => String(m || fallback),
      answered: a => answers.push(a),
      ...more
    }
  );
  return {
    doc,
    posts,
    answers,
    restore: () => {
      globalThis.document = before;
    },
    press: async (sel: string) => {
      const b = doc.querySelector(sel);
      assert.ok(b instanceof dom.window.HTMLElement, `${sel} is on the page`);
      b.click();
      await settle();
    },
    type: (text: string) => {
      const box = doc.querySelector(".ck-key");
      assert.ok(box instanceof dom.window.HTMLInputElement);
      box.value = text;
    },
    veils: () => doc.querySelectorAll("[data-ck-veil]").length,
    title: () => doc.querySelector(".ck-card h3")?.textContent
  };
}

test("the window opens on the service in use, with the others beside it; connected closes it and tells the page", async () => {
  const w = await opened();
  try {
    assert.equal(w.title(), "Connect Folio");
    assert.equal(w.doc.querySelectorAll("[data-ck-service]").length, 2, "the sample is not one to pick");
    w.type("invented-key-0001");
    await w.press(".ck-test");
    assert.deepEqual(w.posts, [
      { url: "/api/v3/connections/crm/folio/test", body: JSON.stringify({ key: "invented-key-0001" }) }
    ]);
    assert.equal(w.veils(), 0);
    assert.deepEqual(w.answers, [{ result: "connected", changed: false }]);
  } finally {
    w.restore();
  }
});

test("picking another service opens its window in place of this one, and says the service changed once it connects", async () => {
  const w = await opened();
  try {
    await w.press('[data-ck-service="hubspot"]');
    assert.equal(w.veils(), 1, "one window at a time");
    assert.equal(w.title(), "Connect HubSpot");
    assert.doesNotMatch(w.doc.body.textContent ?? "", /7f3a/, "the kept key is the other service's");
    assert.equal(w.doc.querySelectorAll("[data-ck-leave]").length, 0, "there is nothing to stop using here");
    assert.deepEqual(w.answers, [], "looking at another service changes nothing");
    w.type("invented-key-0002");
    await w.press(".ck-test");
    assert.equal(w.posts[0].url, "/api/v3/connections/crm/hubspot/test");
    assert.deepEqual(w.answers, [{ result: "connected", changed: true }]);
  } finally {
    w.restore();
  }
});

test("a service connected in a window that stays open is the one in use, whatever is opened or closed next", async () => {
  const w = await opened(
    { kind: "messaging", name: "dry-run", source: null, last4: null },
    {
      leave: null,
      choices: {
        current: "dry-run",
        file: "dry-run",
        options: [option("dry-run", true), option("unipile"), option("prism")]
      }
    }
  );
  try {
    if (w.title() !== "Connect Unipile") await w.press('[data-ck-service="unipile"]');
    for (const [name, text] of [
      ["address", "api1.invented.test:13111"],
      ["key", "invented"]
    ]) {
      const box = w.doc.querySelector(`[data-ck-field=${name}]`);
      assert.ok(box && "value" in box);
      box.value = text;
    }
    await w.press(".ck-test");
    assert.equal(w.veils(), 1, "it waits for the sign-in");
    await w.press('[data-ck-service="prism"]');
    assert.deepEqual(w.answers, [{ result: "connected", changed: true }]);
    const used = [...w.doc.querySelectorAll("[data-ck-service]")].filter(b => /In use/.test(b.textContent ?? ""));
    assert.deepEqual(
      used.map(b => b.getAttribute("data-ck-service")),
      ["unipile"]
    );
  } finally {
    w.restore();
  }
});

test("a failure stays in the window, with its reason", async () => {
  const w = await opened({}, {}, { state: "failed", reason: "the key was refused" });
  try {
    w.type("invented-wrong-key");
    await w.press(".ck-test");
    assert.equal(w.veils(), 1);
    assert.match(w.doc.querySelector(".ck-state")?.textContent ?? "", /the key was refused\. Nothing has changed\./);
    await w.press(".ck-close");
    assert.equal(w.veils(), 0);
    assert.deepEqual(w.answers.at(-1), { result: "closed", changed: false }, "the row is read again on closing");
  } finally {
    w.restore();
  }
});

test("one window at a time: a second press while it is on its way, or on screen, opens nothing more", async () => {
  let kits = 0;
  const w = await opened(
    {},
    {
      load: async (kind, name) => {
        await settle();
        return import(pathToFileURL(path.join(ROOT, "connectors", kind, name, "connect-window.js")).href);
      }
    }
  );
  const again = () =>
    openConnector(CARD, {
      kit: async () => {
        kits++;
        throw new Error("a second window was asked for");
      },
      load: async () => ({}),
      brand: {},
      admin: true,
      choices: null,
      leave: null,
      say: String,
      answered() {}
    });
  try {
    assert.equal(w.doc.querySelectorAll("[data-ck-veil]").length, 1);
    await again();
    assert.equal(kits, 0, "on screen");
    await w.press(".ck-close");
    let ready = () => {};
    const slow = openConnector(CARD, {
      kit: () =>
        new Promise((_, no) => {
          ready = () => no(new Error("closed by the test"));
        }),
      load: async () => ({}),
      brand: {},
      admin: true,
      choices: null,
      leave: null,
      say: String,
      answered() {}
    });
    await again();
    assert.equal(kits, 0, "on its way");
    ready();
    await assert.rejects(slow);
    await assert.rejects(again(), /second window/, "after a window that did not open, the next press works");
  } finally {
    w.restore();
  }
});

test("the kit is its two files, asked for in their order; one that did not load is asked for again at the next press", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://127.0.0.1/app/ui/index.html" });
  const was = { document: globalThis.document, window: globalThis.window };
  Object.assign(globalThis, { document: dom.window.document, window: dom.window });
  const scripts = () => [...dom.window.document.querySelectorAll("script")];
  try {
    const first = windowKit();
    assert.deepEqual(
      scripts().map(s => [s.getAttribute("src"), s.async]),
      ["connect-kit.js", "connect-kit-answers.js"].map(f => [`../_kit/${f}`, false])
    );
    Object.assign(dom.window, { ConnectKit: { open: () => ({}) } });
    scripts()[0].dispatchEvent(new dom.window.Event("load"));
    scripts()[1].dispatchEvent(new dom.window.Event("error"));
    await assert.rejects(first, /did not load/, "half a kit is no kit");
    const second = windowKit();
    assert.equal(scripts().length, 4, "asked again");
    const kit = { open: () => ({}), answers: () => ({}) };
    Object.assign(dom.window, { ConnectKit: kit });
    for (const s of scripts().slice(2)) s.dispatchEvent(new dom.window.Event("load"));
    assert.equal(await second, kit);
  } finally {
    Object.assign(globalThis, was);
  }
});

test("the email window asks for no key of its own, before and after it is connected", async () => {
  const smtp = { ...option("smtp"), needsKey: true };
  for (const card of [
    { state: "not connected", last4: null },
    { state: "connected", last4: "····", account: "noor@example.com" }
  ]) {
    const w = await opened(
      { kind: "email", name: "smtp", ...card },
      { choices: { current: "smtp", file: "off", options: [option("off", true), smtp] } }
    );
    try {
      assert.equal(w.doc.querySelector(".ck-key"), null, card.state);
    } finally {
      w.restore();
    }
  }
});

test("on the sample or an off service, the only real one opens at once", async () => {
  const mail = { current: "off", file: "off", options: [option("off", true), option("smtp")] };
  const w = await opened(
    { kind: "email", name: "off", state: "switched off", last4: null },
    { choices: mail, leave: null }
  );
  try {
    assert.ok(w.doc.querySelector("[data-ck-pick]"), "the email window asks its question");
    assert.equal(w.doc.querySelector("[data-ck-service]"), null, "one service is no choice");
  } finally {
    w.restore();
  }
  const several = { ...CRMS, current: "sample", file: "sample" };
  const s = await opened({ name: "sample", last4: null }, { choices: several, leave: null });
  try {
    assert.equal(
      s.doc.querySelectorAll('[data-ck-service][aria-pressed="false"]').length,
      2,
      "several: the person picks"
    );
  } finally {
    s.restore();
  }
});

test("a member sees no box, no service and no way to switch it off", async () => {
  const w = await opened({ state: "failed" }, { admin: false, choices: null, leave: null });
  try {
    assert.equal(w.doc.querySelectorAll("input, [data-ck-service], [data-ck-leave]").length, 0);
    assert.equal(w.doc.querySelectorAll(".ck-test").length, 1);
  } finally {
    w.restore();
  }
});
