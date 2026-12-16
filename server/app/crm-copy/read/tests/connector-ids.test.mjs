import { test } from "node:test";
import assert from "node:assert/strict";
import { needKey, personKey } from "../../../../../src/contracts/crm-connector.mjs";
import { parseOpenRequests, parseRequestId, parsePersonId } from "../requests.mjs";

test("request, exclude and person reads accept the connector's text identifiers", () => {
  for (const raw of ["1", "need-brivane-1", "roster-1", "A_b-9", "1".repeat(40)]) {
    const id = "opportunity:" + raw;
    assert.equal(parseRequestId(new URLSearchParams({ id })), needKey(id).crmId);
    assert.deepEqual(parseOpenRequests({ exclude: [id] }).exclude, [raw]);
    for (const kind of ["resource", "candidate"]) {
      const person = kind + ":" + raw;
      assert.equal(personKey(parsePersonId(person)).crmId, raw);
    }
  }
  for (const raw of ["", "1/2", "1.2", "é", "1".repeat(41), "x y"]) {
    assert.throws(() => parsePersonId("resource:" + raw));
    assert.throws(() => parseRequestId(new URLSearchParams({ id: "opportunity:" + raw })));
    assert.throws(() => parseOpenRequests({ exclude: ["opportunity:" + raw] }));
  }
});
