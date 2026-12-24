/* A service an administrator connects from its window while another one is in use: it is loaded beside the one in use and
   tested, and takes its place only when the test passes. A test that fails leaves the one in use as it was. The window may
   first ask for what the test needs, such as a sign-in link: that puts nothing in use. */

import type { Database } from "../../db/database.ts";
import { tryConnector, type LoadedMap } from "../../../connectors/registry.ts";
import { choose, type Settings } from "./connector-choice.ts";
import { ConnectionRefusal, connectorKey, needsKey, whyItWaits, windowCall } from "./connector-keys.ts";

export async function connectService({
  db,
  settings,
  connectors,
  kind,
  name,
  fn = "test",
  body,
  by,
  from
}: {
  db: Database;
  settings: Settings;
  connectors: LoadedMap;
  kind: string;
  name: string;
  fn?: string;
  body: { key?: unknown };
  by: string;
  from?: string | null;
}) {
  const { loaded, problem } = await tryConnector(kind, name, { settings, db });
  if (!loaded) throw new ConnectionRefusal("refused", problem ?? "the connector did not load", "name");
  const beside: LoadedMap = { ...connectors };
  beside[kind] = loaded;
  const ask = { db, connectors: beside, kind, name, fn, body, by, from, trial: true, admin: true };
  if (fn !== "test") return windowCall(ask);
  const typed = typeof body.key === "string" && body.key.trim() !== "";
  const none = { state: "failed", reason: "type its key first", source: null, last4: null };
  /* a connector that says it has no key would answer invented replies, and its test would pass on them */
  const says = loaded.connector.connect.needsKey !== undefined && (await needsKey(loaded));
  const saved = await connectorKey(db, kind, name);
  /* a saved key that does not open is there: the test below says so */
  if (!typed && says && !saved.key && !saved.error) {
    /* one that would still wait with a key lacks something else too, such as a setting of the server: it says what */
    const { loaded: keyed } = await tryConnector(kind, name, { settings, db, key: "any-key" });
    const more = typeof keyed?.connector.connect.needsKey === "function" && (await needsKey(keyed));
    return { ...none, ...(more ? await whyItWaits(loaded) : null) };
  }
  const answer = await windowCall(ask);
  if (answer.state === "connected") await choose({ db, settings, kind, name, by });
  return answer;
}
