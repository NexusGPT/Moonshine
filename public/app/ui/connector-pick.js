/* The service of one part of the app, picked by an administrator inside its card on Connections (screen-connections.js).
   The choices come from GET /api/v3/connections/choices, asked once, when a card first shows its pick; "Use it" sends
   PUT /api/v3/connections/choice, and the page is read again: the names, the sample line and the people shown all follow
   the service. Sign-in and scheduled jobs answer no choices: they are set in the settings file. */

/** @typedef {{ name: string, label: string, loads: boolean }} Option */
/** @typedef {{ current: string, file: string, options: Option[] }} Choices */
/** @typedef {{ esc: (s: unknown) => string }} Kit */

const API = "/api/v3/connections";

/** @param {{ redraw: () => void, reload: () => void, say: (message: unknown, fallback: string) => string }} page */
export function connectorPick({ redraw, reload, say }) {
  /** @type {Record<string, Choices> | null} */
  let kinds = null;
  let asked = false;
  /** @type {Record<string, string>} */
  const picked = {};
  /** @type {Record<string, string>} */
  const failed = {};
  let busy = "";

  async function load() {
    try {
      const r = await fetch(`${API}/choices`);
      if (r.ok) kinds = (await r.json()).kinds;
    } catch (e) {
      console.info(`[app connections] choices: ${e}`);
    }
    if (kinds) redraw();
  }

  /** The words of one option. @param {Choices} c @param {Option} o */
  const words = (c, o) =>
    `${o.label}${o.name === c.file ? " (settings file)" : ""}${o.loads ? "" : ": needs setting up on the server"}`;

  const pick = {
    /** The pick of a card, "" until the choices are there or when there is nothing to pick. @param {Kit} K @param {string} kind */
    html(K, kind) {
      if (!asked) {
        asked = true;
        setTimeout(load, 0);
      }
      const c = kinds?.[kind];
      if (!c || c.options.length < 2) return "";
      const now = picked[kind] ?? c.current;
      return `<div class="o01cx-pick"><label>Service <select data-cx-pick="${K.esc(kind)}" ${busy ? "disabled" : ""}>${c.options
        .map(
          o =>
            `<option value="${K.esc(o.name)}" ${o.name === now ? "selected" : ""} ${o.loads ? "" : "disabled"}>${K.esc(words(c, o))}</option>`
        )
        .join(
          ""
        )}</select></label>${now === c.current ? "" : `<button class="o01cx-btn pri" data-cx-use="${K.esc(kind)}" ${busy ? "disabled" : ""}>Use it</button>`}</div>${failed[kind] ? `<p class="o01cx-msg no" role="status">${K.esc(failed[kind])}</p>` : ""}`;
    },
    /** Whether another service is chosen and not in use yet: the card's key box, the one of the service in use, waits. @param {string} kind */
    waits: kind => !!picked[kind] && picked[kind] !== kinds?.[kind]?.current,
    /** A service chosen in the list, not in use yet. @param {string} kind @param {string} name */
    pick(kind, name) {
      picked[kind] = name;
      failed[kind] = "";
      redraw();
    },
    /** "Use it": in use at once on the server, then the page is read again. @param {string} kind */
    async use(kind) {
      const name = picked[kind];
      if (busy || !name) return;
      busy = kind;
      redraw();
      const fallback = "This service could not be switched on. Nothing has changed.";
      try {
        const r = await fetch(`${API}/choice`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind, name })
        });
        if (r.ok) return reload();
        failed[kind] = say((await r.json())?.error?.message, fallback);
      } catch (e) {
        console.info(`[app connections] choice: ${e}`);
        failed[kind] = fallback;
      }
      busy = "";
      redraw();
    },
    /** The list and "Use it" of every card under root. @param {HTMLElement} root */
    listen(root) {
      root.addEventListener("change", e => {
        if (e.target instanceof HTMLSelectElement && e.target.dataset.cxPick)
          pick.pick(e.target.dataset.cxPick, e.target.value);
      });
      root.addEventListener("click", e => {
        const use = e.target instanceof Element ? e.target.closest("[data-cx-use]") : null;
        if (use instanceof HTMLButtonElement && !use.disabled) pick.use(use.dataset.cxUse ?? "");
      });
    }
  };
  return pick;
}
