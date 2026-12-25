/* "No CRM connected", with "Connect": what a screen shows in the place of a result while the part that would bring it is not
   connected. The words are decided here, once; missing.tsx draws them as a block in an empty list, or as a line beside a count, a
   draft, a score or a send bar. One listener on the document (mountNotConnected) opens the part's window over the screen, so a
   screen wires nothing. Whether a part is connected is what the start answer says, asked at each call: it is read
   again after a part was connected (connect-part.ts). */
import type { ServiceState } from "../../../src/contracts/setup.ts";
import type { ConnectPage } from "./connect-part.ts";
import { connectPart } from "./connect-part.ts";
import { near } from "./dom.ts";
import { APPBOOT } from "./store.ts";

/** What stands in the place of something a screen cannot show, and the one thing to do. missing.tsx draws it. */
export type Said = {
  icon: string;
  tone?: "" | "good" | "warn" | "bad";
  words: string;
  /** the beginning of the words, which takes the colour of the tone */
  lead?: string;
  /** the part that is not connected: its line has the id nc-line-<kind>, for the aria-describedby of the action that waits */
  kind?: string;
  act?: Act;
};
export type Act = {
  says: string;
  /** what a screen reader says, when the words alone are not enough */
  name?: string;
  icon?: string;
  /** the part whose window it opens */
  connect?: string;
  /** the screen it goes to */
  go?: string;
  press?: () => void;
  /** it runs: the button waits, and keeps the focus */
  busy?: boolean;
};

/** What is known of a part; null: not known yet, so the screen keeps its loading look. */
export type PartState = { state: ServiceState; label: string; admin: boolean } | null;

/* the four parts: the icon of their row on Connections (connector-row.ts), their name inside a sentence, and their title */
const PARTS: { [kind: string]: [icon: string, name: string, title: string] } = {
  "crm": ["database", "CRM", "No CRM connected"],
  "people-search": ["search", "people search", "No people search connected"],
  "messaging": ["send", "messaging", "No messaging connected"],
  "ai-steps": ["sparkles", "AI", "No AI connected"]
};

/** What the start answer says of a part now. Never kept: it changes when a part is connected over the screen. */
export function partState(kind: string): PartState {
  const app = APPBOOT?.app,
    c = app?.connectors?.[kind];
  return c?.state ? { state: c.state, label: c.label || c.name, admin: app?.admin === true } : null;
}

/** Whether the service cannot be asked now: none is connected, or it waits for its key. False while that is not known yet. */
export const notReady = (kind: string): boolean => (partState(kind)?.state ?? "ready") !== "ready";

/** For a button that needs the service: disabled, and described by the line that says why (nothingConnected). */
export const held = (kind: string) =>
  notReady(kind) ? { isDisabled: true, "aria-describedby": `nc-line-${kind}` } : {};

/**
 * What to say of a part that is not connected; null when the service may be used, or when that is not known yet.
 * @param given network: the messaging network's name, for the button's own name; state: another state than the start answer's
 */
export function nothingConnected(
  kind: string,
  { network, state = partState(kind) }: { network?: string; state?: PartState } = {}
): Said | null {
  if (!(kind in PARTS) || !state || state.state === "ready") return null;
  const [icon, part, none] = PARTS[kind];
  /* a label may say what the service does after its name: "Name: what it does" */
  const title = state.state === "waiting" ? `${state.label.split(":")[0]} is waiting for its key` : none;
  const name = kind === "messaging" && network ? `${network} messages` : part;
  return state.admin
    ? { icon, kind, words: title, act: { says: "Connect", name: `Connect ${name}`, connect: kind } }
    : { icon, kind, words: `${title}. An administrator connects it.` };
}

const FOCUSES = `a[href], button:not([disabled]), input:not([disabled], [type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])`;
/** Finds what stands in the place of an element once the page was drawn again: the way down to it, as far as it still goes. */
function placeOf(el: Element): () => Element {
  const way: number[] = [];
  let top = el;
  for (let up = el.parentElement; up; up = top.parentElement) {
    way.unshift([...up.children].indexOf(top));
    top = up;
  }
  return () => {
    let at = top;
    for (const n of way) {
      const next = at.children[n];
      if (!next) break;
      at = next;
    }
    return at;
  };
}
/** Puts the focus on the first thing to press or type in there, else on the place itself. */
export function focusIn(place: Element) {
  const to = place.matches(FOCUSES) ? place : (place.querySelector(FOCUSES) ?? place);
  if (!(to instanceof HTMLElement)) return;
  if (to === place && !place.matches(FOCUSES)) to.tabIndex = -1;
  to.focus({ preventScroll: true });
}

let page: Pick<ConnectPage, "redraw" | "say"> | null = null,
  heard: Document | null = null,
  opening = false;

async function connect(button: HTMLElement) {
  const kind = button.dataset.ncConnect;
  if (!page || !kind || opening) return;
  const { redraw, say } = page,
    place = placeOf(button.closest("[data-nc]") ?? button);
  opening = true;
  try {
    await connectPart(kind, {
      say,
      opener: button,
      redraw: () => {
        /* the closed window gave the focus back to the button, which goes now; a person who moved on keeps theirs */
        const here = document.activeElement === button || document.activeElement === document.body;
        redraw();
        if (here && !button.isConnected) focusIn(place());
      }
    });
  } finally {
    opening = false;
  }
}

/** Listens for every "Connect" of nothingConnected, once for the page. redraw draws the screen the person is on, and must keep
    what a box of it holds. Called again, the page given last counts. */
export function mountNotConnected(given: Pick<ConnectPage, "redraw" | "say">): void {
  page = given;
  if (heard === document) return;
  heard = document;
  document.addEventListener("click", e => {
    const button = near(e, "[data-nc-connect]");
    if (button) void connect(button);
  });
}
