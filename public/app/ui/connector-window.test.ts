/* The window of a connector, opened from its row (public/app/ui/connector-window.ts), with the real kit and windows.
   Invented data only. Run: node --test public/app/ui/connector-window.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import type { Mount, WindowCtx } from "../../../server/connectors/contracts/_shapes.ts";
import { openConnector, windowKit, type WindowDeps } from "./connector-window.ts";
import type { Option } from "./connector-pick.ts";
import type { Card } from "./connector-row.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const option = (name: string, idle = false, more: Partial<Option> = {}) => ({
  name,
  label: `The ${name}`,
  loads: true,
  idle,
  ...more
});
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
    assert.deepEqual(w.answers, [{ result: "connected", changed: false, copy: false }]);
  } finally {
    w.restore();
  }
});

test("picking another service opens its window in place of this one, and says the service changed once it connects", async () => {
  const w = await opened();
  try {
    await w.press('[data-ck-service="hubspot"]');
    assert.equal(w.veils(), 1, "one window at a time");
    assert.equal(w.title(), "Connect your CRM");
    assert.equal(
      w.doc.querySelector("[data-ck-service][aria-pressed=true]")?.getAttribute("data-ck-service"),
      "hubspot"
    );
    assert.doesNotMatch(w.doc.body.textContent ?? "", /7f3a/, "the kept key is the other service's");
    assert.equal(w.doc.querySelectorAll("[data-ck-leave]").length, 0, "there is nothing to stop using here");
    assert.deepEqual(w.answers, [], "looking at another service changes nothing");
    w.type("invented-key-0002");
    await w.press(".ck-test");
    assert.equal(w.posts[0].url, "/api/v3/connections/crm/hubspot/test");
    assert.equal(w.veils(), 1, "it stays open on the account it reached");
    await w.press(".ck-close");
    assert.deepEqual(w.answers, [{ result: "connected", changed: true, copy: false }]);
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
    assert.deepEqual(w.answers, [{ result: "connected", changed: true, copy: false }]);
    const used = [...w.doc.querySelectorAll("[data-ck-service]")].filter(b => /In use/.test(b.textContent ?? ""));
    assert.deepEqual(
      used.map(b => b.getAttribute("data-ck-service")),
      ["unipile"]
    );
  } finally {
    w.restore();
  }
});

test("where nothing real is in use, the window opens on the preferred service, with why, and the others beside it", async () => {
  const reasons = ["Invented reason one.", "Invented reason two."];
  const people = (current: string) => ({
    current,
    file: "sample",
    options: [option("sample", true), option("pdl"), option("prism", false, { preferred: reasons })]
  });
  const said = (doc: Document) => [...doc.querySelectorAll(".ck-why-this li")].map(li => li.textContent);
  const shown = (doc: Document) =>
    doc.querySelector("[data-ck-service][aria-pressed=true]")?.getAttribute("data-ck-service");
  const card: Partial<Card> = { kind: "people-search", state: "not connected", source: null, last4: null };
  const w = await opened({ ...card, name: "sample" }, { leave: null, choices: people("sample") });
  try {
    assert.equal(shown(w.doc), "prism");
    assert.match(w.doc.querySelector('[data-ck-service="prism"]')?.textContent ?? "", /Preferred/);
    assert.deepEqual(said(w.doc), reasons);
    await w.press('[data-ck-service="pdl"]');
    assert.equal(shown(w.doc), "pdl", "another one is one press away");
    assert.deepEqual(said(w.doc), []);
  } finally {
    w.restore();
  }
  const used = await opened({ ...card, name: "pdl", state: "connected" }, { choices: people("pdl") });
  try {
    assert.equal(shown(used.doc), "pdl", "a service in use is never set aside for the preferred one");
  } finally {
    used.restore();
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
    assert.deepEqual(
      w.answers.at(-1),
      { result: "closed", changed: false, copy: false },
      "the row is read again on closing"
    );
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
});

/* "Connect your CRM", with none in use: the sample is in its place */
const NO_CRM = {
  current: "sample",
  file: "sample",
  options: [option("sample", true), option("folio"), option("harbour")]
};
const SAMPLE = { name: "sample", state: "not connected", last4: null };
/** The files of the connectors as they are asked for, each a window of the test's own. */
const windows = (mount: Mount) => {
  const asked: string[] = [];
  const load = async (kind: string, name: string) => {
    asked.push(`${kind}/${name}`);
    return { default: mount };
  };
  return { asked, load };
};
/** A window with the one button a connector's window has once its account is reached. */
const copies: Mount = (kit, ctx) => {
  const frame = kit.frame({ title: "Connect your CRM", onClose: () => ctx.done({ result: "closed" }) });
  const test = kit.testButton(async () => {
    const answer = await ctx.call("test", {});
    if (answer.state === "connected") frame.body.replaceChildren(kit.connected(answer, { again() {} }).el);
  });
  frame.body.append(test.el);
  return frame;
};

