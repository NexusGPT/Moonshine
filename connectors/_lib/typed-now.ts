/* The key typed in a connector's Connect window, read when it is used: one typed after the start counts from the next call on. */
import type { Given } from "../../server/connectors/contracts/_shapes.ts";

/** The typed key the app's database holds now, else the one the registry handed at load; "" when none. Never logged. */
export async function typedNow({ db, typedKey, env }: Given, kind: string, name: string): Promise<string> {
  if (db && typeof db.query === "function") {
    const { typedKeyOf } = await import("../../server/app/usecases/connections/connector-keys.ts");
    const k = await typedKeyOf(db, kind, name, { env });
    if (k) return k;
  }
  return typedKey?.() || "";
}
