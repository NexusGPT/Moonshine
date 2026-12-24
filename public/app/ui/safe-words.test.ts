/* What Connections shows of a server's message (public/app/ui/safe-words.ts). Invented data only.
   Run: node --test public/app/ui/safe-words.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { safeWords } from "./safe-words.ts";

const HOST = "no mail server: set connector_settings.email.smtp.host in the settings file";

test("an administrator reads which setting is missing; anyone else reads the page's own words", () => {
  assert.equal(safeWords(HOST, "fb", true), HOST);
  assert.equal(safeWords(HOST, "fb", false), "fb");
  assert.equal(safeWords("set NEXUS_BASE_URL first", "fb", true), "set NEXUS_BASE_URL first");
  assert.equal(safeWords("set NEXUS_BASE_URL first", "fb", false), "fb");
});

test("an administrator reads the whole reason, with only a key hidden in it", () => {
  for (const m of [
    "the address is not an address: write http:// or https:// first",
    "a public key starts pk_v1_",
    "the model gpt-4o-2024-08-06 is not known at https://a.example/v1",
    "read ~/.app-secrets/a.key"
  ]) {
    assert.equal(safeWords(m, "fb", true), m);
    assert.equal(safeWords(m, "fb", false), "fb");
  }
  assert.equal(safeWords("key sk_live_9f3a77 refused", "fb", true), "key ···· refused");
  assert.equal(safeWords("key sk-live-9f3a77c1 refused", "fb", true), "key ···· refused");
});

test("a plain message shows to everyone, and no message gives the page's own words", () => {
  assert.equal(safeWords("the key was refused", "fb", false), "the key was refused");
  assert.equal(safeWords("  ", "fb", true), "fb");
  assert.equal(safeWords(null, "fb", true), "fb");
});