test("with no CRM in use the window asks which one first: one tile each, never the sample, and no window loaded yet", async () => {
  const { asked, load } = windows(copies);
  const w = await opened(SAMPLE, { choices: NO_CRM, leave: null, load });
  try {
    assert.equal(w.title(), "Connect your CRM");
    assert.equal(w.doc.querySelector("[role=dialog]")?.getAttribute("aria-label"), "Connect your CRM");
    const tiles = [...w.doc.querySelectorAll("[data-ck-pick]")];
    assert.deepEqual(
      tiles.map(t => t.querySelector("span")?.textContent),
      ["The folio", "The harbour"]
    );
    assert.ok(
      tiles.every(t => t.querySelector("svg, .ck-letter")),
      "a service without a logo has its first letter"
    );
    assert.equal(w.doc.activeElement, tiles[0]);
    assert.equal(w.doc.querySelectorAll("[data-ck-service], .ck-test, input").length, 0, "nothing but the tiles");
    assert.equal(w.doc.querySelector(".ck-body p"), null, "the title is the question");
    assert.deepEqual(asked, []);
    /* the first press was Connect on the row, this one is the second and the last before the boxes */
    await w.press("[data-ck-pick]:last-child");
    assert.deepEqual(asked, ["crm/harbour"]);
    assert.equal(w.veils(), 1);
    assert.equal(w.doc.querySelectorAll("[data-ck-pick]").length, 0);
    assert.deepEqual(
      [...w.doc.querySelectorAll("[data-ck-service]")].map(b => [b.textContent, b.getAttribute("aria-pressed")]),
      [
        ["TThe folio", "false"],
        ["TThe harbour", "true"]
      ]
    );
    assert.deepEqual(w.answers, []);
  } finally {
    w.restore();
  }
});

test("a CRM that is not listed: the last tile, and the last service of an open window, import a file", async () => {
  let files = 0;
  const importFile = () => void files++;
  const { asked, load } = windows(copies);
  const w = await opened(SAMPLE, { choices: NO_CRM, leave: null, load, importFile });
  try {
    const last = [...w.doc.querySelectorAll("[data-ck-pick]")].at(-1);
    assert.equal(last?.querySelector("span")?.textContent, "My CRM isn't listed");
    assert.ok(last?.querySelector("svg"));
    await w.press("[data-ck-pick]:last-child");
    assert.deepEqual([files, w.veils(), asked], [1, 0, []], "its window takes the place of this one");
    assert.deepEqual(w.answers, [{ result: "closed", changed: false, copy: false }]);
  } finally {
    w.restore();
  }
  const beside = await opened({}, { importFile });
  try {
    const services = [...beside.doc.querySelectorAll("[data-ck-service]")];
    assert.equal(services.at(-1)?.getAttribute("data-ck-service"), "@file");
    await beside.press('[data-ck-service="@file"]');
    assert.deepEqual([files, beside.veils()], [2, 0]);
  } finally {
    beside.restore();
  }
});

