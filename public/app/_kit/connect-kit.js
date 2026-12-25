/* The Connect kit: the building blocks of a connector's Connect window (docs/connectors/connect-window.md), so a
   key-only connector's window is a few lines and every window keeps one look (the kit's own look, base.css).

   window.ConnectKit
     open(windowModule, ctx)            mounts a connector's window: ctx { kind, name, state, brand, done } and what the page adds
                                        to every window (services, pick, leave, mayType, say); gives the window
                                        ctx.call(path, body), which reaches /api/v3/connections/<kind>/<name>/<path> only.
   and what a window is built with, each drawn for the window it was opened with:
     frame({ title, brand, onClose, wide })
                                        the pop-up: a backdrop that darkens and blurs everything behind it, a card
                                        with the title, a close button, the services of the kind and "Stop using it".
                                        Escape closes it. wide: room for steps beside the boxes, which go in side.
                                        -> { el, body, side, close() }
     keyBox({ label, last4, help, step })
                                        a key box: the key typed is never shown back; a key already kept shows only
                                        its last 4 characters. step: the number of the step that fills it.
                                        -> { el, value() }
     fields(list, { last4 })            several boxes, for a service that needs more than a key.
                                        -> { el, values(), typed(), missing() }
     steps({ title, who, whoElse, list })  what to do at the service, every step at once: each act has its own shape, and
                                        "Copy these steps" copies them in words, never what is in a box.
                                        -> { el, mark(step, item), read(permissions), stepOf(permission), text() }
     pack(values)                       several values as one key: one word, whatever each value holds. The connector
                                        opens it with connectors/_lib/packed-key.ts
     testButton(onTest)                 the main button: "Connect", busy while onTest runs, then "Try again" beside
                                        "Cancel" when the test failed (no "Cancel" where failed() or steps() are drawn); Enter in a
                                        box presses it. -> { el }
     failed(given), connected(answer, { again, choice })
                                        what a test that failed says and marks; the account that was reached, in place of the
                                        steps and the boxes, and which of its people to copy (both in connect-kit-answers.js)
     pick(question, options, onPick)    one question, its answers as tiles with a logo; onPick gets the option pressed. An empty
                                        question when the title of the window asks it
     action(text, onPress), row(...els), good(text)
                                        a second button; buttons side by side; what works now, with a tick
     stateLine(state, words?)           the connector's state in words. -> { el, set(state, words?) }
   Text is set with textContent only: no connector text is read as HTML. */
/**
 * @typedef {{ [prop: string]: string }} Style
 * @typedef {{ [name: string]: string | Style | ((e: Event) => void) }} Attrs
 * @typedef {{ name?: string, colour?: string }} Brand
 * @typedef {{ name: string, label: string, loads: boolean, current: boolean, idle?: boolean, needsKey?: boolean, logo?: Logo,
 *   keyed?: boolean, preferred?: string[] }} Service
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowHelp} Help
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowLogo} Logo
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowField} Field
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowAnswer} Answer
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowAct} Act
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowStep} Step
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").WindowSteps} Steps
 * @typedef {{ el: HTMLElement, names: string[], permission: boolean }} Drawn an act on screen, and the names it answers to
 * @typedef {{ kind: string, name: string, state?: { state?: string, last4?: string | null, reason?: string | null, account?: string | null }, brand?: Brand,
 *   done?: (answer: { result?: string, reason?: string, next?: string, told?: true }) => void, services?: Service[], pick?: (name: string) => void,
 *   leave?: { words: string, go: () => Promise<string | undefined> } | null, mayType?: boolean,
 *   say?: (message: unknown, fallback: string) => string }} OpenCtx
 * @typedef {import("../../../server/connectors/contracts/_shapes.ts").KitTools} Tools what connect-kit-answers.js draws with
 * @typedef {Pick<import("../../../server/connectors/contracts/_shapes.ts").WindowKit, "failed" | "connected">} Answers
 * @typedef {{ answers?: (tools: Tools) => Answers, open(windowModule: { default(api: object, ctx: object): unknown }, ctx: OpenCtx): unknown }} Kit
 */
