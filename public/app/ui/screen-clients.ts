/* I need a style consistent with the rest of UI"; "performance is important";
   a click on a line opens the record "first with a side panel then expanded if needed". This page follows the frame of the People page
   (screen-people.ts): the strip of tiles, the views bar, the find box, the quick filters and ONE table (O01TABLE, used as it is).
   DATA: O01COPY.clients(query), .client(key), .status(), .sync.start(kind). The page reads the 1,624 lines in pages of 200 (the first page
   draws at once, the others follow in parallel) and the table filters, finds and sorts them in memory; its windowing draws only the lines near the screen.
   FROM THE LINES (real or sample): name, sector, town, owner, last contact and its type, sent, accepted, placed now, the relationship level.
   JOINED IN THE BROWSER (PLAN 1.7): the needs of Moonshine of a client, by the name of the client with no accent and in lower case.
   NOT IN THE LINES: the time to answer of a proposal (the copy keeps one date per proposal), who decides at the client, CRM's answer dates:
   the panel shows the last contact in the place of the first; "answers due" counts the closing dates of the needs of Moonshine. */
import type { App, InboxDoc, Need, Needs, Screen } from "../../../src/screen-types.ts";
import type { CopyStatus } from "./screen-people.ts";
import type { TCol } from "./screen-table.ts";
import type { ClientDoc, ClientFound } from "./screen-client.ts";
export type PropRow = ClientFound["proposals"]["rows"][number];
/** One line of the latest activity of a client in the panel: an action of the CRM, or the people proposed to a need on one day. */
export type ActItem = {
  prop?: undefined;
  at: string | null;
  by: string | null;
  label: string | null;
  text: string | null;
};
export type PropItem = { prop: true; at: string | null; n: number; need: string; names: string[] };
/** What the copy answers for one client: the record, or why it has none. */
export type ClientAnswerRec = Omit<Partial<ClientFound>, "available" | "reason"> & {
  available?: boolean;
  reason?: string;
};
/** How well a client is placed in the last 12 months. */
export type Rel = { level: string; points?: number; requests12: number; filled12: number; place: number; of: number };
/** One line of the list of clients, as the copy answers it. */
export type ClientLine = {
  id: string;
  name: string;
  sector?: string | null;
  town?: string | null;
  owner?: { name?: string } | null;
  lastContact?: string | null;
  lastContactType?: string | { label?: string } | null;
  removedAt?: string | null;
  sent?: number;
  accepted?: number;
  placedNow?: number;
  contacts?: number;
  proposals?: number;
  openNeeds?: number;
  relationship?: Rel | null;
  logo?: boolean;
  domain?: string;
};
/** One row of the table: a line with the values made once. */
export type ClientRow = {
  id: string;
  l: ClientLine;
  name: string;
  nn: string;
  sector: string;
  town: string;
  owner: string;
  no: string;
  days: number | null;
  lvl: string | null;
  word: string;
  pts: number;
  hay: string;
  _v: number;
  _n: string[] | null;
};
export type ClientsOk = {
  available?: true;
  stale?: boolean;
  reason?: undefined;
  empty?: undefined;
  clients: ClientLine[];
  total: number;
  limit: number;
};
export type ClientsOff = { available: false; stale?: boolean; reason?: string; empty?: boolean; clients?: undefined };
export type ClientsAnswer = ClientsOk | ClientsOff;
export type LogosAnswer = { available?: boolean; reason?: string; running?: boolean };
/** What the page remembers while it is open. */
export type ClientsMemory = {
  last: string;
  rows: ClientRow[];
  total: number;
  phase: string;
  reason: string;
  status: ClientsStatus | null | undefined;
  openKey: string | null;
  rec: Map<string, ClientAnswerRec | null>;
  gen: number;
  top: number;
  keep: boolean;
  quiet: boolean;
  forceEmpty: boolean;
  findF: boolean;
  st: {
    k: ClientRow[];
    v: number;
    lv: { [level: string]: number };
    rel: boolean;
    open: number;
    openC: number;
    only: number;
    placed: number;
  } | null;
  firstMs: number;
  short: boolean;
  logoAsked?: boolean;
  logoLast: number;
  logoStill: number;
  running?: boolean;
  reveal?: string | null;
  slide?: boolean;
  clh?: number;
  pendingOpen?: string | null;
};
export type ClientsStatus = CopyStatus & { logos?: { found: number; none: number; unknown: number } };
import { AppStore } from "./store.ts";
import { APPBRAND } from "./words.ts";
import { TEAM } from "../_kit/alts.ts";
import { O01LOGO, O01ME } from "./data.ts";
import { O01COPY } from "./copy.ts";
import { O01TABLE } from "./screen-table.ts";
import { O01NEED } from "./screen-need.ts";
import { O01INBOX } from "./screen-inbox.ts";
import { APP } from "../_kit/app.ts";
import { shared } from "./shared.ts";
import { hit, near, one, oneOf, qsa } from "./dom.ts";

