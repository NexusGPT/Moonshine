/* Connecting a part over a screen that is not Connections (public/app/ui/connect-part.ts): the real store, the real window kit and
   an invented service. What the person typed on the screen behind stays. Run: node --test public/app/ui/connect-part.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { type AfterConnect, connectPart } from "./connect-part.ts";
import { answerOf, readAhead, readAnew } from "./read-ahead.ts";
import { APPBOOT, start as startStore, startAddresses } from "./store.ts";
import { typing } from "./typing.ts";
import { APPSERVICE, start as startWords } from "./words.ts";

/* the window of every service here: two buttons, no box; it keeps what it was told of the last test */
const WINDOW = `data:text/javascript,${encodeURIComponent(`export default (kit, ctx) => {
  const f = kit.frame({ title: "Invented", brand: ctx.brand, onClose: () => ctx.done({ result: "closed" }) });
  f.body.dataset.told = [ctx.state?.state, ctx.state?.code, ...(ctx.state?.missing ?? [])].join(" ");
  f.body.append(
    kit.action("Connect it", () => ctx.done({ result: "connected" }), true).el,
    kit.action("Copy now", () => ctx.done({ result: "connected", next: "copy" })).el,
    kit.action("Copy, told", () => ctx.done({ result: "connected", next: "copy", told: true })).el
  );
  return f;
};`)}`;
registerHooks({
  resolve: (name, context, next) =>
    name.startsWith("/connectors/") ? { url: WINDOW, shortCircuit: true } : next(name, context)
});
const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../_kit");
const settle = () => new Promise(ok => setTimeout(ok, 50));

const boot = (kind: string, sample: boolean) => ({
  connectors: {
    [kind]: { name: sample ? "sample" : "folio", label: "Folio: invented", ...(sample ? { sample } : {}) }
  },
  crm: { views: [] },
  messaging: { channels: sample ? [] : [{ id: "network", label: "Harbour" }], live: !sample },
  search: { defaultPlace: "" }
});
/** Home, with a box; a service of invented data behind the part, and one real service to connect in its place. */
async function home(
  kind: string,
  {
    typed = "",
    agency = true,
    cards = 200,
    copy = "",
    missing
  }: { typed?: string; agency?: boolean; cards?: number; copy?: string; missing?: readonly string[] } = {}
) {
  const dom = new JSDOM(
    `<!doctype html><body><div class="scr v-o01-home"><textarea></textarea><button id="go">Connect</button></div></body>`,
    { runScripts: "outside-only", url: "http://localhost/" }
  );
  const { document } = dom.window;
  let connected = false;
  /* with a state of the copy, the real service is in use already */
  const name = copy ? "folio" : "sample";
  const asked: string[] = [],
    sent: string[] = [],
    said: string[] = [];
  const at = { reloads: 0, redraws: 0 };
  const answers: { [address: string]: () => object } = {
    [startAddress()]: () => ({
      status: 200,
      docs: {},
      at: {},
      crm: { status: 200, body: {} },
      signin: { status: 200, body: {} },
      app: { ...boot(kind, true), brand: { name: "The app" } }
    }),
    "/api/v3/connections": () => ({
      cards: [{ kind, name, state: "connected", sample: !copy, source: null, last4: null, can: [] }],
      me: { admin: true }
    }),
    "/api/v3/connections/choices": () => ({
      kinds: {
        [kind]: {
          current: name,
          file: name,
          options: [
            { name: "sample", label: "Invented", loads: true, idle: true },
            { name: "folio", label: "Folio", loads: true, idle: false }
          ]
        }
      }
    }),
    "/api/v3/boot/app": () => boot(kind, !connected),
    ...(copy ? { "/api/v3/crm-sync": () => ({ available: true, copy: { state: copy, people: 3, missing } }) } : {}),
    "/api/v3/setup": () => ({ admin: true, sample: agency }),
    "/api/screens/connect-signin?a=li": () => ({ data: { state: "not connected", ready: true, product: "Harbour" } })
  };
  const put = {
    window: dom.window,
    document,
    CustomEvent: dom.window.CustomEvent,
    sessionStorage: dom.window.sessionStorage,
    localStorage: dom.window.localStorage,
    location: { search: "", reload: () => at.reloads++ },
    fetch: async (url: string, init?: { method?: string; body?: string }) => {
      asked.push(url);
      if (init?.method === "POST") sent.push(String(init.body));
      if (init?.method === "PUT") return Response.json({ ok: true }); /* the person's own documents are saved */
      if (url === "/api/v3/connections" && cards !== 200) return new Response("", { status: cards });
      return answers[url] ? Response.json(answers[url]()) : new Response("", { status: 404 });
    }
  };
  const before = new Map(Object.keys(put).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [name, value] of Object.entries(put))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  for (const file of ["connect-kit.js", "connect-kit-answers.js"])
    dom.window.eval(readFileSync(path.join(KIT, file), "utf8"));
  await readAnew(startAddress());
  startStore();
  startWords();
  const box = document.querySelector("textarea");
  assert.ok(box);
  box.value = typed;
  asked.length = 0;
  document.addEventListener("app:connected", e => said.push(`told ${"detail" in e ? e.detail : ""}`));
  const open = (answered?: (a: AfterConnect) => void | Promise<void>) =>
    connectPart(kind, {
      redraw: () => at.redraws++,
      say: (m, fallback) => String(m || fallback),
      opener: document.querySelector<HTMLButtonElement>("#go"),
      answered
    });
  return {
    document,
    asked,
    sent,
    said,
    at,
    box,
    open,
    press: async (text: string) => {
      const b = [...document.querySelectorAll("button")].find(x => x.textContent === text);
      assert.ok(b, `${text} is there`);
      connected ||= text !== "Close";
      b.click();
      await settle();
    },
    told: () => document.querySelector<HTMLElement>("[data-told]")?.dataset.told,
    windowText: () => document.querySelector("[data-ck-veil]")?.textContent ?? "",
    restore: () => {
      for (const [name, was] of before)
        if (was) Object.defineProperty(globalThis, name, was);
        else Reflect.deleteProperty(globalThis, name);
    }
  };
}
function startAddress() {
  const was = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true, writable: true });
  const [address] = startAddresses();
  if (was) Object.defineProperty(globalThis, "location", was);
  return address;
}