test("a member, and another part of the app, are offered no file", async () => {
  const importFile = () => assert.fail("no file here");
  const pdl = { current: "pdl", file: "pdl", options: [option("pdl"), option("prism")] };
  const cases: [Partial<Card>, Partial<WindowDeps>][] = [
    [{}, { admin: false, choices: null, leave: null }],
    [
      { kind: "people-search", name: "pdl" },
      { choices: pdl, load: windows(copies).load }
    ]
  ];
  for (const [card, more] of cases) {
    const w = await opened(card, { ...more, importFile });
    try {
      assert.equal(w.doc.querySelector('[data-ck-service="@file"]'), null);
      assert.equal(w.veils(), 1);
    } finally {
      w.restore();
    }
  }
});

test("a part that is not connected asks which service first too; with the sample agency its sample window opens, as before", async () => {
  const choices = {
    current: "canned",
    file: "canned",
    options: [option("canned", true), option("direct"), option("nexus")]
  };
  const shown = async (state: string, sample: boolean) => {
    const { asked, load } = windows(copies);
    const card = { kind: "ai-steps", name: "canned", state, sample, source: null, last4: null };
    const w = await opened(card, { choices, leave: null, load });
    try {
      return [asked, [...w.doc.querySelectorAll("[data-ck-pick]")].map(t => t.querySelector("span")?.textContent)];
    } finally {
      w.restore();
    }
  };
  assert.deepEqual(await shown("not connected", false), [[], ["The direct", "The nexus"]]);
  assert.deepEqual(await shown("connected", true), [["ai-steps/canned"], []]);
});

test("the tiles closed say so; a window that does not come says that too", async () => {
  const w = await opened(SAMPLE, { choices: NO_CRM, leave: null });
  try {
    await w.press(".ck-close");
    assert.equal(w.veils(), 0);
    assert.deepEqual(w.answers, [{ result: "closed", changed: false, copy: false }]);
  } finally {
    w.restore();
  }
  const load = async () => {
    throw new Error("no such file");
  };
  const lost = await opened(SAMPLE, { choices: NO_CRM, leave: null, load });
  try {
    await lost.press("[data-ck-pick]");
    assert.deepEqual(lost.answers, [{ result: "unopened", changed: false, copy: false }]);
  } finally {
    lost.restore();
  }
});

test("an example service is offered only once it is in use or set up on the server", async () => {
  const names = async (example: Partial<Option>, card: Partial<Card> = SAMPLE, current = "sample") => {
    const options = [option("sample", true), option("harbour"), option("ledger"), option("folio", false, example)];
    const { load } = windows(copies);
    const w = await opened(card, { choices: { current, file: "sample", options }, leave: null, load });
    try {
      return [...w.doc.querySelectorAll("[data-ck-pick], [data-ck-service]")].map(
        b => b.querySelector("span")?.textContent
      );
    } finally {
      w.restore();
    }
  };
  const firm = ["The harbour", "The ledger"];
  assert.deepEqual(await names({ example: true, keyed: false }), firm);
  assert.deepEqual(await names({ example: true, keyed: true }), [...firm, "The folio"]);
  assert.deepEqual(await names({ example: true, keyed: false }, { name: "folio" }, "folio"), [...firm, "The folio"]);
  assert.deepEqual(await names({}), [...firm, "The folio"], "a service that is no example");
});

test("one real CRM is no choice, a CRM in use neither, nor another part of the app: their window opens at once", async () => {
  const at = async (card: Partial<Card>, choices: WindowDeps["choices"]) => {
    const { asked, load } = windows(copies);
    const w = await opened(card, { choices, leave: null, load });
    w.restore();
    return [asked, w.doc.querySelectorAll("[data-ck-pick]").length];
  };
  const one = {
    ...NO_CRM,
    options: [option("sample", true), option("folio", false, { example: true }), option("harbour")]
  };
  assert.deepEqual(await at(SAMPLE, one), [["crm/harbour"], 0]);
  assert.deepEqual(await at({ state: "waits for its key" }, CRMS), [["crm/folio"], 0]);
  const search = {
    current: "sample",
    file: "sample",
    options: [option("sample", true), option("pdl"), option("prism")]
  };
  assert.deepEqual(await at({ kind: "people-search", name: "sample" }, search), [["people-search/sample"], 0]);
});

