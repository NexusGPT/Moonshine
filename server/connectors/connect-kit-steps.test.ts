/* The steps of a Connect window (public/app/_kit/connect-kit.js), rendered in jsdom: what a person sees, copies and reaches
   with the keyboard. The service, its steps and its keys are invented.
   Run: node --test server/connectors/connect-kit-steps.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { el, input } from "../page-of.ts";
import { ROOT } from "../settings/load.ts";
import type { WindowCtx, WindowKit, WindowSteps } from "./contracts/_shapes.ts";

const KIT = readFileSync(path.join(ROOT, "public/app/_kit/connect-kit.js"), "utf8");
const RIGHTS = ["people.read", "Contact: Read, Create"];
const CALLBACK = "https://localhost/callback";
const STEPS: WindowSteps = {
  title: "Connect your invented service",
  who: "For an invented administrator",
  whoElse: "or someone who may make keys",
  list: [
    { acts: [{ open: "Open Invented", url: "https://example.com/keys" }, { go: ["Setup", "Apps"] }] },
    {
      section: "App settings",
      acts: [
        { press: "New <i>app</i>" },
        { say: "any name" },
        { tick: "Enable sign-in" },
        { copy: CALLBACK, label: "Callback URL" },
        ...RIGHTS.map(copy => ({ copy, permission: true as const })),
        { press: "Save" }
      ]
    },
    { acts: [{ press: "Show" }] }
  ]
};
const wait = () => new Promise(r => setTimeout(r, 20));

/** A window with steps, as a connector writes it. `kept` is what was copied, `timers` the waits the kit asked for. */
function render(given: { clipboard?: boolean | null; mayType?: boolean; step?: number; alone?: boolean } = {}) {
  const { clipboard = true, mayType = true } = given;
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const kept: string[] = [],
    timers: { ms: number; end: () => void }[] = [],
    parts: ReturnType<WindowKit["steps"]>[] = [];
  Object.defineProperty(dom.window.navigator, "clipboard", {
    value:
      clipboard === null
        ? undefined
        : {
            writeText: async (text: string) => {
              if (!clipboard) throw new Error("an invented refusal");
              kept.push(text);
            }
          }
  });
  Object.defineProperty(dom.window, "setTimeout", {
    value: (end: () => void, ms: number) => timers.push({ ms, end })
  });
  dom.window.eval(KIT);
  const win = {
    default(kit: WindowKit, ctx: WindowCtx) {
      const frame = kit.frame({ title: STEPS.title, onClose: () => ctx.done({ result: "closed" }) });
      const part = kit.steps(given.alone ? { ...STEPS, list: STEPS.list.slice(0, 1) } : STEPS);
      parts.push(part);
      frame.body.append(part.el);
      if (!given.alone) frame.body.append(kit.keyBox({ label: "Service key", step: given.step }).el);
      return frame;
    }
  };
  dom.window.ConnectKit.open(win, { kind: "crm", name: "invented", mayType });
  const doc = dom.window.document;
  return {
    dom,
    doc,
    kept,
    timers,
    part: parts[0],
    status: () => el(doc, '.ck-steps [role="status"]').textContent,
    press: async (sel: string) => {
      el(doc, sel).click();
      await wait();
    }
  };
}

test("every step shows at once, numbered, after who can do them and the button that copies them", () => {
  const { doc } = render();
  const steps = [...doc.querySelectorAll("ol > .ck-step")];
  assert.deepEqual(
    steps.map(s => s.querySelector(".ck-num")?.textContent),
    ["1", "2", "3"]
  );
  const who = el(doc, ".ck-who");
  assert.equal(who.compareDocumentPosition(steps[0]) & 4, 4, "who can do them stands first");
  assert.match(who.textContent, /^For an invented administrator/);
  assert.doesNotMatch(who.textContent, /someone who may make keys/, "the rest is in the copied text only");
  assert.equal(who.lastElementChild?.textContent, "Copy these steps");
  assert.doesNotMatch(el(doc, ".ck-steps").textContent, /App settings/);
});