test("a CRM connected while a box holds text: no reload, the text stays, and the names and the state are the new ones", async () => {
  const h = await home("crm", { typed: "A note about Noor Example" });
  try {
    await h.open(a => void h.said.push(JSON.stringify(a)));
    await h.press("Copy now");
    assert.deepEqual(h.said, ['{"result":"connected","changed":true,"copy":true}', "told crm"]);
    assert.deepEqual([h.at.reloads, h.at.redraws], [0, 1]);
    assert.equal(h.box.value, "A note about Noor Example");
    assert.deepEqual(APPBOOT?.app?.connectors?.crm, { name: "folio", label: "Folio: invented" });
    assert.equal(APPBOOT?.app?.brand?.name, "The app", "what no service changes is kept");
    assert.match(answerOf("/api/v3/setup").responseText, /"admin":true/, "Get set up reads the new answer");
    assert.equal(h.windowText(), "");
  } finally {
    h.restore();
  }
});

test("the sample agency's CRM is replaced and no box holds text: the page is read again, after the copy was started", async () => {
  const h = await home("crm");
  try {
    await h.open(() => void h.said.push(`answered, ${h.at.reloads} reloads`));
    await h.press("Copy now");
    assert.deepEqual(h.said.slice(0, 1), ["answered, 0 reloads"]);
    assert.deepEqual([h.at.reloads, h.at.redraws], [1, 0]);
  } finally {
    h.restore();
  }
});

test("with own data, or for another part, the page is only drawn again", async () => {
  for (const [kind, agency] of [
    ["crm", false],
    ["people-search", true]
  ] satisfies [string, boolean][]) {
    const h = await home(kind, { agency });
    try {
      await h.open();
      await h.press("Connect it");
      assert.deepEqual([h.at.reloads, h.at.redraws], [0, 1], kind);
    } finally {
      h.restore();
    }
  }
});

