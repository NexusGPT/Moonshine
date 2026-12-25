/* The picture's address comes from the vendor: an address inside the network, or not https, is never asked. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchPictureLive } from "./lib/live.ts";

test("a picture at a private or plain address is refused, with no request", async () => {
  const real = globalThis.fetch;
  let asked = 0;
  globalThis.fetch = async () => {
    asked++;
    return new Response("inside");
  };
  try {
    for (const url of [
      "https://127.0.0.1/logo.png",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost/logo.png",
      "http://pics.example.com/logo.png",
      "not an address"
    ])
      assert.equal(await fetchPictureLive(url), null, url);
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(asked, 0);
});
