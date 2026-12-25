/* How the copy of a CRM is drawn, started and followed (public/app/ui/crm-copy-state.ts), on a fake server and a fake clock.
   Invented figures. Run: node --test public/app/ui/crm-copy-state.test.ts */
import assert from "node:assert/strict";
import { mock, test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import type { CopyEnded, CopyState } from "../../../src/contracts/setup.ts";
import {
  copyFollower,
  copySaid,
  copyView,
  homeSaid,
  keepRefusedStart,
  lineView,
  mayStop,
  pastCopy
} from "./crm-copy-state.ts";

const copyIs = (state: CopyState["state"], people = 0): CopyState => ({ state, people, at: null });
const seen = (copy: CopyState | "unread" | null) => {
  const v = copyView(copy, "The app");
  return [v.icon, v.tone, v.words, v.act, v.main];
};
const does = { start() {}, again() {} };
/** today at this hour, and yesterday */
const today = (h: number, days = 0) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - days, h, 10).toISOString();
};

test("each state of a copy has its icon, its tone, its words and the one thing to do", () => {
  assert.deepEqual(seen(copyIs("none")), ["database", "", "", "copy", true]);
  assert.deepEqual(seen(copyIs("copying", 1240)), ["loader", "", "1,240 people", "copy", false]);
  assert.deepEqual(seen(copyIs("copying", 1)), ["loader", "", "1 person", "copy", false]);
  assert.deepEqual(seen(copyIs("whole", 1240)), ["check", "good", "Copied", "copy", false]);
  assert.deepEqual(seen(copyIs("whole", 0)), seen(copyIs("whole", 1240)), "a CRM with nobody in it was copied whole");
  assert.deepEqual(seen(copyIs("partial", 900)), ["circle-alert", "warn", "Copied in part", "copy", true]);
  assert.deepEqual(seen(copyIs("stopped", 900)), ["circle-alert", "warn", "The copy stopped.", "copy", true]);
  assert.deepEqual(seen(copyIs("refused", 900)), ["key-round", "bad", "Key refused", "reconnect", true]);
  assert.deepEqual(seen("unread"), ["cloud-off", "warn", "The app did not answer.", "read", true]);
  assert.deepEqual(seen(null), ["database", "", "", null, false], "nothing known yet");
});

test("a list that is gone is named with its CRM, before anything else, and an administrator changes it", () => {
  const gone = { ...copyIs("group-gone"), group: "Candidates", hold: { people: 12, clients: 0 } };
  const said = copySaid(lineView(gone, "The app", "Folio"), true, does);
  assert.deepEqual(
    [said.words, said.tone, said.act?.says, said.act?.connect],
    ["The list Candidates is no longer in Folio.", "bad", "Change", "crm"]
  );
  const change = () => {};
  const act = copySaid(copyView(gone, "The app"), true, { ...does, change }).act;
  assert.deepEqual([act?.press, act?.connect], [change, undefined], "the CRM's row opens its own window");
  const home = homeSaid({ ...gone, whole: today(6) }, true, does, false, "Folio");
  assert.deepEqual(
    [home?.words, home?.act?.says],
    ["The list Candidates is no longer in Folio. Last full copy 06:10.", "Change"]
  );
  const member = copySaid(lineView(copyIs("group-gone"), "The app"), false, does);
  assert.deepEqual(
    [member.words, member.act],
    ["The list to copy is no longer in the CRM. An administrator chooses another one.", undefined]
  );
});

test("who the copy kept is one line on the CRM's row, with an administrator's button; a list says only how its copy went", () => {
  const line = (more: Partial<CopyState>, admin = true, state: CopyState["state"] = "whole") => {
    const said = copySaid(lineView({ ...copyIs(state, 3), ...more }, "The app"), admin, does);
    return [said.icon, said.tone, said.words, ...(said.hold ? ["remove"] : []), said.act?.says];
  };
  const hold = { people: 245, clients: 0 };
  assert.deepEqual(line({ hold }), [
    "user-minus",
    "warn",
    "The CRM lists 245 fewer people. Nobody was removed.",
    "remove",
    "Copy now"
  ]);
  assert.equal(
    line({ hold: { people: 1245, clients: 12 } })[2],
    "The CRM lists 1,245 fewer people and 12 fewer clients. Nothing was removed."
  );
  assert.equal(line({ hold: { people: 0, clients: 12 } })[2], "The CRM lists 12 fewer clients. Nothing was removed.");
  assert.equal(line({ hold: { people: 1, clients: 0 } })[2], "The CRM lists 1 fewer person. Nobody was removed.");
  assert.equal(line({ hold }, false)[3], undefined, "a member reads it");

  const empty = (people: number, clients: number, requests: number) => ({ empty: { people, clients, requests } });
  assert.deepEqual(line(empty(248, 0, 0)).slice(2), ["The CRM lists no people. Your 248 were kept.", "Copy now"]);
  assert.equal(line(empty(0, 6, 3))[2], "The CRM lists no clients. Your 6 were kept.", "the first that is true");
  assert.equal(line(empty(0, 0, 1))[2], "The CRM lists no requests. Your 1 was kept.");
  assert.equal(line(empty(248, 0, 0), false)[3], undefined);

  assert.equal(line({ hold }, true, "partial")[3], "remove");
  assert.equal(line({ hold }, true, "copying")[2], "Copying 3 people");
  assert.equal(line({ hold }, true, "refused")[2], "Key refused");
  assert.equal(copyView({ ...copyIs("whole", 3), hold }, "The app").words, "Copied");
});

