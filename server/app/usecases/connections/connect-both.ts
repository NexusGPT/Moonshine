/* One key that serves two parts of the app (a connector's alsoConnects), typed once. A service just put in use takes the other part
   too, only where nothing real is in use there. A key changed later follows to the other part only where the key before it was
   already the same: an agency that gave the two parts different keys keeps both. */

import type { Database } from "../../db/database.ts";
import type { LoadedMap } from "../../../connectors/registry.ts";
import { installed } from "../../../connectors/registry.ts";
import type { Settings } from "./connector-choice.ts";
import { connectService } from "./connect-service.ts";
import { connectorKey, windowCall } from "./connector-keys.ts";
import { pauseWithKey } from "../../schedule/sequences.ts";

type Asked = { db: Database; connectors: LoadedMap; kind: string; name: string };

/** The keys of the part and of the others before a new one is kept: what followKey compares. */
export const keysBefore = async ({ db, connectors, kind, name }: Asked) => {
  const own = (await connectorKey(db, kind, name)).key;
  const others = connectors[kind]?.connector.alsoConnects ?? [];
  const same: string[] = [];
  for (const other of others)
    if (own && connectors[other]?.name === name && (await connectorKey(db, other, name)).key === own) same.push(other);
  return same;
};

/** A key about to replace the one the messages go with (typed on their own card, or on a part whose key they share): once the
    service takes it, the campaigns made with the old one are paused, as another team's key could not reach them any more. Answers how
    many may still be sending. */
export async function pauseBefore({ db, connectors, kind, name, same, key }: Asked & { same: string[]; key: string }) {
  const { connector, name: used } = connectors.messaging;
  const shares =
    connectors[kind]?.connector.alsoConnects?.includes("messaging") &&
    (same.includes("messaging") || !(await connectorKey(db, "messaging", name)).key);
  if (used !== name || (kind !== "messaging" && !shares)) return 0;
  if ((await connector.connect.test({ key })).state !== "connected") return 0;
  return pauseWithKey(db, connector, name);
}

export async function followKey(x: Asked & { same: string[]; key: string; by: string }) {
  for (const kind of x.same)
    await windowCall({ ...x, kind, fn: "test", body: { key: x.key }, from: null, admin: true });
}

/** Answers the parts connected with this one. */
export async function connectOthers(x: Asked & { settings: Settings; key?: string; by: string }) {
  const done: string[] = [];
  for (const kind of x.connectors[x.kind]?.connector.alsoConnects ?? []) {
    const now = x.connectors[kind];
    const nothing = now?.connector.sample === true || now?.connector.off === true;
    if (!nothing || !installed(kind, x.name)) continue;
    const answer = await connectService({ ...x, kind, body: { key: x.key }, from: null });
    if (answer.state === "connected") done.push(kind);
  }
  return done;
}
