/* What a Connect window shows after "Connect" (public/app/_kit/connect-kit-answers.js), rendered in jsdom: one of four failures,
   each with its own icon and its own place. The service, its permissions and its keys are invented.
   Run: node --test server/connectors/connect-kit-answers.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { el, input } from "../page-of.ts";
import { ROOT } from "../settings/load.ts";
import type { WindowAnswer, WindowCtx, WindowField, WindowKit, WindowSteps } from "./contracts/_shapes.ts";

const KIT = ["connect-kit.js", "connect-kit-answers.js"].map(f =>
  readFileSync(path.join(ROOT, "public/app/_kit", f), "utf8")
);
const STEPS: WindowSteps = {
  title: "Connect your CRM",
  who: "For an invented administrator",
  list: [
    { acts: [{ open: "Open Invented", url: "https://example.com/keys" }] },
    {
      acts: [
        ...["a", "b", "c", "w", "Contact: Read, Create"].map(copy => ({ copy, permission: true as const })),
        { press: "Save" }
      ]
    },
    { acts: [{ say: "Run As: you" }] }
  ]
};
const KEY: WindowField[] = [{ name: "key", label: "Service key", type: "secret", step: 1 }];
const THREE: WindowField[] = [
  { name: "address", label: "Address", type: "url", step: 1 },
  { name: "id", label: "App id", type: "text", step: 3 },
  { name: "secret", label: "App secret", type: "secret", step: 3 }
];
const MARKS = {
  address: { box: "address", words: "This address is not one of theirs." },
  "run-as": { step: 3, item: "Run As", words: "Fill in Run As in step 3." }
};
const TYPED = "invented-key-0001";
const wait = () => new Promise(r => setTimeout(r, 20));

type Given = {
  /** no steps and no place for a failure: the state in one line, as the windows without steps have it */
  plain?: boolean;
  fields?: WindowField[];
  stillMissing?: string;
  state?: WindowCtx["state"];
  brand?: object;
  mayType?: boolean;
};
/** A window as a connector writes it, each press of Connect answered with the next of `answers`; an Error is a server that does
    not answer. The clock and its waits are the test's own: `pass` lets time go by. */
function page(answers: (Partial<WindowAnswer> | Error)[], given: Given = {}) {
  const dom = new JSDOM("<!doctype html><body><button id=opener>Open</button></body>", { runScripts: "outside-only" });
  const calls: string[] = [],
    done: object[] = [],
    said: string[] = [],
    seen: Element[] = [],
    timers = new Map<number, { at: number; end: () => void }>();
  let now = 1_000_000,
    timer = 0;
  dom.window.fetch = async (_url, init) => {
    calls.push(String(init?.body));
    /* what is on screen when the test starts */
    said.push(dom.window.document.querySelector(".ck-failed")?.textContent ?? "");
    const answer = answers.shift();
    if (answer instanceof Error) throw answer;
    return Response.json(answer);
  };
  dom.window.Date.now = () => now;
  dom.window.Element.prototype.scrollIntoView = function () {
    seen.push(this);
  };
  Object.defineProperty(dom.window, "setTimeout", {
    value: (end: () => void, ms: number) => {
      timers.set(++timer, { at: now + ms, end });
      return timer;
    }
  });
  Object.defineProperty(dom.window, "clearTimeout", { value: (n: number) => timers.delete(n) });
  for (const file of KIT) dom.window.eval(file);
  const doc = dom.window.document;
  const win = {
    default(kit: WindowKit, ctx: WindowCtx) {
      const frame = kit.frame({ title: STEPS.title, wide: true, onClose: () => ctx.done({ result: "closed" }) });
      const boxes = kit.fields(given.fields ?? KEY, { last4: ctx.state.last4 });
      const line = kit.stateLine("");
      const steps = given.plain ? undefined : kit.steps(STEPS);
      const failed =
        steps && kit.failed({ service: "Invented", steps, boxes, marks: MARKS, stillMissing: given.stillMissing });
      const button = kit.testButton(async () => {
        const answer = await ctx.call("test", { key: kit.pack(Object.values(boxes.values())) });
        if (failed) failed.set(answer);
        else line.set(answer.state, answer.reason);
      });
      if (steps) frame.body.prepend(steps.el);
      frame.side.append(boxes.el, failed?.el ?? line.el, button.el);
      failed?.set(ctx.state);
      return frame;
    }
  };
  el(doc, "#opener").focus();
  dom.window.ConnectKit.open(win, {
    kind: "crm",
    name: "invented",
    state: given.state ?? {},
    brand: given.brand ?? { name: "Moonshine" },
    mayType: given.mayType,
    done: (a: object) => done.push({ ...a })
  });
  const box = (name = "key") => input(doc, `[data-ck-field="${name}"]`);
  return {
    doc,
    calls,
    done,
    said,
    seen,
    timers,
    box,
    fill: () => {
      for (const n of doc.querySelectorAll("input")) n.value = TYPED;
    },
    button: () => el(doc, ".ck-test"),
    connect: async () => {
      el(doc, ".ck-test").click();
      await wait();
    },
    pass: (seconds: number) => {
      const until = now + seconds * 1000;
      for (;;) {
        const [n, next] = [...timers].sort((x, y) => x[1].at - y[1].at)[0] ?? [];
        if (!n || !next || next.at > until) break;
        timers.delete(n);
        now = next.at;
        next.end();
      }
      now = until;
    },
    words: () => el(doc, ".ck-failed").textContent,
    icon: () => doc.querySelector(".ck-failed svg path")?.getAttribute("d"),
    tone: () => el(doc, '.ck-failed [role="alert"]').dataset.tone,
    /** the boxes, the permissions and the acts that are marked, and the numbers of the red steps */
    marked: () => [
      ...[...doc.querySelectorAll("[aria-invalid]")].map(n => `box ${n.getAttribute("data-ck-field")}`),
      ...[...doc.querySelectorAll(".ck-act.ck-bad")].map(n => n.querySelector("code")?.textContent ?? n.textContent),
      ...[...doc.querySelectorAll(".ck-step.ck-bad > .ck-num")].map(n => `step ${n.textContent}`)
    ]
  };
}
const failed = (more: Partial<WindowAnswer> = {}): Partial<WindowAnswer> => ({
  state: "failed",
  reason: "an invented reason",
  ...more
});
const WRONG_KEY = failed({ code: "refused" });
const NO_A_B = failed({ code: "refused", missing: ["b", "a"], read: ["c"] });