test("a copy that is not whole never shows the check, and ends with the last full copy when there was one", () => {
  const now = { at: today(6), whole: today(6, 1) },
    last = "Last full copy yesterday 06:10.";
  const view = (state: CopyState["state"], more: Partial<CopyState> = now) => {
    const v = copyView({ ...copyIs(state, 9), ...more }, "The app");
    return [v.icon, v.words];
  };
  assert.deepEqual(view("whole"), ["check", "Copied 06:10"]);
  assert.deepEqual(view("partial"), ["circle-alert", `Copied in part 06:10. ${last}`]);
  assert.deepEqual(view("partial", { at: today(6) }), ["circle-alert", "Copied in part 06:10"]);
  assert.deepEqual(view("stopped"), ["circle-alert", `The copy stopped. ${last}`]);
  assert.deepEqual(view("refused"), ["key-round", `Key refused. ${last}`]);
  assert.deepEqual(view("waiting", { ...now, why: "unavailable" }), ["cloud-off", `Trying again. ${last}`]);
  assert.deepEqual(view("waiting", { ...now, why: "rate-limited" }), ["clock", `Trying again. ${last}`]);
  assert.deepEqual(view("waiting", { why: "unavailable" }), ["cloud-off", "Trying again."]);
});

test("a whole copy says what it brought, one and many, and nobody; the first words alone take the tone", () => {
  const said = (people: number, clients: number, requests: number) =>
    copySaid(
      lineView({ ...copyIs("whole", 9), at: today(6), lines: { people, clients, requests } }, "The app"),
      true,
      does
    );
  assert.equal(said(1248, 6, 6).words, "Copied 06:10. 1,248 people, 6 clients, 6 requests.");
  assert.equal(said(1, 1, 1).words, "Copied 06:10. 1 person, 1 client, 1 request.");
  assert.equal(said(0, 0, 0).words, "Copied 06:10. 0 people, 0 clients, 0 requests.");
  assert.equal(said(2, 2, 2).lead, "Copied 06:10");
  const partial = { ...copyIs("partial", 9), at: today(6), whole: today(6, 1) };
  assert.equal(copySaid(copyView(partial, "The app"), true, does).lead, "Copied in part 06:10");
});

test("a past copy says how it ended and what it did with each list", () => {
  const past = (state: CopyEnded["state"], more: Partial<CopyEnded> = {}) => {
    const { how, more: said } = pastCopy({ at: today(6), state, objects: {}, ...more });
    return [how, said];
  };
  const none = { read: 0, gone: 0, failed: 0 };
  const objects = { people: { read: 248, gone: 2, failed: 1 }, clients: { ...none, read: 1 }, requests: none };
  assert.deepEqual(past("whole", { objects }), [
    "copied",
    "248 people, 2 gone, 1 could not be read. 1 client. 0 requests."
  ]);
  assert.deepEqual(past("partial", { objects: { ...objects, clients: { ...none, cut: true } } }), [
    "copied in part",
    "248 people, 2 gone, 1 could not be read. 0 clients, and the rest was not read."
  ]);
  assert.deepEqual(past("stopped", { objects: { people: { ...none, read: 120 }, clients: none } }), [
    "the copy stopped",
    "120 people."
  ]);
  assert.deepEqual(past("refused", { objects: { people: none } }), [
    "the copy was refused",
    "The CRM refused the key."
  ]);
  assert.equal(past("refused", { missing: ["a.read", "b.read"] })[1], "The key had no permission for a.read, b.read.");
  assert.deepEqual(past("group-gone"), ["the copy stopped", "The list to copy was no longer in the CRM."]);
});

