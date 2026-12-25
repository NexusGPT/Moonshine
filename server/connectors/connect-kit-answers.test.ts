/* What a Connect window shows after "Connect" (public/app/_kit/connect-kit-answers.js), rendered in jsdom: one of four failures,
   each with its own icon and its own place, or the account that was reached. The service, its permissions, its keys and its
   accounts are invented.
   Run: node --test server/connectors/connect-kit-answers.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { el, input } from "../page-of.ts";
import { ROOT } from "../settings/load.ts";
import type { WindowAnswer, WindowCtx, WindowField, WindowKit, WindowLogo, WindowSteps } from "./contracts/_shapes.ts";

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
  logo?: WindowLogo;
  /** the window asks which people to copy */
  choice?: boolean;
  /** the window's words for what the service keeps from the key */
  hidden?: { [name: string]: string };
};
const WORDS = {
  title: "People to copy",
  all: "Everybody",
  one: "One group",
  hint: "Pick one if clients are among them.",
  pick: "Pick a group",
  reading: "Reading your groups",
  none: "Invented has no group.",
  narrower: "People outside this group leave.",
  noAnswer: "Invented did not answer.",
  permissionHint: "Add it to the key, then try again."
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
      if (steps) frame.body.prepend(steps.el);
      frame.side.append(boxes.el, failed?.el ?? line.el);
      const reached = (answer: Partial<WindowAnswer>) => {
        const panel = kit.connected(answer, {
          again: () => frame.body.replaceChildren(...whole),
          hidden: given.hidden,
          choice: given.choice
            ? { ...WORDS, read: () => ctx.call("groups", {}), save: id => ctx.call("group", { id }) }
            : undefined
        });
        frame.body.replaceChildren(panel.el);
        panel.focus();
      };
      const button = kit.testButton(async () => {
        const answer = await ctx.call("test", { key: kit.pack(Object.values(boxes.values())) });
        if (failed && answer.state === "connected") reached(answer);
        else if (failed) failed.set(answer);
        else line.set(answer.state, answer.reason);
      });
      frame.side.append(button.el);
      const whole = [...frame.body.children];
      failed?.set(ctx.state);
      if (ctx.state.state === "connected") reached(ctx.state);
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
    /* a member is given no services (public/app/ui/connector-window.ts) */
    services:
      given.mayType === false
        ? undefined
        : [
            { name: "invented", label: "Invented", loads: true, current: true, needsKey: true, logo: given.logo },
            { name: "other", label: "Other", loads: true, current: false }
          ],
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
  assert.equal(w.doc.querySelector('[role="alert"]'), null);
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

test("a long wait is counted in whole minutes, rounded up, and in seconds once it is short", async () => {
  const w = page([failed({ code: "rate-limited", retryAfter: 3600 })]);
  w.fill();
  await w.connect();
  assert.equal(w.button().textContent, "Try again in 60 min");
  assert.equal(w.button().getAttribute("aria-label"), "Try again in 60 min");
  w.pass(1);
  assert.equal(w.button().textContent, "Try again in 60 min", "never less than what is left");
  w.pass(3508);
  assert.equal(w.button().textContent, "Try again in 2 min", "91 seconds left");
  w.pass(1);
  assert.equal(w.button().textContent, "Try again in 90 s");
  w.pass(90);
  assert.equal(w.button().textContent, "Try again");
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

const LOGO: WindowLogo = { box: "0 0 9 9", paths: [["#123456", "M0 0h9v9z"]] };
/** The words of the panel, part by part, and its buttons. */
const panel = (doc: Document) => ({
  chip: el(doc, '.ck-account [role="status"]').textContent,
  name: doc.querySelector(".ck-whose")?.textContent,
  pill: doc.querySelector(".ck-pill")?.textContent,
  buttons: [...doc.querySelectorAll(".ck-account button")].map(b => b.textContent)
});

test("a test that passed: the window stays, names the account and offers to copy; nothing is asked of the server", async () => {
  const w = page([{ state: "connected", account: "Invented agency", testAccount: true }], { logo: LOGO });
  w.fill();
  await w.connect();
  assert.deepEqual(panel(w.doc), {
    chip: "Connected",
    name: "Invented agency",
    pill: "Test account",
    buttons: ["Copy now"]
  });
  assert.equal(
    w.doc.querySelectorAll(".ck-steps, .ck-keybox, .ck-test").length,
    0,
    "in place of the steps and the boxes"
  );
  assert.equal(w.doc.querySelectorAll('.ck-account path[fill="#123456"]').length, 1, "its logo, once");
  assert.equal(w.doc.activeElement?.textContent, "Copy now");
  assert.equal(w.calls.length, 1);
  assert.deepEqual(w.done, [], "it closes from its button or the ×");
});

test("Copy now ends the window and asks for the copy, once; the × leaves it connected with no copy", async () => {
  const w = page([{ state: "connected" }]);
  w.fill();
  await w.connect();
  const copy = el(w.doc, ".ck-account button");
  copy.click();
  copy.click();
  await wait();
  copy.click();
  el(w.doc, ".ck-close").click();
  assert.deepEqual(w.done, [{ result: "connected", next: "copy" }]);
  assert.equal(w.calls.length, 1, "the page starts the copy, not the window");
  const closed = page([{ state: "connected" }]);
  closed.fill();
  await closed.connect();
  el(closed.doc, ".ck-close").click();
  assert.deepEqual(closed.done, [{ result: "connected" }]);
});

test("what the service did not say is not invented: no name, no pill; with no logo, the first letter of the service", async () => {
  for (const answer of [{}, { testAccount: false }]) {
    const w = page([{ state: "connected", ...answer }]);
    w.fill();
    await w.connect();
    assert.deepEqual(panel(w.doc), { chip: "Connected", name: undefined, pill: undefined, buttons: ["Copy now"] });
    assert.equal(el(w.doc, ".ck-account").textContent, "ConnectedICopy now");
    assert.equal(el(w.doc, ".ck-account .ck-letter").textContent, "I");
  }
});

test("an account's name is text, however long and whatever it holds", async () => {
  const account = `<i>${"Invented agency ".repeat(7)}</i>`.slice(0, 120);
  const w = page([{ state: "connected", account }]);
  w.fill();
  await w.connect();
  assert.equal(panel(w.doc).name, account);
  assert.equal(el(w.doc, ".ck-whose").childElementCount, 0);
  assert.equal(el(w.doc, ".ck-whose").title, account, "whole, where it is cut");
});

test("opened on a service in use: the same panel, and Use another key brings back the steps and the boxes", async () => {
  const w = page([{ state: "connected", account: "Second agency" }], {
    fields: THREE,
    state: { state: "connected", last4: "7abc", account: "Invented agency" }
  });
  assert.deepEqual(panel(w.doc), {
    chip: "Connected",
    name: "Invented agency",
    pill: undefined,
    buttons: ["Copy now", "Use another key"]
  });
  assert.equal(w.doc.querySelectorAll(".ck-key").length, 0, "no box beside the panel");
  assert.equal(w.doc.activeElement?.textContent, "Copy now");
  w.doc.querySelectorAll<HTMLElement>(".ck-account button")[1].click();
  assert.equal(w.doc.querySelector(".ck-account"), null);
  assert.equal(w.doc.querySelectorAll(".ck-step").length, 3);
  assert.equal(w.doc.activeElement, w.box("address"));
  w.fill();
  await w.connect();
  assert.deepEqual([panel(w.doc).name, panel(w.doc).buttons], ["Second agency", ["Copy now"]]);
});

test("a member sees whose account it is, and no button that would refuse them", async () => {
  const tested = page([{ state: "connected", account: "Invented agency" }], { mayType: false });
  await tested.connect();
  assert.deepEqual(panel(tested.doc).buttons, []);
  assert.equal(tested.doc.activeElement, el(tested.doc, ".ck-close"));
  const w = page([], { mayType: false, state: { state: "connected", account: "Invented agency" } });
  assert.deepEqual(panel(w.doc), { chip: "Connected", name: "Invented agency", pill: undefined, buttons: [] });
  assert.equal(w.doc.activeElement, el(w.doc, ".ck-close"));
});

test("a key that connected is not kept for a visit to another service, though its box has left the screen", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  dom.window.fetch = async () => Response.json({ state: "connected" });
  for (const file of KIT) dom.window.eval(file);
  const win = {
    default(kit: WindowKit, ctx: WindowCtx) {
      const frame = kit.frame({ title: STEPS.title });
      const button = kit.testButton(async () => {
        await ctx.call("test", { key: TYPED });
        frame.body.replaceChildren(kit.connected({}, { again() {} }).el);
      });
      frame.body.append(ctx.kept ? kit.connected({}, { again() {} }).el : kit.fields(KEY).el, button.el);
      return frame;
    }
  };
  const services = ["one", "two", "three"].map(name => ({
    name,
    label: name,
    loads: true,
    current: name === "two",
    needsKey: true,
    keyed: name === "three"
  }));
  const open = (name: string) => {
    const frame = dom.window.ConnectKit.open(win, {
      kind: "crm",
      name,
      services,
      pick: (other: string) => {
        frame.close();
        open(other);
      }
    });
  };
  const doc = dom.window.document;
  const pick = (name: string) => el(doc, `[data-ck-service="${name}"]`).click();
  open("one");
  input(doc, ".ck-key").value = TYPED;
  pick("two");
  pick("one");
  assert.equal(input(doc, ".ck-key").value, TYPED);
  el(doc, ".ck-test").click();
  await wait();
  pick("two");
  pick("one");
  assert.equal(input(doc, ".ck-key").value, "");
  pick("three");
  assert.equal(doc.querySelector(".ck-key"), null, "the kit adds no box of its own to the panel");
});

test("above Copy now, the panel says whose people leave, only when another CRM's are here", async () => {
  const connected: Partial<WindowAnswer> = { state: "connected", account: "Invented Agency" };
  const p = page([connected], { state: { state: "not-connected", leaves: { former: "Former" } } });
  p.fill();
  await p.connect();
  const said = el(p.doc, ".ck-leaves");
  assert.equal(said.textContent, "The people and clients of Former leave once Invented is copied.");
  assert.ok(said.nextElementSibling?.classList.contains("ck-actions"), "just above the button");
  assert.equal(el(p.doc, ".ck-actions .ck-leads").getAttribute("aria-describedby"), "ck-whose ck-leaves");

  for (const given of [
    { state: { state: "connected" } },
    { state: { state: "connected", leaves: { former: "Former" } }, mayType: false }
  ])
    assert.equal(
      page([], given).doc.querySelector(".ck-leaves"),
      null,
      "nobody leaves, or a member, who copies nothing"
    );
});

test("the sample leaves: said above Copy now, before the former CRM's people, and the answer tells that it was said", async () => {
  const sample = "The sample people, clients and need leave once your CRM is copied.";
  for (const [leaves, words] of [
    [{ sample: true }, sample],
    [{ sample: true, former: "Former" }, `${sample} The people and clients of Former leave once Invented is copied.`]
  ] as const) {
    const w = page([], { state: { state: "connected", leaves } });
    assert.equal(el(w.doc, ".ck-leaves").textContent, words);
    el(w.doc, ".ck-actions .ck-leads").click();
    await wait();
    assert.deepEqual(w.done, [{ result: "connected", next: "copy", told: true }]);
  }
  const member = page([], { state: { state: "connected", leaves: { sample: true } }, mayType: false });
  assert.equal(member.doc.querySelector(".ck-leaves"), null);
});

test("what the service keeps from the key is said above Copy now, in the window's words, and read with it", async () => {
  const words = "Invented hides <b>Opt-out</b>, so nobody shows it.";
  const connected: Partial<WindowAnswer> = { state: "connected", account: "Invented Agency", hidden: ["Opt-out"] };
  const state = { state: "not-connected", leaves: { former: "Former" } };
  const p = page([connected], { hidden: { "Opt-out": words, Phone: "Another line." }, state });
  p.fill();
  await p.connect();
  const line = el(p.doc, ".ck-hidden");
  assert.equal(line.textContent, words);
  assert.ok(line.querySelector("svg"), "an icon beside the words");
  assert.ok(line.nextElementSibling?.classList.contains("ck-leaves"), "who leaves stays just above the button");
  const copy = el(p.doc, ".ck-actions .ck-leads");
  assert.equal(copy.getAttribute("aria-describedby"), "ck-whose ck-hidden ck-leaves");
  assert.equal(p.doc.activeElement, copy);
  assert.equal(p.doc.querySelectorAll(".ck-leads").length, 1);
  copy.click();
  await wait();
  assert.deepEqual(p.done, [{ result: "connected", next: "copy" }], "it can be copied all the same");

  const later = page([], { hidden: { "Opt-out": words }, state: { state: "connected", hidden: ["Opt-out"] } });
  assert.equal(el(later.doc, ".ck-hidden").textContent, words, "said again when the window opens on it");
});

test("a thing kept from the key that the window has no words for is named; nothing kept, or a member: no line", () => {
  const state = { state: "connected", hidden: ["Phone"] };
  assert.equal(el(page([], { state }).doc, ".ck-hidden").textContent, "Invented hides Phone from this key.");
  for (const given of [
    { state: { state: "connected" } },
    { state: { state: "connected", hidden: [] } },
    { state, mayType: false }
  ])
    assert.equal(page([], { ...given, hidden: { Phone: "Words." } }).doc.querySelector(".ck-hidden"), null);
});

/* which people of the CRM to copy, above "Copy now" */
const A = { id: "7", label: "Candidates", people: 1180 },
  B = { id: "9", label: "Newsletter", people: null };
const GROUPS: Partial<WindowAnswer> = { state: "connected", groups: [A, B] };
/** The panel of a service in use, or of one just tested, with what the person does in it. */
function choosing(answers: (Partial<WindowAnswer> | Error)[], state: WindowCtx["state"] = {}, given: Given = {}) {
  const w = page(answers, {
    choice: true,
    state: { state: "connected", account: "Invented agency", ...state },
    ...given
  });
  const select = () => w.doc.querySelector("select");
  return {
    ...w,
    select,
    ways: () => [...w.doc.querySelectorAll<HTMLInputElement>(".ck-way input")].map(n => n.checked),
    choose: async (value: "all" | "one") => {
      input(w.doc, `.ck-way input[value="${value}"]`).click();
      await wait();
    },
    pick: (id: string) => {
      const box = select();
      assert.ok(box);
      box.value = id;
      box.dispatchEvent(new (w.doc.defaultView?.Event ?? Event)("change"));
    },
    press: async (words: string) => {
      const b = [...w.doc.querySelectorAll<HTMLButtonElement>(".ck-account button")].find(x => x.textContent === words);
      assert.ok(b, `${words} is there`);
      b.click();
      await wait();
    },
    options: () => [...(select()?.options ?? [])].map(o => o.textContent),
    place: () => el(w.doc, ".ck-choice .ck-failed").textContent,
    leaves: () => el(w.doc, "#ck-narrower").textContent
  };
}
const COPIED = [{ result: "connected", next: "copy" }];

test("everybody is chosen at first: no group is asked for, and Copy now keeps nothing", async () => {
  const w = choosing([]);
  assert.deepEqual([w.ways(), w.select()?.hidden, w.doc.activeElement?.textContent], [[true, false], true, "Copy now"]);
  await w.press("Copy now");
  assert.deepEqual([w.calls, w.done], [[], COPIED]);
});

test("one group: read when it is pressed, marked while none is picked, kept before the copy, and who leaves is said", async () => {
  const w = choosing([GROUPS, { state: "connected" }]);
  input(w.doc, '.ck-way input[value="one"]').click();
  assert.deepEqual(w.options(), ["Reading your groups"]);
  await wait();
  assert.deepEqual(w.options(), ["Pick a group", "Candidates (1,180)", "Newsletter"]);
  assert.equal(w.leaves(), "");
  await w.press("Copy now");
  assert.deepEqual([w.select()?.getAttribute("aria-invalid"), w.doc.activeElement], ["true", w.select()]);
  assert.deepEqual([w.calls.length, w.done], [1, []]);
  w.pick("7");
  assert.deepEqual([w.select()?.hasAttribute("aria-invalid"), w.leaves()], [false, "People outside this group leave."]);
  await w.press("Copy now");
  assert.deepEqual([w.calls, w.done], [["{}", '{"id":"7"}'], COPIED]);
});

test("opened on the group in use: it stays without a call, and everybody again is a choice to keep", async () => {
  const w = choosing([GROUPS], { group: { id: "9", label: "Newsletter" } });
  assert.deepEqual([w.ways(), w.options()], [[false, true], ["Newsletter"]]);
  await wait();
  assert.deepEqual([w.select()?.value, w.leaves()], ["9", ""]);
  await w.press("Copy now");
  assert.deepEqual([w.calls, w.done], [["{}"], COPIED]);

  const all = choosing([GROUPS, { state: "connected" }], { group: { id: "9", label: "Newsletter" } });
  await all.choose("all");
  assert.equal(all.leaves(), "", "nobody leaves");
  await all.press("Copy now");
  assert.deepEqual(all.calls, ["{}", '{"id":null}']);

  const gone = choosing([{ state: "connected", groups: [A] }], { group: { id: "9", label: "Newsletter" } });
  await wait();
  assert.deepEqual([gone.select()?.value, gone.options()], ["", ["Pick a group", "Candidates (1,180)"]]);
});

test("a group that is alone is picked by itself; with none, everybody stays chosen; before a first copy nobody leaves", async () => {
  const alone = choosing([{ state: "connected", groups: [A] }], { copied: false });
  await alone.choose("one");
  assert.deepEqual([alone.select()?.value, alone.leaves()], ["7", ""]);
  const none = choosing([{ state: "connected", groups: [] }]);
  await none.choose("one");
  assert.deepEqual([none.ways(), none.place()], [[true, false], "Invented has no group."]);
  await none.press("Copy now");
  assert.deepEqual(none.done, COPIED);
});

test("a missing permission and a silent service: said in place of the box, asked again, and everybody can be copied", async () => {
  const lacks = failed({ code: "refused", missing: ["groups.read"] });
  const w = choosing([lacks, failed({ code: "unavailable" }), new Error("no server"), GROUPS]);
  await w.choose("one");
  assert.deepEqual([w.select()?.hidden, w.tone()], [true, "bad"]);
  assert.match(w.place() ?? "", /^Missing: groups\.readAdd it to the key, then try again\./);
  assert.ok(w.doc.querySelector('[aria-label="Copy groups.read"]'));
  await w.press("Copy now");
  assert.deepEqual([w.done, w.doc.activeElement?.textContent], [[], "Try again"]);
  await w.press("Try again");
  assert.deepEqual([w.place(), w.tone()], ["Invented did not answer.Try again", "wait"]);
  await w.press("Try again");
  assert.equal(w.place(), "Moonshine did not answer.Try again");
  await w.press("Try again");
  assert.deepEqual([w.place(), w.doc.activeElement], ["", w.select()]);

  const everybody = choosing([lacks]);
  await everybody.choose("one");
  await everybody.choose("all");
  assert.equal(everybody.place(), "");
  await everybody.press("Copy now");
  assert.deepEqual(everybody.done, COPIED);
});

test("a choice that is not kept copies nothing: a group deleted meanwhile is read again, a silent server is named", async () => {
  const deleted = { error: { code: "not-found", message: "the CRM has no such group" } };
  const w = choosing([GROUPS, deleted, { state: "connected", groups: [B] }, new Error("no server")]);
  await w.choose("one");
  w.pick("7");
  await w.press("Copy now");
  assert.deepEqual([w.select()?.getAttribute("aria-invalid"), w.options()], ["true", ["Pick a group", "Newsletter"]]);
  w.pick("9");
  await w.press("Copy now");
  assert.deepEqual([w.place(), w.done], ["Moonshine did not answer.", []]);
});

test("a member is not asked which people to copy", () => {
  assert.equal(choosing([], {}, { mayType: false }).doc.querySelector(".ck-choice"), null);
});
