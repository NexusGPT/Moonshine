import { test } from "node:test";
import assert from "node:assert/strict";
import { linkFiles } from "./note-files.ts";

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;");
const link = (id: string, name: string) => `<a class="ned-nf" data-ned-nfile="${id}" tabindex="0">${name}</a>`;

test("a name inside a longer name is not linked again, and each link goes to its own file", () => {
  const files = [
    { id: "short", name: "CV.pdf" },
    { id: "long", name: "Anna CV.pdf" }
  ];
  assert.equal(
    linkFiles("Read Anna CV.pdf, then CV.pdf", files, esc),
    `Read ${link("long", "Anna CV.pdf")}, then ${link("short", "CV.pdf")}`
  );
});

test("the text and the names are escaped, and signs of a pattern in a name are plain letters", () => {
  const files = [{ id: "f", name: "R&D (1).pdf" }];
  assert.equal(linkFiles("<b> R&D (1).pdf", files, esc), `&lt;b> ${link("f", "R&amp;D (1).pdf")}`);
  assert.equal(linkFiles("R&D 1xpdf", files, esc), "R&amp;D 1xpdf");
});

test("with no file the text is only escaped", () => assert.equal(linkFiles("a < b", [], esc), "a &lt; b"));