test("the four failures, one after the other in one window: four icons, each with its own marks", async () => {
  const w = page([
    WRONG_KEY,
    NO_A_B,
    failed({ code: "unavailable" }),
    failed({ code: "rate-limited" }),
    { state: "connected" }
  ]);
  w.fill();
  const looks: string[] = [];
  for (const [words, tone, marks] of [
    ["Invented refused this key.", "bad", ["box key"]],
    ["Missing: a +1", "bad", ["a", "b", "step 2"]],
    ["Invented did not answer.", "wait", []],
    ["Invented asks to wait.", "wait", []]
  ] as const) {
    await w.connect();
    assert.equal(w.words(), words);
    assert.equal(w.tone(), tone);
    assert.deepEqual(w.marked(), marks);
    assert.equal(w.doc.querySelectorAll('[role="alert"]').length, 1);
    assert.equal(w.button().textContent, "Try again");
    assert.equal(w.doc.querySelector("[data-ck-cancel]"), null, "the × closes");
    looks.push(`${w.icon()} on ${w.marked()}`);
  }
  assert.equal(new Set(looks).size, 4);
  await w.connect();
  assert.deepEqual(w.said, ["", "", "", "", ""], "a failure is gone before the next test starts");
  assert.equal(w.words(), "");
});

test("a wrong key: its box has the focus, its text selected and still there", async () => {
  const w = page([WRONG_KEY]);
  w.fill();
  await w.connect();
  assert.equal(w.doc.activeElement, w.box());
  assert.deepEqual([w.box().selectionStart, w.box().selectionEnd], [0, TYPED.length]);
  assert.equal(w.box().readOnly, false);
});

test("a missing permission: marked in the steps, the ones read get a check, the one not tested keeps its square", async () => {
  const w = page([NO_A_B]);
  const line = (name: string) => el(w.doc, `.ck-perm:has([aria-label="Copy ${name}"])`);
  const shape = (name: string) => line(name).querySelector(":scope > svg path")?.getAttribute("d");
  const square = shape("w");
  w.fill();
  await w.connect();
  assert.match(line("a").textContent, /missing/);
  assert.ok(line("c").classList.contains("ck-read"));
  assert.notEqual(shape("c"), square);
  assert.equal(shape("w"), square);
  assert.equal(w.box().value, TYPED);
  assert.deepEqual(w.seen, [w.doc.querySelectorAll(".ck-step")[1]], "its step comes into view, once");
  assert.equal(w.doc.activeElement, w.button());
  assert.doesNotMatch(el(w.doc, ".ck-card").textContent, /Connected/, "a CRM read in part is not connected");
});

