/* The view is o01-client, opened by the address "client=<name or id>". consistent with the rest of UI"; "I like 6"; "an unfold to see
   more and also an expand button to see it in a popup". Arrangement 6: left the client card and the nine tabs as a menu with their counts, middle the open tab,
   right "About this client" then the linked records (Needs, Contacts, Teams, Placed now).
   The data is O01COPY (copy.js). A tab switch, a fold and a key make no call: the answer of the client is read once per visit.
   The contract of the eight other tabs is O01CLIENT (below). It is frozen: a part may gain an option, never lose one.
   New classes carry the prefix o01cl2- (o01cl- is the side bar's); the cards reuse the need page's classes (o01nt-cd, o01nt-ch, o01nt-props, o01nt-none, o01nt-sk). */
/** @import { App, CopyAnswer, InboxDoc, Needs, Need, Screen } from "../../../src/screen-types.ts" */
/** @typedef {Awaited<ReturnType<typeof import("../../../server/app/crm-copy/read/client.mjs").readClient>> & { syncedAt?: string | null, available?: true, empty?: undefined, unnamed?: undefined, reason?: undefined, matches?: undefined }} ClientFound */
/** @typedef {{ client?: undefined, available?: boolean, empty?: boolean, unnamed?: boolean, reason?: string, matches?: { id: string, name: string, town: string | null }[] }} ClientMissing */
/** @typedef {ClientFound | ClientMissing} ClientAnswer */
/** @typedef {ClientFound["needs"][number]} BoNeed */
/** One line of the Inbox's list of conversations (O01INBOX.threads). */
/** @typedef {{ id: string, name?: string, channel?: string, time?: string, last?: string, lastBy?: string }} InboxLine */
/** @typedef {{ id: string, name: string, need: Need | undefined, wait: boolean, mine: boolean, unread: boolean, closed: boolean, channel: string, time: string, last: string, lastBy: string }} Thread */
/** @typedef {{ decides: { [contactId: string]: boolean }, notes: { id: string, title?: string, text: string, at: string, by?: string, who?: string, uid?: string | null }[], files: { id: string, name: string, mime: string, size: number, at: string, n?: number, by?: string }[] }} ClientDoc */
/** One row of a card of the right column: its find text, its row, and its cells in the pop-up table. */
/** @typedef {{ find: string, row: string, open?: boolean, won?: boolean, cells?: string[] }} CardItem */
/** @typedef {{ icon: string, title: string, tab: string, cols?: string[] | null, grid?: string, add(c?: Ctx): string, foot: string, find: string, fold(its: CardItem[]): number, items(c: OkCtx): CardItem[], more?(hid: CardItem[], k: number): string | null }} CardDef */
/** @typedef {{ K: App, X: Needs, name: string, state: string, tab: string, needs: Need[], go(t: string): boolean, redraw(): void, doc(): ClientDoc, saveDoc(): void, threads(o?: { closed?: boolean }): Thread[], appNeedOf(bn: BoNeed): Need | null, pickOf(bn: BoNeed): NonNullable<import("../../../src/screen-types.ts").Shared["O01NNPICK"]>, openPerson(id: string): boolean, dockPerson(id: string, ids?: string[]): boolean }} CtxBase */
/** @typedef {CtxBase & ({ rec: ClientFound } | { rec: null })} Ctx */
/** @typedef {Ctx & { rec: ClientFound }} OkCtx */
/** @typedef {{ open: number, past: number, won: number, lost: number, shut: number }} TabSplit */
/** @typedef {{ html(c: OkCtx): string, mount?(root: HTMLElement, c: OkCtx): void, count?(c: Ctx): number | null, split?(c: Ctx): TabSplit | null }} TabDef */
import { AppStore } from "./store.js";
import { APPBRAND, plural } from "./words.js";
import { O01LOGO, O01NEEDSHUT } from "./data.js";
import { O01COPY } from "./copy.js";
import { O01PCOPY } from "./screen-person.js";
import { O01INBOX } from "./screen-inbox.js";
import { O01PEOPLE } from "./screen-people.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { field, must, near, one, qsa } from "./dom.js";

