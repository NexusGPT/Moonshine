/* A campaign the service refuses is never shown as running: its sequence, or the people who could not join, say why.
   In memory, a stand-in service, invented data. Run: node --test server/app/schedule/tests/campaign-refused.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectorError } from "../../../connectors/errors.ts";
import { service } from "./_campaign-service.ts";
import { BOUND, campaignWorld, campOf, personOf, tick, YSOLDE } from "./_campaign-world.ts";

const REFUSED = "the messaging service refused the key: it is wrong or revoked";
const refuse = async () => {
  throw new ConnectorError("refused", REFUSED);
};

test("a role, a campaign or the limits refused: the sequence waits and says why, and runs again once the service takes it", async () => {
  for (const fn of ["ensureClient", "ensureRole", "startCampaign", "setDailyLimits"] as const) {
    const db = campaignWorld(),
      S = service();
    const out = await tick(db, { ...S, [fn]: refuse });
    assert.equal(out.ok, false);
    assert.equal(campOf(db).held, `the campaign could not go: ${REFUSED}. It is tried again by itself`, fn);
    await tick(db, S);
    assert.equal(campOf(db).held, undefined, `${fn}: cleared once it went`);
    assert.equal(campOf(db).campaign, "cmp_1");
  }
});

test("a key revoked under a running campaign: the sequence says its campaign cannot be reached", async () => {
  const db = campaignWorld({}, { "@campaign": BOUND }),
    S = service();
  S.hold("cmp_1", "active", [["enr_0", String(YSOLDE.linkedin)]]);
  await tick(db, { ...S, findCampaigns: refuse, readCampaign: refuse, listPeople: refuse, setCampaignStatus: refuse });
  assert.match(String(campOf(db).held), /refused the key/);
});

test("a campaign that could not be paused says it may still be sending", async () => {
  const db = campaignWorld({ rules: [true, true, true, true] }, { "@campaign": BOUND }),
    S = service();
  S.hold("cmp_1", "active");
  await tick(db, { ...S, setCampaignStatus: refuse });
  assert.match(String(campOf(db).held), /may still be sending/);
});

test("people a running campaign could not take wait with why, and the sequence still runs for the others", async () => {
  const db = campaignWorld({}, { "@campaign": BOUND }),
    S = service();
  S.hold("cmp_1", "active");
  await tick(db, { ...S, addPeople: refuse });
  assert.equal(campOf(db).held, undefined);
  assert.match(String(personOf(db).held), /refused the key/);
  await tick(db, S);
  assert.equal(personOf(db).held, undefined);
});

test("a sequence archived, restored and started again goes on with its own campaign", async () => {
  const db = campaignWorld({ state: "archived" }, { "@campaign": BOUND }),
    S = service();
  S.hold("cmp_1", "active");
  const status = () => S.campaigns.get("cmp_1")?.status;
  await tick(db, S);
  assert.equal(status(), "paused");
  db.doc("x.sequences").d.list[0].state = "active";
  await tick(db, S);
  assert.deepEqual([status(), campOf(db).held], ["active", undefined]);
});
