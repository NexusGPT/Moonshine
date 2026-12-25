/* The window of a connector on Connections (screen-connections.ts), opened from its row: the connector's own
   connect-window.js in the frame of the kit (public/app/_kit/connect-kit.js). An administrator sees the other services of
   the part beside it; picking one opens its window in place of this one. With no CRM in use, the CRMs are asked for first, as
   tiles, and no connector's window is loaded before one is pressed; the last tile imports a file, for a CRM that is not listed. The server tests a service before it switches:
   a window closed before a test leaves the one in use as it was, and one closed during a test says when it did connect. */
import type {
  Leaves,
  TestFacts,
  WindowCtx,
  WindowGroup,
  WindowKit
} from "../../../server/connectors/contracts/_shapes.ts";
import { actOn, type Card } from "./connector-row.ts";
import type { Choices, Option } from "./connector-pick.ts";

export type KitAnswer = { result?: string; reason?: string; next?: string; told?: true } | undefined;
export type KitWindow = {
  kind: string;
  name: string;
  state: {
    state: string;
    last4: string | null;
    reason?: string | null;
    account?: string | null;
    leaves?: Leaves;
    group?: WindowGroup;
    copied?: boolean;
  } & TestFacts;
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
  /** the CRMs whose people are in the lists now, for the window of another one, and whether the sample is still there */
  leaves?: { crms: { name: string | null; label: string }[]; sample?: boolean };
  say: (message: unknown, fallback: string) => string;
  /** connected, failed (the window stays open) or closed; changed: another service is in use now; copy: "Copy now" was
      pressed, so whoever opened the window starts the copy, and says so when it does not start; told: it said that the sample leaves then */
  answered: (answer: { result: string; changed: boolean; copy: boolean; told?: true }) => void;
  /** opens the import of a file, for an agency whose CRM is not listed */
  importFile?: () => void;
};

/** The last service to offer for the CRM: a file. No connector can have its name. */
const FILE: Option = {
  name: "@file",
  label: "My CRM isn't listed",
  loads: true,
  idle: false,
  logo: {
    box: "0 0 24 24",
    line: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z M14 2v4a2 2 0 0 0 2 2h4 M12 12v6 M15 15l-3-3-3 3"
  }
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

/** The services to offer. A CRM that only shows how a connector is written is left out, unless it is in use or set up. */
const offered = (kind: string, choices: Choices | null) =>
  choices && kind === "crm"
    ? { ...choices, options: choices.options.filter(o => !o.example || o.keyed || o.name === choices.current) }
    : choices;

/** The service to open on: the one in use, or, when nothing real is in use yet, the preferred one or the only one. None when the person has to
    say which one is theirs first. */
function first(card: Card, choices: Choices | null): { name: string } | { which: Option[] } {
  const mine = choices?.options.find(o => o.name === card.name);
  const real = choices?.options.filter(o => !o.idle && o.loads) ?? [];
  if (!mine?.idle) return card;
  const start = real.length === 1 ? real[0] : real.find(o => o.preferred);
  if (start) return start;
  /* with own data nothing is in use: the sample's window would speak of invented answers nobody gets */
  return (card.kind === "crm" || card.state === "not connected") && real.length ? { which: real } : card;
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
  const choices = offered(card.kind, d.choices);
  /* the service in use, which a window that stays open may have changed */
  let current = card.name;
  const file = card.kind === "crm" && d.admin && choices && d.importFile ? [FILE] : [];
  const toFile = () => {
    d.answered({ result: "closed", changed: false, copy: false });
    d.importFile?.();
  };
  /* one window gives way to another: until it is there, a press on the page opens nothing more */
  const next = (name: string) => {
    opening = true;
    show(name)
      .catch(() => d.answered({ result: "unopened", changed: false, copy: false }))
      .finally(() => {
        opening = false;
      });
  };
  async function show(name: string) {
    const mod = await d.load(card.kind, name);
    const inUse = name === card.name && current === name;
    const state = card.state === "connected" || card.state === "failed" ? card.state : "not-connected";
    const crms = d.leaves?.crms;
    const former = crms?.find(c => c.name !== name)?.label;
    /* the sample's own window copies nothing that takes its place */
    const sample = d.leaves?.sample === true && !choices?.options.find(o => o.name === name)?.idle;
    const leaves = {
      ...(former || sample ? { leaves: { ...(former ? { former } : {}), ...(sample ? { sample } : {}) } } : {}),
      ...(crms ? { copied: crms.some(c => c.name === name) } : {})
    };
    const frame = kit.open(mod, {
      kind: card.kind,
      name,
      state: inUse
        ? {
            ...leaves,
            state,
            last4: card.last4,
            reason: card.reason,
            account: card.account,
            code: card.code,
            missing: card.missing,
            read: card.read,
            mark: card.mark,
            retryAfter: card.retryAfter,
            testAccount: card.testAccount,
            hidden: card.hidden,
            ...(card.group ? { group: card.group } : {})
          }
        : { state: "not-connected", last4: null, ...leaves },
      brand: d.brand,
      services: choices?.options
        .map(o => ({ ...o, current: o.name === (current === card.name ? choices.current : current) }))
        .concat(file.map(o => ({ ...o, current: false }))),
      pick: other => {
        frame.close?.();
        if (other === FILE.name) toFile();
        else next(other);
      },
      leave: inUse ? d.leave : null,
      mayType: d.admin,
      say: d.say,
      done: a => {
        const result = a?.result ?? "closed";
        if (result === "connected") frame.close?.();
        const changed = result === "connected" && name !== current;
        if (changed) current = name;
        d.answered({ result, changed, copy: a?.next === "copy", ...(a?.told ? { told: true } : {}) });
      }
    });
  }
  const start = first(card, choices);
  if ("name" in start) return show(start.name);
  const which = (k: WindowKit, ctx: WindowCtx) => {
    const frame = k.frame({
      title: actOn("Connect", card.kind),
      brand: ctx.brand,
      onClose: () => ctx.done({ result: "closed" })
    });
    const tiles = k.pick("", [...start.which, ...file], o => {
      frame.close();
      if (o === FILE) toFile();
      else next(o.name);
    });
    frame.body.append(tiles.el);
    return frame;
  };
  kit.open(
    { default: which },
    {
      kind: card.kind,
      name: "",
      state: { state: "not-connected", last4: null },
      brand: d.brand,
      done: () => d.answered({ result: "closed", changed: false, copy: false })
    }
  );
}