test("each act says its verb to a screen reader, and its shape says it on screen", () => {
  const { doc } = render();
  const verbs = [...doc.querySelectorAll(".ck-act")].map(act => [
    act.querySelector(".ck-sr")?.textContent?.trim(),
    !!act.querySelector("svg")
  ]);
  const seen = new Set(verbs.map(([verb]) => verb).filter(Boolean));
  assert.deepEqual([...seen].sort(), ["Copy", "Go to", "Press", "Tick"]);
  for (const [verb, icon] of verbs) if (verb) assert.ok(icon, `${verb} has an icon`);
  assert.equal(doc.querySelectorAll(".ck-steps svg:not([aria-hidden])").length, 0);
});

test("only the link and the copy buttons can take the focus, each with a name", () => {
  const { doc } = render();
  const reached = [...doc.querySelectorAll(".ck-steps :is(a, button, input, textarea, summary, [tabindex])")];
  assert.deepEqual(
    reached.map(n => n.getAttribute("aria-label") ?? n.textContent),
    ["Copy these steps", "Open Invented", `Copy ${CALLBACK}`, ...RIGHTS.map(r => `Copy ${r}`)]
  );
  const link = el(doc, ".ck-steps a");
  assert.equal(link.getAttribute("href"), "https://example.com/keys");
  assert.equal(link.getAttribute("target"), "_blank");
  assert.equal(link.getAttribute("rel"), "noopener");
});

test("a line is copied exactly as the service writes it; the icon is a check for 1.6 s and a status says so", async () => {
  const r = render();
  const button = `[aria-label="Copy ${RIGHTS[1]}"]`,
    icon = () => el(r.doc, button).innerHTML;
  const before = icon();
  await r.press(button);
  assert.deepEqual(r.kept, ["Contact: Read, Create"]);
  assert.equal(r.status(), "Copied");
  assert.notEqual(icon(), before);
  assert.deepEqual(
    r.timers.map(t => t.ms),
    [1600]
  );
  r.timers[0].end();
  assert.equal(icon(), before);
  assert.equal(r.status(), "", "so the next copy is said again");
});

test("a second copy puts the first icon back, and the first one's end does not touch the second", async () => {
  const r = render();
  const [one, two] = [`[aria-label="Copy ${RIGHTS[0]}"]`, `[aria-label="Copy ${CALLBACK}"]`];
  const [first, second] = [el(r.doc, one).innerHTML, el(r.doc, two).innerHTML];
  await r.press(one);
  await r.press(two);
  assert.equal(el(r.doc, one).innerHTML, first);
  r.timers[0].end();
  assert.notEqual(el(r.doc, two).innerHTML, second);
  assert.equal(r.status(), "Copied");
});

test("Copy these steps: the title, who, the steps with their verbs, sections, permissions and link, and never the typed key", async () => {
  const r = render();
  input(r.doc, ".ck-key").value = "invented-typed-key-0042";
  await r.press(".ck-who button");
  assert.equal(
    r.kept[0],
    [
      "Connect your invented service",
      "For an invented administrator, or someone who may make keys",
      "1. Open Invented: https://example.com/keys",
      "Go to Setup › Apps.",
      '2. App settings: Press "New <i>app</i>", any name. Tick "Enable sign-in".',
      `Copy to Callback URL: ${CALLBACK}`,
      "Tick:",
      ...RIGHTS,
      'Press "Save".',
      '3. Press "Show".'
    ].join("\n")
  );
  assert.equal(r.part.text(), r.kept[0], "the part gives the same text");
  assert.ok(!r.kept[0].includes("invented-typed-key-0042"));
});

test("a step with no permission draws no empty list and leaves no empty line in the text", () => {
  const { doc, part } = render();
  assert.equal(doc.querySelectorAll(".ck-steps ul").length, 1);
  assert.equal(doc.querySelectorAll(".ck-step:last-child ul").length, 0);
  assert.ok(part.text().split("\n").every(Boolean));
});

