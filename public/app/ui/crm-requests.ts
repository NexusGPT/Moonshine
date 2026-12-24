/* What stands in the place of the CRM's open requests while there is none to show, on New need, on Needs and on a need: "No CRM
   connected", or how the copy of the CRM stands, with the one thing to do. The words are those of every other screen
   (not-connected.ts, crm-copy-state.ts). */
import type { RowKit } from "./connector-row.ts";
import type { CopyReply } from "./screen-newneed.ts";
import { COPY_ACTS, copyFollower, copyView } from "./crm-copy-state.ts";
import { near } from "./dom.ts";
import { nothingConnected, partState } from "./not-connected.ts";
import { APPBOOT } from "./store.ts";
import { APPBRAND } from "./words.ts";

/** Asks the copy of the CRM; an answer that did not come is { available: false, reason }. */
export async function copyAsk(method: string, route: string, body?: unknown): Promise<CopyReply> {
  const sent = { headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) };
  try {
    const r = await fetch(`/api/v3/copy${route}`, {
      method,
      credentials: "same-origin",
      ...(method === "GET" ? {} : sent)
    });
    const j = await r.json().catch(() => null);
    if (!r.ok)
      return {
        available: false,
        reason: j?.reason || j?.error?.message || `The copy did not answer (${r.status})`
      };
    return j && typeof j === "object" ? j : { available: false, reason: "The copy gave no answer" };
  } catch {
    return { available: false, reason: "The copy could not be reached" };
  }
}

let page: { root: string; copied: () => unknown; redraw: () => void } | null = null,
  copy: ReturnType<typeof copyFollower> | null = null,
  ran = false;

function follower() {
  if (copy) return copy;
  const one = copyFollower({
    here: () => !!page && !!document.querySelector(page.root),
    redraw() {
      const now = one.now(),
        runs = !!now && now !== "unread" && now.state === "copying";
      if (ran && !runs) page?.copied();
      ran = runs;
      /* its button goes while a copy runs: the focus stays on the line, not at the top of the page */
      const held = document.activeElement?.closest("[data-crm-wait]");
      page?.redraw();
      const line = held && document.querySelector<HTMLElement>("[data-crm-wait]");
      if (line) (line.querySelector("button") ?? line).focus({ preventScroll: true });
    }
  });
  document.addEventListener("click", e => {
    const act = near(e, "[data-crm-wait-copy]")?.dataset.crmWaitCopy;
    if (act) void (act === "read" ? one.again() : one.start());
  });
  /* what was known says nothing of a CRM, or a key, that was just connected */
  document.addEventListener("app:connected", () => one.leave());
  copy = one;
  return one;
}

/** The requests are read again: how the copy stands is asked again too, at the next draw. */
export const requestsRead = () => copy?.leave();

/**
 * The line to draw when the screen has no request to list; "" when the CRM was copied whole, so the list itself has the word.
 * @param root the screen's own element: once it is gone, nothing is followed any more
 * @param copied a copy ended: the screen reads its requests again
 * @param redraw draws the screen again; what a box of it holds must still be there after
 */
export function requestsWait(
  K: RowKit & { redraw: () => void },
  root: string,
  copied: () => unknown,
  redraw = () => K.redraw()
): string {
  page = { root, copied, redraw };
  const crm = partState("crm");
  if (crm?.state !== "ready" || APPBOOT?.app?.connectors?.crm?.sample) return nothingConnected(K, "crm", "line");
  const f = follower(),
    v = copyView(K, f.now(), { account: null, product: APPBRAND.name });
  f.follow();
  if (v.said === "Copied") return "";
  /* a line of its own while the state is not known, so that nothing said here is wrong for a moment */
  if (!f.now())
    return `<div class="nc-line" data-crm-wait tabindex="-1">${K.ic("loader")}<span>Reading the CRM's requests</span></div>`;
  const does = v.act === "reconnect" ? `data-nc-connect="crm"` : `data-crm-wait-copy="${v.act}"`;
  const button =
    v.act && (v.act !== "reconnect" || crm.admin)
      ? `<button type="button" class="btn sm" ${does}>${COPY_ACTS[v.act]}</button>`
      : "";
  return `<div class="nc-line" data-nc data-crm-wait tabindex="-1">${v.icon}<span>${v.said ? `${K.esc(v.said)} ` : ""}<span data-copy-people>${K.esc(v.words)}</span></span>${button}</div>`;
}
