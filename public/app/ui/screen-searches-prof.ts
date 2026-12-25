/* The contact box of a person a search found, as text, for the page of a person (screen-person.ts). The rules, the request and the price
   are those of the Searches screen (searches/contact.ts); nothing is asked before the press on its button. */
import type { App, Person } from "../../../src/screen-types.ts";
import { APP } from "../_kit/app.ts";
import { listen, stopOf } from "./contact-marks.ts";
import { near } from "./dom.ts";
import { svcId } from "./searches/base.ts";
import { type Way, RN, askReach, reachOf } from "./searches/contact.ts";

/** the people drawn with a box, by id: the press finds its person here */
const SEEN = new Map<string, Person>();

function inside(K: App, p: Person) {
  const E = K.esc,
    r = reachOf(p),
    /* nobody may write there: the address is text, and no link opens a mail program */
    stop = stopOf(K, p, true),
    text = (w: Way) => `<span class="e" data-tip="${E(stop)}">${E(w.value)}</span>`,
    link = (w: Way, href: string) => `<a class="e" href="${E(href)}" data-tip="${E(w.value)}">${E(w.value)}</a>`,
    line = (icon: string, w: Way, at: string) =>
      `<div class="o01sr-ct" data-ct="${icon}">${K.ic(icon)}${at}<small>${E(w.kind)}</small><button class="btn icon xs" data-rn-copy="${E(w.value)}" aria-label="Copy ${E(w.value)}" data-tip="Copy">${K.ic("copy")}</button></div>`;
  return [
    ...r.mails.map(w => line("mail", w, stop ? text(w) : link(w, `mailto:${w.value}`))),
    ...r.phones.map(w => line("phone", w, link(w, `tel:${w.value.replace(/[^\d+]/g, "")}`))),
    ...r.marks.map(m => `<span class="pill t-${m.warn ? "warn" : "mute"}">${E(m.text)}</span>`),
    ...r.none.map(t => `<p class="o01na">${E(t)}</p>`),
    r.button
      ? `<button class="btn pri" data-rn-ask="${E(p.id)}" ${r.button.busy ? 'disabled aria-busy="true"' : ""}>${K.ic(r.button.again ? "rotate-cw" : "mail")}${E(r.button.text)}</button>`
      : "",
    r.note ? `<p class="muted" data-reach="${r.note.k}">${E(r.note.text)}</p>` : ""
  ].join("");
}

export const O01SRP = {
  /* read when it is asked for: this file and contact.ts can load in either order */
  get RN() {
    return RN;
  },
  rnId: (p: Person) => svcId(p),
  block(K: App, p: Person) {
    SEEN.set(String(p.id), p);
    return `<div class="o01rn" data-rn-text="${K.esc(p.id)}">${inside(K, p)}</div>`;
  }
};

/** What this file does when the page loads: main.ts calls it once, in the page's order. */
export function start() {
  /* an answer, the price list or a mark of the CRM arrived: the boxes on screen say it, and nothing else of the page moves */
  const again = () => {
    for (const box of document.querySelectorAll<HTMLElement>("[data-rn-text]")) {
      const p = SEEN.get(box.dataset.rnText ?? "");
      if (p) box.innerHTML = inside(APP, p);
    }
    APP.icons();
  };
  RN.hooks.push(again);
  listen(again);
  document.addEventListener(
    "click",
    e => {
      const b = near(e, "[data-rn-text] [data-rn-ask], [data-rn-text] [data-rn-copy]");
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      const p = SEEN.get(b.dataset.rnAsk ?? "");
      if (p) return void askReach(APP, p);
      const v = b.dataset.rnCopy;
      if (!v) return;
      navigator.clipboard?.writeText(v).catch(() => {});
      APP.toast(`Copied: ${v}`);
    },
    true
  );
}
