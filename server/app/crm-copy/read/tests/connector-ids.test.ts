import { test } from "node:test";
import assert from "node:assert/strict";
import { needKey, personKey } from "../../../../../src/contracts/crm-connector.ts";
import { isShownPerson } from "../../../files/person-files.ts";
import { checkClientLogo, parseClientId } from "../../../logos/client-logos.ts";
import { parseDecide } from "../../doubles.ts";
import { parsePhotoPerson } from "../../person-photos.ts";
import { parseOpenRequests, parseRequestId, parsePersonId } from "../requests.ts";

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

test("a photo, a file, a logo, a duplicate and the requests of a client take an id with letters", () => {
  const hash = "0".repeat(24);
  for (const raw of ["51001", "003Ab00000InvAAA", "s2-51001"]) {
    const person = `candidate:${raw}`;
    assert.equal(parsePhotoPerson(person), person);
    assert.ok(isShownPerson(person));
    assert.equal(parseClientId(`company:${raw}`), raw);
    assert.equal(checkClientLogo(raw).reason, "type", "the id is not what is refused");
    assert.equal(parseDecide({ pair: `${person}~${hash}`, decision: "same" }).copyId, person);
    assert.equal(parseOpenRequests({ client: `company:${raw}` }).client, raw);
  }
  for (const raw of ["", "1/2", "1.d", "x y", "1".repeat(41)]) {
    assert.equal(parsePhotoPerson(`candidate:${raw}`), null);
    assert.ok(!isShownPerson(`candidate:${raw}`));
    assert.equal(parseClientId(`company:${raw}`), null);
    assert.throws(() => parseDecide({ pair: `candidate:${raw}~${hash}`, decision: "same" }));
    assert.throws(() => parseOpenRequests({ client: `company:${raw}` }));
  }
});