test("a permission the steps do not name is said all the same; a part of one marks its line", async () => {
  const w = page([
    failed({ missing: ["not.asked"] }),
    failed({ code: "refused", missing: ["not.asked", "Contact: Title", "a", "a"] }),
    failed({ code: "refused", missing: ["Contact: Title"], read: ["Contact: Read, Create"] })
  ]);
  w.fill();
  await w.connect();
  assert.equal(w.words(), "Missing: not.asked");
  assert.deepEqual(w.marked(), []);
  await w.connect();
  assert.equal(w.words(), "Missing: a +2");
  assert.deepEqual(w.marked(), ["a", "Contact: Read, Create", "step 2"]);
  await w.connect();
  assert.equal(w.words(), "Missing: Contact: Title");
  assert.deepEqual(w.marked(), ["Contact: Read, Create", "step 2"]);
});

test("a permission still missing after Try again: the window's own sentence in its place, and the mark stays", async () => {
  const missing = (...names: string[]) => failed({ code: "refused", missing: names });
  const w = page([missing("b"), missing("b"), missing("a"), missing("b", "a"), missing("b")], {
    stillMissing: "It can take a few minutes."
  });
  w.fill();
  for (const [words, marks] of [
    ["Missing: b", ["b", "step 2"]],
    ["It can take a few minutes.", ["b", "step 2"]],
    ["Missing: a", ["a", "step 2"]],
    ["Missing: a +1", ["a", "b", "step 2"]],
    ["It can take a few minutes.", ["b", "step 2"]]
  ] as const) {
    await w.connect();
    assert.equal(w.words(), words);
    assert.deepEqual(w.marked(), marks);
  }
  const plain = page([missing("b"), missing("b")]);
  plain.fill();
  await plain.connect();
  await plain.connect();
  assert.equal(plain.words(), "Missing: b", "a window that gives no sentence keeps today's");
});

test("too many requests: the button counts down, then works; it keeps the focus and one name", async () => {
  const w = page([failed({ code: "rate-limited", retryAfter: 42 }), WRONG_KEY]);
  w.fill();
  await w.connect();
  assert.equal(w.button().textContent, "Try again in 42 s");
  assert.equal(w.doc.activeElement, w.button());
  w.pass(2);
  assert.equal(w.button().textContent, "Try again in 40 s");
  assert.equal(w.button().getAttribute("aria-label"), "Try again in 42 s", "not read out each second");
  assert.equal(w.button().getAttribute("aria-disabled"), "true");
  await w.connect();
  assert.equal(w.calls.length, 1, "the service asked to wait");
  assert.equal(w.words(), "Invented asks to wait.");
  w.pass(40);
  assert.equal(w.button().textContent, "Try again");
  assert.deepEqual([w.button().hasAttribute("aria-label"), w.button().hasAttribute("aria-disabled")], [false, false]);
  await w.connect();
  assert.equal(w.calls.length, 2);
  assert.equal(w.words(), "Invented refused this key.");
});

test("no countdown is left behind a window that closed, before or during its test", async () => {
  const waiting = failed({ code: "rate-limited", retryAfter: 42 });
  const w = page([waiting]);
  w.fill();
  await w.connect();
  assert.equal(w.timers.size, 1);
  el(w.doc, ".ck-close").click();
  assert.equal(w.timers.size, 0);
  const early = page([waiting]);
  early.fill();
  early.button().click();
  el(early.doc, ".ck-close").click();
  await wait();
  assert.equal(early.timers.size, 0);
  assert.equal(early.doc.activeElement, el(early.doc, "#opener"));
});

