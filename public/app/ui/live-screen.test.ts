/* The page moves to a React screen whose code is still being read: the screen before stays, and draw says so, so the bar
   on top stays with it. A click there would else count as a click on the wrong screen. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const { window } = new JSDOM(`<!doctype html><div id="view"></div>`, { url: "http://localhost/" });
for (const name of ["window", "document", "navigator", "HTMLElement", "Element", "Node"])
  Object.defineProperty(globalThis, name, { value: name === "window" ? window : window[name], configurable: true });

const { liveScreen } = await import("./live-screen.ts");

test("draw answers false until the code of the screen is read, then true", async () => {
  const live = liveScreen(),
    K = Object.create(null),
    screen = { default: () => "The need" };
  let read = (_: typeof screen) => {};
  const code = new Promise<typeof screen>(ok => {
      read = ok;
    }),
    load = () => code;
  K.S = { view: "o01-need", state: "loaded" };
  const drawn = new Promise<boolean>(ok => {
    K.redraw = () => ok(live.draw(K, load));
  });

  assert.equal(live.draw(K, load), false);
  assert.equal(window.document.body.dataset.cur, undefined, "the screen before is still the one on the page");

  read(screen);
  assert.equal(await drawn, true);
  assert.equal(window.document.body.dataset.cur, "o01-need");
  live.close();
});
