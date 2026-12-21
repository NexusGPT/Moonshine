/* The messaging account id of a connection is named messagingAccountId in the core (no vendor's name). A connection document
   stored under the old name, unipileAccountId, still reads; a save writes the neutral column, read back under the new name
   only. No database: the contract's reader and the database layer's name bridge (server/app/db/names.mjs). Invented values. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readStoredConnection, connectionSchema } from "../../../../src/contracts/records.mjs";
import { wireToColumns, rowToWire } from "../names.mjs";

const OLD = {
  id: "conn-invented-1",
  memberId: "member-invented-1",
  provider: "linkedin",
  product: "LinkedIn",
  unipileAccountId: "acc-invented-7",
  state: "connected",
  lastSyncAt: null,
  lastTestAt: null,
  recruiterContract: null,
  inmailCreditsLeft: null,
  sample: false
};

test("a stored connection with the old field name reads as messagingAccountId; a save writes the new name and never the old", () => {
  const read = readStoredConnection(OLD);
  assert.equal(read.messagingAccountId, "acc-invented-7");
  assert.equal(Object.hasOwn(read, "unipileAccountId"), false, "the old name is not kept");
  assert.equal(connectionSchema.safeParse(OLD).success, false, "nothing is written under the old name");
  const { columns, values } = wireToColumns(read);
  assert.equal(values[columns.indexOf("provider_account_id")], "acc-invented-7");
  assert.equal(
    columns.some(c => /unipile/.test(c)),
    false
  );
  const back = rowToWire({ id: "conn-invented-1", provider_account_id: "acc-invented-7" });
  assert.deepEqual(Object.keys(back).sort(), ["id", "messagingAccountId"]);
});
