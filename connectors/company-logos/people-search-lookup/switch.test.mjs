/* The paid switch of the logo lookup: loaded by the server (with settings) and the switch off, find() answers the typed
   not-connected error that names the switch, and nothing is asked; loaded with no settings (the kind's contract tests),
   it answers its recorded invented replies as before. Any outside address throws here. Invented company names only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import create, { LIVE_VAR } from "./index.mjs";
import { ConnectorError } from "../../../server/connectors/errors.mjs";

{
  globalThis.fetch = async () => {
    throw new Error("a test asked an outside address");
  };
}

test("with settings and the switch off: not-connected naming the switch; with no settings: the recorded replies", async () => {
  for (const off of [undefined, "0", "false", ""]) {
    const c = create({ settings: {}, env: off === undefined ? {} : { [LIVE_VAR]: off } });
    await assert.rejects(
      c.find({ company: "Invented Brennholt", site: null }),
      e => e instanceof ConnectorError && e.code === "not-connected" && e.message.includes(LIVE_VAR),
      `switch ${JSON.stringify(off)}`
    );
  }
  const recorded = await create({ env: {} }).find({ company: "Invented Brennholt", site: null });
  assert.match(recorded.via, /recorded invented replies/);
});
