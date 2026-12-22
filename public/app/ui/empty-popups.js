/*
   - "Start from a request in CRM" (Needs and Dashboard empty states, and "See all" of the requests box): the copy's open requests, 5 at a time,
     found by typing, narrowed by client or to mine; one is picked; "Start the need" opens New need with it (O01NNPICK).
   - "From a job description": a client (from the copy) and a pasted text or a file; "Read it" opens New need on its job description step with
     both handed over. Nothing is searched here.
   - "New sequence" (the Sequences empty state): a name and one ready sequence of the app, or Blank; "Create the sequence" makes the draft as
     today's "Use" of the New sequence sheet does (O01SEQNEW, screen-sequences.js).
   Every popup is an .o01ov layer: shell.js lifts it into the browser's top layer, whose ::backdrop darkens and blurs the WHOLE window (screen.css).
   It rises with the app's popup motion (o01pop); Escape, the cross, Cancel and a click outside close it; Tab stays inside; the focus goes back
   to the button that opened it. Reads only the app's copy of CRM (POST /api/v3/copy/requests and /copy/clients); no live call. */
/** @typedef {{ id?: string, title?: string, client?: { name?: string, id?: string }, received?: string, place?: string, manager?: { id?: string | number } }} CopyLine */
/** @typedef {{ w: number, icon: string, title: string, sub: string, foot: string, go: string, goIc: string, body: string }} PopupSpec */
import { APPBRAND } from "./words.js";
import { O01X } from "./data.js";
import { O01SEQNEW } from "./screen-sequences.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { must, near, one, oneOf, qsa } from "./dom.js";

