/* No gradient and no pill: a state is words in its colour, a count is a number, a colour is flat. A bar that fills up to a value
   is drawn with a hard edge (the next colour starts at 0, or where the last one ends), and that is no gradient to the eye. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = readdirSync(APP, { recursive: true, encoding: "utf8" })
  .filter(f => /\.(css|ts|tsx|js)$/.test(f) && !f.includes(".test."))
  .map(f => ({ f, text: readFileSync(path.join(APP, f), "utf8") }));
const HARD_EDGE = /(\b0|\b1px|\b5px)\)/;

test("nothing fades from one colour to another", () => {
  for (const { f, text } of files) {
    assert.doesNotMatch(text, /radial-gradient|linearGradient|radialGradient/, f);
    for (const [line] of text.matchAll(/linear-gradient\([^;]*/g)) assert.match(line, HARD_EDGE, `${f}: ${line}`);
  }
});

test("no box with words in it is a pill", () => {
  const thin = /height: ([1-9]|1[0-5])px|inset: 0/; /* a bar, a switch or a dot has no words in it */
  for (const { f, text } of files)
    for (const [rule] of text.matchAll(/\{[^{}]*border-radius: 9{2,3}px[^{}]*\}/g))
      assert.match(rule, thin, `${f}: ${rule.slice(0, 160)}`);
});

/* "copy" for the CRM, "import" for a file. The invented accounts of the Team page and the calls of a need are something else's, so
   this is a list of what the screens used to say, not a rule on the word */
const OLD_WORDS = [
  "Synced",
  "Sync now",
  "Syncing with",
  "sync did not start",
  "Importing from the CRM",
  "The import starts",
  "CRM import",
  "first import",
  "import from the CRM",
  "No CRM copy yet"
];
test("the copy of the CRM has one name on every screen", () => {
  for (const { f, text } of files)
    for (const words of OLD_WORDS)
      assert.doesNotMatch(text, new RegExp(`(?<![A-Za-z])${words}(?![A-Za-z])`), `${f}: "${words}"`);
});
