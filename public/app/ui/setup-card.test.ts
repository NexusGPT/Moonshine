/* The first steps on Home (public/app/ui/setup-card.ts). Invented data only. Run: node --test public/app/ui/setup-card.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { setup } from "./setup-card.ts";

test("the steps show what is left to the administrator, nothing to a member, and go once all is done", () => {
  const none = { search: false, messaging: false, need: false },
    all = { search: true, messaging: true, need: true };
  assert.equal(setup({}, { admin: false }), null);
  const first = setup({}, { admin: true, steps: none, sample: true });
  assert.deepEqual(
    first?.rows.map(r => r.title),
    ["Connect a people search", "Connect messaging", "Create your first need"]
  );
  assert.equal(first?.sample, true);
  const onlyTwo = setup({ need: false }, { admin: true, steps: none, sample: false });
  assert.doesNotMatch(JSON.stringify(onlyTwo), /first need/);
  assert.equal(onlyTwo?.sample, false);
  assert.equal(setup({}, { admin: true, steps: { ...none, search: true }, sample: false })?.done, 1);
  assert.deepEqual(setup({}, { admin: true, steps: all, sample: true }), { rows: [], done: 3, sample: true });
  assert.equal(setup({}, { admin: true, steps: all, sample: false }), null);
});