test("the app's own server: silent, it is named; a text it cannot take for a key is the box to fix", async () => {
  const w = page([
    new Error("an invented network failure"),
    { error: { code: "unavailable", message: "the database is away" } },
    { error: { code: "invalid", message: "a key is one word", field: "key" } },
    { error: { code: "refused", message: "type its key first", field: null } }
  ]);
  w.fill();
  await w.connect();
  assert.equal(w.words(), "Moonshine did not answer.");
  assert.deepEqual([w.tone(), w.marked()], ["wait", []]);
  await w.connect();
  assert.equal(w.words(), "Moonshine did not answer.");
  await w.connect();
  assert.equal(w.words(), "This is not a key.");
  assert.deepEqual([w.tone(), w.marked()], ["bad", ["box key"]]);
  await w.connect();
  assert.equal(w.words(), "The test did not finish.", "the service refused nothing");
});

test("a saved key that does not open: its box is empty, red and has the focus", async () => {
  const w = page([failed({ code: "refused", mark: "saved-key" })]);
  w.fill();
  await w.connect();
  assert.equal(w.words(), "The saved key cannot be read.");
  assert.equal(w.box().value, "");
  assert.equal(w.doc.activeElement, w.box());
  assert.deepEqual(w.marked(), ["box key"]);
});

test("a mark the window declared points at its box or its step, with the window's own words, whatever the code", async () => {
  const w = page(
    [
      failed({ code: "unavailable", mark: "address" }),
      failed({ code: "refused", mark: "run-as" }),
      WRONG_KEY,
      failed({ code: "refused", mark: "constructor" })
    ],
    { fields: THREE }
  );
  w.fill();
  await w.connect();
  assert.equal(w.words(), "This address is not one of theirs.");
  assert.deepEqual(w.marked(), ["box address"]);
  assert.equal(w.doc.activeElement, w.box("address"));
  await w.connect();
  assert.equal(w.words(), "Fill in Run As in step 3.");
  assert.deepEqual(w.marked(), ["Run As: you", "step 3"]);
  for (const _ of [1, 2]) {
    await w.connect();
    assert.equal(w.words(), "Invented refused this key.");
    assert.deepEqual(w.marked(), ["box secret"], "of several boxes, the secret one");
  }
});

test("anything else is a test that did not finish: nothing of the person's is marked", async () => {
  const w = page([failed(), failed({ code: "invalid" }), failed({ missing: [] })]);
  w.fill();
  for (let i = 0; i < 3; i++) {
    await w.connect();
    assert.equal(w.words(), "The test did not finish.");
    assert.deepEqual([w.tone(), w.marked()], ["wait", []]);
    assert.doesNotMatch(el(w.doc, ".ck-card").textContent, /an invented reason/, "a raw message is never shown");
  }
});

test("a window opened on a failure shows it, with Try again; the wait it was given is over", async () => {
  const w = page([], {
    state: { state: "failed", last4: "7abc", reason: "an invented reason", code: "rate-limited", retryAfter: 42 }
  });
  assert.equal(w.words(), "Invented asks to wait.");
  assert.equal(w.button().textContent, "Try again");
  const marked = page([], { state: { state: "failed", last4: "7abc", code: "refused", missing: ["b"] } });
  assert.deepEqual(marked.marked(), ["b", "step 2"]);
  const fresh = page([], { state: { state: "not-connected" } });
  assert.equal(fresh.words(), "");
  assert.equal(fresh.button().textContent, "Connect");
});

test("a member reads which failure it is, and is shown nothing to fix", async () => {
  const w = page([NO_A_B, WRONG_KEY], { mayType: false });
  await w.connect();
  assert.equal(w.words(), "Missing: b +1");
  assert.deepEqual(w.marked(), []);
  await w.connect();
  assert.equal(w.words(), "Invented refused this key.");
});

test("a service's own words are never read as HTML", async () => {
  const w = page([failed({ code: "refused", missing: ["<i>a</i>"] })]);
  w.fill();
  await w.connect();
  assert.equal(w.words(), "Missing: <i>a</i>");
  assert.equal(w.doc.querySelectorAll(".ck-failed i").length, 0);
});

test("a window with no place for a failure keeps its sentence and Cancel, and counts nothing down", async () => {
  const w = page([failed({ code: "rate-limited", retryAfter: 42 })], { plain: true });
  w.fill();
  await w.connect();
  assert.equal(el(w.doc, ".ck-state").textContent, "Not connected: an invented reason. Nothing has changed.");
  assert.equal(w.button().textContent, "Try again");
  assert.ok(w.doc.querySelector("[data-ck-cancel]"));
  assert.equal(w.timers.size, 0);
});
