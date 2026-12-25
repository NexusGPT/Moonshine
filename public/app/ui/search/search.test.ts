/* The start of a search: how a Boolean is read, and what is offered on the agency's own data. Invented data only.
   Run: node --test public/app/ui/search/search.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { O01COPY, O01COPYMAKE, start as startCopy } from "../copy.ts";
import { shared } from "../shared.ts";
import { start as startStore } from "../store.ts";
import { start as startWords } from "../words.ts";
import { balanced, parseB } from "./lists.ts";

emptyPage();
startWords();
startStore();
startCopy();
const { FieldOf } = await import("./field.tsx");
const { Box } = await import("./box.tsx");
const { runWords } = await import("../searches/crm.ts");
const { avKind } = await import("./state.ts");
const { TEXT_FILES, isText } = await import("./visit.ts");
/** what the page holds, as each test sets it: `crm.available` is a CRM read live, which only the oldest path has */
const X = {
  real: true,
  searches: [],
  needs: [],
  P: [],
  crm: { available: false, people: async () => ({ available: false, reason: "no CRM is connected" }), toPerson: l => l }
};
Object.assign(shared, { O01: () => X });
/* the few parts of the app that a test needs */
const part = v => v;
const K = part({ P: [], redraw() {} });

test("a Boolean is read as groups joined by AND, any of the words in a group, and what is left out", () => {
  assert.deepEqual(parseB('("data engineer" OR ETL) AND Python NOT "account manager"'), [
    { not: false, terms: ["data engineer", "ETL"] },
    { not: false, terms: ["Python"] },
    { not: true, terms: ["account manager"] }
  ]);
  assert.deepEqual(parseB(""), []);
  assert.equal(balanced('("a" OR b)'), true);
  assert.equal(balanced('("a OR b)'), false);
});

const drawn = (what: Parameters<typeof renderToStaticMarkup>[0]) => {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(what);
  return page;
};
/** the field of a criterion with two suggestions, as "Select manually" draws it */
function suggestions(real: boolean) {
  X.real = real;
  const g = { id: "skills", l: "Skills", sec: "main", ic: "wrench", inc: [], exc: [], sug: ["Scrum", "Kanban"] };
  return [...drawn(createElement(FieldOf, { K, g, total: 0 })).querySelectorAll("[data-s-sug]")];
}

test("a suggestion says how many people it adds in the demo alone: with own data nobody counted them", () => {
  const own = suggestions(true);
  assert.deepEqual(
    own.map(b => [b.textContent, b.closest("[data-tip]")]),
    [
      ["Scrum", null],
      ["Kanban", null]
    ]
  );
  const demo = suggestions(false);
  assert.match(demo[0].textContent ?? "", /^Scrum\+\d+$/);
  assert.equal(demo[0].getAttribute("data-tip"), "People this adds");
});

test("Available now and Free soon are asked only of a CRM that is read live; a tick kept from before asks for everybody", () => {
  const kept = { now: true, soon: false };
  X.crm.available = false;
  assert.equal(avKind(part(X), kept), "candidates");
  X.crm.available = true;
  assert.equal(avKind(part(X), kept), "bench");
  X.crm.available = false;
});

test("a CRM that is copied is not asked who is free, which it does not say", () => {
  const offered = () => drawn(createElement(Box, { K, state: "loaded" })).querySelectorAll("[data-s-av]").length;
  X.crm.available = true;
  assert.equal(offered(), 1);
  X.crm.available = false;
  assert.equal(offered(), 0);
});

test("the words of a search are looked for in the copy of the CRM, a page of 50 at a time", async () => {
  const asked: { url: string; body: object }[] = [];
  const answer = { available: true, total: 51, people: [{ id: "candidate:7", name: "Maelis Quarrington" }] };
  Object.assign(
    O01COPY,
    O01COPYMAKE({
      mode: "real",
      fetch: async (url, init) => {
        asked.push({ url, body: JSON.parse(String(init.body)) });
        return Response.json(answer);
      }
    })
  );
  const S = part({ src: "CRM", bkind: "bench", bq: "quay planner", crit: [], people: [] });
  await runWords(K, S);
  assert.deepEqual(asked, [
    { url: "/api/v3/copy/people", body: { q: "quay planner", kind: "candidate", limit: 50, offset: 0 } }
  ]);
  assert.deepEqual([S.people.length, S.btotal, S.state], [1, 51, "Done"]);
  await runWords(K, S, 2);
  assert.equal(part(asked[1].body).offset, 50);
});

test("a file button takes only what is read: a text file", () => {
  for (const file of ["box.tsx", "texts.tsx", "similar.tsx"]) {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
    assert.deepEqual(source.match(/accept=\S+/g), ["accept={TEXT_FILES}"], file);
  }
  assert.equal(TEXT_FILES, ".txt,.md,.text");
  for (const name of TEXT_FILES.split(",").map(end => `need${end}`)) assert.ok(isText({ name, type: "" }), name);
});