/** @typedef {{ card(h: string, body: string, attrs?: string): string, head(icon: string, title: string, count?: number | string | null, right?: string): string, row(lead: string | undefined, title: string, sub?: string, right?: string, attrs?: string): string, chips(list: (string | { id: string, label: string, n?: number | string | null })[], on: string): string, stat(label: string, icon: string, value: string | number, sub?: string, attrs?: string): string, bar(label: string, n: number, max: number, tone?: string): string, av(name: string | null | undefined, size?: number): string, popup(o: { id?: string, label?: string, title: string, icon?: string, count?: number | string | null, actions?: string, find?: string, body?: string, foot?: string }): string, ib(icon: string, tone?: string): string }} Parts */
/** @type {{ TABS: string[], LABELS: { [tab: string]: { label: string, icon: string } }, register(id: string, def: TabDef): boolean, has(id: string): boolean, ctx(): Ctx, parts: Parts }} */
export let O01CLIENT;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const reg = (
      /** @type {string} */ id,
      /** @type {Omit<Screen, "states"> & Partial<Pick<Screen, "states">>} */ def
    ) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    /** @type {Needs | undefined} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("the needs document is not built yet");
      return (XX = shared.O01(K));
    };
    const TABS = [
      "overview",
      "activity",
      "conversations",
      "candidates",
      "needs",
      "teams",
      "contacts",
      "notes",
      "files"
    ];
    /** @type {{ [tab: string]: [string, string] }} */
    const TD = {
      overview: ["layout-dashboard", "Overview"],
      activity: ["activity", "Activity"],
      conversations: ["messages-square", "Conversations"],
      candidates: ["users", "Candidates"],
      needs: ["briefcase-business", "Needs"],
      teams: ["network", "Teams"],
      contacts: ["contact", "Contacts"],
      notes: ["sticky-note", "Notes"],
      files: ["folder", "Files"]
    };
    /** @type {{ [tab: string]: TabDef }} */
    const REG = {};
    const MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    /** @type {{ key: string, state: string, ans: ClientAnswer | null, tab: string, open: Set<string>, pop: string | null, seq: number, root: Element | null, at: number, started: boolean }} */
    const Q = {
      key: "",
      state: "loading",
      ans: null,
      tab: "overview",
      open: new Set(),
      pop: null,
      seq: 0,
      root: null,
      at: 0,
      started: false
    };
    const still = () =>
      document.documentElement.classList.contains("still") ||
      !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const K0 = () => APP,
      esc = (/** @type {unknown} */ s) => K0().esc(s == null ? "" : String(s)),
      /**
       * @param {string} n
       * @param {string} [c]
       */
      ic = /** @param {string} n @param {string} [c] */ (n, c) => K0().ic(n, c);
    const norm = (/** @type {unknown} */ s) =>
      String(s || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .trim();
    const num = (/** @type {string | number | null | undefined} */ v) => (Number(v) || 0).toLocaleString("en-US");
    /* ---- dates: a day "2026-12-02" is read as written (no time zone shift) ---- */
    const dayOf = (/** @type {unknown} */ v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
      return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    };
    const today = () => {
      const t = new Date();
      return new Date(t.getFullYear(), t.getMonth(), t.getDate());
    };
    const daysTo = (/** @type {unknown} */ v) => {
      const d = dayOf(v);
      return d ? Math.round((d.getTime() - today().getTime()) / 864e5) : null;
    };
    const short = (/** @type {unknown} */ v) => {
      const d = dayOf(v);
      if (!d) return "";
      return `${d.getDate()} ${MONS[d.getMonth()]}${d.getFullYear() === today().getFullYear() ? "" : " " + d.getFullYear()}`;
    };
    const long = (/** @type {unknown} */ v) => {
      const d = dayOf(v);
      return d ? `${DAYS[d.getDay()]} ${d.getDate()} ${MONS[d.getMonth()]}` : "";
    };
    const ago = (/** @type {string | null | undefined} */ iso) => {
      const t = iso ? Date.parse(iso) : NaN;
      if (!isFinite(t)) return "";
      const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
      return m < 2
        ? "just now"
        : m < 90
          ? `${m} min ago`
          : m < 2880
            ? `${Math.round(m / 60)} h ago`
            : `${Math.round(m / 1440)} days ago`;
    };
    const since = (/** @type {unknown} */ v) => {
      const m = /^(\d{4})/.exec(String(v || ""));
      return m ? m[1] : "";
    };
    const inPast = (/** @type {string | null | undefined} */ iso) => {
      const t = Date.parse(iso || "");
      return isFinite(t) && t <= Date.now();
    };

    /* ================= the parts (O01CLIENT.parts): every one returns a string ================= */
    /** @type {Parts["av"]} */
    const av = (name, size) =>
      `<span class="av bd" style="--s:${size || 30}px">${esc(
        String(name || "?")
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map(w => w[0])
          .join("")
          .toUpperCase()
      )}</span>`;
    /** @type {Parts["ib"]} */
    const ib = (icon, tone) => `<span class="o01cl2-ib ${tone || ""}">${ic(icon)}</span>`;
    /** @type {Parts["head"]} */
    const head = (icon, title, count, right) =>
      `<div class="o01nt-ch">${ic(icon)}<b>${title}</b>${count != null && count !== "" ? `<span class="cnt">${count}</span>` : ""}<span class="sp"></span>${right || ""}</div>`;
    /** @type {Parts["card"]} */
    const card = (h, body, attrs) => `<section class="card o01nt-cd" ${attrs || ""}>${h}${body}</section>`;
    /** @type {Parts["row"]} */
    const row = (lead, title, sub, right, attrs) =>
      `<div class="o01cl2-r" ${attrs || ""}>${lead || ""}<span class="o01cl2-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</span>${right || ""}</div>`;
    /** @type {Parts["chips"]} */
    const chips = (list, on) =>
      `<div class="o01cl2-chips">${list
        .map(c => {
          const o = typeof c === "string" ? { id: c, label: c } : c;
          return `<button class="btn sm ${o.id === on ? "pri" : ""}" data-cl2-chip="${esc(o.id)}" aria-pressed="${o.id === on}">${esc(o.label)}${o.n != null ? ` <span class="n">${esc(o.n)}</span>` : ""}</button>`;
        })
        .join("")}</div>`;
    /** @type {Parts["stat"]} */
    const stat = (label, icon, value, sub, attrs) =>
      `<section class="card o01cl2-stat" ${attrs || ""}><label>${label}${ic(icon)}</label><b>${value}</b><small>${sub || ""}</small></section>`;
    /** @type {Parts["bar"]} */
    const bar = (label, n, max, tone) =>
      `<div class="o01cl2-bar"><span>${esc(label)}</span><b>${esc(n)}</b><i><u class="${tone || ""}" style="width:${Math.max(0, Math.min(100, max ? Math.round((100 * (+n || 0)) / max) : 0))}%"></u></i></div>`;
    /** @type {Parts["popup"]} */
    const popup = o =>
      `<div class="o01ov" data-cl2-pop="${esc(o.id || "")}"><div class="o01sheet o01cl2-sheet" role="dialog" aria-label="${esc(o.label || String(o.title || "").replace(/<[^>]+>/g, ""))}"><header>${ic(o.icon || "list")}<h2>${o.title}</h2>${o.count != null ? `<span class="cnt">${o.count}</span>` : ""}<span class="sp"></span>${o.actions || ""}<button class="btn icon sm" data-cl2-pop-x aria-label="Close" data-tip="Close  Esc">${ic("x")}</button></header>${o.find ? `<div class="o01cl2-pf"><label class="o01in">${ic("search")}<input data-cl2-find autocomplete="off" spellcheck="false" placeholder="${esc(o.find)}" aria-label="${esc(o.find)}"></label></div>` : ""}<div class="o01cl2-pbody">${o.body || ""}</div><footer><small>${o.foot || "Esc closes."}</small></footer></div></div>`;
    const PARTS = { card, head, row, chips, stat, bar, av, popup, ib };

    /* ================= the data of the visit ================= */
    const keyOf = () => (new URLSearchParams(location.search).get("client") || "").trim();
    const asKey = (/** @type {string} */ s) => (/^company:\d+$/.test(s) ? { id: s } : { name: s });
    const tabOfUrl = () => {
      const t = new URLSearchParams(location.search).get("tab");
      return t && TABS.includes(t) ? t : "overview";
    };
    const stateOf = (/** @type {ClientAnswer | null | undefined} */ a) =>
      !a || a.available === false
        ? a && a.empty
          ? "empty"
          : "missing"
        : a.client
          ? "ok"
          : a.matches && (a.matches || []).length
            ? "pick"
            : "missing";
    const apply = (/** @type {ClientAnswer | null | undefined} */ a) => {
      Q.ans = a || null;
      Q.state = stateOf(a);
      Q.at = Date.now();
    };
    const here = () => /v-o01-client(\s|$)/.test((document.querySelector("#view .scr") || {}).className || "");
    function ensure(/** @type {App} */ K) {
      const key = keyOf();
      if (key !== Q.key || !Q.started) {
        Q.key = key;
        Q.started = true;
        Q.ans = null;
        Q.state = "loading";
        Q.open = new Set();
        Q.pop = null;
        Q.seq++;
        const C = O01COPY,
          my = Q.seq;
        if (!key || !C) {
          apply({ available: false, unnamed: !key, reason: key ? "The CRM could not be read on this page" : "" });
          return;
        } /* small-texts: no client named: the card says "not found" in plain words (stateCard) */
        const kept = typeof C.peek === "function" ? C.peek("client", asKey(key)) : null;
        if (kept) apply(kept);
        Promise.resolve(C.client(asKey(key)))
          .then(a => {
            if (my !== Q.seq || a === Q.ans) return;
            apply(a);
            if (here()) K.redraw();
          })
          .catch(() => {
            if (my === Q.seq) {
              apply({ available: false, reason: "The copy did not answer" });
              if (here()) K.redraw();
            }
          });
      } else if (Q.state === "ok" && Date.now() - Q.at > 60000 && O01COPY) {
        /* back on a page kept for over a minute: read again (the copy keeps an answer 60 s); the page is drawn again only when the answer changed */
        Q.at = Date.now();
        const my = Q.seq;
        Promise.resolve(O01COPY.client(asKey(key)))
          .then(a => {
            if (my === Q.seq && a !== Q.ans && here()) {
              apply(a);
              K.redraw();
            }
          })
          .catch(() => {
            /* the page keeps what it shows */
          });
      }
    }
    const nameOf = () =>
      Q.state === "ok" && Q.ans && Q.ans.client
        ? Q.ans.client.name
        : Q.ans && Q.ans.matches && Q.ans.matches[0]
          ? Q.ans.matches[0].name
          : /^company:\d+$/.test(Q.key)
            ? "This client"
            : Q.key || "Client";
    /* the needs of Moonshine that belong to this client: its CRM request is one of the client's needs, or the names agree (PLAN 1.7) */
    function appNeeds(/** @type {Needs} */ X, /** @type {ClientFound | null} */ rec, /** @type {string} */ name) {
      const ids = new Set(
        (rec && rec.needs ? rec.needs : []).flatMap(n =>
          [n.id, String(n.id).replace(/^\D+/, ""), n.reference].filter(Boolean).map(String)
        )
      );
      return (X.needs || []).filter(n => {
        const b = String(n.boId || (n.bo && n.bo.id) || n.crmId || "");
        return (b && ids.has(b)) || (n.client && norm(n.client) === norm(name));
      });
    }
    const sameNeed = (/** @type {Need} */ n, /** @type {BoNeed} */ need) => {
      const b = String(n.boId || (n.bo && n.bo.id) || n.crmId || "");
      return (
        (b && [need.id, String(need.id).replace(/^\D+/, ""), need.reference].map(String).includes(b)) ||
        norm(n.need) === norm(need.title)
      );
    };
    const inApp = (/** @type {Ctx} */ c, /** @type {BoNeed} */ need) => c.needs.some(n => sameNeed(n, need));
    /* what is kept for the person in Moonshine: the marks of "decides", the notes and the files (the tabs lane writes notes and files in the same document) */
    const docKey = () =>
      "clientdoc." +
      String(Q.state === "ok" && Q.ans && Q.ans.client ? Q.ans.client.id : Q.key || "none")
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
    /** @returns {ClientDoc} */
    const doc = () => {
      const d = AppStore.get(docKey(), () => ({ decides: {}, notes: [], files: [] }), 1);
      if (!d.decides) d.decides = {};
      if (!d.notes) d.notes = [];
      if (!d.files) d.files = [];
      return d;
    };
    const saveDoc = () => AppStore.save(docKey());
    /* the conversations of Moonshine about the needs of this client: the Inbox's own saved document (x.inbox). waitingIds first, so the Inbox makes its document before it is read */
    /** @returns {Thread[]} */
    function threads(/** @type {Ctx} */ c, /** @type {boolean} */ all) {
      try {
        const I = O01INBOX;
        if (I && I.waitingIds) I.waitingIds(c.K);
        /** @type {InboxDoc} */
        const D = AppStore.get("x.inbox", () => ({ c: {} }), 1);
        if (!D || !D.c) return [];
        const idx = new Map(c.needs.map(n => [c.X.needs.indexOf(n), n])),
          more = new Map(
            I && typeof I.threads === "function" ? I.threads(c.K).map((/** @type {InboxLine} */ t) => [t.id, t]) : []
          );
        /* closed (archived) conversations only when a tab asks for them; the last line, the channel and the time come from the Inbox itself */
        return Object.entries(D.c)
          .filter(([id, t]) => t && more.has(id) && t.need != null && idx.has(t.need) && (all || !t.archived))
          .map(([id, t]) => {
            const m = more.get(id);
            return {
              id,
              name: m?.name || "Someone",
              need: idx.get(t.need ?? -1),
              wait: t.status === "waiting" && !t.snooze,
              mine: t.own === 0,
              unread: !!t.unread,
              closed: !!t.archived,
              channel: m?.channel || "",
              time: m?.time || "",
              last: m?.last || "",
              lastBy: m?.lastBy || ""
            };
          });
      } catch (e) {
        return [];
      }
    }
    /** @returns {Ctx} */
    const ctx = () => {
      const K = K0(),
        X = data(K),
        rec = Q.state === "ok" && Q.ans && Q.ans.client ? Q.ans : null,
        name = nameOf();
      /** @type {Ctx} */
      const c = {
        K,
        X,
        rec,
        name,
        state: Q.state,
        tab: Q.tab,
        needs: appNeeds(X, rec, name),
        go: t => setTab(Q.root || document.querySelector("#view .o01cl2"), t),
        redraw: () => K.redraw(),
        doc,
        saveDoc,
        threads: o => threads(c, !!(o && o.closed)),
        appNeedOf: bn => c.needs.find(n => sameNeed(n, bn)) || null,
        pickOf: bn => pickOf(c, bn),
        openPerson: id => !!(O01PEOPLE && typeof O01PEOPLE.openPerson === "function" && O01PEOPLE.openPerson(id)),
        dockPerson: dockOpen
      };
      return c;
    };
    /* review-fix-c (C6): a person of Candidates opens in the People page's own panel, docked beside this page's list (the right column gives way, the list
     narrows; no redraw, so the tab and its scroll stay). Its previous and next come from this page's list; Esc or its close takes it away; its expand opens the full page. */
    /** @type {{ id: string | null, ids: string[], rec: import("./screen-people.js").CopyRecord | null }} */
    const D = { id: null, ids: [], rec: null };
    function dockDraw() {
      const g = Q.root && Q.root.querySelector(".o01cl2-grid"),
        PE = O01PEOPLE,
        K = K0();
      if (!g || !PE || !PE.panelFor || !D.id) return false;
      /** @type {HTMLElement | null} */
      let w = one(g, "[data-cl2-dock]");
      if (!w) {
        w = document.createElement("div");
        w.className = "o01cl2-dock";
        w.setAttribute("data-cl2-dock", "");
        g.appendChild(w);
        bindDock(w);
      }
      g.classList.add("o01cl2-pnon");
      w.innerHTML = PE.panelFor(K, D.id, D.rec);
      const i = D.ids.indexOf(D.id),
        hd = w.querySelector("header"),
        pg = w.querySelector(".o01nt-pg");
      if (pg) pg.remove();
      if (hd && i > -1)
        hd.insertAdjacentHTML(
          "beforeend",
          `<span class="o01nt-pg num" data-tip="Place in this client's list">${i + 1} of ${D.ids.length}</span>`
        );
      qsa(w, "[data-pp-nav]").forEach(b => {
        const j = i + Number(b.dataset.ppNav);
        if (b instanceof HTMLButtonElement) b.disabled = i < 0 || j < 0 || j >= D.ids.length;
      });
      qsa(w, "[data-pp-addone]").forEach(b => b.remove());
      K.icons();
      if (O01PCOPY) O01PCOPY.mount(w);
      return true;
    }
    /**
     * @param {string | null} id
     * @param {string[]} [ids]
     */
    function dockOpen(id, ids) {
      if (!id || !O01PEOPLE || !O01PEOPLE.panelFor || !O01COPY) return false;
      D.id = id;
      if (ids) D.ids = [...new Set(ids)];
      D.rec = null;
      dockDraw();
      const done = (/** @type {(import("./screen-people.js").CopyRecord & CopyAnswer) | null} */ r) => {
        if (D.id !== id) return;
        D.rec = r && r.available !== false ? r : { fail: (r && r.reason) || "The copy did not answer", id };
        dockDraw();
      };
      Promise.resolve(O01COPY.person(id)).then(done, () => done(null));
      return true;
    }
    function dockClose() {
      const g = Q.root && Q.root.querySelector(".o01cl2-grid"),
        w = g && g.querySelector("[data-cl2-dock]");
      D.id = null;
      if (!w) return false;
      w.remove();
      g.classList.remove("o01cl2-pnon");
      return true;
    }
    function bindDock(/** @type {HTMLElement} */ w) {
      w.addEventListener("click", e => {
        const nv = near(e, "[data-pp-nav]"),
          fu = near(e, "[data-pp-full]");
        if (near(e, "[data-pp-close]")) {
          e.stopPropagation();
          dockClose();
          return;
        }
        if (nv) {
          e.stopPropagation();
          const j = D.ids.indexOf(D.id ?? "") + Number(nv.dataset.ppNav);
          if (j >= 0 && j < D.ids.length) dockOpen(D.ids[j]);
          return;
        }
        if (fu && !fu.dataset.arg) {
          e.stopPropagation();
          const p = O01PEOPLE.placeFor ? O01PEOPLE.placeFor(K0(), D.id ?? "", D.rec) : -1;
          if (p > -1) {
            fu.dataset.go = "o01-person";
            fu.dataset.arg = "p=" + p;
            fu.click();
          }
        }
      });
    }

    /* "Sync now" of the About card: starts a read of CRM for what changed; the line says that it runs; when it ends the record is read again.
     Nothing is written to CRM. In sample mode no call is made: the line shows the running state for a moment, then "just now". */
    /** @type {{ on: boolean, fail: boolean, at: number, t: ReturnType<typeof setTimeout> | null }} */
    const SYNC = { on: false, fail: false, at: 0, t: null };
    const syncLine = (/** @type {Ctx} */ c) =>
      c.rec && c.rec.syncedAt
        ? `<div class="o01cl2-sync" data-cl2-syncline>${ic(SYNC.on ? "loader" : "refresh-cw")}<span>${SYNC.on ? "Syncing with the CRM" : SYNC.fail ? "The sync did not start" : `Synced with the CRM ${esc(ago(SYNC.at ? new Date(SYNC.at).toISOString() : c.rec.syncedAt))}`}</span><span class="sp"></span>${SYNC.on ? "" : `<button class="o01cl2-syncnow" data-cl2-syncnow>${SYNC.fail ? "Try again" : "Sync now"}</button>`}</div>`
        : "";
    const paintSync = () => {
      const el = document.querySelector("#view [data-cl2-syncline]");
      if (el && here()) {
        el.outerHTML = syncLine(ctx());
        K0().icons();
      }
    };
    function syncDone(/** @type {boolean} */ ok) {
      clearTimeout(SYNC.t ?? undefined);
      SYNC.on = false;
      SYNC.fail = !ok;
      if (ok) SYNC.at = Date.now();
      if (!here()) return;
      const C = O01COPY;
      if (ok && C && C.mode === "real") {
        SYNC.at = 0;
        C.forget();
        Q.started = false;
        K0().redraw();
      } else paintSync();
    }
    function syncPoll(/** @type {number} */ n) {
      SYNC.t = setTimeout(() => {
        const C = O01COPY;
        if (!here()) {
          SYNC.on = false;
          return;
        }
        C.forget();
        Promise.resolve(C.status())
          .then(st => {
            if (st && st.run && n < 150) syncPoll(n + 1);
            else syncDone(true);
          })
          .catch(() => syncDone(false));
      }, 4000);
    }
    function syncNow() {
      const C = O01COPY;
      if (!C || !C.sync || SYNC.on) return;
      SYNC.on = true;
      SYNC.fail = false;
      paintSync();
      if (C.mode !== "real") {
        SYNC.t = setTimeout(() => syncDone(true), 1400);
        return;
      }
      Promise.resolve(C.sync.start("manual"))
        .then(r => {
          if (r && r.available === false) return syncDone(false);
          syncPoll(0);
        })
        .catch(() => syncDone(false));
    }

    /* ================= the left: the client card and the menu ================= */
    const logo = (/** @type {Ctx} */ c) => {
      /** @type {Partial<Need>} */
      const n = c.needs[0] || {},
        d = c.rec ? c.rec.client.domain : n.domain;
      return O01LOGO(c.K, { client: c.name, domain: d || "", tone: n.tone || "ink" }, "");
    };
    function idcard(/** @type {Ctx} */ c) {
      const cl = c.rec && c.rec.client,
        sub = cl ? [cl.sector, [cl.town, cl.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ") : "";
      const tags = cl
        ? `${since(cl.since) ? `<span class="pill t-good" data-tip="The day the client entered the CRM">In the CRM since ${since(cl.since)}</span>` : ""}${cl.state && cl.state.label ? `<span class="chip sm">${esc(cl.state.label)}</span>` : ""}${cl.removedAt ? `<span class="pill t-mute">Gone from the CRM</span>` : ""}`
        : "";
      return `<section class="card o01nt-cd o01cl2-id" data-cl2="idcard"><div class="o01nt-clh">${logo(c)}<span class="t"><b class="o01cl2-name">${esc(c.name)}</b><small>${sub ? esc(sub) : c.state === "loading" ? `<span class="o01nt-sk s" style="width:120px;display:inline-block"></span>` : "Client"}</small></span></div>
      ${tags ? `<div class="o01cl2-tags">${tags}</div>` : ""}<div class="o01cl2-acts"><button class="btn pri sm" data-cl2-newneed>${ic("plus")}New need</button>${[
        ["notes", "sticky-note", "Notes"],
        ["conversations", "messages-square", "Conversations"],
        ["people", "user-plus", "Find people"]
      ]
        .map(
          ([k, i, t]) =>
            `<button class="btn icon sm" data-cl2-quick="${k}" data-tip="${t}" aria-label="${t}">${ic(i)}</button>`
        )
        .join("")}</div></section>`;
    }
    /** @type {{ [id: string]: (c: Ctx) => number | null }} */
    const DEF = {
      activity: c => (c.rec ? c.rec.activity.total : null),
      candidates: c => (c.rec ? c.rec.proposals.total : null),
      needs: c => (c.rec ? c.rec.needs.length : null),
      teams: c => (c.rec ? c.rec.teams.length : null),
      contacts: c => (c.rec ? c.rec.contacts.filter(x => !x.removedAt).length : null)
    };
    const countOf = (/** @type {string} */ id, /** @type {Ctx} */ c) => {
      const d = REG[id];
      try {
        if (d && typeof d.count === "function") {
          const v = d.count(c);
          return v == null ? null : +v;
        }
      } catch (e) {
        /* a tab's count that fails shows no number */
      }
      const f = DEF[id];
      return f ? f(c) : null;
    };
    const menu = (/** @type {Ctx} */ c, /** @type {string} */ tab) =>
      `<section class="card o01nt-cd o01cl2-mcard"><nav class="o01cl2-menu" role="tablist" aria-orientation="vertical" aria-label="The client's tabs"><i class="o01cl2-mark"></i>${TABS.map(
        t => {
          const n = countOf(t, c);
          return `<button role="tab" id="o01cl2-t-${t}" aria-controls="o01cl2-p-${t}" data-cl2-tab="${t}" class="${t === tab ? "on" : ""}" aria-selected="${t === tab}" aria-keyshortcuts="${TABS.indexOf(t) + 1}">${ic(TD[t][0])}<span class="l">${TD[t][1]}</span>${n != null ? `<span class="n">${num(n)}</span>` : ""}</button>`;
        }
      ).join("")}</nav></section>`;
    /**
     * @param {Element | null} root
     * @param {boolean} [instant]
     */
    function placeMark(root, instant) {
      const nav = root && root.querySelector(".o01cl2-menu"),
        mk = nav && one(nav, ".o01cl2-mark"),
        on = nav && one(nav, "[data-cl2-tab].on");
      if (!mk || !on) return;
      const go = () => {
        mk.style.transform = `translateY(${on.offsetTop}px)`;
        mk.style.height = on.offsetHeight + "px";
      };
      if (instant) {
        mk.style.transition = "none";
        go();
        mk.getBoundingClientRect();
        mk.style.transition = "";
      } else go();
    }

    /* ================= the right: About this client and the linked records ================= */
    const needState = (/** @type {BoNeed} */ n) =>
      n.open
        ? n.state && n.state.label === "Lead"
          ? ["Lead", "sky"]
          : ["Open", "info"]
        : n.state && n.state.code === 1
          ? ["Won", "good"]
          : ["Lost", "mute"];
    const addNeed = `<button class="btn xs" data-cl2-newneed data-tip="New need for this client">${"%IC%"}Add</button>`;
    /** @type {{ [id: string]: CardDef }} */
    const CARDS = {
      needs: {
        icon: "briefcase-business",
        title: "Needs",
        tab: "needs",
        cols: null,
        add: () => addNeed.replace("%IC%", ic("plus")),
        foot: "Esc closes. From CRM.",
        find: "Find a need",
        fold: its => Math.max(2, Math.min(4, its.filter(i => i.open).length)),
        /* closed-everywhere r1 (K3): a CRM need whose need in Moonshine is closed reads the Needs page's words and counts among the past needs */
        items: c => {
          const S = O01NEEDSHUT,
            shutOf = (/** @type {BoNeed} */ n) => {
              const a = S && c.appNeedOf(n);
              return a && !S.open(a) ? a : null;
            },
            isOpen = (/** @type {BoNeed} */ n) => n.open && !shutOf(n);
          const ns = c.rec.needs.slice().sort((a, b) => (isOpen(b) ? 1 : 0) - (isOpen(a) ? 1 : 0));
          return ns.map(n => {
            const sa = shutOf(n),
              [pl, tone] = sa ? [S.label(sa), S.tone(sa)] : needState(n),
              dt = sa
                ? `closed in ${APPBRAND.name}`
                : n.open
                  ? n.answerDue
                    ? `answer due ${short(n.answerDue)}`
                    : n.received
                      ? `opened ${short(n.received)}`
                      : ""
                  : n.closed || n.end
                    ? `closed ${short(n.closed || n.end)}`
                    : "";
            return {
              open: isOpen(n),
              won: pl === "Won",
              find: [n.title, n.team, pl].join(" "),
              row: row(
                `${O01LOGO(c.K, { client: c.name, clientId: c.rec && c.rec.client ? c.rec.client.id : null, tone: "ink" }, "sm")}`,
                esc(n.title),
                esc([n.team || "No team stated", dt].filter(Boolean).join(" · ")),
                `<span class="pill t-${tone}">${pl}</span>`
              )
            };
          });
        },
        more: (hid, k) =>
          hid.every(i => !i.open)
            ? `See the ${plural(k, "past need")}: ${hid.filter(i => i.won).length} won, ${hid.filter(i => !i.won).length} lost`
            : null
      },
      contacts: {
        icon: "contact",
        title: "Contacts",
        tab: "contacts",
        find: "Find a contact",
        foot: "Esc closes. From CRM.",
        cols: ["Person", "Role", "Team", "Last contact"],
        grid: "minmax(0,1.9fr) minmax(0,1fr) minmax(0,1fr) 84px",
        add: () =>
          `<button class="btn xs" disabled data-tip="Writing to the CRM is not on yet">${ic("plus")}Add</button>`,
        fold: () => 3,
        items: c => {
          const d = c.doc().decides;
          return c.rec.contacts
            .filter(x => !x.removedAt)
            .map(x => {
              const dec = !!d[x.id],
                tag = dec ? `<span class="o01cl2-dec">decides</span>` : "";
              return {
                find: [x.name, x.role, x.department, x.email].join(" "),
                row: row(
                  av(x.name),
                  esc(x.name) + tag,
                  esc([x.role, x.department].filter(Boolean).join(" · ")),
                  `<button class="o01cl2-db" data-cl2-decide="${esc(x.id)}" aria-pressed="${dec}" data-tip="${dec ? "Remove the mark: decides" : "Mark as the one who decides"}" aria-label="${dec ? "Remove the mark: decides" : "Mark as the one who decides"}">${ic("user-check")}</button>`
                ),
                cells: [
                  `<span class="o01cl2-who">${av(x.name)}<span><b>${esc(x.name)}${tag}</b><small>${esc(x.email || "")}</small></span></span>`,
                  esc(x.role || ""),
                  esc(x.department || "No team stated"),
                  esc(x.lastContact ? short(x.lastContact) : "never")
                ]
              };
            });
        }
      },
      teams: {
        icon: "network",
        title: "Teams",
        tab: "teams",
        find: "Find a team",
        foot: "Esc closes. From CRM.",
        add: () => "",
        fold: () => 2,
        items: c =>
          c.rec.teams.map(t => ({
            find: t.name,
            row: row(
              ib("network"),
              esc(t.name),
              esc(`${plural(t.contacts, "contact")} · ${plural(t.needs, "need")} · ${t.proposals} proposed`),
              t.byOutcome && t.byOutcome.go ? `<span class="pill t-good">${t.byOutcome.go} accepted</span>` : ""
            )
          }))
      },
      placed: {
        icon: "badge-check",
        title: "Placed now",
        tab: "candidates",
        find: "Find a person",
        foot: "Esc closes. From CRM.",
        add: () => "",
        fold: () => 3,
        items: c =>
          c.rec.placed.map(p => ({
            find: [p.person.name, p.person.title, p.need.title].join(" "),
            row: row(
              av(p.person.name),
              esc(p.person.name),
              esc([p.person.title, p.need.title !== p.person.title ? p.need.title : ""].filter(Boolean).join(" · ")),
              p.until ? `<span class="pill t-good">until ${short(p.until)}</span>` : ""
            )
          }))
      }
    };
    const RIGHT = ["needs", "contacts", "teams", "placed"];
    const xBtn = (/** @type {string} */ id) =>
      `<button class="btn icon xs o01cl2-exp" data-cl2-expand="${id}" data-tip="Open in a pop-up" aria-label="Open the ${esc(CARDS[id].title)} in a pop-up">${ic("maximize-2")}</button>`;
    function cardHtml(/** @type {string} */ id, /** @type {OkCtx} */ c) {
      const d = CARDS[id],
        its = d.items(c),
        n = its.length,
        k = Math.min(n, d.fold(its)),
        open = Q.open.has(id),
        hid = its.slice(k);
      const body = !n
        ? `<div class="o01nt-none sm"><small>${id === "needs" ? "No need in the CRM yet." : id === "contacts" ? "No contact in the CRM yet." : id === "teams" ? "No team stated by the contacts." : "No one is placed now."}</small></div>`
        : `<div class="o01cl2-rows">${its
            .slice(0, k)
            .map(i => i.row)
            .join(
              ""
            )}</div>${hid.length ? `<div class="o01cl2-xtra ${open ? "open" : ""}"><div class="in">${hid.map(i => i.row).join("")}</div></div><button class="o01cl2-more" data-cl2-fold aria-expanded="${open}" data-more="${esc((d.more && d.more(hid, hid.length)) || (hid.length === 1 ? "See the 1 other" : `See the ${hid.length} others`))}">${open ? "Show less" : esc((d.more && d.more(hid, hid.length)) || (hid.length === 1 ? "See the 1 other" : `See the ${hid.length} others`))}</button>` : ""}`;
      return card(head(d.icon, d.title, n, d.add(c) + (n ? xBtn(id) : "")), body, `data-cl2-card="${id}"`);
    }
    function about(/** @type {OkCtx} */ c) {
      const cl = c.rec.client,
        own = cl.owner && cl.owner.name,
        lc = cl.lastContact,
        lcd = lc && lc.at ? `${short(lc.at)}${lc.type && lc.type.label ? ", " + lc.type.label.toLowerCase() : ""}` : "";
      const rows = [
        ["globe", "Domain", cl.domain],
        ["factory", "Sector", cl.sector],
        ["map-pin", "Town", [cl.town, cl.country].filter(Boolean).join(", ")],
        ["users", "Staff", cl.staff],
        ["git-fork", "Parent", cl.parent && cl.parent.name],
        ["user", "Owner", own],
        ["clock", "Last contact", lcd]
      ].filter(r => r[2]);
      const bo = cl.crmNumber
        ? `<div class="o01nt-pr">${ic("database")}<span class="k">CRM</span><span class="v"><span class="chip sm o01nsrc">${ic("database")}Client ${esc(cl.crmNumber)}</span></span></div>`
        : "";
      return card(
        head("list", "About this client", ""),
        `<div class="o01nt-props">${rows.map(([i, k, v]) => `<div class="o01nt-pr">${ic(i)}<span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join("")}${bo}</div>${syncLine(c)}`,
        `data-cl2-card="about"`
      );
    }
    const skRows = (/** @type {number} */ n) =>
      `<div class="o01cl2-rows">${Array.from({ length: n }, (_, i) => `<div class="o01nt-bmr sk"><span class="o01nt-sk r"></span><span class="t"><span class="o01nt-sk" style="width:${70 - i * 9}%"></span><span class="o01nt-sk s" style="width:${48 - i * 6}%"></span></span></div>`).join("")}</div>`;
    const skCard = (/** @type {string} */ icon, /** @type {string} */ title, /** @type {number} */ n) =>
      card(head(icon, title, ""), skRows(n));
    function right(/** @type {Ctx} */ c) {
      if (c.state === "loading")
        return (
          skCard("list", "About this client", 5) +
          skCard("briefcase-business", "Needs", 2) +
          skCard("contact", "Contacts", 3)
        );
      if (c.state !== "ok" || !c.rec)
        return card(
          head(
            "briefcase-business",
            `Needs of ${esc(APPBRAND.name)}`,
            c.needs.length,
            `<button class="btn xs" data-cl2-newneed>${ic("plus")}Add</button>`
          ),
          appNeedRows(c)
        );
      return about(c) + RIGHT.map(id => cardHtml(id, c)).join("");
    }
    const appNeedRows = (/** @type {Ctx} */ c) =>
      c.needs.length
        ? `<div class="o01cl2-rows">${c.needs.map(n => row(`${O01LOGO(c.K, { client: c.name, clientId: c.rec && c.rec.client ? c.rec.client.id : null, tone: "ink" }, "sm")}`, esc(n.need), esc(n.clientTeam || `Made in ${APPBRAND.name}`), (S => (S && !S.open(n) ? `<span class="pill t-${S.tone(n)}">${esc(S.label(n))}</span>` : `<span class="pill t-mute">${esc(n.state === "filled" ? "Filled" : "Searching")}</span>`))(O01NEEDSHUT) /* closed-everywhere r1 (K3): a closed need reads the Needs page's words, never "Archived" */, `data-cl2-appneed`)).join("")}</div>`
        : `<div class="o01nt-none sm"><small>No need of ${esc(APPBRAND.name)} for this client yet.</small></div>`;

    /* ================= the middle: the tab ================= */
    const stateCard = (/** @type {Ctx} */ c) => {
      const nm = esc(c.name),
        a = Q.ans || {};
      if (c.state === "pick")
        return card(
          head("building-2", `Two clients carry the name ${nm}`, (a.matches || []).length),
          `<div class="o01cl2-rows">${(a.matches || []).map(m => `<button class="o01cl2-r o01cl2-pick" data-cl2-pickrow data-cl2-id="${esc(m.id)}">${O01LOGO(c.K, { client: m.name, clientId: m.id, tone: "ink" }, "sm")}<span class="o01cl2-t"><b>${esc(m.name)}</b><small>${esc(m.town || "No town stated")} · ${esc(m.id)}</small></span>${ic("arrow-right")}</button>`).join("")}</div>`,
          `data-cl2-state="pick"`
        );
      const empty = c.state === "empty",
        generic = "The copy does not hold this record",
        why = a.reason && a.reason !== generic ? String(a.reason).replace(/\.$/, "") : "";
      /* labels-two: a client named in the address and not found gets the same plain card, one line naming the client asked for */
      if (!empty)
        return card(
          head("building-2", "Client not found", ""),
          `<div class="o01nt-none"><span class="o">${ic("search-x")}</span><b>This client was not found</b><small>${a.unnamed ? "Pick a client from the Clients list." : `There is no client named ${nm} in the CRM.`}</small><button class="btn sm" data-go="o01-clients" data-cl2-toclients>${ic("arrow-left")}Back to Clients</button></div>`,
          `data-cl2-state="missing"`
        );
      return card(
        head(empty ? "database" : "building-2", empty ? "The CRM copy is empty" : "Client not found", ""),
        `<div class="o01nt-none"><span class="o">${ic(empty ? "cloud-off" : "search-x")}</span><b>${empty ? "Nothing to show yet" : `The CRM copy does not hold ${nm}`}</b><small>${esc(why || (empty ? "" : "It appears here once an import has read it from the CRM"))}${why || !empty ? "." : ""}${c.needs.length ? ` ${plural(c.needs.length, "need")} of ${esc(APPBRAND.name)} ${c.needs.length === 1 ? "is" : "are"} listed on the right.` : ""}</small><button class="btn sm" data-cl2-newneed>${ic("plus")}New need for ${nm}</button></div>`,
        `data-cl2-state="${empty ? "empty" : "missing"}"`
      );
    };
    const loadingMid = () =>
      `<div class="o01cl2-load" data-cl2-state="loading"><div class="o01cl2-stats">${[0, 1, 2].map(() => `<section class="card o01cl2-stat"><span class="o01nt-sk" style="width:55%"></span><span class="o01nt-sk" style="width:70%;height:18px;margin-top:12px"></span><span class="o01nt-sk s" style="width:45%"></span></section>`).join("")}</div>${skCard("list-todo", "Next steps", 3)}${skCard("activity", "Latest activity", 3)}</div>`;
    const tabHtml = (/** @type {string} */ t, /** @type {Ctx} */ c) => {
      if (c.state === "loading") return loadingMid();
      if (c.state !== "ok" || !c.rec) return stateCard(c);
      const d = REG[t];
      if (!d)
        return card(
          "",
          `<div class="o01nt-none"><span class="o">${ic("construction")}</span><b>This tab is not built yet</b><small>The ${TD[t][1]} tab of the client is on its way.</small></div>`,
          `data-cl2-notbuilt="${t}"`
        );
      try {
        return d.html(c);
      } catch (e) {
        return card(
          "",
          `<div class="o01nt-none"><span class="o">${ic("triangle-alert")}</span><b>This tab did not open</b><small>${esc(String((e instanceof Error && e.message) || e))}</small></div>`
        );
      }
    };
    function mid(/** @type {Ctx} */ c, /** @type {string} */ tab) {
      return `<div class="o01cl2-panels">${TABS.map(t => `<div class="o01cl2-panel ${t === tab ? "on" : ""}" id="o01cl2-p-${t}" aria-labelledby="o01cl2-t-${t}" data-cl2-panel="${t}" role="tabpanel" ${t === tab ? `data-filled="1"` : ""}>${t === tab ? tabHtml(t, c) : ""}</div>`).join("")}</div>`;
    }

    /* ================= the Overview ================= */
    /** @type {{ [level: string]: [string, number] }} */
    const LEVEL = {
      top: ["Top", 4],
      strong: ["Strong", 3],
      average: ["Average", 2],
      low: ["Low", 1],
      none: ["No request in 12 months", 0]
    };
    function tiles(/** @type {OkCtx} */ c) {
      const cl = c.rec.client,
        out = [],
        rel = cl.relationship,
        lc = cl.lastContact && cl.lastContact.at;
      if (rel && LEVEL[rel.level]) {
        const [w, bars] = LEVEL[rel.level],
          dl = lc ? daysTo(lc) : null;
        const tip = `${plural(rel.requests12, "request")} in 12 months, ${rel.filled12} filled.${rel.place ? ` Place ${rel.place} of ${rel.of} active clients.` : ""}`;
        out.push(
          stat(
            "Relationship",
            "heart-handshake",
            `<span class="o01cl2-meter" aria-hidden="true">${[0, 1, 2, 3].map(i => `<i class="${i < bars ? "on" : ""}"></i>`).join("")}</span><span class="o01cl2-lvl${rel.level === "none" ? " long" : ""}">${w}</span>`,
            lc
              ? dl === 0
                ? "last contact today"
                : dl === -1
                  ? "last contact yesterday"
                  : `last contact ${Math.abs(dl ?? 0)} days ago`
              : "no contact noted in the CRM",
            `data-cl2-tile="relationship" data-tip="${esc(tip)}"`
          )
        );
      }
      if (typeof cl.sent === "number" && typeof cl.accepted === "number")
        out.push(
          stat(
            "Acceptance",
            "trending-up",
            cl.sent ? `${Math.round((100 * cl.accepted) / cl.sent)}%` : "–",
            cl.sent ? `${cl.accepted} of ${cl.sent} sent` : "no proposal sent yet",
            `data-cl2-tile="acceptance" data-tip="Proposals the client accepted, over proposals sent to the client"`
          )
        );
      const pn = typeof cl.placedNow === "number" ? cl.placedNow : c.rec.placed.length,
        ends = c.rec.placed
          .map(p => p.until)
          .filter(u => u && (daysTo(u) ?? 0) >= 0)
          .sort()[0];
      out.push(
        stat(
          "Placed now",
          "badge-check",
          num(pn),
          pn && ends ? `the next ends ${short(ends)}` : "no one placed now",
          `data-cl2-tile="placed" data-tip="People of the firm placed at this client whose mission has not ended"`
        )
      );
      return `<div class="o01cl2-stats">${out.join("")}</div>`;
    }
    function nextSteps(/** @type {OkCtx} */ c) {
      /** @type {string[]} */
      const its = [],
        now = Date.now();
      c.rec.needs
        .filter(n => n.open && n.answerDue && (daysTo(n.answerDue) ?? 0) >= 0)
        .sort((a, b) => ((a.answerDue ?? "") < (b.answerDue ?? "") ? -1 : 1))
        .forEach(n => {
          const d = daysTo(n.answerDue);
          its.push(
            row(
              ib("calendar-clock", "amber"),
              "Answer due from the client",
              esc(`${n.title}${n.team ? " · " + n.team : ""} · ${plural(n.proposals, "person", "people")} proposed`),
              `<span class="o01cl2-when ${(d ?? 0) <= 6 ? "due" : ""}">${long(n.answerDue)} · ${d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`}</span>`
            )
          );
        });
      c.rec.activity.rows
        .filter(a => Date.parse(a.at ?? "") > now)
        .slice(0, 2)
        .forEach(a =>
          its.push(
            row(
              ib("users", "blue"),
              esc(
                (a.type && a.type.label ? a.type.label : "Planned") +
                  (a.about && a.about.name ? ": " + a.about.name : "")
              ),
              esc(a.text || ""),
              `<span class="o01cl2-when">${long((a.at ?? "").slice(0, 10))}</span>`
            )
          )
        );
      c.rec.needs
        .filter(n => n.open && !inApp(c, n))
        .slice(0, 3)
        .forEach(n =>
          its.push(
            row(
              ib("circle-dashed"),
              `${esc(n.title)} is not started`,
              esc(
                `A request of ${short(n.received) || "an earlier day"}${n.team && !/^no team stated$/i.test(String(n.team).trim()) ? " from " + n.team : ""}, in the CRM only.`
              ),
              `<button class="btn xs" data-cl2-create="${esc(n.id)}" data-cl2-title="${esc(n.title)}">Create the need</button>`
            )
          )
        );
      return {
        n: its.length,
        html: card(
          head("list-todo", "Next steps", its.length || ""),
          its.length
            ? `<div class="o01cl2-rows wrap">${its.join("")}</div>`
            : `<div class="o01nt-none sm"><small>Nothing is due. No answer is waited for and every open request has its need.</small></div>`,
          `data-cl2-card="nextsteps"`
        )
      };
    }
    function convCard(/** @type {OkCtx} */ c) {
      const th = c.threads().filter(t => t.wait && t.mine),
        shown = th.slice(0, 3);
      return card(
        head(
          "messages-square",
          "Open conversations",
          th.length ? `${th.length} wait for you` : "",
          c.threads({ closed: true }).length
            ? `<button class="btn xs" data-cl2-quick="conversations">Open all${ic("arrow-up-right")}</button>`
            : ""
        ) /* no conversation at all: no "Open all" over the empty line */,
        shown.length
          ? `<div class="o01cl2-rows">${shown.map(t => row(av(t.name), esc(t.name) + (t.channel ? `<span class="o01cl2-via"> · ${esc(t.channel)}</span>` : ""), esc(t.last ? `${t.lastBy ? t.lastBy + ": " : ""}${t.last}` : `About ${t.need?.need}`), `<span class="pill t-info">Your turn</span>${t.time ? `<span class="o01cl2-when">${esc(t.time)}</span>` : ""}`, `data-tip="About ${esc(t.need?.need)}"`)).join("")}</div>`
          : `<div class="o01nt-none sm"><small>${c.needs.length ? "No conversation waits for you." : `No need of ${esc(APPBRAND.name)} for this client yet, so no conversation.`}</small></div>`,
        `data-cl2-card="conversations"`
      );
    }
    /** @type {{ [label: string]: string }} */
    const ACT = {
      note: "sticky-note",
      call: "phone",
      mail: "mail",
      email: "mail",
      interview: "users",
      qm: "users",
      meeting: "users",
      "to do": "list-checks"
    };
    /** @type {{ [outcome: string]: [string, string] }} */
    const OUTC = {
      go: ["badge-check", "green"],
      "declined-client": ["x", "red"],
      "declined-person": ["user-x", "red"],
      sent: ["send", "blue"],
      meeting: ["users", "blue"],
      idea: ["lightbulb", ""]
    };
    function latest(/** @type {OkCtx} */ c) {
      const a = c.rec.activity.rows
        .filter(r => inPast(r.at))
        .map(r => ({
          at: r.at,
          row: row(
            ib(ACT[String((r.type && r.type.label) || "").toLowerCase()] || "activity"),
            esc((r.type && r.type.label) || "Activity") +
              (r.about && r.about.name && r.about.kind !== "company" ? ` · ${esc(r.about.name)}` : ""),
            esc(`${r.by && r.by.name ? r.by.name + ": " : ""}${String(r.text || "").slice(0, 150)}`),
            `<span class="o01cl2-when">${short((r.at ?? "").slice(0, 10))}</span>`,
            `data-cl2-act`
          )
        }));
      const p = c.rec.proposals.rows
        .filter(r => inPast(r.at))
        .map(r => {
          const o = OUTC[r.outcome && r.outcome.class] || ["send", ""];
          return {
            at: r.at,
            row: row(
              ib(o[0], o[1]),
              `${esc(r.person.name)} · ${esc((r.outcome && r.outcome.label) || "Proposed")}`,
              esc(`${r.need.title}${r.reason ? " · " + r.reason : ""}`),
              `<span class="o01cl2-when">${short((r.at ?? "").slice(0, 10))}</span>`,
              `data-cl2-act`
            )
          };
        });
      /* a request received is a line of the Activity tab too ("Need opened"): a client with requests and no action must not read as empty here */
      const nd = c.rec.needs
        .filter(n => n.received && inPast(n.received))
        .map(n => ({
          at: n.received,
          row: row(
            ib("briefcase-business", "green"),
            `Need opened · ${esc(n.title)}`,
            esc(`${n.team && !/^no team stated$/i.test(String(n.team).trim()) ? n.team + " · " : ""}from the CRM`),
            `<span class="o01cl2-when">${short(String(n.received).slice(0, 10))}</span>`,
            `data-cl2-act`
          )
        }));
      const top = a
        .concat(p, nd)
        .sort((x, y) => Date.parse(y.at ?? "") - Date.parse(x.at ?? ""))
        .slice(0, 3);
      /* one number for the activity of a client: the count the Activity tab gives the menu (every line of its timeline), else CRM's actions */
      const actN = countOf("activity", c);
      return card(
        head(
          "activity",
          "Latest activity",
          actN == null ? c.rec.activity.total : actN,
          `<button class="btn xs" data-cl2-viewall>View all</button>`
        ),
        top.length
          ? `<div class="o01cl2-rows wrap">${top.map(x => x.row).join("")}</div>`
          : `<div class="o01nt-none sm"><small>${(actN == null ? c.rec.activity.total : actN) > 0 ? "The lines are in the Activity tab." : "No activity in the CRM for this client yet."}</small></div>`,
        `data-cl2-card="latest"`
      );
    }
    function noAppNeed(/** @type {OkCtx} */ c) {
      const open = c.rec.needs
          .filter(n => n.open)
          .sort((a, b) => String(b.received || "").localeCompare(String(a.received || ""))),
        k = open.length;
      /* review-fix-c (C10): a client whose needs are all past is never told it has none: one line, the count the Needs tab gives (its past needs, won and
       lost by CRM's state, code 1 = won, as the Activity tab reads it), and the way to the Needs tab */
      const sp = REG.needs && typeof REG.needs.split === "function" ? REG.needs.split(c) : null;
      if (sp && !sp.open && sp.past) {
        const n = sp.past,
          words = [
            sp.won ? `${sp.won} won` : "",
            sp.lost ? `${sp.lost} lost` : "",
            sp.shut ? `${sp.shut} closed in ${esc(APPBRAND.name)}` : ""
          ].filter(Boolean);
        const how = !words.length ? "" : n === 1 ? `, ${words[0].replace(/^1 /, "")}` : `: ${words.join(", ")}`;
        return `<section class="card" data-e29-empty="client" data-cl2-state="pastonly" style="--i:1"><div class="e29-s"><div><span class="tile">${ic("briefcase")}</span><h3 data-cl2-pastline>No open need. ${n === 1 ? "1 past need" : `${n} past needs`}${how}.</h3><div class="e29-acts"><button class="btn" data-cl2-quick="needs">${ic("briefcase-business")}Open the Needs tab</button><button class="btn" data-cl2-newneed>${ic("plus")}New need</button></div></div></div></section>`;
      }
      return `<section class="card" data-e29-empty="client" data-cl2-state="noneed" style="--i:1"><div class="e29-s"><div><span class="tile">${ic("briefcase")}</span><h3>${k || (sp && (sp.open || sp.past)) ? `No need in ${esc(APPBRAND.name)} yet` : "No need for this client yet"}</h3><p>${k ? `The CRM holds ${k === 1 ? "1 open request" : `${k} open requests`} for this client.` : "The CRM holds no open request for this client."}</p><div class="e29-acts">${k ? `<button class="btn pri" data-cl2-create="${esc(open[0].id)}" data-e29-cstart>${ic("database")}Start from one of its requests</button>` : ""}<button class="btn ${k ? "" : "pri"}" data-cl2-newneed>${ic("plus")}New need</button></div></div></div></section>`;
    }
    function overview(/** @type {OkCtx} */ c) {
      if (!c.needs.length && c.X && c.X.real) return tiles(c) + noAppNeed(c) + latest(c);
      const noNeed = !c.rec.needs.length && !c.needs.length;
      const steps = noNeed ? null : nextSteps(c);
      return (
        tiles(c) +
        (noNeed
          ? card(
              head("briefcase-business", "Needs", ""),
              `<div class="o01nt-none" data-cl2-state="noneed"><span class="o">${ic("briefcase")}</span><b>No need yet</b><small>Neither CRM nor ${esc(APPBRAND.name)} holds a need for ${esc(c.name)}. Start one, and its funnel, its people and its conversations appear here.</small><button class="btn sm pri" data-cl2-newneed>${ic("plus")}New need for ${esc(c.name)}</button></div>`
            )
          : steps?.html + convCard(c)) +
        latest(c)
      );
    }
    /* ================= the pop-up of a right card ================= */
    function popHtml(/** @type {string} */ id, /** @type {OkCtx} */ c) {
      const d = CARDS[id],
        its = d.items(c);
      const body = d.cols
        ? `<div class="o01cl2-th" style="grid-template-columns:${d.grid}">${d.cols.map(x => `<span>${x}</span>`).join("")}</div>${its.map(i => `<div class="o01cl2-tr" data-cl2-prow data-find="${esc(norm(i.find))}" style="grid-template-columns:${d.grid}">${(i.cells || []).map(x => `<span>${x}</span>`).join("")}</div>`).join("")}`
        : its
            .map(i =>
              i.row.replace('class="o01cl2-r"', `class="o01cl2-r" data-cl2-prow data-find="${esc(norm(i.find))}"`)
            )
            .join("");
      return popup({
        id,
        icon: d.icon,
        title: d.title,
        count: its.length,
        find: d.find,
        body: its.length ? body : `<div class="o01nt-none sm"><small>Nothing to list.</small></div>`,
        foot: d.foot,
        actions: `${d.add(c)}<button class="btn sm" data-cl2-pop-tab="${d.tab}">${ic("arrow-up-right")}Open the tab</button>`
      });
    }
    const closePop = () => {
      const p = document.querySelector(".o01ov[data-cl2-pop]"),
        id = Q.pop;
      if (!p) {
        Q.pop = null;
        return false;
      }
      p.remove();
      Q.pop = null;
      const b = id && one(document, `[data-cl2-expand="${id}"]`);
      if (b) b.focus({ preventScroll: true });
      return true;
    };
    function openPop(/** @type {Element} */ root, /** @type {string} */ id) {
      closePop();
      const c = ctx();
      if (!CARDS[id] || !c.rec) return;
      Q.pop = id;
      root.insertAdjacentHTML("beforeend", popHtml(id, c));
      c.K.icons();
      const p = must(root, ".o01ov[data-cl2-pop]", HTMLElement);
      p.addEventListener("keydown", e => {
        if (e.key === "Escape") {
          e.stopPropagation();
          e.preventDefault();
          closePop();
        }
      });
      p.addEventListener("mousedown", e => {
        if (e.target === p) closePop();
      });
      setTimeout(() => {
        const f = one(p, "[data-cl2-find]");
        if (f && document.querySelector(".o01ov[data-cl2-pop]") === p) f.focus({ preventScroll: true });
      }, 40);
    }
    function findIn(/** @type {Element} */ pop, /** @type {string} */ q) {
      const t = norm(q);
      let n = 0;
      qsa(pop, "[data-cl2-prow]").forEach(r => {
        const ok = !t || (r.dataset.find || "").includes(t);
        r.hidden = !ok;
        if (ok) n++;
      });
      const cnt = pop.querySelector("header .cnt"),
        all = pop.querySelectorAll("[data-cl2-prow]").length;
      if (cnt) cnt.textContent = t ? `${n} of ${all}` : String(all);
      let e = pop.querySelector(".o01cl2-pnone");
      if (!n && !e)
        pop
          .querySelector(".o01cl2-pbody")
          ?.insertAdjacentHTML(
            "beforeend",
            `<div class="o01nt-none sm o01cl2-pnone"><small>Nothing matches.</small></div>`
          );
      if (n && e) e.remove();
    }

    /* ================= actions ================= */
    const setUrlTab = (/** @type {string} */ t) => {
      try {
        const u = new URL(location.href);
        if (t === "overview") u.searchParams.delete("tab");
        else u.searchParams.set("tab", t);
        if (u.href !== location.href) history.replaceState(history.state, "", u);
      } catch (e) {
        /* no address change */
      }
    };
    function mountTab(/** @type {HTMLElement} */ panel, /** @type {string} */ t, /** @type {Ctx} */ c) {
      const d = REG[t];
      if (d && typeof d.mount === "function" && c.state === "ok" && c.rec) {
        try {
          d.mount(panel, c);
        } catch (e) {
          console.info("[app client] the tab " + t + " did not mount: " + e);
        }
      }
    }
    function setTab(/** @type {Element | null} */ root, /** @type {string} */ t) {
      if (!root || !TABS.includes(t)) return false;
      const c = ctx(),
        old = root.querySelector(".o01cl2-panel.on"),
        nw = one(root, `[data-cl2-panel="${t}"]`);
      if (!nw) return false;
      if (old === nw) {
        setUrlTab(t);
        return true;
      }
      closePop();
      if (!nw.dataset.filled) {
        nw.innerHTML = tabHtml(t, c);
        nw.dataset.filled = "1";
        c.K.icons();
        mountTab(nw, t, c);
        phoneLabels(nw);
      }
      if (t !== "candidates") dockClose(); /* review-fix-c (C6): the docked person belongs to the Candidates list */
      if (old) old.classList.remove("on", "o01-keep");
      nw.classList.remove("o01-keep");
      nw.classList.add("on");
      Q.tab =
        t; /* the kit marks a panel that stayed open over a redraw "o01-keep" (no replay); a panel a person comes back to rises in like the others */
      qsa(root, "[data-cl2-tab]").forEach(b => {
        const on = b.dataset.cl2Tab === t;
        b.classList.toggle("on", on);
        b.setAttribute("aria-selected", String(on));
      });
      /* review-fix-c (C11): a new tab starts at the top: no scroll is kept from the tab before (its own column and every scroller around the page) */
      nw.scrollTop = 0;
      /** @type {Element | null} */
      let e = root;
      for (; e && e !== document.body; e = e.parentElement) if (e.scrollTop) e.scrollTop = 0;
      if (document.scrollingElement && document.scrollingElement.scrollTop) document.scrollingElement.scrollTop = 0;
      placeMark(root);
      setUrlTab(t);
      return true;
    }
    function fold(/** @type {Element} */ root, /** @type {string} */ id) {
      const cd = one(root, `[data-cl2-card="${id}"]`),
        x = cd && one(cd, ".o01cl2-xtra"),
        b = cd && one(cd, "[data-cl2-fold]");
      if (!x || !b) return;
      const on = !x.classList.contains("open");
      x.classList.toggle("open", on);
      on ? Q.open.add(id) : Q.open.delete(id);
      b.setAttribute("aria-expanded", String(on));
      b.textContent = on ? "Show less" : (b.dataset.more ?? null);
    }
    function newNeed(/** @type {Ctx} */ c) {
      shared.O01NNPICK = { client: c.name };
      c.K.go("o01-newneed");
    }
    /* the pick New need reads for a request of CRM: id = CRM's own number of the request (the copy's id without its kind), t, c, d, place;
     sample = its place among the sample requests when it is one. One rule for the Overview and the tabs (ctx.pickOf). */
    /** @returns {NonNullable<import("../../../src/screen-types.ts").Shared["O01NNPICK"]>} */
    const pickOf = (/** @type {Ctx} */ c, /** @type {BoNeed} */ bn) => {
      const i = (c.X.crm || []).findIndex(r => norm(r.t) === norm(bn.title) && norm(r.c) === norm(c.name)),
        tm = bn.team && !/^no team stated$/i.test(String(bn.team).trim()) ? String(bn.team) : null,
        /** @type {NonNullable<import("../../../src/screen-types.ts").Shared["O01NNPICK"]>} */
        pick = {
          client: c.name,
          id: String(bn.id).replace(/^\D+/, ""),
          t: bn.title,
          c: c.name,
          d: "",
          place: bn.place || null,
          team: tm
        };
      if (i >= 0) pick.sample = i;
      return pick;
    };
    function onClick(/** @type {MouseEvent} */ e) {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const nn = t.closest("[data-cl2-newneed]");
      if (nn && here()) {
        e.preventDefault();
        return newNeed(ctx());
      }
      const root = t.closest(".o01cl2");
      if (!root) return;
      /** @type {HTMLElement | null} */
      let el;
      if ((el = near(e, "[data-cl2-tab]"))) return setTab(root, el.dataset.cl2Tab ?? "");
      if ((el = near(e, "[data-cl2-fold]")))
        return fold(root, el.closest("[data-cl2-card]")?.getAttribute("data-cl2-card") ?? "");
      if ((el = near(e, "[data-cl2-expand]"))) return openPop(root, el.dataset.cl2Expand ?? "");
      if (t.closest("[data-cl2-pop-x]")) return closePop();
      if ((el = near(e, "[data-cl2-pop-tab]"))) {
        closePop();
        return setTab(root, TABS.includes(el.dataset.cl2PopTab ?? "") ? (el.dataset.cl2PopTab ?? "") : "overview");
      }
      if ((el = near(e, "[data-cl2-quick]"))) {
        const k = el.dataset.cl2Quick ?? "";
        return k === "people" ? K0().go("o01-people") : setTab(root, k);
      }
      if (t.closest("[data-cl2-viewall]")) return setTab(root, "activity");
      if (t.closest("[data-cl2-syncnow]")) return syncNow();
      if ((el = near(e, "[data-cl2-create]"))) {
        const c = ctx(),
          cid = el.dataset.cl2Create,
          bn = c.rec && c.rec.needs.find(n => n.id === cid);
        if (!bn) return;
        /* the pick New need reads: id, t, c, d, place for the real copy, sample (an index of the sample requests) for the invented one; the client alone when neither is known */
        shared.O01NNPICK = pickOf(c, bn);
        return c.K.go("o01-newneed");
      }
      if ((el = near(e, "[data-cl2-pickrow]")))
        return K0().go("o01-client", null, "client=" + encodeURIComponent(el.dataset.cl2Id ?? ""));
      if ((el = near(e, "[data-cl2-decide]"))) {
        const c = ctx(),
          d = c.doc(),
          id = el.dataset.cl2Decide ?? "";
        if (d.decides[id]) delete d.decides[id];
        else d.decides[id] = true;
        c.saveDoc();
        /* pages-client (judge client 4, line 8): ONE source of truth. The mark is drawn by the right column, the Contacts tab and the Teams tab, and a tab
         is built once per drawing of the page; so the page is drawn again from the one document, as the Contacts tab's own button does
         (client-tabs-records.js), and the three agree at once, both ways. The button is in the right column only (the pop-up has none). */
        c.redraw();
        const nb = one(document, `#view [data-cl2-card="contacts"] [data-cl2-decide="${CSS.escape(id)}"]`);
        if (nb) nb.focus({ preventScroll: true });
        return;
      }
    }
    document.addEventListener("click", onClick);
    /* on a phone a table's row is a card: each cell after the first carries the name of its column (data-ph-l), shown above its value */
    function phoneLabels(/** @type {Element | null} */ el) {
      if (!el || !matchMedia("(max-width:760px)").matches) return;
      el.querySelectorAll(".o01cl2-th").forEach(th => {
        const ls = [...th.children].map(s => (s.textContent ?? "").trim());
        /* a row with more cells than the head (a cell the wide table shows only in its narrow form) is matched from its end */
        for (let r = th.nextElementSibling; r; r = r.nextElementSibling) {
          if (!r.classList.contains("o01cl2-tr")) continue;
          const off = Math.max(0, r.children.length - ls.length);
          [...r.children].forEach((s, i) => {
            const l = ls[i - off];
            if (i - off > 0 && l) s.setAttribute("data-ph-l", l);
          });
        }
      });
    }
    /* a top bar action on a phone clicks the head's own quick button; the window crossing 760 px draws the page again */
    document.addEventListener("click", e => {
      const b = near(e, "[data-cl2-px]");
      if (!b) return;
      const q = one(document, `#view .o01cl2-acts [data-cl2-quick="${b.dataset.cl2Px}"]`);
      if (q) {
        e.stopPropagation();
        q.click();
      }
    });
    if (typeof window.matchMedia === "function")
      matchMedia("(max-width:760px)").addEventListener("change", () => {
        if (here() && APP) APP.redraw();
      });
    document.addEventListener("input", e => {
      const f = field(e, "[data-cl2-find]"),
        ov = f && f.closest(".o01ov");
      if (f && ov) findIn(ov, f.value);
    });

    /* ================= the contract of the other tabs ================= */
    O01CLIENT = {
      TABS: TABS.slice(),
      LABELS: Object.fromEntries(TABS.map(t => [t, { label: TD[t][1], icon: TD[t][0] }])),
      register(id, def) {
        if (!TABS.includes(id) || !def || typeof def.html !== "function") return false;
        REG[id] = def;
        return true;
      },
      has: id => !!REG[id],
      ctx,
      parts: PARTS
    };
    O01CLIENT.register("overview", { html: overview, count: () => null });

    reg("o01-client", {
      title: "Client",
      icon: "building-2",
      crumbs: (/** @type {App} */ K) =>
        `<a data-go="o01-clients">Clients</a>${K.ic("chevron-right")}<b>${K.esc(nameOf())}</b>`,
      /* on a phone the head's quick buttons go in the top bar's "more actions" sheet */
      acts: (/** @type {App} */ K) =>
        `<button class="btn pri" data-cl2-newneed="top">${K.ic("plus")}<span class="lbl">New need</span></button>${
          matchMedia("(max-width:760px)").matches
            ? [
                ["notes", "sticky-note", "Notes"],
                ["conversations", "messages-square", "Conversations"],
                ["people", "user-plus", "Find people"]
              ]
                .map(
                  ([k, i, t]) =>
                    `<button class="btn" data-cl2-px="${k}">${K.ic(i)}<span class="lbl">${t}</span></button>`
                )
                .join("")
            : ""
        }`,
      html(/** @type {App} */ K) {
        const X = data(K);
        ensure(K);
        Q.tab = tabOfUrl();
        const c = ctx();
        return `<div class="o01 o01cl2" data-cl2-root><div class="o01cl2-grid"><aside class="o01cl2-left">${idcard(c)}${menu(c, Q.tab)}</aside><section class="o01cl2-mid">${mid(c, Q.tab)}</section><aside class="o01cl2-right">${right(c)}</aside></div>${Q.pop && c.rec && CARDS[Q.pop] ? popHtml(Q.pop, c) : ""}</div>`;
      },
      mount(root, /** @type {App} */ K) {
        const el = root.querySelector(".o01cl2") || root;
        Q.root = el;
        const c = ctx(),
          panel = one(el, ".o01cl2-panel.on");
        placeMark(el, true);
        if (panel) mountTab(panel, Q.tab, c);
        const p = one(el, ".o01ov[data-cl2-pop]");
        if (p) {
          p.addEventListener("keydown", e => {
            if (e.key === "Escape") {
              e.stopPropagation();
              e.preventDefault();
              closePop();
            }
          });
        }
        setUrlTab(Q.tab);
        if (D.id && Q.tab === "candidates") dockDraw();
        else D.id = null;
        phoneLabels(el);
      },
      esc() {
        return closePop() || dockClose();
      },
      key(k, e, /** @type {App} */ K) {
        if (
          e.shiftKey ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey ||
          !/^[1-9]$/.test(k) ||
          document.querySelector(".o01ov[data-cl2-pop]")
        )
          return false;
        return setTab(Q.root || document.querySelector("#view .o01cl2"), TABS[+k - 1]) || false;
      }
    });
  })();
}
