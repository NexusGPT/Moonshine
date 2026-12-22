/* The contract run on connectors that are off or have no key: the answer not-connected passes where the contract names it
   and the connector does not claim to be connected; a connector that claims to be connected and answers it still fails.
   Run: node --test server/connectors/contract-tests/run.test.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import { runContract, passesNotConnected } from "./run.mjs";
import { ConnectorError } from "../errors.mjs";
import email from "../contracts/email.mjs";

const failed = results => results.filter(r => !r.ok).map(r => `${r.test}: ${r.detail}`);

test("email off: send() answers not-connected and every contract test passes", async () => {
  const results = await runContract("email", "off");
  assert.deepEqual(failed(results), []);
  const sent = results.find(r => r.test === "send");
  assert.ok(sent);
  assert.match(sent.detail, /not-connected/);
});

test("email smtp with no mail server and no password: every contract test passes", async () => {
  assert.deepEqual(failed(await runContract("email", "smtp")), []);
});

test("not-connected fails for a connector that claims to be connected", () => {
  const e = new ConnectorError("not-connected", "invented reason");
  assert.equal(passesNotConnected(e, email.functions.send, false), true);
  assert.equal(passesNotConnected(e, email.functions.send, true), false);
});

test("not-connected fails where the contract does not name it, and another error never passes", () => {
  assert.equal(
    passesNotConnected(
      new ConnectorError("not-connected", "invented reason"),
      { words: "answers the suggestions" },
      false
    ),
    false
  );
  assert.equal(
    passesNotConnected(new ConnectorError("not-found", "invented reason"), email.functions.send, false),
    false
  );
  assert.equal(passesNotConnected(new Error("invented"), email.functions.send, false), false);
});
