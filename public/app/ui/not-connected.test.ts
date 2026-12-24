/* What a screen says in the place of a result when a part of the app is not connected (public/app/ui/not-connected.ts): its words,
   then a press, with the real store, the real window kit and an invented service. Invented data only.
   Run: node --test public/app/ui/not-connected.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import { untypedText, withImports } from "../../../scripts/lib/module-as-script.ts";
import { saidHtml } from "../../../scripts/lib/said-html.ts";
import { held, mountNotConnected, nothingConnected, notReady, type PartState, partState } from "./not-connected.ts";
import { readAnew } from "./read-ahead.ts";
import { APPBOOT, start as startStore, startAddresses } from "./store.ts";
import { start as startWords } from "./words.ts";

const none = { state: "none", label: "Invented", admin: true } satisfies PartState;
const PARTS: [kind: string, title: string, button: string][] = [
  ["crm", "No CRM connected", "Connect CRM"],
  ["people-search", "No people search connected", "Connect people search"],
  ["messaging", "No messaging connected", "Connect messaging"],
  ["ai-steps", "No AI connected", "Connect AI"]
];

test("each part: its title and one Connect named after it, and no second sentence", () => {
  for (const [kind, words, name] of PARTS) {
    const { icon, ...said } = nothingConnected(kind, { state: none }) ?? { icon: "" };
    assert.deepEqual(said, { kind, words, act: { says: "Connect", name, connect: kind } });
    assert.ok(icon);
  }
});

test("a service picked without its key is named, without what it does, with the same button", () => {
  const waiting = { state: "waiting", label: "Folio: clients and people", admin: true } satisfies PartState;
  const said = nothingConnected("crm", { state: waiting });
  assert.equal(said?.words, "Folio is waiting for its key");
  assert.equal(said?.act?.name, "Connect CRM");
});

test("someone who is not the administrator reads who connects it, and gets no button, not even a disabled one", () => {
  const member = { ...none, admin: false };
  const words = (state: PartState) => nothingConnected("crm", { state });
  assert.equal(words(member)?.words, "No CRM connected. An administrator connects it.");
  assert.equal(
    words({ ...member, state: "waiting" })?.words,
    "Invented is waiting for its key. An administrator connects it."
  );
  assert.equal(words(member)?.act, undefined);
});

test("nothing is said for a part that is ready, not known yet, or not one of the four", () => {
  assert.equal(nothingConnected("crm", { state: { ...none, state: "ready" } }), null);
  assert.equal(nothingConnected("crm", { state: null }), null);
  assert.equal(nothingConnected("crm"), null, "the start answer is not there");
  assert.equal(nothingConnected("email", { state: none }), null);
  assert.equal(partState("crm"), null);
  assert.equal(notReady("crm"), false, "not known is not the same as not connected");
  assert.deepEqual(held("crm"), {}, "and no button waits for it");
});

test("messaging's button may name the network", () => {
  assert.equal(
    nothingConnected("messaging", { state: none, network: "Harbour" })?.act?.name,
    "Connect Harbour messages"
  );
});

/* ---- a press ---- */
/* the window of every service here: one button, no box */
const WINDOW = `data:text/javascript,${encodeURIComponent(`export default (kit, ctx) => {
  const f = kit.frame({ title: "Invented", brand: ctx.brand, onClose: () => ctx.done({ result: "closed" }) });
  f.body.append(kit.action("Connect it", () => ctx.done({ result: "connected" }), true).el);
  return f;
};`)}`;
registerHooks({
  resolve: (name, context, next) =>
    name.startsWith("/connectors/") ? { url: WINDOW, shortCircuit: true } : next(name, context)
});
const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../_kit");
const settle = () => new Promise(ok => setTimeout(ok, 50));