test("Home says one line: a refused key, then who was kept, then a day with no whole copy; an outage before that is no news", () => {
  const hold = { people: 245, clients: 0 },
    old = { whole: today(6, 1), late: true } as const;
  const home = (state: CopyState["state"], more: Partial<CopyState> = {}, admin = true) => {
    const said = homeSaid({ ...copyIs(state, 9), ...more }, admin, does, false, "Folio");
    return said && [said.icon, said.tone, said.words, said.hold ? "remove" : (said.act?.connect ?? said.act?.says)];
  };
  assert.deepEqual(home("refused", { ...old, hold }), [
    "key-round",
    "bad",
    "Folio refused the key. Last full copy yesterday 06:10.",
    "crm"
  ]);
  assert.equal(home("refused")?.[2], "Folio refused the key.");
  assert.deepEqual(home("refused", old, false)?.slice(2), [
    "Folio refused the key. Last full copy yesterday 06:10. An administrator connects it.",
    undefined
  ]);
  assert.deepEqual(
    home("refused", { missing: ["deals.read"] }),
    ["lock", "bad", "Folio needs one more permission: deals.read.", "crm"],
    "the key itself works"
  );
  assert.equal(
    home("refused", { missing: ["a.read", "b.read"] })?.[2],
    "Folio needs 2 more permissions: a.read, b.read."
  );
  assert.equal(home("waiting", { ...old, hold })?.[3], "remove");
  for (const state of ["waiting", "partial", "stopped"] as const) {
    assert.deepEqual(
      home(state, old),
      ["clock", "warn", "The CRM was last copied yesterday 06:10.", "Copy now"],
      state
    );
    assert.equal(home(state, { whole: today(6, 1) }), null, `${state}, less than a day`);
  }
  assert.equal(home("waiting", old, false)?.[3], "Copy now", "a member may copy");
  assert.equal(home("copying"), null);
});

test("Stop is offered to who may stop the copy: the night's is the administrator's", () => {
  assert.deepEqual(
    ["nightly", "manual", "first"].map(kind => mayStop({ kind }, false)),
    [false, true, true]
  );
  assert.equal(mayStop({ kind: "nightly" }, true), true);
  const again = { kind: "first", progress: { scheduled: true } };
  assert.deepEqual([mayStop(again, false), mayStop(again, true)], [false, true], "the first copy, made again at night");
});

test("what an icon says to the eye is there in words, a running copy's button waits, and only an administrator reconnects", () => {
  const said = (copy: CopyState, admin = true) => copySaid(copyView(copy, "The app"), admin, does);
  assert.equal(said(copyIs("none")).words, "Nothing copied yet");
  assert.equal(said(copyIs("copying", 2)).words, "Copying 2 people");
  assert.equal(
    said(copyIs("copying")).words,
    "Copying",
    "nobody read yet: no figure that would be wrong a moment later"
  );
  assert.equal(said(copyIs("copying", 2)).act?.busy, true);
  assert.equal(said(copyIs("whole", 2)).words, "Copied");
  assert.equal(said(copyIs("refused")).act?.connect, "crm");
  assert.equal(said(copyIs("refused"), false).act, undefined);
});

test("a whole copy says that it is made again each day, only where the server says so", () => {
  const whole = copyIs("whole", 2),
    lines = { people: 2, clients: 1, requests: 0 };
  assert.equal(
    copyView({ ...whole, lines, daily: true }, "The app").words,
    "Copied. 2 people, 1 client, 0 requests. Copied again each day."
  );
  assert.equal(copyView({ ...whole, daily: true }, "The app").words, "Copied. Copied again each day.");
  assert.doesNotMatch(copyView({ ...whole, lines }, "The app").words, /each day/);
  assert.doesNotMatch(copyView({ ...copyIs("partial"), daily: true }, "The app").words, /each day/);
});