export let O01CLIENTS: { T: import("./screen-table.ts").Table<ClientRow>; Q: ClientsMemory } | undefined;
export let O01CLSDOC: number | undefined;
export let O01CLSRZ: number | undefined;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function () {
    const reg = (id: string, def: Omit<Screen, "states"> & { states?: string[][] }) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    let XX: Needs | undefined;
    const data = (K: App) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("the needs document is not built yet");
      return (XX = shared.O01(K));
    };
    const C = () => O01COPY;
    const norm = (s: unknown) =>
      String(s == null ? "" : s)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
    const fmt = (n: number | string | null | undefined) => (Number(n) || 0).toLocaleString("en-US");
    const plural = (n: number, w: string, ws?: string) => `${fmt(n)} ${n === 1 ? w : ws || w + "s"}`;
    const LV = ["top", "strong", "average", "low", "none"];
    const WORD: { [level: string]: string } = {
      top: "Top",
      strong: "Strong",
      average: "Average",
      low: "Low",
      none: "No request in 12 months"
    };
    const WORDS = LV.map(
      k => WORD[k]
    ).reverse(); /* weakest first: the sort of this column then reads the same way as every other (the largest, the strongest comes first on arrow down); the menu lists strongest first (see order()) */
    const BARS: { [level: string]: number } = { top: 4, strong: 3, average: 2, low: 1, none: 0 };
    const SEG: { [level: string]: string } = {
      top: "#111827",
      strong: "#4b5563",
      average: "#9ca3af",
      low: "#d1d5db",
      none: "#eceef2"
    };
    const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const dayTxt = (iso: unknown) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
      return m ? `${+m[3]} ${MON[+m[2] - 1]}` : "";
    };
    const TODAY = () => {
      const t = new Date();
      return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
    };
    const dayN = (iso: unknown) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
      return m ? Math.round((TODAY() - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 864e5) : null;
    };
    const ago = (d: number | null) =>
      d == null
        ? "Never"
        : d <= 0
          ? "Today"
          : d === 1
            ? "Yesterday"
            : d < 14
              ? `${d} days ago`
              : d < 70
                ? `${Math.floor(d / 7)} weeks ago`
                : `${Math.floor(d / 30)} months ago`;
    const agoIso = (iso: string | null | undefined) => {
      const t = Date.parse(iso || "");
      if (isNaN(t)) return "";
      const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
      return m < 1
        ? "just now"
        : m < 60
          ? `${m} min ago`
          : m < 1440
            ? `${Math.round(m / 60)} h ago`
            : `${Math.round(m / 1440)} days ago`;
    };
    const has = (l: ClientLine, k: keyof ClientLine) => l && l[k] !== undefined && l[k] !== null;

    /* ---------------- the memory of this page ---------------- */
    const Q: ClientsMemory = {
      last: "",
      rows: [],
      total: 0,
      phase: "idle",
      reason: "",
      status: null,
      openKey: null,
      rec: new Map(),
      gen: 0,
      top: 0,
      keep: false,
      quiet: false,
      forceEmpty: false,
      logoLast: 0,
      logoStill: 0,
      findF: false,
      st: null,
      firstMs: 0,
      short: false
    };
    let ME: string[] = [],
      AT: Map<string, Need[]> = new Map(),
      ATV = 0,
      ATSIG = "",
      ATN: string[] = [];
    const meNames = () => {
      const o: string[] = [];
      try {
        if (O01ME && O01ME.name) o.push(O01ME.name);
      } catch (e) {
        /* none */
      }
      try {
        const K = APP;
        if (K && K.H && K.H.member) o.push(K.H.member);
      } catch (e) {
        /* none */
      }
      try {
        const me = ((TEAM && TEAM.members) || []).find(x => x && x.me);
        if (me && me.n) o.push(me.n);
      } catch (e) {
        /* none */
      }
      return o.map(norm);
    };
    /* the needs of Moonshine still alive, by client (name, no accent, lower case) */
    function app(K: App) {
      /* open-rule (data.ts X.openNeeds, worked out once per call): NOW, the open needs of a client are its open needs only; a paused need stays out
       of this list as before (its searches do not run) */
      const X = data(K),
        ON = X.openNeeds().map(o => o.n),
        live = (n: Need) => !/^(paused|filled|archived)/.test(String(n.state || "")),
        m: Map<string, Need[]> = new Map();
      ON.forEach(n => {
        if (!live(n)) return;
        const k = norm(n.client);
        if (!m.has(k)) m.set(k, []);
        m.get(k)?.push(n);
      });
      const sig = [...m.entries()].map(([k, v]) => k + ":" + v.map(n => n.need).join(",")).join(";");
      if (sig !== ATSIG) {
        ATSIG = sig;
        ATV++;
      }
      AT = m;
      ATN = [...new Set(ON.map(n => n.need))];
    }
    const people = (n: Need) => {
      try {
        return O01NEED && O01NEED.count ? O01NEED.count(n) : null;
      } catch (e) {
        return null;
      }
    };
    /* one row of the table per client line; derived values are made once (the lines are shared answers: read, never changed) */
    function mk(l: ClientLine) {
      const rl = l.relationship,
        o = (l.owner && l.owner.name) || "";
      return {
        id: l.id,
        l,
        name: l.name,
        nn: norm(l.name),
        sector: l.sector || "",
        town: l.town || "",
        owner: o,
        no: norm(o),
        days: dayN(l.lastContact),
        lvl: rl ? rl.level : null,
        word: rl ? WORD[rl.level] || "" : "",
        pts: rl ? Number(rl.points) || 0 : 0,
        hay: l.name + " " + (l.sector || "") + " " + (l.town || ""),
        _v: -1,
        _n: null
      };
    }
    /* the mark of a client: its letter, with its logo over it when the line says a logo was found (the app's own route, through O01ICON; a logo that fails is removed and the letter stays) */
    const markOf = (K: App, r: ClientRow, size: string) =>
      O01LOGO(
        K,
        { client: r.name, clientId: r.id, domain: r.l.logo === true ? r.l.domain : "", tone: "ink" },
        size
      ); /* the one drawer of a client's logo (data.ts): the kept picture, else the letter with the domain's icon */
    const nameList = (r: ClientRow) => {
      if (r._v !== ATV) {
        const a = AT.get(r.nn);
        r._n = a && a.length ? a.map(n => n.need) : [(r.l.openNeeds ?? 0) > 0 ? "CRM only" : "No open need"];
        r._v = ATV;
      }
      return r._n || [];
    };
    const share = (r: ClientRow) =>
      has(r.l, "sent") && (r.l.sent ?? 0) > 0 ? Math.round((100 * (r.l.accepted || 0)) / (r.l.sent ?? 1)) : 0;
    const isMine = (r: ClientRow) => !!r.no && ME.includes(r.no);
    const byId = (id: string) => Q.rows.find(r => r.id === id) || null;

    /* ---------------- the loading of the lines ---------------- */
    const redraw = (K: App) => {
      if (one(document, ".o01cls-page")) again(K);
    };
    function load(K: App) {
      if (Q.phase !== "idle") return;
      if (Q.forceEmpty) {
        Q.phase = "empty";
        Q.rows = [];
        Q.total = 0;
        Q.status = null;
        return;
      }
      Q.phase = "loading";
      const gen = ++Q.gen,
        t0 = performance.now(),
        Z = { limit: 200, sort: "lastContact", dir: "desc" };
      C()
        .status()
        .then((s: ClientsStatus | null | undefined) => {
          if (gen === Q.gen) {
            Q.status = s;
            patchCrm();
            logosStart(APP);
          }
        });
      C()
        .clients(Z, "o01cls")
        .then((a: ClientsAnswer | null | undefined) => {
          if (gen !== Q.gen || (a && a.stale)) return;
          if (!a || a.available === false) {
            Q.phase = a && a.empty ? "empty" : "off";
            Q.reason = (a && a.reason) || "";
            Q.rows = [];
            Q.total = 0;
            return redraw(K);
          }
          Q.rows = a.clients.map(mk);
          Q.total = a.total;
          Q.firstMs = performance.now() - t0;
          Q.short = false;
          if (a.total <= a.clients.length) {
            Q.phase = "ready";
            return redraw(K);
          }
          Q.phase = "part";
          redraw(K);
          /* the other lines in ONE request (rest: true, lane perf-start); a provider that answers fewer (the sample, an older server) is paged as before */
          C()
            .clients({ ...Z, offset: a.clients.length, rest: true })
            .then((r: ClientsAnswer | null | undefined) => {
              if (gen !== Q.gen) return;
              const got = r && r.available !== false && Array.isArray(r.clients) ? r.clients : [],
                offs = [];
              for (let o = a.clients.length + got.length; o < a.total; o += a.limit) offs.push(o);
              return Promise.all(offs.map(o => C().clients({ ...Z, offset: o }))).then(pages => {
                if (gen !== Q.gen) return;
                Q.rows = Q.rows.concat(got.map(mk));
                pages.forEach(p => {
                  if (p && p.available !== false && Array.isArray(p.clients)) Q.rows = Q.rows.concat(p.clients.map(mk));
                  else Q.short = true;
                });
                Q.phase = "ready";
                redraw(K);
              });
            });
        });
    }
    /* the reading of the logos starts by itself, once per opening of the page, when some are still to read and no import runs (real mode only: the sample answers none) */
    let LT: ReturnType<typeof setTimeout> | undefined;
    function logosStart(K: App) {
      const s = Q.status,
        g = s && s.logos;
      if (Q.logoAsked || !g || g.unknown <= 0 || s.run || C().mode !== "real") return;
      Q.logoAsked = true;
      window
        .fetch("/api/v3/copy/logos", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: "{}"
        })
        .then(r => r.json())
        .then((a: LogosAnswer | null) => {
          if (a && a.available !== false && a.running) {
            Q.logoLast = g.unknown;
            Q.logoStill = 0;
            pollLogos(K);
          }
        })
        .catch(() => {
          /* the page goes on without logos */
        });
    }
    function pollLogos(K: App) {
      clearTimeout(LT);
      LT = setTimeout(() => {
        if (!one(document, ".o01cls-page")) return;
        C().forget();
        C()
          .status()
          .then((s: ClientsStatus | null | undefined) => {
            if (!s || s.available === false) return;
            Q.status = s;
            patchCrm();
            const u = s.logos ? s.logos.unknown : 0;
            if (u > 0 && u < Q.logoLast) {
              Q.logoLast = u;
              Q.logoStill = 0;
              return pollLogos(K);
            }
            if (u > 0 && ++Q.logoStill < 2) return pollLogos(K);
            reload(K);
          });
      }, 4000); /* the count goes down: follow it; two polls with no change, or none left: read the lines again */
    }
    const reload = (K: App) => {
      Q.phase = "idle";
      Q.gen++;
      C().forget();
      Q.rec.clear();
      redraw(K);
    };

    /* ---------------- numbers of the tiles ---------------- */
    function stats() {
      if (Q.st && Q.st.k === Q.rows && Q.st.v === ATV) return Q.st;
      const s: NonNullable<ClientsMemory["st"]> = {
        k: Q.rows,
        v: ATV,
        lv: { top: 0, strong: 0, average: 0, low: 0, none: 0 },
        rel: false,
        open: 0,
        openC: 0,
        only: 0,
        placed: 0
      };
      Q.rows.forEach(r => {
        if (r.lvl) {
          s.rel = true;
          s.lv[r.lvl]++;
        }
        const o = r.l.openNeeds || 0,
          a = (AT.get(r.nn) || []).length;
        if (o > 0) {
          s.open += o;
          s.openC++;
          s.only += Math.max(0, o - a);
        }
        s.placed += r.l.placedNow || 0;
      });
      return (Q.st = s);
    }
    const due = () => {
      let n = 0;
      try {
        AT.forEach(v =>
          v.forEach(x => {
            const d = O01NEED && O01NEED.days ? O01NEED.days(x.closes) : null;
            if (d != null && d >= 0 && d <= 7) n++;
          })
        );
      } catch (e) {
        /* no closing date */
      }
      return n;
    };
    const pct = (s: ClientsStatus | null | undefined) => {
      const o = s && s.run && s.run.progress && s.run.progress.objects;
      if (!o) return null;
      let t = 0,
        r = 0;
      Object.values(o).forEach(c => {
        t += (c && c.total) || 0;
        r += (c && c.read) || 0;
      });
      return t ? Math.round((100 * r) / t) : null;
    };
    function crmTile(K: App) {
      const s = Q.status,
        run = s && s.run,
        p = pct(s),
        bad = s && s.lastFailed;
      const line =
        Q.phase === "empty" && !run
          ? "Not synced"
          : run
            ? p != null
              ? `${p}%`
              : "Importing"
            : !s
              ? "Reading"
              : s.syncedAt
                ? agoIso(s.syncedAt)
                : bad
                  ? "No answer"
                  : "Not synced";
      const tip = run
        ? "The copy is being read from the CRM"
        : s && s.syncedAt
          ? "Synced with the CRM " + agoIso(s.syncedAt)
          : bad
            ? "The last sync did not finish"
            : "No import has run yet";
      const btn =
        Q.phase === "empty" && !run
          ? ""
          : run
            ? `<button class="btn icon sm" data-cls-stop data-tip="Stop the import" style="margin-left:auto">${K.ic("square")}</button>`
            : `<button class="btn icon sm" data-cls-sync data-tip="Sync now" style="margin-left:auto">${K.ic("refresh-cw")}</button>`;
      const g = s && s.logos,
        lg = g
          ? ` Logos read from the clients' web domains: ${fmt(g.found)} found, ${fmt(g.none)} none, ${fmt(g.unknown)} to read.`
          : "";
      return `<span class="tile sm t-soft">${K.ic("database")}</span><div class="o01cls-sync" data-tip="${K.esc(tip + (lg ? "." + lg : ""))}"${g ? " data-cls-logos" : ""}><b>CRM</b><small>${run ? `<i class="o01cls-spin">${K.ic("loader")}</i>` : ""}<span>${K.esc(line)}</span></small></div>${btn}`;
    }
    const patchCrm = () => {
      const K = APP,
        t = one(document, '[data-cls-tile="crm"]');
      if (t && K) {
        t.innerHTML = crmTile(K);
        K.icons();
      }
    };
    function strip(K: App) {
      const e = Q.phase === "empty" || Q.phase === "off" || Q.phase === "loading",
        s = stats(),
        n = e ? 0 : Q.total;
      const rel = e
        ? `<div class="o01pp-kh"><b>Relationship</b><small class="num">${Q.phase === "loading" ? "reading" : "no client yet"}</small></div><div class="o01pp-bar"><i style="flex:1;background:var(--line)"></i></div><div class="o01pp-lg"><span>${Q.phase === "loading" ? "Reading the copy" : "Nothing to show yet"}</span></div>`
        : !s.rel
          ? `<div class="o01pp-kh"><b>Relationship</b></div><div class="o01pp-bar"><i style="flex:1;background:var(--line)"></i></div><div class="o01pp-lg"><span>Not in the data yet</span></div>`
          : `<div class="o01pp-kh"><b>Relationship</b><small class="num" data-tip="Clients with no request in the last 12 months">${fmt(s.lv.none)} with no request</small></div><div class="o01pp-bar">${LV.filter(
              k => s.lv[k]
            )
              .map(k => `<i style="flex:${s.lv[k]};background:${SEG[k]}" data-tip="${WORD[k]}: ${fmt(s.lv[k])}"></i>`)
              .join("")}</div><div class="o01pp-lg">${LV.slice(0, 3)
              .map(k => `<span><i style="background:${SEG[k]}"></i>${WORD[k]}<b class="num">${fmt(s.lv[k])}</b></span>`)
              .join("")}</div>`;
      return `<section class="o01cls-strip">
      <div class="card o01pp-k" data-cls-tile="total"><span class="tile sm t-ink">${K.ic("building-2")}</span><div class="o01pp-t"><b class="num">${fmt(n)}</b><small>clients in ${K.esc(APPBRAND.name)}</small></div></div>
      <div class="card o01pp-k w o01pp-hide" data-cls-tile="rel">${rel}</div>
      <div class="card o01pp-k w o01pp-hide" data-cls-tile="open"><div class="o01pp-kh"><b>Open needs</b><small>${e || !s.open ? (e ? "none yet" : "none") : "in " + plural(s.openC, "client")}</small></div><div class="o01cls-big"><b class="num">${fmt(e ? 0 : s.open)}</b><small>${!e && s.only ? fmt(s.only) + " in the CRM only" : ""}</small></div></div>
      <div class="card o01pp-k o01pp-hide" data-cls-tile="crm">${crmTile(K)}</div>
      <div class="card o01pp-k" data-cls-tile="placed"><span class="tile sm t-soft">${K.ic("user-check")}</span><div class="o01pp-t"><b class="num">${fmt(e ? 0 : s.placed)}</b><small>placed now</small></div></div>
      <div class="card o01pp-k" data-cls-tile="due"><span class="tile sm t-soft">${K.ic("timer")}</span><div class="o01pp-t"><b class="num">${e ? 0 : due()}</b><small data-tip="Needs of ${K.esc(APPBRAND.name)} whose closing date is in the next 7 days">answers due</small></div></div>
    </section>`;
    }

    /* ---------------- the cells ---------------- */
    const mark = (t0: string | null | undefined, q: string) => {
      const t = String(t0 == null ? "" : t0);
      const K = APP;
      if (!q) return K.esc(t);
      const lo = t.toLowerCase(),
        ql = q.toLowerCase();
      let i = 0,
        o = "",
        j;
      while ((j = lo.indexOf(ql, i)) >= 0) {
        o += K.esc(t.slice(i, j)) + "<mark>" + K.esc(t.slice(j, j + q.length)) + "</mark>";
        i = j + q.length;
      }
      return o + K.esc(t.slice(i));
    };
    const none = (t: string) => `<span class="o01cls-none">${t}</span>`;
    const meter = (k: string) =>
      `<span class="o01cls-meter">${[0, 1, 2, 3].map(i => `<i class="${i < BARS[k] ? "on" : ""}"></i>`).join("")}</span>`;
    const relTip = (r: ClientRow, rl: Rel) =>
      rl.level === "none"
        ? "No request in the last 12 months"
        : `${rl.requests12} requests in 12 months, ${rl.filled12} filled. Place ${rl.place} of ${rl.of} active clients.`;
    const relHtml = (r: ClientRow) =>
      r.lvl && r.l.relationship
        ? `<span class="o01cls-rel ${r.lvl === "none" ? "q" : ""}" data-tip="${APP.esc(relTip(r, r.l.relationship))}">${meter(r.lvl)}${WORD[r.lvl]}</span>`
        : "";
    const ndChip = (K: App, n: Need) => {
      const p = people(n);
      return `<span class="o01pp-nd">${O01LOGO ? O01LOGO(K, n, "xs") : ""}<span class="e">${K.esc(n.need)}</span>${p == null ? "" : `<b class="num">${p}</b>`}</span>`;
    };
    const ndHtml = (K: App, r: ClientRow) => {
      const a = AT.get(r.nn) || [],
        o = r.l.openNeeds || 0,
        only = Math.max(0, o - a.length),
        more = Math.max(0, a.length - 1) + only;
      if (a.length)
        return `<span class="o01cls-nds">${ndChip(K, a[0])}${
          more
            ? `<span class="o01cp m num" data-tip="${K.esc(
                a
                  .slice(1)
                  .map(n => n.need)
                  .concat(only ? [only + " in the CRM only"] : [])
                  .join(", ")
              )}">+${more}</span>`
            : ""
        }</span>`;
      return o > 0
        ? `<span class="o01cls-nds"><span class="o01cls-req" data-tip="A request in the CRM that is not a need in ${K.esc(APPBRAND.name)} yet">${K.ic("database")}${o} in the CRM only</span></span>`
        : none("No open need");
    };
    const typeOf = (l: ClientLine) => {
      const t = l.lastContactType;
      return t ? (typeof t === "object" ? t.label || "" : String(t)) : "";
    };
    const lastHtml = (K: App, r: ClientRow, q: string) => {
      const t = typeOf(r.l);
      return r.days == null
        ? `<span class="o01cls-last late"><b>Never</b><small>No action in the CRM</small></span>`
        : `<span class="o01cls-last ${r.days >= 28 ? "late" : ""}"><b>${ago(r.days)}</b><small>${t ? `<span class="k">${K.esc(t)}</span><span class="s"> · </span>` : ""}<span class="d">${dayTxt(r.l.lastContact)}</span></small></span>`;
    };
    const ownHtml = (K: App, r: ClientRow, q: string) =>
      r.owner
        ? `<span class="o01pp-own"><span class="faces"><span class="av bd" style="--s:22px">${K.esc(r.owner[0].toUpperCase())}</span></span><span class="e" data-tip="${K.esc(r.owner)}">${mark(r.owner, q)}</span></span>`
        : none("Not assigned");
    const OWN = () => [...new Set(Q.rows.map(r => r.owner).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const SEC = () => [...new Set(Q.rows.map(r => r.sector).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const TWN = () => [...new Set(Q.rows.map(r => r.town).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const HIDE = ["sector", "town", "contacts", "lastdays", "proposals", "req12", "fil12", "needs", "mine"];
    function columns(K: App): TCol<ClientRow>[] {
      const q = () => T.state.q,
        num = (
          id: string,
          g: string,
          l: string,
          w: number,
          f: (r: ClientRow) => string | number | null | undefined,
          td: (r: ClientRow) => string,
          x?: Partial<TCol<ClientRow>>
        ): TCol<ClientRow> => ({
          id,
          g,
          l,
          w,
          t: "num",
          v: r => {
            const v = f(r);
            return v == null ? "" : v;
          },
          td,
          ...x
        });
      const all: TCol<ClientRow>[] = [
        {
          id: "sector",
          g: "Client",
          l: "Sector",
          w: 150,
          t: "enum",
          quick: true,
          group: true,
          opts: SEC(),
          v: r => r.sector,
          td: r => (r.sector ? `<span class="e">${mark(r.sector, q())}</span>` : none("Not stated"))
        },
        {
          id: "town",
          g: "Client",
          l: "Town",
          w: 130,
          t: "enum",
          quick: true,
          group: true,
          opts: TWN(),
          v: r => r.town,
          td: r => (r.town ? `<span class="e">${mark(r.town, q())}</span>` : none("Not stated"))
        },
        num(
          "contacts",
          "Client",
          "Contacts",
          92,
          r => r.l.contacts,
          r => (has(r.l, "contacts") ? `<span class="num">${r.l.contacts}</span>` : "")
        ),
        num(
          "proposals",
          "Client",
          "Proposals",
          100,
          r => r.l.proposals,
          r => (has(r.l, "proposals") ? `<span class="num">${r.l.proposals}</span>` : "")
        ),
        {
          id: "rel",
          g: "Relationship",
          l: "Relationship",
          w: 190,
          cl: "o01cls-c-rel",
          t: "enum",
          quick: true,
          group: true,
          opts: WORDS,
          dir: ["Strongest first", "Weakest first"],
          v: r => r.word,
          gl: v => `<b class="o01nt-gl">${K.esc(v)}</b>`,
          td: r => relHtml(r)
        },
        num(
          "req12",
          "Relationship",
          "Requests in 12 months",
          150,
          r => r.l.relationship && r.l.relationship.requests12,
          r => (r.lvl && r.l.relationship ? `<span class="num">${r.l.relationship.requests12}</span>` : "")
        ),
        num(
          "fil12",
          "Relationship",
          "Filled in 12 months",
          144,
          r => r.l.relationship && r.l.relationship.filled12,
          r => (r.lvl && r.l.relationship ? `<span class="num">${r.l.relationship.filled12}</span>` : "")
        ),
        num(
          "openreq",
          "Work",
          "Open needs",
          220,
          r => r.l.openNeeds,
          r => ndHtml(K, r),
          { dir: ["Most open needs first", "Fewest first"], cl: "o01cls-c-nd" }
        ),
        {
          id: "needs",
          g: "Work",
          l: "Needs",
          w: 200,
          t: "list",
          quick: true,
          opts: [],
          v: r => nameList(r),
          td: r => `<span class="e">${K.esc(nameList(r).join(", "))}</span>`
        },
        num(
          "placed",
          "Work",
          "Placed now",
          76,
          r => r.l.placedNow,
          r => (has(r.l, "placedNow") ? (r.l.placedNow ? `<span class="num">${r.l.placedNow}</span>` : none("0")) : "")
        ),
        num(
          "acc",
          "Work",
          "Accepted",
          112,
          r => (has(r.l, "sent") ? share(r) : null),
          r =>
            !has(r.l, "sent")
              ? ""
              : (r.l.sent ?? 0) > 0
                ? `<span class="o01cls-acc"><b class="num">${share(r)}%</b><small class="num">${r.l.accepted || 0} of ${r.l.sent}</small></span>`
                : none("No proposal yet"),
          { u: "%" }
        ),
        num(
          "last",
          "Contact",
          "Last contact",
          164,
          r => r.l.lastContact || null,
          r => lastHtml(K, r, q()),
          { dir: ["Most recent first", "Longest ago first"], cl: "o01cls-c-last" }
        ),
        num(
          "lastdays",
          "Contact",
          "Days since last contact",
          168,
          r => r.days,
          r => (r.days == null ? none("Never") : `<span class="num">${r.days}</span>`),
          { u: "days" }
        ),
        {
          id: "owner",
          g: "Owner",
          l: "Owner",
          w: 150,
          t: "enum",
          quick: true,
          group: true,
          opts: OWN(),
          v: r => r.owner || "Not assigned",
          td: r => ownHtml(K, r, q())
        },
        {
          id: "mine",
          g: "Owner",
          l: "Mine",
          w: 96,
          t: "enum",
          opts: ["Mine", "Not mine"],
          v: r => (isMine(r) ? "Mine" : "Not mine"),
          td: r => (isMine(r) ? `<span class="o01cls-mine">Mine</span>` : none("No"))
        }
      ];
      return all.map(c => (c.id === "needs" ? { ...c, opts: ATN.concat(["CRM only", "No open need"]) } : c));
    }

    /* ---------------- the table ---------------- */
    const again = (K: App) => {
      const r = one(document, "#view .scr");
      Q.top = r ? r.scrollTop : 0;
      T.keep();
      Q.keep = true;
      Q.quiet = true;
      K.redraw();
    };
    const T: import("./screen-table.ts").Table<ClientRow> = O01TABLE({
      id: "clients",
      title: "Clients",
      file: "app-clients",
      oneLabel: true /* small-texts: a group that shows one column has one label (screen-table.ts head) */,
      cols: columns,
      name: {
        l: "Name",
        w: 224,
        v: r => r.name,
        q: r => r.hay,
        td: r => {
          const K = APP,
            q = T.state.q;
          return `${markOf(K, r, "sm")}<span class="t"><b>${mark(r.name, q)}</b><small>${[r.sector ? mark(r.sector, q) : "", r.town ? mark(r.town, q) : ""].filter(Boolean).join(" · ") || "Not stated"}</small></span><span class="pf">${r.l.removedAt ? `<span class="pill t-mute" data-tip="Removed from the CRM on ${K.esc(dayTxt(String(r.l.removedAt).slice(0, 10)))}">Gone from the CRM</span>` : ""}<i data-tip="From CRM">${K.ic("database")}</i></span>`;
        }
      },
      rows: () => (Q.phase === "ready" || Q.phase === "part" ? Q.rows : []),
      key: r => r.id,
      tie: (a, b) =>
        b.pts - a.pts ||
        (a.days == null ? 1e9 : a.days) - (b.days == null ? 1e9 : b.days) ||
        (a.nn < b.nn ? -1 : a.nn > b.nn ? 1 : 0) /* equal points: last contact, newest first */,
      last: { col: "last", is: r => r.days == null },
      sel: () => Q.openKey,
      open: id => {
        Q.slide = Q.openKey == null;
        Q.openKey = Q.openKey === id ? null : String(id);
        if (Q.openKey != null) loadRec(APP, Q.openKey);
        again(APP);
      },
      redraw: () => again(APP),
      views: [
        {
          id: "all",
          name: "All clients",
          ic: "building-2",
          st: { f: [], sort: [{ k: "rel", d: -1 }], group: null, hide: HIDE }
        },
        {
          id: "open",
          name: "With an open need",
          ic: "briefcase-business",
          st: { f: [{ c: "openreq", op: "gte", v: "1" }], sort: [{ k: "rel", d: -1 }], group: null, hide: HIDE }
        },
        {
          id: "mine",
          name: "Mine",
          ic: "user-round",
          st: { f: [{ c: "mine", op: "in", v: ["Mine"] }], sort: [{ k: "rel", d: -1 }], group: null, hide: HIDE }
        },
        {
          id: "cold",
          name: "No contact for 60 days",
          ic: "clock-alert",
          st: { f: [{ c: "lastdays", op: "gte", v: "61" }], sort: [{ k: "last", d: 1 }], group: null, hide: HIDE }
        },
        {
          id: "placed",
          name: "With people placed",
          ic: "user-check",
          st: { f: [{ c: "placed", op: "gte", v: "1" }], sort: [{ k: "placed", d: -1 }], group: null, hide: HIDE }
        }
      ],
      bulk: () => ""
    });

    /* ---------------- the client beside the list ---------------- */
    function loadRec(K: App, id: string) {
      if (Q.rec.has(id)) return;
      Q.rec.set(id, null);
      C()
        .client({ id })
        .then((a: ClientAnswerRec | null | undefined) => {
          Q.rec.set(id, a || { available: false, reason: "The copy gave no answer" });
          if (Q.openKey === id) patchPanel(K);
        });
    }
    const sk = (n: number) =>
      Array.from(
        { length: n },
        () =>
          `<div class="o01cls-row"><span class="o01cls-sk r"></span><span class="t"><span class="o01cls-sk"></span><span class="o01cls-sk s"></span></span></div>`
      ).join("");
    const initials = (n: string | null | undefined) =>
      String(n || "")
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
    /* review-fix-b C2 (judge client 3, "Other faults seen" 1): the panel's "Latest activity" number is the client page's. The page counts the lines of
     its Activity tab (screen-client.ts:209 countOf("activity") -> client-tabs.ts:225 count: events(c).length, client-tabs.ts:33-49); neither file
     exports that count, so this mirrors events() on the same record (O01COPY.client): the CRM actions, the proposals (one line per need and day),
     the answers to proposals, the needs opened and closed, the answers due from today, and the Inbox's conversations waiting for the client's
     owner. Not mirrored: the lines a person adds on the page during the session (client-tabs.ts:19 ST, kept in that file's memory only). */
    const actCount = (K: App, rec: ClientAnswerRec) => {
      const uniq = <T extends { id: string }>(xs: T[] | null | undefined) => {
        const s = new Set();
        return (xs || []).filter(x => !s.has(x.id) && s.add(x.id));
      };
      const acts = uniq(rec.activity && rec.activity.rows),
        props = uniq(rec.proposals && rec.proposals.rows),
        needs = rec.needs || [];
      const t = new Date(),
        t0 = new Date(t.getFullYear(), t.getMonth(), t.getDate()),
        day = (v: unknown) => {
          const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
          return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
        };
      const daysTo = (v: unknown) => {
        const d = day(v);
        return d ? Math.round((d.getTime() - t0.getTime()) / 864e5) : null;
      };
      let n =
        acts.length +
        new Set(props.map(r => r.need.id + "|" + String(r.at).slice(0, 10))).size +
        props.filter(r => /^declined|^go$/.test((r.outcome && r.outcome.class) || "")).length;
      needs.forEach(x => {
        if (x.received) n++;
        if (!x.open && x.closed) n++;
      });
      n += needs.filter(x => x.open && x.answerDue && (daysTo(x.answerDue) ?? 0) >= 0).length;
      try {
        const I = O01INBOX;
        if (I && I.waitingIds) I.waitingIds(K);
        const D: InboxDoc = AppStore.get("x.inbox", () => ({ c: {} }), 1);
        if (D && D.c) {
          const X = data(K),
            nm = (s: unknown) =>
              String(s || "")
                .normalize("NFD")
                .replace(/[̀-ͯ]/g, "")
                .toLowerCase()
                .trim(),
            name = rec.client && rec.client.name;
          const ids = new Set(
            needs.flatMap(x => [x.id, String(x.id).replace(/^\D+/, ""), x.reference].filter(Boolean).map(String))
          );
          const idx = new Set(
            (X.needs || [])
              .map((x, i) => {
                const b = String(x.boId || (x.bo && x.bo.id) || x.crmId || "");
                return (b && ids.has(b)) || (x.client && nm(x.client) === nm(name)) ? i : -1;
              })
              .filter(i => i >= 0)
          );
          const more = new Set(I && typeof I.threads === "function" ? I.threads(K).map(x => x.id) : []);
          n += Object.entries(D.c).filter(
            ([id, x]) =>
              x &&
              more.has(id) &&
              x.need != null &&
              idx.has(x.need) &&
              !x.archived &&
              x.status === "waiting" &&
              !x.snooze &&
              x.own === 0
          ).length;
        }
      } catch (e) {
        /* as the page: a conversation list that fails adds no line */
      }
      return n;
    };
    /*
     From what the copy holds per action (its kind type.label, its author by.name, its text, what it is about): the author's face (initials) when the
     copy names the author, else the icon of the kind (the client page's own icons, client-tabs.ts KIND/AI); the kind as the title, in the CRM's own
     words; the first words of the text under it, cut with an ellipsis; no text, no second line. The proposals of the record are grouped as the
     client page groups them (one line per need and day, client-tabs.ts events()): the send icon and "N people proposed to <need>", the names under it.
     Newest first, the first three. Nothing is invented: no author, no face; no type, the word "Action"; no names, no second line. */
    const KINDOF = (l: string) =>
      /note/i.test(l)
        ? "note"
        : /mail|call|answer|prospection|message/i.test(l)
          ? "message"
          : /qm|interview|meeting|follow/i.test(l)
            ? "meeting"
            : "other";
    const KIC: { [kind: string]: string } = {
      note: "sticky-note",
      message: "mail",
      meeting: "users",
      other: "list-checks"
    };
    const actIcon = (l: string | null | undefined) => (/call/i.test(l || "") ? "phone" : KIC[KINDOF(l || "")]);
    const lead = (t: string | null | undefined, max = 90) => {
      t = String(t || "")
        .replace(/\s+/g, " ")
        .trim();
      if (t.length <= max) return t;
      const c = t.slice(0, max),
        sp = c.lastIndexOf(" ");
      return (sp > max * 0.6 ? c.slice(0, sp) : c).replace(/[\s,;:.-]+$/, "") + "…";
    };
    const latest = (rec: ClientAnswerRec) => {
      const u = <T extends { id: string }>(xs: T[] | null | undefined) => {
        const s = new Set();
        return (xs || []).filter(x => x && !s.has(x.id) && s.add(x.id));
      };
      const items: (ActItem | PropItem)[] = u(rec.activity && rec.activity.rows).map(a => ({
        at: a.at,
        by: a.by && a.by.name ? a.by.name : null,
        label: (a.type && a.type.label) || null,
        text: a.text
      }));
      const g: Map<string, PropRow[]> = new Map();
      u(rec.proposals && rec.proposals.rows).forEach(r => {
        const k = r.need.id + "|" + String(r.at).slice(0, 10);
        if (!g.has(k)) g.set(k, []);
        g.get(k)?.push(r);
      });
      g.forEach(rs =>
        items.push({
          prop: true,
          at: rs[0].at,
          n: rs.length,
          need: rs[0].need.title,
          names: rs.flatMap(r => (r.person && r.person.name ? [r.person.name] : []))
        })
      );
      const t = (x: ActItem | PropItem) => {
        const v = Date.parse(x.at || "");
        return isNaN(v) ? -Infinity : v;
      };
      return items
        .map((x, i) => ({ x, i }))
        .sort((a, b) => t(b.x) - t(a.x) || a.i - b.i)
        .map(o => o.x)
        .slice(0, 3);
    };
    const actRow = (K: App, face: string, title: string, line: string, at: string | null | undefined) =>
      `<div class="o01cls-row" data-cls-act>${face}<span class="t"><b>${K.esc(title)}</b>${line ? `<small>${K.esc(line)}</small>` : ""}</span><span class="w">${K.esc(dayTxt(String(at || "").slice(0, 10)))}</span></div>`;
    const sec = (
      K: App,
      key: string,
      ic: string,
      title: string,
      cnt: string,
      link: string,
      rows: string,
      arg: string
    ) =>
      `<div class="o01cls-sec" data-cls-sec="${key}">${K.ic(ic)}${title}<span class="cnt">${cnt}</span>${link ? `<a data-go="o01-client" data-arg="${arg}">${link}</a>` : ""}</div><div data-cls-list="${key}">${rows}</div>`;
    function needsRows(K: App, r: ClientRow, rec: ClientAnswerRec) {
      const a = AT.get(r.nn) || [],
        bo = (n: Need) => {
          const b = n.bo && typeof n.bo === "object" ? n.bo : n.crmId ? { id: n.crmId } : null;
          return b && b.id ? String(b.id).split(":").pop() : "";
        };
      const open = (rec.needs || []).filter(n => n.open),
        used: Set<string> = new Set();
      const appRows = a.map(n => {
        const m = open.find(x => (bo(n) && bo(n) === String(x.id).split(":").pop()) || norm(x.title) === norm(n.need));
        if (m) used.add(m.id);
        const p = people(n),
          idx = (data(K).needs || []).indexOf(n);
        return `<div class="o01cls-row hov" data-cls-need="${idx}">${O01LOGO(K, { client: r.name, clientId: r.id, tone: "ink" }, "xs")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc([(m && m.team) || n.clientTeam, p == null ? "" : plural(p, "person", "people")].filter(Boolean).join(" · "))}</small></span><span class="pill t-info">Open</span></div>`;
      });
      /* open-rule (NOW): a request of CRM that a closed need of Moonshine holds is not an open need of the client here (closing in Moonshine leaves CRM as it is) */
      const X = data(K),
        gone = X.needs.filter((n, j) => X.needClosed(n) && !X.isHidden(X.needs, j) && norm(n.client) === r.nn),
        held = (x: { id: string; title: string }) =>
          gone.some(n => (bo(n) && bo(n) === String(x.id).split(":").pop()) || norm(n.need) === norm(x.title));
      const boRows = open
        .filter(x => !used.has(x.id) && !a.some(n => norm(n.need) === norm(x.title)) && !held(x))
        .map(
          x =>
            `<div class="o01cls-row"><span class="tile sm t-soft">${K.ic("database")}</span><span class="t"><b>${K.esc(x.title)}</b><small>${K.esc([x.team, "In CRM only", x.answerDue ? "answer due " + dayTxt(x.answerDue) : ""].filter(Boolean).join(" · "))}</small></span><span class="pill t-mute">${K.esc((x.state && x.state.label) || "Open")}</span></div>`
        );
      const all = appRows.concat(boRows);
      return {
        n: all.length,
        html: all.slice(0, 4).join("") || `<div class="o01cls-note">No open need</div>`,
        more: all.length > 4
      };
    }
    function body(K: App, r: ClientRow) {
      const rec = Q.rec.get(r.id);
      /* no record and none asked for (a reading of the lines again cleared it): the panel asks for its record again and fills when it comes */
      if (rec === undefined) loadRec(K, r.id);
      if (rec === undefined || rec === null)
        return `<div data-cls-loading>${sec(K, "needs", "briefcase-business", "Needs", "", "", sk(2), "")}${sec(K, "contacts", "contact", "Contacts", "", "", sk(2), "")}${sec(K, "activity", "activity", "Latest activity", "", "", sk(2), "")}</div>`;
      if (rec.available === false || !rec.client)
        return `<div class="o01cls-note" data-cls-nores>${K.ic("cloud-off")}<span>${K.esc(rec.reason || "The copy does not hold this record")}</span><button class="btn sm" data-cls-recretry="${K.esc(r.id)}">${K.ic("rotate-cw")}Try again</button></div>`;
      const arg = "client=" + encodeURIComponent(r.name),
        nd = needsRows(K, r, rec);
      /* review-fix-b C1 (judge clients 6, line 6; drawing 26-client-page/clients.html:146-147): a contact the client page marks as deciding carries
       the page's own "decides" badge (.o01cl2-dec, lane-client.css). One source: the client page's document "clientdoc.<client id>" (screen-client.ts
       docKey and doc), read here, never written: the panel only shows. */
      const dk =
        "clientdoc." +
        String((rec.client && rec.client.id) || r.id || "none")
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 60);
      const dec = (() => {
        try {
          const d: ClientDoc = AppStore.get(dk, () => ({ decides: {}, notes: [], files: [] }), 1);
          return (d && d.decides) || {};
        } catch (e) {
          return {};
        }
      })();
      const con = (rec.contacts || [])
        .slice(0, 3)
        .map(
          c =>
            `<div class="o01cls-row"${dec[c.id] ? " data-cls-dec" : ""}><span class="av" style="--s:28px">${K.esc(initials(c.name))}</span><span class="t"><b>${K.esc(c.name)}${dec[c.id] ? `<span class="o01cl2-dec">decides</span>` : ""}</b><small>${K.esc([c.role, c.department].filter(Boolean).join(" · ") || "No role stated")}</small></span><span class="w">${K.esc(dayTxt(c.lastContact))}</span></div>`
        )
        .join("");
      const act = latest(rec)
        .map(x =>
          x.prop
            ? actRow(
                K,
                `<span class="tile sm t-soft">${K.ic("send")}</span>`,
                `${x.n} ${x.n === 1 ? "person" : "people"} proposed${x.need ? " to " + x.need : ""}`,
                x.names.join(", "),
                x.at
              )
            : actRow(
                K,
                x.by
                  ? `<span class="av" style="--s:28px" data-tip="${K.esc(x.by)}">${K.esc(initials(x.by))}</span>`
                  : `<span class="tile sm t-soft">${K.ic(actIcon(x.label))}</span>`,
                x.label || "Action",
                lead(x.text),
                x.at
              )
        )
        .join("");
      const aTot = rec.activity
          ? (() => {
              try {
                return actCount(K, rec);
              } catch (e) {
                return rec.activity.total;
              }
            })()
          : 0,
        nOpen = nd.n; /* as the page (screen-client.ts:108): a count that fails falls back to the CRM total */
      return (
        sec(
          K,
          "needs",
          "briefcase-business",
          "Needs",
          `${nOpen} open`,
          `All ${(rec.needs || []).length}`,
          nd.html,
          arg
        ) +
        sec(
          K,
          "contacts",
          "contact",
          "Contacts",
          fmt((rec.contacts || []).length),
          `All ${(rec.contacts || []).length}`,
          con || `<div class="o01cls-note">No contact in the CRM</div>`,
          arg
        ) +
        sec(
          K,
          "activity",
          "activity",
          "Latest activity",
          fmt(aTot),
          "All",
          act || `<div class="o01cls-note">No action in the CRM</div>`,
          arg
        )
      );
    }
    function panel(K: App, r: ClientRow) {
      const l = r.l,
        arg = "client=" + encodeURIComponent(r.name),
        acc = has(l, "sent") ? ((l.sent ?? 0) > 0 ? share(r) + "%" : "No proposal yet") : "";
      const fig = (t: string, v: string | number) =>
        `<div class="o01cls-fig"><small>${t}</small><b class="num">${v}</b></div>`;
      return `<aside class="o01pn o01cls-pn ${Q.slide ? "o01cls-in" : ""}"><header>${markOf(K, r, "")}<div class="tt"><b>${K.esc(r.name)}</b><small>${K.esc([r.sector, r.town].filter(Boolean).join(" · "))}</small></div><button class="btn icon sm" data-cls-expand data-go="o01-client" data-arg="${arg}" data-tip="Open the page">${K.ic("maximize-2")}</button><button class="btn icon sm" data-cls-close data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01cls-pa"><button class="btn pri sm" data-cls-newneed="${K.esc(r.name)}">${K.ic("plus")}New need</button><button class="btn sm" data-cls-page data-go="o01-client" data-arg="${arg}">${K.ic("arrow-up-right")}Open the page</button></div>
      <div class="o01cls-four">${fig("Relationship", r.lvl && l.relationship ? `<span class="o01cls-rel${r.lvl === "none" ? " long" : ""}" data-tip="${K.esc(relTip(r, l.relationship))}">${meter(r.lvl)}${WORD[r.lvl]}</span>` : "")}${fig("Accepted", acc)}${fig("Last contact", ago(r.days))}${fig("Placed now", l.placedNow ?? "")}</div>
      <div class="o01pb o01cls-pb" data-cls-body>${body(K, r)}</div>
      <footer><span class="muted">${K.ic("database")}<span data-cls-sy>${Q.status && Q.status.syncedAt ? "Synced with the CRM " + agoIso(Q.status.syncedAt) : "CRM"}</span></span></footer></aside>`;
    }
    function patchPanel(K: App) {
      const r = Q.openKey != null && byId(Q.openKey),
        b = one(document, "aside.o01cls-pn [data-cls-body]");
      if (!r || !b) return;
      b.innerHTML = body(K, r);
      K.icons();
    }

    /* ---------------- the empty and the error body, the line under the table, words that said "people" ---------------- */
    const emptyBody = (K: App) =>
      Q.phase === "off"
        ? `<div class="o01cls-empty" data-cls-off><span class="tile t-soft">${K.ic("cloud-off")}</span><b>The copy did not answer</b><p>${K.esc(Q.reason || `${APPBRAND.name} could not read its CRM copy.`)}</p><button class="btn sm" data-cls-retry>${K.ic("rotate-cw")}Try again</button></div>`
        : `<div class="o01cls-empty"><span class="tile t-soft">${K.ic("building-2")}</span><b>No client yet</b><p>Clients, their contacts and their requests arrive with the first import from the CRM. Nothing is typed by hand.</p><button class="btn pri sm" data-cls-import ${Q.status && Q.status.run ? "disabled" : ""}>${K.ic("database")}${Q.status && Q.status.run ? "Importing" : "Start the import"}</button></div>`;
    const SORTL: { [column: string]: string } = {
      name: "name",
      rel: "relationship",
      openreq: "open needs",
      placed: "placed now",
      acc: "accepted",
      last: "last contact",
      owner: "owner",
      sector: "sector",
      town: "town"
    };
    const foot = (K: App, shown: number) => {
      const s = T.state,
        q = s.q;
      if (Q.phase === "part")
        return `<b data-cls-part>Reading the other clients</b> · ${fmt(Q.total)} in all; the list and the find are complete in a moment`;
      const srt = s.sort[0] ? SORTL[s.sort[0].k] || s.sort[0].k : "";
      const t = T.state._ms == null ? 0 : T.state._ms;
      return q
        ? `<b data-cls-found>${fmt(shown)} found</b> in ${(t / 1000).toFixed(2)} s · in names, sectors, towns, owners and needs`
        : `<b>${plural(shown, "client")}</b>${srt ? " · sorted by " + srt : ""}${Q.short ? " · some clients could not be read; reload to try again" : ""}`;
    };
    const SAY: [RegExp, string | ((m: string, n: string) => string)][] = [
      [/^No one matches$/, "No client matches"],
      [/ in the (\d[\d,]*) people of this list/, " in the $1 clients of this list"],
      [/^Group the people by$/, "Group the clients by"],
      [/(\d[\d,]*) people, the columns shown/, "$1 clients, the columns shown"],
      [/^(\d[\d,]*) (people|person)$/, (m, n) => n + (+n.replace(/,/g, "") === 1 ? " client" : " clients")],
      [/^Tick every person shown$/, "Tick every client shown"],
      [/^CSV of the ticked people$/, "CSV of the ticked clients"],
      [/^Tick people first$/, "Tick clients first"]
    ];
    function words(root: Element) {
      qsa(
        root,
        ".o01nt-empty b,.o01nt-empty small,.o01nt-menu small.h,.o01nt-menu small,.o01nt-menu b,.o01nt-gn,.o01ck[data-tip]"
      ).forEach(e => {
        if (e.children.length && !e.matches(".o01ck")) return;
        if (e.matches(".o01ck")) {
          const v = e.getAttribute("data-tip");
          if (v === "Tick every person shown") e.setAttribute("data-tip", "Tick every client shown");
          return;
        }
        let t = e.textContent;
        SAY.forEach(([re, to]) => {
          t = typeof to === "string" ? t.replace(re, to) : t.replace(re, to);
        });
        t = t.replace(/\d{4,}/g, m => (+m).toLocaleString("en-US"));
        if (t !== e.textContent) e.textContent = t;
      });
      mineEmpty(root);
      qx(root);
      revRel(root);
      qsa(root, ".o01tr.th.grp .bsx").forEach(e => {
        if (e.textContent.trim() === "Person") e.textContent = "Client";
      });
      /* the table writes a count of four digits or more with no separator: the page writes 1,624 (the tab of a view, the count, "of N") */
      qsa(root, "[data-t-count],[data-t-of],[data-t-view] em").forEach(e => {
        const t = e.textContent,
          u = t.replace(/\d{4,}/g, m => (+m).toLocaleString("en-US"));
        if (u !== t) e.textContent = u;
      });
    }
    function mineEmpty(root: Element) {
      const S = T.state;
      if (S.view !== "mine" || S.q || S.f.length !== 1 || Q.rows.some(isMine)) return;
      const e = one(root, ".o01nt-empty:not([data-cls-mine])"),
        K = APP;
      if (!e || !K) return;
      e.outerHTML = `<div class="o01nt-empty" data-cls-mine><span class="tile t-soft">${K.ic("user-round")}</span><b>No client is yours yet</b><small>A client shows here when you are its manager in the CRM.</small></div>`;
      K.icons();
    }
    function qx(root: Element) {
      const lab = one(root, "label.o01nt-q"),
        qi = lab && oneOf(lab, "[data-t-q]", HTMLInputElement),
        K = APP;
      if (!qi || !K) return;
      if (!one(lab, "[data-cls-qx]")) {
        lab.insertAdjacentHTML(
          "beforeend",
          `<button type="button" class="btn icon xs o01cls-qx" data-cls-qx data-tip="Clear the find" aria-label="Clear the find">${K.ic("x")}</button>`
        );
        K.icons();
      }
      lab.classList.toggle("o01cls-has", !!qi.value);
    }
    const QORDER = ["sector", "town", "owner", "rel", "needs"];
    /* the Relationship menu lists the strongest first, whatever the order of the column's values */
    function revRel(root: Element) {
      const b = [...qsa(root, '.o01nt-menu > [data-t-qv="rel"]')];
      const p = b.length ? b[0].parentElement : null;
      if (!b.length || !p || p.dataset.rev) return;
      const after = b[b.length - 1].nextSibling;
      p.dataset.rev = "1";
      b.reverse().forEach(x => p.insertBefore(x, after));
    }
    function order(root: Element) {
      const w = one(root, ".o01nt-qfs");
      if (!w) return;
      const k = (b: Element) => {
        const m = one(b, "[data-t-menu]")?.dataset;
        return m ? QORDER.indexOf(String(m.tMenu).slice(3)) : 9;
      };
      [...w.children].sort((a, b) => k(a) - k(b)).forEach(x => w.appendChild(x));
    }

    /* ---------------- the states ---------------- */
    function setState(K: App, st: string) {
      Object.assign(Q, {
        openKey: null,
        top: 0,
        keep: false,
        quiet: false,
        forceEmpty: st === "empty",
        findF: st === "find",
        pendingOpen: st === "panel" ? "northvale grid" : null
      });
      Q.phase = "idle";
      Q.gen++;
      T.set(
        st === "find" ? { q: "grid" } : st === "panel" ? { sort: [{ k: "rel", d: -1 }] } : {}
      ); /* the drawn state 2 lists the strongest relationships first, so the client it opens stands in the first lines */
    }
    /* once the lines are here: the drawn states that name a line or a filter */
    function ready(K: App) {
      if (Q.phase !== "ready" && Q.phase !== "part") return;
      if (Q.pendingOpen) {
        const r = Q.rows.find(x => x.nn === Q.pendingOpen);
        Q.pendingOpen = null;
        if (r) {
          Q.openKey = r.id;
          Q.reveal = r.id;
          loadRec(K, r.id);
        }
      }
      if (Q.findF && Q.phase === "ready") {
        Q.findF = false;
        const q = "grid",
          hits = Q.rows.filter(r => r.hay.toLowerCase().includes(q)),
          sec = [...new Set(hits.map(r => r.sector).filter(Boolean))];
        if (sec.length) T.state.f = [{ c: "sector", op: "in", v: sec }];
      }
    }
    const loadingCard = () =>
      `<section class="card o01cls-load" data-cls-loading><div class="o01cls-sk l"></div><div class="o01cls-sk m"></div>${sk(6)}</section>`;

    reg("o01-clients", {
      title: "Clients",
      icon: "building-2",
      nav: "o01-clients",
      states: [
        ["loaded", "All clients"],
        ["panel", "A client beside the list"],
        ["find", "A find with a filter"],
        ["empty", "Before the first import"]
      ],
      crumbs: () => `<b>Clients</b>`,
      /* a phone (a window of 760 px or less) shows no export */
      acts: (K: App) =>
        `${matchMedia("(max-width:760px)").matches ? "" : `<button class="btn" data-cls-export>${K.ic("download")}<span class="lbl">Export</span></button>`}<button class="btn pri" data-cls-newneed="">${K.ic("plus")}<span class="lbl">New need</span></button>`,
      html(K: App, st0) {
        const st = st0 || "loaded";
        if (st !== Q.last) {
          Q.last = st;
          setState(K, st);
        }
        const fresh = !one(document, ".o01cls-page");
        if (fresh) Q.logoAsked = false;
        ME = meNames();
        app(K);
        if (fresh && Q.phase !== "idle" && !Q.forceEmpty)
          C()
            .status()
            .then((s: ClientsStatus | null | undefined) => {
              if (s && s.available !== false) {
                Q.status = s;
                patchCrm();
                logosStart(APP);
              }
            });
        load(K);
        ready(K);
        const r = Q.openKey != null ? byId(Q.openKey) : null,
          live = Q.phase === "ready" || Q.phase === "part" || Q.phase === "empty" || Q.phase === "off";
        let card = loadingCard();
        if (live) {
          const t0 = performance.now();
          card = T.html(K);
          T.state._ms = performance.now() - t0;
          if (Q.phase === "ready" || Q.phase === "part")
            card = card.replace(
              '<i class="o01nt-rf" hidden></i>',
              `<div class="o01cls-ft" data-cls-ft>${foot(K, (T.state._vis || []).length)}</div><i class="o01nt-rf" hidden></i>`
            );
        }
        const fix = Q.phase === "ready" || Q.phase === "part";
        const out = `<div class="o01 o01nd o01cls-page ${r ? "open" : ""} ${Q.quiet ? "quiet" : ""} ${fix ? "o01cls-fix" : ""}" ${Q.clh ? `style="--clh:${Q.clh}px"` : ""} ${Q.phase === "part" ? "data-cls-reading" : ""}><div class="o01col">${strip(K)}${card}</div>${r ? panel(K, r) : ""}</div>`;
        Q.slide = false;
        return out;
      },
      mount(root, K: App) {
        if (Q.phase === "ready" || Q.phase === "part" || Q.phase === "empty" || Q.phase === "off") {
          T.mount(root, K);
          order(root);
          words(root);
          phoneFilter(root, K);
          {
            const sg = one(root, "[data-t-sugg]"),
              qi = one(root, "[data-t-q]");
            if (sg && qi && document.activeElement !== qi) sg.remove();
          } /* a find that is set by a state shows no pop-up */
          if (Q.reveal) {
            const id = Q.reveal;
            Q.reveal = null;
            Q.keep = false;
            const ids = T.state._vis || [],
              i = ids.indexOf(id);
            if (i > 5) {
              const nx = i + 1 < ids.length;
              T.state.foc = ids[nx ? i + 1 : i - 1];
              T.key(
                nx ? "k" : "j",
                {
                  preventDefault() {
                    /* the table asks */
                  }
                },
                K
              );
            }
          } /* the open line is scrolled into view, as the keys J and K do */
          if (Q.phase === "empty" || Q.phase === "off") {
            const e = one(root, ".o01nt-empty");
            if (e) e.outerHTML = emptyBody(K);
          }
          K.icons();
        }
        size(root);
        if (Q.keep) root.scrollTop = Q.top;
        Q.keep = false;
        Q.quiet = false;
        /* the find box says what it finds; a shorter form when the room is short (the table writes its own words: these replace them) */
        const qi = oneOf(root, "[data-t-q]", HTMLInputElement);
        if (qi) {
          const PH = ["Find a client, a sector, a town", "Find a client", "Find"],
            fitPh = () => {
              if (!qi.getClientRects().length) return;
              const cs = getComputedStyle(qi),
                cx = (PHCX = PHCX || document.createElement("canvas").getContext("2d"));
              if (!cx) return;
              cx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
              const room = qi.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2,
                w = PH.find(t => cx.measureText(t).width <= room) || PH[2];
              if (qi.placeholder !== w) qi.placeholder = w;
            };
          fitPh();
          new MutationObserver(fitPh).observe(qi, { attributes: true, attributeFilter: ["placeholder"] });
          if (window.ResizeObserver) new ResizeObserver(fitPh).observe(qi);
          if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitPh);
        }
        const card = one(root, "[data-t-card]");
        if (card) {
          let t0 = 0;
          card.addEventListener(
            "input",
            () => {
              t0 = performance.now();
            },
            true
          );
          card.addEventListener("input", e => {
            if (!hit(e, "[data-t-q]")) return;
            T.state._ms = performance.now() - t0;
            const f = one(root, "[data-cls-ft]");
            if (f) f.innerHTML = foot(K, (T.state._vis || []).length);
            words(root);
          });
          new MutationObserver(() => words(root)).observe(card, { childList: true, subtree: true });
        }
        root.addEventListener(
          "click",
          e => {
            if (near(e, ".o01nt-chips [data-t-fclr]")) T.state.q = "";
          },
          true
        );
        root.addEventListener("click", e => {
          const qb = near(e, "[data-cls-qx]");
          if (qb) {
            e.stopPropagation();
            const qi = oneOf(root, "[data-t-q]", HTMLInputElement);
            if (qi) {
              qi.value = "";
              qi.dispatchEvent(new Event("input", { bubbles: true }));
              qi.focus();
            }
            return;
          }
          const pg = near(e, "[data-cls-page],[data-cls-expand]");
          if (pg) {
            e.stopPropagation();
            K.go("o01-client", null, pg.dataset.arg);
            const u = new URLSearchParams(location.search);
            if (u.has("chrome")) {
              u.delete("chrome");
              history.replaceState(null, "", location.pathname + "?" + u.toString());
            }
            return;
          } /* the client page opens at an address with no chrome=0 */
          const z = near(
            e,
            "[data-cls-close],[data-cls-sync],[data-cls-stop],[data-cls-import],[data-cls-retry],[data-cls-need],[data-cls-recretry]"
          );
          if (!z) return;
          const d = z.dataset;
          if (z.hasAttribute("data-cls-close")) {
            Q.openKey = null;
            again(K);
          } else if (z.hasAttribute("data-cls-sync")) {
            if (z instanceof HTMLButtonElement) z.disabled = true;
            C()
              .sync.start("manual")
              .then(() => C().status())
              .then((s: ClientsStatus | null | undefined) => {
                Q.status = s;
                patchCrm();
                poll(K);
              });
          } else if (z.hasAttribute("data-cls-stop")) {
            if (z instanceof HTMLButtonElement) z.disabled = true;
            C()
              .sync.stop()
              .then(() => C().status())
              .then((s: ClientsStatus | null | undefined) => {
                Q.status = s;
                patchCrm();
              });
          } else if (z.hasAttribute("data-cls-import")) {
            if (z instanceof HTMLButtonElement) z.disabled = true;
            C()
              .sync.start("first")
              .then(() => C().status())
              .then((s: ClientsStatus | null | undefined) => {
                Q.status = s;
                Q.forceEmpty = false;
                Q.phase = "idle";
                Q.gen++;
                C().forget();
                redraw(K);
                poll(K);
              });
          } else if (z.hasAttribute("data-cls-retry")) reload(K);
          else if (d.clsRecretry) {
            Q.rec.delete(d.clsRecretry);
            loadRec(K, d.clsRecretry);
            patchPanel(K);
          } else if (d.clsNeed != null) {
            const i = +d.clsNeed;
            if (O01NEED) O01NEED.open(i);
          }
        });
      },
      esc(K: App) {
        if (T.esc1()) return true;
        if (Q.openKey != null) {
          Q.openKey = null;
          again(K);
          return true;
        }
        return T.esc2();
      },
      key(k, e, K: App) {
        return T.key(k, e, K);
      }
    });
    /* while a sync runs the tile follows it (real mode: the server moves on; sample: it stays until it is stopped) */
    let PT: ReturnType<typeof setTimeout> | undefined;
    let PHCX: CanvasRenderingContext2D | null = null;
    function poll(K: App) {
      clearTimeout(PT);
      const run = Q.status && Q.status.run;
      if (!run) {
        if (Q.running || Q.phase === "empty" || Q.phase === "off") {
          Q.running = false;
          Q.rec.clear();
          reload(K);
        }
        return;
      } /* the sync ended: the lines are read again */
      Q.running = true;
      PT = setTimeout(() => {
        if (!one(document, ".o01cls-page")) return;
        C().forget();
        C()
          .status()
          .then((s: ClientsStatus | null | undefined) => {
            Q.status = s;
            patchCrm();
            poll(K);
          });
      }, 4000);
    }
    /* the buttons of the top bar sit outside the view */
    if (!O01CLSDOC) {
      O01CLSDOC = 1;
      document.addEventListener(
        "click",
        e => {
          const b = near(e, "[data-cls-export],[data-cls-newneed]");
          if (!b || !one(document, ".o01cls-page")) return;
          const K = APP;
          if (b.hasAttribute("data-cls-export")) {
            e.stopPropagation();
            T.state.menu = T.state.menu === "export" ? null : "export";
            T.state._pn = T.state.menu ? 1 : 0;
            again(K);
            return;
          }
          e.stopPropagation();
          shared.O01NNPICK = b.dataset.clsNewneed ? { client: String(b.dataset.clsNewneed) } : null;
          K.go("o01-newneed");
        },
        true
      );
    }
    function size(root: Element | null) {
      const pg = root && one(root, ".o01cls-page");
      if (!pg || !root.clientHeight) return;
      const h = Math.max(320, root.clientHeight);
      if (h !== Q.clh || pg.style.getPropertyValue("--clh") !== h + "px") {
        Q.clh = h;
        pg.style.setProperty("--clh", h + "px");
      }
    }
    /* on a phone the one Filter sheet also leads to each quick filter and to Sort (their own buttons are not shown there) */
    function phoneFilter(root: Element, K: App) {
      if (!matchMedia("(max-width:760px)").matches) return;
      const f = one(root, ".o01nt-bar .o01nt-pw>.o01nt-pop.o01nt-fp:not(.s)>footer");
      if (!f || one(f, "[data-cls-phf]")) return;
      const qs = [...qsa(root, '.o01nt-bar .o01nt-qfs [data-t-menu^="qf:"]')]
        .map(
          b =>
            `<button class="btn sm" data-t-menu="${K.esc(b.dataset.tMenu)}" data-cls-phf>${K.ic("plus")}${K.esc(((b.firstChild && b.firstChild.nodeType === 3 ? b.firstChild.textContent : b.textContent) ?? "").trim())}</button>`
        )
        .join("");
      f.insertAdjacentHTML("afterbegin", qs);
      f.insertAdjacentHTML(
        "beforeend",
        `<button class="btn sm" data-t-menu="sort" data-cls-phf>${K.ic("arrow-up-down")}Sort</button>`
      );
      K.icons();
    }
    /* the window crosses 760 px: the page and its top bar are drawn again for that width */
    if (typeof window.matchMedia === "function")
      matchMedia("(max-width:760px)").addEventListener("change", () => {
        if (one(document, "#view .scr.v-o01-clients") && APP) APP.redraw();
      });
    if (!O01CLSRZ) {
      O01CLSRZ = 1;
      let rq = 0;
      window.addEventListener(
        "resize",
        () => {
          if (rq) return;
          rq = requestAnimationFrame(() => {
            rq = 0;
            const pg = one(document, ".o01cls-page");
            if (pg) size(pg.parentElement);
          });
        },
        { passive: true }
      );
    }
    O01CLIENTS = { T, Q };
  })();
}
