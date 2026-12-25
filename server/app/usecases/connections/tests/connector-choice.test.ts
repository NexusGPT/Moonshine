/* A service picked on Connections (connector-choice.ts), on a scratch database of the server DATABASE_URL names, made and
   dropped here; skipped, with the reason, when it is not set. Invented data only.
   Run: DATABASE_URL=... node --test server/app/usecases/connections/tests/connector-choice.test.ts */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { runnerOf } from "../../../../ai/step.ts";
import { PICKABLE } from "../../../../connectors/kinds.ts";
import { currentConnectors, forgetConnectors } from "../../../../connectors/registry.ts";
import { readSettings } from "../../../../settings/load.ts";
import { STATE_SQL } from "../../../crm-copy/schema.ts";
import { createDatabase } from "../../../db/database.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { MARK } from "../../setup/start.ts";
import { applyChoices, CHOICE_KEY, choicesOf, choose, readChoices } from "../connector-choice.ts";

const SCRATCH = `ms_scratch_connector_choice_t${process.pid}`;
const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
const admin = skip ? null : createDatabase({ connectionString: testDatabaseUrl("postgres") });
const db = createDatabase({ connectionString: skip ? undefined : testDatabaseUrl(SCRATCH) });
const fresh = () => {
  const { settings, problems } = readSettings();
  assert.ok(settings, String(problems));
  return settings;
};
before(async () => {
  if (!admin) return;
  await admin.query(`create database ${SCRATCH}`);
});
after(async () => {
  forgetConnectors();
  if (!admin) return;
  await db.close();
  await admin.query(`drop database if exists ${SCRATCH}`);
  await admin.close();
});

test("a pick is in use at once, is kept for the next start, and goes when the file's own is picked", {
  skip
}, async () => {
  assert.deepEqual(await readChoices(db), {}, "a first start, before the table is made");
  await db.query(STATE_SQL);
  forgetConnectors();
  const settings = fresh();
  const map = await currentConnectors(settings, { db });
  assert.equal(map.crm.name, "sample");
  await choose({ db, settings, kind: "crm", name: "folio", by: "u-inv" });
  assert.equal(map.crm.name, "folio", "every caller holds this map");
  assert.equal(settings.connectors.crm, "folio", "callers that read the settings see it too");
  assert.equal((await readChoices(db)).crm.by, "u-inv");
  const next = fresh();
  await applyChoices(next, db);
  assert.equal(next.connectors.crm, "folio", "the next start");
  await choose({ db, settings: next, kind: "crm", name: "sample", by: "u-inv" });
  assert.deepEqual(await readChoices(db), {}, "the file's own: nothing kept");
  assert.equal(map.crm.name, "sample");
});

test("a picked AI runner runs every step, over the file's runner of each step; the file's come back with it", {
  skip
}, async () => {
  const settings = fresh();
  await choose({ db, settings, kind: "ai-steps", name: "direct", by: "u-inv" });
  assert.equal(runnerOf("read-need", settings), "direct");
  await choose({ db, settings, kind: "ai-steps", name: "canned", by: "u-inv" });
  assert.equal(runnerOf("read-need", settings), "canned");
});

test("sign-in, an unknown name, a path and a test connector are refused, and change nothing", { skip }, async () => {
  const settings = fresh();
  for (const [kind, name, code] of [
    ["sign-in", "nexus", "invalid"],
    ["crm", "nobody", "not-found"],
    ["crm", "../../server", "not-found"],
    ["crm", "fixture", "not-found"]
  ])
    await assert.rejects(choose({ db, settings, kind, name, by: "u-inv" }), { code });
  assert.deepEqual(settings.connectors, fresh().connectors);
  assert.deepEqual(await readChoices(db), {});
});

test("a kept pick whose connector is gone, or of a part set in the file only, never stops a start: the file's is used", {
  skip
}, async () => {
  const kept = { crm: { name: "gone", by: "u", at: "" }, "sign-in": { name: "nexus", by: "u", at: "" } };
  await db.query(
    "insert into app_state (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
    [CHOICE_KEY, kept]
  );
  const settings = fresh();
  await applyChoices(settings, db);
  assert.deepEqual(settings.connectors, fresh().connectors);
});

test("the choices name every connector of the installation, the one in use and the file's", async () => {
  const c = await choicesOf(fresh());
  assert.deepEqual(Object.keys(c), PICKABLE);
  assert.equal(c.crm.current, "sample");
  assert.equal(c.crm.file, "sample");
  assert.ok(c["people-search"].options.some((o: { name: string }) => o.name === "pdl"));
});

test("the preferred service comes first and says why, one at most a kind; every service a firm may use has its logo", async () => {
  type Listed = { name: string; label: string; idle: boolean; example: boolean; preferred?: string[]; logo?: object };
  const c = await choicesOf(fresh());
  for (const kind of PICKABLE) {
    const real: Listed[] = c[kind].options.filter((o: Listed) => !o.idle);
    assert.ok(real.filter(o => o.preferred).length <= 1, kind);
    assert.ok(
      real.slice(1).every(o => !o.preferred),
      `${kind}: listed first`
    );
    if (["crm", "people-search", "messaging", "ai-steps"].includes(kind))
      assert.deepEqual(
        real.filter(o => !o.example && !o.logo).map(o => o.label),
        [],
        `${kind}: no letter in place of a logo`
      );
  }
  for (const kind of ["people-search", "messaging"]) {
    const [, { name, preferred }] = c[kind].options;
    assert.equal(name, "prism", kind);
    assert.ok(preferred.length > 1, "with its reasons");
  }
});

test("the sample services bring the sample agency back only where it was chosen, whatever is in use now", {
  skip
}, async () => {
  const samples = async (settings = fresh()): Promise<string[]> => {
    const kinds = await choicesOf(settings, db);
    return PICKABLE.flatMap(kind => kinds[kind].options.filter(o => o.sample).map(o => o.name));
  };
  assert.deepEqual(await samples(), [], "an installation on its own data");
  await db.query("insert into app_state (key, value) values ($1, 'true')", [MARK]);
  try {
    const names = ["sample", "sample", "dry-run", "canned"];
    assert.deepEqual((await samples()).sort(), [...names].sort());
    const settings = fresh();
    Object.assign(settings.connectors, {
      crm: "folio",
      "people-search": "pdl",
      messaging: "prism",
      "ai-steps": "direct"
    });
    assert.deepEqual((await samples(settings)).sort(), [...names].sort(), "nothing of the sample is in use");
  } finally {
    await db.query("delete from app_state where key = $1", [MARK]);
  }
});
