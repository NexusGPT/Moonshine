/* The test opening's journal hides a one-time code (hardening, round 2): a connector call journaled with a field named code,
   setupCode, invitationCode or otp shows "(hidden)" in its place, at any depth; a field that only ends in "code" for
   another meaning (statusCode, countryCode) stays as it was. Runs in-process with MOONSHINE_TEST_HOOKS=1 for this file. */

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.MOONSHINE_TEST_HOOKS = "1";
delete process.env.NODE_ENV;
const hooks = await import("../../test-hooks/hooks.mjs");

test('a connector call with a field named code (or setupCode, invitationCode, otp) is journaled with "(hidden)" in its place', () => {
  const since = hooks.journalSeq();
  /** @type {(asked: object) => Promise<null>} */
  const lookup = async () => null;
  const fake = hooks.journaled("crm", "invented", { lookup });
  fake.lookup({
    code: "AAAA-BBBB-CCCC",
    setupCode: "DDDD-EEEE-FFFF",
    nested: { invitationCode: "GGGG-HHHH-JJJJ", otp: "123456" },
    statusCode: 200,
    countryCode: "BE"
  });
  const [call] = hooks.journalCalls({ since });
  assert.ok(call, "the call was journaled");
  assert.deepEqual(call.args, [
    {
      code: "(hidden)",
      setupCode: "(hidden)",
      nested: { invitationCode: "(hidden)", otp: "(hidden)" },
      statusCode: 200,
      countryCode: "BE"
    }
  ]);
  for (const v of ["AAAA-BBBB-CCCC", "DDDD-EEEE-FFFF", "GGGG-HHHH-JJJJ", "123456"])
    assert.equal(JSON.stringify(hooks.journalCalls({ since })).includes(v), false, v);
});
