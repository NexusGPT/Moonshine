// The person id of the CV route: every id the CRM contract allows (personKey), text ones too, and nothing else. No database, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCvPerson } from "./person-cv.mjs";
import { personKey } from "../../../src/contracts/crm-connector.mjs";

const allowed = v => {
  try {
    personKey(v);
    return true;
  } catch {
    return false;
  }
};

test("the CV route takes a person id exactly when the CRM contract does", () => {
  const ids = [
    "candidate:8201",
    "resource:8201",
    "resource:roster-1",
    "candidate:x",
    "resource:A_b-9",
    `candidate:${"x".repeat(40)}`,
    `candidate:${"x".repeat(41)}`,
    "candidate:a b",
    "candidate:",
    "company:1",
    "opportunity:1",
    "candidate:é",
    "candidate:8201.d",
    "hold:candidate:8201",
    "8201",
    ""
  ];
  for (const v of ids) assert.equal(parseCvPerson(v) !== null, allowed(v), `person ${JSON.stringify(v)}`);
  assert.equal(parseCvPerson("resource:roster-1"), "resource:roster-1");
  assert.equal(parseCvPerson(42), null);
});
