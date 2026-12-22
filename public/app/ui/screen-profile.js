/* Moonshine version: the full page of one person inside one need (view o01-profile). This is the expanded page. The left column is the whole profile of the people search.
   Sends are dry runs. CRM is the firm's CRM.
   REAL: the person (photo, name, headline, place, profile link, about, every role with its text, education, certifications, skills,
   languages), the four criteria of the need, the person's evidence lines, the stage of the person in the data.
   SAMPLE: everything the scoring model in data.js marks as sample (levels behind a status, how sure, weights, the intrinsic), the passages
   marked for a criterion (found by keywords in this drawing), the activity, the messages, the CRM record, the notes, the other needs,
   the questions to check. */
/** @import { AskResult, Reason } from "./reason.js" */
/** @import { App, Criterion, InboxConv, Member, InboxDoc, Need, Needs, Person, PersonNeedRecord, Position, ScoreRead, Screen, WriteMessageBody } from "../../../src/screen-types.ts" */
/** The saved document ui.person: the notes of the team by the key of a person. */
/** @typedef {{ userId?: string | null, email?: string | null, name?: string | null }} NoteBy */
/** @typedef {{ t?: string, text?: string, at?: string, by?: string | NoteBy | null }} UpNote */
/** @typedef {{ add: Record<string, never>, out: Record<string, never>, sc: Record<string, never>, notes: { [key: string]: UpNote[] }, ch: string }} UpDoc */
/** A scored criterion with what it adds to a person's score. */
/** @typedef {{ c: Criterion, j: number, r: ScoreRead, w: number, cnt: number, pt: number, col: string }} SbRow */
/** A conversation of the inbox with one person. */
/** @typedef {InboxConv} Thread */
/** One line of a person's history in the CRM. */
/** @typedef {{ type?: { label?: string }, text?: string, date?: string }} HistLine */
/** What the profile hands the alternative score view. */
/** @typedef {{ EV: { [status: string]: string[] }, yn(r: { status: string }): string, dec(s: unknown): string }} ScoreAltHelpers */
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE, APPWORDS } from "./words.js";
import { AiSampleLine } from "./ai-sample-line.js";
import { TEAM } from "../_kit/alts.js";
import { O01CLOCK, O01LOGO, O01SNAME } from "./data.js";
import { O01REASON } from "./reason.js";
import { O01INBOX } from "./screen-inbox.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { saidOf } from "./verdicts.js";
import { one } from "./dom.js";

