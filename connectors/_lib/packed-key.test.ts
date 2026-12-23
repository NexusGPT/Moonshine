/* Several values kept as one key (packed-key.ts), as the Connect kit packs them (public/app/_kit/connect-kit.js pack()).
   Invented values only. Run: node --test connectors/_lib/packed-key.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { unpack } from "./packed-key.ts";

/* the kit's own pack(), which each window's test goes through */
const pack = (values: string[]) => values.map(v => encodeURIComponent(v)).join("|");

test("every value comes back as it was typed, whatever it holds", () => {
  const values = ["smtp.example.com", "465", "", "a|b %é c", "noor@example.com"];
  assert.deepEqual(unpack(pack(values), 5), values);
  assert.doesNotMatch(pack(values), /\s/, "one word, as a key must be");
});

test("a key of another shape is not taken for several values", () => {
  for (const key of ["an-old-password", "a|b", "a|b|c|d|%zz", "", null, undefined, 5])
    assert.equal(unpack(key, 5), null, String(key));
});
