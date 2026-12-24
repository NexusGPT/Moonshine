/* The signed-in member's own network account on Connections (screen-connections.ts): its card, and the window that offers
   the sign-in right after an administrator connected the messaging service. A person signs in through that service, so
   there is no card before one is connected: its button could not work. */
import type { WindowKit } from "../../../server/connectors/contracts/_shapes.ts";
import type { Card, RowKit } from "./connector-row.ts";
import type { ConnectKitApi } from "./connector-window.ts";

/** ready: the server can start a sign-in */
export type MeData = { state: string; sample?: boolean; ready?: boolean; product?: string; stoppedAt?: string };
export type OwnAccount = {
  d: MeData | null;
  failed: boolean;
  busy: boolean;
  msg: { ok: boolean; t: string } | null;
  link: string | null;
};
type CardView = {
  admin: boolean;
  /** the network's name of the settings */
  network: string;
  cards: Card[];
  when: (at: string | null | undefined) => string;
};

const STATES: { [state: string]: [string, string] } = {
  "connected": ["good", "Connected"],
  "stopped": ["bad", "Needs signing in again"],
  "out of date": ["bad", "Needs signing in again"]
};
const isOn = (d: MeData) => d.state === "connected" && !d.sample;

/** The messaging service in use, by the name before a colon of its label; "" while messages are only practised. */
export function messagingService(cards: Card[]) {
  const c = cards.find(x => x.kind === "messaging");
  return c && !c.sample ? (c.label || "").split(":")[0] : "";
}

/** The card, or a teammate's line while messaging waits for the administrator; "" when there is nothing to do yet. */
export function accountCard(K: RowKit, { d, failed, busy, msg, link }: OwnAccount, v: CardView): string {
  const card = (inner: string) => `<section class="o01cx-card" data-cx-me-card>${inner}</section>`;
  const title = `Your ${K.esc(v.network)} account`;
  if (!d)
    return failed
      ? card(
          `<div class="o01cx-lab">${title}</div><p class="o01cx-err" role="alert">Your account could not be read here.</p><button class="o01cx-btn" data-cx-me-again>Try again</button>`
        )
      : "";
  if (!d.ready && (d.sample || d.state === "not connected"))
    return v.admin ? "" : card(`<p class="o01cx-none">Your administrator hasn’t connected messaging yet.</p>`);
  const on = isOn(d),
    again = !d.sample && d.state in STATES;
  const [tone, state] = d.sample ? ["warn", "Sample"] : (STATES[d.state] ?? ["warn", "Not connected"]);
  const line = on
    ? "Messages are sent from your account."
    : d.sample
      ? "A sample account is drawn here: connect your own to send from it."
      : again
        ? `It stopped${d.stoppedAt ? " at " + v.when(d.stoppedAt) : ""}. Sign in again to send from it.`
        : `Connect it to send from your own account. You sign in on ${messagingService(v.cards) || "the messaging service"}’s page: this app never sees your password.`;
  const press = busy ? `<i class="o01cx-spin"></i>Opening` : again ? "Sign in again" : "Connect";
  return card(`<div class="o01cx-top"><span class="o01cx-tile">${K.ic("share-2")}</span><div class="o01cx-tt"><b>${title}</b></div><span class="o01cx-sp"></span><span class="o01cx-chip ${tone}">${state}</span></div>
    <p class="o01cx-why">${K.esc(line)}</p>
    ${on ? "" : `<div class="o01cx-key"><button class="o01cx-btn pri" data-cx-me ${busy ? "disabled" : ""}>${press}</button>${link ? `<a class="o01cx-btn" href="${K.esc(link)}" target="_blank" rel="noopener">Open the sign-in page</a>` : ""}</div>`}
    ${msg ? `<p class="o01cx-msg ${msg.ok ? "ok" : "no"}" role="status">${K.esc(msg.t)}</p>` : ""}`);
}

/* kept for this tab: another service reloads the page before the sign-in can be offered */
const NEXT = "app.connections.sign-in";
/** The messaging service was connected just now. */
export const signInNext = () => sessionStorage.setItem(NEXT, "1");

type Offer = {
  kit: () => Promise<ConnectKitApi>;
  me: () => Promise<MeData | null>;
  network: string;
  service: string;
  signIn: () => unknown;
  /** the screen it may be drawn over: Connections, or the one where messaging was connected */
  over?: string;
};
/** Offers the person's own sign-in, once, when messaging was connected just now and their account is not. */
export async function offerSignIn({ kit, me, network, service, signIn, over = ".scr.v-o01-connections" }: Offer) {
  const free = () => document.querySelector(over) && !document.querySelector("[data-ck-veil]");
  if (!sessionStorage.getItem(NEXT) || !free()) return;
  const [d, ui] = await Promise.all([me(), kit()]);
  if (!free()) return;
  sessionStorage.removeItem(NEXT);
  if (!d?.ready || isOn(d)) return;
  let start: HTMLElement | undefined;
  const step = (k: WindowKit) => {
    const frame = k.frame({ title: `Connect ${service}` });
    const words = document.createElement("p");
    words.textContent = `Now sign in to your own ${network} account to send messages.`;
    start = k.action(
      `Sign in to ${network}`,
      () => {
        frame.close();
        signIn();
      },
      true
    ).el;
    frame.body.append(
      k.good(`${service} is connected for your team`).el,
      words,
      k.row(start, k.action("Later", frame.close).el).el
    );
    return frame;
  };
  ui.open(
    { default: step },
    { kind: "messaging", name: "", state: { state: "connected", last4: null }, brand: {}, done() {} }
  );
  start?.focus();
}
