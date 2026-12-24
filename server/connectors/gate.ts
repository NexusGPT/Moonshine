/* The one refusal of a connector that may not answer yet. A connector without its key answers recorded replies, and a sample one
   invented records: neither may reach a screen, a job or a table as if it came from the agency's own service. The loader
   (registry.ts) puts this door around each connector an administrator can pick, so whoever asks, the call throws the error word
   "not-connected". The question is asked at each call: a key typed on Connections, or a sample agency added later, counts from the
   next call on. The error says the fixed words of errors.ts only, never a key or a setting. */

import type { AnyConnector } from "./contracts/_shapes.ts";
import { ConnectorError } from "./errors.ts";

/** Contract functions that say what a connector is and bring nothing in. Every other one is refused, a new one too. */
export const LEFT_ALONE: readonly string[] = Object.freeze(["live", "channels", "views", "cost"]);

/** Whether the connector waits for its key. One that cannot say is taken as waiting. */
async function waits(connector: AnyConnector, hasKey: boolean) {
  const says = connector.connect?.needsKey;
  /* a plain true says that the service needs a key, not that it waits for one */
  if (typeof says !== "function") return says === true && !hasKey;
  try {
    return await says.call(connector.connect);
  } catch {
    return true;
  }
}

/** The connector behind its door, and the question the door asks: the refusal, or null when the connector may answer. */
export function gated<C extends AnyConnector>(
  connector: C,
  given: {
    /** the names of the kind's contract */
    functions: string[];
    /** typed on Connections, or in the environment */
    hasKey: boolean;
    /** a key was typed on Connections and does not open on this server: nothing may answer in its place */
    unreadable?: boolean;
    sampleChosen: () => Promise<boolean>;
  }
): { connector: C; refused: () => Promise<ConnectorError | null> } {
  const refused = async () => {
    const no =
      given.unreadable ||
      (await waits(connector, given.hasKey)) ||
      (connector.sample === true && !(await given.sampleChosen()));
    return no ? new ConnectorError("not-connected") : null;
  };
  const asks = new Set(given.functions.filter(name => !LEFT_ALONE.includes(name)));
  /* one wrapper per function, so the same property is the same function each time it is read */
  const wrappers: Map<PropertyKey, (...args: unknown[]) => unknown> = new Map();
  const read = (k: PropertyKey) => {
    const v = Reflect.get(connector, k);
    if (typeof v !== "function") return v;
    const kept = wrappers.get(k);
    if (kept) return kept;
    const call = (...args: unknown[]) => Reflect.apply(v, connector, args);
    const door =
      typeof k === "string" && asks.has(k)
        ? async (...args: unknown[]) => {
            const no = await refused();
            if (no) throw no;
            return call(...args);
          }
        : call;
    wrappers.set(k, door);
    return door;
  };
  /* the target is an empty object, so a frozen connector's own properties set no rule on what the door answers */
  const door: C = new Proxy(Object.create(Object.prototype), {
    get: (_, k) => read(k),
    has: (_, k) => k in connector,
    ownKeys: () => Reflect.ownKeys(connector),
    getOwnPropertyDescriptor: (_, k) =>
      k in connector ? { value: read(k), enumerable: true, configurable: true, writable: true } : undefined
  });
  return { connector: door, refused };
}
