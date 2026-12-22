/* The first steps on Home, for the administrator: a real people search, real messaging, a first need of their own; and the way
   to clear the sample agency. Read before the page is drawn (main.js, GET /api/v3/setup), so Home never moves under a click.
   Gone once every step is done and the sample is cleared. */
import { AppStore } from "./store.js";
import { answerOf } from "./read-ahead.js";

/** @typedef {{ esc: (s: unknown) => string, ic: (name: string) => string, redraw: () => void }} Kit */
/** @typedef {{ admin: boolean, steps?: { search: boolean, messaging: boolean, need: boolean }, sample?: boolean }} Setup */

export const SETUP_URL = "/api/v3/setup";
const FAILED = "The sample data could not be cleared. Nothing was deleted; try again in a moment.";

let sure = false,
  busy = false,
  failed = "";

/** @returns {Setup} */
function setup() {
  const a = answerOf(SETUP_URL);
  return a.status === 200 ? JSON.parse(a.responseText) : { admin: false };
}

/** The card, "" when there is nothing left to set up or the person is not the administrator.
    @param {Kit} K @param {{ need?: boolean }} [o] need false: the page has its own way to a first need (Home with none)
    @param {Setup} [state] */
export function setupCard(K, { need = true } = {}, state = setup()) {
  const { admin, steps, sample } = state;
  if (!admin || !steps) return "";
  const rows = [
    {
      done: steps.search,
      t: "Connect a people search",
      s: "Until then, searches find invented people.",
      go: "o01-connections",
      act: "Connect"
    },
    {
      done: steps.messaging,
      t: "Connect messaging",
      s: "Until then, messages are written down and not sent.",
      go: "o01-connections",
      act: "Connect"
    },
    need && {
      done: steps.need,
      t: "Create your first need",
      s: "Paste a job description, or start from a CRM request.",
      go: "o01-newneed",
      act: "Create"
    }
  ].filter(r => r !== false);
  const left = rows.filter(r => !r.done).length;
  if (!left && !sample) return "";
  const list = left
    ? `<ol>${rows
        .map(
          r =>
            `<li class="${r.done ? "done" : ""}">${K.ic(r.done ? "circle-check" : "circle")}<div><b>${r.t}</b><small>${r.done ? "Done" : r.s}</small></div>${r.done ? "" : `<button class="btn sm" data-go="${r.go}">${r.act}</button>`}</li>`
        )
        .join("")}</ol>`
    : "";
  const clear = !sample
    ? ""
    : sure
      ? `<div class="setup-clear" role="group" aria-label="Clear the sample data"><p>This deletes the sample need, its ten people and their messages, sequence and tasks. What you made stays. It can’t be undone.</p><button class="btn sm" data-setup-keep ${busy ? "disabled" : ""}>Keep it</button><button class="btn sm pri" data-setup-clear ${busy ? "disabled" : ""}>Delete the sample</button></div>`
      : `<div class="setup-clear"><p>The Data engineer need and its people are a sample to look around with.</p><button class="btn sm" data-setup-sure>Clear sample data</button></div>`;
  return `<section class="card setup-card"><h3>${left ? "Get set up" : "Ready for your own work"}</h3>${list}${clear}${failed ? `<p class="setup-failed" role="alert">${K.esc(failed)}</p>` : ""}</section>`;
}

/** The buttons of the card under root. @param {HTMLElement} root @param {Kit} K */
export function mountSetupCard(root, K) {
  root.addEventListener("click", async e => {
    if (!(e.target instanceof Element) || busy) return;
    if (e.target.closest("[data-setup-sure]")) sure = true;
    else if (e.target.closest("[data-setup-keep]")) sure = false;
    else if (e.target.closest("[data-setup-clear]")) {
      busy = true;
      failed = "";
      K.redraw();
      try {
        await AppStore?.flush();
        const r = await fetch(`${SETUP_URL}/clear-sample`, { method: "POST" });
        if (r.ok) return location.reload();
        console.info(`[app setup] clear: ${r.status}`);
      } catch (err) {
        console.info(`[app setup] clear: ${err}`);
      }
      busy = false;
      failed = FAILED;
    } else return;
    K.redraw();
  });
}
