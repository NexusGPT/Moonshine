/* The error words of the connectors (errors.ts), and the answer of a connection test that uses them (contracts/_shapes.ts).
   Invented names only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { connectTestOutput } from "./contracts/_shapes.ts";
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

const holds = (answer: object) => connectTestOutput.safeParse(answer).success;
const FAILED = { state: "failed", reason: "the service refused the key" };

test("the error words stay the ones a screen knows", () => {
  assert.deepEqual(Object.keys(ERROR_CODES), [
    "not-connected",
    "refused",
    "unavailable",
    "rate-limited",
    "busy",
    "not-yet",
    "not-found",
    "invalid",
    "needs-ocr"
  ]);
});

test("a failed test says which failure it is with an error word, and only one that a test can end with", () => {
  const taken = Object.keys(ERROR_CODES).filter(code => holds({ ...FAILED, code }));
  assert.deepEqual(taken, ["not-connected", "refused", "unavailable", "rate-limited", "invalid"]);
  assert.equal(holds({ ...FAILED, code: "no-permission" }), false, "a word of its own is not one");
});

test("a failed test names the permissions, the wait and the box to mark", () => {
  const whole = { ...FAILED, code: "refused", missing: ["people.read"], read: ["clients.read"], mark: "saved-key" };
  assert.deepEqual(connectTestOutput.parse(whole), whole);
  assert.ok(holds({ ...FAILED, code: "rate-limited", retryAfter: 42 }));
  assert.ok(holds({ ...FAILED, missing: [] }), "an empty list names no permission");
  assert.equal(holds({ ...FAILED, missing: ["x".repeat(81)] }), false);
  assert.equal(holds({ ...FAILED, read: Array.from({ length: 21 }, (_, i) => `right-${i}`) }), false);
  assert.equal(holds({ ...FAILED, retryAfter: 0 }), false);
  assert.equal(holds({ ...FAILED, mark: "Two words" }), false);
});

test("a test that passed says whose account answered, and whether it is a test account", () => {
  assert.ok(holds({ state: "connected", account: "Invented agency", testAccount: true }));
  assert.ok(holds({ state: "connected", account: "x".repeat(120) }));
  assert.equal(holds({ state: "connected", account: "x".repeat(121) }), false);
});

test("a test that passed names the optional things the service keeps from the key: a few, in short words", () => {
  const hides = (...hidden: string[]) => holds({ state: "connected", hidden });
  assert.ok(hides("Opt-out"));
  assert.ok(hides(), "an empty list names nothing");
  assert.equal(hides("x".repeat(81)), false);
  assert.equal(hides(""), false);
  assert.equal(hides("a", "b", "c", "d", "e", "f"), false);
  assert.equal(holds({ ...FAILED, hidden: ["Opt-out"] }), false, "what stops the test is missing, not hidden");
});

test("the answers of before are still valid, and a field the contract does not name is refused", () => {
  assert.ok(holds({ state: "connected" }));
  assert.ok(holds(FAILED));
  assert.equal(holds({ state: "connected", owner: "Tobiah Quellmar" }), false);
  assert.equal(holds({ ...FAILED, details: "raw words of the service" }), false);
  assert.equal(holds({ state: "connected", missing: ["people.read"] }), false, "connected with a permission missing");
});

test("a ConnectorError holds only the facts its connector added", () => {
  const plain = new ConnectorError("rate-limited", "wait");
  for (const fact of ["retryAfter", "accepted", "missing", "read", "mark"]) assert.equal(fact in plain, false, fact);
  const told = Object.assign(new ConnectorError("refused"), { missing: ["people.read"], mark: "rights" });
  assert.deepEqual([told.code, told.missing, told.mark], ["refused", ["people.read"], "rights"]);
});
