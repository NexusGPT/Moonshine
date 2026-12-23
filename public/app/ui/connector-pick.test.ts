/* The services behind each part of the app, as Connections reads them (public/app/ui/connector-pick.ts). Invented data only.
   Run: node --test public/app/ui/connector-pick.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { connectorChoices, leaveTo, leaveWords } from "./connector-pick.ts";

const option = (name: string, more: { loads?: boolean; idle?: boolean } = {}) => ({
  name,
  label: `The ${name}`,
  loads: true,
  idle: false,
  ...more
});
const options = [option("sample", { idle: true }), option("folio"), option("other")];

test("Stop using it goes back to the default service, or to the sample when the default is the one in use", () => {
  assert.equal(leaveTo({ current: "folio", file: "other", options }), "other");
  assert.equal(leaveTo({ current: "folio", file: "folio", options }), "sample");
  assert.equal(leaveTo({ current: "folio", file: "sample", options }), "sample");
});

test("a default that does not load is passed over; with nothing to go back to, or on the sample already, there is no way out to show", () => {
  const broken = [option("sample", { idle: true }), option("folio"), option("other", { loads: false })];
  assert.equal(leaveTo({ current: "folio", file: "other", options: broken }), "sample");
  assert.equal(leaveTo({ current: "folio", file: "folio", options: [option("folio"), option("other")] }), null);
  assert.equal(leaveTo({ current: "sample", file: "folio", options }), null);
});

test("the words say what comes back before anything changes", () => {
  const sample = option("sample", { idle: true });
  assert.equal(leaveWords("people-search", sample), "You'll see invented people again.");
  assert.equal(leaveWords("crm", sample), "You'll see invented clients and contacts again.");
  assert.equal(leaveWords("crm", option("folio")), "The folio is used again.");
  for (const kind of ["ai-steps", "messaging", "email", "typing-suggestions"])
    assert.doesNotMatch(leaveWords(kind, sample), /The sample/, `${kind} says what the recruiter will see`);
});

test("the choices are read once, for an administrator only; a switch reads the page again, a refusal says so and changes nothing", async t => {
  const sent: Array<{ url: string; body?: string }> = [];
  let answer = new Response(JSON.stringify({ error: { message: "no address" } }), { status: 409 });
  t.mock.method(globalThis, "fetch", async (url: string, init: { body?: string } = {}) => {
    sent.push({ url, body: init.body });
    return url.endsWith("/choices")
      ? new Response(JSON.stringify({ kinds: { crm: { current: "folio", file: "folio", options } } }))
      : answer;
  });
  let reloads = 0;
  const P = connectorChoices({ reload: () => reloads++, say: m => String(m) });
  await P.with(Promise.resolve({ me: { admin: false } }));
  assert.deepEqual([P.of("crm"), P.leave("crm"), sent.length], [null, null, 0], "a member is offered nothing");
  const me = { me: { admin: true } };
  assert.equal(await P.with(Promise.resolve(me)), me);
  await P.with(Promise.resolve(me));
  assert.equal(P.of("crm")?.current, "folio");
  assert.equal(P.leave("crm"), "You'll see invented clients and contacts again.");
  assert.equal(P.of("sign-in"), null, "a part set on the server has no choices");
  assert.equal(await P.stop("crm"), "no address");
  assert.equal(reloads, 0);
  answer = new Response(JSON.stringify({ ok: true }));
  assert.equal(await P.stop("crm"), undefined);
  assert.equal(reloads, 1);
  assert.deepEqual(sent.at(-1), { url: "/api/v3/connections/choice", body: '{"kind":"crm","name":"sample"}' });
  assert.equal(sent.filter(s => s.url.endsWith("/choices")).length, 1, "the choices are asked once");
});
