/* This is the most important part of the whole app"). A search of the firm's own database (source "CRM", real mode,
   inside a need) gets two ways: "Best matches" (the measured model: POST /api/v3/copy/match, server/app/routes/v3/copy-match.mjs)
   and "Words" (today's text search of screen-searches.js, unchanged). screen-searches.js calls this file through a few seam lines
   (WIRING.md of the lane): load (the stored fields), the switch, the Run branch, the bar, the Match column, the order of the rows.
   O01SO: hook(h), on(K, S), best(K, S), load(S, it), sw(K, S), run(K, S), bar(K, S), cols(K, S), order(K, S).
   The route's answer read: available, reason, building, retryAfterMs, indexed.people, indexed.withCv, total, people[] (the line of
   copy/people: id and what X.crm.toPerson reads; rank, hasCv, reasons). Nothing else is read. No vendor call, no AI call, no paid read.
   Kind: the switch "Candidates | On the bench" sends kind "candidate" | "consultant" (the route keeps people whose id starts "candidate:" or
   "resource:", match.mjs line 9 and index.mjs line 28: the bench is the firm's consultants, CRM's resources). */
/** @import { App, CrmLine, Need, Person, Search, SearchCol, SearchRec } from "../../../src/screen-types.ts" */
/** @typedef {CrmLine & { rank?: number, hasCv?: boolean, reasons?: string[] }} MatchLine */
/** @typedef {{ available?: boolean, building?: boolean, retryAfterMs?: number, reason?: string, total?: number, indexed?: { people?: number, withCv?: number }, people?: MatchLine[], _st?: number, _err?: unknown }} MatchAnswer */
/** @typedef {{ put: (K: App, S: SearchRec, keys: (keyof SearchRec)[]) => void, redraw: (K: App) => void, clock: () => string, read: (K: App, S: SearchRec) => void, cur: () => SearchRec | null, words?: (K: App, S: SearchRec) => unknown }} OwnSeam */
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";

/**
 * @type {{
 *   hook: (h: OwnSeam) => void, on: (K: App, S: SearchRec) => boolean, best: (K: App, S: SearchRec) => boolean,
 *   avail: (S: SearchRec) => boolean, load: (S: SearchRec, it: Partial<Search>) => void, sw: (K: App, S: SearchRec) => string,
 *   strip: (K: App, S: SearchRec) => string[], LEFT_OUT: string[], findFit: (card: HTMLElement | null) => void,
 *   run: (K: App, S: SearchRec) => Promise<void>, bar: (K: App, S: SearchRec) => string, cols: (K: App, S: SearchRec) => SearchCol[],
 *   order: (K: App, S: SearchRec) => ((a: Person, b: Person) => number) | null, REASONS: { [code: string]: string }
 * }}
 */
