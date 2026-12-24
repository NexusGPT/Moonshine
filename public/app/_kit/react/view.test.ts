/* The seam between the page and a React screen (view.ts): a redraw keeps what the person is doing. A text screen loses
   it, because its HTML is written again. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const { window } = new JSDOM(`<!doctype html>`, {
  url: "http://localhost/",
  pretendToBeVisual: true
});
for (const name of ["window", "document", "navigator", "HTMLElement", "Element", "Node", "getComputedStyle"])
  Object.defineProperty(globalThis, name, { value: name === "window" ? window : window[name], configurable: true });
Object.defineProperty(window, "matchMedia", {
  value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
});

const { createElement, useState } = await import("react");
const { openView } = await import("./view.ts");

function Screen({ state }) {
  const [open, setOpen] = useState(false);
  return createElement(
    "div",
    null,
    createElement("h1", null, state),
    createElement("input", { "aria-label": "Find" }),
    createElement("button", { type: "button", "aria-expanded": open, onClick: () => setOpen(true) }, "Menu")
  );
}

test("a redraw shows the new state at once, and keeps the typed text, the focus and the open menu", () => {
  const box = window.document.body;
  const view = openView(box, Screen),
    K = Object.create(null);
  view.draw(K, "first");
  const field = box.querySelector("input");
  assert.ok(field);
  box.querySelector("button")?.click();
  field.focus();
  field.value = "Lena";

  view.draw(K, "second");

  assert.equal(box.querySelector("h1")?.textContent, "second");
  assert.equal(box.querySelector("input"), field);
  assert.equal(field.value, "Lena");
  assert.equal(window.document.activeElement, field);
  assert.equal(box.querySelector("button")?.getAttribute("aria-expanded"), "true");

  view.close();
  assert.equal(box.textContent, "");
});
