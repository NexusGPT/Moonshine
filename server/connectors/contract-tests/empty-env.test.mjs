/* The contract run loads a connector with an empty environment: a key and an address in the shell (invented here, shaped as a
   real key) never make `pnpm run test:connector` call a live service. Every outside request is counted through fetch. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { runContract } from "./run.mjs";

test("with a key-shaped value and an address in the shell, the contract run of crm folio makes 0 outside requests", async () => {
  const keep = { key: process.env.MOONSHINE_KEY_CRM_FOLIO, url: process.env.MOONSHINE_FOLIO_URL },
    real = globalThis.fetch;
  process.env.MOONSHINE_KEY_CRM_FOLIO = "invented_flo_live_9Kx2Lm8Rt4Vb7Nc3Kd6"; /* invented, key-shaped */
  process.env.MOONSHINE_FOLIO_URL = "https://folio.example.test"; /* reserved name, never reached */
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error("no outside request in a contract run");
  };
  try {
    const results = await runContract("crm", "folio");
    assert.equal(calls, 0, "outside requests made: " + calls);
    assert.ok(
      results.length > 0 && results.find(r => r.test === "loads")?.ok,
      JSON.stringify(results.filter(r => !r.ok))
    );
  } finally {
    globalThis.fetch = real;
    if (keep.key === undefined) delete process.env.MOONSHINE_KEY_CRM_FOLIO;
    else process.env.MOONSHINE_KEY_CRM_FOLIO = keep.key;
    if (keep.url === undefined) delete process.env.MOONSHINE_FOLIO_URL;
    else process.env.MOONSHINE_FOLIO_URL = keep.url;
  }
});
