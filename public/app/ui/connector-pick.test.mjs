/* The pick of a service inside a card of Connections (public/app/ui/connector-pick.js). Invented data only.
   Run: node --test public/app/ui/connector-pick.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { connectorPick } from "./connector-pick.js";

const K = { esc: (/** @type {unknown} */ s) => String(s).replace(/</g, "&lt;").replace(/"/g, "&quot;") };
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
  /** @type {Array<{ url: string, body?: string }>} */
  const sent = [];
  let answer = new Response(JSON.stringify({ error: { message: "no address" } }), { status: 409 });
  t.mock.method(globalThis, "fetch", async (/** @type {string} */ url, /** @type {{ body?: string }} */ init = {}) => {
    sent.push({ url, body: init.body });
    return url.endsWith("/choices") ? new Response(JSON.stringify(CHOICES)) : answer;
  });
  let reloads = 0;
  const P = connectorPick({ redraw() {}, reload: () => reloads++, say: m => String(m) });
  await P.with(Promise.resolve({ me: { admin: false } }));
  assert.equal(P.html(K, "crm"), "", "a member picks nothing");
  assert.equal(sent.length, 0, "and the choices are not asked for");
  const me = { me: { admin: true } };
  assert.equal(await P.with(Promise.resolve(me)), me);
  await P.with(Promise.resolve(me));
  assert.equal(P.html(K, "sign-in"), "", "a part with no choices shows no pick");
  assert.match(P.html(K, "crm"), /value="sample" selected[^>]*>Sample CRM \(settings file\)</);
  assert.match(P.html(K, "crm"), /Folio &lt;CRM>/);
  assert.match(P.html(K, "crm"), /value="other" {2}disabled>Other: needs setting up on the server/);
  assert.doesNotMatch(P.html(K, "crm"), /Use it/, "nothing to use while the pick is the one in use");
  assert.equal(P.waits("crm"), false);
  P.pick("crm", "folio");
  assert.equal(P.waits("crm"), true, "the key box of the service in use is not shown beside another one's name");
  assert.match(P.html(K, "crm"), /data-cx-use="crm"/);
  await P.use("crm");
  assert.match(P.html(K, "crm"), /no address/);
  assert.equal(reloads, 0);
  answer = new Response(JSON.stringify({ ok: true }));
  await P.use("crm");
  assert.equal(reloads, 1);
  assert.deepEqual(sent.at(-1), { url: "/api/v3/connections/choice", body: '{"kind":"crm","name":"folio"}' });
  assert.equal(sent.filter(s => s.url.endsWith("/choices")).length, 1, "the choices are asked once");
});
