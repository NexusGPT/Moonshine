/* The error words of the connectors (errors.ts): a file of pictures of pages with no text has its own word, needs-ocr. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ERROR_CODES, ConnectorError } from "./errors.ts";

test("needs-ocr is an error word: a ConnectorError carries it with its words", () => {
  assert.ok(Object.hasOwn(ERROR_CODES, "needs-ocr"));
  const e = new ConnectorError("needs-ocr");
  assert.equal(e.code, "needs-ocr");
  assert.match(e.message, /OCR/);
});

test("a code that is not an error word is still refused", () => {
  const unknown = JSON.parse('"inv-no-such-word"'); // as text from outside: the type of a code in our own code refuses it
  assert.throws(() => new ConnectorError(unknown), TypeError);
});

test("the old path errors.mjs gives a firm's own connector the same error class", async () => {
  assert.equal((await import("./errors.mjs")).ConnectorError, ConnectorError);
});
