/*
   The kit draws its own menu. This file replaces the items after the kit has started. It changes no kit file.
   An item whose screen is not drawn yet answers "soon". */
/** @import { Need, Screen } from "../../../src/screen-types.ts" */
/** @typedef {{ n: Need, key: string, rv: number, rp: number, so: boolean, w: number, dot: string }} SbNeed A need as the side bar lists it. */
/** @typedef {{ name: string, needs: SbNeed[], w: number }} SbClient A client of the side bar with its needs. */
/** @typedef {{ open: string[] | null, scroll: number }} SbKept What the side bar keeps for the person. */
import { AppStore } from "./store.js";
import { APPBRAND, APPWORDS } from "./words.js";
import { APPMARK } from "../_kit/brand.js";
import { O01LOGO, O01ME } from "./data.js";
import { O01NEED, O01NEEDCLOSE } from "./screen-need.js";
import { O01SRNEXT } from "./screen-searches.js";
import { O01INBOX } from "./screen-inbox.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { must, near, one, qsa } from "./dom.js";

/** the nearest ancestor of an element (or itself) that matches, when it is an HTML element */
const closestHtml = (/** @type {Element} */ el, /** @type {string} */ sel) => {
  const t = el.closest(sel);
  return t instanceof HTMLElement ? t : null;
};