const tick = () => new Promise(r => setImmediate(r));
const answer = (state: string, people = 0, more = {}) => ({
  available: true,
  copy: { state, people, at: null },
  ...more
});
function followed(t: TestContext, { started = { started: true } }: { started?: object | null } = {}) {
  const dom = new JSDOM(`<!doctype html><body></body>`, { url: "http://localhost/" });
  let reloads = 0;
  const names = {
    document: dom.window.document,
    sessionStorage: dom.window.sessionStorage,
    location: { reload: () => reloads++ }
  };
  const before = Object.keys(names).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
  for (const [k, value] of Object.entries(names))
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  mock.timers.enable({ apis: ["setTimeout"] });
  const asked: string[] = [];
  const at: { here: boolean; answer: object | null; redraws: number } = {
    here: true,
    answer: answer("copying", 3),
    redraws: 0
  };
  const fetchMock = mock.method(globalThis, "fetch", async (url: string, init?: { method?: string }) => {
    asked.push(`${init?.method ?? "GET"} ${url}`);
    const said = init?.method ? started : at.answer;
    if (!said) throw new TypeError("no answer");
    return Response.json(said);
  });
  t.after(() => {
    mock.timers.reset();
    fetchMock.mock.restore();
    for (const [k, was] of before)
      if (was) Object.defineProperty(globalThis, k, was);
      else Reflect.deleteProperty(globalThis, k);
  });
  const copy = copyFollower({ redraw: () => at.redraws++, here: () => at.here });
  const pass = async (ms: number) => {
    for (let s = 0; s < Math.max(1, ms / 1000); s++) {
      mock.timers.tick(Math.min(ms, 1000));
      for (let i = 0; i < 4; i++) await tick();
    }
  };
  const now = () => {
    const c = copy.now();
    return c && c !== "unread" ? [c.state, c.people] : c;
  };
  const told = (role: string) => {
    const all = [...dom.window.document.querySelectorAll(`[role="${role}"]`)];
    assert.ok(all.length <= 1, "one place says it");
    return all[0]?.textContent ?? "";
  };
  return { copy, asked, at, pass, now, told, reloads: () => reloads, document: dom.window.document };
}

test("a page that is drawn again and again follows a copy once, each second, until it ends", async t => {
  const f = followed(t);
  f.copy.follow();
  f.copy.follow();
  await f.pass(0);
  assert.equal(f.asked.length, 1);
  assert.deepEqual(f.now(), ["copying", 3]);
  await f.pass(1000);
  f.at.answer = answer("whole", 9);
  await f.pass(1000);
  assert.equal(f.asked.length, 3);
  assert.deepEqual(f.now(), ["whole", 9]);
  f.copy.follow();
  await f.pass(60_000);
  assert.equal(f.asked.length, 3, "an ended copy is not asked about again");
});

test("the page is read again once the sample left with a first copy, never over what somebody types", async t => {
  for (const [kind, typed, ends, reloads] of [
    ["first", "", "whole", 1],
    ["first", "A note", "whole", 0],
    ["first", "", "partial", 0],
    ["manual", "", "whole", 0],
    ["nightly", "", "whole", 0]
  ] as const)
    await t.test(`${kind}, ${ends}${typed && ", a box holds text"}`, async t => {
      const f = followed(t);
      const box = f.document.createElement("textarea");
      box.value = typed;
      f.document.body.append(box);
      f.at.answer = answer("copying", 3, { run: { kind } });
      f.copy.follow();
      await f.pass(0);
      f.at.answer = answer(ends, 9);
      await f.pass(1000);
      assert.equal(f.reloads(), reloads);
    });
});

test("nothing is asked once the screen was left, and the copy is followed again when it is opened", async t => {
  const f = followed(t);
  f.copy.follow();
  await f.pass(0);
  f.copy.leave();
  await f.pass(60_000);
  assert.equal(f.asked.length, 1);
  f.copy.follow();
  await f.pass(0);
  assert.equal(f.asked.length, 2);
  f.at.here = false;
  await f.pass(60_000);
  assert.equal(f.asked.length, 2, "a page that is gone stops by itself");
});

test("progress that cannot be read: the figure goes, the spinner stays for 30 seconds, then the app did not answer", async t => {
  const f = followed(t);
  f.copy.follow();
  await f.pass(0);
  f.at.answer = null;
  await f.pass(1000);
  assert.deepEqual(f.now(), ["copying", 0]);
  await f.pass(28_000);
  assert.deepEqual(f.now(), ["copying", 0], "29 seconds");
  await f.pass(2000);
  assert.equal(f.now(), "unread", "31 seconds");
  assert.equal(f.told("alert"), "The app did not answer.");
  const asked = f.asked.length;
  await f.pass(10_000);
  assert.equal(f.asked.length, asked, "it waits for Try again");
  f.at.answer = answer("copying", 40);
  f.copy.again();
  assert.deepEqual([f.told("status"), f.told("alert")], ["Copying", ""]);
  assert.deepEqual(f.now(), ["copying", 0]);
  await f.pass(0);
  assert.deepEqual(f.now(), ["copying", 40]);
  assert.ok(
    f.asked.every(a => a === "GET /api/v3/crm-sync"),
    "the progress is read, the key is not tested"
  );
});

