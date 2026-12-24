/* A box keeps the person in it when the screen is drawn again under their fingers (public/app/ui/dom.ts).
   Run: node --test public/app/ui/dom.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { keepBox, must } from "./dom.ts";

const { window } = new JSDOM(`<!doctype html><body><button>Elsewhere</button><div id="view"></div></body>`);
const { document, HTMLInputElement, HTMLTextAreaElement, HTMLButtonElement } = window;
Object.assign(globalThis, { document, HTMLInputElement, HTMLTextAreaElement });

let typed = "";
const draw = () => {
  must(document, "#view", window.HTMLElement).replaceChildren();
  const box = document.createElement("input");
  box.setAttribute("data-s-cq", "");
  box.value = typed;
  must(document, "#view", window.HTMLElement).append(box);
};
const box = () => must(document, "[data-s-cq]", HTMLInputElement);

test("the box drawn anew has the focus, and the caret where it was", () => {
  typed = "Quay";
  draw();
  const first = box();
  first.focus();
  first.setSelectionRange(2, 2);
  keepBox(draw);
  assert.notEqual(box(), first);
  assert.equal(document.activeElement, box());
  assert.deepEqual([box().selectionStart, box().selectionEnd], [2, 2]);
});

test("a person who is elsewhere is not taken into the box", () => {
  draw();
  const button = must(document, "button", HTMLButtonElement);
  button.focus();
  keepBox(draw);
  assert.equal(document.activeElement, button);
});

test("a box the screen does not draw any more is let go", () => {
  draw();
  box().focus();
  keepBox(() => box().remove());
  assert.equal(document.activeElement, document.body);
});
