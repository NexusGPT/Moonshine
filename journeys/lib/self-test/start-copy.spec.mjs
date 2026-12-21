/* Self-test of the runner part L2, app.startCopy(copyDir, { settings }): a second app from a repository copy,
   with that copy's settings file, on its own empty scratch database (the app's database steps applied).
   Must PASS. The stop at the end of a FAILING test: start-copy-fails.spec.mjs and start-copy-gone.spec.mjs. */

import { test, expect, step } from "../journey.mjs";
import { plantFor } from "../plant.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const reach = async url => {
  try {
    const r = await fetch(`${url}/api/healthz`, { signal: AbortSignal.timeout(3000) });
    return r.status;
  } catch {
    return "no answer";
  }
};

test("self-test L2: a second app from a copy, on its own scratch database", async ({ app, repoCopy }) => {
  let started;
  let db;
  await step("SELF#1", "the runner offers app.startCopy", async () => {
    expect(typeof app.startCopy, "self-test L2: app.startCopy is a function").toBe("function");
  });
  const copy = repoCopy();
  const settings = path.join(copy, "moonshine.settings.yaml");
  await step("SELF#2", "starts the copy with its settings file and gives its address and database", async () => {
    writeFileSync(
      settings,
      readFileSync(settings, "utf8").replace(/^(\s*name:\s*)Moonshine\b/m, "$1Invented Copy Agency")
    );
    started = await app.startCopy(copy, { settings });
    expect(started.url, "self-test L2: the address of the copy's app").toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(started.url, "self-test L2: another address than the run's app").not.toBe(app.url);
    expect(await reach(started.url), "self-test L2: the copy's app answers").toBe(200);
    const words = await (await fetch(`${started.url}/api/v3/boot/app`)).json();
    expect(words.brand?.name, "self-test L2: the copy's app reads the copy's settings file").toBe(
      "Invented Copy Agency"
    );
  });
  await step("SELF#3", "its database is its own and starts empty, with the app's database steps applied", async () => {
    expect(started.databaseUrl, "self-test L2: a database of its own").not.toBe(app.databaseUrl);
    expect(new URL(started.databaseUrl).hostname, "self-test L2: a database on this machine").toBe("127.0.0.1");
    db = plantFor(started.databaseUrl);
    const n = (await db.sql("select count(*)::int as n from app_state where updated_by = 'journey-plant'"))[0].n;
    expect(n, "self-test L2: no planted document in the new database").toBe(0);
    const steps = (
      await db.sql("select count(*)::int as n from information_schema.tables where table_name = 'app_state'")
    )[0].n;
    expect(steps, "self-test L2: the database steps made the app's tables").toBe(1);
  });
  await step("SELF#4", "a second start on the same database, then stop: the address no longer answers", async () => {
    const again = await app.startCopy(copy, { settings, databaseUrl: started.databaseUrl });
    expect(again.databaseUrl, "self-test L2: the given database is used").toBe(started.databaseUrl);
    expect(await reach(again.url), "self-test L2: the second start answers").toBe(200);
    await again.stop();
    expect(await reach(again.url), "self-test L2: after stop(), no answer").toBe("no answer");
    await db.close();
  });
  await step("SELF#5", "a copy whose settings are wrong is refused with the server's own line", async () => {
    const bad = repoCopy();
    const file = path.join(bad, "moonshine.settings.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace(/^(\s*scheduled-jobs:\s*)fixture\b/m, "$1invented-missing"));
    let said = "";
    try {
      await app.startCopy(bad, { settings: file });
    } catch (e) {
      said = String(e.message);
    }
    expect(said, "self-test L2: the refusal carries the server's line naming the setting").toMatch(/scheduled-jobs/);
  });
});
