/* The start of a search: how a Boolean is read, and what is offered on the agency's own data. Invented data only.
   Run: node --test public/app/ui/search/search.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { shared } from "../shared.ts";
import { start as startWords } from "../words.ts";
import { balanced, parseB } from "./lists.ts";

emptyPage();
startWords();
const { FieldOf } = await import("./field.tsx");
/** what the page holds, as each test sets it */
const X = { real: true };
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
