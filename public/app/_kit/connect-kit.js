/* The Connect kit: the building blocks of a connector's Connect window (docs/connectors/connect-window.md), so a
   key-only connector's window is a few lines and every window keeps one look (the kit's own look, base.css).

   window.ConnectKit
     open(windowModule, ctx)            mounts a connector's window: ctx { kind, name, state, brand, done } and what the page adds
                                        to every window (services, pick, leave, mayType, say); gives the window
                                        ctx.call(path, body), which reaches /api/v3/connections/<kind>/<name>/<path> only.
   and what a window is built with, each drawn for the window it was opened with:
     frame({ title, brand, onClose })   the pop-up: a backdrop that darkens and blurs everything behind it, a card
                                        with the title, a close button, the services of the kind and "Stop using it".
                                        Escape closes it. -> { el, body, close() }
     keyBox({ label, last4, help })     a key box: the key typed is never shown back; a key already kept shows only
                                        its last 4 characters. -> { el, value() }
     fields(list, { last4 })            several boxes, for a service that needs more than a key.
                                        -> { el, values(), typed(), missing() }
     pack(values)                       several values as one key: one word, whatever each value holds. The connector
                                        opens it with connectors/_lib/packed-key.ts
     testButton(onTest)                 the main button: "Connect", busy while onTest runs, then "Try again" beside
                                        "Cancel" when the test failed; Enter in a box presses it. -> { el }
     pick(question, options, onPick)    one question, its answers as tiles with a logo; onPick gets the option pressed
     action(text, onPress), row(...els), good(text)
                                        a second button; buttons side by side; what works now, with a tick
     stateLine(state, words?)           the connector's state in words. -> { el, set(state, words?) }
   Text is set with textContent only: no connector text is read as HTML. */