test("Copy now in the window is handed on once; closed with the ×, a connected window copies nothing", async () => {
  const { load } = windows(copies);
  for (const [press, copy] of [
    [".ck-leads", true],
    [".ck-close", false]
  ] as const) {
    const w = await opened(SAMPLE, { choices: NO_CRM, leave: null, load });
    try {
      await w.press("[data-ck-pick]");
      await w.press(".ck-test");
      assert.deepEqual(w.answers, [], "the window stays open on the account it reached");
      await w.press(press);
      assert.equal(w.veils(), 0);
      assert.deepEqual(w.answers, [{ result: "connected", changed: true, copy }]);
    } finally {
      w.restore();
    }
  }
});

test("the window gets all that the last test found, so it opens on the same mark; another service gets none of it", async () => {
  const seen: WindowCtx["state"][] = [];
  const { load } = windows((kit, ctx) => {
    seen.push(ctx.state);
    return copies(kit, ctx);
  });
  const found = {
    code: "refused",
    missing: ["b.read"],
    read: ["a.read"],
    mark: "rights",
    retryAfter: 42,
    testAccount: true,
    hidden: ["Opt-out"]
  } as const;
  const facts = { ...found, missing: [...found.missing], read: [...found.read], hidden: [...found.hidden] };
  const w = await opened(
    { state: "failed", reason: "a right is missing", account: "Invented agency", ...facts },
    { load, choices: { ...NO_CRM, current: "folio" } }
  );
  try {
    await w.press('[data-ck-service="harbour"]');
    assert.deepEqual(seen, [
      { state: "failed", last4: "7f3a", reason: "a right is missing", account: "Invented agency", ...facts },
      { state: "not-connected", last4: null }
    ]);
  } finally {
    w.restore();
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

test("a password manager leaves every secret box alone, and no other box is marked", async () => {
  const own = { current: "folio", file: "folio", options: [option("folio"), option("salesforce")] };
  const all: Element[] = [];
  for (const name of ["hubspot", "salesforce"]) {
    const w = await opened({ name, state: "not connected", last4: null }, { choices: { ...own, current: name } });
    try {
      all.push(...w.doc.querySelectorAll("input"));
    } finally {
      w.restore();
    }
  }
  const secret = all.filter(b => b.getAttribute("type") === "password"),
    marks = ["data-1p-ignore", "data-lpignore", "data-bwignore", "data-form-type"];
  assert.ok(secret.length >= 2 && all.length > secret.length, `${secret.length} of ${all.length}`);
  for (const box of all)
    assert.deepEqual(
      marks.map(m => box.getAttribute(m)),
      secret.includes(box) ? ["", "true", "", "other"] : [null, null, null, null]
    );
});

test("the window of a CRM says who leaves: the people of another one, not its own", async () => {
  const crms = [
    { name: "folio", label: "Folio" },
    { name: null, label: "your former CRM" }
  ];
  const saidIn = async (name: string, given: typeof crms, sample = false) => {
    const w = await opened({}, { leaves: { crms: given, sample } }, { state: "connected", account: "Invented Agency" });
    try {
      if (name !== "folio") await w.press(`[data-ck-service="${name}"]`);
      for (const box of w.doc.querySelectorAll("input")) box.value = "invented-key-0002";
      await w.press(".ck-test");
      return w.doc.querySelector(".ck-leaves")?.textContent;
    } finally {
      w.restore();
    }
  };
  assert.equal(await saidIn("hubspot", crms), "The people and clients of Folio leave once The hubspot is copied.");
  assert.equal(
    await saidIn("hubspot", [crms[1]]),
    "The people and clients of your former CRM leave once The hubspot is copied."
  );
  assert.equal(await saidIn("hubspot", [{ name: "hubspot", label: "HubSpot" }]), undefined);
  assert.equal(await saidIn("hubspot", []), undefined);
  const leaves = "The sample people, clients and need leave once your CRM is copied.";
  assert.equal(await saidIn("hubspot", [], true), leaves);
});
