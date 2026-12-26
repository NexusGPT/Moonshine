/* A new messaging key (connect-both.ts pauseBefore): the campaigns made with the key it replaces are paused through that key, and a
   sequence whose campaign is another team's says so. A stand-in service on this machine, a scratch database of the server
   DATABASE_URL names. Invented data only.
   Run: DATABASE_URL=... node --test server/app/usecases/connections/tests/key-change.test.ts */
import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import { currentConnectors, forgetConnectors } from "../../../../connectors/registry.ts";
import { readSettings } from "../../../../settings/load.ts";
import { STATE_SQL } from "../../../crm-copy/schema.ts";
import { createDatabase } from "../../../db/database.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { runCampaigns, INSTALL_KEY } from "../../../schedule/sequence-campaigns.ts";
import { pauseBefore } from "../connect-both.ts";
import { connectService } from "../connect-service.ts";
import { windowCall } from "../connector-keys.ts";

const SCRATCH = `ms_scratch_key_change_t${process.pid}`;
const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
const admin = skip ? null : createDatabase({ connectionString: testDatabaseUrl("postgres") });
const db = createDatabase({ connectionString: skip ? undefined : testDatabaseUrl(SCRATCH) });
const [OLD, SAME, OTHER, WRONG] = ["old-1a1a", "same-2b2b", "other-3c3c", "wrong-4d4d"].map(k => `invented-key-${k}`);
const by = "u-inv",
  metadata = { install: "install-invented", sequence: "s1", key: "k" };
let status = "active",
  revoked = false;
const service = http.createServer((req, res) => {
  const key = String(req.headers.authorization).slice("Bearer ".length),
    known = [OLD, SAME, OTHER].includes(key) && !(revoked && key === OLD),
    ours = key !== OTHER;
  let sent = "";
  req.on("data", d => {
    sent += d;
  });
  req.on("end", () => {
    const say = (code: number, body: object) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const path = String(req.url).split("?")[0];
    if (!known) return say(401, { error: { code: "unauthorized" } });
    if (path === "/campaigns") return say(200, { data: ours ? [{ id: "cmp_1", status, metadata }] : [] });
    if (path === "/campaigns/cmp_1" && ours) {
      if (req.method === "PATCH") status = JSON.parse(sent).status;
      return say(200, { id: "cmp_1", status });
    }
    return path === "/accounts" ? say(200, { data: [] }) : say(404, { error: { code: "not_found" } });
  });
});

before(async () => {
  if (!admin) return;
  await new Promise<void>(r => service.listen(0, "127.0.0.1", () => r()));
  const at = service.address();
  process.env.APP_PRISM_BASE = `http://127.0.0.1:${at && typeof at === "object" ? at.port : 0}`;
  process.env.APP_PRISM_KEY_FILE = "/nonexistent";
  process.env.APP_KEYS_SECRET = Buffer.alloc(32, 7).toString("base64");
  await admin.query(`create database ${SCRATCH}`);
  await db.query(STATE_SQL);
});
after(async () => {
  forgetConnectors();
  service.close();
  if (!admin) return;
  await db.close();
  await admin.query(`drop database if exists ${SCRATCH}`);
  await admin.close();
});

/** Messages connected with the old key, and one sequence whose campaign runs there. */
async function connected() {
  forgetConnectors();
  status = "active";
  revoked = false;
  await db.query("delete from app_state");
  const { settings } = readSettings();
  assert.ok(settings);
  const connectors = await currentConnectors(settings, { db });
  const x = { db, settings, connectors, kind: "messaging", name: "prism", by };
  assert.equal((await connectService({ ...x, body: { key: OLD } })).state, "connected");
  const put = "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'test')";
  await db.query(put, [INSTALL_KEY, JSON.stringify({ id: metadata.install })]);
  const runs = { s1: { "@campaign": { campaign: "cmp_1", status: "active", by: "prism" } } };
  const list = [{ id: "s1", name: "Planners", state: "active", steps: [] }];
  await db.query(put, ["x.sequences", JSON.stringify({ v: 1, d: { list, enrolled: {}, runs } })]);
  return x;
}
async function change(x: Awaited<ReturnType<typeof connected>>, key: string) {
  const left = await pauseBefore({ ...x, same: [], key });
  await windowCall({ ...x, fn: "test", body: { key }, from: null, admin: true });
  return left;
}
const camp = async () => {
  const { rows } = await db.query<{
    value: { d: { runs: { s1: { "@campaign": { held?: string; unsafe?: boolean } } } } };
  }>("select value from app_state where key = 'x.sequences'");
  return rows[0].value.d.runs.s1["@campaign"];
};
const job = async (x: Awaited<ReturnType<typeof connected>>) => {
  const { connector } = x.connectors.messaging;
  assert.ok(connector.startCampaign);
  await runCampaigns({ db, messaging: connector, now: new Date(), name: "prism" });
};

test("another team's key: the campaign is paused with the old key first, and the sequence says whose it is", {
  skip
}, async () => {
  const x = await connected();
  assert.equal(await change(x, OTHER), 0);
  assert.equal(status, "paused");
  await job(x);
  assert.match(String((await camp()).held), /messaging key used before/);
  await windowCall({ ...x, fn: "test", body: { key: OLD }, from: null, admin: true });
  await job(x);
  assert.doesNotMatch(String((await camp()).held), /messaging key used before/, "the key put back: it is found again");
});

test("a key the service refuses pauses nothing", { skip }, async () => {
  const x = await connected();
  await change(x, WRONG);
  assert.equal(status, "active");
});

test("an old key that no longer opens: the campaigns that may still send are told, and kept told with another team's key", {
  skip
}, async () => {
  const x = await connected();
  revoked = true;
  assert.equal(await change(x, OTHER), 1);
  await job(x);
  assert.match(String((await camp()).held), /may still be sending/);
  await windowCall({ ...x, fn: "test", body: { key: SAME }, from: null, admin: true });
  await job(x);
  assert.equal((await camp()).unsafe, undefined, "the same team's new key reaches the campaign: nothing is unsafe");
});