/** A list with nothing in it, drawn as a screen draws it: the part while there is one, then what the list holds. */
async function list(rows: string) {
  const dom = new JSDOM(
    `<!doctype html><body><nav><a href="#">Home</a></nav><div id="view"></div><textarea></textarea></body>`,
    { runScripts: "outside-only", url: "http://localhost/" }
  );
  const { document } = dom.window;
  const at = { connected: false, redraws: 0, cards: 0 };
  const app = () => ({
    connectors: { crm: { name: "folio", label: "Folio", state: at.connected ? "ready" : "none" } },
    skipped: [],
    admin: true
  });
  const [START] = (() => {
    Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true, writable: true });
    return startAddresses();
  })();
  const answers: { [address: string]: () => object } = {
    [START]: () => ({
      status: 200,
      docs: {},
      at: {},
      crm: { status: 200, body: {} },
      signin: { status: 200, body: {} },
      app: app()
    }),
    "/api/v3/connections": () => {
      at.cards++;
      return {
        cards: [{ kind: "crm", name: "folio", state: "not connected", source: null, last4: null, can: [] }],
        me: { admin: true }
      };
    },
    "/api/v3/connections/choices": () => ({ kinds: {} }),
    "/api/v3/boot/app": app,
    "/api/v3/setup": () => ({ admin: true, sample: false })
  };
  const put = {
    window: dom.window,
    document,
    CustomEvent: dom.window.CustomEvent,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    sessionStorage: dom.window.sessionStorage,
    localStorage: dom.window.localStorage,
    fetch: async (url: string, init?: { method?: string }) => {
      if (init?.method === "PUT") return Response.json({ ok: true });
      return answers[url] ? Response.json(answers[url]()) : new Response("", { status: 404 });
    }
  };
  for (const [name, value] of Object.entries(put))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  for (const file of ["connect-kit.js", "connect-kit-answers.js"])
    dom.window.eval(readFileSync(path.join(KIT, file), "utf8"));
  await readAnew(START);
  startStore();
  startWords();
  const view = document.querySelector("#view");
  assert.ok(view);
  const draw = () => {
    view.innerHTML = `<h1>People</h1><div class="body">${saidHtml(nothingConnected("crm")) || rows}</div>`;
  };
  draw();
  const page = {
    redraw: () => {
      at.redraws++;
      draw();
    },
    say: (m: unknown, fallback: string) => String(m || fallback)
  };
  mountNotConnected(page);
  mountNotConnected(page);
  const connect = () => document.querySelector<HTMLButtonElement>("[data-nc-connect]");
  return {
    document,
    at,
    connect,
    windows: () => document.querySelectorAll("[data-ck-veil]").length,
    press: async () => {
      connect()?.click();
      connect()?.click();
      await settle();
    },
    connectIt: async () => {
      const b = [...document.querySelectorAll("button")].find(x => x.textContent === "Connect it");
      assert.ok(b, "the window is there");
      at.connected = true;
      b.click();
      await settle();
    }
  };
}

test("a press opens the window once; after a success the page is drawn again without the part, and the focus is on what took its place", async () => {
  const h = await list(`<a href="#ines" id="first">Ines Vandaal</a><a href="#noor">Noor Example</a>`);
  assert.deepEqual(partState("crm"), { state: "none", label: "Folio", admin: true });
  assert.equal(notReady("crm"), true);
  const waits = document.querySelector(`#${held("crm")["aria-describedby"]}`);
  assert.equal(waits?.textContent, "No CRM connected", "a button that waits is described by the line");
  await h.press();
  assert.deepEqual([h.windows(), h.at.cards, h.at.redraws], [1, 1, 0]);
  await h.connectIt();
  assert.deepEqual([h.windows(), h.at.redraws, h.connect()], [0, 1, null]);
  assert.equal(partState("crm")?.state, "ready", "the state is read at each call");
  assert.equal(notReady("crm"), false);
  assert.equal(APPBOOT?.app?.admin, true, "who may connect is kept");
  assert.equal(h.document.activeElement?.id, "first");
});

test("what took its place holds nothing to press: the place itself has the focus, not the top of the page", async () => {
  const h = await list(`<p id="empty">No one here yet</p>`);
  await h.press();
  await h.connectIt();
  assert.equal(h.document.activeElement?.id, "empty");
});

test("closed with nothing connected: the part stays, with the focus on its button; a second press opens the window again", async () => {
  const h = await list("");
  await h.press();
  h.document.querySelector<HTMLButtonElement>(".ck-close")?.click();
  await settle();
  assert.deepEqual([h.windows(), h.at.redraws], [0, 0]);
  assert.equal(h.document.activeElement, h.connect());
  await h.press();
  assert.equal(h.windows(), 1);
});

test("Escape in a connect window closes the window alone: the screen behind it keeps its open conversation", () => {
  const shell = untypedText(new URL("./shell.ts", import.meta.url));
  const from = shell.indexOf("document.addEventListener(", shell.indexOf("The kit keeps Escape for its own layers"));
  const listener = shell.slice(from, shell.indexOf("/* A text cut with an ellipsis", from));
  const { window } = new JSDOM(`<!doctype html><body><div id="view"><div class="scr v-o01-inbox"></div></div></body>`);
  const { document, Element, HTMLElement, KeyboardEvent } = window;
  let closed = 0;
  const SC = { "o01-inbox": { esc: () => ++closed > 0 } };
  vm.runInContext(
    withImports(shell, `(() => { const SC = window.SC, K = {}; ${listener} })();`),
    vm.createContext({ window: { SC }, document, Element, HTMLElement })
  );
  const pressEscape = () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  let reached = 0;
  document.addEventListener("keydown", () => reached++);
  const veil = document.createElement("div");
  veil.dataset.ckVeil = "";
  document.body.append(veil);
  pressEscape();
  assert.deepEqual([closed, reached], [0, 1], "the window hears it, the screen does not");
  veil.remove();
  pressEscape();
  assert.deepEqual([closed, reached], [1, 1], "with no window the screen closes its own layer, as before");
});
