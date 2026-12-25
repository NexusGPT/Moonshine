/* What another screen hands to New need (arrive.ts). Run: node --test public/app/ui/newneed/arrive.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";

const plain = { addEventListener() {}, body: { dataset: {} } };
for (const [name, value] of Object.entries({
  window: plain,
  document: plain,
  location: { search: "?nostore=1" },
  fetch: async () => Response.json({})
}))
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const { start } = await import("../store.ts");
start();
const { shared } = await import("../shared.ts"),
  { S } = await import("./state.ts"),
  { enter } = await import("./arrive.ts"),
  { listed, waiting } = await import("./listed.ts"),
  { requests } = await import("./copy.ts");

test('"From a job description" opens an empty text to paste in: no client, no pool and no request is chosen', () => {
  shared.O01 = () => Object.assign(Object.create(null), { needs: [], crm: [] });
  shared.O01NNPICK = { from: "jd" };
  enter(Object.create(null));
  assert.equal(shared.O01NNPICK, null);
  const { tab, client, pool, reqObj, jd } = S;
  assert.deepEqual(
    { tab, client, pool, reqObj, jd },
    { tab: "paste", client: null, pool: false, reqObj: null, jd: "" }
  );
});

test('"Mine only" keeps the requests of the signed-in person, and none while nobody knows who that is', () => {
  const row = (id: string, manager: string) => ({
    ...{ id, t: id, c: "", d: "", place: null, team: "", noText: false },
    manager
  });
  const X = Object.assign(Object.create(null), { real: true, needs: [], teamMe: () => ({ id: "resource:1" }) });
  Object.assign(requests, { list: [row("a", "resource:1"), row("b", "resource:2")], total: 40, mine: false });
  assert.equal(waiting(X), 40);
  requests.mine = true;
  assert.deepEqual(
    listed(X).map(r => r.id),
    ["a"]
  );
  assert.equal(waiting(X), 1);
  X.teamMe = () => null;
  assert.equal(listed(X).length, 0);
});