/** @type {{ keepCollapsed(on: boolean): void } | undefined} */
export let APPSIDEBAR,
  /** @type {boolean} */ O01AUTOTIP,
  /** @type {{ drawMs: number | null; lastDrawMs: number | null; sig: string; refresh?: () => void; sync?: () => void; openClient?: (name: string) => void; st?: ReturnType<typeof setTimeout> }} */ O01SIDEBAR;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const K = APP,
      nav = one(document, ".side .nav");
    if (!K || !nav || !shared.O01) return;
    const X = shared.O01(K),
      n = X.open,
      /** @type {{ [id: string]: Screen }} */
      SC = shared.SCREENS || {};
    const to = (/** @type {string} */ go) => (SC[go] ? `data-go="${go}"` : `data-act="soon"`);
    const it = (/** @type {[string, string, string, (string | number)?, string?]} */ [go, label, icon, cnt, cls]) =>
      `<a class="ni ${cls || ""}" ${to(go)} data-tip-r="${label}">${K.ic(icon)}<span class="t">${label}</span>${cnt ? `<span class="cnt">${cnt}</span>` : ""}</a>`;
    const grp = (
      /** @type {string} */ g,
      /** @type {[string, string, string, (string | number)?, string?][]} */ items
    ) => `${g ? `<div class="glabel">${g}</div>` : ""}${items.map(it).join("")}`;
    nav.innerHTML =
      grp("", [
        ["o01-home", "Home", "house"],
        ["o01-dash", "Dashboard", "layout-dashboard"]
      ]) +
      grp("Sourcing", [
        ["o01-needs", "Needs", "briefcase", X.count(X.needs)],
        ["o01-people", "People", "users"]
      ]) +
      grp("Outreach", [
        ["o01-sequences", "Sequences", "workflow"],
        [
          "o01-inbox",
          "Inbox",
          "inbox",
          (() => {
            const own = X.real ? 0 : K.H.inbox_waiting || K.H.replies_waiting;
            if (!(O01INBOX && typeof O01INBOX.waiting === "function")) return own;
            try {
              const v = +O01INBOX.waiting(K);
              return Number.isFinite(v) ? v : own;
            } catch (e) {
              return own;
            }
          })()
        ]
      ]) +
      `<div class="o01cl" id="o01cl"></div><a class="ni o01clm" data-sb-mini data-tip-r="Clients"></a>` +
      grp("Setup", [
        ["o01-connections", "Connections", "plug"],
        ["o01-team", "Team", "users-round"]
      ]);
    const cur = (SC[String(document.body.dataset.cur)] || {}).nav;
    qsa(nav, ".ni[data-go]").forEach(a => a.classList.toggle("on", a.dataset.go === cur));
    K.icons();
    /* A link can name the state its screen opens in (data-arg="state=manual"). The kit opens a new screen on its first state,
     so this file sets the named state right after the kit has moved. It changes no kit file. */
    document.addEventListener("click", e => {
      const el = near(e, "[data-go][data-arg]");
      if (!el) return;
      const want = new URLSearchParams(el.dataset.arg).get("state"),
        s = SC[String(el.dataset.go)];
      if (!want || !s || !(s.states || []).some(x => x[0] === want)) return;
      setTimeout(() => {
        if (document.body.dataset.cur === el.dataset.go && K.state() !== want) K.setState(want);
      }, 0);
    });
    /* The kit keeps Escape for its own layers. A screen of this version closes its own layer through esc(K), before the kit sees the key. */
    document.addEventListener(
      "keydown",
      e => {
        if (
          e.key !== "Escape" ||
          (e.target instanceof Element && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) ||
          one(document, "#cmd.open,#help.open,#pop.on,#peek.open")
        )
          return;
        const id = (((one(document, "#view .scr") || {}).className || "").match(/v-(\S+)/) || [])[1],
          s = SC[id];
        if (s && s.esc && s.esc(K) === true) {
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      },
      true
    );
    /* A text cut with an ellipsis shows its full wording on hover. The title is set when the pointer reaches the text, so no screen has to carry it.
     Skipped when the text already has a tip of its own. A check can switch it off with O01AUTOTIP = false. */
    O01AUTOTIP = true;
    document.addEventListener(
      "mouseover",
      e => {
        if (O01AUTOTIP === false) return;
        let el = e.target instanceof Element ? e.target : null;
        for (let i = 0; el && i < 4; i++, el = el.parentElement) {
          if ((el instanceof HTMLElement && el.title) || el.hasAttribute("data-tip")) return;
          const cs = getComputedStyle(el);
          if (cs.textOverflow !== "ellipsis" && !(cs.overflowX === "hidden" && cs.whiteSpace === "nowrap")) continue;
          if (el.scrollWidth > el.clientWidth + 1 && el instanceof HTMLElement) {
            el.title = (el.textContent ?? "").trim().replace(/\s+/g, " ");
            el.dataset.autotip = "1";
          }
          return;
        }
      },
      true
    );
  })();

  /*
   One line per client of the person, by name. A client folds on its needs; the open need shows four lines of information (To review, Replies waiting, People, Next run).
   Clients and needs come from what the app already holds: X.needs (each with its client), plus the optional list X.clients for a client that has no need yet.
   What waits per need: the people to review (n.new), the replies waiting (the Inbox's own count, by need), a closing date within 3 days.
   Kept for the person: the open clients and the scroll place (X.ui in real mode; the visit's session storage in sample mode).
   O01SIDEBAR.refresh() draws the group again from X.needs; .sync() patches it after a click; .drawMs, .lastDrawMs are the draw times in milliseconds. */
  (function () {
    const K = APP,
      nav = one(document, ".side .nav"),
      host = document.getElementById("o01cl"),
      mini = one(document, ".o01clm");
    if (!K || !nav || !host || !mini || !shared.O01) return;
    O01SIDEBAR = { drawMs: null, lastDrawMs: null, sig: "" };
    const X = shared.O01(K),
      esc = K.esc,
      SB = O01SIDEBAR;
    /** @param {string} [c] */
    const svg = (/** @type {string} */ p, c) =>
      `<svg class="${c || ""}" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    const /** @type {{ [key: string]: string }} */ IC = {
        chv: svg('<path d="m9 18 6-6-6-6"/>', "chv"),
        plus: svg('<path d="M5 12h14M12 5v14"/>'),
        bld: svg(
          '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4M10 10h4M10 14h4M10 18h4"/>',
          "ic"
        ),
        review: svg(
          '<path d="m16 11 2 2 4-4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>'
        ),
        replies: svg('<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>'),
        people: svg(
          '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
        ),
        run: svg('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>')
      };
    /* ---- kept for the person ---- */
    const keep = {
      get() {
        try {
          if (X.real) return X.ui.sbOpen ? { open: X.ui.sbOpen, scroll: X.ui.sbScroll || 0 } : null;
          const j = sessionStorage.getItem("app.sidebar");
          return j ? JSON.parse(j) : null;
        } catch (e) {
          return null;
        }
      },
      put(/** @type {SbKept} */ s) {
        try {
          if (X.real) {
            X.ui.sbOpen = s.open;
            X.ui.sbScroll = s.scroll;
            X.save("ui");
          } else sessionStorage.setItem("app.sidebar", JSON.stringify(s));
        } catch (e) {
          /* storage may be blocked: the bar then forgets at reload */
        }
      }
    };
    /** @type {SbKept} */
    const S = keep.get() || { open: null, scroll: 0 };
    /** @type {string | null} */
    let lastOpen = null;
    /** @type {SbClient[]} */
    let M = [];
    const nkey = (/** @type {Need} */ n) => (O01NEED ? O01NEED.navigationKey(n) : String(n.i));
    /* ---- what waits ---- */
    const MON = {
      January: 0,
      February: 1,
      March: 2,
      April: 3,
      May: 4,
      June: 5,
      July: 6,
      August: 7,
      September: 8,
      October: 9,
      November: 10,
      December: 11
    };
    const closing = (/** @type {string} */ s) => {
      const d = O01NEED && O01NEED.days ? O01NEED.days(s) : null;
      return d != null && d >= 0 && d <= 3;
    }; /* the need page's own "today" */
    /** @returns {{ c?: { [id: string]: { need?: number | null } } } | null} */
    const noInbox = () => null;
    const repliesByNeed = () => {
      /** @type {{ [need: number]: number }} */
      const o = {};
      try {
        const /** @type {string[]} */ ids = O01INBOX ? O01INBOX.waitingIds(K) : [],
          D = ids.length && AppStore ? AppStore.get("x.inbox", noInbox, 1) : null;
        if (D && D.c)
          ids.forEach(id => {
            const c = D.c?.[id];
            if (c && c.need != null) o[c.need] = (o[c.need] || 0) + 1;
          });
      } catch (e) {
        /* no inbox yet: nothing waits there */
      }
      return o;
    };
    const NN = O01NEED;
    /* Clients stand most recent need first (a need made later stands later in X.needs). Sample needs a store kept are
     hidden by O01X itself (data.js, hideList). */
    /* need-close r1 (C7, C10): the side bar lists the open needs only; a closed need is under Closed on the Needs page */
    const openNeed = (/** @type {Need} */ n) => X.needOpen(n);
    const openCount = () => (X.needs || []).filter((n, i) => openNeed(n) && !X.isHidden(X.needs, i)).length;
    const model = () => {
      const rm = repliesByNeed(),
        /** @type {Map<string, Need[]>} */
        by = new Map(),
        /** @type {Map<string, number>} */
        last = new Map();
      (X.needs || []).forEach((n, ix) => {
        if (!openNeed(n)) return;
        last.set(String(n.client || "").trim() || "No client", ix);
      });
      (X.needs || []).filter(openNeed).forEach(n => {
        const c = String(n.client || "").trim() || "No client";
        if (!by.has(c)) by.set(c, []);
        by.get(c)?.push(n);
      });
      (Array.isArray(X.clients) ? X.clients : []).forEach(c => {
        if (c && !by.has(c)) by.set(c, []);
      });
      return [...by.keys()]
        .sort(
          X.real
            ? (a, b) => (last.get(b) ?? -1) - (last.get(a) ?? -1) || a.localeCompare(b)
            : (a, b) => a.localeCompare(b)
        )
        .map(name => {
          const needs = (by.get(name) ?? []).map(n => {
            const rv = NN && NN.review ? NN.review(n) : Number(n.new) || 0,
              rp = rm[n.i] || 0,
              so = closing(n.closes),
              live = X.needOpen(n) && !/^(paused|filled|archived)/.test(String(n.state || ""));
            return {
              n,
              key: nkey(n),
              rv,
              rp,
              so,
              w: rv + rp || (so ? 1 : 0),
              dot: rv + rp ? "b" : so ? "w" : live ? "g" : "q"
            };
          });
          return { name, needs, w: needs.reduce((a, x) => a + x.w, 0) };
        });
    };
    /* the next run of the searches of need n, as the Searches screen writes it in its tile "Next run" (screen-searches.js O01SRNEXT) */
    const run = (/** @type {Need} */ n) => (O01SRNEXT ? O01SRNEXT(X, n) : "None");
    /* ---- drawing ---- */
    const tag = (/** @type {string | number} */ v, /** @type {string} */ k) =>
      v ? `<span class="sbt ${k}">${v}</span>` : "";
    const cTag = (/** @type {SbClient} */ c) => (c.w ? tag(c.w, "b") : c.needs.length ? tag(c.needs.length, "q") : "");
    /** @param {string} [cls] @param {string} [arg] */
    const kline = (
      /** @type {string} */ id,
      /** @type {string} */ go,
      /** @type {string} */ ic,
      /** @type {string} */ label,
      /** @type {string | number} */ v,
      cls,
      arg
    ) =>
      `<a class="o01cl-k" data-sb-k="${id}" ${arg ? `data-sb-go="${go}" data-sb-arg="${arg}"` : `data-go="${go}"`}>${IC[ic]} ${label} <b class="${cls || ""}">${v}</b></a>`;
    const info = (/** @type {SbNeed} */ e) =>
      `<div class="o01cl-i">${kline("review", "o01-need", "review", "To review", e.rv, e.rv ? "b" : "", "filter=review&tab=people")}${kline("replies", "o01-inbox", "replies", "Replies waiting", e.rp, e.rp ? "b" : "")}${kline("people", "o01-need", "people", "People", O01NEED ? O01NEED.count(e.n) : 0, "", "tab=people")}${kline("run", "o01-searches", "run", "Next run", esc(run(e.n)))}</div>`;
    /* need-close r1 (C4): the three dots of a need's line, shown on hover and on keyboard focus; the menu is the Needs page's own (screen-need.js O01NEEDCLOSE) */
    const sbDots = (/** @type {SbNeed} */ e) =>
      O01NEEDCLOSE
        ? `<button type="button" class="o01cl-dots" data-sb-dots aria-haspopup="menu" aria-expanded="false" aria-label="Actions on ${esc(e.n.need)}">${svg('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>')}</button>`
        : "";
    const nline = (/** @type {SbNeed} */ e, /** @type {boolean} */ on) =>
      `<div class="o01cl-n ${on ? "on" : ""}" role="link" tabindex="0" data-sb-n="${esc(e.key)}"><span class="o01cl-d ${e.dot}"></span><span class="t" data-tip="${esc(e.n.need)}">${esc(e.n.need)}</span>${on ? "" : tag(e.w, "b")}${sbDots(e)}</div>`;
    const openNeedOf = () => X.open && M.flatMap(c => c.needs).find(e => e.n === X.open);
    const ctxEmpty = () => `<div class="o01cl-e"><b>No need yet</b><a data-sb-new>New need for this client</a></div>`;
    /* the count beside "Needs" follows the needs (a tester saw 5 beside a list of 6 after a need was made): it was drawn once, at start */
    const needsBadge = () => {
      const a = one(document, '.side .nav .ni[data-go="o01-needs"]');
      if (!a) return;
      let c = one(a, ".cnt");
      const v = openCount();
      if (!v) {
        if (c) c.remove();
        return;
      }
      if (!c) {
        c = document.createElement("span");
        c.className = "cnt";
        a.appendChild(c);
      }
      if (c.textContent !== String(v)) c.textContent = String(v);
    };
    /* REAL: the person chip at the foot reads the app's own sign-in answer (O01ME: the name read from the email, or CRM's team read),
     "Signed-in person" when the name is unknown; never a name of the sample data */
    const meChip = () => {
      const M0 = O01ME || {},
        nm = String(M0.name || "").trim() || "Signed-in person",
        sub = M0.team
          ? `${M0.role || APPWORDS.role("recruiter")} · ${M0.team}${/\bteam$/i.test(M0.team) ? "" : " team"}`
          : M0.role
            ? `${M0.role} · No team yet`
            : "No team yet";
      qsa(document, ".side [data-me-name]").forEach(e => {
        if (e.textContent !== nm) e.textContent = nm;
      });
      qsa(document, ".side [data-me-ini]").forEach(e => {
        const i = nm[0].toUpperCase();
        if (e.textContent !== i) e.textContent = i;
      });
      qsa(document, ".side [data-me-sub]").forEach(e => {
        if (e.textContent !== sub) {
          e.textContent = sub;
          e.title = sub;
        }
      });
      qsa(document, ".side [data-me-menu]").forEach(e => e.setAttribute("aria-label", "Account of " + nm));
    };
    if (X.real) window.addEventListener("app:team", meChip);
    /* The chip's events: the account menu above the person chip (kit: me() draws the button, popUp() places the menu). A quiet head (the
     name, the session's e-mail), a hairline, one item "Sign out". Sign out: the store's pending saves first (its own flush, at most
     5 s), then POST /api/auth/sign-out; on success the app's first page, whose gate shows Welcome. */
    (function accountMenu() {
      const pop = () => document.getElementById("pop"),
        chip = () => one(document, ".side [data-me-menu]");
      const popEl = () => must(document, "#pop", HTMLElement);
      const open = () => !!(pop()?.classList.contains("on") && pop()?.dataset.k === "me");
      const nameOf = () => {
        const b = one(document, ".side [data-me-name]");
        return (b && b.textContent.trim()) || "Signed-in person";
      };
      const mailOf = () => {
        const m = AppStore && AppStore.me && AppStore.me();
        return (m && m.email) || "";
      };
      let busy = false;
      const head = () =>
        `<div class="me-mh" role="presentation"><b>${K.esc(nameOf())}</b><small title="${K.esc(mailOf())}">${K.esc(mailOf())}</small></div><hr role="separator">`;
      const items = () => [...qsa(popEl(), "[role=menuitem]")];
      function show(/** @type {boolean} */ focusFirst) {
        const c = chip();
        if (!c) return;
        K.popUp(
          c,
          `<div class="me-menu" role="menu" aria-label="Account">${head()}<button type="button" class="po" role="menuitem" data-me-out>${K.ic("log-out")}<span>Sign out</span></button></div>`,
          "me"
        );
        c.setAttribute("aria-expanded", "true");
        if (focusFirst !== false) {
          const f = items()[0];
          if (f) f.focus();
        }
      }
      function hide(/** @type {boolean} */ back) {
        if (busy) return;
        pop()?.classList.remove("on");
        const c = chip();
        if (c) {
          c.setAttribute("aria-expanded", "false");
          if (back) c.focus();
        }
      }
      function notSaved() {
        const m = must(popEl(), ".me-menu", HTMLElement);
        busy = false;
        m.innerHTML = `${head()}<div class="ns" role="alert">A change is not saved yet.</div><div class="two"><button type="button" class="btn sm pri" role="menuitem" data-me-stay>Stay</button><button type="button" class="btn sm" role="menuitem" data-me-anyway>Sign out anyway</button></div>`;
        const ch = chip();
        if (ch) K.popUpAt(ch); /* the menu grows upward: its bottom edge stays 6 px above the chip */
        must(m, "[data-me-stay]", HTMLElement).focus();
      }
      async function signOut(/** @type {boolean} */ force) {
        if (busy) return;
        busy = true;
        const m = must(popEl(), ".me-menu", HTMLElement);
        m.innerHTML = `${head()}<div class="po" role="menuitem" aria-disabled="true" aria-busy="true" tabindex="-1" data-me-going>${K.ic("loader-circle", "spin")}<span>Signing out</span></div>`;
        K.icons();
        const ch = chip();
        if (ch) K.popUpAt(ch);
        must(m, "[data-me-going]", HTMLElement).focus();
        if (!force && AppStore && typeof AppStore.flush === "function") {
          const saved = await Promise.race([
            AppStore.flush().then(
              () => true,
              () => false
            ),
            new Promise(r => setTimeout(() => r(false), 5000))
          ]);
          if (!saved) return notSaved();
        }
        let ok = false;
        try {
          const r = await fetch("/api/auth/sign-out", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: "{}"
          });
          ok = r.ok;
        } catch (e) {
          ok = false;
        }
        if (ok) {
          if (AppStore && typeof AppStore.clearOutbox === "function") AppStore.clearOutbox();
          location.replace("/app/ui/index.html");
          return;
        } /* the person's outbox entries leave with the person */
        busy = false;
        hide(true);
        K.toast("Sign-out did not work. Try again.");
      }
      document.addEventListener(
        "click",
        e => {
          const t = e.target instanceof Element ? e.target : null;
          if (!t) return;
          if (t.closest("[data-me-menu]")) {
            e.stopPropagation();
            if (busy) return;
            return open() ? hide(false) : show(e.detail === 0);
          }
          if (!open()) return;
          if (!t.closest("#pop"))
            return hide(false); /* a click outside: the kit closes the menu too; the chip says so */
          if (t.closest("[data-me-out]")) {
            e.stopPropagation();
            return signOut(false);
          }
          if (t.closest("[data-me-anyway]")) {
            e.stopPropagation();
            busy = false;
            return signOut(true);
          }
          if (t.closest("[data-me-stay]")) {
            e.stopPropagation();
            return hide(true);
          }
        },
        true
      );
      document.addEventListener(
        "keydown",
        e => {
          if (!open()) return;
          const its = items(),
            i = its.findIndex(x => x === document.activeElement);
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopImmediatePropagation();
            return hide(true);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!its.length) return;
            const n = e.key === "ArrowDown" ? (i + 1) % its.length : (i - 1 + its.length) % its.length;
            its[n].focus();
            return;
          }
          if (popEl().contains(document.activeElement) && e.key.length === 1)
            e.stopImmediatePropagation(); /* no kit shortcut while the menu has the focus */
        },
        true
      );
      document.addEventListener(
        "focusout",
        e => {
          if (!open() || busy) return;
          const to = e.relatedTarget;
          if (to instanceof Node && (popEl().contains(to) || chip()?.contains(to))) return;
          if (to) hide(false);
        },
        true
      );
    })();
    const drawGroup = () => {
      const t0 = performance.now();
      needsBadge();
      M = model();
      const open = new Set(S.open || []),
        on = openNeedOf();
      if (S.open == null) {
        const c = on && M.find(c => c.needs.includes(on));
        if (c) open.add(c.name);
      }
      SB.sig = M.map(c => c.name + "|" + c.needs.map(e => e.key + ":" + e.n.need).join(",")).join(";");
      lastOpen = X.open ? nkey(X.open) : null;
      const total = M.reduce((a, c) => a + c.w, 0),
        bo = X.crm && X.crm.available && X.count(X.crm);
      if (X.real && !M.length) {
        host.innerHTML = `<div class="glabel">Clients</div><div class="e29-nocl" data-sb-noclient>A client appears here with its first need.</div>`;
        meChip();
        mini.innerHTML = `${IC.bld}<span class="t">Clients</span>`;
        SB.lastDrawMs = Math.round((performance.now() - t0) * 10) / 10;
        if (SB.drawMs == null) SB.drawMs = SB.lastDrawMs;
        return;
      }
      host.innerHTML =
        `<div class="o01cl-h"><b>Clients</b><span class="n">${M.length}</span><span class="sp"></span><button class="ib sm" data-sb-new data-tip="New need" aria-label="New need">${IC.plus}</button></div>` +
        (M.length
          ? `<div class="o01cl-scr">${M.map(
              c =>
                `<div class="o01cl-c" data-exp="${open.has(c.name)}" data-sb-c="${esc(c.name)}"><button type="button" class="o01cl-tg" data-sb-tg aria-expanded="${open.has(c.name)}" aria-label="Needs of ${esc(c.name)}">${IC.chv}</button><span class="o01cl-lk" tabindex="0" ${c.name === "No client" ? `role="button" aria-expanded="${open.has(c.name)}"` : 'role="link" data-sb-open'}>${X.real && c.name !== "No client" ? O01LOGO(K, { client: c.name, tone: "ink" }, "xs") : ""}<span class="nm">${esc(c.name)}</span></span><button type="button" class="add" data-sb-add data-tip="New need for this client" aria-label="New need for this client">${IC.plus}</button>${cTag(c)}</div>` +
                `<div class="o01cl-b" data-sb-b="${esc(c.name)}"><div class="in">${c.needs.length ? c.needs.map(e => nline(e, e === on) + (e === on ? info(e) : "")).join("") : ctxEmpty()}</div></div>`
            ).join("")}</div>`
          : X.real
            ? `<div class="o01cl-e none o01cl-r1e">No client yet. A client shows here with its first need.</div>`
            : `<div class="o01cl-e none"><b>No client yet.</b> A client appears here with its first need.<br><a data-sb-new>New need</a>${bo ? ` · <a data-sb-new>${X.count(X.crm)} open requests in the CRM</a>` : ""}</div>`);
      if (X.real) meChip();
      mini.innerHTML = `${IC.bld}<span class="t">Clients</span>${tag(total, "b")}`;
      const sc = one(host, ".o01cl-scr");
      if (sc) {
        sc.scrollTop = S.scroll || 0;
        fade(sc);
      }
      void host.offsetHeight;
      const ms = Math.round((performance.now() - t0) * 10) / 10;
      SB.lastDrawMs = ms;
      if (SB.drawMs == null) SB.drawMs = ms;
    };
    const fade = (/** @type {HTMLElement} */ sc) =>
      sc.classList.toggle(
        "more",
        sc.scrollHeight > sc.clientHeight + 2 && sc.scrollTop + sc.clientHeight < sc.scrollHeight - 2
      );
    /* after a click elsewhere: only what changed is touched (the marked need, its four lines, the numbers); the group is drawn again only when clients or needs changed */
    const sync = () => {
      const sig = model()
        .map(c => c.name + "|" + c.needs.map(e => e.key + ":" + e.n.need).join(","))
        .join(";");
      if (sig !== SB.sig) return drawGroup();
      M = model();
      const on = openNeedOf(),
        key = X.open ? nkey(X.open) : null;
      if (key !== lastOpen) {
        lastOpen = key;
        const c = on && M.find(c => c.needs.includes(on)),
          el = c && one(host, `.o01cl-c[data-sb-c="${CSS.escape(c.name)}"]`);
        if (el && el.dataset.exp !== "true") {
          setExp(el, true);
          remember();
        }
      }
      qsa(host, ".o01cl-c").forEach((el, i) => {
        const c = M[i],
          t = one(el, ".sbt"),
          h = cTag(c);
        if ((t ? t.outerHTML : "") !== h) {
          if (t) t.remove();
          if (h) el.insertAdjacentHTML("beforeend", h);
        }
      });
      qsa(host, ".o01cl-n").forEach(el => {
        const e = M.flatMap(c => c.needs).find(x => x.key === el.dataset.sbN);
        if (!e) return;
        const isOn = e === on,
          d = must(el, ".o01cl-d", HTMLElement),
          t = one(el, ".sbt");
        el.classList.toggle("on", isOn);
        if (d.className !== "o01cl-d " + e.dot) d.className = "o01cl-d " + e.dot;
        if (isOn && t) t.remove();
        else if (!isOn && (t ? t.textContent : "") !== (e.w ? String(e.w) : "")) {
          if (t) t.remove();
          if (e.w) el.insertAdjacentHTML("beforeend", tag(e.w, "b"));
        }
      });
      const blk = one(host, ".o01cl-i"),
        at = on && one(host, `.o01cl-n[data-sb-n="${CSS.escape(on.key)}"]`);
      if (!at) {
        if (blk) blk.remove();
      } else {
        const html = info(on);
        if (blk && blk.previousElementSibling === at) {
          if (blk.outerHTML !== html) blk.outerHTML = html;
        } else {
          if (blk) blk.remove();
          at.insertAdjacentHTML("afterend", html);
        }
      }
      const total = M.reduce((a, c) => a + c.w, 0);
      mini.innerHTML = `${IC.bld}<span class="t">Clients</span>${tag(total, "b")}`;
    };
    const setExp = (/** @type {HTMLElement} */ c, /** @type {boolean} */ on) => {
      c.dataset.exp = String(on);
      qsa(c, "[aria-expanded]").forEach(b => b.setAttribute("aria-expanded", String(on)));
    };
    const remember = () => {
      S.open = [...qsa(host, '.o01cl-c[data-exp="true"]')].flatMap(c => c.dataset.sbC ?? []);
      keep.put(S);
    };
    const toggle = (/** @type {HTMLElement} */ c) => {
      setExp(c, c.dataset.exp !== "true");
      remember();
    };
    const newNeed = (/** @type {string | null | undefined} */ client) => {
      shared.O01NNPICK = client === "No client" ? { pool: true } : client ? { client: String(client) } : null;
      K.go("o01-newneed");
    }; /* the flow opens with that client picked */
    SB.refresh = () => {
      S.open = S.open || null;
      drawGroup();
    };
    SB.sync = sync;
    SB.openClient = (/** @type {string} */ name) => {
      const c = one(host, `.o01cl-c[data-sb-c="${CSS.escape(name)}"]`);
      if (c && c.dataset.exp !== "true") toggle(c);
    };
    host.addEventListener("click", e => {
      const dt = near(e, "[data-sb-dots]");
      if (dt) {
        e.stopPropagation();
        const ln = closestHtml(dt, ".o01cl-n"),
          x = ln && M.flatMap(c => c.needs).find(v => v.key === ln.dataset.sbN);
        if (x && O01NEEDCLOSE) O01NEEDCLOSE.menu(dt, x.n);
        return;
      } /* need-close r1 (C4) */
      if (near(e, "[data-sb-new]")) {
        const b = near(e, ".o01cl-b");
        return newNeed(b ? b.dataset.sbB : null);
      }
      if (near(e, ".add")) {
        e.stopPropagation();
        return newNeed(near(e, ".o01cl-c")?.dataset.sbC);
      }
      const kk = near(e, ".o01cl-k[data-sb-arg]");
      if (kk) {
        let tb = null;
        try {
          tb = new URLSearchParams(kk.dataset.sbArg).get("tab");
        } catch (e) {
          tb = null;
        }
        K.go(kk.dataset.sbGo ?? "", null, kk.dataset.sbArg);
        /* the need page reads its tab from the address only on a need it was not showing: on the same need, the line's tab (People) is picked by its own tab button */
        if (tb)
          requestAnimationFrame(() => {
            const b = one(document, `.o01nt-tabs [data-s-tab="${CSS.escape(tb)}"]`);
            if (b && !b.classList.contains("on")) b.click();
          });
        return;
      } /* "To review": own link, so the first bar line that names the need page stays the plain one */
      if (near(e, '.o01cl-k[data-sb-k="replies"]') && X.open)
        shared.O01INBOXNEED = X.open.i; /* the Inbox opens filtered on this need (the kit then follows the link) */
      const group = near(e, ".o01cl-c");
      if (group && near(e, ".o01cl-lk")) {
        if (group.dataset.sbC === "No client") return toggle(group);
        return K.go("o01-client", null, "client=" + encodeURIComponent(String(group.dataset.sbC)));
      }
      if (near(e, ".o01cl-h b"))
        return K.go("o01-clients"); /* 6 Dec: the title of the group opens the list of all clients */
      const tg = near(e, ".o01cl-tg");
      if (tg) {
        const grp = closestHtml(tg, ".o01cl-c");
        if (grp) return toggle(grp);
      }
      if (near(e, ".o01cl-c"))
        return; /* the rest of the line (the count, the padding) does nothing: one action per target */
      const nd = near(e, ".o01cl-n");
      if (nd && O01NEED) O01NEED.open(nd.dataset.sbN ?? "");
    });
    host.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (near(e, "[data-sb-dots]")) return; /* need-close r1: the dots are a button */
      const t = near(e, ".o01cl-lk, .o01cl-n");
      if (!t || (e.key === " " && t.hasAttribute("data-sb-open"))) return;
      e.preventDefault();
      t.click();
    }); /* the arrow and the plus are buttons: Enter and Space are theirs */
    host.addEventListener(
      "scroll",
      e => {
        const sc = e.target;
        if (!(sc instanceof HTMLElement) || !sc.classList.contains("o01cl-scr")) return;
        S.scroll = sc.scrollTop;
        clearTimeout(SB.st);
        SB.st = setTimeout(() => keep.put(S), 250);
        fade(sc);
      },
      true
    );
    mini.addEventListener("click", () => {
      document.getElementById("app")?.classList.remove("collapsed");
      if (APPSIDEBAR) APPSIDEBAR.keepCollapsed(false);
    });
    /* the collapsed side bar is kept for the person (x.ui sbCollapsed; sample mode: the tab's session) and applied at start */
    APPSIDEBAR = {
      keepCollapsed(on) {
        try {
          if (X.real) {
            X.ui.sbCollapsed = !!on;
            X.save("ui");
            if (AppStore && typeof AppStore.flush === "function")
              AppStore.flush(); /* written at once, not after the store's pause: a reload right after keeps it */
          } else sessionStorage.setItem("app.sidebar.collapsed", on ? "1" : "0");
        } catch (e) {
          /* storage may be blocked: the bar then forgets at reload */
        }
      }
    };
    try {
      const was = X.real ? !!X.ui.sbCollapsed : sessionStorage.getItem("app.sidebar.collapsed") === "1";
      if (was) document.getElementById("app")?.classList.add("collapsed");
    } catch (e) {
      /* nothing kept */
    }
    ["click", "keyup"].forEach(ev =>
      document.addEventListener(ev, e => {
        if (near(e, ".o01cl-c, .o01cl-h")) return;
        setTimeout(sync, 0);
      })
    );
    drawGroup();
    /* ---- the search at the top: needs first, then clients, then people, then what can be run (Enter opens the first line) ---- */
    const cl = () => must(document, "#cl", HTMLElement),
      esx = (/** @type {string} */ s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const mark = (/** @type {string} */ t, /** @type {string} */ q) =>
      esc(t).replace(new RegExp("(" + esx(esc(q)) + ")", "ig"), "<mark>$1</mark>");
    const row = (
      /** @type {string} */ id,
      /** @type {string} */ t,
      /** @type {string} */ sub,
      /** @type {string} */ extra
    ) =>
      `<div class="co o01sx-r" data-sx="${esc(id)}"><span class="o01cl-d ${extra || ""}"></span><span class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ""}</span><span class="sp"></span></div>`;
    let sxI = 0;
    const sxOn = (/** @type {number} */ i) => {
      const rs = [...qsa(cl(), ".co")];
      sxI = Math.max(0, Math.min(rs.length - 1, i));
      rs.forEach((r, k) => r.classList.toggle("on", k === sxI));
      if (rs[sxI]) rs[sxI].scrollIntoView({ block: "nearest" });
    };
    document.addEventListener("input", e => {
      const t = e.target;
      if (!(t instanceof HTMLInputElement) || t.id !== "cmdq") return;
      const q = t.value.trim(),
        box = cl();
      if (!q) {
        delete box.dataset.sx;
        return;
      }
      M = model();
      const lq = q.toLowerCase(),
        has = (/** @type {string} */ s) => String(s).toLowerCase().includes(lq);
      const needs = M.flatMap(c => c.needs.map(x => ({ c, x }))).filter(({ c, x }) => has(x.n.need) || has(c.name)),
        cls = M.filter(c => c.name !== "No client" && has(c.name));
      const waitTxt = (/** @type {SbNeed} */ x) =>
        x.rv ? x.rv + " to review" : x.rp ? x.rp + " replies waiting" : x.so ? "closes soon" : "quiet";
      /** @type {{ People: Element[], Do: Element[], [group: string]: Element[] }} */
      const kit = { People: [], Do: [] };
      let g = "";
      [...box.children].forEach(n => {
        if (n.classList.contains("cg")) g = (n.textContent ?? "").trim();
        else if (kit[g]) kit[g].push(n);
      });
      const runs = cls.slice(0, 3).map(c => row("new:" + c.name, "New need for " + mark(c.name, q), "", "q"));
      box.innerHTML =
        (needs.length
          ? `<div class="cg o01sx-g">Needs</div>` +
            needs
              .slice(0, 6)
              .map(({ c, x }) => row("n:" + x.key, mark(x.n.need, q), mark(c.name, q) + " · " + waitTxt(x), x.dot))
              .join("")
          : "") +
        (cls.length
          ? `<div class="cg o01sx-g">Clients</div>` +
            cls
              .slice(0, 4)
              .map(c =>
                row(
                  "c:" + c.name,
                  mark(c.name, q),
                  c.needs.length + (c.needs.length === 1 ? " need" : " needs") + (c.w ? " · " + c.w + " waiting" : ""),
                  "q"
                )
              )
              .join("")
          : "");
      if (kit.People.length) {
        box.insertAdjacentHTML("beforeend", `<div class="cg o01sx-g">People</div>`);
        kit.People.forEach(n => box.appendChild(n));
      }
      if (runs.length || kit.Do.length) {
        box.insertAdjacentHTML("beforeend", `<div class="cg o01sx-g">Run</div>` + runs.join(""));
        kit.Do.forEach(n => box.appendChild(n));
      }
      if (!box.children.length) box.innerHTML = `<div class="empty">Nothing matches.</div>`;
      box.dataset.sx = "1";
      sxOn(0);
    });
    const sxRun = (/** @type {HTMLElement} */ r) => {
      document.getElementById("cmd")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      const id = r.dataset.sx || "";
      M = model();
      if (id.startsWith("n:") && O01NEED) return O01NEED.open(id.slice(2));
      if (id.startsWith("c:")) {
        SB.openClient?.(id.slice(2));
        return K.go("o01-client", null, "client=" + encodeURIComponent(id.slice(2)));
      } /* 6 Dec: a client line opens the client page */
      if (id.startsWith("new:")) return newNeed(id.slice(4));
    };
    document.addEventListener(
      "keydown",
      e => {
        const box = one(document, "#cl");
        if (!box || box.dataset.sx !== "1" || !document.getElementById("cmd")?.classList.contains("open")) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.stopImmediatePropagation();
          e.preventDefault();
          return sxOn(sxI + (e.key === "ArrowDown" ? 1 : -1));
        }
        if (e.key === "Enter") {
          const r = qsa(box, ".co")[sxI];
          if (!r) return;
          e.stopImmediatePropagation();
          e.preventDefault();
          if (r.dataset.sx) sxRun(r);
          else r.click();
        }
      },
      true
    );
    document.addEventListener(
      "click",
      e => {
        const r = near(e, ".o01sx-r");
        if (!r) return;
        e.stopImmediatePropagation();
        sxRun(r);
      },
      true
    );
  })();

  /* Popups: a popup darkens and blurs the whole window behind it, the side menu and the top bar included.
   The popup layer of every screen (.o01ov, and the Criteria screen's own .o01cr-veil) is lifted into the browser's top layer the moment it is drawn; its ::backdrop is the dark, blurred layer
   (screen.css). The app's message (#toast) follows it there while a popup is open. From a screen that already shows a person beside its content
   (the Inbox), "Open the full profile" shows the person panel as a popup, with a button that expands it to the full window. */
  (function () {
    if (!("showPopover" in HTMLElement.prototype)) return; /* older browsers keep the layer inside the page */
    const show = (/** @type {HTMLElement} */ el) => {
      try {
        if (!el.matches(":popover-open")) el.showPopover();
        return true;
      } catch (e) {
        return false;
      }
    };
    const hide = (/** @type {HTMLElement} */ el) => {
      try {
        if (el.matches(":popover-open")) el.hidePopover();
      } catch (e) {
        /* already closed */
      }
    };
    const lift = () =>
      qsa(document, ".o01ov:not([popover]),.o01cr-veil:not([popover])").forEach(el => {
        el.setAttribute("popover", "manual");
        if (!show(el)) el.removeAttribute("popover");
      });
    const toast = () => {
      const t = document.getElementById("toast");
      if (!t) return;
      const on =
        t.classList.contains("on") &&
        !!one(document, ".o01ov:popover-open,.o01cr-veil:popover-open,.peek.pop:popover-open");
      if (on) {
        t.setAttribute("popover", "manual");
        hide(t);
        show(t);
      } else if (t.hasAttribute("popover")) {
        hide(t);
        t.removeAttribute("popover");
      }
    };
    let popNext = false;
    document.addEventListener(
      "click",
      e => {
        const b = near(e, "[data-peek]");
        popNext = !!(b && b.closest(".o01ib"));
      },
      true
    );
    const peek = () => {
      const p = document.getElementById("peek");
      if (!p) return;
      if (p.classList.contains("open") && (popNext || p.classList.contains("pop"))) {
        if (!p.classList.contains("pop")) {
          p.classList.add("pop");
          p.setAttribute("popover", "manual");
        }
        show(p);
        const x = one(p, '[data-act="closepeek"]');
        if (x && !one(p, "[data-peek-full]")) {
          const full = p.classList.contains("full");
          x.insertAdjacentHTML(
            "beforebegin",
            `<button class="btn icon sm" data-peek-full aria-pressed="${full}" data-tip="${full ? "Back to the window" : "Expand to the full screen"}" aria-label="${full ? "Back to the window" : "Expand to the full screen"}">${APP ? APP.ic(full ? "minimize-2" : "maximize-2") : ""}</button>`
          );
          if (APP && APP.icons) APP.icons();
        }
      } else if (!p.classList.contains("open") && p.classList.contains("pop")) {
        hide(p);
        p.classList.remove("pop", "full");
        p.removeAttribute("popover");
        popNext = false;
      }
    };
    document.addEventListener(
      "click",
      e => {
        const b = near(e, "[data-peek-full]");
        if (!b) return;
        e.stopPropagation();
        const p = document.getElementById("peek");
        p?.classList.toggle("full");
        b.remove();
        peek();
      },
      true
    );
    new MutationObserver(() => {
      lift();
      peek();
      toast();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    lift();
    /* 6 Dec (judge of the client page, fault 11): the main box hides what sticks out sideways (a panel waiting off screen); a focus jump or a script
     must never leave it scrolled there. Scroll events do not bubble, so this listens in the capture phase. */
    document.addEventListener(
      "scroll",
      e => {
        const m = e.target;
        if (m instanceof HTMLElement && m.classList.contains("main") && m.scrollLeft) m.scrollLeft = 0;
      },
      true
    );
  })();

  /* The phone (a window of 760 px or less; the rules are in phone.css). Drawn only while the window is that narrow, and taken away when it
   widens, so a wide window keeps every element it had.
   - The bottom bar: Home, Needs, People and Inbox are the side bar's own items (their label, icon and count, read from the side bar each
     time it changes), then "More".
   - "More" shows the side bar itself as a sheet from the bottom, in the browser's top layer over the dark, blurred backdrop: its search
     box, Dashboard, Sequences, the Clients tree, Connections, Team and the account row (phone.css hides the brand and the four items of
     the bottom bar). A tap on the backdrop, a swipe down, Escape or a move to another screen closes it; the focus goes into the sheet
     and back to "More".
   - The top bar: a back arrow to the breadcrumb's parent (its last link), else the product mark; the page's name (the last breadcrumb
     item); the page's main action (its primary button in the top bar, else the page's own element marked data-phone-main) as one
     button; the other actions of the top bar in one "more actions" sheet that clicks the action itself.
   - A menu of a screen (.o01menu) and the kit's small menu (#pop) open as sheets from the bottom in the top layer. */
  (function () {
    const K = APP,
      app0 = document.getElementById("app"),
      top0 = document.getElementById("top"),
      side0 = one(document, ".side");
    if (!K || !app0 || !top0 || !side0 || !window.matchMedia) return;
    const app = app0,
      top = top0,
      side = side0;
    const MQ = window.matchMedia("(max-width:760px)"),
      esc = K.esc;
    const BAR = ["o01-home", "o01-needs", "o01-people", "o01-inbox"];
    const show = (/** @type {HTMLElement} */ el) => {
      try {
        if (!el.matches(":popover-open")) el.showPopover();
        return true;
      } catch (e) {
        return false;
      }
    };
    const hide = (/** @type {HTMLElement} */ el) => {
      try {
        if (el.matches(":popover-open")) el.hidePopover();
      } catch (e) {
        /* already closed */
      }
    };
    const lift = (/** @type {HTMLElement} */ el) => {
      if (!el.hasAttribute("popover")) el.setAttribute("popover", "manual");
      return show(el);
    };
    const drop = (/** @type {HTMLElement} */ el) => {
      hide(el);
      el.removeAttribute("popover");
    };
    let /** @type {HTMLElement | null} */ bar = null,
      sheet = null,
      sig = "";
    /* ---- the bottom bar ---- */
    const sideItem = (/** @type {string} */ go) => one(side, `.nav .ni[data-go="${go}"]`);
    function drawBar() {
      if (!bar) return;
      const cur =
        ((shared.SCREENS && shared.SCREENS[String(document.body.dataset.cur)]) || {}).nav || document.body.dataset.cur;
      const items =
        BAR.map(go => {
          const a = sideItem(go);
          if (!a) return "";
          const ic = a.querySelector("svg,.ic"),
            t = one(a, ".t"),
            c = one(a, ".cnt");
          return `<a class="o01bb-i${go === cur ? " on" : ""}" data-go="${go}"${go === cur ? ` aria-current="page"` : ""}><span class="o01bb-ic">${ic ? ic.outerHTML : ""}${c && c.textContent.trim() ? `<span class="cnt">${esc(c.textContent.trim())}</span>` : ""}</span><span class="o01bb-t">${esc(t ? t.textContent : "")}</span></a>`;
        }).join("") +
        `<button type="button" class="o01bb-i${sheetOpen() ? " on" : ""}" data-bb-more aria-haspopup="dialog" aria-expanded="${sheetOpen()}">${K.ic("ellipsis")}<span class="o01bb-t">More</span></button>`;
      if (items === sig) return;
      sig = items;
      bar.innerHTML = items;
      K.icons();
    }
    /* ---- the sheet of "More": the side bar ---- */
    const sheetOpen = () => side.matches(":popover-open");
    const moreBtn = () => bar && one(bar, "[data-bb-more]");
    function openMore() {
      if (!lift(side)) return;
      side.classList.add("o01sheet-on");
      side.scrollTop = 0;
      const f = one(side, ".sfield, a, button");
      if (f) f.focus({ preventScroll: true });
      sig = "";
      drawBar();
    }
    function closeMore(/** @type {boolean} */ back) {
      if (!sheetOpen()) return;
      side.style.transform = "";
      hide(side);
      side.classList.remove("o01sheet-on");
      sig = "";
      drawBar();
      const m = moreBtn();
      if (back && m) m.focus();
    }
    /* ---- the top bar ---- */
    const lastCrumb = (/** @type {Element} */ c) => {
      const els = [...c.children].filter(
        e => !e.classList.contains("ic") && e.tagName !== "svg" && e.textContent.trim()
      );
      return els[els.length - 1];
    };
    const actLabel = (/** @type {HTMLElement} */ b) =>
      (b.getAttribute("aria-label") || b.dataset.tip || b.textContent || "").replace(/\s+/g, " ").trim();
    const others = () =>
      [...qsa(top, ".tacts > :is(button,a)")].filter(
        b => !b.matches("[data-act=help], .btn.pri, [data-o01tb]") && actLabel(b)
      );
    function drawTop() {
      const c = one(top, ".crumbs");
      if (!c || one(top, "[data-o01tb]")) return;
      const parents = [...qsa(c, "a[data-go]")],
        up = parents[parents.length - 1],
        name = lastCrumb(c),
        B = APPBRAND || {};
      const lead = up
        ? `<button type="button" class="o01tb-back" data-o01tb aria-label="Back to ${esc(up.textContent.trim())}">${K.ic("arrow-left")}</button>`
        : `<span class="o01tb-mark" data-o01tb>${B.logo ? `<img src="${esc(B.logo)}" alt="${esc(B.name || "")}">` : `<span class="logo mark" data-brand-mark aria-hidden="true"></span>`}</span>`;
      c.insertAdjacentHTML(
        "beforebegin",
        lead + `<b class="o01tb-name" data-o01tb>${esc(name ? name.textContent.trim() : "")}</b>`
      );
      const acts = one(top, ".tacts");
      if (!acts) return;
      if (!one(acts, ".btn.pri")) {
        const m = one(document, "#view [data-phone-main]");
        if (m)
          acts.insertAdjacentHTML(
            "beforeend",
            `<button type="button" class="btn pri" data-o01tb data-o01tb-main>${m.querySelector("svg,.ic")?.outerHTML ?? ""}<span class="lbl">${esc(actLabel(m))}</span></button>`
          );
      }
      if (others().length)
        acts.insertAdjacentHTML(
          "beforeend",
          `<button type="button" class="btn icon o01tb-more" data-o01tb data-o01tb-acts aria-haspopup="dialog" aria-label="More actions">${K.ic("ellipsis-vertical")}</button>`
        );
      if (APPMARK && typeof APPMARK.draw === "function") APPMARK.draw(top);
      K.icons();
      fit();
    }
    /* the main action shows its label when the page's name keeps room; else its icon only */
    function fit() {
      const n = one(top, ".o01tb-name"),
        p = one(top, ".tacts .btn.pri");
      if (!n || !p) return;
      p.classList.remove("o01tb-io");
      if (n.clientWidth < 96 && n.scrollWidth > n.clientWidth) p.classList.add("o01tb-io");
    }
    /* ---- a sheet of this file: the other actions of the top bar ---- */
    let /** @type {(HTMLDivElement & { _from?: HTMLElement, _list?: HTMLElement[] }) | null} */ acts = null;
    function openActs(/** @type {HTMLElement} */ from) {
      const list = others();
      if (!list.length) return;
      acts = document.createElement("div");
      acts.className = "o01ps";
      acts.setAttribute("role", "dialog");
      acts.setAttribute("aria-label", "More actions");
      acts.innerHTML = `<div class="o01ps-grip"></div>${list.map((b, i) => `<button type="button" class="o01ps-i" data-ps="${i}">${b.querySelector("svg,.ic")?.outerHTML ?? ""}<span>${esc(actLabel(b))}</span></button>`).join("")}`;
      acts._from = from;
      acts._list = list;
      document.body.appendChild(acts);
      lift(acts);
      K.icons();
      const f = one(acts, "button");
      if (f) f.focus();
    }
    function closeActs(/** @type {boolean} */ back) {
      if (!acts) return;
      const a = acts;
      acts = null;
      drop(a);
      a.remove();
      if (back && a._from && a._from.isConnected) a._from.focus();
    }
    /* ---- a screen's menu and the kit's small menu ---- */
    function liftMenus() {
      if (!MQ.matches) return;
      qsa(document, "#view .o01menu:not([popover])").forEach(lift);
      const p = document.getElementById("pop");
      if (p) {
        if (p.classList.contains("on")) {
          if (!p.matches(":popover-open")) {
            drop(p);
            lift(p);
          }
        } else if (p.hasAttribute("popover")) drop(p);
      }
    }
    /* ---- on and off with the width ---- */
    function on() {
      if (!bar) {
        bar = document.createElement("nav");
        bar.className = "o01bb";
        bar.setAttribute("aria-label", "Places");
        app.appendChild(bar);
        sig = "";
      }
      if (!side.hasAttribute("popover")) side.setAttribute("popover", "manual");
      drawBar();
      drawTop();
      liftMenus();
    }
    function off() {
      closeMore(false);
      closeActs(false);
      if (bar) {
        bar.remove();
        bar = null;
      }
      side.removeAttribute("popover");
      side.classList.remove("o01sheet-on");
      qsa(top, "[data-o01tb]").forEach(e => e.remove());
      qsa(document, ".o01menu[popover]").forEach(drop);
      const p = document.getElementById("pop");
      if (p && p.hasAttribute("popover")) drop(p);
    }
    const apply = () => (MQ.matches ? on() : off());
    MQ.addEventListener("change", apply);
    /* a new screen (the kit draws the top bar again) or a new count in the side bar */
    let lastView = document.body.dataset.cur;
    new MutationObserver(() => {
      if (!MQ.matches) return;
      if (document.body.dataset.cur !== lastView) {
        lastView = document.body.dataset.cur;
        closeMore(false);
        closeActs(false);
      }
      drawTop();
      drawBar();
    }).observe(top, { childList: true });
    new MutationObserver(() => {
      if (MQ.matches) drawBar();
    }).observe(one(side, ".nav") || side, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class"]
    });
    new MutationObserver(liftMenus).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"]
    });
    window.addEventListener("resize", () => {
      if (MQ.matches) fit();
    });
    /* the clicks: More, the bottom bar, the top bar's own buttons, and a tap on a backdrop (the click lands on the lifted box, outside its content) */
    const outside = (/** @type {Element} */ el, /** @type {PointerEvent} */ e) => {
      const r = el.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const screenEsc = () => {
      const id = document.body.dataset.cur,
        s = (shared.SCREENS || {})[String(id)];
      if (s && s.esc) s.esc(K);
    };
    document.addEventListener(
      "click",
      e => {
        if (!MQ.matches) return;
        const t = e.target;
        if (!(t instanceof Element)) return;
        if (near(e, "[data-bb-more]")) {
          e.stopPropagation();
          return sheetOpen() ? closeMore(true) : openMore();
        }
        if (t === side && outside(side, e)) {
          e.stopPropagation();
          return closeMore(true);
        }
        if (sheetOpen() && near(e, ".side [data-act=cmd]")) closeMore(false);
        if (acts && t === acts && outside(acts, e)) {
          e.stopPropagation();
          return closeActs(true);
        }
        const ps = near(e, ".o01ps [data-ps]");
        if (ps && acts) {
          e.stopPropagation();
          const b = acts._list?.[Number(ps.dataset.ps)];
          closeActs(false);
          if (b && b.isConnected) b.click();
          return;
        }
        const ta = near(e, "[data-o01tb-acts]");
        if (ta) {
          e.stopPropagation();
          return openActs(ta);
        }
        if (near(e, "[data-o01tb-main]")) {
          e.stopPropagation();
          const m = one(document, "#view [data-phone-main]");
          if (m) m.click();
          return;
        }
        if (near(e, ".o01tb-back")) {
          e.stopPropagation();
          const c = one(top, ".crumbs"),
            ups = c ? [...qsa(c, "a[data-go]")] : [];
          if (ups.length) ups[ups.length - 1].click();
          return;
        }
        const mn = t instanceof HTMLElement && t.classList.contains("o01menu") && t.matches(":popover-open") ? t : null;
        if (mn && outside(mn, e)) {
          e.stopPropagation();
          return screenEsc();
        }
        const p = document.getElementById("pop");
        if (p && t === p && p.matches(":popover-open") && outside(p, e)) {
          e.stopPropagation();
          K.closePop();
          const c = one(document, "[data-me-menu][aria-expanded=true]");
          if (c) c.setAttribute("aria-expanded", "false");
        }
      },
      true
    );
    document.addEventListener(
      "keydown",
      e => {
        if (!MQ.matches || e.key !== "Escape") return;
        if (acts) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return closeActs(true);
        }
        if (sheetOpen() && !one(document, "#pop.on,#cmd.open")) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return closeMore(true);
        }
      },
      true
    );
    /* a swipe down on the sheet of "More" (from its top, the sheet not scrolled) closes it */
    /** @type {number | null} */
    let y0 = null;
    side.addEventListener(
      "touchstart",
      e => {
        y0 = sheetOpen() && side.scrollTop <= 0 ? e.touches[0].clientY : null;
      },
      { passive: true }
    );
    side.addEventListener(
      "touchmove",
      e => {
        if (y0 == null) return;
        const d = e.touches[0].clientY - y0;
        side.style.transform = d > 0 ? `translateY(${d}px)` : "";
      },
      { passive: true }
    );
    side.addEventListener("touchend", e => {
      if (y0 == null) return;
      const d = (e.changedTouches[0] || {}).clientY - y0;
      y0 = null;
      side.style.transform = "";
      if (d > 80) closeMore(true);
    });
    apply();
  })();
}
