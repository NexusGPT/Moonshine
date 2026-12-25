/* Connecting a part of the app (the CRM, a people search, messaging, AI) over the screen the person is on, and what follows a
   success. Used by Connections, and by any screen that says something is not connected. No screen is imported here: the page
   hands over how it is drawn again and how a message is said. Connections holds the cards itself and reads the whole page again
   when a service changed; under any other screen only what the start answer says of the services is read again, so what the
   person typed there stays. */
import type { MeData } from "./own-account.ts";
import type { Card } from "./connector-row.ts";
import { APP } from "../_kit/app.ts";
import { connectorChoices } from "./connector-pick.ts";
import { partName } from "./connector-row.ts";
import { openConnector, windowKit } from "./connector-window.ts";
import { inDemo } from "./demo.ts";
import { copyFollower, keepRefusedStart } from "./crm-copy-state.ts";
import { openImport } from "./import/open.ts";
import { messagingService, offerSignIn, signInNext } from "./own-account.ts";
import { readAnew, SETUP_URL } from "./read-ahead.ts";
import { APPBOOT, AppStore, type BootApp } from "./store.ts";
import { APPBRAND, APPSERVICE, start as readNames } from "./words.ts";

type Account = {
  kind: string;
  state: string;
  real: boolean;
  paused: boolean;
  lim: number[];
  rules: { spread: boolean; wait: boolean };
  reason?: string;
  downAt?: string;
};
export type LogLine = {
  at: string;
  id: string | null;
  kind?: string;
  name?: string;
  ev: string;
  t?: string;
  ok?: boolean;
  reason?: string;
};
export type Doc = { accounts: { [id: string]: Account }; log: LogLine[]; range: string; team: string };

/** connected, failed (the window stays open), closed or unopened; changed: another service is in use now; copy: "Copy now" was
    pressed, so the page starts the copy (crm-copy-state.ts) */
export type AfterConnect = { result: string; changed: boolean; copy: boolean };
/** The CRMs whose people are in the lists now, as the server says it to an administrator. */
type CrmsHere = { name: string | null; label: string }[];
type Connections = { cards?: Card[]; me?: { admin?: boolean } | null; leaves?: { crms: CrmsHere } };
export type ConnectPage = {
  /** draws the screen again; what a box of it holds must still be there after */
  redraw: () => void;
  say: (message: unknown, fallback: string) => string;
  answered?: (a: AfterConnect) => void | Promise<void>;
  /** the button that was pressed: it has the focus again when the window closes */
  opener?: HTMLElement | null;
  /** a screen that holds the cards, and reads them again itself */
  held?: { card: Card; admin: boolean; choices: ReturnType<typeof connectorChoices>; crms?: CrmsHere };
};

/* a person's own accounts (li: messaging, pd: people search) start not connected; the sample of ?nostore=1 draws messaging connected */
const connectionsSeed = (): Doc => {
  const account = (kind: string, state: string, lim: number[]): Account => ({
    kind,
    state,
    real: false,
    paused: false,
    lim,
    rules: { spread: true, wait: true }
  });
  return {
    accounts: {
      li: account("linkedin", AppStore && !AppStore.off ? "off" : "ok", [80, 150, 150]),
      ol: account("outlook", "ok", [300, 0, 0]),
      bd: account("crm", "ok", [5000, 0, 0]),
      pd: account("people", "off", [50, 0, 0])
    },
    log: [],
    range: "7 days",
    team: ""
  };
};
/** The live document of x.connections, read at each use: the store may hand a newer copy after the page loaded. */
export function connectionsDoc(): Doc {
  const d: Doc = AppStore.get("x.connections", connectionsSeed, 1);
  if (!d.accounts) d.accounts = connectionsSeed().accounts;
  return d;
}

/* A person's own accounts in x.connections, the signed-in person's own document (the state route keeps one per person and
   answers only the caller's: routes/v3/state.ts PERSONAL): messaging (li) and the people search (pd). Their card says the account's
   own state over the connector's: "off" is not connected until the person connects it in the connector's window or a test passes.
   Only for messaging: one key of the agency serves everybody's people search, so a member who never opened its window can search
   too. A card with noAccount (the sample people search, the dry run: no outside account) has no own account: the server's state
   stands. */
export const OWN: { [kind: string]: string } = { "messaging": "li", "people-search": "pd" };
export const ownOf = (c: Card) => (!c.noAccount && OWN[c.kind] && connectionsDoc().accounts[OWN[c.kind]]) || null;