test("a server that takes the question and never answers counts as no answer too", async t => {
  const f = followed(t);
  mock.method(globalThis, "fetch", () => new Promise(() => {}));
  f.copy.follow();
  await f.pass(29_000);
  assert.notEqual(f.now(), "unread");
  await f.pass(2000);
  assert.equal(f.now(), "unread");
});

test("an answer that is not one says nothing: no check over it", async t => {
  const f = followed(t);
  for (const odd of [{ available: true }, answer("finished", 3), { available: true, copy: { state: "whole" } }, []]) {
    f.at.answer = odd;
    f.copy.leave();
    f.copy.follow();
    await f.pass(0);
    assert.deepEqual(f.now(), ["copying", 0], JSON.stringify(odd));
  }
  f.at.answer = { available: false, reason: "no CRM is connected" };
  await f.pass(1000);
  assert.equal(f.now(), null);
});

test("the start and the end are said once to a screen reader, the figures never; a failure is one alert", async t => {
  const f = followed(t);
  await f.copy.start();
  assert.deepEqual(f.asked.slice(0, 1), ["POST /api/v3/crm-sync/start"]);
  assert.deepEqual([f.told("status"), f.told("alert")], ["Copying", ""]);
  await f.pass(3000);
  assert.equal(f.told("status"), "Copying");
  f.at.answer = answer("whole", 1240);
  await f.pass(1000);
  assert.deepEqual([f.told("status"), f.told("alert")], ["Copied: 1,240 people", ""]);
  f.at.answer = answer("copying", 2);
  await f.copy.start();
  await f.pass(0);
  f.at.answer = answer("partial", 2);
  await f.pass(1000);
  assert.deepEqual([f.told("status"), f.told("alert")], ["", "Copied in part"]);
});

test("a copy that ends with people on hold says so, once, to a screen reader", async t => {
  const f = followed(t);
  f.copy.follow();
  await f.pass(0);
  f.at.answer = { available: true, copy: { state: "whole", people: 3, at: null, hold: { people: 245, clients: 0 } } };
  await f.pass(1000);
  assert.equal(f.told("alert"), "The CRM lists 245 fewer people. Nobody was removed.");
  const c = f.copy.now();
  assert.deepEqual(c && c !== "unread" && c.hold, { people: 245, clients: 0 });
});

test("a copy that ended before the screen was opened is drawn, not announced", async t => {
  const f = followed(t);
  f.at.answer = answer("stopped", 12);
  f.copy.follow();
  await f.pass(0);
  assert.deepEqual([f.now(), f.told("alert")], [["stopped", 12], ""]);
});

test("a start that was refused, or that nobody answered, reads as a copy that stopped, also after the page was read again", async t => {
  for (const started of [{ started: false, reason: "not-connected" }, { available: false }, null]) {
    const f = followed(t, { started });
    f.at.answer = answer("whole", 7);
    await f.copy.start();
    assert.deepEqual([f.now(), f.told("alert")], [["stopped", 0], "The copy stopped."]);
    keepRefusedStart();
    assert.equal(sessionStorage.length, 1);
    f.copy.leave();
    f.copy.follow();
    assert.equal(sessionStorage.length, 0, "kept for the next page, once");
    await f.pass(0);
    assert.deepEqual(f.now(), ["stopped", 7], "the last copy does not take its place");
    mock.timers.reset();
    mock.restoreAll();
  }
});

test("a copy that runs already is followed, and a start that works makes an earlier refusal old", async t => {
  const f = followed(t, { started: { started: false, reason: "already-running" } });
  await f.copy.start();
  await f.pass(0);
  assert.deepEqual(f.now(), ["copying", 3]);
  f.at.answer = answer("whole", 9);
  await f.pass(1000);
  assert.deepEqual(f.now(), ["whole", 9]);
});

test("the copies that ended are there for the History while another runs", async t => {
  const f = followed(t);
  const history = [{ at: "2026-12-24T10:00:00Z", state: "partial", objects: {} }];
  assert.deepEqual(f.copy.history(), []);
  f.at.answer = answer("copying", 3, { history });
  f.copy.follow();
  await f.pass(0);
  assert.deepEqual(f.copy.history(), history);
});

test("a paused copy is known to every page, and looked at each minute until it went on", async t => {
  const f = followed(t);
  f.at.answer = answer("waiting", 200);
  f.copy.follow();
  await f.pass(0);
  assert.deepEqual([f.now(), f.asked.length], [["waiting", 200], 1]);
  await f.pass(59_000);
  assert.equal(f.asked.length, 1);
  f.at.answer = answer("whole", 248);
  await f.pass(1000);
  assert.deepEqual([f.now(), f.asked.length], [["whole", 248], 2]);
});
