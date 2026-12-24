/* The window of a connector on Connections (screen-connections.ts), opened from its row: the connector's own
   connect-window.js in the frame of the kit (public/app/_kit/connect-kit.js). An administrator sees the other services of
   the part beside it; picking one opens its window in place of this one. The server tests a service before it switches:
   a window closed before a test leaves the one in use as it was, and one closed during a test says when it did connect. */
import type { Card } from "./connector-row.ts";
import type { Choices, Option } from "./connector-pick.ts";

export type KitAnswer = { result?: string; reason?: string } | undefined;
export type KitWindow = {
  kind: string;
  name: string;
  state: { state: string; last4: string | null; reason?: string | null; account?: string | null };
  brand: unknown;
  services?: (Option & { current: boolean })[];
  pick?: (name: string) => void;
  leave?: { words: string; go: () => Promise<string | undefined> } | null;
  mayType?: boolean;
  say?: (message: unknown, fallback: string) => string;
  done: (answer: KitAnswer) => void;
};
export type ConnectKitApi = { answers?: unknown; open(mod: unknown, opts: KitWindow): { close?(): void } };
export type WindowDeps = {
  kit: () => Promise<ConnectKitApi>;
  /** the connector's own connect-window.js */
  load: (kind: string, name: string) => Promise<unknown>;
  brand: unknown;
  admin: boolean;
  /** the services of this part; null for a member */
  choices: Choices | null;
  leave: { words: string; go: () => Promise<string | undefined> } | null;
  say: (message: unknown, fallback: string) => string;
  /** connected, failed (the window stays open) or closed; changed: another service is in use now */
  answered: (answer: { result: string; changed: boolean }) => void;
};

let coming: Promise<ConnectKitApi> | null = null;
/** The kit once both its files are here: connect-kit.js sets window.ConnectKit, connect-kit-answers.js adds answers to it. */
const kitNow = () => {
  const k: ConnectKitApi | undefined = Reflect.get(window, "ConnectKit");
  return k?.answers ? k : undefined;
};
const script = (file: string) =>
  new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = `../_kit/${file}`;
    s.async = false; /* both are asked for at once and run in this order */
    s.onload = ok;
    s.onerror = no;
    document.head.appendChild(s);
  });
/** The kit, loaded at the first window. */
export function windowKit(): Promise<ConnectKitApi> {
  const loaded = kitNow();
  if (loaded) return Promise.resolve(loaded);
  coming ||= Promise.all([script("connect-kit.js"), script("connect-kit-answers.js")])
    .catch(() => {})
    .then(() => {
      const k = kitNow();
      if (k) return k;
      coming = null; /* the next press asks again */
      throw new Error("the window kit did not load");
    });
  return coming;
}

/** The service to open on: the one in use, or the only real one when nothing real is in use yet. */
function first(card: Card, choices: Choices | null) {
  const mine = choices?.options.find(o => o.name === card.name);
  const real = choices?.options.filter(o => !o.idle && o.loads) ?? [];
  return mine?.idle && real.length === 1 ? real[0].name : card.name;
}

let opening = false;

/** One window at a time: a second press while one is on its way, or on screen, opens nothing. */
export async function openConnector(card: Card, d: WindowDeps): Promise<void> {
  if (opening || document.querySelector("[data-ck-veil]")) return;
  opening = true;
  try {
    await draw(card, d);
  } finally {
    opening = false;
  }
}

async function draw(card: Card, d: WindowDeps): Promise<void> {
  const kit = await d.kit();
  /* the service in use, which a window that stays open may have changed */
  let current = card.name;
  async function show(name: string) {
    const mod = await d.load(card.kind, name);
    const inUse = name === card.name && current === name;
    const state = card.state === "connected" || card.state === "failed" ? card.state : "not-connected";
    const frame = kit.open(mod, {
      kind: card.kind,
      name,
      state: inUse
        ? { state, last4: card.last4, reason: card.reason, account: card.account }
        : { state: "not-connected", last4: null },
      brand: d.brand,
      services: d.choices?.options.map(o => ({
        ...o,
        current: o.name === (current === card.name ? d.choices?.current : current)
      })),
      pick: other => {
        frame.close?.();
        show(other).catch(() => d.answered({ result: "unopened", changed: false }));
      },
      leave: inUse ? d.leave : null,
      mayType: d.admin,
      say: d.say,
      done: a => {
        const result = a?.result ?? "closed";
        if (result === "connected") frame.close?.();
        const changed = result === "connected" && name !== current;
        if (changed) current = name;
        d.answered({ result, changed });
      }
    });
  }
  await show(first(card, d.choices));
}