function logOwn(c: Card, ev: string, t: string) {
  const D = connectionsDoc();
  D.log = Array.isArray(D.log) ? D.log : [];
  D.log.unshift({ at: new Date().toISOString(), id: OWN[c.kind] || null, kind: c.kind, name: c.name, ev, t });
  D.log.length = Math.min(D.log.length, 400);
}
/** A passed test or Connect of an own account connects it; every test is one line of the log; saved in x.connections. */
export function keepOwn(c: Card, ok: boolean, how: string): Promise<unknown> {
  const a = ownOf(c),
    name = partName(c.kind, APPSERVICE.networkHead);
  if (a && ok && a.state === "down") {
    a.state = "ok";
    delete a.reason;
    logOwn(c, "repair", `Repaired: ${name}`);
  }
  if (a && ok) a.state = "ok";
  logOwn(c, how, `${name} ${how === "connect" ? "connected" : "tested"}: ${ok ? "connected" : "failed"}`);
  /* written at once: the screen says connected only once x.connections holds it */
  if (AppStore.off) return Promise.resolve();
  AppStore.save("x.connections");
  return AppStore.flush().catch(e => console.info(`[app connections] save: ${e?.message || e}`));
}

/** The page where a person signs in to their own account, and until when it works; or the problem in words. The server takes the
    member from the session: the page names only the product. */
export async function signInPage(
  product: string | undefined,
  say: ConnectPage["say"]
): Promise<{ url: string; until: number } | { problem: string }> {
  let r: Response;
  try {
    r = await fetch("/api/actions/connect-connection", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ product })
    });
  } catch {
    return { problem: `${APPBRAND.name}'s server does not answer. Check that it runs, then try again.` };
  }
  const j: {
    ok?: boolean;
    error?: { message?: string; field?: string; code?: string };
    changes?: { field: string; after?: { url?: string; expiresAt?: string } }[];
  } | null = await r.json().catch(() => null);
  const link = r.status === 200 && j?.ok ? j.changes?.find(c => c.field === "signInLink")?.after : null;
  if (link?.url) return { url: link.url, until: Date.parse(link.expiresAt || "") || Date.now() + 30 * 6e4 };
  if (j?.error?.field === "origin")
    return {
      problem: "The sign-in cannot report back: this app has no public address yet. Ask the administrator to set it."
    };
  if (j?.error?.code === "unavailable")
    return { problem: "Signing in is not set up on this server yet. Ask the administrator." };
  return { problem: say(j?.error?.message, "The sign-in could not start.") };
}
/** Opens the sign-in page beside the app; null when the browser held it back. */
export const signInWindow = (url: string) => window.open(url, "connect-network", "popup,width=520,height=720");

const TEXT_BOXES = `textarea, [contenteditable="true"], ${["checkbox", "radio", "range", "color", "file", "button", "submit", "reset", "hidden"].reduce((s, t) => `${s}:not([type="${t}"])`, "input")}`;
/** Whether some box of the page holds text a person typed. */
export function typing(root: ParentNode = document): boolean {
  return [...root.querySelectorAll(TEXT_BOXES)].some(b => {
    const text = "value" in b ? b.value : b.textContent;
    return typeof text === "string" && text.trim() !== "";
  });
}

/** The card of a CRM that refused its key during the copy, whatever its last test said: its window marks the box, or the
    permission that was missing. */
export const refusedCard = (c: Card, { missing, at }: { missing?: string[]; at?: string | null }): Card => ({
  ...c,
  state: "failed",
  code: "refused",
  refusedAt: at,
  missing,
  read: undefined,
  mark: undefined
});
/** The refusal that ended the copy of the CRM, as the server says it now; null without one. No answer: nobody knows. */
const copyRefused = () =>
  fetch("/api/v3/crm-sync")
    .then((r): Promise<{ copy?: { state?: string; missing?: string[]; at?: string | null } | null }> | null =>
      r.ok ? r.json() : null
    )
    .then(
      j => (j?.copy?.state === "refused" ? j.copy : null),
      () => null
    );

const readConnections = () =>
  fetch("/api/v3/connections").then((r): Promise<Connections> => {
    if (!r.ok) throw new Error(`the connections answered ${r.status}`);
    return r.json();
  });
/** Who is in the lists, for a page that holds the cards: a copy may have ended since it read them. No answer: nothing is said. */
const crmsNow = () =>
  readConnections().then(
    j => j.leaves?.crms,
    () => undefined
  );

/** The card of a part and the services to pick from, for a screen that does not hold them. */
async function readPart(kind: string, page: ConnectPage): Promise<ConnectPage["held"]> {
  const choices = connectorChoices({ reload() {}, say: page.say });
  const answer = readConnections();
  const [j, refused] = await Promise.all([choices.with(answer), kind === "crm" ? copyRefused() : null]);
  const card = j.cards?.find(c => c.kind === kind);
  if (!card) throw new Error(`no card of ${kind}`);
  return {
    card: refused ? refusedCard(card, refused) : card,
    admin: j.me?.admin === true,
    choices,
    crms: j.leaves?.crms
  };
}