test("a page without https has no clipboard: the text is selected there too", async () => {
  const r = render({ clipboard: null });
  await r.press(`[aria-label="Copy ${RIGHTS[0]}"]`);
  assert.equal(r.status(), "Copy it by hand");
  assert.equal(r.doc.getSelection()?.toString(), RIGHTS[0]);
});

test("a browser that refuses the clipboard: the text is selected, to be copied by hand", async () => {
  const r = render({ clipboard: false });
  await r.press(`[aria-label="Copy ${CALLBACK}"]`);
  assert.equal(r.status(), "Copy it by hand");
  assert.equal(r.doc.getSelection()?.toString(), CALLBACK);
  assert.equal(r.timers.length, 0, "it stays until the next copy");
  await r.press(".ck-who button");
  const all = el(r.doc, ".ck-steps textarea");
  assert.ok(all instanceof r.dom.window.HTMLTextAreaElement);
  assert.equal(all.value, r.part.text());
  assert.deepEqual([all.selectionStart, all.selectionEnd], [0, all.value.length]);
  assert.equal(r.doc.activeElement, all);
  assert.equal(r.doc.querySelectorAll(".ck-hand").length, 1, "one hint at a time");
});

test("a connector's words are shown as typed, never read as HTML", () => {
  const { doc } = render();
  assert.equal(doc.querySelectorAll(".ck-steps i").length, 0);
  assert.match(el(doc, ".ck-steps").textContent, /New <i>app<\/i>/);
});

test("a failure marks a step and one of its permissions; a permission that was read gets its check; no argument clears all", () => {
  const { doc, part } = render();
  const line = (right: string) => el(doc, `.ck-perm:has([aria-label="Copy ${right}"])`);
  const before = el(doc, ".ck-steps").innerHTML;
  assert.equal(part.stepOf(RIGHTS[1]), 2);
  assert.equal(part.stepOf("not.asked"), null);
  assert.equal(part.stepOf(CALLBACK), null, "a text to copy is not a permission");
  part.mark(2, RIGHTS[1]);
  part.read([RIGHTS[0]]);
  assert.deepEqual(
    [...doc.querySelectorAll(".ck-step")].map(s => s.classList.contains("ck-bad")),
    [false, true, false]
  );
  assert.match(line(RIGHTS[1]).textContent, /missing/);
  assert.ok(line(RIGHTS[1]).classList.contains("ck-bad"));
  assert.ok(line(RIGHTS[0]).classList.contains("ck-read"));
  assert.doesNotMatch(line(RIGHTS[0]).textContent, /missing/);
  part.mark(2, "Callback URL");
  assert.equal(doc.querySelectorAll(".ck-act.ck-bad").length, 2, "a named act is marked by its name");
  part.mark();
  assert.equal(el(doc, ".ck-steps").innerHTML, before);
});

test("a member, who types no key, is shown no step", () => {
  const { doc } = render({ mayType: false });
  assert.equal(doc.querySelectorAll(".ck-step, .ck-who").length, 0);
});

/** Two services of one part, each with steps beside its boxes, on a page that opens the one picked in place of the other, as
    public/app/ui/connector-window.ts does. `answer` may be a promise, to look at the page while a test runs. */
