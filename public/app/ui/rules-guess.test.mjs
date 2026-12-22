/* The rule guessed for a criterion of the sample data (public/app/ui/rules-guess.js), on the real decision model. Invented data only.
   Run: node --test public/app/ui/rules-guess.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { AppDecide, start } from "./decide.js";
import { guessRule } from "./rules-guess.js";

start();
const group = (/** @type {string[]} */ ...words) => ({ words });
/** @param {{ name: string, keys?: string[] }} c @param {string[]} languages */
const passes = (c, languages) =>
  AppDecide.crit(
    { ...guessRule({ ...c, must: true }, group, () => []), id: "x", type: "must" },
    AppDecide.profile({ summary: `Speaks ${languages.join(" and ")}.`, positions: [] }, {}),
    { readings: {} }
  ).pass;

test("a must-have needs every word of its name: fluent French is not fluent English", () => {
  assert.equal(passes({ name: "Fluent English" }, ["fluent French"]), false);
  assert.equal(passes({ name: "Fluent English" }, ["fluent English"]), true);
});

test("key words that are not the name's own are other names for it: one is enough", () => {
  assert.equal(passes({ name: "French", keys: ["français", "bilingual"] }, ["bilingual"]), true);
});