/** What the start answer says of the services, read again, with their names. */
async function readServices() {
  const [boot, setup] = await Promise.all([readAnew("/api/v3/boot/app"), readAnew(SETUP_URL)]);
  if (boot.status === 200 && APPBOOT) {
    const { connectors, messaging, crm, search }: BootApp = JSON.parse(boot.responseText);
    APPBOOT.app = { ...APPBOOT.app, connectors, messaging, crm, search };
  }
  readNames();
  return setup.status === 200 && JSON.parse(setup.responseText).sample === true;
}

/** The person's own sign-in, right after messaging was connected. */
const ownSignIn = (service: string, page: ConnectPage) => {
  let mine: MeData | null = null;
  return offerSignIn({
    kit: windowKit,
    over: ".scr",
    me: async () => {
      const r = await fetch("/api/screens/connect-signin?a=li");
      mine = r.ok ? ((await r.json()).data ?? null) : null;
      return mine;
    },
    network: APPSERVICE.networkHead,
    service,
    signIn: async () => {
      const to = await signInPage(mine?.product, page.say);
      if ("problem" in to) APP?.toast(to.problem);
      else if (!signInWindow(to.url)) APP?.toast("The sign-in page could not open here. Sign in from Connections.");
    }
  });
};

/** What follows a success over a screen that holds no card. */
async function settled(card: Card, a: AfterConnect, page: ConnectPage) {
  const invented = APPBOOT?.app?.connectors?.crm?.sample === true;
  const agency = await readServices();
  /* a page that is told of the answer starts the copy itself, and follows it */
  if (a.copy && !page.answered) await copyFollower({ redraw() {}, here: () => false }).start();
  /* Connections reads its own again when it is next opened */
  document.dispatchEvent(new CustomEvent("app:connected", { detail: card.kind }));
  /* the sample agency's people leave every list with its CRM, and the lists are filled once, when the page loads */
  const leaves = card.kind === "crm" && a.changed && invented && agency;
  if (leaves && !typing() && !document.querySelector("[data-ck-veil]")) {
    keepRefusedStart();
    return location.reload();
  }
  page.redraw();
  if (!a.copy) APP?.toast(`${partName(card.kind, APPSERVICE.networkHead)}: connected`);
  if (card.kind === "messaging") await ownSignIn(messagingService([{ ...card, ...inUse("messaging") }]), page);
}
/** The service that is behind a part now, as the start answer names it. */
const inUse = (kind: string) => {
  const c = APPBOOT?.app?.connectors?.[kind];
  return { label: c?.label, sample: c?.sample === true };
};

/** Opens the connect window of a part over the page. The page hands over how to redraw and to speak; nothing here names a screen. */
export async function connectPart(kind: string, page: ConnectPage): Promise<void> {
  if (inDemo()) return APP?.toast("Leave the demo to connect your own services.");
  page.opener?.focus({
    preventScroll: true
  }); /* some browsers do not focus a pressed button, and the window gives the focus back */
  const unopened = async (e: unknown) => {
    console.info(`[app connections] window: ${e instanceof Error ? e.message : e}`);
    if (!page.held) APP?.toast("Its window could not open here. Try again.");
    await page.answered?.({ result: "unopened", changed: false, copy: false });
  };
  try {
    const held = page.held ?? (await readPart(kind, page));
    if (!held) return;
    const { card, admin, choices } = held;
    const crms = page.held && admin && kind === "crm" ? await crmsNow() : held.crms;
    /* "Stop using it" reads the whole page again, so it is offered on Connections only */
    const words = page.held ? choices.leave(kind) : null;
    await openConnector(card, {
      kit: windowKit,
      load: (k, name) =>
        import(/* @vite-ignore */ `/connectors/${encodeURIComponent(k)}/${encodeURIComponent(name)}/connect-window.js`),
      brand: APPBRAND || {},
      admin,
      choices: choices.of(kind),
      leave: words ? { words, go: () => choices.stop(kind) } : null,
      crms: kind === "crm" ? crms : undefined,
      say: page.say,
      importFile: () => void openImport(true),
      answered: async a => {
        const connected = a.result === "connected";
        /* another service took the place of the card, which may be a sample with no account of its own */
        if (connected) await keepOwn(a.changed ? { ...card, noAccount: false } : card, true, "connect");
        /* one key may have connected messages with the people search: the offer says nothing where it did not */
        if (connected && (kind === "messaging" || (kind === "people-search" && a.changed))) signInNext();
        await page.answered?.(a);
        if (connected && !page.held) await settled(card, a, page);
      }
    });
  } catch (e) {
    await unopened(e);
  }
}