function page(answer: unknown = { state: "failed", reason: "an invented refusal" }, given: { kept?: boolean } = {}) {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const calls: unknown[] = [],
    timers: { ms: number; end: () => void }[] = [];
  dom.window.fetch = async (_url, init) => {
    calls.push(JSON.parse(String(init?.body)));
    return Response.json(await answer);
  };
  Object.defineProperty(dom.window, "setTimeout", {
    value: (end: () => void, ms: number) => timers.push({ ms, end })
  });
  Object.defineProperty(dom.window, "clearTimeout", {
    value: (n: number) => {
      if (n) timers[n - 1].end = () => {};
    }
  });
  dom.window.eval(KIT);
  const win = {
    default(kit: WindowKit, ctx: WindowCtx) {
      const frame = kit.frame({ title: STEPS.title, wide: true, onClose: () => ctx.done({ result: "closed" }) });
      const boxes = kit.fields(
        [
          { name: "address", label: "Address", type: "url", step: 1 },
          { name: "note", label: "Note", type: "text", optional: true },
          { name: "secret", label: "Secret", type: "secret", step: 3 }
        ],
        { last4: ctx.state.last4 }
      );
      const test = kit.testButton(async () => {
        await ctx.call("test", boxes.typed() ? { key: kit.pack(Object.values(boxes.values())) } : {});
      });
      frame.body.prepend(kit.steps(STEPS).el);
      frame.side.append(boxes.el, test.el);
      return frame;
    }
  };
  const services = ["one", "two"].map(name => ({ name, label: name, loads: true, current: false }));
  const open = (name: string, comes = true) => {
    const frame = dom.window.ConnectKit.open(win, {
      kind: "crm",
      name,
      state: given.kept ? { state: "connected", last4: "7abc" } : {},
      services,
      pick: (other: string) => {
        frame.close();
        if (comes) open(other);
      }
    });
  };
  open("one");
  const doc = dom.window.document;
  return {
    dom,
    doc,
    calls,
    timers,
    open,
    box: (name: string) => input(doc, `[data-ck-field="${name}"]`),
    type: (name: string, text: string) => {
      const box = input(doc, `[data-ck-field="${name}"]`);
      box.value = text;
      box.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    },
    pick: (name: string) => el(doc, `[data-ck-service="${name}"]`).click(),
    connect: async () => {
      el(doc, ".ck-test").click();
      await wait();
    }
  };
}

test("a window with steps is wide, its boxes beside them; one without stays as it was", () => {
  const { doc } = page();
  const card = el(doc, ".ck-card");
  assert.equal(card.style.maxWidth, "760px");
  assert.ok(card.classList.contains("ck-wide"));
  assert.deepEqual(
    [...el(doc, ".ck-body").children].map(n => n.className),
    ["ck-steps", "ck-side"]
  );
  const narrow = render();
  assert.equal(el(narrow.doc, ".ck-card").style.maxWidth, "460px");
  assert.equal(narrow.doc.querySelector(".ck-side"), null);
});

test("a box says the number of the step that fills it, on screen and in its name", () => {
  const { doc, box } = page();
  const numbers = [...doc.querySelectorAll(".ck-keybox")].map(k => k.querySelector(".ck-num")?.textContent);
  assert.deepEqual(numbers, ["1", undefined, "3"]);
  assert.equal(box("secret").getAttribute("aria-label"), "Step 3: Secret");
  assert.equal(box("note").getAttribute("aria-label"), "Note");
  const kit = render({ step: 3 });
  assert.equal(input(kit.doc, ".ck-key").getAttribute("aria-label"), "Step 3: Service key");
  assert.equal(el(kit.doc, ".ck-keybox .ck-num").textContent, "3");
});

test("Tab goes round the links and the copy buttons of the steps as well as the boxes", () => {
  const { doc, dom } = render({ alone: true });
  const link = el(doc, ".ck-steps a");
  const tab = (shiftKey: boolean) =>
    (doc.activeElement ?? doc.body).dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true })
    );
  /* the last stop of this window is a link: without it in the round, Tab would leave the window there */
  link.focus();
  assert.equal(tab(false), false, "the kit takes the key");
  assert.equal(doc.activeElement, el(doc, ".ck-close"));
  assert.equal(tab(true), false);
  assert.equal(doc.activeElement, link);
});

test("Connect with an empty box: that box has the focus and is marked, nothing is sent and nothing is added", async () => {
  const { doc, box, type, connect, calls } = page();
  const words = el(doc, ".ck-card").textContent;
  type("address", "https://example.com");
  await connect();
  assert.equal(doc.activeElement, box("secret"));
  assert.equal(box("secret").getAttribute("aria-invalid"), "true");
  assert.equal(doc.querySelectorAll("[aria-invalid]").length, 1, "an optional box may stay empty");
  assert.equal(calls.length, 0);
  assert.equal(el(doc, ".ck-card").textContent, words);
  type("secret", "invented-secret-0001");
  assert.equal(box("secret").hasAttribute("aria-invalid"), false, "typing clears the mark");
  await connect();
  assert.equal(calls.length, 1);
  assert.equal(box("secret").value, "invented-secret-0001", "a failure keeps what was typed");
});

