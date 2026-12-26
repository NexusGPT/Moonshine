/* A sequence paused, archived or deleted on the page (PUT /api/v3/state/x.sequences) is paused at the messaging service right after
   the save, not at the sequences job's next run; a pause that does not go is said on the sequence. A stand-in service, the documents
   in memory. Invented data only. Run: node --test server/app/routes/v3/state-pause.test.ts */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { currentConnectors, forgetConnectors } from "../../../connectors/registry.ts";
import { ConnectorError } from "../../../connectors/errors.ts";
import { loadSettings } from "../../../settings/load.ts";
import { BOUND, campaignWorld, campOf, type World } from "../../schedule/tests/_campaign-world.ts";
import { service } from "../../schedule/tests/_campaign-service.ts";
import { MIN_GEN, routes } from "./state.ts";

const S = service();
const refuse = async () => {
  throw new ConnectorError("unavailable", "the messaging service could not be reached");
};
let pause = S.setCampaignStatus;
before(async () => {
  const all = await currentConnectors(loadSettings());
  Object.assign(all.messaging, {
    name: "invented",
    connector: { ...S, setCampaignStatus: (x: object) => pause(x) }
  });
});
after(forgetConnectors);

const soon = async (done: () => boolean) => {
  for (let i = 0; i < 100 && !done(); i++) await new Promise(ok => setTimeout(ok, 5));
};
async function save(db: World, state: string | null, scope = "") {
  const doc = structuredClone(db.doc("x.sequences"));
  if (state) doc.d.list[0].state = state;
  else doc.d.list = [];
  const put = routes.find(r => r.method === "PUT");
  assert.ok(put);
  const fail = (code: string, message: string) => {
    throw Object.assign(new Error(message), { code });
  };
  await put.handler(
    Object.assign(Object.create(null), {
      requestId: "test",
      twin: false,
      db,
      query: new URLSearchParams(scope ? { scope } : {}),
      params: { key: "x.sequences" },
      req: {
        method: "PUT",
        headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "user-1", "x-vibe-user-email": "ines@example.test" }
      },
      readJson: async () => ({ value: doc, gen: MIN_GEN }),
      json: fail,
      fail
    })
  );
}
const world = () => {
  pause = S.setCampaignStatus;
  S.hold("cmp_1", "active");
  return campaignWorld({}, { "@campaign": { ...BOUND, by: "invented" } });
};
const status = () => S.campaigns.get("cmp_1")?.status;

test("paused, archived or deleted on the page: the campaign is paused at the service at once", async () => {
  for (const state of ["paused", "archived", null]) {
    await save(world(), state);
    await soon(() => status() === "paused");
    assert.equal(status(), "paused", String(state));
  }
});

test("a sequence still running, and a test scope's copy, ask the service nothing", async () => {
  const db = world(),
    asked = S.asked.length;
  await save(db, "active");
  await save(db, "paused", "inv-scope");
  await new Promise(ok => setTimeout(ok, 30));
  assert.equal(S.asked.length, asked);
});

test("a pause that does not go is said on the sequence", async () => {
  const db = world();
  pause = refuse;
  await save(db, "paused");
  await soon(() => campOf(db).held !== undefined);
  assert.match(String(campOf(db).held), /may still be sending: the messaging service could not be reached/);
});
