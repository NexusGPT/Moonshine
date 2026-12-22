/* The Connect kit: the building blocks of a connector's Connect window (docs/connectors/connect-window.md), so a
   key-only connector's window is a few lines and every window keeps one look (the kit's own look, base.css).

   window.ConnectKit
     frame({ title, brand, onClose })   the pop-up: a backdrop that darkens and blurs everything behind it, a card
                                        with the title and a close button. -> { el, body, close() }
     keyBox({ label, last4 })           a key box: the key typed is never shown back; a key already kept shows only
                                        its last 4 characters. -> { el, value() }
     testButton(onTest)                 the Test button; it is busy while onTest runs. -> { el }
     stateLine(state, words?)           the connector's state in words. -> { el, set(state, words?) }
     open(windowModule, ctx)            mounts a connector's window: ctx { kind, name, state, brand, done }; gives the
                                        window ctx.call(path, body), which reaches /api/v3/connections/<kind>/<name>/<path> only.
   Text is set with textContent only: no connector text is read as HTML. */
/**
 * @typedef {{ [prop: string]: string }} Style
 * @typedef {{ [name: string]: string | Style | ((e: Event) => void) }} Attrs
 * @typedef {{ colour?: string }} Brand
 * @typedef {{ kind: string, name: string, state?: object, brand?: Brand, done?: (answer: unknown) => void }} OpenCtx
 * @typedef {{ open(windowModule: { default(api: object, ctx: object): unknown }, ctx: OpenCtx): unknown }} Kit
 */
(function (/** @type {Pick<Window, "document" | "fetch"> & { ConnectKit?: Kit }} */ root) {
  "use strict";
  const doc = () => root.document;
  /**
   * @template {keyof HTMLElementTagNameMap} K
   * @param {K} tag @param {Attrs | null} [attrs] @param {(Node | string | null)[]} kids
   * @returns {HTMLElementTagNameMap[K]}
   */
  const el = (tag, attrs, ...kids) => {
    const n = doc().createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "style" && typeof v === "object") Object.assign(n.style, v);
      else if (k === "text") n.textContent = typeof v === "string" ? v : null;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, String(v));
    }
    for (const k of kids) if (k != null) n.append(k);
    return n;
  };
  const VEIL_STYLE =
    "position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;background:rgba(15,17,21,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)";
  const /** @type {{ [key: string]: string }} */ STATE_WORDS = {
      connected: "Connected",
      failed: "Not connected: the test failed",
      "not-connected": "Not connected yet",
      testing: "Testing…"
    };

  /** @param {{ title?: string, brand?: Brand, onClose?: () => void }} [opts] */
  function frame({ title, brand, onClose } = {}) {
    const close = () => {
      veil.remove();
      if (onClose) onClose();
    };
    const body = el("div", { class: "ck-body", style: { display: "grid", gap: "12px" } });
    const card = el(
      "div",
      {
        class: "ck-card",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": title || "Connect",
        style: {
          background: "#fff",
          borderRadius: "16px",
          padding: "20px",
          minWidth: "340px",
          maxWidth: "460px",
          boxShadow: "0 24px 60px rgba(15,17,21,.25)"
        }
      },
      el(
        "div",
        { class: "ck-head", style: { display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" } },
        el("h3", {
          text: title || "Connect",
          style: { margin: "0", flex: "1", color: (brand && brand.colour) || "inherit" }
        }),
        el("button", { class: "ck-close", type: "button", "aria-label": "Close", text: "×", onclick: close })
      ),
      body
    );
    const veil = el("div", { class: "ck-veil", "data-ck-veil": "" }, card);
    /* the darkening and the blur behind every pop-up (the kit's .ov look of base.css) */
    veil.setAttribute("style", VEIL_STYLE);
    doc().body.append(veil);
    return { el: veil, body, close: () => veil.remove() };
  }

  /** @param {{ label?: string, last4?: string }} [opts] */
  function keyBox({ label, last4 } = {}) {
    const input = el("input", {
      class: "ck-key",
      type: "password",
      autocomplete: "off",
      spellcheck: "false",
      placeholder: last4 ? "•••• " + String(last4).slice(-4) : "Paste the key",
      "aria-label": label || "Key"
    });
    const wrap = el(
      "label",
      { class: "ck-keybox", style: { display: "grid", gap: "4px" } },
      el("span", { text: label || "Key" }),
      input,
      last4 ? el("small", { class: "ck-last4", text: "Kept key ends in " + String(last4).slice(-4) }) : null
    );
    return { el: wrap, value: () => input.value };
  }

  /** @param {() => Promise<unknown>} onTest */
  function testButton(onTest) {
    const b = el("button", { class: "ck-test", type: "button", text: "Test" });
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        await onTest();
      } finally {
        b.disabled = false;
      }
    });
    return { el: b };
  }

  /** @param {string} [state] @param {string} [words] */
  function stateLine(state, words) {
    const n = el("p", { class: "ck-state", "data-state": state || "not-connected", style: { margin: "0" } });
    /** @param {string} s @param {string} [w] */
    const set = (s, w) => {
      n.dataset.state = s;
      n.textContent = w ? `${STATE_WORDS[s] || s}: ${w}` : STATE_WORDS[s] || s;
    };
    set(state || "not-connected", words);
    return { el: n, set };
  }

  /** @param {{ default(api: object, ctx: object): unknown }} windowModule @param {OpenCtx} ctx */
  function open(windowModule, ctx) {
    const base = `/api/v3/connections/${encodeURIComponent(ctx.kind)}/${encodeURIComponent(ctx.name)}/`;
    let answered = false;
    const call = async (/** @type {string} */ p, /** @type {object} */ body) => {
      if (!/^[a-z0-9-]{1,40}$/.test(String(p))) throw new Error("a window calls a path of its own connector only");
      const r = await root.fetch(base + p, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body || {})
      });
      return r.json();
    };
    const done = (/** @type {unknown} */ answer) => {
      if (answered) return;
      answered = true;
      if (ctx.done) ctx.done(answer);
    };
    return windowModule.default(api, { state: ctx.state || {}, brand: ctx.brand || {}, call, done });
  }

  const api = { frame, keyBox, testButton, stateLine, open, STATE_WORDS, VEIL_STYLE };
  root.ConnectKit = api;
})(typeof window !== "undefined" ? window : globalThis);
