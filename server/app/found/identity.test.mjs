/* Run: node --test server/app/found/identity.test.mjs */
import { it } from "node:test";
import assert from "node:assert/strict";
import { identityOf, handleOf, handleOfValue, vendorIdOf } from "./identity.mjs";
import { excludeKeys } from "../../../connectors/people-search/renidly/lib/run.mjs";

it("I1 an address is brought to its handle by the exclude rule: lower case, decoded, no slash, query or fragment", () => {
  const cases = [
    "https://www.linkedin.com/in/Zorvan-Quillet-1/",
    "http://be.linkedin.com/in/zorvan-quillet-1?trk=x",
    "linkedin.com/in/zorvan%2Dquillet%2D1#top",
    "www.LinkedIn.com/in/ZORVAN-QUILLET-1"
  ];
  for (const c of cases) {
    assert.equal(handleOfValue(c), "zorvan-quillet-1", c);
    assert.equal(handleOfValue(c), excludeKeys([c])[0], `same as excludeKeys for ${c}`);
  }
  assert.equal(handleOfValue("Vellis-Ardon-2"), "vellis-ardon-2", "a bare handle is lower case");
  assert.equal(handleOfValue("https://example.invalid/in/someone"), null, "an address of another site gives no handle");
  assert.equal(handleOfValue(""), null);
  assert.equal(handleOfValue(null), null);
});

it("I2 key li:<handle> with a handle; <vendor>:<id> without one; null with neither", () => {
  assert.deepEqual(identityOf("renidly", { id: "rn-1", handle: "Vellis-Ardon-1" }), {
    key: "li:vellis-ardon-1",
    handle: "vellis-ardon-1",
    vendor: "renidly",
    vendorId: "rn-1"
  });
  assert.deepEqual(
    identityOf("pdl", { id: "pdlid-1", linkedin: "https://www.linkedin.com/in/zorvan-quillet-1" }).key,
    "li:zorvan-quillet-1"
  );
  assert.deepEqual(identityOf("pdl", { id: "pdlid-2", linkedin: null }), {
    key: "pdl:pdlid-2",
    handle: null,
    vendor: "pdl",
    vendorId: "pdlid-2"
  });
  assert.equal(identityOf("pdl", { id: "pdl-pdlid-3" }).key, "pdl:pdlid-3", "the page's pdl- mark is removed");
  assert.equal(vendorIdOf("renidly", "pdl-x"), "pdl-x", "only for the pdl vendor");
  assert.equal(identityOf("pdl", { name: "Zorvan Quillet" }).key, null, "a name alone is no identity");
  assert.equal(identityOf("Bad Vendor", { id: "1" }).key, null, "a vendor name outside the shape gives no key");
});

it("I3 two vendors with one handle give ONE key; the same name with two ids and no handle gives TWO keys (never a merge by name)", () => {
  const a = identityOf("pdl", {
    id: "pdlid-9",
    name: "Zorvan Quillet",
    linkedin: "https://www.linkedin.com/in/zorvan-quillet-9/"
  });
  const b = identityOf("renidly", { id: "rn-9", name: "Someone Else", handle: "ZORVAN-QUILLET-9" });
  assert.equal(a.key, b.key);
  const c = identityOf("pdl", { id: "pdlid-10", name: "Zorvan Quillet" }),
    d = identityOf("pdl", { id: "pdlid-11", name: "Zorvan Quillet" });
  assert.notEqual(c.key, d.key);
});

it("I4 the handle field wins over the address; an extra handle wins over both", () => {
  assert.equal(handleOf({ handle: "first-h", linkedin: "https://www.linkedin.com/in/second-h" }), "first-h");
  assert.equal(
    identityOf("renidly", { id: "rn-1", handle: "first-h" }, { handle: "https://www.linkedin.com/in/Third-H/" }).key,
    "li:third-h"
  );
});