(function (
  /** @type {Pick<Window & typeof globalThis, "document" | "fetch" | "navigator" | "HTMLInputElement" | "setTimeout" | "clearTimeout"> & { ConnectKit?: Kit }} */ root
) {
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

  /* a password manager takes the box of a key for a sign-in, and its menu covers "Connect": each one has its own word to leave a box
     alone, for none of them reads autocomplete="off" on a password */
  const SECRET = {
    type: "password",
    "data-1p-ignore": "",
    "data-lpignore": "true",
    "data-bwignore": "",
    "data-form-type": "other"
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

  /* the app's own icons (Lucide), each as one line: the kit is served as it is and cannot load the app's set */
  const ICONS = {
    chevron: "M9 18l6-6-6-6",
    press:
      "M14 4.1 12 6M5.1 8l-2.9-.8M6 12l-1.9 2M7.2 2.2 8 5.1M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z",
    tick: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 12l2 2 4-4",
    copy: "M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2",
    check: "M20 6 9 17l-5-5",
    cross: "M18 6 6 18M6 6l12 12",
    who: "M21 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM10 15H6a4 4 0 0 0-4 4v2M21.7 16.4l-.9-.3M15.2 13.9l-.9-.3M16.6 18.7l.3-.9M19.1 12.2l.3-.9M19.6 18.7l-.4-1M16.8 12.3l-.4-1M14.3 16.6l1-.4M20.7 13.8l1-.4",
    away: "M7 7h10v10M7 17 17 7",
    key: "M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4zM17 7.5a.5.5 0 1 1-1 0 .5.5 0 0 1 1 0z",
    lock: "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4",
    cloud:
      "m2 2 20 20M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07",
    flask:
      "M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2M6.453 15h11.094M8.5 2h7",
    clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM12 6v6l4 2",
    alert: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM12 8v4M12 16h.01"
  };
  const icon = (/** @type {keyof typeof ICONS} */ name) => {
    const svg = logoOf({ box: "0 0 24 24", line: ICONS[name] });
    svg.setAttribute("class", "ck-icon");
    return svg;
  };
  /** Words for a screen reader, where a shape says it on screen. @param {string} text */
  const unseen = text => el("span", { class: "ck-sr", text });

  /** One step in words, for a person who does not see the window. @param {Step} step @param {number} i */
  const stepText = ({ section, acts }, i) => {
    /** @type {string[]} */
    const lines = [];
    /** @type {string[]} */
    let sentences = [];
    const end = () => {
      if (sentences.length) lines.push(sentences.map(s => (/[.:!?]$/.test(s) ? s : `${s}.`)).join(" "));
      sentences = [];
    };
    let listing = false;
    for (const act of acts) {
      const permission = "copy" in act && !!act.permission;
      if ("go" in act) sentences.push(`Go to ${act.go.join(" › ")}`);
      else if ("press" in act) sentences.push(`Press "${act.press}"`);
      else if ("tick" in act) sentences.push(`Tick "${act.tick}"`);
      else if ("say" in act) {
        const before = sentences.pop();
        sentences.push(before ? `${before}, ${act.say}` : act.say.slice(0, 1).toUpperCase() + act.say.slice(1));
      } else {
        /* an address, a text to copy and a permission end their line, so that nothing sticks to them */
        if (permission && !listing && !sentences.at(-1)?.endsWith(":")) sentences.push("Tick:");
        end();
        if ("open" in act) lines.push(`${act.open}: ${act.url}`);
        else if (permission) lines.push(act.copy);
        else lines.push(`Copy${act.label ? ` to ${act.label}` : ""}: ${act.copy}`);
      }
      listing = permission;
    }
    end();
    return `${i + 1}. ${section ? `${section}: ` : ""}${lines.join("\n")}`;
  };

  /* What was typed in the boxes, for a person who looks at another service and comes back. It lives in this variable only,
     while a window of the part is open: it is never stored, logged or sent, and closing the window forgets it. */
  const /** @type {Map<string, string>} */ typedHere = new Map();
  /* true while one window gives way to the one of the service just picked */
  let going = false;
  /** @type {number | undefined} */
  let waiting;
  const forget = () => {
    root.clearTimeout(waiting);
    typedHere.clear();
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
    /* what the last call sent and got: the button and the state line read it, and the parts of connect-kit-answers.js */
    const /** @type {Tools["last"]} */ last = {
        failed: false,
        trial: false,
        passed: false,
        wait: 0,
        box: null,
        clear: null,
        label() {}
      };
    /** @type {number | undefined} */
    let counting;
    /** @type {() => void} */
    let shut = () => {};
    /** @type {() => void} */
    let press = () => {};
    /** @type {HTMLElement | null} */
    let inside = null;
    /** the key of the box askKey() draws */
    let asked = () => "";
    /* every box drawn in this window; needed says whether it may not stay empty */
    const /** @type {{ name: string, input: HTMLInputElement, usual: () => string, needed: () => boolean }[]} */ boxes =
        [];
    const drawnBoxes = () => boxes.filter(b => b.input.isConnected);
    const placeOf = (/** @type {string} */ name) => `${ctx.kind}/${ctx.name}/${name}`;
    /* a window that asks a question first has other boxes for each answer: what was typed for one never fills another */
    let asks = false;
    /** the live region of the steps, when this window draws them. @type {HTMLElement | null} */
    let said = null;

    /** @param {string} name @param {HTMLInputElement} input @param {() => string} usual what it holds untouched
     * @param {() => boolean} needed */
    function box(name, input, usual, needed) {
      input.value = (asks ? undefined : typedHere.get(placeOf(name))) ?? usual();
      input.addEventListener("input", () => input.removeAttribute("aria-invalid"));
      boxes.push({ name, input, usual, needed });
    }
    /** What was typed stays for a visit to another service; a key that connected is not needed again.
     * @param {boolean} worked */
    function keep(worked) {
      for (const { name, input, usual } of worked ? boxes : drawnBoxes())
        if (asks || worked || input.value === usual()) typedHere.delete(placeOf(name));
        else typedHere.set(placeOf(name), input.value);
    }
    const nameOf = (/** @type {string} */ label, /** @type {number | undefined} */ step) =>
      step ? `Step ${step}: ${label}` : label;
    /** A box's label, after the number of the step that fills it. @param {string} label @param {number} [step] */
    const labelOf = (label, step) =>
      step
        ? el("span", { class: "ck-tied" }, el("span", { class: "ck-num", text: String(step) }), label)
        : el("span", { text: label });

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
          const note = !s.loads
            ? "needs setting up on the server"
            : s.current
              ? "In use"
              : s.preferred
                ? "Preferred"
                : "";
          if (note) b.append(" ", el("small", { text: note }));
          return b;
        })
      );
    }

    /** Why the service shown is the preferred one, until it is in use. */
    function reasons() {
      if (!mayType || !mine?.preferred || mine.current) return null;
      return el(
        "div",
        { class: "ck-why-this" },
        el("p", { text: `Why we prefer ${mine.label}` }),
        el("ul", { role: "list" }, ...mine.preferred.map(text => el("li", { text })))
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

    /** @param {{ title?: string, brand?: Brand, onClose?: () => void, wide?: boolean }} [opts] */
    function frame({ title, brand, onClose, wide: asked } = {}) {
      /* a member sees no step: no room is needed for them */
      const wide = !!asked && mayType;
      const opener = doc().activeElement;
      const remove = () => {
        veil.remove();
        doc().removeEventListener("keydown", onKey);
        root.clearTimeout(counting);
        root.clearTimeout(waiting);
        /* a service that was picked and never comes leaves no window to close */
        if (going) waiting = root.setTimeout(forget, 30000);
        else forget();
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
        const stops = [
          ...card.querySelectorAll(
            "button, input, select, textarea, summary, .ck-first a, .ck-steps a, details[open] a"
          )
        ].filter(n => !n.hasAttribute("disabled"));
        const at = doc().activeElement,
          end = stops.at(e.shiftKey ? 0 : -1),
          to = stops.at(e.shiftKey ? -1 : 0);
        if ((at === end || !card.contains(at)) && to && "focus" in to && typeof to.focus === "function") {
          e.preventDefault();
          to.focus();
        }
      };
      shut = close;
      const body = el(
        "div",
        wide ? { class: "ck-body" } : { class: "ck-body", style: { display: "grid", gap: "12px" } }
      );
      const side = wide ? el("div", { class: "ck-side" }) : body;
      if (wide) body.append(side);
      inside = side;
      body.addEventListener("keydown", e => {
        const from = e.target;
        /* a box that is typed in; on a choice, Enter would test the key again */
        if (e.key === "Enter" && from instanceof root.HTMLInputElement && !/^(radio|checkbox)$/.test(from.type))
          press();
      });
      list = services();
      const card = el(
        "div",
        {
          class: wide ? "ck-card ck-wide" : "ck-card",
          role: "dialog",
          "aria-modal": "true",
          "aria-label": title || "Connect",
          style: {
            background: "#fff",
            borderRadius: "16px",
            padding: "20px",
            minWidth: "340px",
            maxWidth: wide ? "760px" : "460px",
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
        reasons(),
        body,
        leaving()
      );
      const veil = el("div", { class: "ck-veil", "data-ck-veil": "" }, card);
      /* the darkening and the blur behind every pop-up (the kit's .ov look of base.css) */
      veil.setAttribute("style", VEIL_STYLE);
      doc().body.append(veil);
      doc().addEventListener("keydown", onKey);
      return { el: veil, body, side, close: remove };
    }

    /** @param {{ label?: string, last4?: string | null, help?: Help, step?: number }} [opts] */
    function keyBox({ label = "Key", last4, help, step } = {}) {
      const input = el("input", {
        class: "ck-key",
        ...SECRET,
        autocomplete: "off",
        spellcheck: "false",
        placeholder: last4
          ? "•••• " + String(last4).slice(-4)
          : mine?.keyed
            ? "Already here: leave empty to use it"
            : "Paste the key",
        "aria-label": nameOf(label, step)
      });
      box(
        label,
        input,
        () => "",
        () => !last4 && !mine?.keyed
      );
      const wrap = el(
        "div",
        { class: "ck-keybox", style: { display: "grid", gap: "4px" } },
        firstOf(help),
        el("label", { style: { display: "grid", gap: "4px" } }, labelOf(label, step), input),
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
          ...(f.type === "secret" ? SECRET : { type: f.type }),
          autocomplete: "off",
          spellcheck: "false",
          placeholder: f.placeholder || "",
          "aria-label": nameOf(f.label, f.step),
          "data-ck-field": f.name
        })
      );
      /* a service already set up, here or on the server: its values are not shown, and no usual value stands in for them, or a
         new key would go to an address nobody typed */
      const kept = !fresh && (!!last4 || !!mine?.keyed);
      const usual = (/** @type {Field} */ f) => (kept ? "" : f.value || "");
      list.forEach((f, i) => {
        box(
          f.name,
          inputs[i],
          () => usual(f),
          () => !f.optional && !(kept && !typed())
        );
      });
      const wrap = el(
        "div",
        { class: "ck-fields", style: { display: "grid", gap: "12px" } },
        ...list.map((f, i) =>
          el(
            "div",
            { class: f.beside ? "ck-keybox ck-beside" : "ck-keybox", style: { display: "grid", gap: "4px" } },
            firstOf(f.help),
            el("label", { style: { display: "grid", gap: "4px" } }, labelOf(f.label, f.step), inputs[i]),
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

    /** What to do at the service, every step at once. A member connects nothing and sees none.
     * @param {Steps} given */
    function steps(given) {
      const { title, who, whoElse, list } = given;
      const text = () => [title, whoElse ? `${who}, ${whoElse}` : who, ...list.map(stepText)].join("\n");
      const status = el("p", { class: "ck-sr", role: "status" });
      /** puts back what the last copy changed */
      let undo = () => {};
      /** @param {Attrs} attrs @param {() => string} what @param {() => HTMLElement} byHand shows the text, selected */
      const copier = (attrs, what, byHand) => {
        const b = button(attrs, async () => {
          let copied = true;
          try {
            /* a page opened without https has no clipboard at all */
            await root.navigator.clipboard.writeText(what());
          } catch {
            copied = false;
          }
          undo();
          if (!copied) {
            const hint = byHand();
            status.textContent = "Copy it by hand";
            undo = () => {
              hint.remove();
              status.textContent = "";
            };
            return;
          }
          const [was, check] = [b.querySelector("svg"), icon("check")];
          was?.replaceWith(check);
          b.classList.add("ck-copied");
          status.textContent = "Copied";
          const back = () => {
            if (was) check.replaceWith(was);
            b.classList.remove("ck-copied");
            status.textContent = "";
          };
          undo = back;
          root.setTimeout(() => {
            if (undo === back) undo();
          }, 1600);
        });
        b.prepend(icon("copy"));
        return b;
      };
      const hintOf = (/** @type {HTMLElement[]} */ ...more) =>
        el("div", { class: "ck-hand" }, el("span", { "aria-hidden": "true", text: "Copy it by hand" }), ...more);

      /** Text to give to the service, exactly as it writes it. @param {string} copy @param {HTMLElement} into */
      const copyInto = (copy, into) => {
        const words = el("code", { text: copy });
        into.append(
          unseen("Copy "),
          words,
          copier(
            { class: "ck-copy", "aria-label": `Copy ${copy}` },
            () => copy,
            () => {
              const hint = hintOf();
              into.append(hint);
              doc().getSelection()?.selectAllChildren(words);
              return hint;
            }
          )
        );
        return into;
      };
      /** @param {Act} act @returns {Drawn} */
      const draw = act => {
        const permission = "copy" in act && !!act.permission;
        const n = el(permission ? "li" : "span", { class: "ck-act" });
        if ("open" in act) {
          n.append(el("a", { href: act.url, target: "_blank", rel: "noopener" }, act.open, icon("away")));
          return { el: n, names: [act.open], permission };
        }
        if ("go" in act) {
          n.append(unseen("Go to "));
          act.go.forEach((name, i) => {
            if (i) n.append(unseen(", "), icon("chevron"));
            n.append(el("span", { class: "ck-name", text: name }));
          });
          return { el: n, names: act.go, permission };
        }
        if ("copy" in act) {
          if (act.label) n.append(el("span", { class: "ck-label", text: act.label }));
          if (permission) {
            n.classList.add("ck-perm");
            n.append(icon("tick"));
          }
          copyInto(act.copy, permission ? n : n.appendChild(el("span", { class: "ck-text" })));
          return { el: n, names: act.label ? [act.copy, act.label] : [act.copy], permission };
        }
        if ("say" in act) {
          n.textContent = act.say;
          return { el: n, names: [act.say], permission };
        }
        const name = "press" in act ? act.press : act.tick;
        n.append(unseen("press" in act ? "Press " : "Tick "), icon("press" in act ? "press" : "tick"));
        n.append(el("span", { class: "ck-name", text: name }));
        return { el: n, names: [name], permission };
      };
      const drawn = list.map((step, i) => {
        const does = el("div", { class: "ck-does" });
        /** @type {HTMLElement | null} */
        let line = null;
        const acts = step.acts.map(act => {
          const one = draw(act);
          const labelled = "copy" in act && !!act.label;
          const kind = one.permission ? "UL" : "DIV";
          /* the permissions are a list; a tick and a labelled text each start a line, where they are found again */
          if (line?.tagName !== kind || labelled || "tick" in act) {
            line = one.permission ? el("ul", { class: "ck-perms", role: "list" }) : el("div", { class: "ck-line" });
            does.append(line);
          }
          line.append(one.el);
          return one;
        });
        const n = el("li", { class: "ck-step" }, el("span", { class: "ck-num", text: String(i + 1) }), does);
        return { el: n, acts };
      });
      /** @param {Drawn} act @param {"ck-bad" | "ck-read"} [look] */
      const paint = (act, look) => {
        act.el.classList.remove("ck-bad", "ck-read");
        if (look) act.el.classList.add(look);
        if (!act.permission) return;
        act.el.querySelector(".ck-missing")?.remove();
        act.el.querySelector("svg")?.replaceWith(icon(look ? (look === "ck-bad" ? "cross" : "check") : "tick"));
        if (look === "ck-bad") act.el.append(el("span", { class: "ck-sr ck-missing", text: " missing" }));
      };
      /** @param {number} [step] @param {string} [item] */
      const mark = (step, item) => {
        if (step === undefined) {
          for (const s of drawn) {
            s.el.classList.remove("ck-bad");
            for (const act of s.acts) paint(act);
          }
          return;
        }
        const at = drawn[step - 1];
        if (!at) return;
        /* the first one marked is the one to look at */
        if (!drawn.some(s => s.el.classList.contains("ck-bad"))) at.el.scrollIntoView?.({ block: "center" });
        at.el.classList.add("ck-bad");
        for (const act of at.acts)
          if (item && act.names.some(name => name === item || name.startsWith(`${item}:`))) paint(act, "ck-bad");
      };
      const holds = (/** @type {Drawn} */ act, /** @type {string} */ permission) =>
        act.permission && act.names.includes(permission);
      const head = el("div", { class: "ck-who" }, icon("who"), el("span", { class: "ck-for", text: who }));
      head.append(
        copier({ class: "ck-plain" }, text, () => {
          const all = el("textarea", { readonly: "", rows: "6", "aria-label": title });
          all.value = text();
          const hint = hintOf(all);
          head.after(hint);
          all.focus();
          all.select();
          all.scrollTop = 0;
          return hint;
        })
      );
      head.lastElementChild?.append("Copy these steps");
      const box = el("div", { class: "ck-steps" }, head, el("ol", { role: "list" }, ...drawn.map(s => s.el)), status);
      if (mayType) said = status;
      else box.replaceChildren();
      return {
        el: box,
        mark,
        read: (/** @type {string[]} */ permissions) => {
          for (const s of drawn)
            for (const act of s.acts) if (permissions.some(p => holds(act, p))) paint(act, "ck-read");
        },
        stepOf: (/** @type {string} */ permission) =>
          drawn.findIndex(s => s.acts.some(act => holds(act, permission))) + 1 || null,
        text
      };
    }

    /** @param {() => Promise<unknown>} onTest */
    function testButton(onTest) {
      if (resting) return { el: el("p", { text: "Pick a service above to connect your own." }) };
      const b = el("button", { class: "ck-test", type: "button", text: "Connect" });
      const row = el("div", { class: "ck-actions", style: { display: "flex", gap: "8px" } }, b);
      /* when a service that asked to wait may be asked again */
      let until = 0;
      const label = () => {
        const left = until - Date.now();
        b.textContent = last.failed ? "Try again" : "Connect";
        if (left > 0) {
          const seconds = Math.ceil(left / 1000);
          b.textContent += seconds > 90 ? ` in ${Math.ceil(seconds / 60)} min` : ` in ${seconds} s`;
          /* it keeps the focus, and one name: the seconds are not read out one by one */
          if (!b.hasAttribute("aria-disabled")) b.setAttribute("aria-label", b.textContent);
          b.setAttribute("aria-disabled", "true");
          counting = root.setTimeout(label, left % 1000 || 1000);
        } else for (const name of ["aria-disabled", "aria-label"]) b.removeAttribute(name);
      };
      last.label = () => {
        if (!b.disabled) label();
      };
      /* a kept failure is drawn before this button; in a window that draws none, a new button is a new start */
      if (last.clear) label();
      /** @param {boolean} on */
      const busy = on => {
        b.disabled = on;
        for (const { input } of boxes) input.readOnly = on;
        if (on) b.setAttribute("aria-busy", "true");
        else b.removeAttribute("aria-busy");
        if (said) said.textContent = on ? "Testing…" : "";
      };
      b.addEventListener("click", async () => {
        if (b.hasAttribute("aria-disabled")) return;
        /* beside its steps an empty box says it by itself; a window without steps has its own sentence */
        const empty = said && drawnBoxes().find(x => x.needed() && !x.input.value.trim());
        if (empty) {
          empty.input.setAttribute("aria-invalid", "true");
          empty.input.focus();
          return;
        }
        last.clear?.();
        busy(true);
        b.textContent = "Testing…";
        last.failed = false;
        try {
          await onTest();
        } finally {
          busy(false);
          if (last.failed && last.clear && b.isConnected) until = Date.now() + last.wait * 1000;
          label();
          if (last.failed && last.clear && !last.box) b.focus({ preventScroll: true });
          if (last.failed && !last.clear && !said && row.children.length < 2)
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
      if (!mine?.needsKey || !inside || inside.querySelector("input, [data-ck-pick], .ck-good, .ck-account")) return;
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
        .catch(() => ({
          error: { code: "unavailable", message: "the server does not answer; try again in a moment" }
        }));
      if (answer?.state !== "connected" && answer?.error) {
        const { code, field, message } = answer.error;
        Object.assign(answer, { state: "failed", reason: message, code, field });
      }
      return answer;
    }

    /** What a use of the service costs, above its button. @param {string} text */
    const cost = text => ({ el: el("p", { class: "ck-cost", text }) });

    /** @template {{ label: string, logo?: Logo }} O @param {string} question @param {O[]} options @param {(o: O) => void} onPick */
    function pick(question, options, onPick) {
      asks = true;
      const tiles = options.map(o => {
        const b = button({ class: "ck-tile", "data-ck-pick": "", "aria-pressed": "false" }, () => {
          for (const t of tiles) t.setAttribute("aria-pressed", String(t === b));
          onPick(o);
        });
        b.append(o.logo ? logoOf(o.logo) : letter(o.label), el("span", { text: o.label }));
        return b;
      });
      const box = el("div", { class: "ck-tiles", role: "group", "aria-label": question || "Service" }, ...tiles);
      return { el: el("div", { class: "ck-pick" }, question ? el("p", { text: question }) : null, box) };
    }
    /** @param {string} text @param {() => unknown} onPress @param {boolean} [leads] the black one */
    const action = (text, onPress, leads) => {
      const b = button({ class: leads ? "ck-plain ck-leads" : "ck-plain", text }, async () => {
        b.disabled = true;
        await onPress();
        b.disabled = false;
        /* a button that waits loses the focus */
        if (b.isConnected && doc().activeElement === doc().body) b.focus();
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
      last.passed ||= p === "test" && answer?.state === "connected";
      last.wait = (answer?.code === "rate-limited" && answer.retryAfter) || 0;
      /* the server put it in use: a window that stays open says so */
      if (p === "test" && answer?.state === "connected" && mine && !mine.current) {
        for (const s of others) s.current = s === mine;
        const now = services();
        if (now) list?.replaceWith(now);
        list = now;
      }
      return answer;
    }
    return {
      ...root.ConnectKit?.answers?.({ ctx, el, icon, logoOf, letter, action, boxes: drawnBoxes, last }),
      frame,
      keyBox,
      fields,
      steps,
      pack,
      testButton,
      stateLine,
      cost,
      pick,
      action,
      row,
      good,
      call,
      askKey,
      keep
    };
  }

  /** @param {{ default(api: object, ctx: object): unknown }} windowModule @param {OpenCtx} ctx */
  function open(windowModule, ctx) {
    let said = "",
      works = false;
    root.clearTimeout(waiting);
    const { call, askKey, keep, ...kit } = blocks({
      ...ctx,
      done: answer => done(answer),
      pick: name => {
        keep(works);
        going = true;
        try {
          if (works) done({ result: "connected" });
          ctx.pick?.(name);
        } finally {
          going = false;
        }
      }
    });
    /* connected ends it, whichever way the window closes. A window closed during its test says nothing more, unless that test
       did connect the service. */
    const done = (/** @type {{ result?: string, reason?: string, next?: string, told?: true }} */ answer) => {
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
    /* a window that opens on a failure starts at the box to fix */
    const wrong = doc().querySelector("[data-ck-veil] [aria-invalid]");
    /* a window with nothing to fill and no button of its own waits for a pick: the first other service */
    const empty = [...doc().querySelectorAll("[data-ck-veil] input")].find(i => "value" in i && !i.value);
    const first =
      wrong ??
      empty ??
      doc().querySelector(
        "[data-ck-veil] input:not([type='radio']), [data-ck-veil] [data-ck-pick], [data-ck-veil] .ck-test, [data-ck-veil] .ck-account button"
      ) ??
      doc().querySelector('[data-ck-veil] .ck-service[aria-pressed="false"]:not([disabled])') ??
      doc().querySelector("[data-ck-veil] .ck-close");
    /* on a phone the first box is under the steps: the sheet opens on its top all the same */
    if (first && "focus" in first && typeof first.focus === "function") first.focus({ preventScroll: true });
    return shown;
  }

  root.ConnectKit = { open };
})(typeof window !== "undefined" ? window : globalThis);
