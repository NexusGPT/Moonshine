import assert from "node:assert/strict";
import { test } from "node:test";
import { between, decode, languages, list, newest, shortDay, size, span } from "./text.ts";

test("the dates of a job read as words, and a missing one is left out", () => {
  assert.equal(between("2015-09", "2022-02-14"), "September 2015 to February 2022");
  assert.equal(between("2022-03", null), "Since March 2022");
  assert.equal(between(undefined, "2020"), "Until 2020");
  assert.equal(between("2020-13", ""), "Since 2020");
  assert.equal(between("soon", null), "");
  assert.equal(span(2015, "now", 2026), "2015 to today · 11 years");
  assert.equal(span("2020", "2021", 2026), "2020 to 2021 · 1 year");
  assert.equal(span(2020, 2020, 2026), "2020 to 2020 · under 1 year");
  assert.equal(span(null, 2019, 2026), "2019");
  assert.equal(span(null, null, 2026), "");
});

test("jobs come newest first, one without a date last, and the list given is left as it was", () => {
  const jobs = [{ title: "none" }, { title: "old", from: "2001" }, { title: "new", from: "2020-05" }];
  assert.deepEqual(
    newest(jobs).map(j => j.title),
    ["new", "old", "none"]
  );
  assert.equal(jobs[0].title, "none");
  assert.deepEqual(list("one diploma"), ["one diploma"]);
  assert.deepEqual(list(null), []);
});

test("a language says its level in words, and what is no language is left out", () => {
  assert.deepEqual(languages(["Dutch", { name: "French", level: "NATIVE_OR_BILINGUAL" }, { name: 3 }, null]), [
    "Dutch",
    "French · Native or bilingual"
  ]);
});

test("an entity is read once: text that shows a tag stays a text", () => {
  assert.equal(decode("Quality &amp; safety"), "Quality & safety");
  assert.equal(decode("&amp;lt;b&amp;gt;"), "&lt;b&gt;");
});

test("a file says its size and its day", () => {
  assert.equal(size(1500000), "1.4 MB");
  assert.equal(size(10), "1 KB");
  assert.equal(shortDay("2026-12-02T10:00:00Z"), "2 Dec 2026");
  assert.equal(shortDay("yesterday"), "");
});