/**
 * @typedef {{ [prop: string]: string }} Style
 * @typedef {{ [name: string]: string | Style | ((e: Event) => void) }} Attrs
 * @typedef {{ colour?: string }} Brand
 * @typedef {{ name: string, label: string, loads: boolean, current: boolean, idle?: boolean, needsKey?: boolean, logo?: Logo,
 *   keyed?: boolean }} Service
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowHelp} Help
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowLogo} Logo
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowField} Field
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowAnswer} Answer
 * @typedef {{ kind: string, name: string, state?: { state?: string, last4?: string | null, reason?: string | null, account?: string | null }, brand?: Brand,
 *   done?: (answer: { result?: string, reason?: string }) => void, services?: Service[], pick?: (name: string) => void,
 *   leave?: { words: string, go: () => Promise<string | undefined> } | null, mayType?: boolean,
 *   say?: (message: unknown, fallback: string) => string }} OpenCtx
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
      failed: "Not connected",
      "not-connected": "" /* the Connect button says it */,
      testing: "Testing…"
    };

  const lower = (/** @type {string} */ t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  const button = (/** @type {Attrs} */ attrs, /** @type {() => void} */ press) =>
    el("button", { type: "button", ...attrs, onclick: press });
  const pack = (/** @type {string[]} */ values) => values.map(v => encodeURIComponent(v)).join("|");

  /** A logo from its paths; never from a connector's HTML. @param {Logo} logo */
  const logoOf = logo => {
    const NS = "http://www.w3.org/2000/svg",
      svg = doc().createElementNS(NS, "svg");
    svg.setAttribute("viewBox", logo.box);
    svg.setAttribute("aria-hidden", "true");
    for (const [fill, d] of logo.paths ?? [["none", logo.line ?? ""]]) {
      const p = doc().createElementNS(NS, "path");
      p.setAttribute("fill", fill);
      p.setAttribute("d", d);
      svg.append(p);
    }
    return svg;
  };

  const letter = (/** @type {string} */ label) =>
    el("i", { class: "ck-letter", "aria-hidden": "true", text: label.slice(0, 1) });

  /** What to do first at the service, above its box, with the page to do it on. @param {Help | undefined} help */
  const firstOf = help =>
    help?.action && help.url
      ? el(
          "div",
          { class: "ck-first" },
          el("p", { text: help.words }),
          el("a", { class: "ck-plain", href: help.url, target: "_blank", rel: "noopener", text: help.action })
        )
      : null;
  /** "Where do I find this?", under a box. @param {Help | undefined} help */
  const helpOf = help =>
    help && !help.action
      ? el(
          "details",
          { class: "ck-help" },
          el("summary", { text: "Where do I find this?" }),
          el("p", { text: help.words }),
          help.url ? el("a", { href: help.url, target: "_blank", rel: "noopener", text: "Open the page" }) : null
        )
      : null;

  /**
   * The blocks of one window: what they draw follows the page's ctx.
   * @param {OpenCtx} ctx
   */
  function blocks(ctx) {
    const mayType = ctx.mayType !== false;
    const others = mayType ? (ctx.services ?? []).map(s => ({ ...s })) : [];
    const mine = others.find(s => s.name === ctx.name);
    /* a sample or "off" service in use has nothing to connect: the way on is another one of the list */
    const resting = !!mine?.idle && mine.current && others.some(s => s.loads && !s.idle);
    /* what the last call sent and got: the button and the state line read it */
    const last = { failed: false, trial: false };
    /** @type {() => void} */
    let shut = () => {};
    /** @type {() => void} */
    let press = () => {};
    /** @type {HTMLElement | null} */
    let inside = null;
    /** the key of the box askKey() draws */
    let asked = () => "";

    /** @type {HTMLElement | null} */
    let list = null;
    function services() {
      /* a sample or "off" is left with "Stop using it", never picked; one service alone is no choice */
      const real = others.filter(s => !s.idle);
      if (real.length < (mine?.idle ? 1 : 2)) return null;
      return el(
        "div",
        { class: "ck-services", role: "group", "aria-label": "Service" },
        ...real.map(s => {
          const b = button(
            { class: "ck-service", "data-ck-service": s.name, "aria-pressed": String(s.name === ctx.name) },
            () => {
              if (s.name !== ctx.name && ctx.pick) ctx.pick(s.name);
            }
          );
          b.disabled = !s.loads;
          b.append(s.logo ? logoOf(s.logo) : letter(s.label), el("span", { text: s.label }));
          const note = !s.loads ? "needs setting up on the server" : s.current ? "In use" : "";
          if (note) b.append(" ", el("small", { text: note }));
          return b;
        })
      );
    }

    function leaving() {
      const leave = mayType ? ctx.leave : null;
      if (!leave) return null;
      const box = el("div", { class: "ck-leave" });
      const ask = () => {
        const why = el("p", { class: "ck-why", role: "status" });
        const yes = button({ class: "ck-plain", "data-ck-leave-yes": "", text: "Stop using it" }, async () => {
          yes.disabled = true;
          const problem = await leave.go();
          yes.disabled = false;
          if (problem) why.textContent = problem;
          else shut();
        });
        box.replaceChildren(
          el("p", { text: leave.words }),
          yes,
          button({ class: "ck-plain", "data-ck-stay": "", text: "Keep it" }, rest),
          why
        );
      };
      const rest = () =>
        box.replaceChildren(button({ class: "ck-plain", "data-ck-leave": "", text: "Stop using it" }, ask));
      rest();
      return box;
    }

    /** @param {{ title?: string, brand?: Brand, onClose?: () => void }} [opts] */
    function frame({ title, brand, onClose } = {}) {
      const opener = doc().activeElement;
      const remove = () => {
        veil.remove();
        doc().removeEventListener("keydown", onKey);
        if (opener && "focus" in opener && typeof opener.focus === "function") opener.focus();
      };
      const close = () => {
        remove();
        if (onClose) onClose();
      };
      /* Tab goes round inside the window: the page behind it is out of reach while it is open */
      const onKey = (/** @type {KeyboardEvent} */ e) => {
        if (e.key === "Escape") return close();
        if (e.key !== "Tab") return;
        const stops = [...card.querySelectorAll("button, input, summary, .ck-first a, details[open] a")].filter(
          n => !n.hasAttribute("disabled")
        );
        const at = doc().activeElement,
          end = stops.at(e.shiftKey ? 0 : -1),
          to = stops.at(e.shiftKey ? -1 : 0);
        if ((at === end || !card.contains(at)) && to && "focus" in to && typeof to.focus === "function") {
          e.preventDefault();
          to.focus();
        }
      };
      shut = close;
      const body = el("div", { class: "ck-body", style: { display: "grid", gap: "12px" } });
      inside = body;
      body.addEventListener("keydown", e => {
        const from = e.target;
        if (e.key === "Enter" && from && "tagName" in from && from.tagName === "INPUT") press();
      });
      list = services();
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
            style: { margin: "0", flex: "1", color: brand?.colour || "inherit" }
          }),
          el("button", { class: "ck-close", type: "button", "aria-label": "Close", text: "×", onclick: close })
        ),
        list,
        body,
        leaving()
      );
      const veil = el("div", { class: "ck-veil", "data-ck-veil": "" }, card);
      /* the darkening and the blur behind every pop-up (the kit's .ov look of base.css) */
      veil.setAttribute("style", VEIL_STYLE);
      doc().body.append(veil);
      doc().addEventListener("keydown", onKey);
      return { el: veil, body, close: remove };
    }

    /** @param {{ label?: string, last4?: string | null, help?: Help }} [opts] */
    function keyBox({ label, last4, help } = {}) {
      const input = el("input", {
        class: "ck-key",
        type: "password",
        autocomplete: "off",
        spellcheck: "false",
        placeholder: last4 ? "•••• " + String(last4).slice(-4) : "Paste the key",
        "aria-label": label || "Key"
      });
      const wrap = el(
        "div",
        { class: "ck-keybox", style: { display: "grid", gap: "4px" } },
        firstOf(help),
        el("label", { style: { display: "grid", gap: "4px" } }, el("span", { text: label || "Key" }), input),
        last4 ? el("small", { class: "ck-last4", text: "Kept key ends in " + String(last4).slice(-4) }) : null,
        helpOf(help)
      );
      if (!mayType) wrap.replaceChildren();
      return { el: wrap, value: () => input.value };
    }

    /** fresh: new values only, whatever is set up already.
     * @param {Field[]} list @param {{ last4?: string | null, fresh?: boolean }} [opts] */
    function fields(list, { last4, fresh } = {}) {
      const inputs = list.map(f =>
        el("input", {
          class: "ck-key",
          type: f.type === "secret" ? "password" : f.type,
          autocomplete: "off",
          spellcheck: "false",
          placeholder: f.placeholder || "",
          "aria-label": f.label,
          "data-ck-field": f.name
        })
      );
      /* a service already set up, here or on the server: its values are not shown, and no usual value stands in for them, or a
         new key would go to an address nobody typed */
      const kept = !fresh && (!!last4 || !!mine?.keyed);
      const usual = (/** @type {Field} */ f) => (kept ? "" : f.value || "");
      list.forEach((f, i) => {
        inputs[i].value = usual(f);
      });
      const wrap = el(
        "div",
        { class: "ck-fields", style: { display: "grid", gap: "12px" } },
        ...list.map((f, i) =>
          el(
            "div",
            { class: f.beside ? "ck-keybox ck-beside" : "ck-keybox", style: { display: "grid", gap: "4px" } },
            firstOf(f.help),
            el("label", { style: { display: "grid", gap: "4px" } }, el("span", { text: f.label }), inputs[i]),
            helpOf(f.help)
          )
        ),
        kept
          ? el("small", {
              class: "ck-last4",
              text: "Set up already. Leave the boxes empty to test it, or fill them in to change it."
            })
          : null
      );
      if (!mayType) wrap.replaceChildren();
      /* a password is sent as it was typed; any other value loses the spaces around it */
      const at = (/** @type {number} */ i) =>
        list[i].type === "secret" && inputs[i].value.trim() ? inputs[i].value : inputs[i].value.trim();
      const typed = () => mayType && list.some((f, i) => at(i) !== usual(f));
      return {
        el: wrap,
        focus: () => (inputs.find(n => !n.value) ?? inputs[0]).focus(),
        typed,
        values: () => Object.fromEntries(list.map((f, i) => [f.name, at(i)])),
        /** The first box still to fill, in words; null when none is, or when the kept key is the one to test. */
        missing: () => {
          if (!mayType || (kept && !typed())) return null;
          const f = list.find((x, i) => !x.optional && !at(i));
          return f
            ? `Type the ${lower(f.label)}${f.placeholder && f.type !== "secret" ? `, such as ${f.placeholder}` : ""}.`
            : null;
        }
      };
    }

    /** @param {() => Promise<unknown>} onTest */
    function testButton(onTest) {
      if (resting) return { el: el("p", { text: "Pick a service above to connect your own." }) };
      const b = el("button", { class: "ck-test", type: "button", text: "Connect" });
      const row = el("div", { class: "ck-actions", style: { display: "flex", gap: "8px" } }, b);
      b.addEventListener("click", async () => {
        b.disabled = true;
        b.textContent = "Testing…";
        last.failed = false;
        try {
          await onTest();
        } finally {
          b.disabled = false;
          b.textContent = last.failed ? "Try again" : "Connect";
          if (last.failed && row.children.length < 2)
            row.append(button({ class: "ck-plain", "data-ck-cancel": "", text: "Cancel" }, () => shut()));
        }
      });
      press = () => b.click();
      return { el: row };
    }

    /** @param {string} [state] @param {string} [words] */
    function stateLine(state, words) {
      const n = el("p", { class: "ck-state", role: "status", style: { margin: "0" } });
      const reason = (/** @type {string} */ w) =>
        (ctx.say ? ctx.say(w, "the test failed") : w).trim().replace(/\.$/, "");
      /** @param {string} s @param {string} [w] */
      const set = (s, w) => {
        n.dataset.state = s;
        if (s === "missing") n.textContent = w || "";
        else if (s === "failed")
          n.textContent = `${STATE_WORDS.failed}: ${reason(w || "the test failed")}.${last.trial ? " Nothing has changed." : ""}`;
        else n.textContent = w ? `${STATE_WORDS[s] || s}: ${w}` : (STATE_WORDS[s] ?? s);
      };
      if (!resting || state === "missing")
        set(state || "not-connected", words ?? (state === "failed" ? ctx.state?.reason || undefined : undefined));
      /** Words as they are, good or not. @param {string} words @param {boolean} [good] */
      const say = (words, good) => {
        n.dataset.state = good === undefined ? "" : good ? "connected" : "failed";
        n.textContent = words;
      };
      return { el: n, set, say };
    }

    /** A connector may say that it needs a key while its window draws no box for one (docs/guides/write-a-connector.md): the box is
        drawn here, and its key goes with the test. */
    function askKey() {
      if (!mine?.needsKey || !inside || inside.querySelector("input, [data-ck-pick], .ck-good")) return;
      const box = keyBox({ last4: ctx.state?.last4 });
      asked = box.value;
      inside.prepend(box.el);
    }

    /** Asks the server for this window. @param {string} p @param {object} [body] @returns {Promise<Answer>} */
    async function send(p, body) {
      const at = `/api/v3/connections/${encodeURIComponent(ctx.kind)}/${encodeURIComponent(ctx.name)}/${p}`;
      const answer = await root
        .fetch(at, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body || {})
        })
        .then(r => r.json())
        .catch(() => ({ state: "failed", reason: "the server does not answer; try again in a moment" }));
      if (answer?.state !== "connected" && answer?.error)
        Object.assign(answer, { state: "failed", reason: answer.error.message });
      return answer;
    }

    /** What a use of the service costs, above its button. @param {string} text */
    const cost = text => ({ el: el("p", { class: "ck-cost", text }) });

    /** @template {{ label: string, logo: Logo }} O @param {string} question @param {O[]} options @param {(o: O) => void} onPick */
    function pick(question, options, onPick) {
      const tiles = options.map(o => {
        const b = button({ class: "ck-tile", "data-ck-pick": "", "aria-pressed": "false" }, () => {
          for (const t of tiles) t.setAttribute("aria-pressed", String(t === b));
          onPick(o);
        });
        b.append(logoOf(o.logo), el("span", { text: o.label }));
        return b;
      });
      const box = el("div", { class: "ck-tiles", role: "group", "aria-label": question }, ...tiles);
      return { el: el("div", { class: "ck-pick" }, el("p", { text: question }), box) };
    }
    /** @param {string} text @param {() => unknown} onPress @param {boolean} [leads] the black one */
    const action = (text, onPress, leads) => {
      const b = button({ class: leads ? "ck-plain ck-leads" : "ck-plain", text }, async () => {
        b.disabled = true;
        await onPress();
        b.disabled = false;
      });
      return { el: b };
    };
    const row = (/** @type {HTMLElement[]} */ ...els) => ({ el: el("div", { class: "ck-actions" }, ...els) });
    const good = (/** @type {string} */ text) => ({ el: el("p", { class: "ck-good", role: "status", text }) });

    /** The window's own calls. @param {string} p @param {{ key?: unknown }} [given] @returns {Promise<Answer>} */
    async function call(p, given) {
      const body = p === "test" && asked() ? { key: asked(), ...given } : given;
      if (!/^[a-z0-9-]{1,40}$/.test(String(p))) throw new Error("a window calls a path of its own connector only");
      last.trial = !!body?.key || !!(mine && !mine.current);
      const answer = await send(p, body);
      last.failed = answer?.state === "failed";
      /* the server put it in use: a window that stays open says so */
      if (p === "test" && answer?.state === "connected" && mine && !mine.current) {
        for (const s of others) s.current = s === mine;
        const now = services();
        if (now) list?.replaceWith(now);
        list = now;
      }
      return answer;
    }
    return { frame, keyBox, fields, pack, testButton, stateLine, cost, pick, action, row, good, call, askKey };
  }

  /** @param {{ default(api: object, ctx: object): unknown }} windowModule @param {OpenCtx} ctx */
  function open(windowModule, ctx) {
    let said = "",
      works = false;
    const { call, askKey, ...kit } = blocks({
      ...ctx,
      pick: name => {
        if (works) done({ result: "connected" });
        ctx.pick?.(name);
      }
    });
    /* connected ends it, whichever way the window closes. A window closed during its test says nothing more, unless that test
       did connect the service. */
    const done = (/** @type {{ result?: string, reason?: string }} */ answer) => {
      if (works && answer?.result === "closed") answer = { result: "connected" };
      const result = String(answer?.result);
      if (said === "connected" || (said === "closed" && result !== "connected")) return;
      said = result;
      if (ctx.done) ctx.done(answer);
    };
    /** @type {typeof call} */
    const calls = async (p, given) => {
      const answer = await call(p, given);
      if (p === "test" && answer?.state === "connected") works = true;
      if (works && said === "closed") done({ result: "connected" });
      return answer;
    };
    const mayType = ctx.mayType !== false;
    const shown = windowModule.default(kit, {
      state: ctx.state || {},
      brand: ctx.brand || {},
      call: calls,
      done,
      mayType,
      kept: !!ctx.state?.last4 || !!ctx.services?.find(s => s.name === ctx.name)?.keyed
    });
    askKey();
    /* a window with nothing to fill and no button of its own waits for a pick: the first other service */
    const empty = [...doc().querySelectorAll("[data-ck-veil] input")].find(i => "value" in i && !i.value);
    const first =
      empty ??
      doc().querySelector("[data-ck-veil] input, [data-ck-veil] [data-ck-pick], [data-ck-veil] .ck-test") ??
      doc().querySelector('[data-ck-veil] .ck-service[aria-pressed="false"]:not([disabled])') ??
      doc().querySelector("[data-ck-veil] .ck-close");
    if (first && "focus" in first && typeof first.focus === "function") first.focus();
    return shown;
  }

  root.ConnectKit = { open };
})(typeof window !== "undefined" ? window : globalThis);
