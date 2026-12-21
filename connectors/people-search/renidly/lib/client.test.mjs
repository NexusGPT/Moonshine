// node --test server/app/adapters/renidly/client.test.mjs : the vendor setting, the wait of a 429 and the vendor's short message (contract S1,
// Pure parts of client.mjs: no network.
import test from "node:test";
import assert from "node:assert/strict";
import { peopleVendor, retryWaitMs, shortMessage, RETRY_WAIT_MAX_MS, RENIDLY_PAGE } from "./client.mjs";
/* The key files named here do not
   exist (a test that needs a key names its own invented one); any address outside 127.0.0.1 throws. */
process.env.APP_PDL_KEY_FILE = new URL("./no-such-pdl-key-file", import.meta.url).pathname;
process.env.APP_RENIDLY_KEY_FILE = new URL("./no-such-renidly-key-file", import.meta.url).pathname;
{
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (/^https?:\/\/127\.0\.0\.1[:/]/.test(String(url))) return real(url, init);
    throw new Error("a test asked an outside address");
  };
}

test("S1, S13 APP_PEOPLE_VENDOR read at call time: absent, empty or renidly is renidly; pdl in any case is pdl; anything else is null (refused)", () => {
  const saved = process.env.APP_PEOPLE_VENDOR;
  try {
    const at = v => {
      if (v === undefined) delete process.env.APP_PEOPLE_VENDOR;
      else process.env.APP_PEOPLE_VENDOR = v;
      return peopleVendor();
    };
    assert.deepEqual(
      [at(undefined), at(""), at("pdl"), at(" PDL "), at("renidly"), at("Renidly"), at("renidy")],
      ["renidly", "renidly", "pdl", "pdl", "renidly", "renidly", null]
    );
  } finally {
    if (saved === undefined) delete process.env.APP_PEOPLE_VENDOR;
    else process.env.APP_PEOPLE_VENDOR = saved;
  }
});

test("S10 the wait before the one retry of a 429: retry-after in seconds or as a date, at most 5 s; absent: 5 s", () => {
  assert.equal(RETRY_WAIT_MAX_MS, 5000);
  assert.equal(RENIDLY_PAGE, 50);
  assert.deepEqual(
    [retryWaitMs("0"), retryWaitMs("2"), retryWaitMs("30"), retryWaitMs(null), retryWaitMs("soon")],
    [0, 2000, 5000, 5000, 5000]
  );
  const now = Date.parse("2026-12-07T10:00:00Z");
  assert.equal(retryWaitMs("Mon, 07 Dec 2026 10:00:03 GMT", now), 3000);
});

test("S10 the vendor's own short message: the first text of errors, else message", () => {
  assert.equal(
    shortMessage({ message: "Validation failed", errors: { limit: "limit must be at most 50" } }),
    "limit must be at most 50"
  );
  assert.equal(shortMessage({ message: "Validation failed", errors: null }), "Validation failed");
  assert.equal(shortMessage(null), "no reason given");
});
