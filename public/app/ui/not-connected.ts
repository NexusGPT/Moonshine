/* "No CRM connected", with "Connect": what a screen shows in the place of a result while the part that would bring it is not
   connected. One wording in two sizes: a block in an empty list, a line beside a count, a draft, a score or a send bar.
   A screen draws the text nothingConnected() answers; one listener on the document (mountNotConnected) opens the part's window over
   the screen, so a screen wires nothing. Whether a part is connected is what the start answer says, asked at each call: it is read
   again after a part was connected (connect-part.ts). */
import type { ServiceState } from "../../../src/contracts/setup.ts";
import type { ConnectPage } from "./connect-part.ts";
import type { RowKit } from "./connector-row.ts";
import { connectPart } from "./connect-part.ts";
import { near } from "./dom.ts";
import { APPBOOT } from "./store.ts";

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

/**
 * The part a screen draws where the result would be; "" when the service may be used, or when that is not known yet.
 * The words of a line have the id nc-line-<kind>, for the aria-describedby of the action that waits.
 * @param given network: the messaging network's name, for the button's own name; state: another state than the start answer's
 */
export function nothingConnected(
  K: RowKit,
  kind: string,
  size: "block" | "line",
  { network, state = partState(kind) }: { network?: string; state?: PartState } = {}
): string {
  if (!(kind in PARTS) || !state || state.state === "ready") return "";
  const [icon, part, none] = PARTS[kind];
  /* a label may say what the service does after its name: "Name: what it does" */
  const title = state.state === "waiting" ? `${state.label.split(":")[0]} is waiting for its key` : none;
  const name = kind === "messaging" && network ? `${network} messages` : part;
  const connect = state.admin
    ? `<button type="button" class="btn ${size === "block" ? "pri" : "sm"}" data-nc-connect="${kind}" aria-label="${K.esc(`Connect ${name}`)}">Connect</button>`
    : "";
  const who = state.admin ? "" : "An administrator connects it.";
  return size === "block"
    ? `<div class="nc-block" data-nc><span class="nc-tile">${K.ic(icon)}<span class="nc-mark">${K.ic("unplug")}</span></span><b>${K.esc(title)}</b>${connect}${who && `<span class="nc-who">${who}</span>`}</div>`
    : `<div class="nc-line" data-nc>${K.ic("unplug")}<span id="nc-line-${kind}">${K.esc(title)}${who && `. ${who}`}</span>${connect}</div>`;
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
function focusIn(place: Element) {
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