/** @type {boolean | undefined} */
export let O01PFFIT;
/** @type {(K: App, X: Needs, p: Person, H: ScoreAltHelpers) => string} */
export let O01SCOREALT;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const reg = (/** @type {string} */ id, /** @type {Omit<Screen, "states"> & { states?: string[][] }} */ def) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    /** @type {Needs | undefined} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("the need view is not loaded");
      return (XX = shared.O01(K));
    };
    const AW = APPWORDS,
      STEPS = AW.stages; /* the six stage names of the settings (ui/words.js); a step is kept as its number 0 to 5 */
    const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
      STONE = ["mute", "ink", "sky", "warn", "good", "info"];
    const EV = {
      met: ["Met", "good", "check"],
      probable: ["Likely", "info", "equal"],
      not_stated: ["To check", "warn", "circle-help"],
      not_met: ["Not met", "bad", "x"]
    };
    /** @type {{ [level: string]: string }} */
    const LV = {
      NATIVE_OR_BILINGUAL: "Native or bilingual proficiency",
      FULL_PROFESSIONAL: "Full professional proficiency",
      PROFESSIONAL_WORKING: "Professional working proficiency",
      LIMITED_WORKING: "Limited working proficiency",
      ELEMENTARY: "Elementary proficiency"
    };
    const YEAR = 2026;
    const TABS = [
      ["score", "Score", "target"],
      ["activity", "Activity", "history"],
      ["messages", "Messages", "message-square"],
      ["crm", "CRM", "database"],
      ["notes", "Notes", "sticky-note"]
    ];
    const JUMP = [
      ["about", "About"],
      ["exp", "Experience"],
      ["edu", "Education"],
      ["cert", "Licenses"],
      ["skills", "Skills"],
      ["lang", "Languages"]
    ];
    const dec = (/** @type {unknown} */ s) =>
      String(s == null ? "" : s)
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&nbsp;/g, " ");
    const pc = (/** @type {number} */ v) => Math.round(v * 100),
      yn = (/** @type {{ status: string }} */ r) =>
        r.status === "not_met" ? "No" : r.status === "not_stated" ? "Unsure" : "Yes";
    /* The passages of a criterion: the line the AI quoted for this person, wherever it stands on the profile. */
    /** @type {string[]} */
    const SECS = ["about", "exp", "edu", "cert", "skills", "lang"];
    const hitsOf = (/** @type {App} */ K, /** @type {string | null | undefined} */ cid) => {
      const M = data(K).model,
        c = cid && M.crit.find(x => x.id === cid),
        r = c && M.read(cur(K), c);
      if (!r || r.pending || r.status === "not_stated") return null;
      const words = dec(r.ev)
        .split(/["“”«»;…\n]+|\.{3}/)
        .map(w => w.trim().replace(/[.,:]+$/, ""))
        .filter(w => w.length > 2);
      return words.length ? { sec: SECS, words } : null;
    };
    const SEQS = [
      [
        `${APPSERVICE.networkHead} first touch`,
        "message-square",
        "3 steps over 7 days",
        "Invitation with a note, a message on day 2, a follow-up on day 5"
      ],
      [
        `Email, then ${APPSERVICE.network}`,
        "mail",
        "4 steps over 10 days",
        `An email${APPSERVICE.email === "e-mail" ? "" : " from " + APPSERVICE.email}, then a message on ${APPSERVICE.network} if no reply`
      ],
      [
        "CRM check-in",
        "database",
        "2 steps over 5 days",
        "For people already in the CRM: a short message, then a call task"
      ]
    ];
    /** @type {{ hist: { [id: string]: { st: "wait" } | { st: "off", reason: string } | { st: "ok", lines: HistLine[] } }, last: string | null, pi: number | null, tab: string, pick: string | null, menu: boolean, sheet: boolean, sq: number, st: Record<string, never>, out: Set<number>, bo: Set<number>, seq: Record<string, never>, notes: Record<string, never>, sent: Record<string, never>, act: Record<string, never>, more: Set<string>, hit: number, top: number, ptop: number, keep: boolean, toHit: boolean, quiet: boolean, draft: string | null, cw?: { enabled: boolean, reason: string, wait?: boolean }, cwBusy?: boolean, rsLine?: { get(): Reason, set(r: Reason): void, focus(): void }, rs?: { kind: string, pi: number | null, reason: Reason | null, fresh: boolean } | null, rsOk?: boolean, hello?: boolean, kept?: boolean, toCard?: boolean, aiBusy?: number | null, aiNoMsg?: number | null, draftSample?: boolean }} */
    const S = {
      hist: {},
      last: null,
      pi: null,
      tab: "score",
      pick: null,
      menu: false,
      sheet: false,
      sq: 0,
      st: {},
      out: new Set(),
      bo: new Set(),
      seq: {},
      notes: {},
      sent: {},
      act: {},
      more: new Set(),
      hit: 0,
      top: 0,
      ptop: 0,
      keep: false,
      toHit: false,
      quiet: false,
      draft: null
    };
    /* v3: what a person changes here lives on the person in K.D, under p.pf[<place of the need>], and is saved with X.save("data").
     { st: step or null, out, seq, bo, draft, notes: [{ t, at, by }], sent: [{ t, at }], act: [[icon, tone, what, detail, at]] } */
    /** @type {PersonNeedRecord} */
    const NIL = { st: null, out: false, seq: null, bo: false, draft: null, notes: [], sent: [], act: [] };
    /** @param {number} [w] */
    const rec = (/** @type {App} */ K, /** @type {Person} */ p, w) => {
      const k = String(data(K).ui.open != null ? data(K).ui.open : 0),
        all = p.pf && typeof p.pf === "object" ? p.pf : null;
      if (all?.[k]) return all[k];
      if (!w) return NIL;
      /** @type {PersonNeedRecord} */ const r = JSON.parse(JSON.stringify(NIL));
      (p.pf = all || {})[k] = r;
      return r;
    };
    const put = (/** @type {App} */ K) => data(K).save("data");
    const MON = [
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
    const when = (/** @type {string | null | undefined} */ v) => {
      if (!v || !/^\d{4}-\d\d-\d\dT/.test(v)) return v || "";
      const d = new Date(v),
        z = (/** @type {number} */ n) => String(n).padStart(2, "0");
      return `${d.getDate()} ${MON[d.getMonth()]}, ${z(d.getHours())}:${z(d.getMinutes())}`;
    };
    const now = () => new Date().toISOString();
    /* confirm: while the assessment criteria of the open need are not confirmed there is no score, so the order is the order of the list. */
    const AINO = "AI not reached: sample shown";
    /*
     The default is English, the language the message box writes in today. Moving the switch never rewrites a draft: the next "Write a message" uses it. */
    const LANGS = [
      ["en", "EN", "English"],
      ["fr", "FR", "French"],
      ["nl", "NL", "Dutch"]
    ];
    const UIP = () => {
      /** @type {{ lang: { [id: string]: string } }} */
      const d = AppStore.get("ui.profile", { lang: {} }, 1);
      if (!d.lang || typeof d.lang !== "object") d.lang = {};
      return d;
    };
    const langOf = (/** @type {Person} */ p) => {
      const v = UIP().lang[p.id];
      return LANGS.some(l => l[0] === v) ? v : "en";
    };
    const langSw = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const lg = langOf(p);
      return `<span class="seg o01pf-lang" role="group" aria-label="Language of the message" data-tip="Language of the next message ${K.esc(APPBRAND.name)} writes">${LANGS.map(([k, l, t]) => `<button class="${k === lg ? "on" : ""}" data-pf-lang="${k}" aria-pressed="${k === lg}" aria-label="${t}" title="${t}">${l}</button>`).join("")}</span>`;
    };
    const ranked = (/** @type {App} */ K) =>
      data(K).open && data(K).critOK()
        ? [...K.P].sort((a, b) => (b.score || 0) - (a.score || 0) || K.idx(a) - K.idx(b))
        : [...K.P];
    const sub = (/** @type {App} */ K) => K.P.find(p => K.stage(p) === "Interview");
    const pst0 = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const s = K.stage(p);
      return p === sub(K)
        ? 5
        : s === "Interview"
          ? 4
          : s === AW.KEY.replied
            ? 3
            : s === AW.KEY.contacted
              ? 2
              : s === "Kept"
                ? 1
                : 0;
    };
    const pst = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const r = rec(K, p);
      return r.out ? -1 : r.st != null ? r.st : pst0(K, p);
    };
    /* Real mode (REAL-MODE.md): X.real is set by data.js when the server reads the firm's CRM. Then no invented value is shown:
     "In the CRM" is the person's own CRM record (p.bo), the CRM tab shows that record and its history, notes are only those typed in Moonshine,
     a write to the CRM is offered only when the CRM connector can write (below), and a person marked "Do not contact" gets no draft, no sequence and no send. Sample mode is unchanged. */
    const RL = (/** @type {App} */ K) => !!data(K).real;
    const canC = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const X = data(K);
      return X.canContact?.(p) !== false;
    };
    const NOW_OFF = "Writing to the CRM is not on yet";
    /* Writing a person to the CRM (real mode): GET /api/v3/crm/write says whether the CRM connector can write ({ enabled, reason }), asked once
     per page load; "Add to the CRM" is on only then. A click posts one candidate record; the answer { written, crmId } (or 409 { exists, crmId })
     becomes the person's own CRM record p.bo, saved with "data". */
    const CW = "/api/v3/crm/write";
    const cwOn = () => !!S.cw?.enabled,
      cwWhy = () => (S.cw?.reason ? S.cw.reason : NOW_OFF);
    const cwAsk = (/** @type {App} */ K) => {
      if (S.cw) return;
      S.cw = { enabled: false, reason: NOW_OFF, wait: true };
      fetch(CW, { headers: { accept: "application/json" } })
        .then(r =>
          r
            .json()
            .then(b => [r, b])
            .catch(() => [r, null])
        )
        .then(([r, b]) => {
          S.cw =
            r.ok && b && typeof b.enabled === "boolean"
              ? { enabled: b.enabled, reason: String(b.reason || "") || NOW_OFF }
              : { enabled: false, reason: NOW_OFF };
        })
        .catch(() => {
          S.cw = { enabled: false, reason: NOW_OFF };
        })
        .finally(() => {
          if (S.cw?.enabled && document.querySelector(".o01pf-page"))
            again(K, { set: { hello: !!document.querySelector("[data-pf-nx]") } });
        });
    }; /* the redraw keeps a "Next person" message that is on screen */
    const cwFields = (/** @type {Person} */ p) => {
      const pos = (p.positions || [])[0] || {},
        /** @type {{ [field: string]: string | null | undefined }} */
        o = {
          name: dec(p.name),
          title: dec(pos.title || p.headline),
          company: dec(pos.company),
          place: dec(p.location),
          linkedin: p.linkedin
        };
      Object.keys(o).forEach(k => {
        if (o[k] == null || String(o[k]).trim() === "") delete o[k];
      });
      return o;
    };
    function cwWrite(/** @type {App} */ K, /** @type {Person} */ p) {
      if (!cwOn() || S.cwBusy) return;
      S.cwBusy = true;
      again(K);
      const body = {
        kind: "candidate",
        person: {
          id: String(p.id != null ? p.id : K.idx(p)),
          name: dec(p.name) || null,
          linkedin: p.linkedin || null,
          crmId: null
        },
        fields: cwFields(p),
        leftOut: []
      };
      fetch(CW, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body)
      })
        .then(r =>
          r
            .json()
            .catch(() => ({}))
            .then(b => [r, b || {}])
        )
        .then(([r, b]) => {
          if (
            ((r.status === 200 && b.written === true) || (r.status === 409 && b.exists === true)) &&
            b.crmId != null
          ) {
            p.bo = { id: String(b.crmId), kind: "candidate", since: now(), state: { label: "Candidate" } };
            log(K, p, ["database", "mute", "Added to the CRM", "By you, record created", "Just now"]);
            AppStore.flush();
            S.tab = "crm";
            K.toast(`${K.first(p)} added to the CRM`);
            return;
          }
          K.toast(
            b.available === false ? String(b.reason || NOW_OFF) : `The CRM did not take the record (${r.status})`
          );
        })
        .catch(() => K.toast("The server did not answer"))
        .finally(() => {
          S.cwBusy = false;
          if (document.querySelector(".o01pf-page")) again(K);
        });
    }
    const inB = (/** @type {App} */ K, /** @type {Person} */ p) =>
      RL(K) ? !!p?.bo?.id : rec(K, p).bo || ranked(K).indexOf(p) % 3 === 1 || pst(K, p) >= 5;
    const me = (/** @type {Need} */ n) => n.own.find(b => b.me) || n.own[0];
    /* fix2: a marked passage lands just under the section links, whose height grows when the marked-passages bar takes its own line. */
    const jumpH = (/** @type {HTMLElement} */ r) => {
      const j = r?.querySelector(".o01pf-jump");
      return Math.max(60, (j ? j.getBoundingClientRect().height : 44) + 16);
    };
    const plural = (/** @type {number} */ v, /** @type {string} */ w) => `${v} ${w}${v === 1 ? "" : "s"}`;
    /* One redraw that keeps the place: the scroll of the page and of the right column, no entrance animation. */
    const again = (/** @type {App} */ K, /** @type {{ fresh?: boolean, set?: Partial<typeof S> }} */ o = {}) => {
      const r = document.querySelector("#view .scr"),
        pn = r?.querySelector("[data-pf-pane]");
      S.top = r ? r.scrollTop : 0;
      S.ptop = pn ? pn.scrollTop : 0;
      S.keep = !o.fresh;
      S.quiet = !o.fresh;
      Object.assign(S, o.set || {});
      K.redraw();
    };

    /* ---------------- the head: who, the score, the status, the actions ---------------- */
    function others(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      if (X.real) return [];
      const i = K.idx(p),
        pool = X.needs.filter(n => n.i !== X.open.i),
        a = pool[i % pool.length],
        b = pool[(i + 2) % pool.length],
        st = [STEPS[0], STEPS[1]];
      const L = [a, b]
        .filter((x, j, l) => x && l.indexOf(x) === j)
        .slice(0, i % 3 === 2 ? 1 : 2)
        .map((n, j) => ({
          n,
          cl: X.needClosed(n),
          st: st[(i + j) % 2],
          sc: X.critOK(n) ? Math.max(40, (p.score ?? 0) - 6 - j * 9 - (i % 4)) : null
        }));
      return L.filter(o => !o.cl).concat(
        L.filter(o => o.cl)
      ); /* open-rule, HISTORY: the open needs first, then a closed one with its pill */
    }
    function statusCtl(/** @type {App} */ K, /** @type {Person} */ p) {
      const s = pst(K, p),
        tone = s < 0 ? "bad" : STONE[s],
        lab = s < 0 ? "Out of this need" : STEPS[s];
      const menu = !S.menu
        ? ""
        : `<div class="o01pf-menu"><small>Status in this need</small>${STEPS.map((/** @type {string} */ l, /** @type {number} */ j) => `<button class="${j === s ? "on" : ""}" data-pf-set="${j}"><span class="pill t-${STONE[j]}">${K.ic(SIC[j])}</span>${l}${j === s ? K.ic("check") : ""}</button>`).join("")}<i></i><button class="x ${s < 0 ? "on" : ""}" data-pf-set="-1"><span class="pill t-bad">${K.ic("ban")}</span>Out of this need${s < 0 ? K.ic("check") : ""}</button></div>`;
      const shut = data(K).needClosed(data(K).open); /* open-rule: a closed need is read only: no status change in it */
      return `<span class="o01pf-stw"><button class="o01pf-stb t-${tone} ${S.menu ? "open" : ""}" data-pf-menu ${shut ? `disabled data-tip="${K.esc(shut.text)}: this need is closed"` : `data-tip="Change the status in this need"`}>${K.ic(s < 0 ? "ban" : SIC[s])}<span>${lab}</span>${K.ic("chevron-down")}</button>${menu}</span>`;
    }
    function mustLine(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p, /** @type {number} */ s) {
      const M = X.model,
        rs = M.musts.map(c => M.read(p, c)),
        out = rs.filter(r => !r.pending && r.status === "not_met" && r.sure >= 0.8).length,
        doubt = rs.filter(r => r.pending || r.status !== "met").length;
      return s < 0
        ? `<em class="bad">${K.ic("ban")}Out of this need</em>`
        : out
          ? `<em class="bad">${K.ic("x")}A no on a must-have</em>`
          : doubt
            ? `<em class="warn">${K.ic("circle-help")}${plural(doubt, "must-have")} to check</em>`
            : `<em>${K.ic("check")}Passes the ${M.musts.length} must-haves</em>`;
    }
    function head(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p, /** @type {Person[]} */ R) {
      const i = K.idx(p),
        rk = R.indexOf(p),
        s = pst(K, p),
        b = inB(K, p),
        pos = (p.positions || [])[0] || {},
        sch = (p.education || [])[0] || {},
        E = (/** @type {string} */ v) => K.esc(dec(v)),
        sq = rec(K, p).seq;
      const ini = (/** @type {string} */ t) => E(((t || "?").trim()[0] || "?").toUpperCase());
      const also = others(K, X, p);
      return `<section class="card o01pf-head"><div class="o01pf-ban">${X.real ? "" : `<span class="o01pf-src">${K.ic(b && rk % 3 === 1 ? "database" : "search")}Found by ${K.esc(X.searches[b && rk % 3 === 1 ? 1 : 0].name)}</span>`}<span class="sp"></span>
        ${S.hello ? `<span class="o01pf-nx" data-pf-nx>${K.ic("arrow-right")}Next person: ${rk + 1} of ${R.length}</span>` : ""}<div class="o01pf-nav"><span class="num" data-pf-pos>${rk + 1} of ${R.length}</span><button class="btn icon sm" data-pf-nav="-1" ${rk ? "" : "disabled"} data-tip="Previous person  K">${K.ic("chevron-left")}</button><button class="btn icon sm" data-pf-nav="1" ${rk < R.length - 1 ? "" : "disabled"} data-tip="Next person  J">${K.ic("chevron-right")}</button></div></div>
      <div class="o01pf-id">${K.av(p, 104)}<div class="o01pf-who"><h1>${E(p.name)}${p.open_to_work ? K.pill("Open to work", "good") : ""}${canC(K, p) ? "" : `<span data-pf-dnc>${K.pill("Do not contact", "bad")}</span>`}</h1><p>${E(p.headline)}</p>
          <div class="o01pf-meta"><span>${K.ic("map-pin")}${E(p.location || "")}</span>${p.years_total != null ? `<span>${K.ic("clock")}${p.years_total} years of experience</span>` : ""}${p.linkedin ? `<a class="o01pf-li" href="${E(p.linkedin)}" target="_blank" rel="noopener">${K.ic("search")}${APPSERVICE.searchHead} profile${K.ic("arrow-up-right")}</a>` : ""}<a class="o01pf-li" data-go="o01-person" data-arg="p=${i}">${K.ic("user")}Person profile${K.ic("arrow-right")}</a>
            <span class="o01pf-bm ${b ? "on" : ""}" data-tip="${b ? "A record exists in the firm's CRM" : "No record in the CRM yet"}">${K.ic("database")}${b ? "In CRM" : "Not in the CRM"}</span></div>
          <ul class="o01pf-at">${pos.company ? `<li><span class="tile xs t-soft">${ini(pos.company)}</span><span class="e">${E(pos.company)}</span></li>` : ""}${sch.school ? `<li><span class="tile xs t-soft">${K.ic("graduation-cap")}</span><span class="e">${E(sch.school)}</span></li>` : ""}</ul></div>
        <button class="o01pf-sc" data-pf-tab="score" data-tip="${X.scoreOf(p) == null ? "No score yet: the assessment criteria of this need are not confirmed" : "How the score is made"}">${X.ringOf(p, 66)}<span>${X.scoreOf(p) == null ? `<b>No score yet</b><small>${rk + 1} of ${R.length} in this need</small>` : `<b>Score of ${X.scoreOf(p)}</b><small>Rank ${rk + 1} of ${R.length} in this need</small>${mustLine(K, X, p, s)}`}</span></button></div>
      <div class="o01pf-bar">${statusCtl(K, p)}<i class="o01pf-sep"></i>
        <button class="btn pri" data-pf-select ${s >= 1 || X.needClosed(X.open) ? "disabled" : ""}>${K.ic(s >= 1 ? "check" : "bookmark")}${s >= 1 ? K.esc(STEPS[1]) : "Select"}${s >= 1 ? "" : K.kbd("S")}</button>
        <button class="btn" data-pf-skip ${s < 0 || X.needClosed(X.open) ? "disabled" : ""}>${K.ic("minus")}Skip${K.kbd("X")}</button>
        ${canC(K, p) ? "" : "<!--"}<button class="btn" data-pf-seq>${K.ic("workflow")}${sq != null ? "In the sequence " + K.esc(SEQS[sq][0]) : s >= 2 ? `In the sequence ${APPSERVICE.networkHead} first touch` : "Add to a sequence"}</button>${canC(K, p) ? "" : "-->"}
        ${X.real && !b ? (cwAsk(K), `<button class="btn" ${cwOn() && !S.cwBusy ? "data-pf-crm" : `disabled data-tip="${K.esc(S.cwBusy ? "Writing to the CRM" : cwWhy())}"`}>${K.ic(S.cwBusy ? "loader" : "database")}Add to the CRM</button>`) : `<button class="btn" data-pf-crm ${b ? 'data-pf-tab="crm"' : ""}>${K.ic(b ? "external-link" : "database")}${b ? "CRM record" : "Add to the CRM"}</button>`}
        <span class="sp"></span>${also.length ? `<div class="o01pf-also"><small>Also in</small>${also.map(o => `<span class="o01pf-on" data-pf-need="${X.needs.indexOf(o.n)}" data-tip="${K.esc(o.n.need + ", " + o.n.client + ": " + o.st.toLowerCase() + (o.sc == null ? ", no score yet" : ", score " + o.sc) + ". Sample: open this need")}">${O01LOGO(K, o.n, "xs")}<span class="e" data-pf-full="${K.esc(o.n.need)}">${K.esc(o.n.need)}</span>${o.cl ? `<span class="pill t-${o.cl.tone === "ink" ? "ink" : "mute"}" data-pf-closed>${K.esc(o.cl.text)}</span>` : o.sc == null ? "" : `<b class="num">${o.sc}</b>`}</span>`).join("")}</div>` : ""}</div>${S.rs && S.rs.pi === S.pi ? `<div class="o01rs-hb ${S.rs.fresh ? "rise" : ""}" data-pf-rs><div data-pf-rsline></div><button class="btn sm" data-pf-rsundo>Undo</button><button class="btn pri sm" data-pf-rssave disabled>Save<span class="kbds"><kbd>↵</kbd></span></button></div>` : ""}</section>`;
    }

    /* ---------------- the profile of the people search, in its own structure ---------------- */
    /* a label of "Also in" takes the room the bar has; only when the bar is really full is it cut, at a word, ending in "…".
     The full need name stays in data-pf-full and in the label's tip. Measured on the drawn label (scrollWidth against clientWidth); nothing is stored. */
    function fitAlso(/** @type {ParentNode} */ root) {
      const es = [...root.querySelectorAll(".o01pf-also .e[data-pf-full]")],
        k = new Map(es.map(e => [e, (e.getAttribute("data-pf-full") || "").split(" ")]));
      es.forEach(e => {
        e.textContent = e.getAttribute("data-pf-full");
      });
      /* while a label is cut, the label with the most words left loses its last word (the longest gives way first), then all are measured again */
      for (let guard = 0; guard < 40; guard++) {
        if (!es.some(e => e.scrollWidth > e.clientWidth)) return;
        const e = es
          .filter(x => (k.get(x) || []).length > 1)
          .sort((a, b) => (k.get(b) || []).join(" ").length - (k.get(a) || []).join(" ").length)[0];
        if (!e) return;
        const w = (k.get(e) || []).slice(0, -1);
        k.set(e, w);
        e.textContent = w.join(" ").replace(/[\s,·&-]+$/, "") + "…";
      }
    }
    const span = (
      /** @type {number | string | null | undefined} */ f,
      /** @type {number | string | null | undefined} */ t
    ) => {
      const a = +(f || 0) || 0,
        now = t === "now",
        b = now ? YEAR : +(t || 0) || 0;
      if (!a && !b) return "";
      if (!a) return String(b);
      if (!b) return String(a);
      const n = b - a;
      return `${a} to ${now ? "today" : b} · ${n < 1 ? "under 1 year" : n === 1 ? "1 year" : n + " years"}`;
    };
    function marker(/** @type {App} */ K, /** @type {string | null | undefined} */ cid) {
      const plain = (/** @type {unknown} */ s) => K.esc(dec(s)),
        H = hitsOf(K, cid);
      if (!H) return { hl: plain, has: () => false };
      const ws = H.words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
      const re = new RegExp("(^|[^\\p{L}\\p{N}])((?:" + ws.join("|") + ")\\p{L}*)", "giu"),
        te = new RegExp("(^|[^\\p{L}\\p{N}])(?:" + ws.join("|") + ")", "iu");
      return {
        hl: (/** @type {unknown} */ s) => plain(s).replace(re, (x, a, b) => `${a}<mark class="o01pf-mk">${b}</mark>`),
        has: (/** @type {unknown} */ s) => te.test(dec(s))
      };
    }
    function profile(/** @type {App} */ K, /** @type {Person} */ p) {
      const cid = S.pick,
        H = hitsOf(K, cid) || { sec: SECS.slice(0, 0) },
        M = marker(K, cid),
        hl = M.hl,
        E = (/** @type {unknown} */ v) => K.esc(dec(v)),
        ini = (/** @type {string | null | undefined} */ s) => E(((s || "?").trim()[0] || "?").toUpperCase()),
        on = (/** @type {string} */ k) => H.sec.includes(k);
      const more = (/** @type {string} */ k) => S.more.has(k),
        none = `<p class="o01pf-none">Not on this profile</p>`;
      /* in About each sentence with a word of the criterion is one marked passage */
      const ps = (/** @type {string} */ s) =>
        dec(s)
          .split(/(?<=[.!?])\s+/)
          .map(t => (M.has(t) ? `<span class="o01pf-ps o01pf-hit">${hl(t)}</span>` : hl(t)))
          .join(" ");
      const about = p.summary || p.about;
      const text = (
        /** @type {string} */ k,
        /** @type {string | null | undefined} */ s,
        /** @type {number} */ n,
        /** @type {string} */ cl
      ) =>
        !s
          ? ""
          : `<p class="o01pf-tx ${more(k) || s.length <= n ? "" : cl}">${k === "about" && on("about") ? ps(s) : hl(s)}</p>${s.length > n ? `<a class="o01pf-more" data-pf-more="${k}">${more(k) ? "Show less" : "See more"}</a>` : ""}`;
      /** @type {{ co: string, r: [Position, number][] }[]} */
      const gs = [];
      (p.positions || []).forEach((x, i) => {
        const g = gs[gs.length - 1];
        if (g && x.company && g.co === x.company) g.r.push([x, i]);
        else gs.push({ co: x.company, r: [[x, i]] });
      });
      const rhit = (/** @type {Position} */ x) => on("exp") && M.has([x.title, x.industry, x.description].join(" "));
      const role = (/** @type {[Position, number]} */ [x, i], /** @type {boolean} */ inG) =>
        `<div class="o01pf-r ${rhit(x) ? "o01pf-hit" : ""}" data-pf-r="exp:${i}"><b>${hl(x.title)}</b>${inG ? "" : `<small class="o01pf-co">${E(x.company || "")}${x.industry ? ` · ${E(x.industry)}` : ""}</small>`}<small>${[span(x.from, x.to), x.location].filter(Boolean).map(E).join(" · ")}</small>${text("exp:" + i, x.description, 260, "cl3")}</div>`;
      const exp = gs
        .map(g => {
          const multi = g.r.length > 1;
          return `<div class="o01pf-g"><span class="tile t-soft">${ini(g.co)}</span><div class="o01pf-gb ${multi ? "multi" : ""}">${multi ? `<b class="o01pf-gc">${E(g.co)}</b><small>${E(span(g.r[g.r.length - 1][0].from, g.r[0][0].to))}${g.r[0][0].industry ? ` · ${E(g.r[0][0].industry)}` : ""}</small>` : ""}${g.r.map(r => role(r, multi)).join("")}</div></div>`;
        })
        .join("");
      const edu = (p.education || [])
        .map(
          (x, i) =>
            `<div class="o01pf-g"><span class="tile t-soft">${K.ic("graduation-cap")}</span><div class="o01pf-gb"><div class="o01pf-r ${on("edu") && M.has([x.degree, x.field, x.school].join(" ")) ? "o01pf-hit" : ""}"><b>${hl(x.school || "")}</b>${x.degree || x.field ? `<small class="o01pf-co">${[x.degree, x.field].filter(Boolean).map(hl).join(", ")}</small>` : ""}<small>${E(x.from && x.to ? `${x.from} to ${x.to}` : String(x.from || x.to || ""))}</small></div></div></div>`
        )
        .join("");
      const cert = (p.certifications || [])
        .map(
          x =>
            `<div class="o01pf-g"><span class="tile t-soft">${K.ic("award")}</span><div class="o01pf-gb"><div class="o01pf-r"><b>${hl(x.name)}</b>${x.by ? `<small class="o01pf-co">${E(x.by)}</small>` : ""}</div></div></div>`
        )
        .join("");
      const sk = p.skills || [],
        lg = p.languages || [];
      /** @param {boolean} [hit] */
      const sec = (
        /** @type {string} */ id,
        /** @type {string} */ t,
        /** @type {number} */ n,
        /** @type {string} */ body,
        hit
      ) =>
        `<section class="card o01pf-s ${hit ? "o01pf-hit" : ""}" data-sec="${id}"><h3>${t}${n ? `<span class="cntb">${n}</span>` : ""}</h3>${body || none}</section>`;
      const jump = `<nav class="o01pf-jump">${JUMP.map(([id, l]) => `<button data-pf-jump="${id}">${l}</button>`).join("")}<span class="sp"></span>${cid ? markBar(K, cid) : `<span class="o01pf-jh" data-tip="Pick a criterion to mark its passages">${K.ic("mouse-pointer-click")}<span>Pick a criterion to mark its passages</span></span>`}</nav>`;
      return `<div class="o01pf-prof">${jump}
      ${sec("about", "About", 0, text("about", about, 360, "cl5"))}
      ${sec("exp", "Experience", (p.positions || []).length, exp)}
      ${sec("edu", "Education", (p.education || []).length, edu)}
      ${sec("cert", "Licenses and certifications", (p.certifications || []).length, cert)}
      ${sec("skills", "Skills", sk.length, sk.length ? `<div class="o01pf-sk">${sk.map(s => `<span class="chip ${cid && M.has(s) ? "o01pf-skh" : ""}">${hl(s)}</span>`).join("")}</div>` : "")}
      ${sec("lang", "Languages", lg.length, lg.length ? `<div class="o01pf-lg">${lg.map(l => `<div class="${on("lang") && M.has(l.name) ? "o01pf-hit" : ""}"><b>${hl(l.name)}</b><small>${E(LV[l.level || ""] || l.level || "")}</small></div>`).join("")}</div>` : "")}</div>`;
    }
    /* fix2: the name of the marked criterion is the active filter; it reads in full, on two lines when its line is too short. */
    const markBar = (/** @type {App} */ K, /** @type {string | null | undefined} */ cid) => {
      const c = data(K).model.crit.find(x => x.id === cid);
      return `<span class="o01pf-mb">${K.ic("highlighter")}<b>${K.esc(c ? c.name : "")}</b><span class="num" data-pf-hits>passages</span><button data-pf-hitnav="-1" data-tip="Previous passage">${K.ic("chevron-up")}</button><button data-pf-hitnav="1" data-tip="Next passage">${K.ic("chevron-down")}</button><button data-pf-pick="${cid}" data-tip="Clear the marks">${K.ic("x")}</button></span>`;
    };

    /* ---------------- the right column ---------------- */
    /* The judge answers come from data.js (v3-data, 4 Dec 16:48): it asks in the background and sends the window event "app:readings" { id }.
     This screen only listens: for the person shown it redraws the score button of the head and, on the Score tab, the cards, in place:
     no full redraw, no entrance animation, the page and the column keep their scroll, an open card stays open (its state lives in the alt-11 script). */
    function onReadings(/** @type {Event} */ e) {
      const K = APP,
        page = document.querySelector(".o01pf-page");
      if (!K || !page || !(e instanceof CustomEvent) || !e.detail) return;
      const p = cur(K);
      if (!p || e.detail.id !== p.id) return;
      const X = data(K),
        R = ranked(K),
        box = document.createElement("div");
      box.innerHTML = head(K, X, p, R);
      const nb = box.querySelector(".o01pf-sc"),
        ob = page.querySelector(".o01pf-sc");
      if (nb && ob) ob.replaceWith(nb);
      const pane = page.querySelector("[data-pf-pane]");
      if (pane && S.tab === "score") {
        const t = pane.scrollTop;
        pane.innerHTML = scoreTab(K, X, p);
        pane.scrollTop = t;
      }
      if (K.icons) K.icons(); /* the patched parts draw their icons too */
      const nh = page.querySelectorAll(".o01pf-prof .o01pf-hit").length;
      page.querySelectorAll("[data-pf-hits]").forEach(x => {
        x.textContent = nh ? plural(nh, "passage") : "No passage found";
      });
    }
    window.addEventListener("app:readings", onReadings);
    function scoreTab(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      if (X.scoreOf(p) == null) return `<div class="o01pf-empty o01pf-nosc">${X.critLine()}</div>`;
      return O01SCOREALT(K, X, p, { EV, yn, dec });
    }
    function activity(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      const i = K.idx(p),
        s0 = pst0(K, p),
        n = X.open,
        b = me(n),
        rk = ranked(K).indexOf(p),
        boo = rk % 3 === 1,
        src = X.searches[boo ? 1 : 0];
      if (X.real) {
        const ev = rec(K, p)
          .act.filter((/** @type {string[]} */ a) => a[2] !== "Scored again by AI")
          .map((/** @type {string[]} */ a) => [a[0], a[1], K.esc(a[2]), K.esc(a[3]), when(a[4])]);
        return ev.length
          ? `<div class="o01pf-lab"><b>Activity in this need</b><span class="cntb">${ev.length}</span></div><ol class="o01pf-tl">${ev.map(([ic, t, a, s, d]) => `<li><span class="o01pf-dot t-${t}">${K.ic(ic)}</span><div><b>${a}</b><small>${s}</small></div><time>${d}</time></li>`).join("")}</ol>`
          : `<div class="o01pf-empty">${K.ic("history")}<b>No activity yet in this need</b><small>A status, a note or a message you make here shows in this list.</small></div>`;
      }
      const ev = [
        ...rec(K, p)
          .act.filter((/** @type {string[]} */ a) => a[2] !== "Scored again by AI")
          .map((/** @type {string[]} */ a) => [a[0], a[1], K.esc(a[2]), K.esc(a[3]), when(a[4])]),
        ...(s0 >= 5
          ? [
              [
                "file-check-2",
                "info",
                `Sent to the client`,
                `${K.esc(n.client)}, by ${K.esc(b.n)}`,
                "3 December, 11:20"
              ]
            ]
          : []),
        ...(s0 >= 4 ? [["video", "good", "Interview held", "45 minutes, video call", "2 December, 16:00"]] : []),
        ...(s0 >= 3
          ? [
              [
                "reply",
                "warn",
                `${AW.stage(3)} in ${APPSERVICE.search}`,
                "Stopped the sequence at step 2 of 3",
                "3 December, 18:04"
              ]
            ]
          : []),
        ...(s0 >= 2
          ? [
              [
                "send",
                "sky",
                "Invitation sent with a note",
                `Sequence ${APPSERVICE.networkHead} first touch, step 1 of 3`,
                "2 December, 09:30"
              ],
              [
                "workflow",
                "mute",
                `Added to the sequence ${APPSERVICE.networkHead} first touch`,
                `By ${K.esc(b.n)}`,
                "2 December, 09:28"
              ]
            ]
          : []),
        ...(s0 >= 1
          ? [["bookmark", "ink", `Status changed to ${AW.stage(1)}`, `By ${K.esc(b.n)}`, "1 December, 09:12"]]
          : []),
        ...(X.scoreOf(p) == null
          ? []
          : [
              [
                "target",
                "mute",
                `Scored ${X.scoreOf(p)} by ${K.esc(APPBRAND.name)}`,
                "Passes the 2 must-haves, 3 criteria scored",
                boo ? "1 December, 14:01" : "1 December, 07:01"
              ]
            ]),
        [
          src.ic,
          "mute",
          `Found by the search ${K.esc(O01SNAME ? O01SNAME(src) : src.name)}`,
          boo ? "Already in the CRM since " + (2021 + (i % 4)) : `${src.found} people in that run`,
          boo ? "1 December, 14:00" : "1 December, 07:00"
        ]
      ];
      return `<div class="o01pf-lab"><b>Activity in this need</b><span class="cntb">${ev.length}</span></div><ol class="o01pf-tl">${ev.map(([ic, t, a, s, d], j) => `<li class="${j < rec(K, p).act.length ? "new" : ""}"><span class="o01pf-dot t-${t}">${K.ic(ic)}</span><div><b>${a}</b><small>${s}</small></div><time>${d}</time></li>`).join("")}</ol>`;
    }
    const cmpBox = (
      /** @type {App} */ K,
      /** @type {Person} */ p,
      /** @type {number} */ i,
      /** @type {string | null | undefined} */ draft
    ) =>
      `<div class="o01pf-cmp"><div class="o01pf-cmh">${K.ic("sparkles")}<span>Draft by ${K.esc(APPBRAND.name)}</span><span class="sp"></span>${langSw(K, p)}<button class="btn icon sm" data-pf-write aria-label="Write a message" data-tip="${S.aiBusy === i ? "Writing" : `Write a message with ${K.esc(APPBRAND.name)} AI`}">${K.ic(S.aiBusy === i ? "loader" : "wand-sparkles")}</button><span class="chip sm o01pf-from" data-tip="From your ${APPSERVICE.networkName}">${K.ic("message-square")}<span>From your ${APPSERVICE.networkName}</span></span></div><textarea data-pf-draft rows="3">${K.esc(draft)}</textarea>${S.draftSample && S.draft != null && AiSampleLine ? AiSampleLine.html(true) : ""}<div class="o01pf-cmf"><small class="muted">${K.ic("flask-conical")}Dry run: nothing leaves ${K.esc(APPBRAND.name)}${S.aiNoMsg === i || (S.draftSample && S.draft) ? ` · <b class="o01pf-ain" data-pf-aino>${AINO}</b>` : ""}</small><span class="sp"></span><button class="btn sm pri" data-pf-send>${K.ic("send")}Send</button></div></div>`;
    /* The person's conversation in the saved document x.inbox: the entry under the person's id ({ seq: { name, done, stoppedOnReply },
     replies: [{ from, text, at }], dry: [{ t, at }] }), or an entry of the Inbox's own list (c) made with this person (who "id:<p.id>"). */
    /** @returns {InboxDoc} */
    const inbox = () => {
      const I = O01INBOX,
        K = APP;
      try {
        if (I?.waitingIds && K) I.waitingIds(K);
      } catch (e) {
        /* the Inbox draws its own error */
      }
      return AppStore.get("x.inbox", () => ({ c: {} }), 1);
    };
    const threadOf = (/** @type {Person} */ p) => {
      const D = p && p.id != null ? inbox() : null;
      if (!D || typeof D !== "object") return null;
      const own = Reflect.get(D, p.id); /* a conversation kept under the person's own id */
      if (Array.isArray(own?.replies)) return own;
      return Object.values(D.c || {}).find(x => x && x.who === "id:" + p.id && Array.isArray(x.replies)) || null;
    };
    function thread(
      /** @type {App} */ K,
      /** @type {Person} */ p,
      /** @type {Thread} */ th,
      /** @type {string | null | undefined} */ draft
    ) {
      const f = K.esc(K.first(p)),
        q = th.seq || {},
        done = Math.max(0, Number(q.done) || 0),
        dry = Array.isArray(th.dry) ? th.dry : [];
      /** @type {{ them?: boolean, t?: string, at?: string }[]} */
      const msgs = [
        ...th.replies.filter(r => r?.text).map(r => ({ them: true, t: r.text, at: r.at })),
        ...dry.map(x => ({ t: typeof x === "string" ? x : x.t, at: typeof x === "string" ? undefined : x.at }))
      ].sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
      const steps = Array.from(
        { length: done },
        (_, j) => `<span class="on" data-tip="Step ${j + 1}: done"><i>${K.ic("check")}</i></span>`
      ).concat(
        q.stoppedOnReply ? [`<span class="x" data-tip="Stopped on the reply"><i>${K.ic("minus")}</i></span>`] : []
      );
      return `${q.name ? `<div class="o01pf-seqh" data-pf-thseq><span class="tile sm t-soft">${K.ic("workflow")}</span><span class="t"><b>${K.esc(q.name)}</b><small>${plural(done, "step")} done${q.stoppedOnReply ? ", stopped on the reply" : ""}</small></span><div class="o01pf-stp">${steps.join("<u></u>")}</div></div>` : ""}
      <div class="o01pf-th">${
        msgs
          .map(m =>
            m.them
              ? `<div class="o01pf-msg them">${K.av(p, 26)}<div><p>${K.esc(m.t)}</p><small>${K.esc(when(m.at))}</small></div></div>`
              : `<div class="o01pf-msg me dry"><p>${K.esc(m.t)}</p><small>${K.ic("flask-conical")}Not sent: dry run. Would go from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}</small></div>`
          )
          .join("") || `<div class="o01pf-empty">${K.ic("message-square-dashed")}<b>No message with ${f} yet</b></div>`
      }</div>
      ${cmpBox(K, p, K.idx(p), draft)}`;
    }
    function messages(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      const i = K.idx(p),
        s0 = pst0(K, p),
        n = X.open,
        f = K.esc(K.first(p)),
        pos = (p.positions || [])[0] || {},
        R0 = rec(K, p),
        sent = R0.sent.map((/** @type {string | { t: string }} */ x) => (typeof x === "string" ? x : x.t));
      if (!canC(K, p))
        return `<div class="o01pf-empty" data-pf-dnc>${K.ic("ban")}<b>Do not contact</b><small>The CRM marks ${f} as "Do not contact". ${K.esc(APPBRAND.name)} offers no message, sequence or send for this person.</small></div>`;
      const th = threadOf(p);
      if (th)
        return thread(
          K,
          p,
          th,
          S.draft != null ? S.draft : th.draft != null ? th.draft : R0.draft != null ? R0.draft : ""
        );
      if (X.real && s0 >= 2)
        return `<div class="o01pf-th">${sent.map(t => `<div class="o01pf-msg me dry"><p>${K.esc(t)}</p><small>${K.ic("flask-conical")}Not sent: dry run. Would go from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}</small></div>`).join("") || `<div class="o01pf-empty">${K.ic("message-square-dashed")}<b>No message in ${K.esc(APPBRAND.name)} yet</b><small>Messages sent from ${K.esc(APPBRAND.name)} show here.</small></div>`}</div>${s0 >= 3 ? cmpBox(K, p, i, S.draft != null ? S.draft : R0.draft != null ? R0.draft : "") : ""}`;
      if (s0 < 2 && R0.seq == null)
        return `<div class="o01pf-empty">${K.ic("message-square-dashed")}<b>No message yet</b><small>Add ${f} to a sequence. Each step is shown here before it goes.</small><button class="btn pri" data-pf-seq>${K.ic("workflow")}Add to a sequence</button></div>`;
      /* a real person in a sequence: only what is stored for them; no step has written a message yet, so the plain empty state */
      if (s0 < 2 && X.real) {
        const q = SEQS[R0.seq ?? 0] || SEQS[0];
        return `<div class="o01pf-seqh"><span class="tile sm t-soft">${K.ic(q[1])}</span><span class="t"><b>${K.esc(q[0])}</b><small>Added to this sequence</small></span></div>
      <div class="o01pf-empty" data-pf-nomsg>${K.ic("message-square-dashed")}<b>No message in ${K.esc(APPBRAND.name)} yet</b><small>Each step is shown here when the sequence writes it.</small></div>`;
      }
      if (s0 < 2) {
        const q = SEQS[R0.seq ?? 0] || SEQS[0];
        return `<div class="o01pf-seqh"><span class="tile sm t-soft">${K.ic(q[1])}</span><span class="t"><b>${K.esc(q[0])}</b><small>Step 1 of ${q[2].split(" ")[0]} is ready</small></span></div>
      <div class="o01pf-msg me dry"><p>Hello ${f}, I work with infrastructure owners in Belgium on contract and claim roles. Your path at ${K.esc(dec(pos.company || "your company"))} caught my eye. Glad to connect.</p><small>${K.ic("flask-conical")}Not sent: dry run. Would go from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}</small></div>`;
      }
      const replied = s0 >= 3,
        steps = [
          ["Invitation with a note", "2 December"],
          ["Message", "3 December"],
          ["Follow-up", replied ? "Stopped" : "5 December"]
        ];
      const draft =
        S.draft != null
          ? S.draft
          : R0.draft != null
            ? R0.draft
            : `Thank you ${K.first(p)}. Thursday at 17:30 works for me. The daily rate range is one of the first things I will share. Speak soon.`;
      return `<div class="o01pf-seqh"><span class="tile sm t-soft">${K.ic("message-square")}</span><span class="t"><b>${APPSERVICE.networkHead} first touch</b><small>${replied ? "Stopped on the reply" : "Step 2 of 3 sent"}</small></span><div class="o01pf-stp">${steps.map(([l, d], j) => `<span class="${j < 2 ? "on" : replied ? "x" : ""}" data-tip="${l}: ${d}"><i>${j < 2 ? K.ic("check") : replied ? K.ic("minus") : j + 1}</i></span>`).join("<u></u>")}</div></div>
      <div class="o01pf-th"><div class="o01pf-day">2 December</div>
        <div class="o01pf-msg me"><em>Invitation with a note</em><p>Hello ${f}, I work with infrastructure owners in Belgium on contract and claim roles. Your path at ${K.esc(dec(pos.company || "your company"))} caught my eye. Glad to connect.</p><small>${K.ic("check-check")}Accepted 2 December, 21:15</small></div>
        <div class="o01pf-day">3 December</div>
        <div class="o01pf-msg me"><em>Message, step 2</em><p>Thanks for connecting, ${f}. A client team in grid projects needs a ${K.esc(n.need)} from January. Your claims work looks close to it. Open to 15 minutes this week?</p><small>${K.ic("check-check")}Read 3 December, 17:50</small></div>
        ${replied ? `<div class="o01pf-msg them">${K.av(p, 26)}<div><p>Hello, thank you for reaching out. I am open to hear more. Can we speak Thursday after 17:00? I would like to know the daily rate range first.</p><small>3 December, 18:04</small></div></div>` : ""}
        ${sent.map(t => `<div class="o01pf-msg me dry"><p>${K.esc(t)}</p><small>${K.ic("flask-conical")}Not sent: dry run. Would go from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}</small></div>`).join("")}</div>
      ${replied ? cmpBox(K, p, i, draft) : ""}`;
    }
    function crm(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      if (X.real) return realCrm(K, X, p);
      const i = K.idx(p),
        n = X.open,
        b = me(n),
        pos = (p.positions || [])[0] || {},
        made = rec(K, p).bo,
        old = !made && ranked(K).indexOf(p) % 3 === 1,
        has = inB(K, p),
        E = (/** @type {string} */ v) => K.esc(dec(v));
      /** @param {string} [ic] */
      const f = (/** @type {string} */ l, /** @type {string} */ v, ic) =>
        `<div><small>${ic ? K.ic(ic) : ""}${l}</small><b class="e" data-tip="${K.esc(String(v).replace(/<[^>]+>/g, ""))}">${v}</b></div>`;
      const fields = [
        ["Name", E(p.name)],
        ["Current title", E(pos.title || "Not stated")],
        ["Company", E(pos.company || "Not stated")],
        ["Place", E(K.city(p) || "Not stated")],
        ["Languages", (p.languages || []).length + " listed"],
        ["Source", has && old ? "CRM, earlier search" : `${APPSERVICE.searchHead}, via ${K.esc(APPBRAND.name)}`]
      ];
      if (!has)
        return `<div class="o01pf-bh"><span class="tile t-soft">${K.ic("database")}</span><span class="t"><b>Not in the CRM yet</b><small>${K.esc(APPBRAND.name)} would create this candidate record</small></span><span class="sp"></span><span class="o01pf-smp" data-tip="The CRM is not connected: this record is sample data">sample</span></div>
      <div class="o01pf-bf pre">${fields.map(([l, v]) => f(l, v)).join("")}</div>
      <div class="o01pf-bn">${K.ic("info")}<span>The score, the status in this need and the readings of each criterion go with it.</span></div>
      <button class="btn pri o01pf-wide" data-pf-crm>${K.ic("plus")}Add to the CRM</button>`;
      const id = "CAND-" + (40210 + i * 137),
        since = made ? "Today" : old ? "March " + (2021 + (i % 4)) : "3 December";
      return `<div class="o01pf-bh"><span class="tile t-ink">${K.ic("database")}</span><span class="t"><b>Candidate record</b><small><span class="num">${id}</span> · ${made ? "created just now by you" : "in the CRM since " + since}</small></span><span class="sp"></span><span class="o01pf-smp" data-tip="The CRM is not connected: this record is sample data">sample</span><button class="btn sm" data-pf-bopen data-tip="Open in the CRM: sample, the CRM is not connected">${K.ic("external-link")}<span class="o01pf-lbl">Open in the CRM</span></button></div>
      <div class="o01pf-bf">${fields.map(([l, v]) => f(l, v)).join("")}${f("Availability", made ? "Not stated" : "From 2 January")}${f("Daily rate wished", made ? "Not stated" : "650 to 720 EUR")}${f("Owner", K.esc(b.n))}${f("Status in the CRM", old ? "Candidate, presented before" : "Candidate")}</div>
      <div class="o01pf-lab"><b>Documents</b></div><div class="o01pf-docs"><span class="chip">${K.ic("file-text")}CV ${made ? `from ${APPSERVICE.search}, generated` : old ? "2023, uploaded" : `from ${APPSERVICE.search}, generated`}</span>${old ? `<span class="chip">${K.ic("file-text")}Interview notes 2023</span>` : ""}</div>
      <div class="o01pf-lab"><b>History in the CRM</b></div><ol class="o01pf-tl sm">${(old
        ? [
            [
              "file-check-2",
              "Presented to a rail operator",
              "Project controls role, not retained",
              "June " + (2022 + (i % 3))
            ],
            ["video", "Interview with the firm", "Notes in the file", "May " + (2022 + (i % 3))],
            ["user-plus", "Record created", "From an application", "March " + (2021 + (i % 4))]
          ]
        : [
            [
              "user-plus",
              "Record created",
              made ? `By you, from ${K.esc(APPBRAND.name)}` : `By ${K.esc(APPBRAND.name)}, sent to the client`,
              made ? "Just now" : "3 December"
            ]
          ]
      )
        .map(
          ([ic, a, s, d]) =>
            `<li><span class="o01pf-dot t-mute">${K.ic(ic)}</span><div><b>${a}</b><small>${s}</small></div><time>${d}</time></li>`
        )
        .join("")}</ol>`;
    }
    const DAYF = (/** @type {string | number | null | undefined} */ v) => {
      const t = v ? new Date(v) : null;
      return t && !isNaN(t.getTime())
        ? t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
        : null;
    };
    function loadHist(/** @type {App} */ K, /** @type {string | number} */ id) {
      const X = data(K);
      S.hist[id] = { st: "wait" };
      Promise.resolve()
        .then(() => X.crm.history(id))
        .then(r => {
          S.hist[id] =
            !r || r.available === false
              ? { st: "off", reason: String(r?.reason || "no answer") }
              : { st: "ok", lines: (Array.isArray(r.history) ? r.history : []).slice(0, 50) };
        })
        .catch(e => {
          S.hist[id] = { st: "off", reason: String(e?.message || e) };
        })
        .finally(() => {
          const pn = document.querySelector(".o01pf-page [data-pf-pane]"),
            p = cur(K);
          if (pn && S.tab === "crm" && p?.bo && p.bo.id === id) {
            const t = pn.scrollTop;
            pn.innerHTML = realCrm(K, data(K), p);
            if (K.icons) K.icons();
            pn.scrollTop = t;
          }
        });
    }
    function realCrm(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      const E = (/** @type {string} */ v) => K.esc(dec(v)),
        pos = (p.positions || [])[0] || {},
        bo = p.bo || null;
      const f = (/** @type {string} */ l, /** @type {string} */ v) =>
          `<div><small>${l}</small><b class="e" data-tip="${K.esc(String(v).replace(/<[^>]+>/g, ""))}">${v}</b></div>`,
        ns = "Not stated";
      if (!bo?.id) {
        cwAsk(K);
        const fs = cwFields(p),
          on = cwOn() && !S.cwBusy;
        return `<div class="o01pf-bh"><span class="tile t-soft">${K.ic("database")}</span><span class="t"><b>Not in the CRM yet</b><small>${K.esc(APPBRAND.name)} would create this candidate record</small></span></div>
      <div class="o01pf-bf pre">${f("Name", E(fs.name || ns))}${f("Current title", E(fs.title || ns))}${f("Company", E(fs.company || ns))}${f("Place", E(fs.place || ns))}${f("Source", `${APPSERVICE.searchHead}, via ${K.esc(APPBRAND.name)}`)}</div>
      ${cwOn() ? "" : `<div class="o01pf-bn">${K.ic("info")}<span>${K.esc(cwWhy())}. A person found in ${APPSERVICE.search} stays in ${K.esc(APPBRAND.name)} only.</span></div>`}
      <button class="btn pri o01pf-wide" ${on ? "data-pf-crm" : `disabled data-tip="${K.esc(S.cwBusy ? "Writing to the CRM" : cwWhy())}"`}>${K.ic(S.cwBusy ? "loader" : "plus")}Add to the CRM</button>`;
      }
      const num = String(bo.id).split(":").pop(),
        st = bo.state?.label ? bo.state.label : ns,
        since = DAYF(bo.since),
        kind = bo.kind === "consultant" ? "Consultant" : bo.kind === "candidate" ? "Candidate" : ns;
      const h = S.hist[bo.id];
      if (!h) loadHist(K, bo.id);
      const hist =
        !h || h.st === "wait"
          ? `<p class="muted o01pf-hw">${K.ic("loader")}Reading the history in the CRM</p>`
          : h.st === "off"
            ? `<div class="o01pf-bn" data-pf-boff>${K.ic("circle-alert")}<span>The CRM did not answer: ${K.esc(h.reason)}</span><span class="sp"></span><button class="btn sm" data-pf-hist>${K.ic("refresh-cw")}Try again</button></div>`
            : h.lines.length
              ? `<ol class="o01pf-tl sm" data-pf-hl>${h.lines.map(x => `<li><span class="o01pf-dot t-mute">${K.ic("history")}</span><div><b>${K.esc(x.type?.label || "Action")}</b>${x.text ? `<small>${K.esc(x.text)}</small>` : ""}</div><time>${K.esc(DAYF(x.date) || "")}</time></li>`).join("")}</ol>`
              : `<p class="muted o01pf-hw">No history in the CRM for this person</p>`;
      return `<div class="o01pf-bh"><span class="tile t-ink">${K.ic("database")}</span><span class="t"><b>${kind === "Consultant" ? "Consultant record" : "Candidate record"}</b><small><span class="num" data-pf-bno>${K.esc(num)}</span>${since ? ` · in the CRM since ${K.esc(since)}` : ""}</small></span></div>
      <div class="o01pf-bf">${f("Name", E(p.name || ns))}${f("Current title", E(pos.title || p.headline || ns))}${f("Company", E(pos.company || ns))}${f("Place", E(K.city(p) || p.location || ns))}${f("Languages", (p.languages || []).length ? (p.languages || []).length + " listed" : ns)}${f("Source", "CRM")}${f("Availability", K.esc(bo.availability != null && bo.availability !== "" ? String(bo.availability) : ns))}${f("Owner", K.esc(bo.owner?.name ? bo.owner.name : ns))}${f("Status in the CRM", K.esc(st))}</div>
      <div class="o01pf-lab"><b>History in the CRM</b></div>${hist}`;
    }
    /* The team notes on a person live in the document ui.person, field notes, under the key the Person page uses (nkey there: in real mode
     the CRM id or "id:<p.id>", else the place in K.P), each { t, at, by }; an entry under the plain p.id and the older notes kept on the
     person (p.pf, rec().notes) are read too. by is a name, or { userId, email, name } of the person who wrote it. */
    const UPN = () => {
      /** @type {UpDoc} */
      const d = AppStore.get("ui.person", { add: {}, out: {}, sc: {}, notes: {}, ch: "all" }, 1);
      d.notes = d.notes && typeof d.notes === "object" ? d.notes : {};
      return d;
    };
    const nkey = (/** @type {App} */ K, /** @type {Person} */ p) =>
      !data(K).real ? K.idx(p) : p.bo?.id ? p.bo.id : p.id != null && p.id !== "" ? "id:" + p.id : "place:" + K.idx(p);
    const ini2 = (/** @type {unknown} */ s) =>
      String(s || "?")
        .split(/[\s@._-]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0].toUpperCase())
        .join("") || "?";
    const isMe = (/** @type {NoteBy | null | undefined} */ by) => {
      const m = AppStore?.me();
      if (!m || !by || typeof by !== "object") return false;
      return by.userId != null && m.userId != null
        ? String(by.userId) === String(m.userId)
        : !!by.email && !!m.email && String(by.email).toLowerCase() === String(m.email).toLowerCase();
    };
    const author = (/** @type {Need} */ n, /** @type {string | NoteBy | null | undefined} */ by) => {
      if (by == null) return me(n);
      if (typeof by === "string") {
        const b = n.own.find(o => o.n === by);
        return b || { n: by, i: ini2(by) };
      }
      if (isMe(by)) return me(n);
      const mail = String(by.email || "").toLowerCase(),
        team = (TEAM?.members || []).concat(n.own),
        b = team.find(o => o && (by.name ? o.n === by.name : mail && String(o.email || "").toLowerCase() === mail));
      const nm = b ? b.n : by.name || (mail ? mail.split("@")[0] : "A colleague");
      return b ? { ...b, me: false } : { n: nm, i: ini2(nm) };
    };
    const notesOf = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) => {
      const D = UPN().notes,
        seen = new Set();
      /** @type {{ w: Member, t: string, at: string | undefined, d: string }[]} */
      const out = [];
      [
        ...(D[nkey(K, p)] || []),
        ...(p.id != null && String(p.id) !== String(nkey(K, p)) ? D[p.id] || [] : []),
        ...rec(K, p).notes
      ].forEach((/** @type {UpNote} */ x) => {
        const t = typeof x === "string" ? x : x && (x.t || x.text);
        if (!t) return;
        const at = typeof x === "string" ? undefined : x.at,
          k = t + "|" + (at || "");
        if (seen.has(k)) return;
        seen.add(k);
        const by = x && typeof x === "object" ? x.by : null;
        out.push({ w: author(X.open, by), t, at, d: at ? when(at) : "Just now" });
      });
      return out.sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
    };
    function notes(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      const i = K.idx(p),
        n = X.open,
        own = n.own,
        a = own[0],
        b = own[1] || own[0],
        mine = notesOf(K, X, p);
      /** @type {[Member, string, string][]} */
      const base = X.real
        ? []
        : [
            [
              b,
              `Spoke 10 minutes with ${K.first(p)} in 2023 for another role. Clear French. Dutch to check before we present.`,
              "2 December, 10:05"
            ],
            [a, "Ask the notice period first. The client wants someone from January.", "1 December, 16:40"]
          ];
      const empty =
        X.real && !mine.length
          ? `<div class="o01pf-empty">${K.ic("sticky-note")}<b>No note yet</b><small>Notes typed here are seen by the team. Nothing is read from the CRM.</small></div>`
          : "";
      /** @type {[Member, string, string, boolean?][]} */
      const all = [
        ...mine.map(/** @returns {[Member, string, string, boolean]} */ x => [x.w, x.t, x.d, true]),
        ...base
      ];
      return `<div class="o01pf-cmp note"><textarea data-pf-note rows="2" placeholder="Write a note for the team"></textarea><div class="o01pf-cmf"><small class="muted">${K.ic("users-round")}Seen by the ${K.esc(n.team)} team</small><span class="sp"></span><button class="btn sm pri" data-pf-addnote>${K.ic("plus")}Add the note</button></div></div>
      <div class="o01pf-lab"><b>Notes</b><span class="cntb" data-pf-nn>${all.length}</span></div>
      ${empty}<div class="o01pf-notes">${all.map(([w, t, d, nw]) => `<div class="o01pf-note ${nw ? "new" : ""}">${K.bfaces([w], 26)}<div><div class="o01pf-h"><b>${K.esc(w.n)}${w.me ? " (you)" : ""}</b><time>${d}</time></div><p>${K.esc(t)}</p></div></div>`).join("")}</div>`;
    }
    function side(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      const i = K.idx(p),
        s0 = pst0(K, p),
        th = threadOf(p),
        /** @type {{ [tab: string]: number }} */
        cnt = th
          ? {
              messages: th.replies.length + (Array.isArray(th.dry) ? th.dry.length : 0),
              notes: notesOf(K, X, p).length + (X.real ? 0 : 2),
              activity: 0
            }
          : X.real
            ? { messages: rec(K, p).sent.length, notes: notesOf(K, X, p).length, activity: 0 }
            : {
                messages: s0 >= 3 ? 3 + rec(K, p).sent.length : s0 >= 2 ? 2 : rec(K, p).seq != null ? 1 : 0,
                notes: 2 + notesOf(K, X, p).length,
                activity: 0
              };
      const body =
        S.tab === "activity"
          ? activity(K, X, p)
          : S.tab === "messages"
            ? messages(K, X, p)
            : S.tab === "crm"
              ? crm(K, X, p)
              : S.tab === "notes"
                ? notes(K, X, p)
                : scoreTab(K, X, p);
      return `<aside class="card o01pf-side"><div class="tabs o01pf-tabs">${TABS.map(([id, l, ic]) => `<button class="tab ${S.tab === id ? "on" : ""}" data-pf-tab="${id}">${K.ic(ic)}${l}${cnt[id] ? `<span class="cnt">${cnt[id]}</span>` : ""}${id === "crm" && inB(K, p) ? `<i class="o01pf-tdot"></i>` : ""}</button>`).join("")}</div><div class="o01pf-pane t-${S.tab}" data-pf-pane>${body}</div></aside>`;
    }
    function sheet(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person} */ p) {
      if (!S.sheet) return "";
      const f = K.esc(K.first(p)),
        pos = (p.positions || [])[0] || {},
        q = SEQS[S.sq];
      return `<div class="o01ov" data-pf-ov><div class="o01sheet o01pf-sheet"><header><span class="tile sm t-soft">${K.ic("workflow")}</span><h2>Add ${f} to a sequence</h2><span class="sp"></span><button class="btn icon sm" data-pf-shut data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01pf-sqb"><div class="o01pf-sql">${SEQS.map(([l, ic, d, t], j) => `<button class="${S.sq === j ? "on" : ""}" data-pf-sq="${j}"><span class="tile sm t-soft">${K.ic(ic)}</span><span class="t"><b>${l}</b><small>${d}</small><em>${t}</em></span>${S.sq === j ? K.ic("circle-check") : ""}</button>`).join("")}</div>
        <div class="o01pf-sqp"><small class="o01pf-k">Step 1, written for ${f}</small><div class="o01pf-msg me dry"><p>Hello ${f}, I work with infrastructure owners in Belgium on contract and claim roles. Your path at ${K.esc(dec(pos.company || "your company"))} caught my eye. Glad to connect.</p><small>${K.ic("flask-conical")}Not sent: dry run. Would go from ${q[1] === "mail" ? `your ${APPSERVICE.emailName}` : `your ${APPSERVICE.networkName}`} at ${O01CLOCK.todayIn(10)}</small></div>
          <div class="o01pf-bn">${K.ic("info")}<span>A reply stops the sequence. Each later step waits for your approval.</span></div></div></div>
      <footer><span class="muted">${K.ic("flask-conical")}Dry run: nothing is sent</span><span class="sp"></span><button class="btn" data-pf-shut>Cancel</button><button class="btn pri" data-pf-sqok>${K.ic("check")}Add to ${K.esc(q[0])}</button></footer></div></div>`;
    }

    /* ---------------- actions ---------------- */
    const log = (/** @type {App} */ K, /** @type {Person} */ p, /** @type {string[]} */ a) => {
      a[4] = now();
      rec(K, p, 1).act.unshift(a);
      put(K);
    };
    function setStatus(/** @type {App} */ K, /** @type {Person} */ p, /** @type {number} */ j) {
      const i = K.idx(p),
        was = pst(K, p);
      const r = rec(K, p, 1);
      /* The keep or reject decision is also the person's own mark in K.D (kept, skipped), so the other screens read it. */
      if (j < 0) {
        r.out = true;
        p.skipped = true;
        log(K, p, ["ban", "bad", "Out of this need", "By you", "Just now"]);
      } else {
        r.out = false;
        r.st = j;
        p.skipped = false;
        if (j >= 1 && !p.kept) {
          p.kept = true;
          if (!p.stage) p.stage = AW.KEY.sourced;
        }
        log(K, p, [
          SIC[j],
          STONE[j],
          `Status changed to ${STEPS[j]}`,
          was < 0 ? "By you, back in the need" : `By you, was ${STEPS[was]}`,
          "Just now"
        ]);
      }
    }
    /* a reason with each Select and each Skip (reason.js): the line opens under the row of buttons; nothing changes before it is saved */
    function rsSave(/** @type {App} */ K, /** @type {Person} */ p) {
      const r = S.rs,
        L = S.rsLine,
        RS = O01REASON;
      if (!r || !L || !RS?.valid(L.get())) return;
      RS.save(data(K).open, p, r.kind, L.get());
      S.rs = null;
      if (r.kind === "yes") {
        setStatus(K, p, 1);
        K.toast(`${K.first(p)} selected for this need, with your reason`);
        again(K);
      } else {
        setStatus(K, p, -1);
        K.toast(`${K.first(p)} skipped, with your reason. Next person`);
        if (!move(K, 1)) again(K);
      }
    }
    const cur = (/** @type {App} */ K) => {
      const R = ranked(K);
      return K.P[S.pi ?? -1] || R[0];
    };
    function move(/** @type {App} */ K, /** @type {number} */ d) {
      const R = ranked(K),
        i = R.indexOf(cur(K)),
        j = Math.max(0, Math.min(R.length - 1, i + d));
      if (j === i) return false;
      S.pi = K.idx(R[j]);
      S.pick = null;
      S.menu = false;
      S.draft = null;
      S.more = new Set();
      S.hello = true;
      again(K, { fresh: true });
      return true;
    }

    reg("o01-profile", {
      title: "Person",
      icon: "user",
      nav: "o01-need",
      states: [
        ["loaded", "The full profile"],
        ["evidence", "A criterion picked, its passages marked"],
        ["messages", "Messages"],
        ["crm", "A person already in the CRM"],
        ["notes", "Notes"],
        ["next", "The next person"]
      ],
      crumbs: (/** @type {App} */ K) => {
        const X = data(K),
          n = X.open,
          p = cur(K);
        if (!n || !p) return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}<b>Person</b>`;
        return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}<a data-go="o01-need">${K.esc(n.need)}</a>${K.ic("chevron-right")}<a data-go="o01-need">People</a>${K.ic("chevron-right")}<b>${K.esc(p.short)}</b>`;
      },
      acts: (/** @type {App} */ K) =>
        `<button class="btn" data-go="o01-need" data-tip="Back to the people of the need, the person beside the table">${K.ic("minimize-2")}<span class="lbl">Side panel</span></button><button class="btn" data-go="o01-criteria">${K.ic("list-checks")}<span class="lbl">Criteria</span></button>`,
      html(/** @type {App} */ K, /** @type {string} */ st0) {
        const X = data(K),
          st = st0 || "loaded",
          R = ranked(K);
        if (st !== S.last) {
          S.last = st;
          const a = K.arg("p"),
            base = a != null && K.P[+a] ? K.P[+a] : K.P[3] || R[0];
          S.pi = K.idx(
            st === "next" ? R[Math.min(R.length - 1, R.indexOf(base) + 1)] : st === "crm" && a == null ? R[1] : base
          );
          S.hello = st === "next";
          Object.assign(S, {
            tab: ["messages", "crm", "notes"].includes(st) ? st : "score",
            pick: st === "evidence" ? "c3" : null,
            menu: false,
            sheet: false,
            sq: 0,
            more: new Set(),
            hit: 0,
            top: 0,
            ptop: 0,
            keep: false,
            toHit: st === "evidence",
            toCard: st === "evidence",
            quiet: false,
            draft: null
          });
        }
        const p = cur(K);
        if (!X.open || !p)
          return `<div class="o01 o01pf-page"><section class="card o01pf-head o01pf-none-card"><div class="o01pf-empty" data-pf-empty>${K.ic("user-round-search")}<b>${!X.open ? "No need yet" : "No person in this need yet"}</b><small>${!X.open ? "Create a need from a CRM request, then search for people." : "Run a search of this need to find people."}</small><button class="btn pri" data-go="${!X.open ? "o01-newneed" : "o01-need"}">${K.ic(!X.open ? "plus" : "search")}${!X.open ? "New need" : "Open the need"}</button></div></section></div>`;
        return `<div class="o01 o01pf-page ${S.quiet ? "quiet" : ""}">${head(K, X, p, R)}<div class="o01pf-grid">${profile(K, p)}${side(K, X, p)}</div>${sheet(K, X, p)}</div>`;
      },
      mount(/** @type {HTMLElement} */ root, /** @type {App} */ K) {
        fitAlso(root);
        if (document.fonts?.ready) document.fonts.ready.then(() => fitAlso(root));
        if (!O01PFFIT) {
          O01PFFIT = true;
          window.addEventListener("resize", () => {
            const r = document.querySelector("#view .o01pf-also");
            if (r) fitAlso(r.closest(".scr") || document);
          });
        }
        {
          const host = one(root, "[data-pf-rsline]"),
            RS = O01REASON,
            r = S.rs,
            p0 = cur(K);
          if (host && RS && r) {
            /** @type {HTMLButtonElement | null} */
            const save = root.querySelector("[data-pf-rssave]");
            const L = (S.rsLine = RS.line(host, {
              K,
              X: data(K),
              need: data(K).open,
              person: p0,
              kind: r.kind,
              onChange: (/** @type {Reason} */ v) => {
                r.reason = v;
                if (save) save.disabled = !RS.valid(v);
              },
              onSave: () => rsSave(K, cur(K))
            }));
            if (r.reason) L.set(r.reason);
            L.focus();
            r.fresh = false;
          }
        }
        /* Escape typed in the reason box closes the line (the shell gives no Escape from a text box to esc(K)); the line's own menu closes first in reason.js */
        root.addEventListener("keydown", e => {
          if (
            e.key !== "Escape" ||
            e.defaultPrevented ||
            !S.rs ||
            !(e.target instanceof Element) ||
            !e.target.closest("[data-pf-rs]")
          )
            return;
          e.preventDefault();
          e.stopPropagation();
          S.rs = null;
          again(K);
        });
        /** @type {HTMLElement | null} */
        const sideEl = root.querySelector(".o01pf-side");
        /** @type {HTMLElement | null} */
        const pane = root.querySelector("[data-pf-pane]");
        const fit = () => {
          if (!sideEl) return;
          const t = Math.max(0, sideEl.getBoundingClientRect().top - root.getBoundingClientRect().top);
          sideEl.style.maxHeight = Math.max(300, root.clientHeight - t - 14) + "px";
        };
        fit();
        root.addEventListener("scroll", fit, { passive: true });
        const hits = () => [...root.querySelectorAll(".o01pf-prof .o01pf-hit")];
        const nh = hits().length;
        root.querySelectorAll("[data-pf-hits]").forEach(x => {
          x.textContent = nh ? plural(nh, "passage") : "No passage found";
        });
        const goHit = (/** @type {number} */ k) => {
          const h = hits();
          if (!h.length) return;
          S.hit = (k + h.length) % h.length;
          h.forEach((x, j) => x.classList.toggle("o01pf-cur", j === S.hit));
          const t = h[S.hit];
          root.scrollTop += t.getBoundingClientRect().top - root.getBoundingClientRect().top - jumpH(root);
        };
        if (S.toHit) {
          S.toHit = false;
          goHit(0);
        } else if (S.keep) {
          root.scrollTop = S.top;
          if (pane) pane.scrollTop = S.ptop;
          S.kept = S.ptop > 0 || S.tab !== "messages";
        }
        S.keep = false;
        S.quiet = false;
        if (S.toCard && pane) {
          S.toCard = false;
          const c = pane.querySelector(".o01pf-cr.on");
          if (c instanceof HTMLElement) pane.scrollTop = c.offsetTop - pane.offsetTop - 120;
        }
        if (S.tab === "messages" && pane && !S.kept) {
          pane.scrollTop = pane.scrollHeight;
          requestAnimationFrame(() => {
            pane.scrollTop = pane.scrollHeight;
          });
        }
        S.kept = false;
        /* fix2: the "Next person" message sits in the banner beside the position, where it covers no text (it was a toast over the experience). */
        S.hello = false;
        if (S.sheet) {
          const o = root.querySelector(".o01ov");
          if (o instanceof HTMLElement) o.style.top = root.scrollTop + "px";
        }
        root.addEventListener("click", e => {
          if (!(e.target instanceof Element)) return;
          /** @type {HTMLElement | null} */
          const t = e.target.closest(
            "[data-pf-tab],[data-pf-pick],[data-pf-nav],[data-pf-menu],[data-pf-set],[data-pf-select],[data-pf-skip],[data-pf-rsundo],[data-pf-rssave],[data-pf-seq],[data-pf-crm],[data-pf-more],[data-pf-jump],[data-pf-hitnav],[data-pf-send],[data-pf-addnote],[data-pf-sq],[data-pf-sqok],[data-pf-shut],[data-pf-ov],[data-pf-write],[data-pf-lang],[data-pf-hist],[data-pf-need],[data-pf-bopen]"
          );
          if (e.target.closest("a[href]")) return;
          if (S.menu && !(t && (t.hasAttribute("data-pf-menu") || t.hasAttribute("data-pf-set")))) {
            S.menu = false;
            again(K);
            if (!t) return;
          }
          if (!t) return;
          const d = t.dataset,
            p = cur(K),
            i = K.idx(p);
          if (t.hasAttribute("data-pf-ov")) {
            if (e.target === t) {
              S.sheet = false;
              again(K);
            }
            return;
          }
          if (t.hasAttribute("data-pf-jump")) {
            const s = root.querySelector(`.o01pf-prof [data-sec="${d.pfJump}"]`);
            if (s)
              root.scrollTo({
                top: root.scrollTop + s.getBoundingClientRect().top - root.getBoundingClientRect().top - 58,
                behavior: "smooth"
              });
            return;
          }
          if (t.hasAttribute("data-pf-hitnav")) {
            goHit(S.hit + Number(d.pfHitnav));
            return;
          }
          if (t.hasAttribute("data-pf-tab")) {
            if (t.hasAttribute("data-pf-crm") && !inB(K, p)) {
              /* falls through to add */
            } else {
              S.tab = d.pfTab ?? "";
              S.ptop = 0;
              const k = root.scrollTop;
              again(K);
              const r = document.querySelector("#view .scr");
              if (r) r.scrollTop = k;
              const pn = document.querySelector("[data-pf-pane]");
              if (pn) pn.scrollTop = S.tab === "messages" ? pn.scrollHeight : 0;
              return;
            }
          }
          if (t.hasAttribute("data-pf-pick")) {
            const id = d.pfPick ?? null,
              on = S.pick !== id;
            S.pick = on ? id : null;
            S.tab = "score";
            S.hit = 0;
            S.toCard = on && !t.closest(".o01pf-cr");
            again(K);
            if (on) {
              const r = document.querySelector("#view .scr"),
                h = r?.querySelector(".o01pf-prof .o01pf-hit");
              if (r instanceof HTMLElement && h) {
                h.classList.add("o01pf-cur");
                r.scrollTo({
                  top: r.scrollTop + h.getBoundingClientRect().top - r.getBoundingClientRect().top - jumpH(r),
                  behavior: "smooth"
                });
              }
            }
            return;
          }
          if (t.hasAttribute("data-pf-nav")) {
            move(K, Number(d.pfNav));
            return;
          }
          if (t.hasAttribute("data-pf-menu")) {
            S.menu = !S.menu;
            again(K);
            return;
          }
          if (t.hasAttribute("data-pf-set")) {
            const j = Number(d.pfSet);
            S.menu = false;
            if (j !== pst(K, p)) {
              setStatus(K, p, j);
              K.toast(j < 0 ? `${K.first(p)} is out of this need` : `Status: ${STEPS[j]}`);
            }
            again(K);
            return;
          }
          if (t.hasAttribute("data-pf-select") && O01REASON) {
            if (pst(K, p) < 1) {
              S.rs = { kind: "yes", pi: S.pi, reason: null, fresh: true };
              again(K);
            }
            return;
          }
          if (t.hasAttribute("data-pf-skip") && O01REASON) {
            S.rs = { kind: "no", pi: S.pi, reason: null, fresh: true };
            again(K);
            return;
          }
          if (t.hasAttribute("data-pf-rsundo")) {
            S.rs = null;
            again(K);
            return;
          }
          if (t.hasAttribute("data-pf-rssave")) {
            rsSave(K, p);
            return;
          }
          if (t.hasAttribute("data-pf-select")) {
            if (pst(K, p) < 1) {
              setStatus(K, p, 1);
              K.toast(`${K.first(p)} selected for this need`);
              again(K);
            }
            return;
          }
          if (t.hasAttribute("data-pf-skip")) {
            setStatus(K, p, -1);
            K.toast(`${K.first(p)} skipped. Next person`);
            if (!move(K, 1)) again(K);
            return;
          }
          if (t.hasAttribute("data-pf-seq")) {
            S.sheet = true;
            S.sq = rec(K, p).seq ?? 0;
            again(K);
            return;
          }
          if (t.hasAttribute("data-pf-sq")) {
            S.sq = Number(d.pfSq);
            again(K);
            return;
          }
          if (t.hasAttribute("data-pf-shut")) {
            S.sheet = false;
            again(K);
            return;
          }
          if (
            t.hasAttribute("data-pf-sqok") &&
            !S.rsOk &&
            O01REASON &&
            data(K).open &&
            O01REASON.noYes(data(K).open, [p]).length
          ) {
            /* reason-b (R3, as Y4): the profile is opened inside a need: "Why Selected?" first when the person has no saved "yes" on it; Save stores it, sets a person below Selected to Selected, then adds; Cancel adds nobody */
            const RS = O01REASON,
              n = data(K).open;
            RS.ask(K, data(K), n, [p], "yes", { sub: `1 person, into the sequence ${SEQS[S.sq][0]}` }).then(
              (/** @type {AskResult} */ res) => {
                if (!res || !Array.isArray(res)) return again(K);
                res.forEach(r => RS.save(n, r.person, "yes", r.reason));
                if (pst(K, p) < 1) setStatus(K, p, 1);
                S.rsOk = true;
                try {
                  const b = document.querySelector("[data-pf-sqok]");
                  if (b instanceof HTMLElement) b.click();
                } finally {
                  S.rsOk = false;
                }
              }
            );
            return;
          }
          if (t.hasAttribute("data-pf-sqok")) {
            rec(K, p, 1).seq = S.sq;
            S.sheet = false;
            log(K, p, [
              "workflow",
              "mute",
              `Added to the sequence ${SEQS[S.sq][0]}`,
              "By you. Step 1 waits: dry run",
              "Just now"
            ]);
            S.tab = "messages";
            K.toast(`Not sent: dry run. Would go from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}`);
            again(K);
            return;
          }
          if (t.hasAttribute("data-pf-crm")) {
            if (inB(K, p)) {
              S.tab = "crm";
              again(K);
              return;
            }
            if (RL(K)) {
              cwWrite(K, p);
              return;
            }
            rec(K, p, 1).bo = true;
            log(K, p, [
              "database",
              "mute",
              "Added to the CRM",
              "By you, record created. Sample: the CRM is not connected",
              "Just now"
            ]);
            S.tab = "crm";
            K.toast(`${K.first(p)} added to the CRM: sample, the CRM is not connected`);
            again(K);
            return;
          }
          /* v3: the AI routes. A failed call keeps the drawn sample on screen with the note AINO; the screen never waits on it. */
          const done = () => {
            S.aiBusy = null;
            if (cur(K) === p && document.querySelector(".o01pf-page")) again(K);
          };
          if (t.hasAttribute("data-pf-hist")) {
            if (p.bo?.id) {
              loadHist(K, p.bo.id);
              const pn = root.querySelector("[data-pf-pane]");
              if (pn) {
                const tt = pn.scrollTop;
                pn.innerHTML = realCrm(K, data(K), p);
                if (K.icons) K.icons();
                pn.scrollTop = tt;
              }
            }
            return;
          }
          if (t.hasAttribute("data-pf-lang")) {
            const k = d.pfLang;
            if (!LANGS.some(l => l[0] === k) || !p.id) return;
            UIP().lang[p.id] = k || "";
            AppStore.save("ui.profile");
            t.parentElement?.querySelectorAll("[data-pf-lang]").forEach(b => {
              if (!(b instanceof HTMLElement)) return;
              const on = b.dataset.pfLang === k;
              b.classList.toggle("on", on);
              b.setAttribute("aria-pressed", String(on));
            });
            return;
          }
          if (t.hasAttribute("data-pf-write")) {
            if (S.aiBusy != null) return;
            const n = data(K).open;
            S.aiBusy = i;
            S.aiNoMsg = null;
            again(K);
            /** @type {WriteMessageBody["person"]} */
            const person = {
              first: K.first(p),
              headline: dec(p.headline || ""),
              location: dec(p.location || ""),
              positions: (p.positions || []).slice(0, 3).map(x => ({
                title: dec(x.title || ""),
                company: dec(x.company || ""),
                from: x.from || null,
                to: x.to || null
              }))
            };
            Promise.resolve()
              .then(() =>
                AppStore.ai("write-message", {
                  person,
                  need: { title: n.need, client: n.client },
                  step: { channel: "linkedin", intent: "reply" },
                  tone: "warm",
                  language: langOf(p)
                })
              )
              .then(r => {
                const tx = r && typeof r.text === "string" ? r.text.trim() : "";
                if (!tx) throw new Error("no text");
                S.draft = tx;
                S.draftSample = r?.sample === true;
                rec(K, p, 1).draft = tx;
                put(K);
                K.toast(
                  S.draftSample
                    ? "Sample draft. Nothing is sent"
                    : `Draft written by ${APPBRAND.name} AI. Nothing is sent`
                );
              })
              .catch(() => {
                S.aiNoMsg = i;
                K.toast(AINO);
              })
              .finally(done);
            return;
          }
          if (t.hasAttribute("data-pf-need")) {
            const X = data(K),
              j = Number(d.pfNeed);
            if (X.needs[j]) {
              X.ui.open = j;
              X.open = X.needs[j];
              X.save("ui");
              K.go("o01-need");
            }
            return;
          }
          if (t.hasAttribute("data-pf-bopen")) {
            K.toast("Sample: the CRM is not connected, so the record does not open");
            return;
          }
          if (t.hasAttribute("data-pf-more")) {
            if (!S.more.delete(d.pfMore ?? "")) S.more.add(d.pfMore ?? "");
            again(K);
            return;
          }
          if (t.hasAttribute("data-pf-send")) {
            const /** @type {HTMLTextAreaElement | null} */ ta = root.querySelector("[data-pf-draft]"),
              v = ta ? ta.value.trim() : "";
            if (!v) return;
            const r = rec(K, p, 1),
              th = threadOf(p);
            if (th) {
              (th.dry = Array.isArray(th.dry) ? th.dry : []).push({ t: v, at: now(), dry: true });
              th.draft = null;
              AppStore.save("x.inbox");
              AppStore.flush();
            } else r.sent.push({ t: v, at: now() });
            r.draft = "";
            S.draft = "";
            log(K, p, ["send", "sky", "Reply written", "Not sent: dry run", "Just now"]);
            K.toast(`Not sent: dry run. Would go from your ${APPSERVICE.networkName} at ${O01CLOCK.todayIn(10)}`);
            again(K);
            const pn = document.querySelector("[data-pf-pane]");
            if (pn) pn.scrollTop = pn.scrollHeight;
            return;
          }
          if (t.hasAttribute("data-pf-addnote")) {
            const /** @type {HTMLTextAreaElement | null} */ ta = root.querySelector("[data-pf-note]"),
              v = ta ? ta.value.trim() : "";
            if (!v) {
              if (ta) ta.focus();
              return;
            }
            const m = AppStore?.me(),
              D = UPN().notes,
              nk = nkey(K, p);
            (D[nk] = Array.isArray(D[nk]) ? D[nk] : []).unshift({
              t: v.slice(0, 2000),
              at: now(),
              by: m ? { userId: m.userId || null, email: m.email || null, name: m.name || null } : null
            });
            AppStore.save("ui.person");
            AppStore.flush();
            K.toast("Note added for the team");
            again(K);
            return;
          }
        });
        root.addEventListener("input", e => {
          if (e.target instanceof HTMLTextAreaElement && e.target.matches("[data-pf-draft]")) {
            S.draft = e.target.value;
            rec(K, cur(K), 1).draft = S.draft;
            put(K);
          }
        });
      },
      esc(/** @type {App} */ K) {
        if (S.menu) {
          S.menu = false;
          again(K);
          return true;
        }
        if (S.sheet) {
          S.sheet = false;
          again(K);
          return true;
        }
        /* Escape does one thing at a time: the open reason line, then the marks, then back to the people of the need */
        if (S.rs && S.rs.pi === S.pi) {
          S.rs = null;
          again(K);
          return true;
        }
        if (S.pick) {
          S.pick = null;
          again(K);
          return true;
        }
        K.go("o01-need");
        return true;
      },
      key(k, e, /** @type {App} */ K) {
        if (S.sheet) return;
        if (k === "j" || k === "k") {
          move(K, k === "j" ? 1 : -1);
          return true;
        }
        if (k === "s") {
          /** @type {HTMLButtonElement | null} */
          const b = document.querySelector("[data-pf-select]");
          if (b && !b.disabled) {
            e.preventDefault();
            b.click();
          }
          return true;
        }
        if (k === "x") {
          /** @type {HTMLButtonElement | null} */
          const b = document.querySelector("[data-pf-skip]");
          if (b && !b.disabled) {
            e.preventDefault();
            b.click();
          }
          return true;
        }
      }
    });
  })();

  /* The Score tab: a weights bar that unfolds into a waterfall.
   At rest: the score, one weights bar, then one card per scored criterion (what the AI found and the line it quotes).
   The weights bar is one object: its blocks slide down into the steps of the waterfall and back. A step opens its criterion card.
   Every part folds the same way: the whole head line is the control, one chevron, a height that slides. A fold never redraws the tab.
   Every number is computed from X.model when the page draws. */
  (() => {
    /** @type {{ who: string | number | null, wf: boolean, open: { [id: string]: boolean }, must: { [id: string]: boolean } }} */
    const ST = { who: null, wf: false, open: {}, must: {} };
    const COLS = [
        "var(--blue)",
        "color-mix(in srgb, var(--chart) 72%, #fff)",
        "color-mix(in srgb, var(--chart) 40%, #fff)",
        "color-mix(in srgb, var(--chart) 22%, #fff)"
      ],
      ROW = 36;
    const f2 = (/** @type {number} */ v) => String(Math.round(v * 100) / 100);
    O01SCOREALT = (
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Person} */ p,
      /** @type {ScoreAltHelpers} */ H
    ) => {
      const M = X.model,
        sc = M.scored,
        nt = M.S.neutral,
        E = K.esc,
        who = K.idx ? K.idx(p) : p.id;
      if (ST.who !== who) {
        ST.who = who;
        ST.open = {};
        ST.must = {};
      }
      const tw = sc.reduce((a, c) => a + M.S.w[c.id], 0) || 1;
      const rows = sc.map((c, j) => ({
        c,
        j,
        r: M.read(p, c),
        w: M.S.w[c.id],
        cnt: M.counts(p, c),
        pt: Math.round(M.pts(p, c) * 100) / 100,
        col: COLS[j % COLS.length]
      }));
      const sum = Math.round(rows.reduce((a, x) => a + x.pt, 0) * 100) / 100,
        gap = Math.round((tw - sum) * 100) / 100;
      const pct = (/** @type {number} */ v) => ((v * 100) / tw).toFixed(3) + "%";
      const chev = `<span class="sb-chev">${K.ic("chevron-down")}</span>`;
      const see = (/** @type {string} */ id) =>
        `<span class="sb-see" data-pf-pick="${id}">${K.ic("scan-search")}Show in the profile</span>`;

      /* the weights bar and the waterfall: the same blocks, two places */
      let cw = 0,
        run = 0;
      const steps = rows
        .map(x => {
          const l0 = cw,
            l1 = run;
          cw += x.w;
          run += x.pt;
          return `<button class="sb-r" data-sb-step="${x.c.id}" style="--y:${x.j * ROW}px" tabindex="${ST.wf ? 0 : -1}" title="${E(x.c.name)}: ${f2(x.pt)} of ${x.w} points">
        <span class="sb-rl"><span class="e">${E(x.c.name)}</span><span class="sb-rv"><b class="num">+${f2(x.pt)}</b><small>of ${x.w}</small></span></span>
        <span class="sb-rt"><i class="sb-cap" style="--l0:${pct(l0)};--l1:${pct(l1)};width:calc(${pct(x.w)} - 3px);background:${x.col}"></i><i class="sb-fill" style="left:${pct(l1)};width:${pct(x.pt)};background:${x.col}"></i></span></button>`;
        })
        .join("");
      const n = rows.length,
        ticks = [0, 25, 50, 75, 100]
          .map(t => `<i style="left:${t}%"><b class="num">${Math.round((t * tw) / 100)}</b></i>`)
          .join("");
      const wf = `<div class="sb-wfbox ${ST.wf ? "open" : ""}">
      <button class="sb-wh" data-sb-wf aria-expanded="${ST.wf}"><b>Weights</b><span class="sb-muted">share the ${tw} points</span><span class="sp"></span><span class="sb-hint">How the score builds up</span>${chev}</button>
      <div class="sb-stage" style="--h:${n * ROW + 50}px;--ya:${n * ROW + 32}px">
        ${steps}
        <div class="sb-r sb-tot" style="--y:${n * ROW}px"><span class="sb-rl"><span class="e">Score</span><span class="sb-rv"><b class="num">${f2(sum)}</b><small>of ${tw}</small></span></span>
          <span class="sb-rt"><i class="sb-fill tot" style="left:0;width:${pct(sum)}"></i><i class="sb-gap" style="left:${pct(sum)};width:${pct(gap)}" title="Points not reached: ${f2(gap)}"></i></span></div>
        <div class="sb-axis">${ticks}</div>
      </div>
      <div class="sb-fold inv"><div class="sb-in"><p class="sb-wl">${rows.map(x => `<span><i style="background:${x.col}"></i>${E(x.c.name)} <b class="num">${x.w}</b></span>`).join("<em>+</em>")}<em>=</em><b class="num">${tw}</b></p></div></div>
      <div class="sb-fold"><div class="sb-in"><p class="sb-eq num">${rows.map(x => f2(x.pt)).join(" + ")} = ${f2(sum)}${tw === 100 ? "" : ` × 100 ÷ ${tw}`}, shown as ${p.score} of 100. Not reached: ${f2(gap)}. Click a step to open its criterion.</p></div></div>
    </div>`;

      /* one scored criterion */
      const crit = (/** @type {SbRow} */ x) => {
        const c = x.c,
          r = x.r,
          on = !!ST.open[c.id],
          v = H.EV[r.status] || H.EV.not_stated;
        return `<div class="sb-cr ${on ? "on" : ""}" data-sb-cr="${E(c.id)}">
        <button class="sb-h" data-sb-open="${E(c.id)}" aria-expanded="${on}"><b title="${E(c.def || c.name)}">${E(c.name)}</b><span class="sb-wt">weight <b class="num">${x.w}</b></span><span class="sp"></span><span class="sb-pt"><b class="num">${f2(x.pt)}</b> of ${x.w} points</span>${chev}</button>
        <p class="sb-sure"><span class="o01mk t-${v[1]}">${K.ic(v[2])}</span><span data-pf-how>${saidOf(r)}</span></p>
        <p class="sb-ev">${K.ic("quote")}<span>${E(H.dec(r.ev))}</span></p>
        <div class="sb-fold"><div class="sb-in"><div class="sb-b">
          <p class="muted">${E(c.def || c.name)}</p>
          <div class="sb-sum"><div><span>Points</span><b class="num">${f2(x.cnt)} × weight ${x.w} ÷ 10 = ${f2(x.pt)}</b></div></div>
          <div class="sb-ctl"><span class="sp"></span>${see(c.id)}</div>
        </div></div></div></div>`;
      };

      /* one must-have */
      const must = (/** @type {import("../../../src/screen-types.ts").Criterion} */ c) => {
        const r = M.read(p, c),
          nj = !!r.pending,
          hw = !nj && r.status === "not_stated" ? "To check" : saidOf(r),
          v = nj ? H.EV.not_stated : H.EV[r.status] || H.EV.not_stated,
          out = !nj && r.status === "not_met" && r.sure >= 0.8,
          on = !!ST.must[c.id];
        return `<div class="sb-mu ${on ? "on" : ""}">
        <button class="sb-h" data-sb-must="${c.id}" aria-expanded="${on}"><span class="o01mk t-${v[1]}">${K.ic(v[2])}</span><b title="${E(c.def || c.name)}">${E(c.name)}</b><span class="sp"></span>${nj ? "" : `<span class="sb-yn t-${v[1]}">${H.yn(r)}</span>`}<span class="sb-pt"><span data-pf-how>${hw}</span></span>${chev}</button>
        <div class="sb-fold"><div class="sb-in"><div class="sb-b">
          <p class="sb-mo">${nj ? "No yes or no until the AI has read this person." : out ? "A no: out of the need." : "Stays in the need. A must-have gives no points."}</p>
          <p class="sb-ev">${K.ic("quote")}<span>${E(H.dec(r.ev))}</span></p>
          <div class="sb-ctl"><span class="sp"></span>${see(c.id)}</div>
        </div></div></div></div>`;
      };
      const all = rows.length && rows.every(x => ST.open[x.c.id]);
      return `<div class="sb-top"><div class="sb-big"><b class="num">${p.score}</b><small>of 100</small></div>
        <p class="sb-rule">The AI reads each criterion. Met counts as 10, likely as 7, not stated as ${nt}, not met as 0. Points = weight × that number ÷ 10.</p></div>
      ${wf}
      <div class="sb-lab"><b>Scored criteria</b><span class="cntb">${sc.length}</span><span class="sp"></span><button class="sb-all" data-sb-all>${all ? "Close all" : "Open all"}</button></div>
      ${rows.map(crit).join("")}
      <div class="sb-totl"><span>Sum of the points</span><b class="num">${rows.map(x => f2(x.pt)).join(" + ")} = ${f2(sum)}</b>${tw !== 100 ? `<span class="num">× 100 ÷ ${tw}</span>` : ""}<span>shown as <b class="num">${p.score}</b> of 100</span></div>
      <div class="sb-lab"><b>Must-haves</b><span class="cntb">${M.musts.length}</span><span class="sp"></span><span class="chip sm">${K.ic("shield-check")}Out only on a no</span></div>
      ${M.musts.map(must).join("")}
      <div class="sb-lab"><span class="sb-muted">A must-have gives no points. It is a yes or a no.</span><span class="sp"></span><a class="lnk" data-go="o01-criteria">Criteria and weights${K.ic("arrow-right")}</a></div>`;
    };

    /* folds change the page in place: no redraw, the open parts stay still */
    const set = (/** @type {Element | null} */ el, /** @type {boolean} */ on) => {
      if (!el) return;
      el.classList.toggle("on", on);
      const b = el.querySelector(":scope > button[aria-expanded]");
      if (b) b.setAttribute("aria-expanded", String(on));
    };
    const card = (/** @type {string} */ id) => document.querySelector(`.sb-cr[data-sb-cr="${CSS.escape(id)}"]`);
    const allBtn = () => {
      const b = document.querySelector("[data-sb-all]");
      if (!b) return;
      const cs = [...document.querySelectorAll(".sb-cr")];
      b.textContent = cs.length && cs.every(c => c.classList.contains("on")) ? "Close all" : "Open all";
    };
    document.addEventListener("click", e => {
      const q = (/** @type {string} */ s) => (e.target instanceof Element ? e.target.closest(s) : null);
      /** @type {Element | null} */
      let t;
      if (ST.wf && (t = q("[data-sb-step]"))) {
        const id = t.getAttribute("data-sb-step") ?? "",
          el = card(id);
        ST.open[id] = true;
        set(el, true);
        allBtn();
        if (el) {
          el.scrollIntoView({ block: "nearest", behavior: "smooth" });
          el.classList.add("flash");
          setTimeout(() => el.classList.remove("flash"), 900);
        }
        return;
      }
      if ((t = q("[data-sb-wf]")) || (!ST.wf && (t = q(".sb-stage")))) {
        const box = t.closest(".sb-wfbox");
        ST.wf = !ST.wf;
        if (!box) return;
        box.classList.toggle("open", ST.wf);
        box.querySelector("[data-sb-wf]")?.setAttribute("aria-expanded", String(ST.wf));
        box.querySelectorAll("[data-sb-step]").forEach(b => {
          if (b instanceof HTMLElement) b.tabIndex = ST.wf ? 0 : -1;
        });
        return;
      }
      if ((t = q("[data-sb-open]"))) {
        const id = t.getAttribute("data-sb-open") ?? "";
        ST.open[id] = !ST.open[id];
        set(t.closest(".sb-cr"), ST.open[id]);
        allBtn();
        return;
      }
      if ((t = q("[data-sb-must]"))) {
        const id = t.getAttribute("data-sb-must") ?? "";
        ST.must[id] = !ST.must[id];
        set(t.closest(".sb-mu"), ST.must[id]);
        return;
      }
      if ((t = q("[data-sb-all]"))) {
        const cs = [...document.querySelectorAll(".sb-cr")],
          on = !cs.every(c => c.classList.contains("on"));
        cs.forEach(c => {
          ST.open[c.getAttribute("data-sb-cr") ?? ""] = on;
          set(c, on);
        });
        allBtn();
      }
    });
  })();
}
