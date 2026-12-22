/* Moonshine version on the Juicebox structure, in the Moonshine look. One version per screen.
   Screens: o01-home (dashboard, no chat box) · o01-search (start of a search: sentence box, six checks, four other ways). */
/** @import { AiRead, BoxAnswer, BoxPiece, BoxState, Employer, KeywordOffer, ListValue, SearchFieldState, SearchUi, SimilarSettings, SimSeed } from "../../../src/screen-types-search.ts" */
/** @typedef {import("./screen-search-read.js").Writer} Writer */
/** @import { AiAside, AiCriterion, AiValue, App, CrmRequestRow, Counts, Member, Need, Needs, ReadNeedAnswer, ReadSearchAnswer, Screen, Search, SearchField, WriteSearchAnswer } from "../../../src/screen-types.ts" */
/** @typedef {{ client: string, mine?: boolean, days?: number }} HomeView */
/** @typedef {[label: string, ic: string, re: RegExp, max?: number]} Det */
/** @typedef {{ v: string, ic: string, tag?: string, typed?: number }} Alt */
/** @typedef {{ draft(k: string | null | undefined): string, setDraft(k: string | null | undefined, v: string): void, simOf(k?: string | null): object | null,
 *   host(k: string | null | undefined, text?: string, fresh?: boolean): void, hostClear(): void, run(k: string | null | undefined, text: string): void,
 *   box(K: App, ta: HTMLTextAreaElement | null | undefined, hl: HTMLElement | null | undefined): void }} SearchFor */
/** @typedef {SimilarSettings & { seeds: SimSeed[] }} SimSet */
/** @typedef {{ none?: boolean, over?: number, down?: boolean, refused?: string, places?: string, free?: boolean, likely?: number, ceiling?: number, available?: boolean }} SimCost */
/** @typedef {{ seeds: SimSeed[], parts: { [part: string]: { inc: string[], off: boolean } }, location: string[], languages: string[], depth: number, max: number, at: string }} SimSnap */
/** @typedef {{ key: string, a: number, b: number, src?: string, unsure: string, t: string, excl: boolean }} Piece */
/** @typedef {{ fields: { [fieldId: string]: SearchFieldState }, kg: string[][] | null, kgl?: (string | null)[], kgf?: boolean[], kgo?: KeywordOffer[], aiRead: (AiRead & { via?: string, tooLong?: { n: number, max: number } }) | null, employer?: Employer | null }} ReadOut */
/** @typedef {{ open: boolean, st: string, focus?: boolean, text: string, props: { name: string, source: string, must: boolean }[] }} CwState */
/** @typedef {{ CW: { [where: string]: CwState }, propose(where: string, text: string, repaint: () => void): void, confirm(X: Needs, where: string): number, review(K: App, X: Needs, where: string): string }} Writing */
/** @typedef {{ i: number, a: number, b: number, v: string }} DetSpan */
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE, APPWORDS, plural } from "./words.js";
import { AiSampleLine } from "./ai-sample-line.js";
import { O01LOGO, O01ME, O01MODE, O01SNAME, O01X } from "./data.js";
import { O01COPY } from "./copy.js";
import { O01FLOW } from "./flow.js";
import { O01NEED, O01NEEDPPL, O01NEEDSRCH } from "./screen-need.js";
import { O01PK } from "./place-pick.js";
import { O01SRL } from "./screen-searches-crit.js";
import { O01LISTOUT, O01PDL, O01PSVEND, O01READ, O01SIM, O01SRGO } from "./screen-searches.js";
import { O01RUNMAX, O01SREAD } from "./screen-search-read.js";
import { O01INBOX } from "./screen-inbox.js";
import { O01TEAM } from "./screen-team.js";
import { O01FIG } from "./screen-dash.js";
import { APP } from "../_kit/app.js";
import { DRAFT, shared } from "./shared.js";
import { mountSetupCard, setupCard } from "./setup-card.js";
import { nameOf } from "./verdicts.js";
import { near, oneOf, one, qsa, hit as hits, field as textField, must } from "./dom.js";

