/* How a person may be reached (contact-marks.ts), as the copy of the CRM says it. Invented data only.
   Run: node --test public/app/ui/contact-marks.test.ts */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";
import { O01COPY, O01COPYMAKE, start } from "./copy.ts";
import { shared } from "./shared.ts";
import { start as startWords } from "./words.ts";

emptyPage();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
Object.assign(shared, { O01: () => ({ real: true, needs: [] }) });
/** what a test needs of a person, or of the app */
const part = v => v;
const said = (doNotContact: boolean, noEmail: boolean, noCalls: boolean) => ({ doNotContact, noEmail, noCalls });

/** the server: its marks, who it links to the CRM, its version, and what it was asked */
const server = {
  marks: {},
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
      return answer({ available: true, version: server.version, marks });
    }
  })
);
Object.assign(globalThis, {
  fetch: async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/v3/copy/doubles/check");
    server.compared++;
    const { people } = JSON.parse(String(init.body));
    const results = people.map(({ ref }) => ({ ref, links: ref in server.links ? [{ id: server.links[ref] }] : [] }));
    return answer({ available: true, results });
  }
});
const { canEmail, marksOf } = await import("./contact-marks.ts");
const { PersonMarks } = await import("./table/cells.tsx");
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
  Object.assign(server, { marks: {}, links: {}, down: false, asked: [], compared: 0 });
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
  const K = part({ P: [ada, web, other, { id: "b", bo: { id: "candidate:9" } }] });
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
    K = part({ P: [p] });
  assert.deepEqual(await known(K, part(p)), said(true, false, false));
  assert.equal(canEmail(K, part(p)), false);
  const q = { id: "d", bo: { id: "candidate:4" } },
    L = part({ P: [q] });
  assert.deepEqual(await known(L, part(q)), said(false, false, false));
  server.marks = { "candidate:4": said(false, true, false) };
  O01COPY.forget();
  assert.deepEqual(await known(L, part(q)), said(false, true, false));
});

test("the copy that does not answer takes no mark away", async () => {
  const p = { id: "e", bo: { id: "candidate:5" } },
    K = part({ P: [p] });
  server.marks = { "candidate:5": said(false, true, false) };
  assert.equal((await known(K, part(p))).noEmail, true);
  server.down = true;
  O01COPY.forget();
  assert.equal((await known(K, part(p))).noEmail, true);
});

test("another copy may bring someone found on the web: they are compared again", async () => {
  const web = { id: "web-7" },
    K = part({ P: [web] });
  assert.equal((await known(K, part(web))).noEmail, false);
  Object.assign(server, {
    version: "of the night",
    marks: { "candidate:7": said(false, true, false) },
    links: { "web-7": "candidate:7" }
  });
  O01COPY.forget();
  assert.equal((await known(K, part(web))).noEmail, true);
});

test("on screen: none, one or two marks, and Do not contact alone; in a list the two are icons with their names", async () => {
  server.marks = {
    "candidate:11": said(false, true, false),
    "candidate:12": said(false, true, true),
    "candidate:13": said(true, true, true),
    "candidate:14": said(false, false, true)
  };
  const P = [10, 11, 12, 13, 14].map(n => ({ id: `p${n}`, bo: { id: `candidate:${n}` } })),
    K = part({ P }),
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