export let O01SO;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const API = "/api/v3/copy/match",
      PAGE = 50,
      EXCEPT_MAX = 500,
      WAIT_MAX = 30000;
    /* the reasons the model can give (server/app/match/model.mjs CODES) -> what a recruiter reads; a code with no phrase is not shown */
    /** @type {{ [code: string]: string }} */
    const REASONS = {
      title_match: "Same job title words",
      skills_match: "Skills and experience match",
      same_company: "Proposed to this client",
      proposed_before: "Proposed for another need",
      action_recent: "In touch this year",
      employee: "The firm's consultant"
    };
    /** @type {string[]} */
    const LEFT_OUT = [];
    /** @type {OwnSeam | null} */
    let H = null; /* the seam of screen-searches.js: { put(K, S, keys), redraw(K), clock(), read(K, S), cur() } */
    const ST = new Map(); /* per search item place (S.at): { k: "ask" | "building" | "fail" | "off", msg, t0 } */
    const X = (/** @type {App} */ K) => {
      if (!shared.O01) throw new Error("the needs document is not built yet");
      return shared.O01(K);
    };
    /** @type {{ [ch: string]: string }} */
    const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    const esc = (/** @type {unknown} */ s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ENT[c]);
    const fmt = (/** @type {unknown} */ n) => Number(n).toLocaleString("en-GB");
    const on = (/** @type {App} */ K, /** @type {SearchRec} */ S) => {
      const x = X(K);
      return !!(x && x.real && S && S.src === "CRM" && x.open);
    };
    /* "Any time" is bkind "candidates" (screen.js avKind). omode keeps its meaning. */
    const avail = (/** @type {SearchRec} */ S) =>
      !!S && (["bench", "soon", "bench-soon"].includes(S.bkind ?? "") || !!S.bdays);
    const best = (/** @type {App} */ K, /** @type {SearchRec} */ S) => on(K, S) && S.omode === "best" && !avail(S);
    /* M7: the fields kept with the search's item; a search stored before this change (no omode, with its list) opens as Words */
    function load(/** @type {SearchRec} */ S, /** @type {Partial<Search>} */ it) {
      S.omode = it.omode === "best" || it.omode === "words" ? it.omode : Array.isArray(it.blines) ? "words" : "best";
      S.ocv = it.ocv === true;
      S.omatch = it.omatch && typeof it.omatch === "object" ? it.omatch : null;
      S.oidx = it.oidx && typeof it.oidx === "object" ? it.oidx : null;
      /* the stored lines of a Best matches list (screen-searches.js keeps the people of the lines, not the lines: Show more and the foot need them) */
      S.olines = S.omode === "best" && Array.isArray(it.blines) ? it.blines.slice() : null;
    }
    const linesOf = (/** @type {SearchRec} */ S) => S.blines || S.olines || [];
    /** @type {(keyof SearchRec)[]} */
    const KEYS = ["omode", "ocv", "omatch", "oidx", "blines", "btotal", "bpage", "last", "found"];
    /* M2: the switch, and the toggle "Only with a CV" (Best matches only) */
    function sw(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      if (!on(K, S)) return "";
      const av = avail(S),
        m = av || S.omode === "words" ? "words" : "best";
      return (
        `<span class="o01seg o01so-sw" data-so-sw>${[
          ["best", "Best matches"],
          ["words", "Words"]
        ]
          .map(
            ([k, l]) =>
              `<button class="${m === k ? "on" : ""}" data-so-mode="${k}"${k === "best" && av ? ` disabled aria-disabled="true" data-so-noav data-tip="Best matches does not use availability yet"` : ""}>${l}</button>`
          )
          .join("")}</span>` +
        (m === "best"
          ? `<label class="o01so-cv" data-so-cvl><input type="checkbox" data-so-cv ${S.ocv ? "checked" : ""}><span>Only with a CV</span></label>`
          : "")
      );
    }
    function strip(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      if (!on(K, S)) return [];
      const out = [sw(K, S)];
      if (best(K, S) && S.omatch && S.oidx && Number.isFinite(S.oidx.people))
        out.push(
          `<span class="o01sk-c o01so-from" data-so-from>${K.ic("database")}<span>Ranked from ${fmt(S.oidx.people)} people in your database${S.ocv && Number.isFinite(S.oidx.withCv) ? ` · ${fmt(S.oidx.withCv)} with a CV` : ""}</span></span>`
        );
      return out;
    }
    const kindOf = (/** @type {SearchRec} */ S) => (S.bkind === "bench" ? "consultant" : "candidate");
    function body(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {string[]} */ except) {
      const x = X(K),
        /** @type {Need & { text?: string }} */
        n = x.open || {},
        t = (/** @type {unknown} */ v) => (typeof v === "string" ? v.trim() : "");
      /** @type {{ title: string, text: string, spec: { [key: string]: never }, date: string, withCv: boolean, kind: string, limit: number, companyId?: string, needId?: string, exceptIds?: string[] }} */
      const b = {
        title: (t(n.need) || "Need").slice(0, 300),
        text: (t(n.jobText) || t(n.text)).slice(0, 20000),
        spec: {} /* the need holds no stored keyword answer in this commit (data.js, screen-newneed.js: no such field): an empty object, as the contract says */,
        date: new Date().toISOString(),
        withCv: !!S.ocv,
        kind: kindOf(S),
        limit: PAGE
      };
      if (n.clientId != null && /^(company:)?\d+$/.test(String(n.clientId))) b.companyId = String(n.clientId);
      if (typeof n.boId === "string" && /^opportunity:\d+$/.test(n.boId)) b.needId = n.boId;
      if (except.length) b.exceptIds = except;
      return b;
    }
    const lineOf = (/** @type {MatchLine} */ p) => {
      const l = { ...p };
      delete l.rank;
      delete l.hasCv;
      delete l.reasons;
      return l;
    };
    /* M3, M5: one call (and its waits while the index is built); more = the next 50 with the shown ids left out */
    async function run(/** @type {App} */ K, /** @type {SearchRec} */ S, /** @type {boolean} */ more) {
      const at = S.at,
        had = more ? linesOf(S) : [],
        except = had.map(l => l.id).filter(Boolean);
      if (except.length >= EXCEPT_MAX) return;
      const t0 = Date.now();
      ST.set(at, { k: "ask", t0 });
      H && H.redraw(K);
      for (;;) {
        /** @type {MatchAnswer | null} */
        let a = null;
        try {
          const r = await fetch(API, {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body(K, S, except))
          });
          a = r.ok ? await r.json() : { _st: r.status, _err: await r.json().catch(() => null) };
        } catch (e) {
          a = null;
        }
        if (a && a.available === true && a.building === true) {
          if (Date.now() - t0 >= WAIT_MAX) {
            ST.set(at, { k: "fail" });
            H && H.redraw(K);
            return;
          }
          ST.set(at, { k: "building", t0 });
          H && H.redraw(K);
          await new Promise(ok => setTimeout(ok, Math.min(Math.max(Number(a.retryAfterMs) || 2000, 250), 5000)));
          continue;
        }
        if (a && a.available === false) {
          ST.set(at, { k: "off", msg: a.reason || "the CRM copy is off" });
          H && H.redraw(K);
          return;
        }
        if (!a || !Array.isArray(a.people)) {
          ST.set(at, { k: "fail" });
          H && H.redraw(K);
          return;
        } /* M8: an error keeps the list already shown */
        const x = X(K),
          seen = new Set(except),
          add = a.people.filter(p => p && p.id && !seen.has(p.id));
        /** @type {NonNullable<SearchRec["omatch"]>} */
        const om = more && S.omatch ? { ...S.omatch } : {};
        add.forEach(p => {
          om[p.id] = {
            r: typeof p.rank === "number" && Number.isInteger(p.rank) ? p.rank + except.length : null,
            k: Array.isArray(p.reasons) ? p.reasons.filter(c => typeof c === "string").slice(0, 3) : [],
            cv: p.hasCv === true
          };
        });
        S.blines = [...had, ...add.map(lineOf)];
        S.omatch = om;
        S.btotal = Number.isFinite(Number(a.total)) ? Number(a.total) + (more ? 0 : 0) : S.blines.length;
        S.bpage = 1;
        S.oidx =
          a.indexed && Number.isFinite(Number(a.indexed.people))
            ? {
                people: Number(a.indexed.people),
                withCv: Number.isFinite(Number(a.indexed.withCv)) ? Number(a.indexed.withCv) : null
              }
            : null;
        if (more && Number.isFinite(Number(a.total)))
          S.btotal = Number(a.total) + except.length; /* the route counts the people left after exceptIds */
        S.last = H && H.clock ? H.clock() : S.last; /* the page's own clock line */
        S.people = S.blines.map(l => K.P.find(p => p && p.bo && p.bo.id === l.id) || x.crm.toPerson(l));
        S.found = S.people.length;
        S.pool = S.btotal;
        ST.delete(at);
        if (H) {
          H.put(K, S, KEYS);
          if (H.read) H.read(K, S); /* each listed person is read in full and scored, as a Words list is */
          H.redraw(K);
        }
        return;
      }
    }
    /* M3, M5, M6, M8: the lines above and under the list */
    function bar(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const s = ST.get(S.at) || {},
        n = linesOf(S).length,
        ln = (/** @type {string} */ ic, /** @type {string} */ t, /** @type {string} */ x, /** @type {string} */ a) =>
          `<div class="o01sr-berr o01so-ln" ${a}>${K.ic(ic)}<span>${t}</span>${x || ""}</div>`;
      if (s.k === "ask") return ln("database", "Asking your database", "", "data-so-asking");
      if (s.k === "building")
        return ln("hourglass", "Preparing your database for the first search", "", "data-so-building");
      if (s.k === "off")
        return ln(
          "circle-alert",
          `The CRM did not answer: ${esc(s.msg)}`,
          `<button class="btn sm" data-so-retry>${K.ic("rotate-cw")}Try again</button>`,
          "data-so-off"
        );
      const fail =
        s.k === "fail"
          ? ln(
              "circle-alert",
              "Your database did not answer",
              `<button class="btn sm" data-so-retry>${K.ic("rotate-cw")}Try again</button>`,
              "data-so-fail"
            )
          : "";
      if (!S.omatch) return fail;
      if (!n)
        return (
          fail +
          ln(
            "search",
            "No match in your database for this need",
            `<button class="lnk" data-so-mode="words">Search with words</button>`,
            "data-so-none"
          )
        );
      const foot =
        n >= EXCEPT_MAX && (S.btotal ?? 0) > n
          ? ln(
              "info",
              `${fmt(n)} of ${fmt(S.btotal)} best matches · the first ${fmt(EXCEPT_MAX)} are the most that can be shown`,
              "",
              "data-so-max"
            )
          : `<div class="o01sr-berr o01so-ln" data-so-foot><span>${fmt(n)} of ${fmt(S.btotal)} best matches</span>${(S.btotal ?? 0) > n ? `<button class="btn sm" data-so-more>${K.ic("chevron-down")}Show more</button>` : ""}</div>`;
      return fail + foot;
    }
    /* M4: the Match cell: the rank and up to three reasons in words, a CV chip */
    function cols(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const om = S.omatch;
      if (!best(K, S) || !om) return [];
      return [
        {
          id: "match",
          l: "Match",
          w: "196px",
          td: (/** @type {Person} */ p) => {
            const m = p && p.bo && om[String(p.bo.id)];
            if (!m) return `<span class="o01na">Not ranked</span>`;
            const rs = (m.k || []).map(c => REASONS[c]).filter(Boolean);
            return `<span class="o01so-m" data-so-match><span class="o01so-mh"><span class="o01so-rk num" data-so-rank data-tip="Rank among the best matches">${m.r != null ? m.r : ""}</span>${m.cv ? `<span class="chip sm o01so-cvc" data-so-cvchip>${K.ic("file-text")}CV</span>` : ""}</span>${rs.length ? `<span class="o01so-rs" data-so-reasons>${rs.map(t => `<small data-so-reason>${esc(t)}</small>`).join("")}</span>` : ""}</span>`;
          }
        }
      ];
    }
    /* M4: rank order (a person the route did not rank goes last) */
    function order(/** @type {App} */ K, /** @type {SearchRec} */ S) {
      const om = S.omatch;
      if (!best(K, S) || !om) return null;
      const r = (/** @type {Person} */ p) => {
        const m = p && p.bo && om[String(p.bo.id)];
        return m && typeof m.r === "number" && Number.isFinite(m.r) ? m.r : 1e9;
      };
      return (/** @type {Person} */ a, /** @type {Person} */ b) => r(a) - r(b);
    }
    /* With room the box shows as before. No new key. */
    /** @type {HTMLElement | null} */
    let FCARD = null;
    /* the first HTML element under `r` that the selector names, or null */
    const q1 = (/** @type {ParentNode} */ r, /** @type {string} */ sel) => {
      const m = r.querySelector(sel);
      return m instanceof HTMLElement ? m : null;
    };
    function findFit(/** @type {HTMLElement | null} */ card) {
      const mh = card && q1(card, ".mh"),
        lab = mh && q1(mh, "label.o01pf"),
        inp = lab && lab.querySelector("[data-sr-find]"),
        fl = mh && q1(mh, "[data-sr-filters]");
      if (!lab || !(inp instanceof HTMLInputElement)) return;
      FCARD = card;
      const open = lab.classList.contains("o01so-fon") || !!inp.value;
      if (fl && !fl.__soMo) {
        fl.__soMo = true;
        let q = 0;
        new MutationObserver(() => {
          cancelAnimationFrame(q);
          q = requestAnimationFrame(() => {
            if (card.isConnected) findFit(card);
          });
        }).observe(fl, { childList: true, subtree: true, characterData: true });
      } /* a counter that grows refits the bar */
      lab.classList.remove("o01so-fcol", "o01so-fon");
      lab.removeAttribute("data-tip");
      lab.removeAttribute("role");
      lab.removeAttribute("tabindex");
      if (getComputedStyle(lab).display === "none")
        return; /* a docked panel hides the box (lane-searches.css): nothing to fold */
      const lastR = fl
        ? [...fl.querySelectorAll("button")]
            .filter(x => x.offsetWidth)
            .reduce((m, x) => Math.max(m, x.getBoundingClientRect().right), 0)
        : 0;
      if (!(lastR > lab.getBoundingClientRect().left - 4)) return;
      lab.classList.add("o01so-fcol");
      if (open) lab.classList.add("o01so-fon");
      else {
        lab.dataset.tip = "Find a person";
        lab.setAttribute("role", "button");
        lab.setAttribute("tabindex", "0");
      }
      {
        const cb = mh.querySelector("[data-sr-cols]"),
          lr = lab.getBoundingClientRect(),
          room = cb ? Math.floor(cb.getBoundingClientRect().left - lr.left - 8) : 210,
          W = 210;
        if (room >= 150) {
          lab.style.setProperty("--so-w", Math.min(room, 260) + "px");
          lab.style.setProperty("--so-x", "-1px");
        } else {
          lab.style.setProperty("--so-w", W + "px");
          lab.style.setProperty("--so-x", lr.width - W + "px");
        }
      }
      if (lab.__so) return;
      lab.__so = true;
      const shut = () => {
        if (inp.value) return;
        lab.classList.remove("o01so-fon");
        if (lab.classList.contains("o01so-fcol")) {
          lab.dataset.tip = "Find a person";
          lab.setAttribute("role", "button");
          lab.setAttribute("tabindex", "0");
        }
      };
      const openIt = () => {
        if (!lab.classList.contains("o01so-fcol") || lab.classList.contains("o01so-fon")) return;
        lab.classList.add("o01so-fon");
        lab.removeAttribute("data-tip");
        lab.removeAttribute("role");
        lab.removeAttribute("tabindex");
        inp.focus();
      };
      lab.addEventListener("click", openIt);
      lab.addEventListener("keydown", e => {
        if ((e.key === "Enter" || e.key === " ") && e.target === lab) {
          e.preventDefault();
          openIt();
        }
      });
      inp.addEventListener("keydown", e => {
        if (e.key === "Escape" && lab.classList.contains("o01so-fon")) {
          e.stopPropagation();
          e.preventDefault();
          inp.value = "";
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          lab.classList.remove("o01so-fon");
          inp.blur();
          shut();
        }
      });
      inp.addEventListener("blur", () => setTimeout(shut, 0));
    }
    addEventListener("resize", () => {
      if (FCARD && FCARD.isConnected) findFit(FCARD);
    });
    document.addEventListener(
      "click",
      e => {
        /* A3: a Best matches search whose availability is set in the confirm head becomes a Words search and runs once as one */
        const kb = e.target instanceof Element ? e.target.closest("[data-c-kind]") : null;
        const h = H;
        if (kb && h) {
          const K = APP,
            S = h.cur();
          if (K && S && best(K, S))
            setTimeout(() => {
              if (avail(S) && on(K, S)) {
                S.omode = "words";
                h.put(K, S, ["omode"]);
                if (h.words) h.words(K, S);
              }
            }, 0);
          return;
        }
        const t =
          e.target instanceof Element
            ? e.target.closest("[data-so-mode],[data-so-cv],[data-so-more],[data-so-retry]")
            : null;
        if (!(t instanceof HTMLElement) || !H) return;
        const K = APP,
          S = H.cur();
        if (!K || !S || !on(K, S)) return;
        if (t instanceof HTMLInputElement && t.matches("[data-so-cv]")) {
          S.ocv = !!t.checked;
          H.put(K, S, ["ocv"]);
          if (S.omatch) run(K, S, false);
          else H.redraw(K);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (t.dataset.soMode === "best" && avail(S)) return; /* A1: not offered with an availability choice */
        if (t.dataset.soMode) {
          S.omode = t.dataset.soMode === "words" ? "words" : "best";
          H.put(K, S, ["omode"]);
          H.redraw(K);
          return;
        }
        if (t.hasAttribute("data-so-more")) {
          run(K, S, true);
          return;
        }
        if (t.hasAttribute("data-so-retry")) {
          run(K, S, false);
        }
      },
      true
    );
    O01SO = {
      hook: h => {
        H = h;
      },
      on,
      best,
      avail,
      load,
      sw,
      strip,
      LEFT_OUT,
      findFit,
      run: (/** @type {App} */ K, /** @type {SearchRec} */ S) => run(K, S, false),
      bar,
      cols,
      order,
      REASONS
    };
  })();
}
