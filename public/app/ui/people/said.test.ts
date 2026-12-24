/* The letters a search marks in a text (said.ts), and the only addresses a link may open (dom.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { webLink } from "../dom.ts";
import { cuts } from "./said.ts";

test("the found letters are marked where they stand, whatever the accents and the case", () => {
  assert.deepEqual(cuts("José Marlière", ["marl", "jose"]), [
    ["José", true],
    [" ", false],
    ["Marl", true],
    ["ière", false]
  ]);
  assert.deepEqual(cuts("Ada", ["x", ""]), [["Ada", false]]);
});

test("a link opens the web only: a script or a file typed as an address is no link", () => {
  assert.equal(webLink(" example.com/in/ada "), "https://example.com/in/ada");
  assert.equal(webLink("http://example.com/"), "http://example.com/");
  for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "file:///etc/passwd", "", null])
    assert.equal(webLink(bad), "");
});