test("Copy now, pressed over a screen that hands over nothing to do after: the copy is started, once", async () => {
  for (const [answered, starts] of [
    [undefined, 1],
    [() => {}, 0]
  ] satisfies [(() => void) | undefined, number][]) {
    const h = await home("crm", { agency: false });
    try {
      await h.open(answered);
      await h.press("Copy now");
      assert.equal(h.asked.filter(a => a === "/api/v3/crm-sync/start").length, starts);
      assert.equal(h.at.redraws, 1);
    } finally {
      h.restore();
    }
  }
});

test("the copy is the first one only when the window said that the sample leaves", async () => {
  for (const [button, kind] of [
    ["Copy now", "manual"],
    ["Copy, told", "first"]
  ]) {
    const h = await home("crm", { agency: false });
    try {
      await h.open();
      await h.press(button);
      assert.deepEqual(h.sent, [JSON.stringify({ kind })]);
    } finally {
      h.restore();
    }
  }
});

test("messaging: the person's own sign-in is offered over the screen they are on, under the service's new name", async () => {
  const h = await home("messaging");
  try {
    assert.equal(APPSERVICE.live, false);
    await h.open();
    await h.press("Connect it");
    assert.match(h.windowText(), /Folio is connected for your team/);
    assert.match(h.windowText(), /sign in to your own Harbour account/);
    assert.equal(APPSERVICE.live, true, "a sequence no longer says that its messages are only written down");
  } finally {
    h.restore();
  }
});

test("a key refused during the copy: the window over any screen marks it, though its last test passed", async () => {
  for (const [copy, told, missing] of [
    ["refused", "failed refused"],
    ["refused", "failed refused deals.read", ["deals.read"]],
    ["whole", "connected "]
  ] as const) {
    const h = await home("crm", { copy, missing });
    try {
      await h.open();
      assert.equal(h.told(), told, copy);
    } finally {
      h.restore();
    }
  }
});

test("closed with nothing connected, or a window that cannot open: nothing is read again, and the page is told", async () => {
  const h = await home("crm");
  try {
    await h.open(a => void h.said.push(a.result));
    h.document.querySelector<HTMLButtonElement>(".ck-close")?.click();
    await settle();
    assert.deepEqual([h.said, h.asked.includes("/api/v3/boot/app"), h.at.redraws], [["closed"], false, 0]);
    assert.equal(h.document.activeElement?.id, "go", "the button that opened it has the focus");
  } finally {
    h.restore();
  }
  const none = await home("crm", { cards: 500 });
  try {
    await none.open(a => void none.said.push(a.result));
    assert.deepEqual([none.said, none.windowText()], [["unopened"], ""]);
  } finally {
    none.restore();
  }
});

test("typing: only a box a person writes in, and only with something in it", () => {
  const holds = (html: string) => typing(new JSDOM(`<!doctype html><body>${html}</body>`).window.document);
  for (const html of [
    `<textarea>a</textarea>`,
    `<input value="a">`,
    `<input type="search" value="a">`,
    `<div contenteditable="true">a</div>`
  ])
    assert.equal(holds(html), true, html);
  for (const html of [
    `<textarea>  </textarea>`,
    `<input>`,
    `<input type="checkbox" value="a" checked>`,
    `<input type="hidden" value="a">`,
    `<select><option selected>a</option></select>`,
    `<p>a</p>`
  ])
    assert.equal(holds(html), false, html);
});

test("an address read again that does not answer leaves the answer there was", async () => {
  const fetchNow = globalThis.fetch;
  let answer = () => Response.json({ n: 1 });
  globalThis.fetch = async () => answer();
  try {
    await readAhead("/invented");
    answer = () => new Response("", { status: 503 });
    assert.equal((await readAnew("/invented")).status, 503);
    assert.equal(answerOf("/invented").responseText, '{"n":1}');
    answer = () => Response.json({ n: 2 });
    await readAnew("/invented");
    assert.equal(answerOf("/invented").responseText, '{"n":2}');
  } finally {
    globalThis.fetch = fetchNow;
  }
});
