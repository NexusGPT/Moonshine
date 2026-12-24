/* What stands in the place of the CRM's open requests while there is none to show, on New need, on Needs and on a need: "No CRM
   connected", or how the copy of the CRM stands, with the one thing to do. The words are those of every other screen
   (not-connected.ts, crm-copy-state.ts). */
import { copyFollower, copySaid, copyView } from "./crm-copy-state.ts";
import { focusIn, nothingConnected, partState, type Said } from "./not-connected.ts";
import { APPBOOT } from "./store.ts";
import { APPBRAND } from "./words.ts";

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
      const held = document.activeElement?.closest("[data-nc]"),
        around = held?.parentElement;
      page?.redraw();
      if (around?.isConnected && document.activeElement === document.body) focusIn(around);
    }
  });
  /* what was known says nothing of a CRM, or a key, that was just connected */
  document.addEventListener("app:connected", () => one.leave());
  copy = one;
  return one;
}

/** The requests are read again: how the copy stands is asked again too, at the next draw. */
export const requestsRead = () => copy?.leave();

/**
 * What to say when the screen has no request to list; null when the CRM was copied whole, so the list itself has the word.
 * @param root the screen's own element: once it is gone, nothing is followed any more
 * @param copied a copy ended: the screen reads its requests again
 */
export function requestsWait(root: string, copied: () => unknown, redraw: () => void): Said | null {
  page = { root, copied, redraw };
  const crm = partState("crm");
  if (crm?.state !== "ready" || APPBOOT?.app?.connectors?.crm?.sample) return nothingConnected("crm");
  const f = follower(),
    v = copyView(f.now(), APPBRAND.name);
  f.follow();
  if (v.tone === "good") return null;
  /* a line of its own while the state is not known, so that nothing said here is wrong for a moment */
  if (!f.now()) return { icon: "loader", words: "Reading the CRM's requests" };
  return copySaid(v, crm.admin, { start: () => void f.start(), again: () => f.again() });
}
