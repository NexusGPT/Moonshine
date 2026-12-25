/* The text of a dropped file (decode.ts). Invented data only. Run: node --test public/app/ui/import/decode.test.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { decode } from "./decode.ts";

const TEXT = "Prénom;Nom\nMaëlis;Drovanek €\n";
const utf8 = (text: string) => new TextEncoder().encode(text);
const utf16 = (text: string, big = false) => {
  const bytes = new Uint8Array(text.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < text.length; i++) view.setUint16(i * 2, text.charCodeAt(i), !big);
  return bytes;
};
const read = (bytes: Uint8Array) => {
  const said = decode(bytes);
  return said.refused ?? said.text;
};

test("UTF-8 and UTF-16, with their mark and without", () => {
  assert.equal(read(utf8(TEXT)), TEXT);
  assert.equal(read(utf8(`\uFEFF${TEXT}`)), TEXT);
  for (const big of [false, true]) {
    assert.equal(read(utf16(`\uFEFF${TEXT}`, big)), TEXT);
    assert.equal(read(utf16(TEXT, big)), TEXT);
  }
});

test("what a spreadsheet writes in French, with its accents", () => {
  const file = new URL("../../../../server/app/usecases/import/tests/files/people-fr.csv", import.meta.url),
    text = read(readFileSync(file));
  assert.match(text, /^Nom;Prénom;Courriel;/);
  assert.match(text, /Maëlis;.*Liège/);
  assert.equal(read(Uint8Array.of(0x4e, 0x6f, 0x6d, 0x0a, 0x80)), "Nom\n€");
});

test("a file cut in the middle of a letter is read up to there, and stays UTF-8", () => {
  const bytes = utf8("Nom\nMaëlis\nZoé");
  assert.equal(read(bytes.subarray(0, bytes.length - 1)), "Nom\nMaëlis\nZo");
});

test("an Excel file is refused by its bytes, whatever its name; so is one that is empty or not text", () => {
  const excel = "This is an Excel file. Save it as CSV, then drop it here.";
  assert.equal(read(Uint8Array.of(0x50, 0x4b, 3, 4, 20, 0)), excel);
  assert.equal(read(Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1)), excel);
  for (const bytes of [new Uint8Array(), utf8("  \n\r\n"), Uint8Array.of(0xef, 0xbb, 0xbf)])
    assert.equal(read(bytes), "This file is empty.");
  const picture = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52);
  assert.equal(read(picture), "This file is not a CSV file.");
});