/** @type {{ crm(from: HTMLElement | null): void, jd(from: HTMLElement | null): void, seq(from: HTMLElement | null, pick: string | null): void, close(): void, open(): HTMLElement | null | undefined }} */
export let O01EP;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    /** @type {{ [ch: string]: string }} */
    const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
    const K = () => APP,
      esc = (/** @type {unknown} */ s) => String(s == null ? "" : s).replace(/[&<>"]/g, c => ENT[c] ?? c);
    /**
     * @param {string} n
     * @param {string} [c]
     */
    const ic = (n, c) => (K() ? K().ic(n, c) : "");
    const MONS = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December"
    ];
    const day = (/** @type {string | undefined} */ v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
      return m ? `${+m[3]} ${MONS[+m[2] - 1]}${+m[1] === new Date().getFullYear() ? "" : " " + m[1]}` : "";
    };
    const copy = async (/** @type {string} */ route, /** @type {unknown} */ body) => {
      try {
        const r = await fetch("/api/v3/copy/" + route, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body)
        });
        const j = await r.json().catch(() => null);
        return r.ok && j && j.available !== false ? j : null;
      } catch (e) {
        return null;
      }
    };
    /** @type {{ el: HTMLElement, from: HTMLElement | null, onKey: (e: KeyboardEvent) => void } | null} */
    let OPEN = null; /* { el, from, onKey } */
    const FOC = 'button:not([disabled]),input:not([disabled]),textarea,select,[tabindex="0"]';
    function close() {
      if (!OPEN) return;
      const o = OPEN;
      OPEN = null;
      document.removeEventListener("keydown", o.onKey, true);
      try {
        if (o.el.matches(":popover-open")) o.el.hidePopover();
      } catch (e) {
        /* not in the top layer */
      }
      o.el.remove();
      if (o.from && o.from.isConnected) o.from.focus({ preventScroll: true });
    }
    /* one shell for the three popups: the drawn head (black tile, title, one line, the cross), a body, a foot (a line, Cancel, the main button) */
    function open(/** @type {string} */ kind, /** @type {HTMLElement | null} */ from, /** @type {PopupSpec} */ d) {
      close();
      const el = document.createElement("div");
      el.className = "o01ov e29-ov";
      el.dataset.ep = kind;
      el.innerHTML = `<div class="e29-pop" role="dialog" aria-modal="true" aria-labelledby="e29-pt" style="width:min(${d.w}px,100%)"><div class="e29-ph"><span class="tile">${ic(d.icon)}</span><div class="t"><h3 id="e29-pt">${esc(d.title)}</h3><p data-ep-sub>${esc(d.sub)}</p></div><button class="btn icon sm" data-ep-x aria-label="Close">${ic("x")}</button></div>
      <div class="e29-pb">${d.body}</div><div class="e29-pf"><small>${esc(d.foot)}</small><button class="btn" data-ep-x>Cancel</button><button class="btn pri" data-ep-go disabled>${ic(d.goIc)}${esc(d.go)}</button></div></div>`;
      document.body.appendChild(el);
      if (K()) K().icons();
      const onKey = (/** @type {KeyboardEvent} */ e) => {
        if (!OPEN || OPEN.el !== el) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          return close();
        }
        if (e.key === "Tab") {
          const f = qsa(el, FOC).filter(x => x.offsetParent !== null);
          if (!f.length) return;
          const i = f.findIndex(x => x === document.activeElement);
          if (e.shiftKey && i <= 0) {
            e.preventDefault();
            f[f.length - 1].focus();
          } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) {
            e.preventDefault();
            f[0].focus();
          }
        }
      };
      document.addEventListener("keydown", onKey, true);
      let down = false; /* a click outside: pressed AND released on the dark layer (a text selection that ends outside does not close it) */
      el.addEventListener("mousedown", e => {
        down = e.target === el;
      });
      el.addEventListener("click", e => {
        if (near(e, "[data-ep-x]") || (e.target === el && down)) {
          e.preventDefault();
          close();
        }
      });
      OPEN = { el, from, onKey };
      return el;
    }
    const goOn = (/** @type {HTMLElement} */ el, /** @type {boolean} */ on) => {
      const b = oneOf(el, "[data-ep-go]", HTMLButtonElement);
      if (b) b.disabled = !on;
    };

    /* ---------------- Start from a request in CRM ---------------- */
    function crm(/** @type {HTMLElement | null} */ from) {
      if (O01X) void O01X.team; /* starts the team read once (data.js), so "Mine only" knows the signed-in person */
      const el = open("crm", from, {
        w: 700,
        icon: "database",
        title: "Start from a CRM request",
        sub: "The open requests, copied from the CRM",
        foot: `${APPBRAND.name} reads the job description and writes the search for you.`,
        go: "Start the need",
        goIc: "arrow-right",
        body: `<div class="e29-bar"><label class="e29-in">${ic("search")}<input data-ep-q placeholder="Find a request by its title or its client" aria-label="Find a request by its title or its client" autocomplete="off"></label>
        <label class="e29-sel"><span data-ep-cname>All clients</span><select data-ep-client aria-label="Client"><option value="">All clients</option></select>${ic("chevron-down")}</label><button class="btn sm e29-chip" data-ep-mine aria-pressed="false">${ic("user")}Mine only</button></div>
        <div class="e29-rows" role="radiogroup" aria-label="Open requests" data-ep-rows><p class="e29-wait">${ic("loader")}Reading the open requests of the copy</p></div><span class="e29-more" data-ep-more></span>`
      });
      /** @typedef {ReturnType<typeof line>} ReqRow */
      /** @type {{ q: string, client: string, mine: boolean, rows: ReqRow[], total: number, pick: string | null | undefined, tok: number, all: ReqRow[] | null }} */
      const S = { q: "", client: "", mine: false, rows: [], total: 0, pick: null, tok: 0, all: null };
      const me = () => {
        const X = O01X,
          m = X && X.teamMe ? X.teamMe() : null;
        return m ? String(m.id) : null;
      };
      const line = (/** @type {CopyLine} */ l) => ({
        id: l.id,
        t: l.title || "Untitled request",
        c: (l.client && l.client.name) || "",
        cid: (l.client && l.client.id) || "",
        d: day(l.received),
        place: l.place || null,
        mgr: l.manager && l.manager.id != null ? String(l.manager.id) : null
      });
      const draw = () => {
        const box = must(el, "[data-ep-rows]", HTMLElement),
          more = must(el, "[data-ep-more]", HTMLElement);
        box.innerHTML = S.rows.length
          ? S.rows
              .map(
                (r, i) =>
                  `<div class="e29-rq ${S.pick === r.id ? "on" : ""}" role="radio" tabindex="${S.pick === r.id || (!S.pick && !i) ? 0 : -1}" aria-checked="${S.pick === r.id}" data-ep-row="${esc(r.id)}"><i class="e29-rd"></i><span class="e29-lg">${esc((r.c || r.t || "?").trim()[0].toUpperCase())}</span><span class="e29-2"><b>${esc(r.t)}</b><span>${esc([r.c || "No client in the CRM", r.d ? "received " + r.d : ""].filter(Boolean).join(" · "))}</span></span></div>`
              )
              .join("")
          : `<p class="e29-wait">${ic("search-x")}${S.mine && !me() ? `${esc(APPBRAND.name)} does not know yet which requests are yours.` : "No open request matches."}</p>`;
        more.textContent = S.rows.length
          ? `${S.rows.length} of ${S.total} shown.${S.total > S.rows.length ? " Type to find another one." : ""}`
          : "";
        goOn(el, !!S.pick && S.rows.some(r => r.id === S.pick));
        if (K()) K().icons();
      };
      const ask = async () => {
        const tok = ++S.tok;
        if (S.mine) {
          if (!S.all) {
            const a = await copy("requests", { open: true, limit: 200, offset: 0, sort: "received", dir: "desc" });
            S.all = a && Array.isArray(a.requests) ? a.requests.map(line) : [];
          }
          if (tok !== S.tok) return;
          const q = S.q.toLowerCase(),
            m = me(),
            L = (S.all ?? []).filter(
              r =>
                m &&
                r.mgr === m &&
                (!S.client || r.cid === S.client) &&
                (!q || (r.t + " " + r.c).toLowerCase().includes(q))
            );
          S.rows = L.slice(0, 5);
          S.total = L.length;
        } else {
          /** @type {{ open: boolean, limit: number, offset: number, sort: string, dir: string, q?: string, client?: string }} */
          const b = { open: true, limit: 5, offset: 0, sort: "received", dir: "desc" };
          if (S.q) b.q = S.q;
          if (S.client) b.client = S.client;
          const a = await copy("requests", b);
          if (tok !== S.tok) return;
          S.rows = a && Array.isArray(a.requests) ? a.requests.map(line) : [];
          S.total = a ? Number(a.total) || S.rows.length : 0;
          if (!S.q && !S.client && a)
            must(el, "[data-ep-sub]", HTMLElement).textContent =
              `${S.total} open request${S.total === 1 ? "" : "s"}, copied from the CRM`;
        }
        if (!S.rows.some(r => r.id === S.pick)) S.pick = S.rows[0] ? S.rows[0].id : null;
        draw();
      };
      /* the clients of the open requests, for "All clients" */
      copy("requests", { open: true, limit: 200, offset: 0, sort: "received", dir: "desc" }).then(a => {
        if (!a || !Array.isArray(a.requests) || OPEN === null || OPEN.el !== el) return;
        S.all = a.requests.map(line);
        const cs = [...new Map((S.all ?? []).filter(r => r.cid).map(r => [r.cid, r.c])).entries()].sort((x, y) =>
            x[1].localeCompare(y[1])
          ),
          sel = must(el, "[data-ep-client]", HTMLSelectElement);
        sel.insertAdjacentHTML(
          "beforeend",
          cs.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join("")
        );
      });
      /** @type {ReturnType<typeof setTimeout> | null} */
      let t = null;
      const qi = must(el, "[data-ep-q]", HTMLInputElement);
      qi.addEventListener("input", () => {
        const v = qi.value.trim();
        if (v === S.q) return;
        S.q = v;
        if (t) clearTimeout(t);
        t = setTimeout(ask, 120);
      });
      qi.addEventListener("keydown", e => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          const r = one(el, ".e29-rq");
          if (r) r.focus();
        }
        if (e.key === "Enter" && S.pick) {
          e.preventDefault();
          go();
        }
      });
      const clientSel = must(el, "[data-ep-client]", HTMLSelectElement);
      clientSel.addEventListener("change", () => {
        S.client = clientSel.value;
        must(el, "[data-ep-cname]", HTMLElement).textContent = clientSel.selectedOptions[0]
          ? clientSel.selectedOptions[0].textContent
          : "All clients";
        ask();
      });
      const mineBtn = must(el, "[data-ep-mine]", HTMLElement);
      mineBtn.addEventListener("click", () => {
        S.mine = !S.mine;
        mineBtn.setAttribute("aria-pressed", String(S.mine));
        mineBtn.classList.toggle("on", S.mine);
        ask();
      });
      const pick = (/** @type {string | undefined} */ id) => {
        S.pick = id;
        qsa(el, ".e29-rq").forEach(r => {
          const on = r.dataset.epRow === id;
          r.classList.toggle("on", on);
          r.setAttribute("aria-checked", String(on));
          r.tabIndex = on ? 0 : -1;
        });
        goOn(el, true);
      };
      must(el, "[data-ep-rows]", HTMLElement).addEventListener("click", e => {
        const r = near(e, "[data-ep-row]");
        if (r) pick(r.dataset.epRow);
      });
      must(el, "[data-ep-rows]", HTMLElement).addEventListener("dblclick", e => {
        const r = near(e, "[data-ep-row]");
        if (r) {
          pick(r.dataset.epRow);
          go();
        }
      });
      must(el, "[data-ep-rows]", HTMLElement).addEventListener("keydown", e => {
        const rs = [...qsa(el, ".e29-rq")],
          i = rs.findIndex(x => x === document.activeElement);
        if (i < 0) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const n = rs[Math.max(0, Math.min(rs.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
          pick(n.dataset.epRow);
          n.focus();
        }
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          pick(rs[i].dataset.epRow);
          if (e.key === "Enter") go();
        }
      });
      const go = () => {
        const r = S.rows.find(x => x.id === S.pick);
        if (!r) return;
        close();
        shared.O01NNPICK = { id: r.id, t: r.t, c: r.c, d: r.d ? "Received " + r.d : "", place: r.place ?? undefined };
        K().go("o01-newneed");
      };
      must(el, "[data-ep-go]", HTMLButtonElement).addEventListener("click", go);
      qi.focus();
      ask();
    }

    /* ---------------- From a job description ---------------- */
    const MAXB = 20 * 1024 * 1024,
      KINDS = /\.(pdf|docx?|pptx?)$/i,
      TEXTS = /\.(txt|md|text)$/i;
    function jd(/** @type {HTMLElement | null} */ from) {
      const el = open("jd", from, {
        w: 620,
        icon: "file-text",
        title: "Start from a job description",
        sub: `Paste the text or drop the file. ${APPBRAND.name} reads it and writes the search.`,
        foot: "Nothing is searched yet: you check the search first.",
        go: "Read it",
        goIc: "sparkles",
        body: `<div class="e29-fld"><label class="e29-lab" for="e29-cl">Client</label><div class="e29-combo"><label class="e29-in">${ic("building-2")}<input id="e29-cl" data-ep-cl placeholder="Find the client in the CRM" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="e29-cll">${ic("chevron-down")}</label><div class="e29-list2" id="e29-cll" role="listbox" data-ep-cll hidden></div></div></div>
        <div class="e29-fld"><label class="e29-lab" for="e29-ta">Job description</label><textarea id="e29-ta" class="e29-ta" data-ep-ta placeholder="Paste the job description here, in French, Dutch or English."></textarea></div>
        <div class="e29-drop" data-ep-drop>${ic("paperclip")}<span class="t"><b>Or drop a file here</b><small data-ep-fs>PDF, Word or PowerPoint, up to 20 MB</small></span><span class="sp"></span><button class="btn sm" data-ep-file>Choose a file</button><input type="file" data-ep-inp accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md" hidden></div>`
      });
      /** @type {{ client: string | null, text: string, file: { name: string, size: number, text: boolean } | null, list: { name: string, id: string, town: string }[], tok: number, i: number, ftext?: string }} */
      const S = { client: null, text: "", file: null, list: [], tok: 0, i: -1 };
      const ok = () => goOn(el, !!S.client && (!!S.text.trim() || !!S.file));
      const ci = must(el, "[data-ep-cl]", HTMLInputElement),
        lb = must(el, "[data-ep-cll]", HTMLElement);
      const show = (/** @type {boolean} */ on) => {
        lb.hidden = !on;
        ci.setAttribute("aria-expanded", String(on));
      };
      const drawL = () => {
        lb.innerHTML = S.list.length
          ? S.list
              .map(
                (c, i) =>
                  `<div class="e29-opt ${i === S.i ? "on" : ""}" role="option" id="e29-o${i}" aria-selected="${i === S.i}" data-ep-opt="${i}"><span class="e29-lg">${esc((c.name || "?")[0].toUpperCase())}</span><span class="t">${esc(c.name)}</span>${c.town ? `<small>${esc(c.town)}</small>` : ""}</div>`
              )
              .join("")
          : `<p class="e29-wait">${ic("search-x")}No client in the CRM matches.</p>`;
        if (K()) K().icons();
      };
      const find = async () => {
        const tok = ++S.tok,
          a = await copy("clients", { q: ci.value.trim(), limit: 8, offset: 0 });
        if (tok !== S.tok) return;
        S.list =
          a && Array.isArray(a.clients)
            ? a.clients.map((/** @type {{ name: string, id: string, town: string | null }} */ c) => ({
                name: c.name,
                id: c.id,
                town: c.town || ""
              }))
            : [];
        S.i = S.list.length ? 0 : -1;
        drawL();
        show(true);
      };
      const choose = (/** @type {number} */ i) => {
        const c = S.list[i];
        if (!c) return;
        S.client = c.name;
        ci.value = c.name;
        show(false);
        ok();
      };
      /** @type {ReturnType<typeof setTimeout> | null} */
      let t = null;
      ci.addEventListener("input", () => {
        S.client = null;
        ok();
        if (t) clearTimeout(t);
        t = setTimeout(find, 120);
      });
      ci.addEventListener("click", () => {
        if (lb.hidden) find();
      });
      ci.addEventListener("keydown", e => {
        if (lb.hidden) {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            find();
          }
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          S.i = Math.max(0, Math.min(S.list.length - 1, S.i + (e.key === "ArrowDown" ? 1 : -1)));
          drawL();
          ci.setAttribute("aria-activedescendant", "e29-o" + S.i);
        }
        if (e.key === "Enter") {
          e.preventDefault();
          choose(S.i);
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          show(false);
        }
      });
      lb.addEventListener("mousedown", e => {
        const o = near(e, "[data-ep-opt]");
        if (o) {
          e.preventDefault();
          choose(Number(o.dataset.epOpt));
        }
      });
      ci.addEventListener("blur", () => setTimeout(() => show(false), 120));
      const ta = must(el, "[data-ep-ta]", HTMLTextAreaElement);
      ta.addEventListener("input", () => {
        S.text = ta.value;
        ok();
      });
      const fs = must(el, "[data-ep-fs]", HTMLElement),
        drop = must(el, "[data-ep-drop]", HTMLElement),
        inp = must(el, "[data-ep-inp]", HTMLInputElement);
      const take = (/** @type {File | null | undefined} */ f) => {
        if (!f) return;
        if (!KINDS.test(f.name) && !TEXTS.test(f.name)) {
          S.file = null;
          fs.textContent = `${f.name}: not a PDF, Word or PowerPoint file.`;
          drop.classList.add("bad");
          return ok();
        }
        if (f.size > MAXB) {
          S.file = null;
          fs.textContent = `${f.name} is ${(f.size / 1048576).toFixed(1)} MB: the limit is 20 MB.`;
          drop.classList.add("bad");
          return ok();
        }
        drop.classList.remove("bad");
        S.file = { name: f.name, size: f.size, text: false };
        fs.textContent = `${f.name} · ${(f.size / 1048576).toFixed(1)} MB`;
        drop.classList.add("on");
        if (TEXTS.test(f.name))
          f.text()
            .then(x => {
              if (S.file && S.file.name === f.name) {
                S.file.text = true;
                S.ftext = x.slice(0, 20000);
              }
            })
            .catch(() => {
              /* kept as a file */
            });
        ok();
      };
      must(el, "[data-ep-file]", HTMLElement).addEventListener("click", () => inp.click());
      inp.addEventListener("change", () => take(inp.files && inp.files[0]));
      drop.addEventListener("dragover", e => {
        e.preventDefault();
        drop.classList.add("over");
      });
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", e => {
        e.preventDefault();
        drop.classList.remove("over");
        take(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
      });
      must(el, "[data-ep-go]", HTMLButtonElement).addEventListener("click", () => {
        if (!S.client || !(S.text.trim() || S.file)) return;
        const text = S.text.trim() || (S.file && S.file.text ? S.ftext || "" : "");
        close();
        shared.O01NNPICK = {
          from: "jd",
          client: S.client,
          jd: text,
          file: S.file ? { name: S.file.name, text: !!S.file.text } : null
        };
        K().go("o01-newneed");
        setTimeout(() => {
          if (document.body.dataset.cur === "o01-newneed" && K().state() !== "jd") K().setState("jd");
        }, 0);
      });
      ci.focus();
    }

    /* ---------------- New sequence ---------------- */
    function seq(/** @type {HTMLElement | null} */ from, /** @type {string | null} */ pick) {
      const R = O01SEQNEW ? O01SEQNEW.ready() : [],
        cards = [...R, { id: "blank", name: "Blank", line: "Write every step yourself" }],
        first = pick && cards.some(c => c.id === pick) ? pick : (cards[0] || {}).id;
      const el = open("seq", from, {
        w: 600,
        icon: "workflow",
        title: "New sequence",
        sub: "A sequence prepares your messages. Nothing is sent before you say so.",
        foot: "You can change every step afterwards.",
        go: "Create the sequence",
        goIc: "check",
        body: `<div class="e29-fld"><label class="e29-lab" for="e29-sn">Name</label><label class="e29-in"><input id="e29-sn" data-ep-name autocomplete="off" placeholder="Name the sequence"></label></div>
        <div class="e29-fld"><span class="e29-lab" id="e29-sf">Start from</span><div class="e29-cards" role="radiogroup" aria-labelledby="e29-sf">${cards.map(c => `<button class="e29-card ${c.id === first ? "on" : ""}" role="radio" aria-checked="${c.id === first}" data-ep-tpl="${esc(c.id)}"><b>${esc(c.name)}</b><small>${esc(c.line)}</small></button>`).join("")}</div></div>`
      });
      /** @type {{ pick: string | null | undefined, named: boolean }} */
      const S = { pick: first, named: false },
        ni = must(el, "[data-ep-name]", HTMLInputElement);
      const nameOf = (/** @type {string | null | undefined} */ id) => {
        const c = cards.find(x => x.id === id);
        return c && c.id !== "blank" ? c.name : "";
      };
      const ok = () => goOn(el, !!S.pick && !!ni.value.trim());
      ni.value = nameOf(S.pick);
      ni.addEventListener("input", () => {
        S.named = true;
        ok();
      });
      must(el, ".e29-cards", HTMLElement).addEventListener("click", e => {
        const b = near(e, "[data-ep-tpl]");
        if (!b) return;
        S.pick = b.dataset.epTpl;
        qsa(el, "[data-ep-tpl]").forEach(x => {
          const on = x === b;
          x.classList.toggle("on", on);
          x.setAttribute("aria-checked", String(on));
        });
        if (!S.named) ni.value = nameOf(S.pick) || "";
        ok();
      });
      must(el, "[data-ep-go]", HTMLButtonElement).addEventListener("click", () => {
        const name = ni.value.trim();
        if (!S.pick || !name || !O01SEQNEW) return;
        close();
        O01SEQNEW.create(K(), S.pick, name);
      });
      ni.addEventListener("keydown", e => {
        if (e.key === "Enter" && ni.value.trim()) {
          e.preventDefault();
          must(el, "[data-ep-go]", HTMLButtonElement).click();
        }
      });
      ni.focus();
      ni.select();
      ok();
    }

    /* the buttons that open them (capture phase: before the screens' own handlers) */
    document.addEventListener(
      "click",
      e => {
        const b = near(e, "[data-e29-crm],[data-e29-all],[data-e29-dcrm]"),
          j = near(e, "[data-e29-jd]");
        const s =
          near(e, "[data-sq-new]") && document.querySelector('#view [data-e29-empty="sequences"]')
            ? near(e, "[data-sq-new]")
            : null;
        if (!b && !j && !s) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (b) crm(b);
        else if (j) jd(j);
        else if (s) seq(s, s.dataset.sqPick || null);
      },
      true
    );
    O01EP = { crm, jd, seq, close, open: () => OPEN && OPEN.el };
  })();
}
