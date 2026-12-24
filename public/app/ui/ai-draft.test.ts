/* What an answer of the writing step may do on a screen (public/app/ui/ai-draft.ts). Invented data only.
   Run: node --test public/app/ui/ai-draft.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { stepReason } from "../../../server/app/routes/v3/_ai-map.ts";
import { ConnectorError } from "../../../server/connectors/errors.ts";
import { asTemplate, draftOf, draftToShow, dropAiLine, noAi, notReached } from "./ai-draft.ts";
import { nothingConnected } from "./not-connected.ts";

test("a sample answer is no draft: no AI is connected", () => {
  assert.deepEqual(draftOf({ text: "Hello Ysolde, a letter to an invented person.", sample: true }), { none: "no-ai" });
});

test("an answer of an AI gives its text and its subject", () => {
  assert.deepEqual(draftOf({ text: " Hi ", subject: "A role", sample: false }), { text: "Hi", subject: "A role" });
  assert.deepEqual(draftOf({ text: "Hi" }), { text: "Hi", subject: null });
});

test("no text, another shape or nothing at all is not read", () => {
  for (const answer of [{ text: "  ", sample: false }, { text: 4 }, { subject: "A role" }, "Hi", [], null, undefined])
    assert.deepEqual(draftOf(answer), { none: "unread" }, JSON.stringify(answer));
});

test("the server's refusal while no AI is connected is told from an AI that does not answer", () => {
  const said = (code: "not-connected" | "unavailable") =>
    new Error(stepReason(new ConnectorError(code, "invented"), "write-message", 1000));
  assert.deepEqual(draftOf(said("not-connected")), { none: "no-ai" });
  assert.deepEqual(draftOf(said("unavailable")), { none: "unread" });
});

test("a letter to one person becomes a text for many; a name that is not known changes nothing", () => {
  const letter = "Hello Olga, your work at Harbour caught my eye. Olga?";
  assert.equal(
    asTemplate(letter, { first: "Olga", company: "Harbour" }),
    "Hello {first}, your work at {company} caught my eye. {first}?"
  );
  assert.equal(asTemplate(letter, { first: "", company: "" }), letter);
});

test("a box that is sent only by hand may show the sample agency's letter, and always as a sample", () => {
  assert.deepEqual(draftToShow({ text: "Hello Ysolde", sample: true }), { text: "Hello Ysolde", sample: true });
  assert.deepEqual(draftToShow({ text: "Hi", sample: false }), { text: "Hi", sample: false });
  assert.deepEqual(draftToShow({ sample: true }), { none: "unread" });
  assert.deepEqual(draftToShow(null), { none: "unread" });
});

test("while the start answer is not there the screen does not say that no AI is connected", () => {
  assert.equal(noAi(), false);
});

test("the line of the AI leaves when the person types; the text, the caret's box and another part's line stay", () => {
  const state = { state: "none", label: "", admin: true } as const;
  const K = { esc: String, ic: () => "" };
  const { document } = new JSDOM("<!doctype html><body></body>").window;
  document.body.innerHTML = `${nothingConnected(K, "ai-steps", "line", { state })}<textarea>My own words</textarea>${nothingConnected(K, "messaging", "line", { state })}`;
  const box = document.querySelector("textarea");
  box?.focus();
  dropAiLine(document);
  dropAiLine(document);
  assert.equal(document.querySelector("#nc-line-ai-steps"), null);
  assert.equal(document.querySelectorAll("[data-nc]").length, 1);
  assert.equal(document.activeElement, box);
  assert.equal(box?.value, "My own words");
});

test("an AI that gives no answer: a sample is spoken of only where one is in the box, never to a person with their own data", () => {
  assert.equal(notReached(false, "message"), "AI not reached: write the message yourself");
  assert.equal(notReached(false, "reply"), "AI not reached: write the reply yourself");
  assert.equal(notReached(true, "message"), "AI not reached: sample shown");
});
