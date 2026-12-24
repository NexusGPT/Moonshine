/* The pick of a service inside a card of Connections (public/app/ui/connector-pick.ts). Invented data only.
   Run: node --test public/app/ui/connector-pick.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { connectorPick } from "./connector-pick.ts";

const CHOICES = {
  kinds: {
    crm: {
      current: "sample",
      file: "sample",
      options: [
        { name: "sample", label: "Sample CRM", loads: true },
        { name: "folio", label: "Folio <CRM>", loads: true },
        { name: "other", label: "Other", loads: false }
      ]
    }
  }
};

test("the pick shows the services, sends the one chosen on Use it, and reads the page again; a refusal says so and stays", async t => {
  const sent: Array<{ url: string; body?: string }> = [];
  let answer = new Response(JSON.stringify({ error: { message: "no address" } }), { status: 409 });
  t.mock.method(globalThis, "fetch", async (url: string, init: { body?: string } = {}) => {
    sent.push({ url, body: init.body });
    return url.endsWith("/choices") ? new Response(JSON.stringify(CHOICES)) : answer;
  });
  let reloads = 0;
  const P = connectorPick({ redraw() {}, reload: () => reloads++, say: m => String(m) });
  await P.with(Promise.resolve({ me: { admin: false } }));
  assert.equal(P.of("crm"), null, "a member picks nothing");
  assert.equal(sent.length, 0, "and the choices are not asked for");
  const me = { me: { admin: true } };
  assert.equal(await P.with(Promise.resolve(me)), me);
  await P.with(Promise.resolve(me));
  assert.equal(P.of("sign-in"), null, "a part with no choices shows no pick");
  assert.deepEqual(P.of("crm"), {
    options: [
      { value: "sample", label: "Sample CRM (settings file)", disabled: false },
      { value: "folio", label: "Folio <CRM>", disabled: false },
      { value: "other", label: "Other: needs setting up on the server", disabled: true }
    ],
    now: "sample",
    busy: false,
    failed: ""
  });
  assert.equal(P.waits("crm"), false);
  P.pick("crm", "folio");
  assert.equal(P.waits("crm"), true, "the key box of the service in use is not shown beside another one's name");
  assert.equal(P.of("crm")?.now, "folio");
  await P.use("crm");
  assert.equal(P.of("crm")?.failed, "no address");
  assert.equal(reloads, 0);
  answer = new Response(JSON.stringify({ ok: true }));
  await P.use("crm");
  assert.equal(reloads, 1);
  assert.deepEqual(sent.at(-1), { url: "/api/v3/connections/choice", body: '{"kind":"crm","name":"folio"}' });
  assert.equal(sent.filter(s => s.url.endsWith("/choices")).length, 1, "the choices are asked once");
});
