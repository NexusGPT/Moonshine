/* The line above People that can undo the last import (last.tsx), and the people this page lets go with it (people/copy.ts letGo).
   Invented data only. Run: node --test public/app/ui/import/last.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { O01COPY, O01COPYMAKE, start as startCopy } from "../copy.ts";
import { shared } from "../shared.ts";
import { start as startStore } from "../store.ts";
import { start as startWords } from "../words.ts";

emptyPage();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, CustomEvent: window.CustomEvent });
history.replaceState(null, "", "/?nostore=1");
startWords();
startStore();
startCopy();
Object.assign(shared, { O01: () => ({ real: true, needs: [], open: { i: 0 }, openNeeds: () => [] }) });
Object.assign(O01COPY, O01COPYMAKE({ mode: "real" }));
const { LastImportLine } = await import("./last.tsx");
const { letGo } = await import("../people/copy.ts");
const { APP } = await import("../../_kit/app.ts");
const { Q, load, mine } = await import("../people/members.ts");
/** what a test needs of the app */
const part = v => v;

const settled = () => new Promise(r => setTimeout(r, 20));

test("the line says what came from which file; a failed undo leaves Undo, a done one says who stays", async () => {
  const server: { last: object | null; status: number } = {
    last: { id: "0a1b2c3d", file: "people.csv", added: 240, optOuts: 0 },
    status: 500
  };
  const asked: string[] = [];
  Object.assign(globalThis, {
    fetch: async (url: string, init: RequestInit) => {
      asked.push(`${init.method ?? "GET"} ${url}`);
      if (url.endsWith("/last")) return Response.json({ last: server.last });
      if (server.status !== 200) return Response.json({}, { status: server.status });
      server.last = null;
      return Response.json({ removed: 239, stay: 1, left: [] });
    }
  });
  const page = document.body.appendChild(document.createElement("div")),
    root = createRoot(page);
  await act(async () => {
    root.render(createElement(LastImportLine));
    await settled();
  });
  const words = () => page.querySelector(".nc-line > span")?.textContent;
  const press = () =>
    act(async () => {
      page.querySelector("button")?.focus();
      page.querySelector("button")?.click();
      await settled();
    });
  assert.equal(words(), "240 people added from people.csv");
  await press();
  assert.equal(words(), "The import was not undone. Try again.");
  assert.equal(page.querySelector("button")?.getAttribute("aria-label") ?? "", "Undo the import");
  server.status = 200;
  await press();
  assert.equal(words(), "239 people removed. 1 stays: they are in a need or a conversation.");
  assert.equal(page.querySelector("button"), null);
  assert.equal(document.activeElement, page.querySelector("[data-im-last]"), "the focus stays with the line");
  assert.equal(asked.filter(a => a.startsWith("POST")).length, 2);
  await act(async () => root.unmount());
});

test("the people of the app who were of the import go, and the marks of the others stay on the others", () => {
  const line = "candidate:file-0a1b2c3d-2",
    P = [
      { id: "a" },
      { id: line, bo: { id: line } },
      { id: "pdl-1", bo: { id: "candidate:file-0a1b2c3d-3" } },
      { id: "b" },
      { id: "candidate:7", bo: { id: "candidate:7" } }
    ],
    K = Object.assign(APP ?? {}, part({ P, redraw() {} }));
  Object.assign(mine(), {
    removed: { b: { why: "x", at: "today", left: 30 } },
    added: [{ id: line, bo: { id: line } }]
  });
  Q.last = "loaded";
  load(K);
  assert.deepEqual([...Q.removed.keys()], [3]);
  letGo(K, new Set([line, "candidate:file-0a1b2c3d-3"]));
  assert.deepEqual(K.P, [{ id: "a" }, { id: "pdl-1" }, { id: "b" }, { id: "candidate:7", bo: { id: "candidate:7" } }]);
  assert.deepEqual([...Q.removed.keys()], [2], "the same person, in their new place");
  assert.deepEqual(mine().added, []);
});
