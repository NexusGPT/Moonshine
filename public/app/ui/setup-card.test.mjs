/* The first steps on Home (public/app/ui/setup-card.js). Invented data only. Run: node --test public/app/ui/setup-card.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { setupCard } from "./setup-card.js";

const K = { esc: String, ic: (/** @type {string} */ n) => `<i>${n}</i>`, redraw() {} };

test("the card shows what is left to the administrator, nothing to a member, and goes once all is done", () => {
  const card = (/** @type {import("./setup-card.js").Setup} */ state, /** @type {{ need?: boolean }} */ o = {}) =>
    setupCard(K, o, state);
  const none = { search: false, messaging: false, need: false },
    all = { search: true, messaging: true, need: true };
  assert.equal(card({ admin: false }), "");
  const first = card({ admin: true, steps: none, sample: true });
  assert.match(first, /Get set up[\s\S]*Connect a people search[\s\S]*Create your first need[\s\S]*Clear sample data/);
  assert.doesNotMatch(card({ admin: true, steps: none, sample: false }, { need: false }), /first need|Clear sample/);
  assert.equal(
    card({ admin: true, steps: { ...none, search: true }, sample: false }).match(/class="done"/g)?.length,
    1
  );
  const last = card({ admin: true, steps: all, sample: true });
  assert.match(last, /Ready for your own work[\s\S]*Clear sample data/);
  assert.doesNotMatch(last, /<ol>/);
  assert.equal(card({ admin: true, steps: all, sample: false }), "");
});