test("a service set up already is tested with its boxes empty; one box filled asks for the others", async () => {
  const { type, box, connect, calls } = page(undefined, { kept: true });
  await connect();
  assert.deepEqual(calls, [{}]);
  type("address", "https://example.com");
  await connect();
  assert.equal(calls.length, 1);
  assert.equal(box("secret").getAttribute("aria-invalid"), "true");
});

test("while a test runs the boxes are locked, and the steps can still be copied", async () => {
  let answer = (_: unknown) => {};
  const { doc, box, type, connect } = page(new Promise(ok => (answer = ok)));
  type("address", "https://example.com");
  type("secret", "invented-secret-0001");
  await connect();
  assert.equal(el(doc, ".ck-test").getAttribute("aria-busy"), "true");
  assert.equal(el(doc, '.ck-steps [role="status"]').textContent, "Testing…");
  assert.deepEqual([box("address").readOnly, box("secret").readOnly], [true, true]);
  assert.equal(doc.querySelectorAll(".ck-steps button:disabled").length, 0);
  answer({ state: "failed", reason: "an invented refusal" });
  await wait();
  assert.deepEqual([box("address").readOnly, box("secret").readOnly], [false, false]);
  assert.equal(el(doc, ".ck-test").hasAttribute("aria-busy"), false);
  assert.equal(el(doc, '.ck-steps [role="status"]').textContent, "");
});

test("a visit to the other service keeps what was typed, each in its own boxes, until the window closes", () => {
  const { doc, box, type, pick, open } = page();
  type("address", "https://example.com");
  type("secret", "invented-secret-0001");
  pick("two");
  assert.deepEqual([box("address").value, box("secret").value], ["", ""], "never in another service's boxes");
  type("secret", "invented-secret-0002");
  pick("one");
  assert.deepEqual([box("address").value, box("secret").value], ["https://example.com", "invented-secret-0001"]);
  pick("two");
  assert.equal(box("secret").value, "invented-secret-0002");
  el(doc, ".ck-close").click();
  open("two");
  assert.equal(box("secret").value, "", "forgotten when the window closed");
  pick("one");
  assert.deepEqual([box("address").value, box("secret").value], ["", ""]);
});

test("a picked service whose window never comes: what was typed is forgotten too", () => {
  const { doc, box, type, pick, open, timers } = page();
  el(doc, ".ck-close").click();
  open("one", false);
  type("secret", "invented-secret-0001");
  pick("two");
  assert.equal(doc.querySelector("[data-ck-veil]"), null);
  assert.deepEqual(
    timers.map(t => t.ms),
    [30000]
  );
  timers[0].end();
  open("one");
  assert.equal(box("secret").value, "");
});

test("a window that asks a question first keeps nothing: its boxes belong to the answer", () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  dom.window.eval(KIT);
  const win = {
    default(kit: WindowKit) {
      const frame = kit.frame({ title: "Connect your invented mail" });
      const logo = { box: "0 0 9 9", line: "M0 0h9" };
      frame.body.append(
        kit.pick("Whose mail?", [{ label: "Invented", logo }], () => {}).el,
        kit.fields([{ name: "secret", label: "Password", type: "secret" }]).el
      );
      return frame;
    }
  };
  const services = ["one", "two"].map(name => ({ name, label: name, loads: true, current: false }));
  const open = (name: string) => {
    const frame = dom.window.ConnectKit.open(win, {
      kind: "email",
      name,
      services,
      pick: (other: string) => {
        frame.close();
        open(other);
      }
    });
  };
  open("one");
  const doc = dom.window.document;
  input(doc, ".ck-key").value = "invented-password-0001";
  el(doc, '[data-ck-service="two"]').click();
  el(doc, '[data-ck-service="one"]').click();
  assert.equal(input(doc, ".ck-key").value, "");
});
