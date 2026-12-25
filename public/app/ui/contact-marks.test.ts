/* How a person may be reached (contact-marks.ts), as the copy of the CRM says it. Invented data only.
   Run: node --test public/app/ui/contact-marks.test.ts */
import assert from "node:assert/strict";
import { type TestContext, beforeEach, test } from "node:test";
import { type FunctionComponent, act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";
import { O01COPY, O01COPYMAKE, start } from "./copy.ts";
import { shared } from "./shared.ts";
import { start as startStore } from "./store.ts";
import { start as startWords } from "./words.ts";

emptyPage();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
Object.assign(shared, { O01: () => ({ real: true, needs: [], open: { i: 0 }, openNeeds: () => [] }) });
/** what a test needs of a person, or of the app */
const part = v => v;
const said = (doNotContact: boolean, noEmail: boolean, noCalls: boolean) => ({ doNotContact, noEmail, noCalls });

/** the server: its marks, who it links to the CRM, its version, and what it was asked */
const server = {
  marks: {},
  inFile: Array<string>(),
  links: {},
  version: "1",
  down: false,
  asked: Array<string[]>(),
  compared: 0
};
const answer = (body: unknown) => new Response(JSON.stringify(body));
start();
startWords();
Object.assign(
  O01COPY,
  O01COPYMAKE({
    mode: "real",
    fetch: async (url, init) => {
      assert.equal(url, "/api/v3/copy/marks");
      if (server.down) return new Response("", { status: 503 });
      const { ids } = JSON.parse(String(init.body));
      server.asked.push(ids);
      const marks = Object.fromEntries(ids.flatMap(id => (id in server.marks ? [[id, server.marks[id]]] : [])));
      return answer({ available: true, version: server.version, marks, inFile: server.inFile });
    }
  })
);
Object.assign(globalThis, {
  fetch: async (url: string, init: RequestInit) => {
    if (url === "/api/screens/inbox") return answer({ data: { items: [] } });
    assert.equal(url, "/api/v3/copy/doubles/check");
    server.compared++;
    const { people } = JSON.parse(String(init.body));
    const results = people.map(({ ref }) => ({ ref, links: ref in server.links ? [{ id: server.links[ref] }] : [] }));
    return answer({ available: true, results });
  }
});
const { canEmail, marksOf, stopOf } = await import("./contact-marks.ts");
const { PersonMarks } = await import("./table/cells.tsx");
const { Contact } = await import("./searches/contact.tsx");
const inbox = await import("./screen-inbox.ts");
/* jsdom opens no window */
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
/* nothing is saved */
history.replaceState(null, "", "/?nostore=1");
startStore();
inbox.start();
const { INBOX } = inbox;
const { NewThread } = await import("./inbox/windows.tsx");
const { Composer } = await import("./inbox/composer.tsx");
const settled = () => new Promise(res => setTimeout(res, 20));
/** the marks once the server answered */
const known = async (K, p) => {
  marksOf(K, p);
  await settled();
  const m = marksOf(K, p);
  await settled();
  return m;
};
beforeEach(() => {
  O01COPY.forget();
  Object.assign(server, { marks: {}, inFile: [], links: {}, down: false, asked: [], compared: 0 });
  server.version += "1";
});

test("someone of the CRM by their record, someone found on the web by the record they are linked to, all asked together", async () => {
  Object.assign(server, {
    marks: { "candidate:1": said(false, true, false), "candidate:2": said(false, true, true) },
    links: { "web-1": "candidate:2" }
  });
  const ada = { id: "a", bo: { id: "candidate:1" } },
    web = { id: "web-1" },
    other = { id: "web-2" };
  const K = part({ P: [ada, web, other, { id: "b", bo: { id: "candidate:9" } }], redraw() {} });
  assert.deepEqual(marksOf(K, part(ada)), said(false, false, false), "nothing is known yet");
  assert.equal(canEmail(K, part(ada)), true);
  await settled();
  assert.deepEqual(marksOf(K, part(ada)), said(false, true, false));
  assert.equal(canEmail(K, part(ada)), false);
  assert.deepEqual(marksOf(K, part(web)), said(false, true, true));
  assert.deepEqual(marksOf(K, part(other)), said(false, false, false));
  assert.equal(canEmail(K, part(other)), true);
  assert.deepEqual(server.asked, [
    ["candidate:1", "candidate:9"],
    ["candidate:1", "candidate:2", "candidate:9"]
  ]);
  await settled();
  assert.deepEqual([server.asked.length, server.compared], [2, 1], "drawn again: nothing is asked twice");
});

test("a mark the app kept stands with those of the copy; one the copy gained since shows once a copy ended", async () => {
  const p = { id: "c", bo: { id: "candidate:3", doNotContact: true } },
    K = part({ P: [p], redraw() {} });
  assert.deepEqual(await known(K, part(p)), said(true, false, false));
  assert.equal(canEmail(K, part(p)), false);
  const q = { id: "d", bo: { id: "candidate:4" } },
    L = part({ P: [q], redraw() {} });
  assert.deepEqual(await known(L, part(q)), said(false, false, false));
  server.marks = { "candidate:4": said(false, true, false) };
  O01COPY.forget();
  assert.deepEqual(await known(L, part(q)), said(false, true, false));
});

test("the copy that does not answer takes no mark away", async () => {
  const p = { id: "e", bo: { id: "candidate:5" } },
    K = part({ P: [p], redraw() {} });
  server.marks = { "candidate:5": said(false, true, false) };
  assert.equal((await known(K, part(p))).noEmail, true);
  server.down = true;
  O01COPY.forget();
  assert.equal((await known(K, part(p))).noEmail, true);
});

test("another copy may bring someone found on the web: they are compared again", async () => {
  const web = { id: "web-7" },
    K = part({ P: [web], redraw() {} });
  assert.equal((await known(K, part(web))).noEmail, false);
  Object.assign(server, {
    version: "of the night",
    marks: { "candidate:7": said(false, true, false) },
    links: { "web-7": "candidate:7" }
  });
  O01COPY.forget();
  assert.equal((await known(K, part(web))).noEmail, true);
});

test("an opt-out only an imported file tells says so, of someone of the CRM and of someone in none", async () => {
  const ada = { id: "f1", bo: { id: "candidate:31" } },
    web = { id: "web-31" },
    K = part({ P: [ada, web, { id: "web-32" }], redraw() {} });
  Object.assign(server, {
    marks: { "candidate:31": { ...said(false, true, false), optOutFile: true } },
    inFile: ["web-31"]
  });
  for (const p of [ada, web]) {
    assert.deepEqual(await known(K, part(p)), { ...said(false, true, false), optOutFile: true });
    assert.equal(stopOf(K, part(p), true), "Opted out of e-mail in an imported file.");
    assert.equal(stopOf(K, part(p), false), "", "LinkedIn stays possible");
  }
  assert.equal(canEmail(K, part(K.P[2])), true);
  server.inFile = [];
  O01COPY.forget();
  assert.equal((await known(K, part(web))).noEmail, false, "the import was undone");
});

test("on screen: none, one or two marks, and Do not contact alone; in a list the two are icons with their names", async () => {
  server.marks = {
    "candidate:11": said(false, true, false),
    "candidate:12": said(false, true, true),
    "candidate:13": said(true, true, true),
    "candidate:14": said(false, false, true)
  };
  const P = [10, 11, 12, 13, 14].map(n => ({ id: `p${n}`, bo: { id: `candidate:${n}` } })),
    K = part({ P, redraw() {} }),
    page = document.createElement("div"),
    root = createRoot(page);
  const draw = (small: boolean) =>
    act(async () => {
      root.render(P.map(p => createElement("p", { key: p.id }, createElement(PersonMarks, { K, p: part(p), small }))));
      await settled();
    });
  await draw(false);
  const words = () => [...page.children].map(p => p.textContent);
  assert.deepEqual(words(), ["", "No e-mail", "No e-mailNo calls", "Do not contact", "No calls"]);
  assert.equal(page.children[0].children.length, 0, "no empty place");
  assert.match(page.innerHTML, /Opted out of e-mail in the CRM\./);
  await draw(true);
  const icons = [...page.children].map(p =>
    [...p.querySelectorAll("[role=img]")].map(i => i.getAttribute("aria-label"))
  );
  assert.deepEqual(icons, [[], ["No e-mail"], ["No e-mail", "No calls"], [], ["No calls"]]);
  assert.equal(words()[3], "Do not contact");
  await act(async () => root.unmount());
});

/** draws a part until what the server says is there, and answers its element */
const drawn = async (t: TestContext, view: FunctionComponent) => {
  const page = document.body.appendChild(document.createElement("div")),
    root = createRoot(page);
  t.after(async () => {
    await act(async () => root.unmount());
    page.remove();
  });
  await act(async () => {
    root.render(createElement(view));
    await settled();
  });
  return page;
};
/** three people of the CRM, whose marks are known: opted out of e-mail, "Do not contact", and one with none */
const three = async () => {
  server.marks = { "candidate:21": said(false, true, false), "candidate:22": said(true, false, false) };
  const P = ["Ada", "Bea", "Cleo"].map((name, i) => ({
    id: `p${i}`,
    name,
    short: name,
    contact: { workEmail: `${name}@example.com`, mobilePhone: "+44 7700 900123" },
    bo: { id: `candidate:2${i + 1}` }
  }));
  const K = part({ P, T: { members: [] }, idx: p => P.indexOf(p), first: p => p.short, redraw() {}, toast() {} });
  for (const p of P) await known(K, p);
  /* the Inbox reads its conversations once */
  inbox.O01INBOX.threads(K);
  await settled();
  return K;
};

test("a new conversation starts on a channel that is allowed, and the e-mail choice is off with its reason", async t => {
  const K = await three();
  for (const [at, starts, off] of [
    [0, "li", { li: false, rec: false, ol: true }],
    [1, "li", { li: true, rec: true, ol: true }],
    [2, "ol", { li: false, rec: false, ol: false }]
  ] as const) {
    INBOX.newThread(K, at);
    const nt = INBOX.Q.nt;
    assert.ok(nt);
    assert.equal(nt.ch, starts, K.P[at].name);
    const page = await drawn(t, () => createElement(NewThread, { K, nt }));
    const box = (ch: string) =>
      [...(page.ownerDocument.querySelectorAll<HTMLElement>(`[data-s-ntch="${ch}"]`) ?? [])].at(-1);
    for (const [ch, no] of Object.entries(off)) {
      const input = box(ch)?.querySelector("input");
      assert.equal(!!input?.disabled, no, `${K.P[at].name} on ${ch}`);
    }
    if (at === 0) assert.match(box("ol")?.textContent ?? "", /Opted out of e-mail in the CRM\./);
    if (at === 1) assert.match(box("li")?.textContent ?? "", /Marked Do not contact in the CRM\./);
  }
});

test("an e-mail to someone who opted out cannot be sent, and what was typed stays; on LinkedIn it can", async t => {
  const K = await three();
  for (const [at, ch, off, words] of [
    [0, "ol", true, /Opted out of e-mail in the CRM\./],
    [0, "li", false, /dry run/i],
    [1, "li", true, /Marked Do not contact in the CRM\./],
    [2, "ol", false, /dry run/i]
  ] as const) {
    INBOX.Q.nt = { p: at, ch, need: 0 };
    INBOX.startThread(K);
    const talk = INBOX.thread(INBOX.Q.sel);
    assert.ok(talk);
    INBOX.write(talk.id, "Invented answer.");
    const page = await drawn(t, () => createElement(Composer, { K, t: talk }));
    const button = page.querySelector("[data-s-send]");
    assert.equal(button?.getAttribute("aria-disabled") === "true", off, `${K.P[at].name} on ${ch}`);
    assert.match(page.textContent ?? "", words);
    assert.equal(INBOX.send(K, talk), !off, "nor with the keys");
    if (off) assert.equal(page.querySelector("textarea")?.value, "Invented answer.");
  }
});

test("an e-mail address of someone who opted out is text, no link opens a mail program; their phone stays a link", async t => {
  const K = await three(),
    of = p => drawn(t, () => createElement(Contact, { K, S: part({ runId: "" }), p }));
  const ada = await of(K.P[0]),
    cleo = await of(K.P[2]);
  assert.match(ada.textContent ?? "", /Ada@example\.com/);
  assert.deepEqual([ada.querySelectorAll("[href^=mailto]").length, ada.querySelectorAll("[href^=tel]").length], [0, 1]);
  assert.equal(cleo.querySelectorAll("[href^=mailto]").length, 1);
});
