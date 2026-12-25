/* The signed-in member's own network account on Connections (screen-connections.ts): its card, and the window that offers
   the sign-in right after an administrator connected the messaging service. A person signs in through that service, so
   there is no card before one is connected: its button could not work. */
import type { WindowKit } from "../../../server/connectors/contracts/_shapes.ts";
import type { Card } from "./connector-row.ts";
import type { ConnectKitApi } from "./connector-window.ts";
import type { Tone } from "./screen-connections.ts";

/** ready: the server can start a sign-in */
export type MeData = {
  state: string;
  sample?: boolean;
  ready?: boolean;
  product?: string;
  stoppedAt?: string;
  restsUntil?: string | null;
};
type CardView = {
  admin: boolean;
  cards: Card[];
  when: (at: string | null | undefined) => string;
  /** false while real sending is off */
  sends?: boolean;
};

const STATES: { [state: string]: [Tone, string] } = {
  "connected": ["success", "Connected"],
  "stopped": ["error", "Needs signing in again"],
  "out of date": ["error", "Needs signing in again"]
};
const isOn = (d: MeData) => d.state === "connected" && !d.sample;

/** The messaging service in use, by the name before a colon of its label; "" while messages are only practised. */
export function messagingService(cards: Card[]) {
  const c = cards.find(x => x.kind === "messaging");
  return c && !c.sample ? (c.label || "").split(":")[0] : "";
}

/** Whether a messaging service works for the team: one that waits for its key, or a practised one, sends for nobody. */
const usable = (cards: Card[]) => {
  const c = cards.find(x => x.kind === "messaging");
  return !!c && !c.sample && c.state !== "waits for its key" && c.state !== "switched off";
};
export type OwnSaid = { tone: Tone; state: string; line: string; does: string };
/** What the card says, a teammate's line while messaging waits for the administrator, or null: nothing to do yet. */
export function accountSaid(d: MeData, v: CardView): OwnSaid | { waits: string } | null {
  if (!usable(v.cards) || (!d.ready && (d.sample || d.state === "not connected")))
    return v.admin ? null : { waits: "Your administrator hasn’t connected messaging yet." };
  const again = !d.sample && d.state in STATES,
    [tone, state]: [Tone, string] = d.sample
      ? ["warning", "Sample"]
      : (STATES[d.state] ?? ["warning", "Not connected"]);
  if (isOn(d) && d.restsUntil && Date.parse(d.restsUntil) > Date.now())
    return {
      tone: "warning",
      state: "Resting",
      line: `${d.product || "The network"} asked this account to slow down. Sending goes on by itself from ${v.when(d.restsUntil)}: nothing to do.`,
      does: ""
    };
  if (isOn(d))
    return {
      tone,
      state,
      line:
        v.sends === false
          ? "Your messages will go out from it once real sending is on."
          : "Messages are sent from your account.",
      does: ""
    };
  return {
    tone,
    state,
    does: again ? "Sign in again" : "Connect",
    line: d.sample
      ? "A sample account is drawn here: connect your own to send from it."
      : again
        ? `It stopped${d.stoppedAt ? ` at ${v.when(d.stoppedAt)}` : ""}. Sign in again to send from it.`
        : `Connect it to send from your own account. You sign in on ${messagingService(v.cards) || "the messaging service"}’s page: this app never sees your password.`
  };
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
