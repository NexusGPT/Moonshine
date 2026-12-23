/* The six stage names have one home: the base list of public/app/ui/words.js (window.APPWORDS.stages, the product's own
   words when no settings answer), and the stages of moonshine.settings.yaml and of the fixture settings equal it, in
   order, so the lists cannot part. The Need screen (public/app/ui/screen-need.js) holds no list of stage names of its
   own: its steps come from APPWORDS.stages. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { readSettings } from "./load.ts";
import { scriptOf } from "../../scripts/lib/module-as-script.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function wordsBase() {
  const ctx: { window: { APPWORDS?: { stages: string[] } } } = { window: {} };
  vm.runInNewContext(
    scriptOf(path.join(ROOT, "public/app/ui/words.js")),
    ctx
  ); /* no boot answer, no server: the base list */
  assert.ok(ctx.window.APPWORDS);
  return [...ctx.window.APPWORDS.stages];
}

test("the base stage list of words.js holds six names", () => {
  const base = wordsBase();
  assert.equal(base.length, 6);
  assert.ok(
    base.every(s => typeof s === "string" && s.trim().length > 0),
    "each name is a word"
  );
});

test("the stages of moonshine.settings.yaml are the base list of words.js, in order", () => {
  const { settings, problems } = readSettings("moonshine.settings.yaml");
  assert.deepEqual(problems, []);
  assert.ok(settings);
  assert.deepEqual(settings.stages, wordsBase());
});

test("the stages of the fixture settings are the base list of words.js, in order", () => {
  const { settings, problems } = readSettings("server/connectors/fixtures/settings.yaml");
  assert.deepEqual(problems, []);
  assert.ok(settings);
  assert.deepEqual(settings.stages, wordsBase());
});

test("screen-need.js holds no list of stage names of its own: its steps come from APPWORDS.stages", () => {
  const text = readFileSync(path.join(ROOT, "public/app/ui/screen-need.js"), "utf8");
  const quoted = wordsBase().filter(s =>
    new RegExp(`["'\`]${s.replace(/[.*+?^$()|[\]\\]/g, "\\$&")}["'\`]`).test(text)
  );
  assert.deepEqual(quoted, [], "no quoted stage name in screen-need.js");
  assert.match(text, /STEPS = [A-Za-z.]*\bstages\b/, "screen-need.js reads its steps from APPWORDS.stages");
  assert.match(
    text,
    /^import \{[^}]*\bAPPWORDS\b[^}]*\} from "\.\/words\.js";$/m,
    "screen-need.js imports APPWORDS from words.js"
  );
});
