/* Where a person comes from, on People: someone of an imported file is told apart from the CRM's (members.ts, copy.ts, people.tsx).
   Invented data only. Run: node --test public/app/ui/people/source.test.ts */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { start as startKit } from "../../_kit/app.ts";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { O01COPY, O01COPYMAKE, start as startCopy } from "../copy.ts";
import { shared } from "../shared.ts";
import { start as startStore } from "../store.ts";
import { start as startWords } from "../words.ts";

emptyPage();
history.replaceState(null, "", "/?nostore=1");
startWords();
startStore();
startCopy();
Object.assign(shared, { O01: () => ({ real: true, needs: [], open: { i: 0 }, openNeeds: () => [] }) });
const asked: { sources?: string[]; ids?: string[]; limit?: number }[] = [];
Object.assign(
  O01COPY,
  O01COPYMAKE({
    mode: "real",
    fetch: async (url, init) => {
      if (!url.endsWith("/people")) return Response.json({ available: true });
      const q = JSON.parse(String(init.body));
      asked.push(q);
      const total = { file: 2, crm: 180 }[String(q.sources)] ?? 182;
      return Response.json({ available: true, total, people: [] });
    }
  })
);
const { Totals } = await import("./people.tsx");
const { CP, remote } = await import("./copy.ts");
const { inCrm, mode, sourceOf, sourceOfRow } = await import("./members.ts");
/** what a test needs of the app */
const part = v => v;
const FILE = "candidate:file-0a1b2c3d-2",
  P = [
    { id: FILE, src: "crm", bo: { id: FILE } },
    { id: "candidate:7", src: "crm", bo: { id: "candidate:7" } },
    { id: "typed-1", name: "Typed", positions: [], skills: [] }
  ],
  K = part({ P, redraw() {}, stage: () => "" });
for (const id of ["app", "view", "toast"])
  document.body.appendChild(Object.assign(document.createElement("div"), { id }));
Object.assign(shared, { DATA: { people: P, criteria: [] } });
startKit();
beforeEach(() => {
  mode.copy = true;
  asked.length = 0;
  O01COPY.forget();
  CP.st = part({ counts: { candidate: 182, resource: 0, file: 2 } });
});
const question = (sources: string[]) => ({
  q: "",
  f: sources.length ? [{ c: "src", op: "in", v: sources }] : [],
  sort: [{ k: "name", d: 1 }],
  view: "all"
});
const settled = () => new Promise(r => setTimeout(r, 20));

test("someone of a file is not in the CRM, and their source says so", () => {
  assert.deepEqual(
    P.map(p => [inCrm(K, part(p)), sourceOf(K, part(p))]),
    [
      [false, "file"],
      [true, "CRM"],
      [false, "search"]
    ]
  );
  assert.equal(sourceOfRow(K, part({ id: FILE, line: { fromFile: true } })), "file");
  assert.equal(sourceOfRow(K, part({ id: "candidate:7", line: { fromFile: false } })), "CRM");
});

test("the head counts the CRM's people and the file's apart, and everybody together", () => {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(createElement(Totals, { K }));
  assert.equal(page.textContent, "183 peopleSources: CRM 180 · File 2 · People search 1");
});

test("the filter asks the copy for that source, and the part of the table is named after it", async () => {
  const rows = async (sources: string[]) => {
    remote.ask(part(question(sources)));
    await settled();
    const q = asked.filter(a => a.limit).at(-1);
    return [q?.sources, q?.ids, CP.own.length];
  };
  const partOf = () => remote.parts()?.of(part({ line: {} }));
  assert.deepEqual(await rows(["File"]), [["file"], undefined, 0]);
  assert.deepEqual(await rows(["CRM", "File"]), [["crm", "file"], undefined, 0]);
  assert.deepEqual(await rows([]), [undefined, undefined, 1]);
  assert.equal(partOf(), "In the CRM or from a file");
  const own = await rows(["People search"]);
  assert.deepEqual(own, [[], ["none:0"], 1], "nobody of the copy");
  CP.st = part({ counts: { candidate: 180, resource: 0, file: 0 } });
  await rows([]);
  assert.equal(partOf(), "In the CRM");
});

test("the values of the filter carry how many each holds", async () => {
  assert.deepEqual(await remote.values("src", "", part(question(["File"]))), [
    { v: "CRM", n: 180 },
    { v: "File", n: 2 },
    { v: "People search", n: 1 }
  ]);
});