/** @type {Writing} */
export let O01CW,
  /** @type {Det[]} */ O01DET,
  /** @type {(X: Needs, s: string, ans: (ReadSearchAnswer & WriteSearchAnswer) | null, via: string) => ReadOut} */ O01READOF,
  /** @type {(() => { key: string; label: string; ic: string; fam: string; }[])} */ O01REG,
  /** @type {SearchFor} */ O01SEARCHFOR,
  /** @type {(K: App, X: Needs, w: string, o?: { jd?: string, bool?: string }) => string} */ O01SHEET,
  /** @type {number} */ __o01selch;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const reg = (/** @type {string} */ id, /** @type {Omit<Screen, "states"> & { states?: string[][] }} */ def) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    let /** @type {Needs | undefined} */ XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("Missing shared.O01");
      return (XX = shared.O01(K));
    };
    const hr = new Date().getHours(),
      greet = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const status = (/** @type {App} */ K, /** @type {Need} */ n) =>
      n.state === "paused"
        ? K.pill("Paused", "mute", "pause")
        : O01NEED && typeof O01NEED.running === "function" && O01NEED.running(n)
          ? `<span class="pill t-good"><i class="live"></i>Searching</span>`
          : K.pill("Open", "good", "briefcase");
    /* real mode (X.real, docs/CRM-MAP.md): a calm empty state with its one next action; no invented value */
    const EMPTY = (
      /** @type {App} */ K,
      /** @type {string} */ icn,
      /** @type {string} */ text,
      /** @type {string} */ action
    ) => `<div class="o01sl-empty">${K.ic(icn)}<span>${K.esc(text)}</span>${action || ""}</div>`;
    const fig = (/** @type {number} */ v, /** @type {string} */ l) =>
      `<span class="o01n"><b class="num">${v}</b><small>${l}</small></span>`;

    /* ---------------- Home: a dashboard ---------------- */
    const spark = (/** @type {number[]} */ a) => {
      const mx = Math.max(...a, 1),
        w = 60,
        h = 22,
        st = w / (a.length - 1);
      return `<svg class="o01sp" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${a.map((v, i) => `${(i * st).toFixed(1)},${(h - 3 - (v / mx) * (h - 6)).toFixed(1)}`).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    };
    /* Home reads X live: the needs of the client chosen in "All clients" (kept in ui.home), their sums, the tasks. */
    /** @type {() => HomeView} */
    const HOME = () => AppStore.get("ui.home", { client: "" }, 1);
    /* closed-everywhere r1 (K2): the needs of Home are the open needs; a closed need is neither listed nor counted (the Needs page's rule, O01NEEDSHUT of screen-dash.js) */
    const homeNeeds = (/** @type {Needs} */ X) => {
      const h = HOME(),
        c = h.client;
      return X.needs.filter(n => X.needOpen(n) && (!c || n.client === c) && (!h.mine || n.mine));
    };
    const sumOf = (/** @type {Need[]} */ ns, /** @type {keyof Counts} */ k) => ns.reduce((a, n) => a + (n[k] || 0), 0);
    /** @type {(keyof Counts)[]} */
    const FK = ["found", "kept", "contacted", "replied", "interview", "submitted"];
    const cnts = (/** @type {App} */ K, /** @type {Need} */ n) => {
      const F = O01FIG;
      if (F && typeof F.needCounts === "function") {
        try {
          const c = F.needCounts(K, n);
          if (Array.isArray(c) && c.length === 6) return c.map(v => +v || 0);
        } catch (e) {
          /* the stored figures below */
        }
      }
      return FK.map(k => +(n[k] ?? 0) || 0);
    };
    const sumC = (/** @type {App} */ K, /** @type {Need[]} */ ns, /** @type {number} */ i) =>
      ns.reduce((a, n) => a + cnts(K, n)[i], 0);
    /* "you" among the owners is O01TEAM.me() (the person the sidebar shows), as on the Dashboard */
    const youOwn = (/** @type {App} */ K, /** @type {Member[]} */ list) => {
      const m = O01TEAM && typeof O01TEAM.me === "function" ? O01TEAM.me() : null;
      if (!m || !m.n) return list || [];
      const ini = String(m.n)
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
      return (list || []).map(b => (b && b.me && b.n !== m.n ? { ...b, n: m.n, i: ini } : b));
    };
    function kpis(/** @type {App} */ K, /** @type {Needs} */ X) {
      const ns = homeNeeds(X),
        /** @type {[string, number, string, string, number[], string][]} */
        rows = [
          [
            "Open needs",
            ns.length,
            "briefcase",
            `${ns.filter(n => n.state !== "paused").length} searching`,
            [3, 3, 4, 4, 5, 5],
            "o01-needs"
          ],
          [
            "People to review",
            sumOf(ns, "new"),
            "sparkles",
            `in ${plural(ns.filter(n => n.new).length, "need")}`,
            [2, 5, 3, 6, 4, 8],
            "o01-people"
          ],
          [
            "Replies waiting",
            (() => {
              const own = X.real ? 0 : K.H.replies_waiting || 0;
              if (!(O01INBOX && typeof O01INBOX.waiting === "function")) return own;
              try {
                const v = +O01INBOX.waiting(K);
                return Number.isFinite(v) ? v : own;
              } catch (e) {
                return own;
              }
            })(),
            "reply",
            /* real mode: never the sample figure */ "oldest since yesterday",
            [1, 0, 2, 1, 3, 2],
            "o01-inbox"
          ],
          ["Interviews", sumC(K, ns, 4), "video", "1 this week", [0, 1, 0, 1, 1, 2], "o01-people"]
        ];
      return `<section class="o01k">${rows.map(([l, v, icn, sub, sp, go], i) => `<a class="card hov o01kp" data-go="${go}" style="--i:${i}"><span class="tile sm t-soft">${K.ic(icn)}</span><span class="tx"><small>${l}</small><b class="num">${v}</b></span><span class="rt">${X.real ? "" : spark(sp)}<em>${X.real && (i === 2 || i === 3) ? "" : sub}</em></span></a>`).join("")}</section>`; /* real mode: no drawn trend and no drawn note */
    }
    /* REAL: the weeks drawn from the needs' own people: a person added to a need and selected (step 1 or further) counts in the week
     of the add's date; the last eight weeks, the newest last. One story with the funnel beside it. */
    const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const weeksOfNeeds = (/** @type {Needs} */ X) => {
      const W8 = 8,
        wk = 7 * 864e5,
        now = Date.now(),
        n0 = new Date(now - (now % 864e5)),
        cnt = Array(W8).fill(0);
      (X.needs || []).forEach(n =>
        (Array.isArray(n.added) ? n.added : []).forEach(a => {
          if (!a || typeof a !== "object" || !((a.s ?? 0) >= 1)) return;
          const t = Date.parse(a.at ?? "");
          if (isNaN(t)) return;
          const back = Math.floor((now - t) / wk);
          if (back >= 0 && back < W8) cnt[W8 - 1 - back]++;
        })
      );
      const labels = cnt.map((_, i) => {
        const d = new Date(n0.getTime() - (W8 - 1 - i) * wk);
        return `${d.getDate()} ${MON[d.getMonth()]}`;
      });
      return { labels, linkedin: cnt, app: cnt.map(() => 0), recent: 4 };
    };
    function weekly(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (X.real && !X.weeks.linkedin.some((v, i) => v + (X.weeks.app[i] || 0) > 0)) {
        const own = weeksOfNeeds(X);
        if (own.linkedin.some(v => v > 0)) X = Object.assign(Object.create(X), { weeks: own });
      }
      if (X.real && !X.weeks.linkedin.some((v, i) => v + (X.weeks.app[i] || 0) > 0))
        return `<div class="card o01card" style="--i:4"><div class="mh"><h3>People selected per week</h3></div>${EMPTY(K, "users", "No person selected yet. The weeks fill in as people are selected in a need.", "")}</div>`;
      const w = X.weeks,
        days = HOME().days || 30,
        rc = days === 7 ? 1 : w.recent,
        tot = w.linkedin.map((v, i) => v + w.app[i]),
        mx = Math.max(...tot),
        from = tot.length - rc;
      const add = (/** @type {number[]} */ a) => a.reduce((x, y) => x + y, 0),
        now = add(tot.slice(from)),
        prev = add(tot.slice(Math.max(0, from - rc), from)),
        d = prev ? Math.round(((now - prev) / prev) * 100) : 0;
      return `<div class="card o01card" style="--i:4"><div class="mh"><h3>People selected per week</h3><span class="sp"></span><span class="o01lg"><i class="a"></i>${APPSERVICE.searchHead}<i class="b"></i>CRM</span></div>
      <div class="o01big"><b class="num">${now}</b><span>in the last ${days} days</span>${prev ? `<span class="pill ${d < 0 ? "t-mute" : "t-good"}">${K.ic(d < 0 ? "trending-down" : "trending-up")}${d > 0 ? "+" : ""}${d}%</span>` : ""}<span class="muted">${prev} in the ${days} days before</span></div>
      <div class="o01bars">${tot.map((t, i) => `<div class="o01bar ${i >= from ? "on" : ""}" style="--i:${i};--h:${(t / mx).toFixed(3)}" data-tip="Week of ${w.labels[i]}: ${w.linkedin[i]} from ${APPSERVICE.search}, ${w.app[i]} from the CRM"><div class="well"><span class="v num">${t}</span><span class="col"><i class="b" style="flex:${w.app[i]}"></i><i class="a" style="flex:${w.linkedin[i]}"></i></span></div><span class="x">${w.labels[i]}</span></div>`).join("")}</div></div>`;
    }
    function funnel(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (X.real && !homeNeeds(X).length)
        return `<div class="card o01card" style="--i:5"><div class="mh"><h3>Outreach funnel</h3></div>${EMPTY(K, "filter", X.count(X.needs) ? "No need for this filter." : "No need yet, so no funnel. It follows the people of your needs.", X.count(X.needs) ? "" : `<button class="btn sm" data-go="o01-newneed">${K.ic("plus")}Create a need</button>`)}</div>`;
      const F = O01FLOW,
        ns = homeNeeds(X),
        /** @type {[string, number, string][]} */
        f = X.funnel.map(([l, v, icn], i) => [l, sumC(K, ns, i), icn]);
      const layers = ns.map(n => ({ col: n.col, v: cnts(K, n) })),
        leg = [...new Map(ns.map(n => [n.client, n.col])).entries()];
      return `<div class="card o01card" style="--i:5"><div class="mh"><h3>Outreach funnel</h3><span class="muted">${plural(ns.length, "open need")}</span><span class="sp"></span><span class="o01leg">${leg.map(([c, col]) => `<span><i style="background:${F.paint(col)}"></i>${K.esc(c)}</span>`).join("")}</span></div>
      <div class="o01flow home">${F.svg(layers, { h: 130, glow: true })}<div class="o01fcs">${f.map(([l, v, icn], i) => F.col(K, APPWORDS.short(i), icn, v, i ? f[i - 1][1] : 0, `data-go="o01-people" data-arg="step=${APPWORDS.KEYS[i].toLowerCase()}" style="--w:${f[0][1] ? Math.min(1, v / f[0][1]).toFixed(3) : 0}"`)).join("")}</div></div>
      <div class="o01ft">${K.ic("info")}A percent is the share of the step before</div></div>`;
    }
    const createMenu = (/** @type {App} */ K) =>
      `<div class="o01menu"><a data-go="o01-newneed"><span class="tile sm t-ink">${K.ic("briefcase")}</span><span class="tx"><b>Need</b><small>A client's request, with its searches and its people</small></span>${K.kbd("N")}</a><a data-go="o01-sequences"><span class="tile sm t-soft">${K.ic("workflow")}</span><span class="tx"><b>Sequence</b><small>Steps of contact on a schedule</small></span>${K.kbd("S")}</a></div>`;
    /* Shown when, and only when, the app is in real mode AND the person
     holds no need: the Needs page's own test for its "No need yet" state (screen-need.js, html of o01-needs: !X.count(X.needs)). Sample mode never.
     The two buttons carry the attributes of the Needs page's two buttons (data-e29-crm, data-e29-jd): empty-popups.js opens the same popups.
     The three tiles are REAL counts of the app's copy of CRM, one cheap read each, once per page load (the copy keeps an answer 60 s):
     people  O01COPY.people({ limit: 0, removed: "without" })  the People page's own count form (no line read);
     clients O01COPY.clients({ limit: 1, offset: 0 })          the Clients page's route, one line (the route's least);
     requests POST /api/v3/copy/requests { open: true, limit: 1 } the Needs page's route, one line (the route's least).
     A count that cannot be read (the copy off, the route failing, no number) hides its tile; no tile left, no row, and the sentence is
     "Moonshine is ready." alone. No number is ever made up. */
    /** @type {{ st: string, n: { [key: string]: number | null } }} */
    const HF = { st: "idle", n: { people: null, clients: null, requests: null } };
    /** @typedef {{ available?: boolean, stale?: boolean, total?: number } | null | undefined} HfRead */
    const hfNum = (/** @type {HfRead} */ r) =>
      r && r.available !== false && !r.stale && typeof r.total === "number" && Number.isFinite(r.total) && r.total >= 0
        ? r.total
        : null;
    const hfAsk = async (
      /** @type {string} */ route,
      /** @type {{ open: boolean, limit: number, offset: number, sort?: string, dir?: string }} */ body
    ) => {
      try {
        const r = await fetch("/api/v3/copy/" + route, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body)
        });
        const j = await r.json().catch(() => null);
        return r.ok ? j : null;
      } catch (e) {
        return null;
      }
    };
    function hfLoad(/** @type {App} */ K) {
      HF.st = "wait";
      const C = O01COPY,
        safe = (/** @type {() => HfRead | Promise<HfRead>} */ p) =>
          Promise.resolve()
            .then(p)
            .catch(() => null);
      Promise.all([
        safe(() => C && C.people({ limit: 0, removed: "without" }, "o01hf")),
        safe(() => C && C.clients({ limit: 1, offset: 0 }, "o01hf-c")),
        safe(() => hfAsk("requests", { open: true, limit: 1, offset: 0 }))
      ]).then(([p, c, q]) => {
        HF.n = { people: hfNum(p), clients: hfNum(c), requests: hfNum(q) };
        HF.st = "ok";
        if (document.querySelector("#view [data-o01hf]")) K.redraw();
      });
    }
    const hfFirst = (/** @type {Needs} */ X) => {
      const me = typeof X.teamMe === "function" ? X.teamMe() : null,
        f = me && String(me.first || "").trim();
      const M = O01ME;
      return (
        f ||
        (M && M.named
          ? String(M.name || "")
              .trim()
              .split(/\s+/)[0]
          : "")
      );
    }; /* the first name CRM gives, else the one typed at sign-up; never the one guessed from the email */ /* the first name CRM gives; never the one guessed from the email */
    function first(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (HF.st === "idle") setTimeout(() => hfLoad(K), 0);
      const f = (/** @type {number | null} */ n) => (+(n ?? 0)).toLocaleString("en-US"),
        nm = hfFirst(X);
      const T =
        HF.st === "ok"
          ? [
              ["people", "users", "People"],
              ["clients", "building", "Clients"],
              ["requests", "database", "Open Requests in CRM"]
            ].filter(([k]) => HF.n[k] != null)
          : [];
      const block = (
        /** @type {string} */ cap,
        /** @type {string} */ capIc,
        /** @type {string} */ ic,
        /** @type {string} */ t,
        /** @type {string} */ s,
        /** @type {number} */ i
      ) =>
        `<section class="card o01hf-blk" style="--i:${i}"><div class="o01hf-cap">${K.ic(capIc)}${cap}</div><div class="o01hf-s"><div><span class="tile">${K.ic(ic)}</span><h3>${t}</h3><p>${s}</p><div class="o01hf-acts"></div></div></div></section>`;
      /* the sentence follows the counts read: people or clients there, or none (also when no count could be read) */
      const some = T.some(([k]) => k !== "requests" && (HF.n[k] ?? 0) > 0),
        sub = some
          ? `${K.esc(APPBRAND.name)} is ready. Your people and your clients are already here.`
          : HF.st === "ok"
            ? `${K.esc(APPBRAND.name)} is ready. Start with your first need.`
            : `${K.esc(APPBRAND.name)} is ready.`;
      /* a CRM connected (the mode answer: a live CRM can be asked): start from its request; none: the job description first, and the CRM button says what it needs */
      const crm = !!(O01MODE && O01MODE.available === true);
      const start = crm
        ? `<span class="t">Pick a request from the CRM: ${K.esc(APPBRAND.name)} writes the search from its job description.</span></div><button class="btn pri" data-e29-crm>${K.ic("database")}Start from a CRM request</button><button class="btn" data-e29-jd>${K.ic("file-text")}From a job description</button>`
        : `<span class="t">Paste or upload a job description: ${K.esc(APPBRAND.name)} writes the search from it.</span></div><button class="btn pri" data-e29-jd>${K.ic("file-text")}From a job description</button><button class="btn" data-go="o01-connections" data-o01hf-crm>${K.ic("plug")}Connect a CRM first</button>`;
      return `<div class="o01 o01hf" data-o01hf><div style="--i:0"><h1>${nm ? `${greet}, ${K.esc(nm)}` : greet}</h1><div class="o01hf-sub">${sub}</div></div>${setupCard(K, { need: false })}
      <section class="card o01hf-start" style="--i:1"><span class="tile">${K.ic("briefcase")}</span><div class="o01hf-st"><b>Start your first need</b>${start}</section>
      ${T.length ? `<div class="o01hf-tiles" style="--n:${T.length};--i:2">${T.map(([k, ic, l]) => `<section class="card o01hf-tile" data-o01hf-n="${k}"><span class="tile">${K.ic(ic)}</span><div><b>${f(HF.n[k])}</b><span class="t">${l}</span></div></section>`).join("")}</div>` : ""}
      <div class="o01hf-zero">${block("Needs you today", "inbox", "check", "Nothing waits for you", "Replies to answer and people to review show here.", 3)}${block("Where your needs stand", "chart-column", "chart-column", "No need yet", "Each need shows here with its people: found, contacted, replied, interview.", 4)}</div></div>`;
    }
    reg("o01-home", {
      title: "Home",
      icon: "house",
      nav: "o01-home",
      states: [
        ["loaded", "Dashboard"],
        ["create", "Create new, open"]
      ],
      html(/** @type {App} */ K, st) {
        const X = data(K);
        if (X.real && !X.count(X.needs))
          return first(
            K,
            X
          ); /* home-first r1 (H1): the Needs page's "No need yet" test (screen-need.js, o01-needs html) */
        return `<div class="o01 o01h"><header class="o01hd"><h1>${X.real ? (hfFirst(X) ? `${greet}, ${K.esc(hfFirst(X))}` : greet) : `${greet}, ${K.esc(K.H.member)}`}</h1><span class="sp"></span>
          <div class="o01hd-f">${[
            ["calendar", `Last ${HOME().days || 30} days`, 'data-s-days data-tip="Last 30 or 7 days"'],
            ["building-2", HOME().client || "All clients", 'data-s-client data-tip="Next client"'],
            [
              "users-round",
              "My needs",
              `data-s-mine aria-pressed="${!!HOME().mine}" data-tip="${HOME().mine ? "Showing my needs only" : "Show my needs only"}"`
            ]
          ]
            .map(
              ([i, l, a]) => `<button class="btn o01f" ${a}>${K.ic(i)}${K.esc(l)}${K.ic("chevron-down", "cv")}</button>`
            )
            .join("")}</div>
          <div class="o01cn"><button class="btn pri" data-s-new data-phone-main>${K.ic("plus")}Create new${K.ic("chevron-down", "cv")}</button>${st === "create" ? createMenu(K) : ""}</div></header>
        ${setupCard(K)}${kpis(K, X)}
        <section class="o01c2">${weekly(K, X)}${funnel(K, X)}</section>
        <section class="o01c2 b">
          <div class="card o01card" style="--i:6"><div class="mh"><h3>Recent needs</h3><span class="cntb">${homeNeeds(X).length > 4 ? `4 of ${homeNeeds(X).length}` : homeNeeds(X).length}</span><a class="lnk" data-go="o01-needs">All needs${K.ic("arrow-right")}</a></div>
            <div class="list">${X.real && !homeNeeds(X).length ? EMPTY(K, "briefcase", X.count(X.needs) ? "No need for this filter." : "No need yet. Create one from a CRM request.", `<button class="btn sm" data-go="o01-newneed">${K.ic("plus")}Create a need</button>`) : ""}${homeNeeds(
              X
            )
              .slice(0, 4)
              .map(
                n =>
                  `<a class="li hov" data-s-open="${X.needs.indexOf(n)}" data-go="o01-need">${O01LOGO(K, n, "sm")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)}${n.clientTeam ? ` · ${K.esc(n.clientTeam)}` : ""}</small></span>${(c => fig(c[0], "sourced") + fig(c[4], "interviewed") + fig(c[5], "submitted"))(cnts(K, n))}${K.bfaces(youOwn(K, n.own), 22)}${status(K, n)}</a>`
              )
              .join("")}</div></div>
          <div class="card o01card" style="--i:7"><div class="mh"><h3>Tasks</h3><span class="cntb">${X.count(X.tasks)}</span><a class="lnk" data-s-rem>${K.ic("plus")}Add reminder</a></div>
            <div class="list">${X.real && !X.count(X.tasks) ? EMPTY(K, "list-checks", "No task yet. A reminder you add shows here.", "") : ""}${X.tasks.map((t, i) => `<a class="li hov o01t ${t.done ? "done" : ""}" data-i="${i}" data-go="${t.go}"><span class="o01ck" data-s-done data-tip="Mark as done"></span><span class="tile sm t-soft">${K.ic(t.ic)}</span><span class="t"><b>${K.esc(t.t)}</b><small>${K.esc(t.s)}</small></span>${K.pill(t.due, t.tone)}</a>`).join("")}</div></div>
        </section></div>`;
      },
      mount(root, /** @type {App} */ K) {
        mountSetupCard(root, K);
        const X = data(K);
        root.addEventListener("click", e => {
          const o = near(e, "[data-s-open]");
          if (o) {
            const i = Number(o.dataset.sOpen);
            if (X.needs[i] && X.ui.open !== i) {
              X.ui.open = i;
              X.open = X.needs[i];
              X.save("ui");
            }
          }
          const t = near(e, "[data-s-new],[data-s-done],[data-s-rem],[data-s-client],[data-s-days],[data-s-mine]");
          if (!t) {
            if (K.state() === "create" && !near(e, ".o01menu")) K.setState("loaded");
            return;
          }
          e.stopPropagation();
          e.preventDefault();
          if (t.hasAttribute("data-s-days")) {
            const h = HOME();
            h.days = (h.days || 30) === 30 ? 7 : 30;
            AppStore.save("ui.home");
            return K.redraw();
          }
          if (t.hasAttribute("data-s-mine")) {
            const h = HOME();
            h.mine = !h.mine;
            AppStore.save("ui.home");
            return K.redraw();
          }
          if (t.hasAttribute("data-s-client")) {
            const h = HOME(),
              cs = [...new Set(X.needs.filter(Boolean).map(n => n.client))],
              i = cs.indexOf(h.client);
            h.client = i + 1 < cs.length ? cs[i + 1] : "";
            AppStore.save("ui.home");
            return K.redraw();
          }
          if (t.hasAttribute("data-s-new")) return K.setState(K.state() === "create" ? "loaded" : "create");
          if (t.hasAttribute("data-s-done")) {
            const li = t.closest(".li");
            if (!(li instanceof HTMLElement)) return;
            const x = X.tasks[Number(li.dataset.i)];
            if (x) {
              x.done = !x.done;
              X.save("tasks");
            }
            return li.classList.toggle("done", !!(x && x.done));
          }
          /* Add reminder: a task for the open need, due tomorrow, kept in X.tasks */
          const n = X.open || X.needs.find(Boolean);
          X.tasks.push({
            t: "Follow up on " + (n ? n.need : "this need"),
            s: n ? n.need : "",
            due: "Tomorrow",
            tone: "mute",
            ic: "bell",
            go: n ? "o01-need" : "o01-needs"
          });
          X.save("tasks");
          K.redraw();
        });
      },
      esc(/** @type {App} */ K) {
        if (K.state() !== "loaded") {
          K.setState("loaded");
          return true;
        }
      },
      key(k, e, /** @type {App} */ K) {
        if (k === "n") {
          K.go("o01-newneed");
          return true;
        }
      } /* N = New need, as the needs list's button */
    });

    /* ---------------- Start of a search ---------------- */
    /* The small model that reads the sentence: one detector per field. In the build it is one decision model; here a pattern each. */
    /** @type {Det[]} */
    const DET = [
      [
        "Location",
        "map-pin",
        /\b(belgium|brussels|antwerp|ghent|li[eè]ge|flanders|wallonia|luxembourg|netherlands|france)\b/gi
      ],
      [
        "Job title",
        "briefcase",
        /\b((?:[a-z&]+ ){0,3}(?:managers?|engineers?|controllers?|buyers?|analysts?|advisors?|planners?|directors?))\b/gi,
        1
      ],
      ["Years of experience", "clock", /\b(\d+\s*(?:\+|to\s*\d+)?\s*(?:years|yrs))\b/gi],
      ["Industry", "factory", /\b(infrastructure|energy|rail|construction|pharma|retail|utilities|grid|banking)\b/gi],
      ["Languages", "languages", /\b(french|dutch|english|german)\b/gi],
      ["Skills", "wrench", /\b(fidic|nec|primavera|claims handling|negotiation|public procurement|sap|ms project)\b/gi]
    ];
    O01DET =
      DET; /* one vocabulary: the sentence reading of screen-searches.js (O01READ) reads the Industry and Skills patterns from here */
    const /** @type {{ [key: string]: string[] }} */ ADD = {
        Location: ["Belgium", "Brussels"],
        "Job title": ["contract managers"],
        "Years of experience": ["5+ years"],
        Industry: ["infrastructure", "rail"],
        Languages: ["French", "Dutch"],
        Skills: ["FIDIC", "NEC", "claims handling"]
      };
    const /** @type {{ [key: string]: string }} */ FROM = {
        Location: "loc",
        "Job title": "titles",
        "Years of experience": "years",
        Industry: "ind",
        Languages: "lang",
        Skills: "skills"
      };
    const FILE = { name: "Need from the client.pdf", meta: "PDF · 2 pages", ic: "file-text" };
    /**
     * @typedef {{
     *   q: string,
     *   fq: string,
     *   file: { name: string; meta: string; ic: string; unread?: boolean; text?: string } | null,
     *   src: Set<string>,
     *   jd: string,
     *   grp: string,
     *   ff: string,
     *   sec: Set<string> | Set<string | undefined>,
     *   bool: string,
     *   ai?: { key: string; found: string[]; off: boolean; wait?: boolean; sample?: boolean; local?: boolean } | null,
     *   ovClean?: number,
     *   reading?: number,
     *   hyd?: number,
     *   openGrp?: string | null,
     *   fly?: { text: string; ctl: AbortController; tm: ReturnType<typeof setTimeout>; wt: ReturnType<typeof setTimeout>; } | null,
     *   svcWait?: boolean,
     *   svcNo?: boolean,
     *   svcT?: ReturnType<typeof setTimeout>,
     *   svc?: BoxAnswer | null,
     *   svcSent?: string,
     *   read?: (Writer & { sample?: boolean, way?: string, when?: { [fieldId: string]: string }, employer?: Employer | null, sim?: { max?: number } }) | null,
     *   jdq?: string | null,
     *   bo?: { st: string, reason?: string, rows: CrmRequestRow[], on?: number | null, copy?: boolean, text?: string } | null,
     *   ex?: Set<string>,
     *   last?: string,
     *   pt?: ReturnType<typeof setTimeout>
     * }} MState
     */
    const /** @type {MState} */ M = {
        q: "Contract and claim managers in Belgium with 5+ years on infrastructure projects, French and Dutch",
        fq: "",
        file: null,
        src: new Set(["LinkedIn", "CRM"]),
        jd: "crm",
        grp: "titles",
        ff: "",
        sec: new Set(["main"]),
        bool: '("contract manager" OR "claim manager") AND (infrastructure OR rail OR energy) AND (French OR Dutch) NOT "account manager"'
      };
    /* A small decision model on the machine finds the fields at each keystroke and highlights them inside the text. */
    const spans = (/** @type {string} */ s) => {
      /** @type {DetSpan[]} */
      const out = [];
      DET.forEach(([l, icn, re, max], i) => {
        re.lastIndex = 0;
        let m,
          n = 0;
        while ((m = re.exec(s)) && (!max || n < max)) {
          if (!m[0]) {
            re.lastIndex++;
            continue;
          }
          out.push({ i, a: m.index, b: m.index + m[0].length, v: m[0].trim() });
          n++;
        }
      });
      out.sort((x, y) => x.a - y.a || y.b - x.b);
      const keep = [];
      let end = 0;
      for (const x of out)
        if (x.a >= end) {
          keep.push(x);
          end = x.b;
        }
      return keep;
    };
    /* read gives found (true) or missing (false) per field. */
    /* One reading of the sentence for the whole product: the rules of the search list (screen-searches.js, O01READ), so the chips here
     and the criteria there never disagree. A field is found only when that reading takes a value for it. Industry has no rule there: "not said". */
    const /** @type {{ [key: string]: string }} */ RID = {
        Location: "loc",
        "Job title": "titles",
        "Years of experience": "years",
        Industry: "ind",
        Languages: "lang",
        Skills: "skills"
      };
    const saidIds = (/** @type {string} */ s) => {
      if (typeof O01READ !== "function" || !String(s || "").trim()) return null;
      try {
        return new Set(
          O01READ(O01X, s)
            .filter(c => c.inc && c.inc.length)
            .map(c => c.id)
        );
      } catch (e) {
        return null;
      }
    };
    /* The marks of the sentence come ONLY from the route
     /api/v3/autocomplete (the sentence service): M.svc = { text, fields: [{ field, type, text, unsure }], identified, session } is its
     latest answer for this typing. Nothing is read on the computer; no answer means no mark. */
    /** @type {{ q: string, fields: NonNullable<BoxAnswer["fields"]> } | null} */
    let SVC =
      null; /* r12: while the box of a need's Searches tab is drawn (O01SEARCHFOR.box), its own answer of the service: { q, fields } */
    const svcOf = (/** @type {string} */ s) =>
      SVC
        ? s === SVC.q && SVC.fields.length
          ? SVC.fields
          : null
        : M.svc && s === M.q && M.svc.fields?.length
          ? M.svc.fields
          : null;
    /* Per field: key (g.id), label (g.l), icon (g.ic), and a family for its tint. */
    const /** @type {{ [key: string]: string[] }} */ FAMS = {
        role: ["titles", "func", "emp"],
        company: ["comp", "pastco", "csize", "ctype", "ind"],
        edu: ["school", "degree", "field", "grad"],
        place: ["loc", "zip", "work"],
        skill: ["skills", "lang", "plang"],
        time: ["years", "yrsco", "yrspos", "level", "seen"]
      };
    const famOf = (/** @type {string} */ id) => Object.keys(FAMS).find(f => FAMS[f].includes(id)) || "other";
    const REG = () => {
      const X = O01X;
      return X ? X.groups.map(g => ({ key: g.id, label: g.l, ic: g.ic, fam: famOf(g.id) })) : [];
    };
    O01REG = REG; /* read by the checks: its length equals the number of fields of the manual search */
    const /** @type {{ [key: string]: number }} */ CHIP = { loc: 0, titles: 1, years: 2, ind: 3, lang: 4, skills: 5 };
    const nw = (/** @type {unknown} */ t) =>
      String(t || "")
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    /* a type name from Intent-1 (or a field name of the route) -> a registry key; unknown -> "key" (Keywords), never dropped */
    const keyOf = (/** @type {string | undefined} */ t) => {
      const n = nw(t),
        r = REG();
      if (!n) return "key";
      const /** @type {{ [key: string]: string }} */ six = {
          location: "loc",
          "job title": "titles",
          "years of experience": "years",
          industry: "ind",
          languages: "lang",
          skills: "skills"
        };
      if (six[n]) return six[n];
      const sg = (/** @type {string} */ x) => x.replace(/ies$/, "y").replace(/s$/, ""),
        hit =
          r.find(x => x.key === n) ||
          r.find(x => sg(nw(x.label)) === sg(n)) ||
          r.find(x => sg(nw(x.label)).includes(sg(n)) || sg(n).includes(sg(nw(x.label))));
      return hit ? hit.key : "key";
    };
    /* each piece the service returned, placed where its text is in the sentence; its text exactly as returned (never trimmed or extended) */
    const svcSpans = (/** @type {string} */ s) => {
      const f = svcOf(s);
      if (!f) return null;
      const lo = String(s).toLowerCase();
      /** @type {BoxPiece[]} */
      const out = [];
      f.forEach(x => {
        const a = lo.indexOf(String(x.text).toLowerCase());
        if (a >= 0)
          out.push({
            key: keyOf(x.type || x.field),
            a,
            b: a + x.text.length,
            src: "svc",
            unsure: x.unsure === true ? (keyOf(x.type || x.field) === "years" ? "years" : "field") : ""
          });
      });
      return out;
    };
    /* the marks: the service's pieces only; where two overlap, the longer wins */
    /* J9.1: when the service reads no sentence (svcOf null: live false, the sample connectors), the page's own reader lights the fields
     (server/app/routes/v3/autocomplete.mjs:11-13): the values of O01READ placed where they are in the text, then the patterns of DET */
    const localSpans = (/** @type {string} */ s) => {
      s = String(s || "");
      if (!s.trim()) return [];
      const lo = s.toLowerCase();
      /** @type {BoxPiece[]} */
      const out = [];
      try {
        if (typeof O01READ === "function" && O01X)
          O01READ(O01X, s).forEach(c =>
            (c.inc || []).forEach(v => {
              const a = lo.indexOf(String(v).toLowerCase());
              if (v && a >= 0) out.push({ key: c.id, a, b: a + String(v).length, src: "local", unsure: "" });
            })
          );
      } catch (e) {
        console.info("[app search] local reading: " + e);
      }
      spans(s).forEach(x => out.push({ key: RID[DET[x.i][0]], a: x.a, b: x.b, src: "local", unsure: "" }));
      return out;
    };
    const marksOf = (/** @type {string} */ s) => {
      /** @type {BoxPiece[]} */
      const keep = [];
      for (const x of (svcSpans(s) || localSpans(s)).sort((x, y) => y.b - y.a - (x.b - x.a)))
        if (!keep.some(y => x.a < y.b && x.b > y.a)) keep.push(x);
      return keep.sort((x, y) => x.a - y.a);
    };
    const svcShown = (/** @type {string} */ s) => !!svcOf(s) && marksOf(s).some(x => x.src === "svc");
    /** @returns {[label: string, icon: string, found: boolean][]} */
    const read = (/** @type {string} */ s) => {
      const sv = svcOf(s),
        ks = new Set(sv ? marksOf(s).map(x => x.key) : []);
      const ids = saidIds(s),
        sp = ids ? null : spans(s);
      return DET.map(([l, icn], i) => [
        l,
        icn,
        ks.has(RID[l]) || (ids ? ids.has(RID[l]) : !!String(s || "").trim() && (sp ?? []).some(x => x.i === i))
      ]);
    }; /* chips: the union of the merged marks and the local reading */
    const foundOf = (/** @type {string} */ s) =>
      read(s)
        .filter(x => x[2])
        .map(x => x[0]);
    /* A pasted text or a file: the AI (read-need) says which fields it holds. M.ai: { key, found: [field names], off: AI not reached }. */
    const /** @type {{ [key: string]: string }} */ AIF = {
        Location: "location",
        "Job title": "jobTitles",
        "Years of experience": "years",
        Industry: "industries",
        Languages: "languages",
        Skills: "skills"
      };
    const has = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.length > 0 : v != null && v !== "" && v !== 0);
    function readNeed(/** @type {App} */ K, /** @type {string} */ text, /** @type {() => void} */ done) {
      const key = String(text).slice(0, 200) + text.length;
      if (M.ai && M.ai.key === key) return;
      M.ai = { key, found: foundOf(text), off: false, wait: true };
      const ok = (/** @type {ReadNeedAnswer | null} */ j) => {
        if (M.ai?.key !== key) return;
        const f = (j && j.fields) || {};
        M.ai = {
          key,
          found: DET.map(d => d[0]).filter(l => has(f[AIF[l]])),
          off: false,
          sample: !!j && j.sample === true
        };
        done();
      };
      const bad = () => {
        if (M.ai?.key !== key) return;
        M.ai = { key, found: foundOf(text), off: true };
        done();
      };
      setTimeout(() => {
        if (M.ai && M.ai.key === key && M.ai.wait) bad();
      }, 40000); /* no answer in 40 s (writer-wait W6, docs/CONSTANTS.md row 27): the local check, with the note */
      try {
        AppStore.ai("read-need", { text }).then(ok, bad);
      } catch (e) {
        bad();
      }
    }
    /* each mark carries its field name (data-l), drawn above the words by lane-search.css: "Location" over "Antwerp" */
    /*
     The textarea stays the real input (transparent, on top); this layer draws the text, the pills and the caret (cur = its place in the text). */
    /* Marks "Icon only": each piece shows the field's icon
     and the value, no label word. Nothing opens by itself; a click on a piece opens ONE compact menu under it. Row "Small grey words". ---- */
    const /** @type {{ [key: string]: string }} */ SN = {
        titles: "Job title",
        loc: "Place",
        skills: "Skill",
        comp: "Company",
        years: "Years",
        ind: "Industry",
        level: "Level",
        func: "Function",
        yrsco: "Years in the company",
        yrspos: "Years in the role",
        lang: "Language",
        emp: "Contract type",
        work: "Office or remote",
        zip: "Postcode",
        pastco: "Past companies",
        csize: "Company size",
        ctype: "Company type",
        school: "School",
        degree: "Degree",
        field: "Field of study",
        grad: "Graduation year",
        key: "Keyword"
      };
    const F21 = Object.keys(SN).filter(
      k => k !== "key"
    ); /* the 21 fields of the manual search that "Add a field" lists */
    const SIX = [
      ["titles", "Job title"],
      ["loc", "Place"],
      ["years", "Years"],
      ["lang", "Languages"],
      ["skills", "Skills"],
      ["ind", "Industry"]
    ];
    const wordOf = (/** @type {string} */ k) => (SIX.find(w => w[0] === k) || [])[1] || SN[k] || fld(k).name;
    const /** @type {{ [key: string]: string }} */ YW = {
        years: "Years of experience",
        yrsco: "Years in the company",
        yrspos: "Years in the role"
      };
    /* the page state of the box (never saved): the open menu, the piece the keyboard is on, the ringed pieces, the quiet line and its Undo */
    /** @type {BoxState} */
    const B = { menu: null, kf: -1, ring: null, done: null, undo: null, mi: 0, items: [], box: null };
    const resetB = () => {
      Object.assign(B, { menu: null, kf: -1, ring: null, done: null, undo: null, mi: 0, items: [], av: false });
      if (typeof CW !== "undefined") Object.assign(CW.search, { open: false, st: "edit", props: [] });
    };
    /* what the person changed on a piece is kept in ui.search (by the words of the piece): field, left out, mark removed, kept; and picked values */
    const OV = () => {
      const r0 = SR();
      if (!r0.ov || typeof r0.ov !== "object") r0.ov = {};
      if (!Array.isArray(r0.force)) r0.force = [];
      const r = Object.assign(r0, { ov: r0.ov, force: r0.force });
      if (!M.ovClean) {
        M.ovClean = 1;
        let ch = 0;
        Object.keys(r.ov).forEach(k => {
          const v = r.ov[k];
          if (v && v.excl) {
            delete v.excl;
            ch = 1;
            if (!Object.keys(v).length) delete r.ov[k];
          }
        });
        if (ch) AppStore.save("ui.search");
      }
      return r;
    };
    const EX = () => M.ex || (M.ex = new Set()); /* the left-out pieces of the sentence in the box, by their words */
    const fld = (/** @type {string} */ k) => {
      const r = REG().find(y => y.key === k) || { key: "key", label: "Keywords", ic: "text-search", fam: "other" };
      return { ...r, name: SN[k] || r.label };
    };
    const wordAt = (/** @type {string} */ s, /** @type {string} */ t) => {
      const m = new RegExp(
        "(^|[^\\p{L}\\p{N}])(" + String(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?=$|[^\\p{L}\\p{N}])",
        "iu"
      ).exec(s);
      return m ? m.index + m[1].length : -1;
    };
    /* the pieces: the service's marks, then what the person changed (a picked value, a field, left out, mark removed, kept), kept by the words */
    /** @returns {Piece[]} */
    const piecesOf = (/** @type {string} */ s) => {
      s = String(s || "");
      if (!s.trim()) return [];
      const o = OV();
      let out = marksOf(s).map(x => ({ ...x }));
      o.force.forEach(f => {
        const a = wordAt(s, f.t);
        if (a < 0) return;
        const p = { key: f.k, a, b: a + f.t.length, src: "pick" };
        out = out.filter(y => !(p.a < y.b && p.b > y.a));
        out.push(p);
      });
      return out
        .sort((x, y) => x.a - y.a)
        .map(x => {
          const t = s.slice(x.a, x.b),
            v = o.ov[t.toLowerCase()] || {};
          if (v.rm) return null;
          const key = v.k || x.key;
          return { ...x, key, t, excl: EX().has(t.toLowerCase()), unsure: v.keep || v.k ? "" : x.unsure || "" };
        })
        .filter(x => x !== null);
    };
    const caretEl = `<span class="o01sl-caret"></span>`;
    /* the layer under the textarea: the text, the pieces and the caret (cur = its place in the text). The "?" of an unsure piece is drawn by CSS, so the text stays the text. */
    /* sel = [start, end] of the textarea's selection: drawn here as a tint (the textarea's own text is invisible), over plain words and pieces alike */
    /**
     * @param {App} K
     * @param {string} s
     * @param {number} [cur]
     * @param {[number, number] | null} [sel]
     */
    const mirror = (K, s, cur = -1, sel = null) => {
      let o = "",
        at = 0;
      const ss = sel ? sel[0] : -1,
        se = sel ? sel[1] : -1,
        on = ss < se;
      const put = (/** @type {number} */ a, /** @type {number} */ b) => {
        if (b <= a) return "";
        const cuts = [
          ...new Set([a, b, ...(on ? [ss, se] : []), ...(!on && cur >= 0 ? [cur] : [])].filter(x => x >= a && x <= b))
        ].sort((x, y) => x - y);
        let r = "";
        for (let i = 0; i + 1 < cuts.length; i++) {
          const p = cuts[i],
            z = cuts[i + 1];
          if (!on && p === cur) r += caretEl;
          const t = K.esc(s.slice(p, z));
          r += on && p >= ss && z <= se ? `<span class="o01sl-sel">${t}</span>` : t;
        }
        return r;
      };
      const P = piecesOf(s);
      P.forEach((x, i) => {
        const f = fld(x.key),
          pv = P[i - 1],
          cont =
            !!pv &&
            pv.key === x.key &&
            x.key !== "key" &&
            !x.excl &&
            !pv.excl &&
            !x.unsure &&
            /^(?:\s*,\s*|\s+and\s+|\s+or\s+)$/i.test(s.slice(pv.b, x.a));
        const cls = `o01sl-pk fam-${x.excl ? "edu" : f.fam}${x.unsure ? " is-unsure" : ""}${x.excl ? " is-excl" : ""}${B.menu && B.menu.a === x.a ? " is-open" : ""}${B.ring && B.ring.includes(x.t.toLowerCase()) ? " is-ring" : ""}${B.kf === i ? " is-kf" : ""}${cont ? " is-cont" : ""}`;
        const tip = x.excl
          ? f.name + ": left out"
          : x.unsure === "years"
            ? `Which years? ${APPBRAND.name} is not sure`
            : x.unsure
              ? `${f.name}? ${APPBRAND.name} is not sure`
              : f.name;
        o +=
          put(at, x.a) +
          `<mark class="${cls}" data-i="${i}" data-a="${x.a}" data-k="${K.esc(x.key)}" ${CHIP[x.key] != null ? `data-f="${CHIP[x.key]}"` : ""} data-tip="${K.esc(tip)}">${cont ? "" : K.ic(x.excl ? "ban" : f.ic, "o01sl-pi")}${put(x.a, x.b)}</mark>`;
        at = x.b;
      });
      return o + put(at, s.length) + (!on && cur === s.length ? caretEl : "") + "​";
    };
    /* under the text: six small grey words (a check when read), "Add a field", the page's one "sample" mark; then at most the quiet lines */
    const boxRow = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ s) => {
      const smp = X.real ? "" : `<em class="o01sl-smp">sample</em>`;
      if (!String(s || "").trim()) return `<div class="o01sl-row"><span class="sp"></span>${smp}</div>`;
      const P = piecesOf(s),
        sd = new Set(P.filter(x => !x.unsure && !x.excl).map(x => x.key)),
        mo = B.menu;
      const note = M.svcNo
        ? `<div class="o01sl-ln" data-s-noans>${K.ic("info")}<span>The reading service did not answer: nothing is marked</span></div>`
        : "";
      const kh =
        B.kf >= 0
          ? `<div class="o01sl-ln" data-s-khint>${K.ic("keyboard")}<span><kbd>←</kbd> <kbd>→</kbd> move from piece to piece · <kbd>Enter</kbd> opens its menu · <kbd>Esc</kbd> back to the text</span></div>`
          : "";
      const d = B.done
        ? `<div class="o01sl-ln done" data-s-done>${K.ic(B.done.find ? "scan-search" : B.done.soft ? "circle-dot" : "check")}<span>${K.esc(B.done.t)}</span>${B.done.soft || !B.undo ? "" : `<button class="o01sl-undo" data-s-bundo>Undo</button>`}</div>`
        : "";
      return `<div class="o01sl-row" data-s-row>${[...SIX, ...[...sd].filter(k => !SIX.some(w => w[0] === k)).map(k => [k, wordOf(k)])].map(([k, l]) => `<button class="o01sl-w${sd.has(k) ? " ok" : ""}${(mo && mo.from === "mark" && mo.k === k) || B.ringK === k ? " on" : ""}" data-s-mark="${k}">${sd.has(k) ? K.ic("check") : ""}${l}</button>`).join("")}<span class="o01sl-sep"></span><button class="o01sl-add${mo && mo.from === "add" ? " on" : ""}" data-s-addf>${K.ic("plus")}Add a field</button><span class="sp"></span>${M.svcWait ? `<span class="o01sl-wait" data-s-wait>${K.ic("hourglass")}Reading</span>` : ""}${smp}</div>${note}${kh}${d}`;
    };
    /* other values of a piece, from the lists Moonshine holds (places, industries, functions, ranges of years); close job titles: sample suggestions, none in real mode */
    /** @type {Partial<SearchField>} */
    const none = {};
    /**
     * @param {Needs} X
     * @param {string} k
     * @param {string} t
     * @returns {Alt[]}
     */
    const alts = (X, k, t) => {
      prep(X);
      const g = X.groups.find(y => y.id === k),
        n = nw(t);
      if (!g) return [];
      if (k === "years" || k === "yrsco" || k === "yrspos") {
        const yg = X.groups.find(y => y.id === "years");
        if (!yg) return [];
        const lab = (/** @type {number[]} */ [a, b]) => (b >= (yg.max ?? NaN) ? `${a}+ years` : `${a} to ${b} years`),
          v = +(t.match(/\d+/)?.[0] ?? NaN) || 0;
        return [...(yg.presets || []).map(lab), `${v + 3}+ years`]
          .filter(x => nw(x) !== n)
          .sort((x, y) => Math.abs(+(x.match(/\d+/)?.[0] ?? NaN) - v) - Math.abs(+(y.match(/\d+/)?.[0] ?? NaN) - v))
          .slice(0, 3)
          .map(v2 => ({ v: v2, ic: "clock" }));
      }
      if (k === "loc") {
        const hits = (g.list || []).filter(x => nw(x.v) !== n && nw(x.v).includes(n)),
          cty = hits.map(x => x.v.split(", ").pop()).find(c => nw(c) !== n && (g.list || []).some(y => y.v === c));
        const city = !(g.list || []).some(
          x => nw(x.v) === n && x.k !== "City"
        ); /* a place not in the list as a country or region: a city, so "city" is narrower */
        return [
          ...(city ? [{ v: `${t} city`, tag: "narrower", ic: "minimize-2" }] : []),
          { v: `${t} and 40 km around`, tag: "wider", ic: "maximize-2" },
          ...hits.slice(0, city ? 1 : 2).map(x => ({ v: x.v, tag: "wider", ic: "maximize-2" })),
          ...(cty ? [{ v: cty, tag: "wider", ic: "maximize-2" }] : [])
        ].slice(0, 4);
      }
      if (g.live)
        return X.real
          ? []
          : (g.sug || [])
              .filter(v => nw(v) !== n)
              .slice(0, 3)
              .map(v => ({ v, ic: g.ic }));
      const vals = (g.list && g.list.length ? g.list.map(x => x.v) : (g.opts || []).map(o => String(o[0]))).filter(
          v => nw(v) !== n
        ),
        w = n.split(" ")[0];
      return [...vals.filter(v => nw(v).includes(w)), ...vals.filter(v => !nw(v).includes(w))]
        .slice(0, 3)
        .map(v => ({ v, ic: g.ic }));
    };
    const finds = (/** @type {Needs} */ X, /** @type {string} */ k, /** @type {string} */ q) => {
      prep(X);
      const g = X.groups.find(y => y.id === k) || none,
        nq = nrm(q.trim()),
        all =
          g.list && g.list.length
            ? g.list.map(x => x.v)
            : (g.opts || []).map(o => String(o[0])).concat(X.real ? [] : g.sug || []);
      /** @type {[string, number, number][]} */
      const ranked = all.map((v, i) => [v, rank({ v }, nq), i]);
      const hit = nq
        ? ranked
            .filter(a => a[1] >= 0)
            .sort((a, b) => a[1] - b[1] || a[2] - b[2])
            .map(a => a[0])
        : all;
      return { rows: hit.slice(0, nq ? 3 : 4), n: hit.length, of: all.length };
    };
    const article = (/** @type {string} */ w) => (/^[aeiou]/i.test(w) ? "an" : "a");
    /* the compact menu: a header (the field's icon and short name), a few rows, the actions; items[] are the rows the keyboard walks */
    function menuHtml(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ s) {
      const mo = B.menu;
      B.items = [];
      if (!mo) return "";
      prep(X); /* the value lists of the fields (the people search's lists, live fields) */
      const P = piecesOf(s),
        x = mo.a != null ? P.find(p => p.a === mo.a) : null;
      if (mo.a != null && !x) {
        B.menu = null;
        return "";
      }
      const k = x ? x.key : mo.k,
        f = fld(k ?? ""),
        items = B.items,
        hl = (/** @type {string} */ v, /** @type {string} */ q) => (q ? mk(K, v, q) : K.esc(v));
      /**
       * @param {string} act
       * @param {string} ic
       * @param {string} label
       * @param {{ html?: string, tag?: string, go?: number, k?: string, v?: string }} [o]
       */
      const it = (act, ic, label, o = {}) => {
        const n = items.push({ act, ...o }) - 1;
        return `<button class="o01sl-mo${n === B.mi ? " act" : ""}" data-s-mo="${n}">${K.ic(ic)}<span>${o.html || K.esc(label)}</span>${o.tag ? `<small>${K.esc(o.tag)}</small>` : ""}${o.go ? K.ic("chevron-right", "go") : ""}</button>`;
      };
      /** @param {number} [q] */
      const head = (/** @type {string} */ ic, /** @type {string} */ name, /** @type {string} */ fam, q) =>
        `<div class="o01sl-mh"><span class="o01sl-mt fam-${fam}">${K.ic(ic)}</span><b>${K.esc(name)}</b>${q ? `<span class="o01sl-mq">?</span>` : ""}</div>`;
      const find = (/** @type {string} */ ph) =>
        `<label class="o01sl-mf">${K.ic("search")}<input data-s-mq autocomplete="off" spellcheck="false" placeholder="${K.esc(ph)}" value="${K.esc(mo.q || "")}"></label>`;
      const acts = (/** @type {boolean} */ chg, /** @type {boolean} */ unmark) =>
        `<div class="o01sl-div"></div>${chg ? it("change", "replace", "Change the field", { go: 1 }) : ""}${it("out", "ban", "Leave out")}${unmark ? it("rm", "eraser", "Remove the mark") : ""}`;
      let body = "",
        wide = false;
      if (mo.view === "add") {
        const said = new Set(P.map(p => p.key)),
          q = nrm((mo.q || "").trim()),
          left = F21.filter(id => !said.has(id)),
          /** @type {[string, number, number][]} */
          ranked = left.map((id, i) => [id, q ? rank({ v: SN[id] }, q) : 0, i]),
          hit = ranked
            .filter(a => a[1] >= 0)
            .sort((a, b) => a[1] - b[1] || a[2] - b[2])
            .map(a => a[0]);
        wide = true;
        body =
          head("plus", "Add a field", "other") +
          find("Search the fields") +
          hit
            .slice(0, 4)
            .map(id => it("field", fld(id).ic, SN[id], { k: id, html: hl(SN[id], mo.q) }))
            .join("") +
          `<div class="o01sl-more">${Math.min(4, hit.length)} of ${left.length} fields not said yet</div>`;
      } else if (mo.view === "find") {
        const r = finds(X, k ?? "", mo.q || ""),
          g = X.groups.find(y => y.id === k) || none;
        wide = true;
        body =
          head(f.ic, `Add ${article(f.name)} ${f.name.toLowerCase()}`, f.fam) +
          find(`Search ${f.name.toLowerCase()}`) +
          r.rows.map(v => it("add", f.ic, v, { k, v, html: hl(v, mo.q) })).join("") +
          ((mo.q || "").trim() && !r.rows.some(v => nw(v) === nw(mo.q)) && (g.live || !r.rows.length)
            ? it("add", "plus", "", { k, v: mo.q.trim(), html: `Add “${K.esc(mo.q.trim())}”` })
            : "") +
          `<div class="o01sl-more">${r.of ? `${r.rows.length} of ${r.n} ${(mo.q || "").trim() ? "matches in " : ""}${r.of} ${(g.l || f.name).toLowerCase()}` : "Type a value, then Enter"}</div>`;
      } else if (mo.view === "change")
        body =
          head(f.ic, f.name, f.fam) +
          `<div class="o01sl-q">Change the field to</div>` +
          ["skills", "key", "titles", "comp", "ind", "loc"]
            .filter(id => id !== k)
            .slice(0, 4)
            .map(id => it("setk", fld(id).ic, SN[id], { k: id }))
            .join("");
      else if (x?.unsure === "years")
        body =
          head(f.ic, f.name, f.fam, 1) +
          `<div class="o01sl-q">“${K.esc(x.t)}” of what?</div>` +
          Object.keys(YW)
            .map(id => it("setk", fld(id).ic, YW[id], { k: id }))
            .join("") +
          acts(false, true);
      else if (x?.unsure)
        body =
          head(f.ic, f.name, f.fam, 1) +
          `<div class="o01sl-q">Is ${K.esc(x.t)} ${article(f.name)} ${f.name.toLowerCase()}?</div>` +
          it("keep", "check", "Keep") +
          it("rm2", "x", "Not this", { tag: "plain words" }) +
          acts(true, false);
      else {
        const g = X.groups.find(y => y.id === k) || none,
          srch = !!(g.list && g.list.length) || !!g.live,
          q = (mo.q || "").trim();
        wide = srch && !!q;
        const rows = q
          ? finds(X, k ?? "", q)
              .rows.map(/** @returns {Alt} */ v => ({ v, ic: f.ic }))
              .concat(
                g.live && !finds(X, k ?? "", q).rows.some(v => nw(v) === nw(q)) ? [{ v: q, ic: "plus", typed: 1 }] : []
              )
          : alts(X, k ?? "", x?.t ?? "");
        body =
          head(f.ic, f.name, f.fam) +
          (srch ? find(k === "loc" ? "Search another place" : `Search ${(g.l || f.name).toLowerCase()}`) : "") +
          rows
            .map(r => it("alt", r.ic, r.v, { v: r.v, tag: r.tag, html: r.typed ? `Use “${K.esc(r.v)}”` : hl(r.v, q) }))
            .join("") +
          acts(true, true);
      }
      if (B.mi >= items.length) B.mi = Math.max(0, items.length - 1);
      return `<div class="o01sl-mn${wide || mo.view === "add" || mo.view === "find" ? " wide" : ""}" data-s-menu role="menu" data-view="${mo.view}">${body}</div>`;
    }

    /* One writer for three places: New search (the row "Scored by"), the page of a need (one line above the people, screen-need.js) and the
     list of a search (screen-searches-score.js). The sentence becomes one criterion in the person's own words; it scores nobody until the
     confirm click, which adds it to the need (X.addCrit, data.js) and confirms the criteria. ---- */
    /** @type {{ [where: string]: CwState }} */
    const CW = {
      search: { open: false, st: "edit", text: "", props: [] },
      need: { open: false, st: "edit", text: "", props: [] }
    };
    const CWCORE = ["titles", "years", "lang"];
    const lst = (/** @type {string[]} */ a) =>
      a.length < 2 ? a[0] || "" : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
    /* the sentence the writer starts from: the pieces the service read in the search sentence (the place is a search criterion, never a score) */
    const cwSentence = (/** @type {string} */ s) => {
      const P = piecesOf(s).filter(p => !p.excl && p.key !== "loc");
      if (!P.length) return String(s || "").trim();
      const mu = P.filter(p => CWCORE.includes(p.key)).map(p => p.t),
        ni = P.filter(p => !CWCORE.includes(p.key)).map(p => p.t);
      return mu.length
        ? `Must have ${lst(mu)}${ni.length ? `; better with ${lst(ni)}` : ""}`
        : `Better with ${lst(ni)}`;
    };
    const cwPropose = (/** @type {string} */ where, /** @type {string} */ text, /** @type {() => void} */ repaint) => {
      const S = CW[where];
      text = String(text || "")
        .trim()
        .slice(0, 6000);
      if (!text) return;
      Object.assign(S, { text, st: "proposed", props: [{ name: nameOf(text), source: text, must: false }] });
      repaint();
    };
    const cwConfirm = (/** @type {Needs} */ X, /** @type {string} */ where) => {
      const S = CW[where];
      if (!S.props.length) return 0;
      const n = X.addCrit(S.props).length;
      X.confirmCrit();
      Object.assign(S, { open: false, st: "edit", props: [] });
      return n;
    };
    /* the criterion for review, with the weight it gets, and the confirm button */
    const cwReview = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ where) => {
      const S = CW[where],
        share = Math.round(100 / (X.model.scored.length + 1));
      return `<div class="o01sl-cr-rv" data-s-cwrv="${where}"><div class="o01sl-cr-rh"><b>From your sentence</b><button class="o01sl-cr-x" data-s-cwx="${where}" aria-label="Close" data-tip="Close">${K.ic("x")}</button></div>
      ${S.props.map(p => `<div class="o01sl-cr-pr"><span data-tip="${K.esc(p.source)}">${K.esc(p.name)}</span><em class="num">${share}%</em></div>`).join("")}
      <div class="o01sl-cr-ft"><a class="lnk" data-go="o01-criteria">Edit on the Criteria screen</a><span class="sp"></span><button class="btn pri sm" data-s-cwok="${where}">${K.ic("check")}Confirm the criterion</button></div></div>`;
    };
    O01CW = { CW, propose: cwPropose, confirm: cwConfirm, review: cwReview };
    /* New search: under the box, "Scored by" and one pill per criterion (must-haves dark with a shield, nice-to-haves with their weight);
     no confirmed criteria: one dashed pill "+ Assessment criteria". A click on it opens the writer in the place of the row. */
    const critRow = (/** @type {App} */ K, /** @type {Needs} */ X) => {
      const S = CW.search;
      if (S.open) {
        return `<div class="o01sl-cr-wr" data-s-cwwr><div class="o01sl-cr-wh">${K.ic("list-checks")}<b>Write the assessment criteria</b><span class="sp"></span><button class="o01sl-cr-x" data-s-cwx="search" aria-label="Close" data-tip="Close">${K.ic("x")}</button></div>
        <small class="o01sl-cr-q">Who should score highest? Say it in one sentence.</small>
        <textarea class="o01sl-cr-t" data-s-cwq rows="2" spellcheck="false">${K.esc(S.text)}</textarea>
        <small class="o01sl-cr-from">${K.ic("corner-left-up")}Started from your search sentence, which stays as it is in the box.</small>
        ${S.st === "proposed" ? cwReview(K, X, "search") : `<div class="o01sl-cr-act"><small>The AI reads each person on your words. You check them before they score.</small><span class="sp"></span><button class="btn sm" data-s-cwx="search">Cancel</button><button class="btn pri sm" data-s-cwgo="search">Add as a criterion</button></div>`}</div>`;
      }
      if (!X.critOK())
        return `<div class="o01sl-cr" data-s-crit><span class="o01sl-cr-l">Scored by</span><button class="o01sl-cr-p add" data-s-cwopen>${K.ic("plus")}Assessment criteria</button><span class="muted" data-s-critok>Not confirmed</span></div>`;
      const m = X.model,
        ok = X.critOK(),
        on = ok && typeof X.okDate === "function" ? X.okDate(ok) : "";
      return `<div class="o01sl-cr" data-s-crit><span class="o01sl-cr-l">Scored by</span>${m.crit.map(c => (c.must ? `<span class="o01sl-cr-p must" data-tip="${K.esc(c.def || c.name)}">${K.ic("shield-check")}${K.esc(c.name)}</span>` : `<span class="o01sl-cr-p" data-tip="${K.esc(c.def || c.name)}">${K.esc(c.name)}<small class="num">${m.S.w[c.id] || 0}%</small></span>`)).join("")}${on ? `<span class="muted" data-s-critok>${K.ic("circle-check")}Confirmed on ${K.esc(on)}</span>` : ""}<a class="o01sl-cr-ed" data-go="o01-criteria" data-tip="Edit the assessment criteria" aria-label="Edit the assessment criteria">${K.ic("pencil")}</a></div>`;
    };
    /* Kept in ui.search; stored with the search as bkind (and bdays). */
    const AV = () => {
      const r = SR();
      if (!r.avail || typeof r.avail !== "object") r.avail = { now: false, soon: false, days: 60 };
      return r.avail;
    };
    const avKind = (/** @type {{ now: boolean, soon: boolean }} */ a) =>
      a.now && a.soon ? "bench-soon" : a.now ? "bench" : a.soon ? "soon" : "candidates";
    const avLabel = (/** @type {{ now: boolean, soon: boolean, days: number }} */ a) =>
      a.now && a.soon
        ? `Now or in ${a.days} days`
        : a.now
          ? "Available now"
          : a.soon
            ? `Free in ${a.days} days`
            : "Any time"; /* short: the bar of the box stays on one line */
    const avMenu = (/** @type {App} */ K) => {
      const a = AV();
      return `<div class="o01sl-avm" data-s-avm role="dialog" aria-label="Availability in the CRM"><div class="o01sl-mh"><span class="o01sl-mt">${K.ic("database")}</span><b>Availability in the CRM</b></div>
      <label class="o01sl-avr"><input type="checkbox" data-s-avnow ${a.now ? "checked" : ""}><span>Available now</span><small>on the bench</small></label>
      <label class="o01sl-avr"><input type="checkbox" data-s-avsoon ${a.soon ? "checked" : ""}><span>Free soon, within</span><input type="number" class="o01sl-avd" data-s-avdays min="1" max="365" step="1" value="${a.days}"><span>days</span></label>
      <div class="o01sl-more">Nothing ticked: every candidate of the CRM.</div></div>`;
    };
    const srcShare = () => (M.src.has("LinkedIn") ? 0.925 : 0) + (M.src.has("CRM") ? 0.075 : 0);
    const srcLabel = () => [...M.src].map(s => (s === "LinkedIn" ? APPSERVICE.search : s)).join(" and ") || "no source";
    function checks(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {boolean} */ file) {
      if (!file) return boxRow(K, X, M.q);
      /** @type {[string, string, boolean, boolean][]} */
      let r = read(file ? M.fq : M.q).map(x => [...x, false]);
      /* a file: a field is found when the AI found it in the pasted text, or, for the sample file, when the need already has values for it. Presence only. */
      if (file)
        r = r.map(([l, icn, v]) =>
          v
            ? [l, icn, v, false]
            : [
                l,
                icn,
                M.file && (M.file.text || M.file.unread)
                  ? !!(M.ai && M.ai.found.includes(l))
                  : !!(X.groups.find(g => g.id === FROM[l]) || { inc: [] }).inc.length,
                true
              ]
        );
      const miss = r.filter(x => !x[2]),
        note =
          file && M.file && M.file.text && M.ai && M.ai.off
            ? `<span class="o01loc" data-s-ainote>${K.ic("info")}AI not reached: sample shown</span>`
            : "";
      return `<div class="o01chips">${r.map(([l, icn, v, ff], i) => `<span class="o01chip ${v ? "on" : ""}" data-f="${i}">${K.ic(v ? (ff ? "file-text" : "check") : icn)}<b>${l}</b><em>${v ? "found" : "not said"}</em></span>`).join("")}${note}<span class="o01loc" data-tip="${file ? "The agent of this search read the file and filled the fields." : "A small decision model on this computer finds the fields in the text. No language model is called."}">${K.ic(file ? "sparkles" : "cpu")}${file ? "Read from the file by the agent of this search" : svcShown(M.q) ? "Read by Intent-1 as you type" : "Read on this computer as you type"}</span></div>
      ${miss.length ? `<div class="o01add">${K.ic("corner-down-right")}<span>Add ${miss[0][0].toLowerCase()}</span>${ADD[miss[0][0]].map(v => `<button class="chip sm" data-s-add="${K.esc(v)}">${K.ic("plus")}${K.esc(v)}</button>`).join("")}</div>` : `<div class="o01add ok">${K.ic("check-check")}<span>${K.esc(APPBRAND.name)} has what it needs for a first search</span></div>`}`;
    }
    /* the six fields of a pasted job description: found or missing, read by the AI (read-need), the local check when it is not reached */
    const jdChecks = (/** @type {App} */ K) => {
      const f = (M.ai && M.ai.found) || [],
        w = M.ai && M.ai.wait;
      return `${M.ai && !M.ai.off && !w && M.ai.sample && AiSampleLine ? AiSampleLine.html(true) : ""}<div class="o01chips">${DET.map(
        ([l, icn]) => {
          const v = f.includes(l);
          return `<span class="o01chip ${v ? "on" : ""}">${K.ic(v ? "check" : icn)}<b>${l}</b><em>${v ? "found" : "not said"}</em></span>`;
        }
      ).join(
        ""
      )}<span class="o01loc" ${M.ai && M.ai.off ? "data-s-ainote" : ""}>${K.ic(M.ai && M.ai.off ? "info" : "sparkles")}${M.ai && M.ai.off ? "AI not reached: sample shown" : w ? `${K.esc(APPBRAND.name)} is reading the text` : M.ai && M.ai.local ? "Read on this computer. Paste or edit to ask the agent" : M.ai && M.ai.sample ? "Sample reading" : "Read by the agent of this search"}</span></div>`;
    };
    const fileRow = (/** @type {App} */ K) => {
      const f = M.file;
      if (!f) return "";
      return `<div class="o01file"><span class="tile sm t-soft">${K.ic(f.ic)}</span><span class="t"><b>${K.esc(f.name)}</b><small>${K.esc(f.meta)}</small></span>${f.unread ? K.pill("Not read here", "mute", "info") : K.pill("Read", "good", "check")}<button class="btn icon sm" data-s-nofile data-tip="Remove">${K.ic("x")}</button></div>`;
    };
    const TRY = [
      "Claim managers in Brussels or Antwerp, 8+ years in rail or energy, FIDIC, Dutch",
      "Contract engineers in Belgium with 5 to 10 years in construction, French",
      "Senior contract managers who worked at a grid operator, Dutch and English"
    ];
    /** @type {[string, string, string, string][]} */
    const WAYS = [
      ["similar", "Find similar", "users", "From up to 5 profiles or a CV"],
      ["jd", "Job description", "file-text", "From CRM, pasted or uploaded"],
      ["boolean", "Boolean", "braces", "Write the expression yourself"],
      ["manual", "Select manually", "sliders-horizontal", "Every search criterion, one by one"]
    ];
    const /** @type {{ [key: string]: number }} */ COUNT = { similar: 860, jd: 1240, boolean: 1420 };
    const /** @type {{ [key: string]: string }} */ MST = {
        "m-range": "years",
        "m-options": "level",
        "m-keywords": "key",
        "m-spot": "spot",
        "m-ind": "ind",
        "m-loc": "loc",
        "m-lang": "lang",
        "m-live": "titles"
      },
      /** @type {{ [key: string]: string }} */ TAQ = { "m-ind": "eng", "m-loc": "", "m-live": "contract" },
      way = (/** @type {string} */ st) => (MST[st] ? "manual" : st); /* drawn states of the manual search */
    /* THis cannot be"): a start window opened from a need (its link
     names from=need, or from=need-searches for the four buttons of the Searches tab) closes back to that need, on the tab it came from. Opened on this
     screen itself it closes to this screen, as before. */
    /* need-search (N4): a window opened over a need (screen-need-search.js hosts this screen there) closes through the host: the need as it was */
    const closeWay = (/** @type {App} */ K) => {
      if (K.nsxClose) return K.nsxClose();
      const f = K.arg("from") || "";
      if (/^need/.test(f) && K.arg("state") === way(K.state()))
        return K.go("o01-need", null, f === "need-searches" ? "tab=searches" : "");
      K.setState("loaded");
    };
    const manualCount = (/** @type {Needs} */ X) =>
      Math.round(
        2140 *
          X.groups.reduce(
            (a, g) =>
              a *
              1.07 ** Math.max(0, g.inc.length - (g.base ?? (g.base = g.inc.length))) *
              0.94 ** Math.max(0, g.exc.length - (g.bexc ?? (g.bexc = g.exc.length))),
            1
          )
      );
    const fmt = (/** @type {number} */ n) => n.toLocaleString("en-US");

    /* scores of the open need only once its assessment criteria are confirmed; before that the order of the list */
    const byScore = (/** @type {App} */ K, /** @type {Needs} */ X) =>
      X.critOK() ? [...K.P].sort((a, b) => (X.scoreOf(b) ?? 0) - (X.scoreOf(a) ?? 0)) : [...K.P];
    /** @returns {SearchUi} */
    const SR = () => AppStore.get("ui.search", { pick: null }, 1);
    /* One draft per need
     (ui.search.byNeed, by the need's key) and one for the general New search (ui.search.q, as before); both stay after a reload.
     New search opened by a click on a link to it from the page of a need (the four ways, the top bar, Run a search) shows and keeps that need's draft;
     opened any other way, the general one. O01SEARCHFOR: draft(key), setDraft(key, text), run(key, text): New search for that need, then its own
     Run search (the confirm step): with the sentence when there is one, else the search written in chips (Select manually). */
    const Q0 = M.q,
      /** @type {{ for: string | null, at: number, shown: string | null | undefined }} */
      DR = { for: null, at: 0, shown: undefined };
    const draftOf = (/** @type {string | null | undefined} */ k) => {
      const r = SR();
      return k ? String((r.byNeed || {})[k] || "") : typeof r.q === "string" ? r.q : O01X && O01X.real ? "" : Q0;
    };
    const setDraft = (/** @type {string | null | undefined} */ k, /** @type {string} */ v) => {
      const r = SR();
      if (k) {
        r.byNeed = r.byNeed || {};
        if (String(v || "").trim()) r.byNeed[k] = String(v);
        else delete r.byNeed[k];
      } else r.q = String(v || "");
      AppStore.save("ui.search");
    };
    const needKey = () => {
      const X = O01X;
      return X && X.open && O01NEED ? O01NEED.key(X.open) : null;
    };
    const forNeed = (/** @type {Needs} */ X) =>
      DR.for && O01NEED
        ? X.needs.find(n => O01NEED.key(n) === DR.for) || null
        : null; /* r12: the need New search was opened for, or null */
    document.addEventListener(
      "click",
      e => {
        const a = near(e, '[data-go="o01-search"]');
        if (!a) return;
        DR.for = document.querySelector("#view .scr.v-o01-need") ? needKey() : null;
        DR.at = Date.now();
      },
      true
    );
    O01SEARCHFOR = {
      draft: (/** @type {string | null | undefined} */ k) => draftOf(k || null),
      setDraft,
      /* similar-pop S6: the settings "Use this search" kept for the need the window is for (or k), or null */
      simOf(/** @type {string | null | undefined} */ k) {
        const r = SR(),
          s = r.sim && r.sim[k || spKey()];
        return s && s.used ? JSON.parse(JSON.stringify(s.used)) : null;
      },
      /* need-search (N9): this screen drawn inside a need's Searches tab (screen-need-search.js). host(k) keeps the drawing for that need; with fresh,
       a new reading starts from that sentence (nothing read yet). hostClear(): the reading is dropped (Change, Escape, the search opened). */
      host(
        /** @type {string | null | undefined} */ k,
        /** @type {string} */ text,
        /** @type {boolean | undefined} */ fresh
      ) {
        DR.for = k || null;
        DR.at = Date.now();
        if (!fresh) return;
        const t = String(text || "").trim();
        if (t) {
          setDraft(k, t);
          M.q = t;
        }
        DR.shown = null;
        M.read = null;
        M.reading = 0;
      } /* DR.shown: the next drawing takes the need's draft, after its first reading of the store */,
      hostClear() {
        M.read = null;
      },
      run(/** @type {string | null | undefined} */ k, /** @type {string} */ text) {
        const K = APP;
        if (!K) return;
        const t = String(text || "").trim(),
          st = t ? "loaded" : "manual";
        if (t) setDraft(k, t);
        DR.for = k || null;
        DR.at = Date.now();
        K.go("o01-search");
        if (K.state() !== st) K.setState(st);
        let i = 0;
        const press = () => {
          const b = oneOf(
            document,
            st === "loaded" ? "#view .o01bx [data-s-run]" : "#view .o01sheet [data-s-run]",
            HTMLButtonElement
          );
          if (b && !b.disabled) return b.click();
          if (++i < 30) requestAnimationFrame(press);
        };
        press();
      },
      /* The New search box keeps its own wiring (menus, steps of 12 words). */
      box(
        /** @type {App} */ K,
        /** @type {HTMLTextAreaElement | null | undefined} */ ta,
        /** @type {HTMLElement | null | undefined} */ hl
      ) {
        if (!ta || !hl) return;
        /** @type {{ fields: NonNullable<BoxAnswer["fields"]> } | null} */
        let ans = null;
        let /** @type {ReturnType<typeof setTimeout> | 0} */ tm = 0,
          fly = 0,
          /** @type {Set<string>} */ shown = new Set();
        const ease = (getComputedStyle(document.documentElement).getPropertyValue("--ease") || "").trim() || "ease-out",
          still = () =>
            document.documentElement.classList.contains("still") ||
            !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const draw = (caretOn = document.activeElement === ta) => {
          const v = ta.value,
            c = caretOn && ta.selectionStart === ta.selectionEnd ? ta.selectionEnd : -1,
            /** @type {[number, number] | null} */
            sl = caretOn && ta.selectionStart < ta.selectionEnd ? [ta.selectionStart, ta.selectionEnd] : null,
            keep = { menu: B.menu, ring: B.ring, kf: B.kf };
          Object.assign(B, { menu: null, ring: null, kf: -1 });
          SVC = { q: v, fields: (ans && ans.fields) || [] };
          let h = "";
          try {
            h = mirror(K, v, c, sl);
          } finally {
            SVC = null;
            Object.assign(B, keep);
          }
          if (hl._h === h) return;
          hl._h = h;
          hl.innerHTML = h;
          K.icons();
          hl.scrollTop = ta.scrollTop;
          const now = new Set();
          qsa(hl, ".o01sl-pk").forEach(m => {
            const id = m.dataset.k + "|" + m.textContent.trim().toLowerCase();
            now.add(id);
            if (!shown.has(id) && !still() && m.animate)
              m.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: ease });
          });
          shown = now;
        };
        const ask = () => {
          if (fly) return;
          const v = ta.value;
          if (!v.trim()) {
            ans = null;
            return draw();
          }
          fly = 1;
          const ctl = new AbortController(),
            t4 = setTimeout(() => ctl.abort(), 4500);
          fetch("/api/v3/autocomplete", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              text: v,
              identified: [],
              ...(navigator.language ? { language: navigator.language } : {})
            }),
            signal: ctl.signal
          })
            .then(r => (r.ok ? r.json() : null))
            .catch(() => null)
            .then((/** @type {BoxAnswer | null} */ j) => {
              clearTimeout(t4);
              fly = 0;
              if (j && Array.isArray(j.fields))
                ans = { fields: j.fields.filter(x => x && typeof x.text === "string" && x.text.trim()) };
              if (!ta.isConnected) return;
              draw();
              if (ta.value !== v) later();
            });
        };
        const later = () => {
          clearTimeout(tm);
          tm = setTimeout(ask, 150);
        };
        ta.addEventListener("input", () => {
          draw();
          later();
        });
        ["keyup", "keydown", "click", "focus", "select"].forEach(ev =>
          ta.addEventListener(ev, () => setTimeout(() => draw()))
        );
        ta.addEventListener("blur", () => draw(false));
        ta.addEventListener("scroll", () => {
          hl.scrollTop = ta.scrollTop;
        });
        /* a press lands where the text is seen (the pieces make the drawn text wider than the field's own) */
        const offAt = (/** @type {number} */ x, /** @type {number} */ y) => {
          hl.style.pointerEvents = "auto";
          ta.style.pointerEvents = "none";
          const hit = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
          hl.style.pointerEvents = "";
          ta.style.pointerEvents = "";
          if (!hit || !hl.contains(hit.startContainer)) return null;
          const rg = document.createRange();
          rg.setStart(hl, 0);
          rg.setEnd(hit.startContainer, hit.startOffset);
          return Math.min(rg.toString().replace(/\u200b/g, "").length, ta.value.length);
        };
        ta.addEventListener("mousedown", e => {
          if (e.button !== 0 || e.detail > 1 || e.shiftKey) return;
          const n0 = offAt(e.clientX, e.clientY);
          if (n0 == null) return;
          e.preventDefault();
          ta.focus({ preventScroll: true });
          ta.setSelectionRange(n0, n0);
          draw();
          const move = (/** @type {MouseEvent} */ m) => {
            const n = offAt(m.clientX, m.clientY);
            if (n != null) {
              ta.setSelectionRange(Math.min(n0, n), Math.max(n0, n), n < n0 ? "backward" : "forward");
              draw();
            }
          };
          const up = () => {
            window.removeEventListener("mousemove", move, true);
            window.removeEventListener("mouseup", up, true);
          };
          window.addEventListener("mousemove", move, true);
          window.addEventListener("mouseup", up, true);
        });
        draw(false);
        if (ta.value.trim()) ask();
      }
    };
    /*
     The settings of the window, kept by need in ui.search.sim[<the need's key, "_" for the general New search>] (a reload and a second opening show them):
       seeds  [{ t: "p", id } a person of Moonshine | { t: "li", url } a pasted profile address of the people search | { t: "cv", name, size, st, f } a resume file]
              (null until a person changes them: sample mode starts from the need's first two people, as before; real mode from none)
       ed     { <part>: { add: [values], rm: [values] } }   the values a person added or removed, by part
       off    { <part>: true }                              a part not used ("Do not use keywords")
       depth  1 to 10 (the engine's DEPTH_MIN, DEPTH_MAX, server/app/similar/levels.mjs)   max  1 to O01RUNMAX (a search run's limit)
     The six parts come from the seeds by the code that reads a profile today: a person's own fields (location, languages, skills, positions' titles and
     industries, years_total: the shape of data.js toPerson); a resume's text by the sentence service (/api/v3/autocomplete), as the box reads a
     sentence. A profile address is not read before a run: a part no seed gives says so; nothing is invented.
     The cost line is the server's own estimate (POST /api/v3/similar/estimate, no paid call): its "ceiling" credits shown as the most the
     search can spend, asked again for each new cap; an answer with no ceiling (a people search with no cost) shows no line. ---- */
    /** @type {[string, string, string, string][]} */
    const SPP = [
      ["loc", "Location", "map-pin", "place"],
      ["lang", "Languages", "languages", "language"],
      ["key", "Keywords", "key-round", "keyword"],
      ["titles", "Job titles", "briefcase", "job title"],
      ["ind", "Industries", "factory", "industry"],
      ["years", "Years", "clock", "range of years"]
    ];
    const SP_DEPTH = 4,
      SP_MAX = 100,
      SP_STEP = 10,
      SP_SEEDS = 5; /* depth as drawn; max as a search run with no maximum (docs/CONSTANTS.md row 18) */
    /** @type {{ open: string | null, adding: string | null, pyr: boolean, find: string | null, pq: string, cost: { key: string | null, ans: SimCost | null }, last: { [need: string]: SimSnap }, over?: boolean, ct?: ReturnType<typeof setTimeout> }} */
    const SPU = { open: null, adding: null, pyr: false, find: null, pq: "", cost: { key: null, ans: null }, last: {} };
    const spKey = () => DR.for || "_";
    /** @returns {SimSet} */
    const spS = (/** @type {App} */ K) => {
      const r = SR();
      if (!r.sim || typeof r.sim !== "object") r.sim = {};
      const k = spKey();
      let s = r.sim[k];
      if (!s || typeof s !== "object") s = r.sim[k] = { seeds: null, ed: {}, off: {}, depth: SP_DEPTH, max: SP_MAX };
      if (!s.ed || typeof s.ed !== "object") s.ed = {};
      if (!s.off || typeof s.off !== "object") s.off = {};
      if (!Number.isInteger(s.depth) || s.depth < 1 || s.depth > 10) s.depth = SP_DEPTH;
      if (!Number.isInteger(s.max) || s.max < 1) s.max = SP_MAX;
      if (!Array.isArray(s.seeds)) {
        const X = data(K),
          old = Array.isArray(r.pick) ? r.pick : null;
        s.seeds = (
          old ||
          (X.real
            ? []
            : spNeedPeople(K, X)
                .slice(0, 2)
                .map(p => p.id))
        )
          .slice(0, SP_SEEDS)
          .map(id => ({ t: "p", id }));
        s.dflt = true;
      }
      return Object.assign(s, { seeds: s.seeds });
    };
    /* J30.1 (signed: "adds a seed" writes x.searches): the seeds of the window are kept as this need's draft search, { draft: true, way:
     "similar", need, at: null, seeds: [{ t, id, name } | { t: "li", url } | { t: "cv", name }] }; a page that lists searches skips a draft
     (screen-searches.js, screen-need.js searchesOf), the schedule job runs only a search with a schedule. "Use this search" (addRead) turns
     the draft into the search, in its place; no seed left: the draft goes. The draft also keeps the parts (fields, by part: loc, lang, key, titles, ind, years; off: the parts left out), depth and max. */
    const spDraft = (/** @type {SimSet} */ s) => {
      const X = O01X,
        K = APP;
      if (!X || !Array.isArray(X.searches) || !s || !Array.isArray(s.seeds) || typeof X.save !== "function") return;
      const need = typeof X.openPlace === "function" ? X.openPlace() : null,
        i = X.searches.findIndex(x => x && x.draft === true && x.way === "similar" && x.need === need);
      const nameOf = (/** @type {string | undefined} */ id) =>
        (((K && K.P) || []).find(p => p && String(p.id) === String(id)) || {}).name || "";
      const seeds = s.seeds.map(z =>
        z.t === "p"
          ? { t: "p", id: z.id, name: nameOf(z.id) }
          : z.t === "li"
            ? { t: "li", url: z.url }
            : { t: z.t, name: z.name || "" }
      );
      if (!seeds.length) {
        if (i >= 0) {
          X.searches.splice(i, 1);
          X.save("searches");
        }
        return;
      }
      /** @type {Search} */
      const d =
        i >= 0
          ? X.searches[i]
          : { ...DRAFT, way: "similar", need, at: null, name: "Find similar (draft)", fields: {}, src: "", ic: "" };
      d.seeds = seeds;
      d.depth = s.depth;
      d.max = s.max;
      d.off = SPP.map(([k]) => k).filter(
        k => s.off[k]
      ); /* the parts as the window shows them (a part left out: none), the depth, the cap */
      if (K) {
        const v = spVals(K, s);
        /* a draft keeps each part as a plain list of values; the search made of it has fields */
        Object.assign(d, { fields: Object.fromEntries(SPP.map(([k]) => [k, s.off[k] ? [] : v[k]])) });
      }
      d.edited = new Date().toISOString();
      if (i < 0) X.searches.push(d);
      X.save("searches");
    };
    const spSave = (/** @type {SimSet | null | undefined} */ s) => {
      if (s) delete s.dflt;
      AppStore.save("ui.search");
      if (s && !s.dflt) spDraft(s);
    };
    /* the people kept on the need the window is for (O01NEEDPPL, the need page's one answer), by score; no need: the people of Moonshine by score */
    const spNeedPeople = (/** @type {App} */ K, /** @type {Needs} */ X) => {
      const n = forNeed(X) || X.open,
        P = n && O01NEEDPPL ? O01NEEDPPL.of(n).people : null,
        top = byScore(K, X);
      return P ? top.filter(p => P.includes(p)) : top;
    };
    const spPerson = (/** @type {App} */ K, /** @type {string | undefined} */ id) =>
      K.P.find(p => p && p.id === id) || null;
    const spHandle = (/** @type {string | null | undefined} */ u) => {
      const m = String(u || "").match(/linkedin\.com\/in\/([^/?#\s]+)/i);
      return m ? m[1] : null;
    };
    const spFrom = (/** @type {App} */ K, /** @type {SimSet} */ s) => {
      /** @type {{ [part: string]: string[] }} */
      const o = { loc: [], lang: [], key: [], titles: [], ind: [], years: [] },
        /** @type {number[]} */ yrs = [],
        add = (/** @type {string} */ k, /** @type {unknown} */ v0) => {
          const v = String(v0 == null ? "" : v0).trim();
          if (v && !o[k].some(x => nw(x) === nw(v))) o[k].push(v);
        };
      s.seeds.forEach(z => {
        if (z.t === "p") {
          const p = spPerson(K, z.id);
          if (!p) return;
          const pl = String(p.location || "")
            .split(",")
            .map(x => x.trim())
            .filter(Boolean);
          if (pl.length) add("loc", pl[pl.length - 1]);
          (p.languages || []).forEach(l => add("lang", typeof l === "string" ? l : l && l.name));
          (p.skills || []).forEach(v => add("key", v));
          (p.positions || []).forEach(x => {
            if (x) {
              add("titles", x.title);
              add("ind", x.industry);
            }
          });
          if (p.years_total != null && Number.isFinite(+p.years_total)) yrs.push(+p.years_total);
        } else if (z.t === "cv" && Array.isArray(z.f))
          z.f.forEach(x => {
            const k = {
              loc: "loc",
              lang: "lang",
              skills: "key",
              key: "key",
              titles: "titles",
              ind: "ind",
              years: "years"
            }[keyOf(x.type || x.field)];
            if (k === "years") yrs.push(...(String(x.text).match(/\d+/g) || []).map(Number).filter(v => v <= 60));
            else if (k) add(k, x.text);
          });
      });
      if (yrs.length) {
        const lo = Math.min(...yrs),
          hi = Math.max(...yrs);
        o.years = [lo === hi ? String(lo) : `${lo} to ${hi}`];
      }
      return o;
    };
    const spVals = (/** @type {App} */ K, /** @type {SimSet} */ s) => {
      const b = spFrom(K, s);
      /** @type {{ [part: string]: string[] }} */
      const o = {};
      SPP.forEach(([k]) => {
        const e = s.ed[k] || {},
          rm = new Set((e.rm || []).map(nw)),
          v = b[k].filter(x => !rm.has(nw(x)));
        (e.add || []).forEach(x => {
          if (!v.some(y => nw(y) === nw(x))) v.push(x);
        });
        o[k] = k === "years" ? v.slice(-1) : v;
      });
      return o;
    };
    const spWhy = (/** @type {SimSet} */ s) =>
      !s.seeds.length
        ? "No profile to copy yet"
        : s.seeds.every(z => z.t === "li")
          ? `A ${APPSERVICE.searchName} address is read when the search runs, not here`
          : "Not in these profiles";
    const spDsent = (/** @type {number} */ d) =>
      d === 1
        ? "People like your profiles, and no further."
        : `People like your profiles, then people like those, ${d} times.`;
    const spPyr = (/** @type {number} */ d) => {
      const cx = 160,
        top = 16,
        dx = 13.2,
        dy = 17;
      let o = `<circle class="sd" cx="${cx}" cy="${top}" r="5.5"/><circle class="ring" cx="${cx}" cy="${top}" r="5.5"/>`;
      for (let k = 1; k <= 10; k++) {
        const n = 2 * k + 1;
        for (let j = 0; j < n; j++) {
          const off = Math.abs(j - (n - 1) / 2);
          o += `<circle class="lv ${k <= d ? "on" : ""}" data-k="${k}" style="--k:${k};--o:${off}" cx="${(cx + (j - (n - 1) / 2) * dx).toFixed(1)}" cy="${top + k * dy}" r="3.2"/>`;
        }
      }
      const my = top + d * dy + dy / 2;
      o += `<line class="mk" x1="6" x2="258" y1="${my}" y2="${my}"/><g class="pill" transform="translate(264 ${my - 10})"><rect width="54" height="20" rx="10"/><text x="27" y="14">Depth ${d}</text></g>`;
      return `<div class="o01sp-pop" data-sp-pyr role="dialog" aria-label="What depth means"><div class="o01sp-ph"><b>Depth</b><span>closest</span></div><svg class="o01sp-py" viewBox="0 0 320 ${top + 10 * dy + 14}" width="320" height="${top + 10 * dy + 14}" role="img" aria-label="A pyramid of ten levels. Your profiles are at the top; each level is wider.">${o}</svg><div class="o01sp-pf"><small>Each level is wider, and less close to your profiles.</small><span>widest</span></div></div>`;
    };
    /* the seeds the server can start from: a profile address (pasted, or the person's own); a resume or a person with no address cannot */
    /* a seed as the server's similar routes take it (server/app/routes/v3/similar.mjs seedsOf: { id } of the person), its address beside it */
    const spOut = (/** @type {App} */ K, /** @type {SimSet} */ s) =>
      s.seeds.map(z =>
        z.t === "li"
          ? { address: z.url }
          : z.t === "p"
            ? (p =>
                p && p.id != null
                  ? { id: O01SIM.id(p), ...(spHandle(p.linkedin) ? { address: p.linkedin } : {}) }
                  : null)(spPerson(K, z.id))
            : null
      );
    const spCostText = (/** @type {App} */ K, /** @type {SimSet} */ s) => {
      const c = SPU.cost.ans,
        out = spOut(K, s),
        miss = out.filter(x => !x).length,
        f = fmt;
      const tail = miss
        ? ` ${miss === 1 ? "One profile" : f(miss) + " profiles"} cannot start the search on the server (no ${APPSERVICE.searchName} address).`
        : "";
      if (!c) return "Asking the server for the cost of this search";
      if (c.none) return `The cost shows once a profile with a ${APPSERVICE.searchName} address is in the list.` + tail;
      if (c.over)
        return `The similar search of the server takes at most ${f(c.over)} profiles: lower the maximum to see its cost.`;
      if (c.down) return "The server did not answer: the cost of this search is not known." + tail;
      if (c.refused)
        return `The server refused a profile: ${K.esc(c.refused)}. Remove it to run the search.`; /* similar-wire S3 */
      if (c.places) return K.esc(c.places); /* too many places: the run's own words, and the search is off */
      if (c.free) return tail.trim(); /* the people search answers no cost: no credits line */
      return `At most <b class="num">${f(c.ceiling ?? 0)}</b> credits.${tail}`;
    };
    /* the estimate is asked with the run's own filter (screen-searches.js simFilter), so it refuses what the run would refuse */
    const spCost = (/** @type {App} */ K, /** @type {SimSet} */ s, /** @type {() => void} */ paint) => {
      const seeds = spOut(K, s).filter(Boolean),
        flt = O01SIM && O01SIM.filter ? O01SIM.filter(spSnap(K, s)) : null,
        body = JSON.stringify({ seeds, depth: s.depth, max: s.max, ...(flt ? { filter: flt } : {}) });
      if (SPU.cost.key === body) return;
      SPU.cost = { key: body, ans: null };
      if (!seeds.length) {
        SPU.cost.ans = { none: true };
        return paint();
      }
      fetch("/api/v3/similar/estimate", { method: "POST", headers: { "content-type": "application/json" }, body })
        .then(async r => {
          let j = null;
          try {
            j = await r.json();
          } catch (e) {
            j = null;
          }
          return { ok: r.ok, j };
        })
        .catch(() => ({ ok: false, j: null }))
        .then(({ ok, j }) => {
          if (SPU.cost.key !== body) return;
          const e = j && j.error,
            lim = e && e.field === "max" && String(e.message || "").match(/to\s+([\d,]+)/);
          SPU.cost.ans =
            ok && j && Number.isFinite(j.ceiling)
              ? { likely: j.likely, ceiling: j.ceiling, available: j.available }
              : ok && j && j.ceiling == null && !e
                ? { free: true }
                : lim
                  ? { over: +lim[1].replace(/,/g, "") }
                  : e && e.field === "seeds"
                    ? {
                        refused: String(e.message || "this address is not a profile").slice(0, 200)
                      } /* similar-wire S3 */
                    : e && e.field === "filter"
                      ? { places: String(e.message || "").slice(0, 200) }
                      : { down: true };
          paint();
        });
    };
    /* similar-wire S3: no profile the server can start from, or the server refused one: the search is off */
    const swOff = (/** @type {App} */ K) => {
      const s = spS(K);
      return !spOut(K, s).some(Boolean) || !!(SPU.cost.ans && (SPU.cost.ans.refused || SPU.cost.ans.places));
    };
    const spFoot = (/** @type {SimSet} */ s) => `${s.seeds.length}`,
      spFootHTML = (/** @type {App} */ K, /** @type {SimSet} */ s) =>
        `<span class="o01cnt o01sp-foot" data-sp-foot>${K.ic("users")}<b class="num">Up to ${fmt(s.max)}</b> people, ${s.depth} deep, from ${spFoot(s)} ${s.seeds.length === 1 ? "profile" : "profiles"}</span>`;
    const swWhy = (/** @type {App} */ K, /** @type {SimSeed} */ z) =>
      z.t === "cv"
        ? `A resume cannot start the similar search: it needs the person's ${APPSERVICE.searchName} address`
        : z.t === "p" && !spHandle((spPerson(K, z.id) || {}).linkedin)
          ? `No ${APPSERVICE.searchName} address for this person: the similar search cannot start from them`
          : z.t === "li" && SPU.cost.ans && SPU.cost.ans.refused
            ? `The server refused this address: ${SPU.cost.ans.refused}`
            : "";
    const swNote = (/** @type {App} */ K, /** @type {SimSeed} */ z) => {
      const w = swWhy(K, z);
      return w ? `<small class="o01sw-why" data-o01sw-why>${K.ic("circle-alert")}${K.esc(w)}</small>` : "";
    };
    const spSeedRow = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {SimSeed} */ z,
      /** @type {number} */ i
    ) => spSeedRow0(K, X, z, i) + swNote(K, z); /* the reason under its profile */
    const spSeedRow0 = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {SimSeed} */ z,
      /** @type {number} */ i
    ) => {
      const x = `<button class="btn icon sm" data-sp-unseed="${i}" data-tip="Remove" aria-label="Remove this profile">${K.ic("x")}</button>`;
      if (z.t === "p") {
        const p = spPerson(K, z.id);
        if (!p) return "";
        return `<div class="li o01sp-seed" data-sp-seed="p">${K.av(p, 32)}<span class="t"><b>${K.esc(p.short || p.name || "Not stated")}</b><small>${K.esc(p.current || "Not stated")}</small></span>${X.canContact && !X.canContact(p) ? K.pill("Do not contact", "bad") : ""}${X.ringOf(p, 30)}${x}</div>`;
      }
      if (z.t === "li")
        return `<div class="li o01sp-seed" data-sp-seed="li"><span class="tile sm t-soft">${K.ic("linkedin")}</span><span class="t"><b>${APPSERVICE.searchHead} profile</b><small>linkedin.com/in/${K.esc(spHandle(z.url) || "")}</small></span>${x}</div>`;
      const n = Array.isArray(z.f) ? z.f.length : 0;
      return `<div class="li o01sp-seed" data-sp-seed="cv"><span class="tile sm t-soft">${K.ic("file-text")}</span><span class="t"><b>${K.esc(z.name || "Resume")}</b><small>Resume · ${z.st === "reading" ? "being read" : z.st === "read" ? (n ? `read: ${n} ${n === 1 ? "value" : "values"} found` : "read: nothing found") : z.st === "down" ? "the sentence service did not answer: not read" : "not read here: this window reads a text file only"}</small></span>${x}</div>`;
    };
    const spFindHTML = (/** @type {App} */ K, /** @type {SimSet} */ s) => {
      const q = nrm(SPU.find || ""),
        has = new Set(s.seeds.filter(z => z.t === "p").map(z => z.id)),
        L = K.P.filter(
          p => p && p.id != null && !has.has(p.id) && (!q || nrm(p.short || p.name || "").includes(q))
        ).slice(0, 6);
      return L.length
        ? L.map(
            p =>
              `<button class="o01sp-fr" data-sp-fadd="${K.esc(p.id)}">${K.av(p, 22)}<span class="t"><b>${K.esc(p.short || p.name || "Not stated")}</b><small>${K.esc(p.current || "Not stated")}</small></span>${K.ic("plus")}</button>`
          ).join("")
        : `<span class="muted o01sp-fn">${K.P.length ? `No person of ${K.esc(APPBRAND.name)} has this name.` : `No person in ${K.esc(APPBRAND.name)} yet. People found by a search, or added from the CRM, show here.`}</span>`;
    };
    function similar(/** @type {App} */ K) {
      const X = data(K),
        s = spS(K),
        V = spVals(K, s),
        why = spWhy(s),
        full = s.seeds.length >= SP_SEEDS,
        seedIds = new Set(s.seeds.filter(z => z.t === "p").map(z => z.id));
      const more = spNeedPeople(K, X)
          .filter(p => !seedIds.has(p.id))
          .slice(0, 3),
        op = SPU.open && SPP.find(x => x[0] === SPU.open);
      const chip = (/** @type {[string, string, string, string]} */ [k, l, icn]) => {
        const v = V[k],
          off = !!s.off[k],
          open = SPU.open === k,
          val = off
            ? `<em>not used</em>`
            : !v.length
              ? `<em data-tip="${K.esc(why)}">not read</em>`
              : `<b class="num">${K.esc(k === "years" || (k === "loc" && v.length === 1) ? v[0] : String(v.length))}</b>`;
        return `<button class="chip o01sp-part ${open ? "o01sp-on" : ""} ${off ? "o01sp-off" : ""}" data-sp-part="${k}" aria-expanded="${open}">${K.ic(icn)}${l}${val}${open ? K.ic("chevron-up") : ""}</button>`;
      };
      const ed = op
        ? (([k, l, , one]) =>
            `<div class="o01sp-ed" data-sp-ed="${k}">${V[k].map(v => `<span class="chip sm o01sp-v ${s.off[k] ? "o01sp-off" : ""}" data-sp-v="${K.esc(v)}">${K.esc(v)}<button data-sp-vrm aria-label="Remove ${K.esc(v)}">${K.ic("x")}</button></span>`).join("")}${SPU.adding === k ? `<input class="o01sp-vin" data-sp-vin placeholder="${k === "years" ? "5 to 12" : "Add a " + one}" aria-label="Add a ${one}">` : `<button class="chip sm o01sp-addv" data-sp-vadd>${K.ic("plus")}Add a ${one}</button>`}${!V[k].length && !s.off[k] ? `<span class="muted o01sp-why">${K.esc(why)}</span>` : ""}<span class="sp"></span><a class="lnk" data-sp-offpart role="button" tabindex="0">${s.off[k] ? "Use " + l.toLowerCase() : "Do not use " + l.toLowerCase()}</a></div>`)(
            op
          )
        : "";
      return `<div class="o01row2"><label class="o01in">${K.ic("link")}<input data-s-pq placeholder="Paste a ${APPSERVICE.searchName} profile address" value="${K.esc(SPU.pq)}" ${full ? "disabled" : ""}></label><button class="btn" data-sp-find aria-expanded="${SPU.find != null}" ${full ? "disabled" : ""}>${K.ic("database")}Find in our people</button><button class="btn" data-s-cv ${full ? "disabled" : ""}>${K.ic("upload")}Upload a resume</button><input type="file" data-sp-file hidden accept=".txt,.md,.text,.pdf,.doc,.docx,text/plain"></div>
      ${SPU.find != null ? `<div class="o01sp-find" data-sp-flist><label class="o01in">${K.ic("search")}<input data-sp-fq placeholder="Find a person of ${K.esc(APPBRAND.name)}" value="${K.esc(SPU.find)}" aria-label="Find a person of ${K.esc(APPBRAND.name)}"></label><div class="o01sp-fl" data-sp-fl>${spFindHTML(K, s)}</div></div>` : ""}
      <div class="o01lab">Profiles to copy<span class="cntb" data-sp-cnt>${s.seeds.length} of ${SP_SEEDS}</span></div>
      ${!s.seeds.length ? EMPTY(K, "users", `Paste a ${APPSERVICE.searchName} profile address, find a person of ${APPBRAND.name} or upload a resume.`, "") : ""}<div class="o01pl o01sp-pl">${s.seeds.map((z, i) => spSeedRow(K, X, z, i)).join("")}</div>
      ${X.critLine()}${more.length ? `<div class="o01lab">Kept on this need</div><div class="o01sg">${more.map(p => `<button class="chip o01sp-kp" data-sp-kept="${K.esc(p.id)}" ${full ? "disabled" : ""}${X.canContact && !X.canContact(p) ? ` data-tip="Do not contact"` : ""}>${K.av(p, 18)}${K.esc(p.short || p.name || "Not stated")}${X.canContact && !X.canContact(p) ? " · Do not contact" : ""}${K.ic("plus")}</button>`).join("")}</div>` : ""}
      <div class="o01lab">What ${K.esc(APPBRAND.name)} takes from them<span class="o01sp-hint">· click one to change it</span></div>
      <div class="o01sg o01sp-parts">${SPP.map(chip).join("")}</div>${ed}
      <small class="muted o01sw-nu" data-o01sw-notused>${K.ic("info")}Location and Languages filter the people found. Keywords, Job titles, Industries and Years are not used by this search: it finds people like your profiles.</small>
      <div class="o01sp-set"><div class="o01sp-dep"><div class="o01lab">Depth<button class="o01sp-i ${SPU.pyr ? "on" : ""}" data-sp-i aria-expanded="${SPU.pyr}" aria-label="What depth means">i</button>${SPU.pyr ? spPyr(s.depth) : ""}</div>
          <div class="o01sp-sl"><input type="range" min="1" max="10" step="1" value="${s.depth}" data-sp-depth aria-label="Depth" style="--p:${(((s.depth - 1) / 9) * 100).toFixed(1)}%"><b data-sp-dnum>${s.depth}<em> of 10</em></b></div>
          <small data-sp-dsent>${spDsent(s.depth)}</small></div>
        <div class="o01sp-mx"><div class="o01lab">Profiles at most</div><div class="o01sp-num"><button data-sp-minus aria-label="Fewer profiles">−</button><input class="num" data-sp-max type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="7" value="${fmt(s.max)}" aria-label="Profiles at most"><button data-sp-plus aria-label="More profiles">+</button></div>
          ${SPU.over ? `<small class="o01sp-over" data-sp-maxover role="status">A search takes at most ${fmt(O01RUNMAX)} people.</small>` : ""}<small class="o01sp-cost" data-sp-cost>${spCostText(K, s)}</small></div></div>`;
    }
    /* "Use this search": the window's settings as kept on the need's search (seeds without a resume's text) */
    /** @returns {SimSnap} */
    const spSnap = (/** @type {App} */ K, /** @type {SimSet} */ s) => {
      const V = spVals(K, s),
        /** @type {SimSnap["parts"]} */
        parts = {};
      SPP.forEach(([k]) => {
        parts[k] = { inc: V[k].slice(), off: !!s.off[k] };
      });
      /* location and languages: the filter the run applies at each level (a part left out: none) */
      return {
        seeds: s.seeds.map(z =>
          z.t === "cv"
            ? { t: "cv", name: z.name, size: z.size, st: z.st }
            : z.t === "p"
              ? { ...z, name: (spPerson(K, z.id) || {}).name || "" }
              : { ...z }
        ),
        parts,
        location: parts.loc.off ? [] : parts.loc.inc.slice(),
        languages: parts.lang.off ? [] : parts.lang.inc.slice(),
        depth: s.depth,
        max: s.max,
        at: new Date().toISOString()
      };
    };
    const spFields = (/** @type {Needs} */ X, /** @type {SimSnap} */ snap) => {
      /** @type {{ [part: string]: { inc: string[], exc: string[], range: number[] | null } }} */
      const f = {};
      SPP.forEach(([k]) => {
        const p = snap.parts[k];
        if (!p || p.off || !p.inc.length || (k !== "key" && !X.groups.some(g => g.id === k))) return;
        if (k === "years") {
          const g = X.groups.find(y => y.id === "years"),
            r = rangeOf(p.inc[0], g || {});
          if (r) f.years = { inc: [rangeLabel(g || {}, r[0], r[1])], exc: [], range: r };
          return;
        }
        f[k] = { inc: p.inc.slice(), exc: [], range: null };
      });
      return f;
    };
    const spSaveUse = (/** @type {App} */ K, /** @type {SimSet} */ s) => {
      const snap = spSnap(K, s);
      s.used = snap;
      SPU.last[spKey()] = snap;
      spSave(s);
      return snap;
    };
    /* real mode, tab "From CRM" (N5): the open requests of CRM, read when the tab opens; a pick reads the text of that request */
    const boRows = (/** @type {App} */ K, /** @type {Needs} */ X) => {
      const B = M.bo || { st: "wait", rows: [], on: null };
      if (B.st === "down")
        return `<div class="o01sl-bodown" data-s-bodown>${K.ic("cloud-off")}<span>The CRM did not answer${B.reason ? ": " + K.esc(B.reason) : ""}</span><button class="btn sm" data-s-botry>${K.ic("rotate-ccw")}Try again</button></div>`;
      if (B.st !== "ok")
        return `<div class="o01sl-bodown">${K.ic("loader")}<span>Reading the open requests of the CRM</span></div>`;
      if (!B.rows.length) return EMPTY(K, "database", "No open request in the CRM.", "");
      return `<div class="o01pl">${B.rows.map((b, i) => `<label class="li hov o01rad ${B.on === i ? "on" : ""}" data-s-boreq="${i}"><i></i><span class="tile letter sm t-soft">${K.esc((b.c || "?")[0])}</span><span class="t"><b>${K.esc(b.t || "Not stated")}</b><small>${K.esc(b.c || "Not in the CRM")}${b.d ? " · " + K.esc(b.d) : ""}</small></span>${B.on === i ? K.pill(B.text === undefined ? "Reading" : "Chosen", "info") : ""}</label>`).join("")}</div>`;
    };
    function jd(/** @type {App} */ K, /** @type {Needs} */ X) {
      const tab = M.jd,
        D = K.D;
      const body =
        tab === "crm" && X.real
          ? boRows(K, X)
          : tab === "crm"
            ? `<div class="o01pl">${X.crm.map((b, i) => `<label class="li hov o01rad ${b.on ? "on" : ""}" data-s-crm="${i}"><i></i><span class="tile letter sm t-soft">${K.esc(b.c[0])}</span><span class="t"><b>${K.esc(b.t)}</b><small>${K.esc(b.c)} · ${K.esc(b.d)}</small></span>${b.on ? K.pill("This need", "info") : ""}</label>`).join("")}</div>`
            : tab === "paste"
              ? `<textarea class="o01ta" data-s-jdq spellcheck="false">${K.esc(M.jdq != null ? M.jdq : X.real ? "" : String((D && D.need && D.need.text) || "").slice(0, 560))}</textarea><div data-s-jdchecks>${jdChecks(K)}</div>`
              : `<div class="o01drop" data-s-drop>${K.ic("file-up")}<b>Drop a PDF or a Word file</b><small>or choose a file from this computer</small></div>${X.real ? "" : `<div class="o01pl"><div class="li"><span class="tile sm t-soft">${K.ic("file-text")}</span><span class="t"><b>Need from the client.pdf</b><small>2 pages · read in 4 seconds</small></span>${K.pill("Read", "good", "check")}</div></div>`}`;
      return `<div class="tabs o01tabs">${[
        ["crm", "From CRM", "database"],
        ["paste", "Paste", "clipboard"],
        ["upload", "Upload", "upload"]
      ]
        .map(([id, l, i]) => `<button class="tab ${tab === id ? "on" : ""}" data-s-jd="${id}">${K.ic(i)}${l}</button>`)
        .join("")}</div>
      ${body}
      ${X.real ? "" : `<div class="o01lab">${K.esc(APPBRAND.name)} read ${D.criteria.length} criteria in it</div>`}
      <div class="o01sg">${X.real ? "" : D.criteria.map(c => `<span class="chip">${K.ic(/must/i.test(c.kind) ? "shield-check" : "plus-circle")}${K.esc(c.short)}<b>${/must/i.test(c.kind) ? "must-have" : "nice-to-have"}</b></span>`).join("")}</div>`;
    }
    const parseB = (/** @type {string} */ s) => {
      /** @type {{ not: boolean, terms: string[] }[]} */
      const out = [],
        re = /(NOT\s+)?(\(([^()]*)\)|"[^"]*"|[^\s()]+)/g;
      let m;
      while ((m = re.exec(s))) {
        if (/^(AND|OR|NOT)$/i.test(m[2])) continue;
        const inner = m[3] != null ? m[3] : m[2];
        const terms = inner
          .split(/\s+OR\s+/i)
          .map(t => t.replace(/"/g, "").trim())
          .filter(Boolean);
        if (terms.length) out.push({ not: !!m[1], terms });
      }
      return out;
    };
    const balanced = (/** @type {string} */ s) => {
      let d = 0;
      for (const c of s) {
        if (c === "(") d++;
        if (c === ")") d--;
        if (d < 0) return false;
      }
      return d === 0 && (s.match(/"/g) || []).length % 2 === 0;
    };
    const boolRead = (/** @type {App} */ K, s = M.bool) => {
      const g = parseB(s),
        ok = balanced(s);
      return `<div class="o01parse">${g.map((x, i) => `${i ? `<span class="op">${x.not ? "AND NOT" : "AND"}</span>` : ""}<span class="g ${x.not ? "not" : ""}"><small>${x.not ? "None of" : x.terms.length > 1 ? "Any of" : "Has"}</small>${x.terms.map(t => `<span class="chip sm">${K.esc(t)}</span>`).join("")}</span>`).join("")}</div><div class="o01bal ${ok ? "ok" : "bad"}">${K.ic(ok ? "check" : "triangle-alert")}${ok ? "Brackets and quotes are balanced" : "A bracket or a quote is not closed"}</div>`;
    };
    /* the Boolean expression of a sentence: its lit job titles as one OR group, then each other searched word (skills, companies, industries,
     keywords, schools) with AND; a value of several words in quotes. Place, years and languages are fields of the search, not words of it. */
    const BWORD = new Set([
      "titles",
      "func",
      "skills",
      "plang",
      "comp",
      "pastco",
      "ind",
      "key",
      "school",
      "degree",
      "field"
    ]);
    const boolFrom = (/** @type {string} */ s) => {
      s = String(s || "");
      const q = (/** @type {string} */ v) => (/\s/.test(v) ? `"${v.replace(/"/g, "")}"` : v.replace(/"/g, "")),
        seen = new Set(),
        /** @type {string[]} */
        t = [],
        /** @type {string[]} */
        w = [];
      marksOf(s)
        .filter(x => BWORD.has(x.key))
        .forEach(x => {
          const v = s.slice(x.a, x.b).trim(),
            k = v.toLowerCase();
          if (!v || seen.has(k)) return;
          seen.add(k);
          (x.key === "titles" ? t : w).push(q(v));
        });
      return [t.length > 1 ? `(${t.join(" OR ")})` : t[0], ...w].filter(Boolean).join(" AND ");
    };
    const bool = (/** @type {App} */ K) =>
      `<textarea class="o01ta code" data-s-bool spellcheck="false">${K.esc(M.bool)}</textarea><div class="o01lab">How ${K.esc(APPBRAND.name)} reads it</div><div data-s-boolread>${boolRead(K)}</div>`;
    const hsh = (/** @type {string} */ v) => [...v].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
    /*
     window.O01LISTS (lists.js) holds every list the people search publishes, each with its page and the day it was read.
     A field with a list gets a typeahead over it; a field the people search searches live (titles, companies, schools, skills) says so and shows
     sample suggestions. REAL: the values and their sources. SAMPLE: the share of people per value, the live suggestions. */
    const LIVE = new Set(["titles", "comp", "pastco", "skills", "school", "degree", "field"]);
    const nrm = (/** @type {unknown} */ s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    /** @type {{ f: string | null, q: string, open: boolean, i: number, grp: string | null, items: { t: string, v: string }[] }} */
    const T = { f: null, q: "", open: false, i: 0, grp: null, items: [] };
    const tReset = (/** @type {string | null} */ f = null, q = "", open = false) =>
      Object.assign(T, { f, q, open, i: 0, grp: null, items: [] });
    let PREP = false;
    /* lists.js ships as read (its texts name the service the pages were read from). What a screen draws of it says the
     service's label, or the neutral words with none: GSAY, the note of a field (its "gap"); DSAY, the line under a value */
    const GLIVE = () => `Searched in ${APPSERVICE.search} as you type: millions of values, no fixed list.`;
    /** @type {{ [key: string]: () => string }} */
    const GSAY = {
      titles: GLIVE,
      comp: GLIVE,
      pastco: GLIVE,
      skills: GLIVE,
      school: GLIVE,
      field: () => `Behind a signed-in API. Searched in ${APPSERVICE.search} as you type.`,
      degree: () =>
        `The published page names examples only (Master's, Bachelor's, Associate's, High School diploma); the degree list is behind a signed-in API. Searched in ${APPSERVICE.search} as you type.`,
      loc: () =>
        `Belgian provinces and cities: the published list holds only Belgium, Antwerp Area and Brussels Area. ${APPSERVICE.searchCap} finds cities live as you type.`,
      zip: () => "No published list of Belgian postal codes, nor of the radius choices."
    };
    /** @type {{ [key: string]: () => string }} */
    const DSAY = {
      "Active talent": () => `More active on ${APPSERVICE.network}, more likely to respond`
    };
    function prep(/** @type {Needs} */ X) {
      if (PREP) return;
      PREP = true;
      const LS = window.O01LISTS || {},
        GS =
          X.groupsGen ||
          X.groups; /* r12: the lists join the fields once, on the general set every need's set reads through */
      GS.forEach(g => {
        const L = LS[g.id];
        if (!L) return;
        g.list = L.values || [];
        g.src = L.source;
        g.gap = GSAY[g.id] ? GSAY[g.id]() : L.gap || "";
        g.lnote = L.note || "";
        g.live = LIVE.has(g.id);
        if (L.examples) g.sug = [...L.examples, ...(g.sug || []).filter(v => !L.examples?.includes(v))];
        if (!g.list.length) return;
        const canon = new Map(g.list.map(x => [nrm(x.v), x.v])),
          fix = (/** @type {string[]} */ a) => [...new Set(a.map(v => canon.get(nrm(v)) || v))];
        g.inc = fix(g.inc);
        g.exc = fix(g.exc);
        if (g.kind === "options" || g.kind === "toggles") {
          if (g.list.length > 12) {
            delete g.kind;
            g.sug = g.sug || [];
          } else {
            const old = new Map((g.opts || []).map(o => [nrm(o[0]), o]));
            g.opts = g.list.map(x => {
              const o = old.get(nrm(x.v)),
                sh = o ? o[o.length - 1] : 2 + (hsh(x.v) % 28);
              return g.kind === "toggles" ? [x.v, DSAY[x.v] ? DSAY[x.v]() : x.d || "", sh] : [x.v, sh];
            });
            g.inc = g.inc.filter(v => g.list?.some(x => x.v === v));
          }
        }
      });
      const tt = (LS.term_time || {}).values;
      if (tt)
        GS.filter(g => g.id === "titles" || g.id === "comp").forEach(g => {
          g.opt = tt.slice(0, 4).map(x => x.v);
          g.oi = 0;
        });
      const lang = GS.find(g => g.id === "lang");
      if (lang && LS.lang_level) {
        lang.levels = LS.lang_level.values.map(x => x.v.replace(/ proficiency$/, ""));
        if (lang.prof == null) lang.prof = 2;
      }
      const ra = GS.find(g => g.id === "ract");
      if (ra && LS.ract) ra.note = `Sample activity types: ${APPSERVICE.searchCap} does not publish the list.`;
      const ky = GS.find(g => g.id === "key");
      if (ky && LS.key_stop) ky.stop = LS.key_stop.values.map(x => x.v);
    }
    const srcTip = (/** @type {SearchField} */ g) => {
      const p = g.src?.page || "";
      return `${/linkedin\.com/.test(p) ? `${APPSERVICE.searchHead} Help` : `The ${APPSERVICE.searchName} reference`}, read 4 December 2026`;
    };
    const mk = (/** @type {App} */ K, /** @type {string} */ v, /** @type {string} */ q) => {
      if (!q) return K.esc(v);
      const n = [...v].map(c => nrm(c)[0] || c).join(""),
        i = n.indexOf(nrm(q));
      return i < 0
        ? K.esc(v)
        : K.esc(v.slice(0, i)) + `<mark>${K.esc(v.slice(i, i + q.length))}</mark>` + K.esc(v.slice(i + q.length));
    };
    const rank = (/** @type {{ v: string, path?: string }} */ x, /** @type {string} */ q) => {
      const v = nrm(x.v);
      if (v.startsWith(q)) return 0;
      if (new RegExp("(^|[^a-z0-9])" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(v)) return 1;
      if (v.includes(q)) return 2;
      if (x.path && nrm(x.path).includes(q)) return 3;
      return -1;
    };
    const groupsOf = (/** @type {ListValue[]} */ list) => [...new Set(list.flatMap(x => (x.g ? [x.g] : [])))];
    const CAP = 60;
    function taList(/** @type {App} */ K, /** @type {SearchField} */ g) {
      const list = g.list || [];
      const q = T.q.trim(),
        nq = nrm(q),
        on = (/** @type {string} */ v) => g.inc.includes(v),
        off = (/** @type {string} */ v) => g.exc.includes(v),
        /** @type {{ t: string, v: string }[]} */
        items = [];
      let body = "",
        foot = "";
      /**
       * @param {{ v: string, k?: string }} x
       * @param {string} [sub]
       */
      const row = (x, sub) => {
        const n = items.push({ t: "v", v: x.v }) - 1,
          ks = x.k && x.k !== "Country" ? `<span class="o01sl-k">${K.esc(x.k)}</span>` : "";
        return `<a class="o01sl-o ${on(x.v) ? "on" : ""} ${off(x.v) ? "x" : ""} ${n === T.i ? "act" : ""}" data-s-tav="${K.esc(x.v)}" data-n="${n}"><i class="o01sl-ck">${K.ic(off(x.v) ? "ban" : "check")}</i><span class="t"><b>${mk(K, x.v, q)}</b>${sub ? `<small>${K.esc(sub)}</small>` : ""}</span>${ks}<button class="o01sl-ex" data-s-taex="${K.esc(x.v)}" data-tip="Doesn't have">${K.ic("ban")}</button></a>`;
      };
      const parent = (/** @type {{ path?: string }} */ x) =>
        x.path && x.path.includes(" > ") ? x.path.split(" > ").slice(0, -1).join(" > ") : "";
      const gh = (/** @type {string | undefined} */ l, /** @type {number} */ n) =>
        `<div class="o01sl-gh"><span>${K.esc(l)}</span><em class="num">${n}</em></div>`;
      if (g.live) {
        const sm = [...new Set([...(g.sug || []), ...g.inc])].filter(v => !nq || nrm(v).includes(nq));
        if (q && !sm.some(v => nrm(v) === nq))
          body += `<a class="o01sl-o add ${T.i === 0 ? "act" : ""}" data-s-tav="${K.esc(q)}" data-n="${items.push({ t: "v", v: q }) - 1}"><i class="o01sl-ck">${K.ic("plus")}</i><span class="t"><b>Add “${K.esc(q)}”</b><small>${APPSERVICE.searchCap} matches it as you type</small></span></a>`;
        if (sm.length) body += gh("Sample suggestions", sm.length) + sm.map(v => row({ v })).join("");
        foot = `${K.ic("linkedin")}<span>Sample. ${APPSERVICE.searchCap} suggests live</span>`;
      } else {
        const used = (/** @type {string} */ name) => list.some(x => x.g === name && (on(x.v) || off(x.v))),
          gs = groupsOf(list).sort((a, b) => Number(used(b)) - Number(used(a)));
        if (!q && gs.length > 1 && !T.grp) {
          body = gs
            .map(name => {
              const n = items.push({ t: "g", v: name }) - 1,
                all = list.filter(x => x.g === name),
                k = all.filter(x => on(x.v) || off(x.v)).length;
              return `<a class="o01sl-o grp ${n === T.i ? "act" : ""}" data-s-tag="${K.esc(name)}" data-n="${n}"><i class="o01sl-ck g">${K.ic(g.id === "loc" ? "earth" : "layers")}</i><span class="t"><b>${K.esc(name)}</b></span>${k ? `<span class="o01sl-k on">${k} added</span>` : ""}<em class="num">${all.length}</em>${K.ic("chevron-right", "go")}</a>`;
            })
            .join("");
          foot = `${K.ic("list")}<span>${fmt(list.length)} values, ${gs.length} groups</span>`;
        } else {
          /** @type {[ListValue, number][]} */
          const scored = q ? list.map(x => [x, rank(x, nq)]) : [];
          let hits = q
            ? scored
                .filter(a => a[1] >= 0)
                .sort((a, b) => a[1] - b[1])
                .map(a => a[0])
            : list.filter(x => !T.grp || x.g === T.grp);
          const total = hits.length;
          hits = hits.slice(0, CAP);
          if (T.grp && !q)
            body += `<button class="o01sl-back" data-s-tab>${K.ic("arrow-left")}<span>All groups</span><b>${K.esc(T.grp)}</b></button>`;
          if (!total)
            body += `<div class="o01sl-none">${K.ic("search-x")}<span>No value of ${APPSERVICE.search}'s list holds “${K.esc(q)}”</span></div>`;
          if (!total && g.id === "loc" && q)
            body += `<a class="o01sl-o add act" data-s-tav="${K.esc(q)}" data-n="${items.push({ t: "v", v: q }) - 1}"><i class="o01sl-ck">${K.ic("linkedin")}</i><span class="t"><b>Find “${K.esc(q)}” in ${APPSERVICE.search}</b><small>Cities are found live as you type</small></span></a>`;
          if (q && gs.length > 1) {
            /** @type {Map<string | undefined, ListValue[]>} */
            const by = new Map();
            hits.forEach(x => {
              if (!by.has(x.g)) by.set(x.g, []);
              by.get(x.g)?.push(x);
            });
            by.forEach((xs, name) => {
              body += gh(name, xs.length) + xs.map(x => row(x, parent(x))).join("");
            });
          } else body += hits.map(x => row(x, parent(x))).join("");
          foot =
            total > CAP
              ? `${K.ic("list")}<span>${CAP} of ${fmt(total)} shown. Type more to narrow.</span>`
              : `${K.ic("list")}<span>${q ? `${fmt(total)} of ${fmt(list.length)} match` : `${fmt(total)} values`}</span>`;
          if (g.id === "loc")
            foot += `<span class="o01sl-gap" data-tip="${K.esc(g.gap)}">${K.ic("info")}Cities: live in ${APPSERVICE.search}</span>`;
        }
      }
      T.items = items;
      return `<div class="o01sl-ls">${body}</div><footer>${foot}<span class="sp"></span><span class="o01sl-keys"><kbd>↑</kbd><kbd>↓</kbd><kbd>↵</kbd>add<kbd>⇧↵</kbd>leave out</span></footer>`;
    }
    function ta(/** @type {App} */ K, /** @type {SearchField} */ g) {
      const list = g.list || [];
      const mine = T.f === g.id,
        open = mine && T.open,
        ph = g.live
          ? `Search ${g.l.toLowerCase()} in ${APPSERVICE.search}`
          : `Search ${fmt(list.length)} ${g.l.toLowerCase()}`;
      const tag = g.live
        ? `<span class="o01sl-tag web" data-tip="${K.esc(g.gap)}">${K.ic("linkedin")}Searched in ${APPSERVICE.search}</span>`
        : `<span class="o01sl-tag" data-tip="${K.esc(srcTip(g))}">${K.ic("linkedin")}${APPSERVICE.searchHead} list<b class="num">${fmt(list.length)}</b></span>`;
      return `<div class="o01sl-ta ${open ? "open" : ""}" data-s-taw><label class="o01in o01sl-in">${K.ic("search")}<input data-s-ta autocomplete="off" spellcheck="false" placeholder="${ph}" value="${K.esc(mine ? T.q : "")}">${tag}</label><div class="o01sl-dd" data-s-tal>${open ? taList(K, g) : ""}</div></div>`;
    }
    const prof = (/** @type {App} */ K, /** @type {SearchField} */ g) =>
      !g.levels
        ? ""
        : `<div class="o01sl-pf"><div class="o01lab">Proficiency, for every language above<span class="o01sl-src" data-tip="Levels of the Languages section of a ${APPSERVICE.searchName} profile">${K.ic("linkedin")}5 levels</span></div>
      <div class="o01sl-lv">${g.levels.map((l, i) => `<button class="${i === g.prof ? "on" : ""} ${i < (g.prof ?? NaN) ? "lo" : ""}" data-s-prof="${i}"><span class="bars">${[0, 1, 2, 3, 4].map(j => `<i class="${j <= i ? "f" : ""}"></i>`).join("")}</span><span>${K.esc(l)}</span></button>`).join("")}</div>
      <small class="o01sl-pn">At least ${K.esc(g.levels[g.prof ?? 0].toLowerCase())}. ${APPSERVICE.searchCap} applies one level to all the languages chosen.</small></div>`;
    const stopNote = (/** @type {App} */ K, /** @type {SearchField} */ g) => {
      const stop = g.stop;
      if (!stop) return "";
      /** @type {[string, string[]][]} */
      const hits = [];
      (String(g.expr || "").match(/"[^"]+"/g) || []).forEach(p => {
        const w = p
          .slice(1, -1)
          .toLowerCase()
          .split(/\s+/)
          .filter(x => stop.includes(x));
        if (w.length) hits.push([p, w]);
      });
      if (hits.length) {
        const [p, w] = hits[0];
        return `<div class="o01sl-stop">${K.ic("triangle-alert")}<span>${APPSERVICE.searchCap} ignores <b>${K.esc(w.join(", "))}</b> inside ${K.esc(p)}. It finds ${K.esc(
          '"' +
            p
              .slice(1, -1)
              .split(/\s+/)
              .filter(x => !stop.includes(x.toLowerCase()))
              .join(" ") +
            '"'
        )}.</span></div>`;
      }
      return `<div class="o01sl-stop ok" data-tip="${K.esc(stop.join(", "))}">${K.ic("info")}<span>${APPSERVICE.searchCap} skips ${stop.length} small words inside a phrase, such as of, the, after</span></div>`;
    };
    /* It would be good to have that".
     Five kinds of field: values to include or leave out, a range, a list of options, switches, a Boolean expression. */
    const SECS = [
      ["main", "Most used"],
      ["cand", "Candidate"],
      ["co", "Company"],
      ["edu", "Education"],
      ["spot", "Spotlights"],
      ["act", "Recruiting activity"],
      ["firm", "Rules of the firm"]
    ];
    const rlab = (/** @type {SearchField} */ g) =>
      !g.range
        ? ""
        : g.range[1] >= (g.max ?? NaN)
          ? `${g.range[0]}${g.unit ? " " + g.unit : ""} ${g.more}`
          : `${g.range[0]} to ${g.range[1]}${g.unit ? " " + g.unit : ""}`;
    const setRange = (/** @type {SearchField | undefined} */ g, /** @type {number[] | null} */ r) => {
      if (!g) return;
      g.range = r;
      g.inc = r ? [rlab(g)] : [];
    };
    const setExpr = (/** @type {SearchField | undefined} */ g, /** @type {string} */ s) => {
      if (!g) return;
      g.expr = s;
      const x = parseB(s);
      g.inc = x.filter(y => !y.not).map(y => y.terms.join(" OR "));
      g.exc = x.filter(y => y.not).map(y => y.terms.join(" OR "));
    };
    function field(/** @type {App} */ K, /** @type {SearchField} */ g, /** @type {number} */ tot) {
      const { min = 0, max = 0, hist = [], presets = [], opts = [], sug = [] } = g;
      const share = (/** @type {string | number} */ sh) => fmt(Math.round((tot * +sh) / 100));
      if (g.kind === "range") {
        const [a, b] = g.range || [min, max],
          span = max - min,
          step = span / hist.length,
          mx = Math.max(...hist),
          all = hist.reduce((x, y) => x + y, 0),
          pos = (/** @type {number} */ v) => ((v - min) / span) * 100,
          u = g.unit ? " " + g.unit : "";
        return `<div class="o01rg ${g.range ? "" : "off"}"><div class="o01rgh">${hist
          .map((h, i) => {
            const lo = min + i * step;
            return `<i class="${g.range && lo + step > a && lo < b ? "on" : ""}" style="height:${Math.max(6, Math.round((h / mx) * 100))}%" data-tip="${Math.round(lo)} to ${Math.round(lo + step)}${u}: ${fmt(Math.round((tot * h) / all))} people"></i>`;
          })
          .join("")}</div>
          <div class="o01rgt"><u style="left:${pos(a).toFixed(1)}%;width:${(pos(b) - pos(a)).toFixed(1)}%"></u><b style="left:${pos(a).toFixed(1)}%"></b><b style="left:${pos(b).toFixed(1)}%"></b></div>
          <div class="o01rgx">${[0, 0.25, 0.5, 0.75, 1].map(f => `<span>${Math.round(min + span * f)}${f === 1 && g.unit ? "+" : ""}</span>`).join("")}</div></div>
        <div class="o01rgf"><label>From<input type="number" data-s-r="0" min="${min}" max="${max}" value="${g.range ? a : ""}" placeholder="${min}"></label><label>To<input type="number" data-s-r="1" min="${min}" max="${max}" value="${g.range ? b : ""}" placeholder="${max}"></label>${g.unit ? `<span class="muted">${g.unit}</span>` : ""}<span class="sp"></span>${g.range ? `<button class="btn sm" data-s-rp="">${K.ic("x")}Clear</button>` : `<span class="muted">No limit set</span>`}</div>
        <div class="o01lab">Usual ranges</div><div class="o01sg">${presets.map(([x, y]) => `<button class="chip ${g.range && g.range[0] === x && g.range[1] === y ? "on" : ""}" data-s-rp="${x}-${y}">${rlab({ ...g, range: [x, y] })}</button>`).join("")}</div>`;
      }
      if (g.kind === "toggles")
        return `${g.list ? `<div class="o01sl-from" data-tip="${K.esc(srcTip(g))}">${K.ic("search")}The ${opts.length} spotlights of ${APPSERVICE.search}</div>` : ""}<div class="o01tgs">${opts.map(([l, d, sh]) => `<a class="o01tg ${g.inc.includes(String(l)) ? "on" : ""}" data-s-opt="${K.esc(l)}"><span class="t"><b>${K.esc(l)}</b><small>${K.esc(d)}</small></span><em class="num">${share(sh)} people</em><i class="o01sw"></i></a>`).join("")}</div>`;
      if (g.kind === "options")
        return `${g.list && opts.length > 6 ? `<label class="o01in o01sl-in o01sl-of">${K.ic("search")}<input data-s-of autocomplete="off" placeholder="Find in ${opts.length} values"><span class="o01sl-tag" data-tip="${K.esc(srcTip(g))}">${K.ic("linkedin")}${APPSERVICE.searchHead} list<b class="num">${opts.length}</b></span></label>` : g.list ? `<div class="o01sl-from" data-tip="${K.esc(srcTip(g))}">${K.ic("linkedin")}The ${opts.length} values of ${APPSERVICE.search}</div>` : ""}<div class="o01ops">${opts.map(([l, sh]) => `<a class="o01op ${g.list ? "o01sl-op" : ""} ${g.inc.includes(String(l)) ? "on" : ""} ${g.one ? "one" : ""}" data-s-opt="${K.esc(l)}" data-v="${K.esc(l)}"><i class="ck">${K.ic("check")}</i><span>${K.esc(l)}</span><u><s style="width:${sh}%"></s></u><b class="num">${share(sh)}</b></a>`).join("")}</div>`;
      if (g.kind === "bool")
        return `<textarea class="o01ta code o01kx" data-s-kexpr spellcheck="false" placeholder='"contract management" AND (FIDIC OR NEC)'>${K.esc(g.expr || "")}</textarea>
        <div class="o01sg">${["AND", "OR", "NOT", "( )", '" "'].map(o => `<button class="chip sm o01kop" data-s-kop="${K.esc(o)}">${K.esc(o)}</button>`).join("")}<span class="sp"></span>${sug.map(v => `<button class="chip sm" data-s-ksug="${K.esc(v)}">${K.ic("plus")}${K.esc(v)}</button>`).join("")}</div>
        <div class="o01lab">How ${K.esc(APPBRAND.name)} reads it</div><div data-s-kread>${boolRead(K, g.expr || "")}</div><div data-s-kstop>${stopNote(K, g)}</div>`;
      const chip = (/** @type {string} */ v, /** @type {string} */ kind) =>
        `<span class="chip o01v ${kind} ${(g.pin || []).includes(v) ? "pin" : ""}" ${g.list && g.list.length && !g.list.some(x => x.v === v) ? `data-tip="Typed value, not in ${APPSERVICE.search}'s list"` : ""}>${kind === "exc" ? K.ic("ban") : ""}${K.esc(v)}${kind === "inc" ? `<button data-s-pin="${K.esc(v)}" data-tip="Must have">${K.ic("pin")}</button>` : ""}<button data-s-del="${K.esc(v)}" data-kind="${kind}" data-tip="Remove">${K.ic("x")}</button></span>`;
      return `${g.list ? ta(K, g) : `<label class="o01in">${K.ic("search")}<input placeholder="Add ${g.l.toLowerCase()}"></label>`}
        <div class="o01lab">Can have${g.inc.length ? `<span class="cntb">${g.inc.length}</span>` : ""}</div><div class="o01sg">${g.inc.map(v => chip(v, "inc")).join("") || `<span class="muted">Nothing yet. Pick a suggestion or type one.</span>`}</div>
        ${g.exc.length ? `<div class="o01lab">Doesn't have<span class="cntb">${g.exc.length}</span></div><div class="o01sg">${g.exc.map(v => chip(v, "exc")).join("")}</div>` : ""}
        ${prof(K, g)}
        <div class="o01lab">${K.ic("sparkles")}Close to these</div><div class="o01sg">${sug.map(v => `<button class="chip o01sugg" data-s-sug="${K.esc(v)}" data-tip="People this adds">${K.ic("plus")}${K.esc(v)}<em class="num">+${40 + (hsh(v) % 380)}</em></button>`).join("") || `<span class="muted">No more suggestion</span>`}</div>
        <span class="sp"></span><div class="o01hint">${K.ic("lightbulb")}<span>Too few people? Move a narrow search criterion to the assessment criteria. It then ranks people and removes nobody.</span><button class="btn xs" data-go="o01-criteria">Move a criterion</button></div>`;
    }
    function manual(/** @type {App} */ K, /** @type {Needs} */ X) {
      prep(X);
      const g = X.groups.find(x => x.id === M.grp) || X.groups[0],
        n = (/** @type {SearchField} */ x) => x.inc.length + x.exc.length,
        tot = manualCount(X),
        bo = Math.round(tot * 0.075),
        /** @type {{ [key: string]: number }} */ by = { LinkedIn: tot - bo, CRM: bo },
        ff = M.ff.trim().toLowerCase();
      const nav = SECS.map(([id, l]) => {
        const list = X.groups.filter(x => x.sec === id && (!ff || x.l.toLowerCase().includes(ff)));
        if (!list.length) return "";
        const open = !!ff || M.sec.has(id) || list.some(x => x.id === g.id),
          set = list.reduce((a, x) => a + n(x), 0);
        return `<div class="o01ns ${open ? "open" : ""}"><button data-s-sec="${id}"><span>${l}</span>${set ? `<em class="num" data-tip="Values set in this section">${set}</em>` : ""}<small class="num">${list.length}</small>${K.ic(open ? "chevron-down" : "chevron-right")}</button>${open ? list.map(x => `<a class="${x.id === g.id ? "on" : ""}" data-s-grp="${x.id}">${K.ic(x.ic)}<span>${x.l}</span>${n(x) ? `<em class="num">${n(x)}</em>` : ""}</a>`).join("") : ""}</div>`;
      }).join("");
      return `<div class="o01man"><nav><label class="o01in o01ff">${K.ic("search")}<input data-s-ff placeholder="Find a field" value="${K.esc(M.ff)}"></label>${nav || `<span class="muted o01nn">No field with this name</span>`}<div class="o01nf">${K.ic("search")}${X.groups.length - 1} fields of ${APPSERVICE.search}</div></nav>
      <section><div class="o01gh"><h3>${g.l}${g.note ? `<span class="o01nt" data-tip="${K.esc(g.note)}">${K.ic("info")}</span>` : ""}</h3>${g.opt ? `<div class="o01seg">${g.opt.map((o, i) => `<button class="${i === (g.oi || 0) ? "on" : ""}" data-s-o="${i}">${o}</button>`).join("")}</div>` : ""}</div>
        ${field(K, g, tot)}
      </section>
      <aside><div class="o01lab">Where ${K.esc(APPBRAND.name)} searches</div>
        ${[
          ["LinkedIn", "linkedin"],
          ["CRM", "database"]
        ]
          .map(
            ([l, i]) =>
              `<a class="o01by ${M.src.has(l) ? "on" : ""}" data-s-src="${l}" data-tip="${M.src.has(l) ? "Click to leave it out" : "Click to search it"}"><span>${K.ic(i)}${l === "CRM" ? "CRM" : APPSERVICE.searchHead}</span><i><u style="width:${M.src.has(l) && !X.real ? Math.max(6, Math.round((by[l] / tot) * 100)) : 0}%"></u></i><b class="num">${M.src.has(l) ? (X.real ? "on" : fmt(by[l])) : "off"}</b></a>`
          )
          .join("")}
        <div class="o01prev">${K.ic("history")}Earlier searches always included</div>
        <div class="o01lab">Your search<span class="cntb">${X.groups.reduce((a, x) => a + n(x), 0)}</span></div>
        ${X.groups
          .filter(n)
          .map(
            x =>
              `<a class="o01sum ${x.id === g.id ? "on" : ""}" data-s-grp="${x.id}"><span>${K.ic(x.ic)}${x.l}</span><div>${x.inc.map(v => `<i>${K.esc(v)}</i>`).join("")}${x.exc.map(v => `<i class="x">${K.esc(v)}</i>`).join("")}</div></a>`
          )
          .join("")}</aside></div>`;
    }
    const jdText = (/** @type {App} */ K, /** @type {Needs} */ X) =>
      M.jdq != null ? M.jdq : X.real ? "" : String((K.D && K.D.need && K.D.need.text) || "");
    const jdEmpty = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ st) =>
      way(st) === "jd" && M.jd === "paste" && !jdText(K, X).trim();
    function sheet(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ st) {
      const W = WAYS.find(w => w[0] === st);
      if (!W) return "";
      const body = st === "similar" ? similar(K) : st === "jd" ? jd(K, X) : st === "boolean" ? bool(K) : manual(K, X),
        cnt = st === "manual" ? manualCount(X) : COUNT[st];
      return `<div class="o01ov" data-s-close><div class="o01sheet w-${st}"><header><span class="tile sm t-soft">${K.ic(W[2])}</span><h2>${W[1]}</h2><span class="muted">${W[3]}</span><span class="sp"></span>${st === "manual" ? `<button class="btn sm" data-s-preset data-tip="Keep this manual search as a preset">${K.ic("bookmark")}Presets</button>` : ""}<button class="btn icon sm" data-s-close data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01sb">${body}</div>
      <footer>${st === "similar" ? spFootHTML(K, spS(K)) : `<span class="o01cnt">${K.ic("users")}${X.real ? `People are counted when the search runs in ${srcLabel()}` : `<b class="num" data-s-count>${fmt(Math.round(cnt * srcShare()))}</b>people match in ${srcLabel()}`}</span>`}<span class="sp"></span><button class="btn" data-s-close>Cancel</button><button class="btn pri" data-s-run ${jdEmpty(K, X, st) || (st === "similar" && swOff(K)) ? "disabled" : ""} data-go="o01-searches" data-arg="state=confirm">${K.ic("play")}${st === "similar" ? "Use this search" : "Run search"}${K.kbd("mod ↵")}</button></footer></div></div>`;
    }
    /* newneed-search: the New need wizard opens two of these popups ("Or start over from": a prompt = the Job description popup on its
     Paste tab, with the need's own text; a Boolean). Only the drawing of the popup is lent; its own behaviour is unchanged. */
    O01SHEET = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {string} */ w,
      /** @type {{ jd?: string, bool?: string }} */ o = {}
    ) => {
      if (o.jd != null) {
        M.jd = "paste";
        M.jdq = String(o.jd);
        M.ai = null;
      }
      if (o.bool != null) M.bool = String(o.bool);
      return sheet(K, X, w);
    };
    /* The searches of the open need: the sample ones (no need set) and those created for this need. */
    const ownerN = (/** @type {Needs} */ X) => X.sgFor || X.open,
      NSR = () => O01NEEDSRCH || null;
    const mine = (/** @type {Needs} */ X) => {
      const R = NSR(),
        n = ownerN(X);
      return R && n ? R.of(n) : X.searches.filter(s => s.need == null || s.need === X.openPlace());
    };
    const minePeople = (/** @type {Needs} */ X, /** @type {Search} */ s) => {
      const R = NSR(),
        n = ownerN(X),
        k = R && n ? R.people(n, s) : 0;
      return `<small class="num o01s-pp">${fmt(k)} ${k === 1 ? "person" : "people"}</small>`;
    };
    const sName = (/** @type {Search | null | undefined} */ s) =>
      s && s.way === "sentence" && String(s.text || "").trim() && !s.named
        ? String(s.text).trim()
        : (s && (O01SNAME ? O01SNAME(s) : s.name)) || "Search";
    /* Run search keeps the search in X.searches (same shape as the sample items, plus text, fieldsFound, need, way, at) and saves it. */
    /* VERY smart.").
     One click on Run search with a sentence: the reading below (readOf, readRun in the mount: write-search first, then read-search).
     A piece changed by hand in the box (its field, left out, its mark removed, "Not this", a picked value) wins for its words. An added value
     is searched and tagged; an unsure value waits in it.aiRead.unsure until the recruiter keeps it; set_aside is kept for one quiet line.
     A protected trait never becomes a criterion. No answer: the pieces of the box, as before, and it.aiRead = { ok: false }. ---- */
    const /** @type {{ [key: string]: number[] }} */ RANGE_B = {
        years: [0, 30],
        yrsco: [0, 20],
        yrspos: [0, 20],
        grad: [1985, 2025]
      };
    const spanOf = (/** @type {string} */ s, /** @type {unknown} */ w0) => {
      const w = String(w0 || "");
      const a = w ? String(s).toLowerCase().indexOf(w.toLowerCase()) : -1;
      return a >= 0 ? [a, a + w.length] : null;
    };
    const meets = (/** @type {string} */ s, /** @type {unknown} */ w, /** @type {unknown} */ t) => {
      const p = spanOf(s, w),
        q = spanOf(s, t);
      return !!p && !!q && p[0] < q[1] && q[0] < p[1];
    };
    const rangeLabel = (/** @type {Partial<SearchField>} */ g, /** @type {number} */ lo, /** @type {number} */ hi) => {
      const u = g.unit ? " " + g.unit : "",
        top = (RANGE_B[g.id ?? ""] || [g.min || 0, g.max || 30])[1];
      return hi >= top ? `${lo}${u} ${g.more || "or more"}` : `${lo} to ${hi}${u}`;
    };
    const rangeOf = (/** @type {string} */ t, /** @type {Partial<SearchField>} */ g) => {
      const n = (String(t).match(/\d+/g) || []).map(Number),
        mx = g.max || 30;
      if (!n.length) return null;
      if (/up to|at most|max|no more than/i.test(t)) return [0, n[0]];
      return n.length > 1 ? [Math.min(n[0], n[1]), Math.max(n[0], n[1])] : [n[0], Math.max(n[0], mx)];
    };
    const pieceInto = (
      /** @type {Needs} */ X,
      /** @type {{ [fieldId: string]: SearchFieldState }} */ o,
      /** @type {Piece} */ x
    ) => {
      const g = X.groups.find(y => y.id === x.key) || X.groups.find(y => y.id === "key");
      if (!g) return o;
      const f = (o[g.id] = o[g.id] || { inc: [], exc: [], range: null });
      if (g.kind === "range" && !x.excl) {
        const r = rangeOf(x.t, g);
        if (r) {
          f.range = r;
          f.inc = [
            r[1] >= (g.max || 30) ? `${r[0]} ${g.unit || "years"} or more` : `${r[0]} to ${r[1]} ${g.unit || "years"}`
          ];
          return o;
        }
      }
      const L = x.excl ? f.exc : f.inc;
      if (!L.some(y => nw(y) === nw(x.t))) L.push(x.t);
      return o;
    }; /* F2: one value once */
    function aiMerge(/** @type {Needs} */ X, /** @type {string} */ s, /** @type {ReadSearchAnswer} */ ans) {
      const o = OV(),
        P = piecesOf(s),
        hand = P.filter(x => x.excl || x.src === "pick" || (o.ov[x.t.toLowerCase()] || {}).k);
      const handW = [
        ...hand.map(x => x.t),
        ...Object.keys(o.ov).filter(k => o.ov[k] && o.ov[k].rm && wordAt(s, k) >= 0)
      ];
      /** @type {AiAside[]} */
      const aside = (Array.isArray(ans.set_aside) ? ans.set_aside : [])
        .filter(a => a && AIKINDS.includes(a.kind))
        .map(a => ({
          kind: a.kind,
          label: String(a.label || a.words || "")
            .trim()
            .slice(0, 80),
          words: String(a.words || "")
        }));
      const prot = aside
          .filter(a => a.kind === "protected_trait")
          .map(a => a.words)
          .filter(Boolean),
        isProt = (/** @type {unknown} */ w) => prot.some(t => meets(s, w, t));
      const blocked = (/** @type {unknown} */ w) => handW.some(t => meets(s, w, t)) || isProt(w),
        /** @type {{ [fieldId: string]: SearchFieldState }} */
        fields = {},
        /** @type {{ [fieldId: string]: string[] }} */
        added = {},
        /** @type {{ field: string, side: string, value: string, words: string }[]} */
        unsure = [];
      const slot = (/** @type {string} */ id) => fields[id] || (fields[id] = { inc: [], exc: [], range: null });
      (Array.isArray(ans.criteria) ? ans.criteria : []).forEach(c => {
        const g = c && (X.groups.find(y => y.id === c.field) || X.groups.find(y => y.id === "key"));
        if (!g) return;
        /** @type {["inc" | "exc", AiValue[] | undefined][]} */
        const sides = [
          ["inc", c.include],
          ["exc", c.exclude]
        ];
        sides.forEach(([side, vs]) =>
          (Array.isArray(vs) ? vs : []).forEach(v => {
            if (!v || typeof v.value !== "string" || !v.value.trim() || blocked(v.words)) return;
            const val = v.value.trim();
            if (v.sure === false) {
              if (!unsure.some(u => u.field === g.id && nw(u.value) === nw(val)))
                unsure.push({ field: g.id, side, value: val, words: String(v.words || "") });
              return;
            }
            const f = slot(g.id),
              at = f[side].findIndex(y => nw(y) === nw(val)),
              ad = added[g.id] || [];
            if (at >= 0) {
              const was = f[side][at];
              if (v.origin !== "added" && ad.includes(was)) {
                f[side][at] = val;
                added[g.id] = ad.filter(y => y !== was);
              }
              return;
            }
            f[side].push(val);
            if (v.origin === "added" && side === "inc") (added[g.id] = ad).push(val);
          })
        );
        const r = c.range;
        /** @param {unknown} n @returns {n is number} */
        const num = n => typeof n === "number" && Number.isFinite(n);
        if (g.kind === "range" && r && typeof r === "object" && (num(r.min) || num(r.max)) && !blocked(r.words)) {
          const b = RANGE_B[g.id] || [g.min || 0, g.max || 30],
            lo = num(r.min) ? r.min : b[0],
            hi = num(r.max) ? r.max : b[1],
            f = slot(g.id);
          f.range = [lo, hi];
          f.inc = [rangeLabel(g, lo, hi)];
        }
      });
      hand.forEach(x => {
        if (!isProt(x.t)) {
          const g = X.groups.find(y => y.id === x.key) || X.groups.find(y => y.id === "key");
          if (g && fields[g.id] && g.kind === "range" && !x.excl)
            fields[g.id] = { inc: [], exc: fields[g.id].exc, range: null };
          pieceInto(X, fields, x);
        }
      });
      Object.keys(fields).forEach(k => {
        const f = fields[k];
        if (!f.inc.length && !f.exc.length && !f.range) delete fields[k];
      });
      /** @type {{ [fieldId: string]: string }} */
      const when = {};
      (Array.isArray(ans.criteria) ? ans.criteria : []).forEach(c => {
        if (c && (c.field === "titles" || c.field === "comp") && c.when && ["current", "past", "any"].includes(c.when))
          when[c.field] = c.when;
      });
      /* The new engine's "evaluate"
       items join the parts to evaluate (shown with the set-aside soft traits and wishes with no field). */
      const txt = (/** @type {unknown} */ v, /** @type {number} */ n) =>
        typeof v === "string" && v.trim() ? v.trim().slice(0, n) : "";
      const reasons = (Array.isArray(ans.reasons) ? ans.reasons : [])
        .map(r => r && { use: txt(r.use, 20), why: txt(r.why, 300), words: txt(r.words, 200) })
        .filter(r => r && r.why && !isProt(r.words))
        .slice(0, 6);
      const research = (Array.isArray(ans.research) ? ans.research : [])
        .map(r => r && { term: txt(r.term, 80), question: txt(r.question, 300) })
        .filter(r => r && r.term && !isProt(r.term))
        .slice(0, 6);
      const /** @type {{ [key: string]: number }} */ shares = {};
      const sh = ans.shares;
      if (sh && typeof sh === "object")
        Object.keys(sh).forEach(k => {
          const v = +sh[k];
          if (Number.isFinite(v) && v >= 0 && v <= 100) shares[k] = Math.round(v);
        });
      (Array.isArray(ans.evaluate) ? ans.evaluate : []).forEach(e => {
        const l = e && txt(e.label, 80),
          w = e && txt(e.words, 200);
        if (l && !isProt(w) && !aside.some(a => a.words && w && meets(s, a.words, w)))
          aside.push({ kind: "no_field", label: l, words: w, why: txt(e.why, 200) });
      });
      const tc = (Array.isArray(ans.criteria) ? ans.criteria : []).find(
          c => c && c.field === "titles" && c.employer && typeof c.employer.concept === "string"
        ),
        employer =
          tc?.employer && fields.titles
            ? {
                titles: {
                  concept: txt(tc.employer.concept, 40),
                  label: txt(tc.employer.label, 120) || "Any job at an employer of this kind",
                  why: txt(tc.employer.why, 300)
                }
              }
            : null;
      return {
        fields,
        employer,
        aiRead: {
          ok: true,
          added,
          unsure,
          aside,
          when,
          reasons,
          research,
          shares,
          ms: Number.isFinite(ans.ms) ? ans.ms : null
        }
      };
    }
    const AIKINDS = ["soft_trait", "protected_trait", "no_field"];
    /*
     Run search reads the sentence IN the box: POST ai/write-search first (its fields: { loc, lang, key: { inc, groups, labels }, pastco, comp,
     school, field, years: { range } }); read-search only when write-search answers available: false or does not answer with a 200 (a server
     without the route); no answer in 20 s, or the store off: the pieces of the box. The criteria show as rows in the box, with the count of
     people and "Run the search"; that click stores the search, confirms its criteria and opens its page on its results. ---- */
    const AIW_MS = 40000; /* writer-wait W6: the larger model answers in 19 to 25 s; docs/CONSTANTS.md row 27 */
    /**
     * @param {Needs} X
     * @param {string} s
     * @param {(ReadSearchAnswer & WriteSearchAnswer) | null} ans
     * @param {string} via
     * @returns {ReadOut}
     */
    const readOf = (X, s, ans, via) => {
      if (via === "write") {
        /** @type {{ [fieldId: string]: SearchFieldState }} */
        const f = {};
        /** @param {unknown} v @returns {v is number} */
        const num = v => typeof v === "number" && Number.isFinite(v);
        /** @type {NonNullable<WriteSearchAnswer["fields"]>} */
        const F = ans?.fields && typeof ans.fields === "object" ? ans.fields : {};
        Object.keys(F).forEach(id => {
          const v = F[id],
            g = X.groups.find(y => y.id === id);
          if (!g || !v || typeof v !== "object" || id === "key") return;
          if (v.range && (num(v.range.min) || num(v.range.max))) {
            const b = RANGE_B[id] || [g.min || 0, g.max || 30],
              lo = num(v.range.min) ? v.range.min : b[0],
              hi = num(v.range.max) ? v.range.max : b[1];
            f[id] = { inc: [rangeLabel(g, lo, hi)], exc: [], range: [lo, hi] };
            return;
          }
          const inc = [
            ...new Set((Array.isArray(v.inc) ? v.inc : []).map(x => String(x == null ? "" : x).trim()).filter(Boolean))
          ];
          if (inc.length) f[id] = { inc, exc: [], range: null };
        });
        /** @type {{ inc?: (string | number | null)[], groups?: (string | number | null)[][], labels?: (string | null)[], more?: unknown }} */
        const k = F.key || {};
        const kg = (
          Array.isArray(k.groups) && k.groups.length ? k.groups : Array.isArray(k.inc) && k.inc.length ? [k.inc] : []
        )
          .filter(Array.isArray)
          .map(g => [...new Set(g.map(x => String(x == null ? "" : x).trim()).filter(Boolean))].slice(0, 40))
          .filter(g => g.length);
        {
          const seen = new Set(kg.flat().map(x => x.toLowerCase()));
          (Array.isArray(k.inc) ? k.inc : [])
            .map(x => String(x == null ? "" : x).trim())
            .filter(x => x && !seen.has(x.toLowerCase()))
            .forEach(x => {
              seen.add(x.toLowerCase());
              kg.push([x]);
            });
          kg.splice(8);
        } /* change 2: a word in no group is its own group */
        const kgl = (Array.isArray(k.labels) ? k.labels : [])
            .slice(0, kg.length)
            .map(x => (x == null ? null : String(x).trim().slice(0, 80) || null)),
          kgo = O01SRL ? O01SRL.offOf(k.more) : [];
        if (kg.length)
          f.key = {
            inc: [...new Set(kg.flat())],
            exc: [],
            range: null,
            groups: kg,
            labels: kgl,
            ...(kgo.length ? { more: kgo } : {})
          };
        const notes = (Array.isArray(ans?.notes) ? ans.notes : [])
          .map(x =>
            String(typeof x === "string" ? x : (x && (x.why || x.text || x.note)) || "")
              .trim()
              .slice(0, 300)
          )
          .filter(Boolean)
          .slice(0, 6);
        return {
          fields: f,
          kg: kg.length ? kg : null,
          kgl,
          kgf: [],
          kgo,
          aiRead: {
            ok: true,
            via: "write-search",
            added: {},
            unsure: [],
            aside: [],
            when: {},
            reasons: notes.map(why => ({ use: "", why, words: "" })),
            research: [],
            shares: {},
            ms: Number.isFinite(ans?.ms) ? (ans?.ms ?? null) : null
          }
        };
      }
      if (via === "read") {
        const A = aiMerge(X, s, ans ?? {});
        return { fields: A.fields, kg: null, aiRead: A.aiRead, employer: A.employer };
      }
      /** @type {{ [fieldId: string]: SearchFieldState }} */
      const init = {};
      return {
        fields: piecesOf(s)
          .filter(x => !x.excl)
          .reduce((o, x) => pieceInto(X, o, x), init),
        kg: null,
        aiRead: via === "box" ? null : { ok: false }
      };
    };
    O01READOF = readOf;
    function addRead(/** @type {App} */ K, /** @type {Needs} */ X) {
      const R = M.read;
      if (!R) throw new Error("Missing M.read");
      const src = [...M.src],
        d = new Date(),
        day = d.toLocaleDateString("en-GB", { day: "numeric", month: "long" }),
        av = AV(),
        bk = M.src.has("CRM") ? avKind(av) : null;
      const fields = JSON.parse(JSON.stringify(R.fields));
      if (fields.key && R.kg && R.kg.length) fields.key.groups = JSON.parse(JSON.stringify(R.kg));
      const Wn = WAYS.find(
        x => x[0] === R.way
      ); /* part E: a search started from a way (Select manually, Boolean, a job description, Find similar) keeps its way and its name */
      /** @type {Search} */
      const it = {
        name:
          (Wn ? Wn[1] : R.way === "file" ? "From a file" : "From a sentence") +
          ", " +
          (src.map(s => (s === "LinkedIn" ? APPSERVICE.searchHead : s)).join(" and ") || "no source"),
        src: src.length === 1 ? src[0] : src.join(" and "),
        ic: src.length === 1 && src[0] === "CRM" ? "database" : "search",
        sched: "Once, " + day,
        found: 0,
        fresh: 0,
        state: "Running",
        text: R.text,
        way: R.way || "sentence",
        ...(R.when ? { when: { ...R.when } } : {}),
        at: d.toISOString(),
        need: X.sgFor && X.needs.includes(X.sgFor) ? X.needs.indexOf(X.sgFor) : X.openPlace(),
        fields,
        max: R.max || 100,
        ...(R.sim ? { sim: JSON.parse(JSON.stringify({ ...R.sim, max: R.max || R.sim.max })) } : {}),
        ...(R.kg && R.kg.length ? { kg: JSON.parse(JSON.stringify(R.kg)) } : {}),
        kgl: (R.kgl || []).slice(),
        kgf: (R.kgf || []).slice(),
        kgo: JSON.parse(JSON.stringify(R.kgo || [])),
        fieldsFound: DET.map(x => x[0]).filter(l => fields[RID[l]] && fields[RID[l]].inc.length),
        ...(R.aiRead ? { aiRead: JSON.parse(JSON.stringify(R.aiRead)) } : {}),
        ...(R.employer ? { employer: R.employer } : {}),
        ...(bk && bk !== "candidates" ? { bkind: bk, ...(av.soon ? { bdays: av.days } : {}) } : {})
      };
      const di =
        it.way === "similar"
          ? X.searches.findIndex(x => x && x.draft === true && x.way === "similar" && x.need === it.need)
          : -1; /* J30: the draft of the seeds becomes this search, in its place */
      if (di >= 0) X.searches[di] = it;
      else X.searches.push(it);
      X.confirmSearch(it);
      X.save("searches");
      return di >= 0 ? di : X.searches.length - 1;
    }
    /* F6: the choice of the manual search per group (g.opt[g.oi], the people search's "Current or past" list) as the search's when: current, past or any */
    const manWhen = (/** @type {Needs} */ X) => {
      const /** @type {{ [key: string]: string }} */ o = {};
      X.groups
        .filter(g => (g.id === "titles" || g.id === "comp") && Array.isArray(g.opt))
        .forEach(g => {
          const t = String((g.opt || [])[g.oi || 0] || "").toLowerCase();
          o[g.id] = /current or past/.test(t) ? "any" : /past/.test(t) ? "past" : "current";
        });
      return o;
    };
    /* the label of Run search: while the AI reads the sentence (M.reading), a short waiting state */
    const runLabel = (/** @type {App} */ K) =>
      M.reading
        ? `${K.ic("loader-circle", "o01sl-spin")}Reading your sentence`
        : `${K.ic("play")}Run search${K.kbd("mod ↵")}`;
    reg("o01-search", {
      title: "New search",
      icon: "search",
      nav: "o01-search",
      acts: (/** @type {App} */ K) =>
        `<button class="btn pri" data-go="o01-search">${K.ic("plus")}<span class="lbl">New search</span></button>`,
      states: [
        ["loaded", "Sentence"],
        ["file", "A file in the box"],
        ["similar", "Find similar"],
        ["jd", "Job description"],
        ["boolean", "Boolean"],
        ["manual", "Select manually"],
        ["m-range", "Manual: a range"],
        ["m-options", "Manual: a list of options"],
        ["m-keywords", "Manual: keywords"],
        ["m-spot", "Manual: spotlights"],
        ["m-ind", "Manual: industries, typing"],
        ["m-loc", "Manual: locations by group"],
        ["m-lang", "Manual: languages and level"],
        ["m-live", `Manual: searched in ${APPSERVICE.search}`]
      ],
      crumbs: (/** @type {App} */ K) => {
        const n = data(K).open;
        return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}${n ? `<a data-go="o01-need">${K.esc(n.need)}</a>${K.ic("chevron-right")}<a data-go="o01-searches">Searches</a>${K.ic("chevron-right")}` : ""}<b>New search</b>`;
      },
      html(/** @type {App} */ K, st) {
        const X = data(K),
          n = X.open,
          file = st === "file";
        /* the draft of the box (sentence, Boolean text, sources) is kept in ui.search: still there after a reload (COMMON: never only in the page) */
        if (!M.hyd) {
          M.hyd = 1;
          const r = SR();
          if (X.real) {
            M.q = "";
            M.bool = "";
          } /* real mode: no invented draft */
          if (typeof r.q === "string") M.q = r.q;
          if (typeof r.bool === "string") M.bool = r.bool;
          if (Array.isArray(r.src)) M.src = new Set(r.src.filter(x => x === "LinkedIn" || x === "CRM"));
        }
        if (!(B.box && B.box.isConnected) && !document.querySelector("#view .scr.v-o01-search")) {
          if (Date.now() - DR.at > 600) DR.for = null;
          DR.at = 0;
        } /* a new visit only: a sheet opened or closed on this screen keeps the need's sentence */
        if (DR.shown !== DR.for) {
          DR.shown = DR.for;
          M.q = draftOf(DR.for);
        }
        X.sgFor =
          forNeed(
            X
          ); /* r12: opened for a need, that need's search criteria (X.groups); opened with no need, the general ones */
        /* real mode, the first day: no open need, so no search yet; one calm next action */
        if (X.real && !n)
          return `<div class="o01 o01s"><div class="o01sm"><div class="card o01card">${EMPTY(K, "briefcase", "No need yet. A search belongs to a need: create one from a CRM request.", `<button class="btn pri sm" data-go="o01-newneed">${K.ic("plus")}Create a need</button>`)}</div></div></div>`;
        if (file && !M.file) M.file = X.real ? null : FILE;
        if (!(B.box && B.box.isConnected) || st !== "loaded") {
          resetB();
          if (!(B.box && B.box.isConnected)) EX().clear();
          if (!M.reading) M.read = null;
        } /* a stored sentence loaded again: no left-out piece */ /* a new visit: nothing open, no quiet line (nothing opens by itself) */
        if (st === "boolean" && st !== M.last && !String(M.bool || "").trim())
          M.bool = boolFrom(M.q); /* the sheet opens on the sentence's own expression */
        if (st !== M.last) {
          M.last = st;
          if (way(st) === "manual") {
            M.grp = MST[st] || M.openGrp || "titles";
            M.openGrp = null;
            M.ff = "";
            M.sec = new Set(["main", (X.groups.find(g => g.id === M.grp) || {}).sec]);
            tReset(st in TAQ ? M.grp : null, TAQ[st] || "", st in TAQ);
          }
        }
        return `<div class="o01 o01s"><div class="o01sm">${K.arg("from") === "need" ? `<button type="button" class="btn o01nsx-back" data-nsx-back aria-label="Back to the need" data-tip="Back to the need's Searches tab">${K.ic("minimize-2")}<span>Back to the need</span></button>` : ""}
          <!-- round 2, A4 (lead's drawing 28 new-search): no head of the need above the box; the breadcrumb names the need -->
          ${M.read && !file && !M.reading && M.read.sample && AiSampleLine ? AiSampleLine.html(true) : ""}<div class="o01box ${M.read && !file ? "read" : ""} ${M.reading ? "reading" : ""}" style="--i:1">${
            M.read && !file && O01SREAD
              ? O01SREAD.box(
                  K,
                  X,
                  M.read,
                  [
                    ["LinkedIn", "linkedin"],
                    ["CRM", "database"]
                  ].filter(([l]) => M.src.has(l))
                )
              : ""
          }<div class="o01q"><div class="o01hl" data-s-hl aria-hidden="true">${mirror(K, file ? M.fq : M.q)}</div><textarea data-s-q rows="2" spellcheck="false" placeholder="${file ? "Add a sentence to narrow it" : "Describe who you are looking for: a job title, a place, years…"}">${K.esc(file ? M.fq : M.q)}</textarea></div>
            ${file && M.file ? fileRow(K) : ""}
            <div data-s-checks>${checks(K, X, file)}</div>
            <div class="o01bx"><button class="btn icon sm" data-s-file data-tip="Add a file: a need, a job description or a profile">${K.ic("paperclip")}</button><input type="file" data-s-fpick hidden accept=".pdf,.doc,.docx,.txt,.md,text/plain"><span class="muted">Search in</span>${[
              ["LinkedIn", "linkedin"],
              ["CRM", "database"]
            ]
              .map(
                ([l, i]) =>
                  `<button class="chip o01src ${M.src.has(l) ? "on" : ""}" data-s-src="${l}">${K.ic(i)}${l === "CRM" ? "CRM" : APPSERVICE.searchHead}</button>`
              )
              .join(
                ""
              )}<button class="o01sl-av" data-s-av ${M.src.has("CRM") ? "" : "hidden"} data-tip="Availability in the CRM">${K.esc(avLabel(AV()))}${K.ic("chevron-down")}</button><span class="sp"></span>
              <button class="btn pri" data-s-run ${(file ? M.fq || M.file : M.q || "")?.toString().trim() && !M.reading ? "" : "disabled"} data-go="o01-searches" data-arg="state=confirm">${runLabel(K)}</button></div><div class="o01prev" data-tip="People found by an earlier search of the firm are always in the results">${K.ic("history")}Earlier searches always included</div>${file ? "" : `<div data-s-mw>${menuHtml(K, X, M.q)}</div><div data-s-avw>${B.av ? avMenu(K) : ""}</div>`}${M.reading && O01SREAD ? O01SREAD.wait(K) : ""}</div>${
                M.read && !file && O01SREAD
                  ? `<div data-s-critw>${critRow(K, X)}</div>${O01SREAD.people(K)}`
                  : `${file ? "" : `<div data-s-critw>${critRow(K, X)}</div>`}
          <div class="o01or"><span>Or start from</span></div>
          <div class="o01ways">${WAYS.map(([id, t, i, d], j) => `<a class="card hov o01way" data-s-way="${id}" style="--i:${j + 2}"><span class="tile t-soft">${K.ic(i)}</span><b>${t}</b><small>${d}</small>${K.ic("arrow-up-right", "go")}</a>`).join("")}</div>
          <div class="o01try" style="--i:6"><span class="o01lab">Sentences to try</span>${TRY.map(t => `<button data-s-try="${K.esc(t)}">${K.ic("corner-down-right")}<span>${K.esc(t)}</span>${K.ic("arrow-up", "up")}</button>`).join("")}</div>`
              }
        </div>
        <aside class="o01sa">
          <div class="card o01set" style="--i:2"><div class="mh"><h3>Need settings</h3>${X.real ? "" : `<span class="pill t-info">${K.ic("sparkles")}Filled by ${K.esc(APPBRAND.name)}</span><a class="lnk" data-s-undo data-tip="Sample: the settings come from the need">Undo</a>`}</div>
            ${(X.real
              ? [
                  ["Client", n.client ? `${O01LOGO(K, n, "xs")}${K.esc(n.client)}` : "Not stated"],
                  ["Team of the client", n.clientTeam ? K.esc(n.clientTeam) : "Not stated"],
                  ["members", (n.own || []).length ? K.bfaces(n.own, 22) : "Not stated"],
                  [
                    "CRM record",
                    n.bo && n.bo.id
                      ? `${K.ic("link")}Linked${n.bo.reference ? ` · ${K.esc(n.bo.reference)}` : ""}`
                      : "Not linked to the CRM"
                  ],
                  ["Closes", K.esc(n.closes || "No date")],
                  ["Visible to", n.team ? `${K.esc(n.team)} team` : "Not stated"],
                  [
                    "Intake notes",
                    Array.isArray(n.notes) && n.notes.length
                      ? `<a class="lnk" data-go="o01-need">${n.notes.length} note${n.notes.length > 1 ? "s" : ""}</a>`
                      : "No note yet"
                  ]
                ]
              : [
                  ["Client", `${O01LOGO(K, n, "xs")}${K.esc(n.client)}`],
                  ["Team of the client", K.esc(n.clientTeam)],
                  ["members", K.bfaces(n.own, 22)],
                  ["CRM record", `${K.ic("link")}Linked`],
                  ["Closes", K.esc(n.closes || "No date")],
                  ["Visible to", `${K.esc(n.team)} team`],
                  ["Intake notes", `<a class="lnk" data-go="o01-need">1 note, 1 December</a>`]
                ]
            )
              .map(([l, v]) => `<div class="o01r"><span>${l}</span><b>${v}</b></div>`)
              .join("")}</div>
          <div class="card o01set" style="--i:3"><div class="mh"><h3>Searches of this need</h3><span class="cntb">${mine(X).length}</span></div>
            <div class="list">${X.real && !mine(X).length ? EMPTY(K, "search", "No search yet. Describe who you look for, then Run search.", "") : ""}${mine(
              X
            )
              .map(
                s =>
                  `<a class="li hov" data-go="o01-searches" data-arg="state=one${X.searches.indexOf(s) > -1 ? "&s=" + X.searches.indexOf(s) : ""}"><span class="tile sm t-soft">${K.ic(s.ic)}</span><span class="t"><b title="${K.esc(sName(s))}" data-s-sname>${K.esc(sName(s))}</b><small>${s.way === "sentence" && sName(s) !== s.name ? "From a sentence · " : ""}${K.esc(s.sched)}</small></span>${minePeople(X, s)}</a>`
              )
              .join("")}</div></div>
        </aside>${sheet(K, X, way(st))}</div>`;
      },
      mount(root, /** @type {App} */ K, st) {
        const X = data(K),
          $ = (/** @type {string} */ s) => one(root, s);
        if (!root.querySelector(".o01box")) return; /* real mode with no open need: only the empty state is drawn */
        /* real mode, "From CRM": read the open requests once, from the app's copy of the CRM (POST /api/v3/copy/requests); the live CRM only when the
         copy is not there. Try again asks again; a pick reads the request's text (GET /api/v3/copy/request, else the live CRM) into the Paste tab */
        const boLive = () =>
          X.crm.needs({ state: "open" }).then(r => {
            M.bo =
              r && r.available === false
                ? { st: "down", reason: r.reason, rows: [] }
                : { st: "ok", rows: ((r && r.needs) || []).map(X.crm.asRequest), on: null };
            if (K.state() === "jd") K.redraw();
          });
        const boLoad = () => {
          M.bo = { st: "wait", rows: [], on: null };
          K.redraw();
          hfAsk("requests", { open: true, limit: 50, offset: 0, sort: "received", dir: "desc" }).then(r => {
            if (!r || r.available === false || !Array.isArray(r.requests)) return boLive();
            M.bo = { st: "ok", rows: r.requests.map(X.crm.asRequest), on: null, copy: true };
            if (K.state() === "jd") K.redraw();
          });
        };
        const boText = (/** @type {string | number | null} */ id) =>
          !M.bo?.copy
            ? X.crm.need(id)
            : fetch("/api/v3/copy/request?id=" + encodeURIComponent(String(id)), { credentials: "same-origin" })
                .then(r => (r.ok ? r.json() : null))
                .catch(() => null)
                .then(j => (j && j.request ? { need: { text: String(j.request.text || "") } } : X.crm.need(id)));
        if (X.real && st === "jd" && M.jd === "crm" && !M.bo) boLoad();
        root.addEventListener(
          "click",
          e => {
            const t = near(e, "[data-s-botry],[data-s-boreq]");
            if (!t || !X.real) return;
            e.preventDefault();
            e.stopPropagation();
            if (t.hasAttribute("data-s-botry")) return boLoad();
            const i = Number(t.dataset.sBoreq),
              bo = M.bo,
              row = bo?.rows[i];
            if (!bo || !row) return;
            bo.on = i;
            bo.text = undefined;
            K.redraw();
            boText(row.id).then(r => {
              if (r && r.available === false) {
                if (M.bo) M.bo = { ...M.bo, st: "down", reason: r.reason };
                return K.redraw();
              }
              const tx = r && r.need && r.need.text;
              if (M.bo) M.bo.text = tx || "";
              M.jdq = tx || "";
              M.ai = null;
              M.jd = "paste";
              K.redraw();
            });
          },
          true
        );
        const again = () => {
          X.save("groups");
          const sb = $(".o01sb");
          if (!sb) return;
          const sc = one(sb, ".o01man section")?.scrollTop || 0;
          sb.innerHTML = manual(K, X);
          const c = $("[data-s-count]");
          if (c) c.textContent = fmt(Math.round(manualCount(X) * srcShare()));
          K.icons();
          const s2 = one(sb, ".o01man section");
          if (s2) s2.scrollTop = sc;
          if (T.open) {
            const f = oneOf(root, "[data-s-ta]", HTMLInputElement);
            if (f) {
              f.focus({ preventScroll: true });
              f.setSelectionRange(f.value.length, f.value.length);
            }
          }
        };
        /* the typeahead of a listed field: typing narrows, Enter or a click adds a chip, Shift Enter or the ban button leaves it out */
        const tg = () => X.groups.find(x => x.id === M.grp) || X.groups[0];
        const paint = () => {
          const w = $("[data-s-taw]"),
            l = $("[data-s-tal]");
          if (!w || !l) return;
          w.classList.toggle("open", T.open);
          l.innerHTML = T.open ? taList(K, tg()) : "";
          K.icons();
          const a = l.querySelector(".o01sl-o.act");
          if (a) a.scrollIntoView({ block: "nearest" });
        };
        const pick = (/** @type {string} */ v, /** @type {boolean} */ ex) => {
          const g = tg(),
            typed = !!T.q.trim();
          if (ex) {
            g.inc = g.inc.filter(x => x !== v);
            g.exc = g.exc.includes(v) ? g.exc.filter(x => x !== v) : [...g.exc, v];
          } else if (g.inc.includes(v)) g.inc = g.inc.filter(x => x !== v);
          else {
            g.exc = g.exc.filter(x => x !== v);
            g.inc = [...g.inc, v];
          }
          if (typed) {
            T.q = "";
            T.i = 0;
            T.open = false;
            T.grp = null;
          }
          again();
        };
        const enter = (/** @type {{ t: string, v: string } | undefined} */ it, /** @type {boolean} */ ex) => {
          if (!it) return;
          if (it.t === "g") {
            T.grp = it.v;
            T.i = 0;
            return paint();
          }
          pick(it.v, ex);
        };
        root.addEventListener("focusin", e => {
          if (!hits(e, "[data-s-ta]")) return;
          if (T.f !== M.grp) tReset(M.grp);
          if (!T.open) {
            T.open = true;
            paint();
          }
        });
        root.addEventListener("mousedown", e => {
          if (T.open && !near(e, "[data-s-taw]")) {
            T.open = false;
            paint();
          }
          if (near(e, ".o01sl-dd")) e.preventDefault();
        });
        root.addEventListener("keydown", e => {
          const pqF = textField(e, "[data-s-pq]");
          /* similar-pop S1: a pasted profile address is a seed of its own; a name or an address of a person of Moonshine makes that person a seed */
          if (pqF && e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            const raw = pqF.value.trim(),
              v = nrm(raw),
              s = spS(K),
              h = spHandle(raw);
            if (s.seeds.length >= SP_SEEDS) return K.toast("Up to 5 profiles");
            const p =
              (v && !h && K.P.find(x => nrm(x.short || "").includes(v) || nrm(x.name || "").includes(v))) ||
              (h && K.P.find(x => x && spHandle(x.linkedin) && nrm(spHandle(x.linkedin)) === nrm(h)));
            if (p) {
              if (!s.seeds.some(z => z.t === "p" && z.id === p.id)) s.seeds.push({ t: "p", id: p.id });
            } else if (h) {
              if (!s.seeds.some(z => z.t === "li" && nrm(spHandle(z.url)) === nrm(h)))
                s.seeds.push({ t: "li", url: /^https?:\/\//i.test(raw) ? raw : "https://" + raw.replace(/^\/+/, "") });
            } else
              return K.toast(
                v
                  ? `Not a ${APPSERVICE.searchName} profile address (its address holds /in/ and a name), and no person of ${APPBRAND.name} has this name`
                  : `Paste a ${APPSERVICE.searchName} profile address`
              );
            SPU.pq = "";
            spSave(s);
            K.redraw();
            return focusIn("[data-s-pq]");
          }
          if (hits(e, "[data-s-of]") && e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            const r = one(root, ".o01op:not([hidden])");
            if (r) {
              const g = tg(),
                v = r.dataset.v ?? "";
              g.inc = g.inc.includes(v) ? g.inc.filter(x => x !== v) : g.one ? [v] : [...g.inc, v];
              again();
              const f = $("[data-s-of]");
              if (f) f.focus();
            }
            return;
          }
          const taF = textField(e, "[data-s-ta]");
          if (!taF) return;
          const n = T.items.length;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!T.open) T.open = true;
            else if (n) T.i = (T.i + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
            return paint();
          }
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            if (!T.open) {
              T.open = true;
              return paint();
            }
            return enter(T.items[T.i], e.shiftKey);
          }
          if (e.key === "Escape" && T.open) {
            e.preventDefault();
            e.stopPropagation();
            T.open = false;
            return paint();
          }
          if (e.key === "Backspace" && !taF.value && T.grp) {
            e.preventDefault();
            T.grp = null;
            T.i = 0;
            return paint();
          }
        });
        root.addEventListener("click", e => {
          const t = near(e, "[data-s-tav],[data-s-taex],[data-s-tag],[data-s-tab],[data-s-prof]");
          if (!t) return;
          e.stopImmediatePropagation();
          e.preventDefault();
          const d = t.dataset;
          if (d.sProf != null) {
            tg().prof = +d.sProf;
            return again();
          }
          if (d.sTaex != null) return pick(d.sTaex, true);
          if (d.sTav != null) return pick(d.sTav, false);
          if (d.sTag != null) {
            T.grp = d.sTag;
            T.i = 0;
            return paint();
          }
          if (t.hasAttribute("data-s-tab")) {
            T.grp = null;
            T.i = 0;
            return paint();
          }
        });
        const file = st === "file",
          q = must(root, "[data-s-q]", HTMLTextAreaElement),
          hl = must(root, "[data-s-hl]", HTMLElement);
        const curOf = () => (document.activeElement === q ? q.selectionEnd : -1),
          /** @type {() => [number, number] | null} */
          selOf = () =>
            document.activeElement === q && q.selectionStart < q.selectionEnd
              ? [q.selectionStart, q.selectionEnd]
              : null;
        /* the local reading shows at once; the service's marks join when they arrive: only what changed is redrawn, the caret stays */
        /* only the parts that changed are replaced: a mark that stays the same keeps its element (no flicker) */
        const morph = (/** @type {Element} */ el, /** @type {string} */ html) => {
          const t = document.createElement("template");
          t.innerHTML = html;
          const nw2 = [...t.content.childNodes],
            old = [...el.childNodes];
          nw2.forEach((n, i) => {
            n._src = (n instanceof Element ? n.outerHTML : "") || n.nodeValue;
            const o = el.childNodes[i];
            if (!o) el.appendChild(n);
            else if ((o._src || (o instanceof Element ? o.outerHTML : "") || o.nodeValue) !== n._src)
              el.replaceChild(n, o);
            else if (o.nodeType === 3) o._src = n._src;
          }); /* compared with the HTML it was drawn from: K.icons() turned its icons into svg */
          while (el.childNodes.length > nw2.length) el.lastChild?.remove();
        };
        const paintBox = () => {
          const v = q.value,
            h = mirror(K, v, curOf(), selOf()),
            c = checks(K, X, file),
            ck = must(root, "[data-s-checks]", HTMLElement);
          if (hl._h !== h) {
            hl._h = h;
            morph(hl, h);
          }
          if (ck._h !== c) {
            ck._h = c;
            ck.innerHTML = c;
          }
          paintMenu();
          K.icons();
          fit();
          place();
        };
        /* the one compact menu: redrawn only when its content changes (no animation, its input keeps focus and caret), placed under what was clicked */
        const mw = $("[data-s-mw]");
        const paintMenu = () => {
          if (!mw) return;
          const h = menuHtml(K, X, q.value);
          if (mw._h === h) return;
          const inp = oneOf(mw, "[data-s-mq]", HTMLInputElement),
            had = inp && document.activeElement === inp,
            pos = inp && had ? inp.selectionEnd : 0;
          mw._h = h;
          mw.innerHTML = h;
          K.icons();
          const n = oneOf(mw, "[data-s-mq]", HTMLInputElement);
          if (n && (had || (B.menu && B.menu.focus))) {
            n.focus({ preventScroll: true });
            const p = had ? pos : n.value.length;
            n.setSelectionRange(p, p);
            if (B.menu) B.menu.focus = false;
          }
        };
        const place = () => {
          const P = mw && one(mw, "[data-s-menu]"),
            bx = $(".o01box");
          if (!P || !bx || !B.menu) return;
          const mo = B.menu;
          const A =
            mo.from === "add"
              ? one(bx, "[data-s-addf]")
              : mo.from === "mark"
                ? one(bx, `[data-s-mark="${mo.k}"]`)
                : one(hl, `.o01sl-pk[data-a="${mo.a}"]`);
          if (!A) return;
          const b = bx.getBoundingClientRect(),
            r = A.getBoundingClientRect();
          P.style.maxWidth = Math.floor(b.width * 0.6) + "px";
          P.style.top = Math.round(r.bottom - b.top + 6) + "px";
          P.style.left = Math.round(Math.max(10, Math.min(r.left - b.left, b.width - P.offsetWidth - 10))) + "px";
          P.dataset.anchor = A.dataset.k || A.dataset.sMark || "addf";
        };
        const fit = () => {
          q.style.height = "auto";
          q.style.height = Math.max(q.scrollHeight, hl.scrollHeight) + "px";
        };
        /* the caret is drawn in the layer: redraw only the layer when it moves */
        const caret = () => {
          const h = mirror(K, q.value, curOf(), selOf());
          if (hl._h !== h) {
            hl._h = h;
            hl.innerHTML = h;
            K.icons();
          }
        };
        ["keyup", "keydown", "click", "focus", "select"].forEach(ev => q.addEventListener(ev, () => setTimeout(caret)));
        B.selFn = () => {
          if (root.isConnected && document.activeElement === q) caret();
        }; /* Shift and an arrow, Cmd+A: the selection is drawn as it changes */
        if (!__o01selch) {
          __o01selch = 1;
          document.addEventListener("selectionchange", () => B.selFn && B.selFn());
        }
        q.addEventListener("blur", () => {
          hl.querySelectorAll(".o01sl-caret").forEach(c => c.remove());
          hl.querySelectorAll(".o01sl-sel").forEach(x => x.replaceWith(...x.childNodes));
          hl._h = null;
        }); /* no full redraw on blur: a click elsewhere keeps its target */
        /* the tip of a pill: the field and its words ("Location: Antwerp"), read under the pointer since the textarea is on top */
        const under = (/** @type {number} */ x, /** @type {number} */ y) => {
          hl.style.pointerEvents = "auto";
          q.style.pointerEvents = "none";
          const el = document.elementFromPoint(x, y);
          hl.style.pointerEvents = "";
          q.style.pointerEvents = "";
          const pk = el && hl.contains(el) ? el.closest(".o01sl-pk") : null;
          return pk instanceof HTMLElement ? pk : null;
        };
        /* ---- the menu's acts. Each pick changes the piece in place, shows one quiet line, and keeps what Undo needs (the text and the piece changes before) ---- */
        const snap = () => {
          const o = OV();
          return { q: q.value, ov: JSON.stringify(o.ov), force: JSON.stringify(o.force), ex: [...EX()] };
        };
        const save = () => {
          if (!file) {
            M.q = q.value;
            setDraft(DR.shown, q.value);
          } else AppStore.save("ui.search");
        };
        const openPiece = (/** @type {number} */ a, /** @type {boolean} */ kb) => {
          B.menu = { a, view: "value", q: "", from: "piece" };
          B.mi = 0;
          B.done = null;
          B.ring = null;
          B.ringK = null;
          if (!kb) B.kf = -1;
          paintBox();
        };
        const closeMenu = (/** @type {boolean} */ soft) => {
          if (!B.menu) return;
          B.menu = null;
          if (soft) {
            B.done = { t: "Closed: nothing changed", soft: 1 };
            B.undo = null;
          }
          paintBox();
        };
        const pieceAt = (/** @type {number} */ a) => piecesOf(q.value).find(p => p.a === a);
        const setText = (/** @type {string} */ v) => {
          q.value = v;
          const rb = oneOf(root, ".o01bx [data-s-run]", HTMLButtonElement);
          if (rb) rb.disabled = !v.trim();
          save();
          askSvc(v);
        };
        /**
         * @param {BoxState["undo"]} u
         * @param {string} t
         * @param {string | null} [ring]
         */
        const after = (u, t, ring) => {
          B.undo = u;
          B.done = { t };
          B.menu = null;
          B.ring = ring ? [ring.toLowerCase()] : null;
          B.ringK = null;
          save();
          paintBox();
        };
        const ov = (/** @type {string} */ t, /** @type {{ k?: string, keep?: boolean, rm?: boolean }} */ ch) => {
          const o = OV(),
            k = t.toLowerCase();
          o.ov[k] = { ...(o.ov[k] || {}), ...ch };
        };
        const run = (/** @type {number} */ n) => {
          const I = B.items[n],
            mo = B.menu;
          if (!I || !mo) return;
          const x = mo.a != null ? pieceAt(mo.a) : null,
            u = snap(),
            name = (/** @type {string} */ k) => SN[k].toLowerCase();
          if (I.act === "change") {
            B.menu = { ...mo, view: "change" };
            B.mi = 0;
            return paintBox();
          }
          if (I.act === "field") {
            B.menu = { k: I.k, view: "find", q: "", from: mo.from, focus: true, kk: mo.k };
            B.mi = 0;
            return paintBox();
          }
          if (I.act === "add") {
            const v = I.v ?? "",
              cur = q.value.replace(/[\s,.;]+$/, ""),
              o = OV();
            o.force = o.force.filter(f => nw(f.t) !== nw(v)).concat({ t: v, k: I.k ?? "" });
            setText(cur ? cur + ", " + v : v);
            return after(u, `${SN[I.k ?? ""]}: ${v} is added to the text`, v);
          }
          if (!x) return closeMenu(false);
          if (I.act === "alt") {
            const v = I.v ?? "",
              o = OV();
            o.force = o.force.filter(f => nw(f.t) !== nw(x.t) && nw(f.t) !== nw(v)).concat({ t: v, k: x.key });
            setText(q.value.slice(0, x.a) + v + q.value.slice(x.b));
            return after(u, `${x.t} is now ${v}`, v);
          }
          if (I.act === "setk") {
            ov(x.t, { k: I.k, keep: true });
            return after(
              u,
              x.unsure === "years"
                ? `${x.t} is now read as ${YW[I.k ?? ""].toLowerCase()}`
                : `${x.t} is now read as ${article(SN[I.k ?? ""])} ${name(I.k ?? "")}`,
              x.t
            );
          }
          if (I.act === "out") {
            EX().add(x.t.toLowerCase());
            return after(u, `People ${x.key === "loc" || x.key === "ind" ? "in" : "with"} ${x.t} are left out`, x.t);
          }
          if (I.act === "rm") {
            ov(x.t, { rm: true });
            return after(u, `The mark on ${x.t} is removed: the word stays in the text`);
          }
          if (I.act === "keep") {
            ov(x.t, { keep: true });
            return after(
              u,
              `${x.t} is kept as ${article(SN[x.key] || "keyword")} ${(SN[x.key] || "keyword").toLowerCase()}`,
              x.t
            );
          }
          if (I.act === "rm2") {
            ov(x.t, { rm: true });
            return after(u, `${x.t} is now plain words`);
          }
        };
        const undo = () => {
          const u = B.undo;
          if (!u) return;
          const o = OV();
          o.ov = JSON.parse(u.ov);
          o.force = JSON.parse(u.force);
          M.ex = new Set(u.ex || []);
          B.undo = null;
          B.done = null;
          B.ring = null;
          setText(u.q);
          paintBox();
        };
        /* a click on a grey word: read, it rings its pieces with one quiet line (nothing opens); not said, a small search of that field. "Add a field": the fields with a search */
        const markClick = (/** @type {string} */ k) => {
          const P = piecesOf(q.value).filter(p => p.key === k && !p.unsure && !p.excl);
          B.kf = -1;
          if (P.length) {
            B.menu = null;
            B.ring = P.map(p => p.t.toLowerCase());
            B.ringK = k;
            B.undo = null;
            B.done = { t: `${wordOf(k)}: ${P.map(p => p.t).join(" and ")}, ringed in the text`, soft: 1, find: 1 };
            return paintBox();
          }
          if (B.menu && B.menu.from === "mark" && B.menu.k === k) return closeMenu(false);
          B.menu = { k, view: "find", q: "", from: "mark", focus: true };
          B.mi = 0;
          B.done = null;
          B.ring = null;
          B.ringK = null;
          paintBox();
        };
        root.addEventListener("click", e => {
          const t = near(e, "[data-s-mo],[data-s-mark],[data-s-addf],[data-s-bundo]");
          if (!t || !root.contains(t)) return;
          e.preventDefault();
          e.stopPropagation();
          if (t.dataset.sMo != null) return run(+t.dataset.sMo);
          if (t.dataset.sMark) return markClick(t.dataset.sMark);
          if (t.hasAttribute("data-s-bundo")) return undo();
          if (B.menu && B.menu.from === "add") return closeMenu(false);
          B.menu = { view: "add", q: "", from: "add", focus: true };
          B.mi = 0;
          B.done = null;
          B.ring = null;
          B.ringK = null;
          B.kf = -1;
          paintBox();
        });
        /* a press outside the menu closes it ("Closed: nothing changed"); a press inside keeps the focus where it is, except in its search field */
        root.addEventListener(
          "mousedown",
          e => {
            if (!B.menu) return;
            const inMenu = near(e, "[data-s-menu]");
            if (inMenu) {
              if (!near(e, "[data-s-mq]")) e.preventDefault();
              return;
            }
            if (near(e, "[data-s-mark],[data-s-addf]")) return;
            if (e.target === q && under(e.clientX, e.clientY)) return;
            closeMenu(true);
          },
          true
        );
        root.addEventListener("input", e => {
          const mq = textField(e, "[data-s-mq]");
          if (!mq || !B.menu) return;
          B.menu.q = mq.value;
          B.mi = 0;
          paintBox();
        });
        /* keys. In the menu: up and down walk its rows, Enter picks, Escape closes. In the text: Tab (or Alt and an arrow) goes to the pieces; then left and right move,
         Enter opens the menu of the piece, Escape goes back to the text */
        const keys = (/** @type {KeyboardEvent} */ e) => {
          const P = piecesOf(q.value);
          if (B.menu) {
            const n = B.items.length;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              e.stopPropagation();
              if (n) B.mi = (B.mi + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
              return paintBox();
            }
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              return run(B.mi);
            }
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              closeMenu(true);
              return q.focus({ preventScroll: true });
            }
            if (e.target === q && !e.metaKey && !e.ctrlKey && e.key.length === 1) closeMenu(false);
            return;
          }
          if (e.target !== q) return;
          if (B.kf >= 0) {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              e.stopPropagation();
              B.kf = Math.max(0, Math.min(P.length - 1, B.kf + (e.key === "ArrowRight" ? 1 : -1)));
              return paintBox();
            }
            if (e.key === "Enter" && !(e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              e.stopPropagation();
              const p = P[B.kf];
              return p ? openPiece(p.a, true) : null;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              B.kf = -1;
              return paintBox();
            }
            if (e.key === "Tab") {
              B.kf = -1;
              return paintBox();
            }
            B.kf = -1;
            paintBox();
            return;
          }
          if (P.length && e.key === "Tab" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            e.stopPropagation();
            const c = q.selectionEnd,
              i = P.findIndex(p => p.b >= c);
            B.kf = 0;
            B.done = null;
            return paintBox();
          }
        };
        root.addEventListener(
          "keydown",
          e => {
            if (e.target === q || hits(e, "[data-s-mq]")) keys(e);
          },
          true
        );
        q.addEventListener("mousemove", e => {
          const m = under(e.clientX, e.clientY),
            t = m ? m.dataset.tip : "";
          if ((q.dataset.tip || "") !== t) {
            if (t) {
              q.dataset.tip = t;
              q.title = t;
            } else {
              delete q.dataset.tip;
              q.removeAttribute("title");
            }
          }
        });
        /* a click on the text lands where it is seen: the place under the pointer in the layer becomes the caret of the textarea */
        /* the place in the text under the pointer, read in the layer where the text is seen */
        const offAt = (/** @type {number} */ x, /** @type {number} */ y) => {
          const hit = document.caretRangeFromPoint
            ? ((hl.style.pointerEvents = "auto"), (q.style.pointerEvents = "none"), document.caretRangeFromPoint(x, y))
            : null;
          hl.style.pointerEvents = "";
          q.style.pointerEvents = "";
          if (!hit || !hl.contains(hit.startContainer)) return null;
          const rg = document.createRange();
          rg.setStart(hl, 0);
          rg.setEnd(hit.startContainer, hit.startOffset);
          return Math.min(rg.toString().replace(/\u200b/g, "").length, q.value.length);
        };
        /* the mouse as in a plain text field: a press places the caret, a drag selects, a double click selects a word, a triple click all;
         a click that does not move, on a piece, opens its one small menu */
        q.addEventListener("mousedown", e => {
          if (e.button !== 0) return;
          const n0 = offAt(e.clientX, e.clientY),
            pill = under(e.clientX, e.clientY);
          if (n0 == null && !pill) return;
          e.preventDefault();
          q.focus({ preventScroll: true });
          const v = q.value,
            a0 = n0 == null ? v.length : n0;
          if (e.detail >= 3) {
            q.setSelectionRange(0, v.length);
            return caret();
          }
          if (e.detail === 2) {
            const W = /[\p{L}\p{N}'+#&-]/u;
            let a = a0,
              b = a0;
            while (a > 0 && W.test(v[a - 1])) a--;
            while (b < v.length && W.test(v[b])) b++;
            q.setSelectionRange(a, b);
            return caret();
          }
          const anchor = e.shiftKey ? (q.selectionDirection === "backward" ? q.selectionEnd : q.selectionStart) : a0,
            x0 = e.clientX,
            y0 = e.clientY;
          let drag = false;
          if (e.shiftKey)
            q.setSelectionRange(Math.min(anchor, a0), Math.max(anchor, a0), a0 < anchor ? "backward" : "forward");
          else q.setSelectionRange(a0, a0);
          caret();
          const move = (/** @type {MouseEvent} */ m) => {
            if (!drag && Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 4) return;
            drag = true;
            const n = offAt(m.clientX, m.clientY);
            if (n == null) return;
            q.setSelectionRange(Math.min(anchor, n), Math.max(anchor, n), n < anchor ? "backward" : "forward");
            caret();
          };
          const up = () => {
            window.removeEventListener("mousemove", move, true);
            window.removeEventListener("mouseup", up, true);
            if (!drag && !e.shiftKey && pill && pill.dataset.a != null) openPiece(+pill.dataset.a, false);
          };
          window.addEventListener("mousemove", move, true);
          window.addEventListener("mouseup", up, true);
        }); /* listeners attached at once on the press: a fast click still lands */
        /* 150 ms after a key, while no
         request is in flight, the text goes to the route with the previous reading (identified), the session and the browser's language.
         Keys typed while it is in flight cancel nothing. Its answer is drawn when its text is the start of the current text; then the page asks
         at once with the newest text when that differs. More than 12 new words go in growing steps of 12 words, each step drawn when it
         answers. Only 4.5 s without an answer, an emptied box or Run search stop a request. No answer: no mark, one quiet line. After 400 ms
         in flight a quiet "Reading" sign shows in the grey row. The request lives in M (module state), so a redraw of the screen keeps it. */
        const words = (/** @type {unknown} */ t) => [...String(t).matchAll(/\S+/g)];
        const stopSvc = () => {
          clearTimeout(M.svcT);
          const f = M.fly;
          M.fly = null;
          M.svcWait = false;
          if (f) {
            clearTimeout(f.tm);
            clearTimeout(f.wt);
            f.ctl.abort();
          }
        };
        const done = (
          /** @type {{ text: string; ctl: AbortController; tm: ReturnType<typeof setTimeout>; wt: ReturnType<typeof setTimeout>; }} */ f,
          /** @type {BoxAnswer | null} */ j
        ) => {
          if (M.fly !== f) return; /* stopped by an emptied box or Run search */
          clearTimeout(f.tm);
          clearTimeout(f.wt);
          M.fly = null;
          M.svcWait = false;
          M.svcSent = f.text;
          /** @type {BoxAnswer} */
          const S = M.svc || {};
          /* R10: an answer for a text that no longer starts the current text (the sentence was replaced): dropped, with its
           identified list and session; the next question is a fresh one over the whole current text. The left-out pieces stay. */
          if (!j || j.available === false || !Array.isArray(j.fields)) {
            M.svc = null;
            M.svcNo = true;
            if (!String(M.q).startsWith(f.text)) M.svcSent = "";
          } /* no answer: the quiet line at once, as before */ else if (!String(M.q).startsWith(f.text)) {
            M.svc = S.fields ? { ...S, identified: [], session: undefined } : null;
            M.svcSent = "";
            M.svcNo = false;
          } /* its pieces are not taken; the old marks still in the text stay drawn until the fresh answer replaces them */ else {
            const fl = j.fields.filter(
                x =>
                  x &&
                  typeof x.text === "string" &&
                  x.text.trim() &&
                  ((typeof x.type === "string" && x.type.trim()) || DET.some(d => d[0] === x.field))
              ),
              id = Array.isArray(j.identified) ? j.identified : [],
              ses = typeof j.session === "string" ? j.session : S.session;
            /* R10: while a fresh question re-reads a long text in steps, the earlier marks beyond the part read so far stay until their step answers */
            const lo = String(M.q).toLowerCase(),
              keep = (S.fields || []).filter(x => {
                const a = lo.indexOf(String(x.text).toLowerCase(), f.text.length);
                return (
                  a >= f.text.length && !fl.some(y => String(y.text).toLowerCase() === String(x.text).toLowerCase())
                );
              });
            M.svc = String(M.q).startsWith(f.text)
              ? {
                  text: f.text,
                  fields: [...fl, ...(f.text.length < String(M.q).length ? keep : [])],
                  identified: id,
                  session: ses
                }
              : {
                  ...S,
                  fields: S.fields || [],
                  identified: id,
                  session: ses
                }; /* drawn only when its text starts the current text */
            M.svcNo = false;
          }
          if (B.paint) B.paint();
          if (B.pump) B.pump();
        };
        /** @param {boolean} [paused] */
        const pump = paused => {
          if (M.fly || file || !root.isConnected) return;
          const v = M.q || "";
          if (!v.trim() || v === M.svcSent) return;
          if (M.svcSent && !v.startsWith(M.svcSent)) {
            M.svcSent = "";
            M.svc = M.svc ? { ...M.svc, identified: [], session: undefined } : null;
            M.svcNo = false;
          } /* R10: a replaced or changed sentence is asked afresh: identified [], no session */
          if (!paused && !/\s/.test(v.trim())) return; /* the first word still being typed: asked only after a pause */
          const w = words(v),
            from = M.svcSent ? words(M.svcSent).length : 0;
          const text = w.length - from > 12 ? v.slice(0, w[from + 11].index + w[from + 11][0].length) : v,
            S = M.svc || {},
            ctl = new AbortController(); /* a long text: the next 12 words */
          const f = (M.fly = {
            text,
            ctl,
            tm: setTimeout(() => ctl.abort(), 4500),
            wt: setTimeout(() => {
              if (M.fly === f) {
                M.svcWait = true;
                if (B.paint) B.paint();
              }
            }, 400)
          });
          fetch("/api/v3/autocomplete", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              text,
              identified: Array.isArray(S.identified) ? S.identified : [],
              ...(S.session ? { session: S.session } : {}),
              ...(navigator.language ? { language: navigator.language } : {})
            }),
            signal: ctl.signal
          })
            .then(r => (r.ok ? r.json() : null))
            .then(
              j => done(f, j),
              () => done(f, null)
            );
        };
        B.pump = pump;
        B.paint = () => {
          if (root.isConnected) paintBox();
        };
        /**
         * @param {string} v
         * @param {boolean} [now]
         */
        const askSvc = (v, now) => {
          if (!v.trim()) {
            stopSvc();
            M.svc = null;
            M.svcNo = false;
            M.svcSent = "";
            EX().clear();
            return;
          } /* an emptied box: a new session, no left-out piece */
          if (M.fly) return; /* in flight: its answer asks again with the newest text */
          clearTimeout(M.svcT);
          M.svcT = setTimeout(() => B.pump && B.pump(true), now ? 0 : /\s/.test(v.trim()) ? 150 : 600);
        }; /* 150 ms pause; 600 ms while the first word is typed (a single letter is no question for the service) */
        const newSession = () => {
          stopSvc();
          M.svc = null;
          M.svcNo = false;
          M.svcSent = "";
          EX().clear();
        };
        const sync = () => {
          const v = q.value;
          if (B.done || B.ring || B.kf >= 0 || B.menu) {
            B.done = null;
            B.undo = null;
            B.ring = null;
            B.ringK = null;
            B.kf = -1;
            B.menu = null;
          }
          if (file) M.fq = v;
          else {
            M.q = v;
            setDraft(DR.shown, v);
          }
          const rb = oneOf(root, ".o01bx [data-s-run]", HTMLButtonElement);
          if (rb) rb.disabled = !(v.trim() || (file && M.file));
          clearTimeout(M.pt);
          M.pt = setTimeout(() => {
            if (root.isConnected) paintBox();
          });
          if (!file) askSvc(v);
        }; /* drawn just after the input event: a page change inside it would split the text field's undo into single keys */
        if (q) {
          B.box = $(".o01box");
          q.addEventListener("input", sync);
          fit();
          paintMenu();
          place();
          if (!file && q.value.trim() && !(M.svc && M.svc.text === q.value))
            askSvc(q.value, true); /* a stored sentence: read by the service, in steps */
          if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
          q.addEventListener("paste", e => {
            const t = e.clipboardData ? e.clipboardData.getData("text") : "";
            if (t.length > 300) {
              e.preventDefault();
              M.file = { name: "Pasted text", meta: t.trim().split(/\s+/).length + " words", ic: "clipboard", text: t };
              M.ai = null;
              K.state() === "file" ? K.redraw() : K.setState("file");
            }
          });
          root.addEventListener("mouseover", e => {
            const c = near(e, ".o01chip[data-f]"),
              bx = $(".o01box");
            if (!bx) return;
            if (c && c.classList.contains("on")) bx.dataset.hf = c.dataset.f;
            else delete bx.dataset.hf;
          });
        }
        /* a pasted text in the box, or a pasted job description: the AI marks the fields found (never their values) */
        if (file && M.file && M.file.text)
          readNeed(K, M.file.text, () => {
            const c = $("[data-s-checks]");
            if (c && root.isConnected) {
              c.innerHTML = checks(K, X, true);
              K.icons();
            }
          });
        const jq = oneOf(root, "[data-s-jdq]", HTMLTextAreaElement),
          jdPaint = () => {
            const c = $("[data-s-jdchecks]");
            if (c && root.isConnected) {
              c.innerHTML = jdChecks(K);
              K.icons();
            }
          };
        if (jq) {
          let /** @type {ReturnType<typeof setTimeout> | undefined} */ tm;
          if (!M.ai || M.ai.key !== String(jq.value).slice(0, 200) + jq.value.length) {
            M.ai = {
              key: String(jq.value).slice(0, 200) + jq.value.length,
              found: foundOf(jq.value),
              off: false,
              local: true
            };
            jdPaint();
          }
          jq.addEventListener("input", () => {
            M.jdq = jq.value;
            const rb = oneOf(root, ".o01sheet [data-s-run]", HTMLButtonElement);
            if (rb) rb.disabled = !jq.value.trim();
            clearTimeout(tm);
            tm = setTimeout(() => {
              readNeed(K, jq.value, jdPaint);
              jdPaint();
            }, 600);
          });
        }
        const noPdl = () => !!AppStore.off || new URLSearchParams(location.search).get("nopdl") === "1";
        const askCount = () => {
          const R = M.read;
          if (!R || (noPdl() && !window.__appPdlCountAsk) || !O01PDL) return;
          const c = O01SREAD.critOf(X, R.fields),
            body = O01PDL.body(c, R.kg),
            sig = JSON.stringify(body.criteria);
          /* renidly-run A2: on renidly (GET people-search/status, source; O01PSVEND of screen-searches.js) no count is asked: renidly has none */
          if (R.count && R.count.sig === sig) return;
          R.count = { sig, wait: true };
          (O01PSVEND ? O01PSVEND() : Promise.resolve(""))
            .then(v =>
              v === "renidly"
                ? { rn: true }
                : v == null
                  ? null /* fix-batch S1c: the status failed: no count, no price */
                  : fetch("/api/v3/people-search/count", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ criteria: body.criteria })
                    }).then(r => (r.ok ? r.json() : null))
            )
            .catch(() => null)
            .then(j => {
              if (M.read !== R || !R.count || R.count.sig !== sig) return;
              R.count =
                j && j.rn
                  ? { sig, rn: true }
                  : j && !j.unknown && j.total != null && Number.isFinite(+j.total)
                    ? {
                        sig,
                        total: +j.total,
                        line: [typeof j.line === "string" ? j.line : "", outLine(c)].filter(Boolean).join(" ")
                      }
                    : { sig };
              if (document.querySelector("#view .scr.v-o01-search")) K.redraw();
            });
        };
        /* a place or a language the people search's list does not hold is left out of the search (screen-searches.js listOut): named under the count */
        const outLine = (/** @type {import("../../../src/screen-types-search.ts").SearchCrit[]} */ c) => {
          const o = O01LISTOUT ? O01LISTOUT(c) : [];
          return o.length ? `Not searched, not a value of the people search's list: ${o.join(", ")}.` : "";
        };
        /* an AI answer that read nothing in the sentence (the canned sample answer, no AI model set) keeps what the box's own reader read in it */
        const lit = (/** @type {{ [fieldId: string]: SearchFieldState } | null | undefined} */ f) =>
          Object.values(f || {}).some(v => v && ((Array.isArray(v.inc) && v.inc.length) || v.range));
        const boxOver = (/** @type {string} */ s, /** @type {ReadOut & { sample?: boolean }} */ r) =>
          r && r.aiRead && r.aiRead.ok !== false && !lit(r.fields)
            ? { ...r, fields: readOf(X, s, null, "box").fields }
            : r;
        /**
         * @param {string} s
         * @param {string} [way]
         */
        const readRun = (s, way) => {
          M.reading = 1;
          stopSvc();
          M.read = null;
          K.redraw();
          let over = 0;
          const fin = (/** @type {ReadOut & { sample?: boolean }} */ r) => {
            if (over) return;
            over = 1;
            r = boxOver(s, r);
            clearTimeout(tm);
            M.reading = 0;
            M.read = {
              text: s,
              ...(way ? { way } : {}),
              ...r,
              ui: { clAdd: null, kwAdd: null, kwAll: new Set() },
              count: null
            };
            newSession();
            askCount();
            K.redraw();
          };
          const tm = setTimeout(() => fin(readOf(X, s, null, "late")), AIW_MS);
          if (AppStore.off) return fin(readOf(X, s, null, "box"));
          const READ_MAX = 1000; /* SENTENCE_MAX of server/app/routes/v3/ai-read-search.mjs */
          const old = () =>
            s.trim().length > READ_MAX
              ? fin(readOf(X, s, null, "fail"))
              : AppStore.ai("read-search", { sentence: s }).then(
                  b =>
                    fin(
                      b && b.available === true
                        ? { ...readOf(X, s, b, "read"), sample: b.sample === true }
                        : readOf(X, s, null, "fail")
                    ),
                  () => fin(readOf(X, s, null, "fail"))
                );
          const tooLong = (/** @type {{ message?: string } | undefined} */ e) => {
            const m = /^sentence is at most (\d+) characters$/.exec(String((e && e.message) || ""));
            if (!m) return false;
            const r = readOf(X, s, null, "fail");
            r.aiRead = { ok: false, tooLong: { n: s.trim().length, max: +m[1] } };
            fin(r);
            return true;
          };
          try {
            AppStore.ai("write-search", { sentence: s }).then(
              a => {
                if (over) return;
                if (a && a.available === true && a.fields && typeof a.fields === "object")
                  return fin({ ...readOf(X, s, a, "write"), sample: a.sample === true });
                return old();
              },
              e => {
                if (!over && !tooLong(e)) old();
              }
            );
          } catch (e) {
            old();
          }
        };
        root.addEventListener(
          "click",
          e => {
            const rb = near(e, "[data-s-run]");
            if (!rb) return;
            if (M.reading) {
              e.preventDefault();
              e.stopPropagation();
              return;
            }
            const st = K.state(),
              s = String(M.q || "");
            if (st === "loaded" && rb.closest(".o01bx") && s.trim()) {
              e.preventDefault();
              e.stopPropagation();
              return readRun(s);
            }
            e.preventDefault();
            e.stopPropagation();
            return sheetRun(st);
          },
          true
        );
        /*
         A pasted job description or a file is read as a sentence (write-search, then read-search); a Boolean becomes keyword groups (each AND part
         one group, a NOT part left out); Select manually, Find similar and a job description from CRM carry the fields of the box's sheet. ---- */
        /** @returns {NonNullable<MState["read"]>["ui"]} */
        const UI0 = () => ({ clAdd: null, kwAdd: null, kwAll: new Set() });
        const sheetRun = (/** @type {string} */ st) => {
          const w = way(st),
            file = st === "file";
          const text =
            w === "jd" && M.jd === "paste"
              ? jdText(K, X)
              : file
                ? [(M.file && M.file.text) || "", M.fq].filter(Boolean).join("\n")
                : "";
          newSession();
          if (text.trim()) {
            K.setState("loaded");
            return readRun(text, file ? "file" : w);
          }
          /**
           * @typedef {{
           *   key?: { groups?: string[][] | undefined; inc: string[]; exc: string[]; range: null; }
           * }} FState
           */
          /** @type {{ [fieldId: string]: SearchFieldState }} */
          let f = {};
          /** @type {string[][] | null} */
          let kg = null;
          if (w === "boolean") {
            const P = parseB(M.bool || ""),
              inc = P.filter(x => !x.not),
              exc = P.filter(x => x.not).flatMap(x => x.terms);
            kg = inc
              .map(x => x.terms)
              .filter(g => g.length)
              .slice(0, 8);
            if (kg.length || exc.length)
              f.key = {
                inc: [...new Set(kg.flat())],
                exc: [...new Set(exc)],
                range: null,
                ...(kg.length ? { groups: kg } : {})
              };
          } else if (w === "similar") {
            /* similar-pop S6: the parts of the window are the criteria; the seeds, parts, depth and maximum are kept on the search (it.sim, it.max) */
            const s = spS(K),
              snap = spSaveUse(K, s);
            f = spFields(X, snap);
          } else
            X.groups
              .filter(g => g.inc.length || g.exc.length)
              .forEach(g => {
                f[g.id] = { inc: [...g.inc], exc: [...g.exc], range: g.range ? [...g.range] : null };
              });
          const sim = w === "similar" ? SPU.last[spKey()] : null;
          M.read = {
            text: w === "boolean" ? String(M.bool || "") : "",
            way: w,
            label: (WAYS.find(x => x[0] === w) || ["", "Select manually"])[1],
            fields: f,
            kg: kg && kg.length ? kg : null,
            kgl: [],
            kgf: [],
            kgo: [],
            aiRead: null,
            ...(w === "manual" ? { when: manWhen(X) } : {}),
            ...(sim ? { sim: JSON.parse(JSON.stringify(sim)), max: sim.max } : {}),
            ui: UI0(),
            count: null
          };
          /* J30.5: "Use this search" is the click that runs it: the need's search is stored as a similar search and its page opens on its run */
          if (sim) {
            const at = addRead(K, X);
            M.read = null;
            if (O01SRGO) O01SRGO(at);
            K.go("o01-searches", null, "s=" + at);
            return K.setState("one");
          }
          K.setState("loaded");
          askCount();
        };
        /* the rows of the read box: remove, add, keyword groups; Change goes back to the text; Run the search stores, confirms and runs */
        const focusIn = (/** @type {string} */ q2) =>
          setTimeout(() => {
            const f = one(root, q2);
            if (f) f.focus();
          });
        root.addEventListener(
          "click",
          e => {
            const R = M.read;
            const t = near(
              e,
              "[data-s-edit],[data-s-go],[data-s-gook],[data-s-cancel],[data-cl-del],[data-cl-add],[data-kw-del],[data-kw-add],[data-kw-newg],[data-kw-more],[data-kw-offer],[data-kw-gdel],[data-kw-offall]"
            );
            if (!t || !R || !root.contains(t)) return;
            e.preventDefault();
            e.stopPropagation();
            const d = t.dataset,
              U = R.ui;
            if (t.hasAttribute("data-s-edit")) {
              M.read = null;
              K.redraw();
              return focusIn("[data-s-q]");
            }
            if (t.hasAttribute("data-s-cancel")) {
              R.ask = false;
              return K.redraw();
            }
            if (t.hasAttribute("data-s-go") && (R.max || 100) > 250 && !R.ask) {
              R.ask = true;
              K.redraw();
              return focusIn("[data-s-gook]");
            } /* change 3: above 250 people, one more confirm */
            if (
              (t.hasAttribute("data-s-go") || t.hasAttribute("data-s-gook")) &&
              O01PSVEND &&
              O01PSVEND.st &&
              O01PSVEND.st.fail
            ) {
              R.ask = false;
              return O01PSVEND().then(v => {
                if (M.read !== R) return;
                R.unreach = v == null;
                if (v != null) {
                  R.count = null;
                  askCount();
                }
                K.redraw();
              });
            } /* fix-batch S1c: the vendor is not known: ask again; still failing, the run does not start; answered, the box shows the cost and the next press runs */
            if (t.hasAttribute("data-s-go") || t.hasAttribute("data-s-gook")) {
              const at = addRead(K, X);
              M.read = null;
              if (O01SRGO) O01SRGO(at);
              K.go("o01-searches", null, "s=" + at);
              return K.setState("one");
            }
            if (d.clDel != null) O01SREAD.edit(X, R, { del: [d.clDel, d.v ?? ""] });
            else if (d.clAdd != null) {
              U.clAdd = d.clAdd;
              U.kwAdd = null;
              K.redraw();
              return focusIn("[data-cl-in]");
            } else if (d.kwDel != null) O01SREAD.edit(X, R, { kwdel: [+d.kwDel, d.v ?? ""] });
            else if (d.kwAdd != null) {
              U.kwAdd = +d.kwAdd;
              U.clAdd = null;
              K.redraw();
              return focusIn("[data-kw-in]");
            } else if (t.hasAttribute("data-kw-newg")) {
              U.kwAdd = (R.kg || (R.fields.key ? [1] : [])).length;
              U.clAdd = null;
              K.redraw();
              return focusIn("[data-kw-in]");
            } else if (d.kwMore != null) U.kwAll?.add(+d.kwMore);
            else if (d.kwOffer != null) O01SREAD.edit(X, R, { offer: +d.kwOffer });
            else if (d.kwGdel != null) O01SREAD.edit(X, R, { gdel: +d.kwGdel });
            else if (t.hasAttribute("data-kw-offall")) U.offAll = true;
            askCount();
            K.redraw();
          },
          true
        );
        root.addEventListener("change", e => {
          const R = M.read,
            mx = textField(e, "[data-s-max]");
          if (!R || !mx)
            return; /* renidly-full G2: a whole number from 1 to O01RUNMAX (screen-search-read.js); separators are read; an empty field, 0 or a text keeps the last good number; over the limit: the limit, and a line says so */
          const v = Number(String(mx.value).replace(/[\s,\u00a0\u202f]/g, ""));
          R.maxOver = false;
          if (Number.isInteger(v) && v >= 1) {
            R.maxOver = v > O01RUNMAX;
            R.max = Math.min(O01RUNMAX, v);
          }
          R.ask = false;
          K.redraw();
        }); /* change 3 */
        root.addEventListener(
          "keydown",
          e => {
            const R = M.read,
              t =
                e.target instanceof HTMLInputElement && e.target.matches("[data-cl-in],[data-kw-in]") ? e.target : null;
            if (!R || !t) return;
            e.stopPropagation();
            const U = R.ui;
            if (e.key === "Escape") {
              e.preventDefault();
              U.clAdd = null;
              U.kwAdd = null;
              return K.redraw();
            }
            if (e.key !== "Enter") return;
            e.preventDefault();
            const vs = O01PK.valuesOf(t); /* a picked place (place-pick.js) is one value */
            if (!vs.length) {
              U.clAdd = null;
              U.kwAdd = null;
              return K.redraw();
            }
            if (t.dataset.kwIn != null) O01SREAD.edit(X, R, { kwadd: [+t.dataset.kwIn, vs] });
            else O01SREAD.edit(X, R, { add: [t.dataset.clIn ?? "", vs] });
            askCount();
            K.redraw();
            focusIn(t.dataset.kwIn != null ? "[data-kw-in]" : "[data-cl-in]");
          },
          true
        );
        const cwPaint = () => {
          const w = $("[data-s-critw]");
          if (!w || !root.isConnected) return;
          const t0 = oneOf(w, "[data-s-cwq]", HTMLTextAreaElement),
            had = t0 && document.activeElement === t0,
            /** @type {[number, number] | null} */
            sel = t0 && had ? [t0.selectionStart, t0.selectionEnd] : null;
          w.innerHTML = critRow(K, X);
          K.icons();
          const t = oneOf(w, "[data-s-cwq]", HTMLTextAreaElement);
          if (t && (had || CW.search.focus)) {
            t.focus({ preventScroll: true });
            const e2 = sel || [t.value.length, t.value.length];
            t.setSelectionRange(e2[0], e2[1]);
            CW.search.focus = false;
          }
        };
        const avw = $("[data-s-avw]"),
          avBtn = $("[data-s-av]");
        const avPaint = () => {
          if (!avw) return;
          avw.innerHTML = B.av ? avMenu(K) : "";
          K.icons();
          const P = one(avw, "[data-s-avm]"),
            bx = $(".o01box");
          if (!P || !avBtn || !bx) return;
          const b = bx.getBoundingClientRect(),
            r = avBtn.getBoundingClientRect();
          P.style.top = Math.round(r.bottom - b.top + 6) + "px";
          P.style.left = Math.round(Math.max(10, Math.min(r.left - b.left, b.width - P.offsetWidth - 10))) + "px";
        };
        const avSave = () => {
          AppStore.save("ui.search");
          if (avBtn) {
            const tn = avBtn.firstChild;
            if (tn) tn.textContent = avLabel(AV());
          }
        };
        if (B.av) avPaint();
        root.addEventListener("click", e => {
          const t = near(e, "[data-s-cwopen],[data-s-cwx],[data-s-cwgo],[data-s-cwok],[data-s-av]");
          if (!t || !root.contains(t)) return;
          e.preventDefault();
          e.stopPropagation();
          const d = t.dataset;
          if (t.hasAttribute("data-s-av")) {
            B.av = !B.av;
            return avPaint();
          }
          if (t.hasAttribute("data-s-cwopen")) {
            Object.assign(CW.search, {
              open: true,
              st: "edit",
              text: cwSentence(M.q),
              props: [],
              focus: true
            });
            return cwPaint();
          }
          if (d.sCwx === "search") {
            Object.assign(CW.search, { open: false, st: "edit", props: [] });
            return cwPaint();
          }
          if (d.sCwgo === "search") {
            const ta = oneOf(root, "[data-s-cwq]", HTMLTextAreaElement);
            return cwPropose("search", ta ? ta.value : CW.search.text, cwPaint);
          }
          if (d.sCwok === "search") {
            const n = cwConfirm(X, "search");
            if (n)
              K.toast(
                `${n} assessment ${n === 1 ? "criterion is" : "criteria are"} confirmed. The AI now reads the people of this need.`
              );
            return cwPaint();
          }
        });
        root.addEventListener("input", e => {
          const cwq = textField(e, "[data-s-cwq]");
          if (cwq) CW.search.text = cwq.value;
        });
        root.addEventListener("change", e => {
          const t = e.target instanceof HTMLInputElement ? e.target : null,
            a = AV();
          if (!t) return;
          if (t.matches("[data-s-avnow]")) {
            a.now = t.checked;
            avSave();
          } else if (t.matches("[data-s-avsoon]")) {
            a.soon = t.checked;
            avSave();
          } else if (t.matches("[data-s-avdays]")) {
            const v = Math.max(1, Math.min(365, Math.round(+t.value) || 60));
            a.days = v;
            t.value = String(v);
            avSave();
          }
        });
        root.addEventListener(
          "mousedown",
          e => {
            if (B.av && !near(e, "[data-s-avm],[data-s-av]")) {
              B.av = false;
              avPaint();
            }
          },
          true
        );
        root.addEventListener(
          "keydown",
          e => {
            if (e.key === "Escape" && B.av) {
              e.preventDefault();
              e.stopPropagation();
              B.av = false;
              avPaint();
              if (avBtn) avBtn.focus();
            }
          },
          true
        );
        /* mod Enter: the same as a click on the Run search button in view (the sheet first) */
        root.addEventListener("keydown", e => {
          if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || hits(e, "[data-s-ta],[data-s-of],[data-s-pq]")) return;
          const r =
            oneOf(root, ".o01sheet [data-s-run]", HTMLButtonElement) ||
            oneOf(root, ".o01bx [data-s-run]", HTMLButtonElement);
          if (!r) return;
          e.preventDefault();
          e.stopPropagation();
          r.click();
        });
        /* ---- similar-pop: the settings of Find similar (seeds, parts, depth, maximum, cost); every change is saved in ui.search.sim at once ---- */
        if (root.querySelector(".o01sheet.w-similar")) {
          const s = spS(K),
            SW = ".o01sheet.w-similar";
          const costPaint = () => {
            const el = one(root, "[data-sp-cost]");
            if (el && el.isConnected) el.innerHTML = spCostText(K, spS(K));
            /* similar-wire S3: an address the server refused shows under its profile, and the search stays off */
            if (
              SPU.cost.ans &&
              SPU.cost.ans.refused &&
              !qsa(root, "[data-o01sw-why]").some(e => /refused/.test(e.textContent ?? ""))
            )
              return K.redraw();
            const b = oneOf(root, ".o01sheet.w-similar [data-s-run]", HTMLButtonElement);
            if (b && swOff(K)) b.disabled = true;
          };
          const live = () => {
            const d = s.depth,
              q = (/** @type {string} */ x) => one(root, x);
            const r = q("[data-sp-depth]");
            if (r) r.style.setProperty("--p", (((d - 1) / 9) * 100).toFixed(1) + "%");
            const dn = q("[data-sp-dnum]");
            if (dn) dn.innerHTML = `${d}<em> of 10</em>`;
            const ds = q("[data-sp-dsent]");
            if (ds) ds.textContent = spDsent(d);
            const ft = q("[data-sp-foot]");
            if (ft) {
              ft.outerHTML = spFootHTML(K, s);
              K.icons();
            }
            const py = q("[data-sp-pyr]");
            if (py) {
              py.outerHTML = spPyr(d);
            }
            clearTimeout(SPU.ct);
            SPU.ct = setTimeout(() => spCost(K, s, costPaint), 160);
          };
          const setMax = (/** @type {string} */ raw) => {
            const v = Number(String(raw).replace(/[\s,  ]/g, ""));
            SPU.over = false;
            if (Number.isInteger(v) && v >= 1) {
              SPU.over = v > O01RUNMAX;
              s.max = Math.min(O01RUNMAX, v);
            }
            spSave(s);
            K.redraw();
          }; /* the rule of the read box's "Take at most" (renidly-full G2) */
          /** @param {string | null} [sel] */
          const redo = sel => {
            spSave(s);
            K.redraw();
            if (sel) focusIn(sel);
          };
          spCost(K, s, costPaint);
          root.addEventListener(
            "click",
            e => {
              const t = near(
                e,
                "[data-sp-unseed],[data-sp-find],[data-sp-fadd],[data-sp-kept],[data-sp-part],[data-sp-vrm],[data-sp-vadd],[data-sp-offpart],[data-sp-i],[data-sp-minus],[data-sp-plus]"
              );
              if (!t || !t.closest(SW)) {
                if (SPU.pyr && !near(e, "[data-sp-pyr]")) {
                  SPU.pyr = false;
                  K.redraw();
                }
                return;
              }
              e.preventDefault();
              e.stopPropagation();
              const d = t.dataset;
              if (d.spUnseed != null) {
                s.seeds.splice(+d.spUnseed, 1);
                return redo();
              }
              if (t.hasAttribute("data-sp-find")) {
                SPU.find = SPU.find == null ? "" : null;
                return redo(SPU.find != null ? "[data-sp-fq]" : null);
              }
              if (d.spFadd != null || d.spKept != null) {
                const id = d.spFadd != null ? d.spFadd : d.spKept,
                  p = K.P.find(x => x && String(x.id) === id);
                if (!p) return;
                if (s.seeds.length >= SP_SEEDS) return K.toast("Up to 5 profiles");
                if (!s.seeds.some(z => z.t === "p" && z.id === p.id)) s.seeds.push({ t: "p", id: p.id });
                if (d.spFadd != null) SPU.find = null;
                return redo();
              }
              if (d.spPart) {
                SPU.open = SPU.open === d.spPart ? null : d.spPart;
                SPU.adding = null;
                return redo();
              }
              const k = SPU.open,
                e2 = k ? (s.ed[k] = s.ed[k] || { add: [], rm: [] }) : null;
              if (t.hasAttribute("data-sp-vrm") && k && e2) {
                const vEl = t.closest("[data-sp-v]");
                if (!(vEl instanceof HTMLElement)) return;
                const v = vEl.dataset.spV ?? "";
                e2.add = (e2.add || []).filter(x => nw(x) !== nw(v));
                e2.rm = [...(e2.rm || []).filter(x => nw(x) !== nw(v)), v];
                return redo();
              }
              if (t.hasAttribute("data-sp-vadd") && k) {
                SPU.adding = k;
                return redo("[data-sp-vin]");
              }
              if (t.hasAttribute("data-sp-offpart") && k) {
                if (s.off[k]) delete s.off[k];
                else s.off[k] = true;
                return redo();
              }
              if (t.hasAttribute("data-sp-i")) {
                SPU.pyr = !SPU.pyr;
                return K.redraw();
              }
              if (t.hasAttribute("data-sp-minus") || t.hasAttribute("data-sp-plus")) {
                const m = s.max,
                  n2 = t.hasAttribute("data-sp-plus")
                    ? m < SP_STEP
                      ? SP_STEP
                      : m + SP_STEP
                    : m <= SP_STEP
                      ? Math.max(1, m - 1)
                      : m - SP_STEP;
                return setMax(String(Math.min(O01RUNMAX, n2)));
              }
            },
            true
          );
          root.addEventListener("input", e => {
            const t = e.target instanceof HTMLElement ? e.target : null;
            if (!t || !t.closest(SW)) return;
            const inp = t instanceof HTMLInputElement ? t : null;
            if (inp?.matches("[data-s-pq]")) SPU.pq = inp.value;
            else if (inp?.matches("[data-sp-fq]")) {
              SPU.find = inp.value;
              const fl = one(root, "[data-sp-fl]");
              if (fl) {
                fl.innerHTML = spFindHTML(K, s);
                K.icons();
              }
            } else if (inp?.matches("[data-sp-depth]")) {
              const v = Math.max(1, Math.min(10, Math.round(+inp.value) || SP_DEPTH));
              if (v !== s.depth) {
                s.depth = v;
                live();
              }
            }
          });
          root.addEventListener("change", e => {
            const t = e.target instanceof HTMLElement ? e.target : null;
            if (!t || !t.closest(SW)) return;
            const inp = t instanceof HTMLInputElement ? t : null;
            if (inp?.matches("[data-sp-depth]")) {
              spSave(s);
              return;
            }
            if (inp?.matches("[data-sp-max]")) return setMax(inp.value);
            if (inp?.matches("[data-sp-file]")) {
              const fl = inp.files && inp.files[0];
              inp.value = "";
              if (!fl) return;
              if (s.seeds.length >= SP_SEEDS) return K.toast("Up to 5 profiles");
              /** @type {SimSeed} */
              const z = {
                t: "cv",
                name: String(fl.name || "Resume").slice(0, 120),
                size: fl.size || 0,
                st: /^text\//.test(fl.type || "") || /\.(txt|md|text)$/i.test(fl.name || "") ? "reading" : "not",
                f: null
              };
              s.seeds.push(z);
              redo();
              if (z.st !== "reading") return;
              fl.text()
                .then(txt =>
                  fetch("/api/v3/autocomplete", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ text: String(txt || "").slice(0, 6000), identified: [] })
                  })
                )
                .then(r => (r.ok ? r.json() : null))
                .catch(() => null)
                .then((/** @type {BoxAnswer | null} */ j) => {
                  z.f =
                    j && Array.isArray(j.fields)
                      ? j.fields
                          .filter(x => x && typeof x.text === "string" && x.text.trim())
                          .map(x => ({
                            type: String(x.type || ""),
                            field: String(x.field || ""),
                            text: x.text.trim().slice(0, 80)
                          }))
                      : null;
                  z.st = z.f ? "read" : "down";
                  spSave(spS(K) === s ? s : spS(K));
                  if (root.isConnected) K.redraw();
                });
            }
          });
          root.addEventListener(
            "keydown",
            e => {
              const t = e.target instanceof HTMLElement ? e.target : null;
              if (!t || !t.closest(SW)) return;
              const inp = t instanceof HTMLInputElement ? t : null;
              if (inp?.matches("[data-sp-max]") && e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                return inp.blur();
              } /* the field's change (on blur) sets the number: one redraw */
              if (inp?.matches("[data-sp-vin]")) {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  SPU.adding = null;
                  return redo();
                }
                if (e.key !== "Enter") return;
                e.preventDefault();
                e.stopPropagation();
                const k = SPU.open,
                  vs = inp.value
                    .split(k === "years" ? /;/ : /[,;]/)
                    .map(x => x.trim())
                    .filter(Boolean);
                if (!k || !vs.length) {
                  SPU.adding = null;
                  return redo();
                }
                const e2 = (s.ed[k] = s.ed[k] || { add: [], rm: [] });
                vs.forEach(v => {
                  e2.rm = (e2.rm || []).filter(x => nw(x) !== nw(v));
                  if (k === "years") e2.add = [v];
                  else if (!(e2.add || []).some(x => nw(x) === nw(v))) e2.add = [...(e2.add || []), v];
                });
                return redo("[data-sp-vin]");
              }
              if (e.key === "Escape" && SPU.pyr) {
                e.preventDefault();
                e.stopPropagation();
                SPU.pyr = false;
                return K.redraw();
              }
              if (t.matches("[data-sp-offpart]") && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                t.click();
              }
            },
            true
          );
        }
        const b = oneOf(root, "[data-s-bool]", HTMLTextAreaElement);
        if (b)
          b.addEventListener("input", () => {
            M.bool = b.value;
            SR().bool = b.value;
            AppStore.save("ui.search");
            const br = $("[data-s-boolread]");
            if (br) br.innerHTML = boolRead(K);
            K.icons();
          });
        const cur = () => X.groups.find(x => x.id === M.grp) || X.groups[0],
          end = (/** @type {string} */ sel) => {
            const f = one(root, sel);
            if (f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement) {
              f.focus();
              f.setSelectionRange(f.value.length, f.value.length);
            }
          };
        root.addEventListener("input", e => {
          const t = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement ? e.target : null;
          if (!t) return;
          if (t.matches("[data-s-kexpr]")) {
            setExpr(cur(), t.value);
            X.save("groups");
            const kr = $("[data-s-kread]");
            if (kr) kr.innerHTML = boolRead(K, t.value);
            const ks = $("[data-s-kstop]");
            if (ks) ks.innerHTML = stopNote(K, cur());
            K.icons();
          } else if (t.matches("[data-s-ta]")) {
            T.f = M.grp;
            T.q = t.value;
            T.i = 0;
            T.grp = null;
            T.open = true;
            paint();
          } else if (t.matches("[data-s-of]")) {
            const q = nrm(t.value.trim());
            qsa(root, ".o01op[data-v]").forEach(r => {
              const v = r.dataset.v ?? "",
                hit = !q || nrm(v).includes(q);
              r.hidden = !hit;
              const sp = one(r, "span");
              if (sp) sp.innerHTML = mk(K, v, t.value.trim());
            });
          } else if (t.matches("[data-s-ff]")) {
            M.ff = t.value;
            again();
            end("[data-s-ff]");
          }
        });
        let down = false;
        root.addEventListener(
          "pointerdown",
          () => {
            down = true;
          },
          true
        );
        root.addEventListener(
          "pointerup",
          () =>
            setTimeout(() => {
              down = false;
            }),
          true
        );
        root.addEventListener("change", e => {
          const t = e.target instanceof HTMLElement ? e.target : null;
          if (!t) return;
          const inp = t instanceof HTMLInputElement ? t : null;
          /* a file chosen by the paperclip takes the place of the sentence; a text file's words go to the read-need step of the server, another kind is named, not read */
          if (inp?.matches("[data-s-fpick]")) {
            const fl = inp.files && inp.files[0];
            inp.value = "";
            if (!fl) return;
            const kind = (String(fl.name).match(/\.([a-z0-9]{1,5})$/i) || [, "file"])[1].toUpperCase(),
              isText = /^text\//.test(fl.type || "") || /\.(txt|md|text)$/i.test(fl.name || "");
            /**
             * @typedef {{
             *   name: string,
             *   meta: string,
             *   ic: string,
             *   unread: boolean,
             *   text?: string
             * }} ZState
             */
            const /** @type {ZState} */ z = {
                name: String(fl.name || "File").slice(0, 120),
                meta: `${kind} · ${Math.max(1, Math.round((fl.size || 0) / 1024))} KB`,
                ic: "file-text",
                unread: !isText
              };
            M.file = z;
            M.ai = null;
            const show = () => {
              if (M.file === z && root.isConnected) K.state() === "file" ? K.redraw() : K.setState("file");
            };
            if (!isText) return show();
            fl.text().then(
              txt => {
                z.text = String(txt || "").slice(0, 6000);
                if (!z.text.trim()) z.unread = true;
                show();
              },
              () => {
                z.unread = true;
                show();
              }
            );
            return;
          }
          if (t.matches("[data-s-kexpr]")) {
            if (down) root.addEventListener("click", () => setTimeout(again), { once: true });
            else again();
          } /* a click that blurs the box lands first, then the redraw */ else if (t.matches("[data-s-r]")) {
            const g = cur(),
              gmin = g.min ?? NaN,
              gmax = g.max ?? NaN,
              v = qsa(root, "[data-s-r]")
                .flatMap(x => (x instanceof HTMLInputElement ? [x] : []))
                .map(x => (x.value === "" ? null : +x.value)),
              lo = Math.max(gmin, v[0] ?? gmin),
              hi = Math.min(gmax, v[1] ?? gmax);
            setRange(g, v[0] == null && v[1] == null ? null : [Math.min(lo, hi), Math.max(lo, hi)]);
            again();
          }
        });
        root.addEventListener("click", e => {
          const t = near(
            e,
            "[data-s-crm],[data-s-drop],[data-s-preset],[data-s-undo],[data-s-pick],[data-s-unpick],[data-s-cv],[data-s-way],[data-s-close],[data-s-add],[data-s-try],[data-s-src],[data-s-file],[data-s-nofile],[data-s-jd],[data-s-grp],[data-s-sug],[data-s-del],[data-s-pin],[data-s-sec],[data-s-opt],[data-s-rp],[data-s-kop],[data-s-ksug],[data-s-o]"
          );
          if (!t) return;
          const d = t.dataset,
            g = X.groups.find(x => x.id === M.grp);
          if (d.sSec) {
            if (!M.sec.delete(d.sSec)) M.sec.add(d.sSec);
            return again();
          }
          if (d.sOpt && g) {
            g.inc = g.inc.includes(d.sOpt) ? g.inc.filter(v => v !== d.sOpt) : g.one ? [d.sOpt] : [...g.inc, d.sOpt];
            return again();
          }
          if (d.sRp != null) {
            setRange(g, d.sRp ? d.sRp.split("-").map(Number) : null);
            return again();
          }
          if (d.sKop) {
            setExpr(g, (g?.expr ? g.expr.replace(/\s+$/, "") + " " : "") + d.sKop + " ");
            again();
            return end("[data-s-kexpr]");
          }
          if (d.sKsug && g) {
            g.sug = (g.sug || []).filter(v => v !== d.sKsug);
            setExpr(g, (g.expr && g.expr.trim() ? g.expr.trim() + " AND " : "") + d.sKsug);
            return again();
          }
          if (d.sO != null && g) {
            g.oi = +d.sO;
            return again();
          }
          if (d.sWay) return K.setState(d.sWay);
          if (d.sPick || d.sUnpick) {
            const top = byScore(K, X),
              r = SR(),
              ids = r.pick || top.slice(0, 2).map(p => p.id);
            r.pick = d.sPick
              ? ids.length >= 5 || ids.includes(d.sPick)
                ? ids
                : [...ids, d.sPick]
              : ids.filter(x => x !== d.sUnpick);
            AppStore.save("ui.search");
            if (d.sPick && ids.length >= 5) K.toast("Up to 5 profiles");
            return K.redraw();
          }
          if (d.sCrm != null) {
            const sc = +d.sCrm;
            X.crm.forEach((b, i) => {
              if (i === sc) b.on = true;
              else delete b.on;
            });
            X.save("crm");
            return K.redraw();
          }
          if (t.hasAttribute("data-s-drop"))
            return K.toast(
              "Sample: a PDF or Word file is read by the agent of this search once the file reader is connected"
            );
          if (t.hasAttribute("data-s-preset")) {
            const r = SR();
            r.presets = r.presets || [];
            r.presets.push({
              at: new Date().toISOString(),
              need: X.openPlace(),
              groups: X.groups
                .filter(x => x.inc.length || x.exc.length)
                .map(x => ({
                  id: x.id,
                  inc: [...x.inc],
                  exc: [...x.exc],
                  range: x.range || null,
                  expr: x.expr || null
                }))
            });
            AppStore.save("ui.search");
            return K.toast(
              `Kept as preset ${r.presets.length}, with ${r.presets[r.presets.length - 1].groups.length} fields`
            );
          }
          if (t.hasAttribute("data-s-undo"))
            return K.toast(
              `Sample: the need settings are read from the need. Nothing was changed by ${APPBRAND.name} to undo.`
            );
          if (t.hasAttribute("data-s-cv")) {
            const fi = oneOf(root, "[data-sp-file]", HTMLInputElement);
            if (fi) fi.click();
            return;
          } /* similar-pop S1: the resume is chosen on this computer */
          if (t.hasAttribute("data-s-close")) {
            if (t.tagName === "BUTTON" || e.target === t) closeWay(K);
            return;
          }
          if (d.sTry) {
            EX().clear();
            q.value = d.sTry;
            sync();
            return q.focus();
          } /* another sentence: its own left-out pieces */
          if (d.sAdd) {
            q.value = q.value.replace(/[\s,]+$/, "") + (q.value.trim() ? ", " : "") + d.sAdd;
            return sync();
          }
          if (d.sSrc) {
            M.src.has(d.sSrc) ? M.src.delete(d.sSrc) : M.src.add(d.sSrc);
            SR().src = [...M.src];
            AppStore.save("ui.search");
            if (t.closest(".o01man")) return again();
            t.classList.toggle("on");
            if (d.sSrc === "CRM") {
              const ab = $("[data-s-av]");
              if (ab) ab.hidden = !M.src.has("CRM");
              if (!M.src.has("CRM") && B.av) {
                B.av = false;
                const w = $("[data-s-avw]");
                if (w) w.innerHTML = "";
              }
            }
            return;
          }
          if (t.hasAttribute("data-s-file") && X.real) {
            const fi = oneOf(root, "[data-s-fpick]", HTMLInputElement);
            if (fi) fi.click();
            return;
          } /* real mode: the file is chosen on this computer */
          if (t.hasAttribute("data-s-file")) {
            M.file = M.file || FILE;
            return K.state() === "file" ? K.redraw() : K.setState("file");
          }
          if (t.hasAttribute("data-s-nofile")) {
            M.file = null;
            return K.setState("loaded");
          }
          if (d.sJd) {
            M.jd = d.sJd;
            return K.redraw();
          }
          if (d.sGrp) {
            M.grp = d.sGrp;
            tReset();
            return again();
          }
          if (d.sSug && g) {
            g.sug = (g.sug || []).filter(v => v !== d.sSug);
            g.inc.push(d.sSug);
            return again();
          }
          if (d.sDel && g) {
            const k = d.kind;
            if (k === "inc" || k === "exc") g[k] = g[k].filter(v => v !== d.sDel);
            return again();
          }
          if (d.sPin && g) {
            g.pin = g.pin || [];
            g.pin = g.pin.includes(d.sPin) ? g.pin.filter(v => v !== d.sPin) : [...g.pin, d.sPin];
            return again();
          }
        });
      },
      esc(/** @type {App} */ K) {
        if (WAYS.some(w => w[0] === way(K.state()))) {
          closeWay(K);
          return true;
        }
      }
    });
  })();
}
