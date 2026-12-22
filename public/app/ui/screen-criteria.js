/* The Criteria screen of a need: its criteria (a name, what it means in plain words, must-have or scored, a weight), the calibration
   of the weights, and how one person's score adds up. The AI reads each person against the words written here (data.js, verdicts.js);
   this screen writes no reading itself. */
/** @import { App, Criterion, Need, Needs, Person, SavedCriterion, ScoreModel } from "../../../src/screen-types.ts" */
/** @import { CalibProfilePerson } from "./calib-profile.js" */
/** @typedef {{ id?: string, name: string, desc: string, type: string, w: number, keep: boolean }} CritDraft  the criterion in the window */
/** @typedef {{ add(o: { name: string, desc: string, type: string, w: number, lib?: boolean }): string, redraw(): void }} CritHost
    the New need step that holds the window: add gives "" or a refusal line */
/** @typedef {Pick<KeyboardEvent, "key" | "preventDefault" | "target">} PopKey the key press popKey reads (a screen may send its own Escape) */
/** @typedef {{ draft: CritDraft | null, isNew: boolean, pick: boolean, q: string, host?: CritHost, added?: number, line?: string, drawn?: boolean }} CritPop */
/** @typedef {SavedCriterion} CritSaved  a criterion ready to reuse */
import { APPBRAND, APPSERVICE } from "./words.js";
import { O01LOGO, O01X } from "./data.js";
import { O01NEEDCRIT, O01NEEDPPL } from "./screen-need.js";
import { O01CALDOCK } from "./calib-dock.js";
import { O01NNCAL } from "./screen-newneed.js";
import { shared } from "./shared.js";
import { nameOf, saidOf } from "./verdicts.js";

/** @type {boolean | undefined} */
export let O01CRFIT;
/** @type {{ open(K: App, X: Needs, host: CritHost): void, on(): boolean, html(K: App, X: Needs): string, inside(el: EventTarget | null): boolean,
 *   click(e: MouseEvent, K: App, X: Needs): void, input(e: Event, K: App): void, change(e: Event): void, key(e: PopKey, K: App, X: Needs): void,
 *   close(K: App): void }} */
export let O01CRPOP;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    let /** @type {Needs | undefined} */ XX, /** @type {App | undefined} */ GK;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("The needs are not loaded");
      return (XX = shared.O01(K));
    };
    const PHONE = () =>
      !!(
        window.matchMedia && window.matchMedia("(max-width:760px)").matches
      ); /* a window of 760 px or less: the phone form */
    /** @type {{ view: string, p: number, pid: string, unf: string | null, pop: CritPop | null, note: string, mine: CritSaved[], base: Criterion[] | null,
     *   cd?: ReturnType<typeof O01CALDOCK.review> | null, cdKey?: string | null, cdUsed?: boolean, top?: number, keep?: boolean, quiet?: boolean,
     *   focus?: string, toRow?: string, back?: string, cwq?: string, prepFor?: Need, pidArg?: string, critArg?: string }} */
    const C = {
      view: "main",
      p: 0 /* the person of "How a score is computed": the place in the ranking, or the id a link named */,
      pid: "",
      unf: null /* the open row */,
      pop: null /* the window: { draft, isNew, pick, q, host } */,
      note: "",
      mine: [] /* the team's saved criteria (spec._mine) */,
      base: null /* the need's criteria as data.js gave them, before the saved edits */
    };
    /* the line under the card's title says when the weights were last calibrated, in the New need step's words ("Calibrated on <day>",
     "Calibrated on this page") */
    /** @type {{ [from: string]: string[] }} */
    const FROM = {
      team: ["users-round", "Weights of the client team", "Calibrated on 12 November"],
      hand: ["sliders-horizontal", "Weights set by hand", "Changed just now"],
      round: ["scale", "Weights from your calibration", "Calibrated on this page"]
    };
    /* Ready-made criteria anyone can start from; the team's own saved ones come first. */
    const LIB = [
      [
        "x-stk",
        "Stakeholder management",
        "Keeps several parties aligned: client, contractor, authorities and internal teams."
      ],
      ["x-ana", "Analytical", "Breaks a problem into parts and decides from figures."],
      ["x-rig", "Rigour", "Works with method on contracts, records and deadlines."],
      ["x-aut", "Autonomy", "Runs a scope alone and decides without daily supervision."],
      ["x-lead", "Leadership", "Leads people toward a result and takes the decision when it is hard."],
      ["x-wri", "Written communication", "Writes letters, claims and reports that a client or a court can rely on."]
    ].map(([id, name, def]) => ({ id, name, def }));
    /** @returns {CritSaved[]} */
    const libAll = () => [...C.mine, ...LIB];
    /**
     * @template T
     * @param {T} o
     * @returns {T}
     */
    const jc = o => JSON.parse(JSON.stringify(o));
    const ok = () => (XX && XX.open ? XX.critOK() : null);
    /* Real mode on the first day has no need yet (data.js: X.open undefined): the page draws with a plain title and no confirm button. */
    const NONEED = { need: "No need yet", client: "", clientTeam: "", tone: "ink" };
    const openN = (/** @type {Needs} */ X) => X.open || NONEED;
    const calPeople = (/** @type {App} */ K, /** @type {Need} */ need) =>
      [...O01NEEDPPL.of(need).people].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || K.idx(a) - K.idx(b));
    const confirmBar = (/** @type {App} */ K) => {
      if (!XX || !XX.open) return "";
      const o = ok();
      return o
        ? `<span class="muted">Confirmed on ${K.esc(XX.okDate(o))}${o.by ? " by " + K.esc(o.by) : ""}</span>`
        : `<span class="muted">No person of this need has a score yet.</span><button class="btn pri" data-cr-confirm>${K.ic("check")}Confirm criteria</button>`;
    };
    /* The weights: one total, and each weight's share of 100. data.js divides the score by the total, so the shares are what counts. */
    const wTot = (/** @type {ScoreModel} */ m) => m.scored.reduce((a, c) => a + (m.S.w[c.id] || 0), 0);
    const wShare = (/** @type {ScoreModel} */ m, /** @type {Criterion} */ c) => {
      const t = wTot(m);
      return t ? ((m.S.w[c.id] || 0) * 100) / t : 0;
    };
    const wNote = (/** @type {App} */ K, /** @type {ScoreModel} */ m) => {
      const t = wTot(m);
      return t && t !== 100
        ? `<p class="o01cr-wn" data-cr-wnote>${K.ic("info")}Weights add up to ${t}. ${K.esc(APPBRAND.name)} rescales them to 100%.</p>`
        : "";
    };
    /** @param {string} [pre] */
    const head = (
      /** @type {App} */ K,
      /** @type {Need} */ n,
      /** @type {string} */ title,
      /** @type {string} */ right,
      pre
    ) =>
      `<header class="o01nh o01yh">${O01LOGO(K, n, "lg")}<div class="tt"><h1>${title}</h1><small>${pre || ""}${[n.need, n.client, n.clientTeam].filter(Boolean).map(K.esc).join(" · ")}</small></div><span class="sp"></span>${right}</header>`;
    /* Saved: the weights in X.model ("model"); the texts in X.spec ("spec"): a criterion of the need keeps its edits under spec[id].my,
     a criterion added by a person is kept whole in spec._add, a removed one is listed in spec._rm, the team's own in spec._mine. */
    const saveW = () => XX?.save("model");
    function saveSpec(/** @type {ScoreModel} */ m) {
      if (!XX || !C.base) return;
      const S = XX.spec;
      C.base.forEach(c => {
        if (!m.crit.includes(c)) return;
        const e = S[c.id];
        if (c.edited) {
          const entry = e && !Array.isArray(e) ? e : (S[c.id] = {});
          entry.my = { name: c.name, must: !!c.must, def: c.def, edited: true };
        } else if (e && !Array.isArray(e)) delete e.my;
      });
      S._add = XX.critAdded().map(jc);
      if (XX.critSample()) S._rm = C.base.filter(c => !m.crit.includes(c)).map(c => c.id);
      S._mine = C.mine.map(jc);
      XX.save("spec");
    }
    /* The weights are brought back to a total of 100, in proportion. */
    function norm(/** @type {ScoreModel} */ m) {
      const tot = m.scored.reduce((s, c) => s + (m.S.w[c.id] || 0), 0);
      if (!tot) return;
      let acc = 0;
      m.scored.forEach((c, i) => {
        const v = i === m.scored.length - 1 ? 100 - acc : Math.round(((m.S.w[c.id] || 0) * 100) / tot);
        m.S.w[c.id] = v;
        acc += v;
      });
    }
    /**
     * @template T
     * @param {T[]} list
     * @param {T} c
     */
    const take = (list, c) => {
      const i = list.indexOf(c);
      if (i >= 0) list.splice(i, 1);
    };
    /* A removed criterion leaves the list and the score. A criterion of the need keeps a weight of 0 so the other screens still count it as nothing. */
    function drop(/** @type {ScoreModel} */ m, /** @type {string} */ id) {
      const c = m.crit.find(x => x.id === id);
      if (!c) return;
      [m.crit, m.scored, m.musts].forEach(a => take(a, c));
      if (c.must) return;
      if (c.isNew) delete m.S.w[c.id];
      else m.S.w[c.id] = 0;
      norm(m);
    }
    /* must-have or scored: the criterion changes list; a scored one comes back with the weight given */
    function kind(
      /** @type {ScoreModel} */ m,
      /** @type {Criterion} */ c,
      /** @type {boolean} */ must,
      /** @type {number} */ w
    ) {
      if (!!c.must === must) return;
      if (must) {
        take(m.scored, c);
        m.musts.push(c);
        c.must = true;
        if (c.isNew) delete m.S.w[c.id];
        else m.S.w[c.id] = 0;
        norm(m);
      } else {
        take(m.musts, c);
        delete c.must;
        m.scored.push(c);
        m.S.w[c.id] = 0;
        setW(m, c.id, w);
      }
    }
    /* The saved texts and the team's own criteria, over the criteria of data.js, once per need. */
    function prep(/** @type {ScoreModel} */ m) {
      if (C.base || !XX) return;
      const S = XX.spec;
      const base = [...m.crit];
      C.base = base;
      base.forEach(c => {
        const e = S[c.id];
        const s = e && !Array.isArray(e) ? e.my : undefined;
        if (!s) return;
        Object.assign(c, { name: s.name || c.name, def: s.def || c.def, edited: true });
        if (s.must === undefined || !!s.must === m.musts.includes(c)) return;
        if (s.must) {
          take(m.scored, c);
          m.musts.push(c);
          c.must = true;
        } else {
          take(m.musts, c);
          m.scored.push(c);
          delete c.must;
          if (m.S.w[c.id] == null) m.S.w[c.id] = 10;
        }
      });
      if (XX.critSample())
        (S._rm || []).forEach(id => {
          if (base.some(c => c.id === id)) drop(m, id);
        });
      C.mine = (S._mine || []).map(jc);
      m.apply();
    }
    /* One redraw that keeps the place. The window is shared with the Criteria step of a new need; while a host (that step) holds it, a
     redraw is the host's. */
    /** @type {CritHost | null} */
    let HOST = null;
    /** @param {boolean} [fresh] */
    const again = (/** @type {App} */ K, /** @type {boolean} */ quiet, fresh) => {
      if (HOST) {
        const h = HOST;
        if (!C.pop || !C.pop.host) HOST = null;
        return h.redraw();
      }
      const root = document.querySelector("#view .scr");
      C.top = root ? root.scrollTop : 0;
      C.keep = !fresh;
      C.quiet = !!quiet && !fresh;
      K.redraw();
    };

    /* ---------------- the page ---------------- */
    function searchStrip(/** @type {App} */ K, /** @type {Needs} */ X) {
      const set = X.groups.filter(g => g.inc.length || g.exc.length),
        rest = X.groups.length - set.length;
      return `<section class="card o01ys"><div class="o01dh"><b>Search criteria</b><span class="chip sm">No weight</span><small></small><span class="chip sm">${K.ic("search")}${APPSERVICE.searchHead}</span><span class="chip sm">${K.ic("database")}CRM</span><a class="lnk" data-go="o01-search" data-arg="state=manual">Edit</a></div>
      <div class="o01ysg">${set.map(g => `<div><span>${K.ic(g.ic)}${g.l}</span>${g.inc.map(v => `<span class="chip sm">${K.esc(v)}</span>`).join("")}${g.exc.map(v => `<span class="chip sm x">${K.ic("ban")}${K.esc(v)}</span>`).join("")}</div>`).join("")}${rest > 0 ? `<a class="chip sm o01ymore" data-go="o01-search" data-arg="state=manual">${K.ic("plus")}${rest} more fields</a>` : ""}</div></section>`;
    }
    function weightsCard(/** @type {App} */ K, /** @type {ScoreModel} */ m) {
      const cal =
          m.S.from === "team" && O01NNCAL && O01X && O01X.open
            ? O01NNCAL(O01X.open.client, O01X.open.clientTeam)
            : null,
        f = cal
          ? cal.k === "none"
            ? [cal.ic, "Starting weights, not calibrated", cal.s]
            : [cal.ic, cal.t, cal.s]
          : FROM[m.S.from] || FROM.team;
      const at =
          m.S.from === "round" && XX && XX.open && XX.open.calib && XX.open.calib.at
            ? new Date(XX.open.calib.at)
            : null,
        sub =
          at && !isNaN(at.getTime())
            ? `Calibrated on ${at.getDate()} ${at.toLocaleString("en-GB", { month: "long" })}`
            : String(f[2] || "").replace(/ with \d+ choices$/, "");
      return `<section class="card o01yc"><div class="o01yfrom"><span class="tile sm t-soft">${K.ic(f[0])}</span><div class="t"><b>${f[1]}</b><small data-cr-calwhen>${K.esc(sub)}</small></div></div>
      <div class="o01wl">${m.scored.map(c => `<div><span>${K.esc(c.name)}</span><i><u style="width:${wShare(m, c)}%"></u></i><b class="num">${Math.round(wShare(m, c))}%</b></div>`).join("")}</div>${wNote(K, m)}
      <div class="o01ybtn"><button class="btn pri" data-s-round>${K.ic("scale")}Calibrate</button></div>
      </section>`;
    }
    /* the person's line under the name in "How a score is computed" takes two lines at most; past two lines whole words leave its end
     and it ends in "…"; the full text stays in its tip. Measured on the drawn line (its height), nothing is stored. */
    function fitWho(/** @type {ParentNode} */ root) {
      root.querySelectorAll(".o01ywho .t small[data-tip]").forEach(e => {
        const full = e.getAttribute("data-tip") || "",
          lh = parseFloat(getComputedStyle(e).lineHeight) || 16,
          two = () => e.getBoundingClientRect().height <= lh * 2 + 1;
        e.textContent = full;
        if (two()) return;
        const w = full.split(" ");
        for (let k = w.length - 1; k > 0; k--) {
          e.textContent =
            w
              .slice(0, k)
              .join(" ")
              .replace(/[\s,·&-]+$/, "") + "…";
          if (two()) return;
        }
      });
    }
    /* One person, criterion by criterion: what the AI found, the line it quotes, the weight and the points. */
    function example(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Person[]} */ top) {
      const m = X.model,
        p = (C.pid && K.P.find(x => x.id === C.pid)) || top[C.p % (top.length || 1)];
      if (!p)
        return `<section class="card o01yc"><div class="mh"><h3>How a score is computed</h3></div><p class="muted" data-cr-nopeople>No person in this need yet: the score shows here with the first person.</p></section>`;
      const row = (/** @type {Criterion} */ c) => {
        const r = m.read(p, c),
          out = r.status === "not_met";
        return `<div data-cr-read="${K.esc(c.id)}"><span class="e">${K.esc(c.name)}</span><span>${saidOf(r)}</span>${
          c.must
            ? `<span class="m ${out ? "out" : ""}">${r.pending ? "" : out ? "fails a must-have" : "stays in the list"}</span>`
            : `<span class="num">${Math.round(wShare(m, c))}%</span><span class="num b">${r.pending ? "–" : ((m.pts(p, c) * 100) / (wTot(m) || 1)).toFixed(1)}</span>`
        }<small class="o01cr-ev">${K.esc(r.ev)}</small></div>`;
      };
      const s = ok() ? X.scoreOf(p) : null;
      return `<section class="card o01yc"><div class="mh"><h3>How a score is computed</h3><span class="sp"></span><button class="btn icon sm" data-s-p="-1" data-tip="Previous person" aria-label="Previous person">${K.ic("chevron-left")}</button><button class="btn icon sm" data-s-p="1" data-tip="Next person" aria-label="Next person">${K.ic("chevron-right")}</button></div>
      <div class="o01ywho">${K.av(p, 34)}<div class="t"><b>${K.esc(p.short)}</b><small data-tip="${K.esc(p.current)}">${K.esc(p.current)}</small></div>${X.ringOf(p, 34)}</div>
      <div class="o01yx o01cr-yx"><div class="th"><span>Criterion</span><span>Read by the AI</span><span>Weight</span><span>Points</span></div>
        ${ok() ? [...m.musts, ...m.scored].map(row).join("") : `<div><span class="e muted">No score yet</span></div>`}
        <div class="sum"><span>Score</span><span></span><span class="num">100%</span><span class="num b" data-s-score>${s ?? "–"}</span></div></div>
      ${ok() ? wNote(K, m) : ""}<p class="o01yform">Met counts as 10, likely as 7, not stated as ${m.S.neutral}, not met as 0.<br>Points = weight × that number ÷ 10.</p></section>`;
    }
    const typ = (/** @type {App} */ K, /** @type {boolean} */ must, /** @type {string} */ txt) =>
      `<span class="g5-typ" data-t="${must ? "must" : "nice"}">${K.ic(must ? "shield-check" : "gauge")}${txt}</span>`;
    function list(/** @type {App} */ K, /** @type {Needs} */ X) {
      const m = X.model;
      const row = (/** @type {Criterion} */ c) => {
        const open = C.unf === c.id;
        return `<tr class="r${open ? " on" : ""}" data-type="${c.must ? "must" : "nice"}" data-cr-row="${K.esc(c.id)}" data-crit="${K.esc(c.id)}" aria-expanded="${open}"><td class="g5-cc"><b>${K.esc(c.name)}</b><small>${K.esc(c.def)}</small></td><td class="nr">${c.must ? `<span class="gatew">${K.ic("shield-check")}Yes or no</span>` : `<b>${m.S.w[c.id] || 0}</b><small>${Math.round(wShare(m, c))}% of the match</small>`}</td><td class="g5-go">${K.ic("chevron-right")}</td></tr>${open ? `<tr class="g5-u" data-detail="${K.esc(c.id)}"><td colspan="3"><div class="g5-uw"><p class="o01cr-def">${K.esc(c.def)}</p><button class="cb" data-cr-edit="${K.esc(c.id)}">${K.ic("pencil")}Edit</button></div></td></tr>` : ""}`;
      };
      return `<section class="card o01ya o01cr-g16"><div class="mh"><h3>Assessment criteria</h3><span class="cntb">${m.crit.length}</span><span class="muted">${m.musts.length} must-have, ${m.scored.length} scored</span>${wTot(m) !== 100 ? `<span class="muted" data-cr-wnote>· weights add up to ${wTot(m)}, ${K.esc(APPBRAND.name)} rescales them to 100%</span>` : ""}${C.note ? `<span class="note">${K.ic("check")}${K.esc(C.note)}</span>` : ""}<span class="sp"></span><button class="btn sm pri" data-cr-addtop>${K.ic("plus")}Add criteria</button></div>
      <table class="tbl t5"><thead><tr><th>Criterion</th><th class="nr">Weight</th><th></th></tr></thead><tbody>
      <tr class="g5-band"><td colspan="3">${typ(K, true, "Must-have, yes or no")}<small>A person who fails one is ranked below everyone who passes.</small></td></tr>${m.musts.map(row).join("")}
      <tr class="g5-band"><td colspan="3">${typ(K, false, "Scored, with a weight")}<small>its weight sets its share of the match</small></td></tr>${m.scored.map(row).join("")}
      <tr class="addrow"><td colspan="3"><button data-cr-add>${K.ic("plus")}Add a criterion</button></td></tr></tbody></table></section>`;
    }
    const ownCrit = (/** @type {Needs} */ X) =>
      !X || !X.open || typeof O01NEEDCRIT !== "function" || O01NEEDCRIT(X.open);
    function main(/** @type {App} */ K, /** @type {Needs} */ X) {
      if (!ownCrit(X))
        return `<div class="o01 o01yt ${C.quiet ? "quiet" : ""}">${head(K, openN(X), "Criteria", "")}<section class="card o01ptw big" data-cr-nocrit><div class="o01nt-empty"><span class="tile t-soft">${K.ic("list-checks")}</span><b>No criteria yet</b><small>${K.esc(APPBRAND.name)} drafts the criteria of this need from its job text. You can also write them by hand on the need's Brief.</small><button class="btn sm pri" data-go="o01-need">${K.ic("file-text")}Open the Brief</button></div></section></div>`;
      return `<div class="o01 o01yt ${C.quiet ? "quiet" : ""}">${head(K, openN(X), "Criteria", confirmBar(K))}
      ${searchStrip(K, X)}
      <div class="o01yg">${list(K, X)}
        <div class="o01yr2">${weightsCard(K, X.model)}${example(K, X, calPeople(K, X.open))}</div></div></div>${popup(K, X)}`;
    }

    /* ---------------- the window: choose a saved criterion or write one, then its four fields ---------------- */
    /** @param {CritHost} [host] */
    const picking = host => ({
      draft: null,
      isNew: false,
      pick: true,
      q: "",
      ...(host ? { host, added: 0, line: "" } : {})
    });
    const draftOf = (/** @type {string} */ tx) => ({ name: nameOf(tx), desc: tx, type: "nice", w: 15, keep: true });
    function pickList(/** @type {App} */ K) {
      if (!C.pop) return "";
      const q = C.pop.q.trim(),
        saved = libAll().filter(c => c.name.toLowerCase().includes(q.toLowerCase()));
      return `${saved.length ? `<div class="pk-sec"><span>Saved criteria, ready to reuse</span><div class="pk-g">${saved.map(c => `<button class="pk-opt" data-a="libadd" data-v="${K.esc(c.id)}" data-libadd="${K.esc(c.id)}"><span class="pk-i">${K.ic(c.must ? "shield-check" : "gauge")}</span><b>${K.esc(c.name)}${c.mine ? `<em class="o01cr-yours">Yours</em>` : ""}</b><small>${K.esc(c.def)}</small></button>`).join("")}</div></div>` : ""}${q ? `<button class="pk-opt own" data-a="own" data-own><span class="pk-i">${K.ic("plus")}</span><b>Write “${K.esc(q)}” as a new criterion</b><small>you check its name, its words and its weight next</small></button>` : ""}`;
    }
    const picker = (/** @type {App} */ K) =>
      !C.pop
        ? ""
        : `<div class="pk"><div class="pk-in">${K.ic("list-checks")}<input data-in="q" data-fid="q" value="${K.esc(C.pop.q)}" placeholder="Say what you look for, in your words" aria-label="Find or name a criterion"><button class="cb pri" data-a="own" data-owntop>${K.ic("plus")}New criterion</button><button class="x" data-a="close" aria-label="Close">${K.ic("x")}</button></div><p class="pk-note" data-cr-plainkinds>The AI reads each person on your words. A must-have is a yes or a no. A scored criterion counts with its weight.</p>${C.pop.line ? `<p class="pk-note on" data-cr-wline>${K.esc(C.pop.line)}</p>` : ""}<div id="pk-list">${pickList(K)}</div></div>`;
    function editor(/** @type {App} */ K, /** @type {Needs} */ X) {
      const P = C.pop,
        d = P?.draft;
      if (!P || !d) return "";
      const nice = d.type === "nice";
      return `<div class="ed g5-ed"><div class="ed-head"><input class="name" data-in="name" data-fid="name" value="${K.esc(d.name)}" placeholder="Name of the criterion" aria-label="Name"><button class="x big" data-a="close" aria-label="Close">${K.ic("x")}</button></div>
      <div class="g5-L o01cr-ed">
        <label class="o01cr-lb" for="o01cr-desc">What it means</label>
        <textarea class="ask" id="o01cr-desc" rows="4" data-in="desc" data-fid="desc" placeholder="Example: has run a procurement team of three people or more. Internships do not count.">${K.esc(d.desc)}</textarea>
        <p class="hint">The AI reads each person against these words, and quotes the line of the profile it relies on.</p>
        <div class="g5-ty"><span class="seg2 g5-seg"><button class="tmust${nice ? "" : " on"}" data-a="type" data-v="must" aria-pressed="${!nice}">${K.ic("shield-check")}Must-have</button><button class="tnice${nice ? " on" : ""}" data-a="type" data-v="nice" aria-pressed="${nice}">${K.ic("gauge")}Scored</button></span>${nice ? `<span class="wt"><span>Weight</span><button data-a="w" data-v="-5" aria-label="Less weight">−</button><b data-cr-w>${d.w}</b><button data-a="w" data-v="5" aria-label="More weight">+</button><em>% of the match</em></span>` : `<span class="wt off"><em>no weight: it is a gate</em></span>`}</div>
        <p class="g5-tx">${nice ? "The other weights share the rest." : "A yes or a no. A person who fails it is ranked below everyone who passes."}</p>
      </div>
      <div class="ed-foot">${P.host ? `<button class="cb ghost" data-a="back">${K.ic("arrow-left")}Back</button>${P.line ? `<span class="pk-note on" data-cr-wline>${K.esc(P.line)}</span>` : ""}` : ""}<label class="keep"><input type="checkbox" data-ch="keep"${d.keep ? " checked" : ""}>Save it for other needs</label><span class="sp"></span>${P.isNew ? "" : `<button class="cb ghost" data-a="del">Remove from this need</button>`}<button class="cb" data-a="close">${P.isNew ? "Cancel" : "Close"}</button>${P.host ? `<button class="cb" data-a="saveadd">Add and choose another</button>` : ""}<button class="cb pri" data-a="save" data-cr-save>${P.host ? "Add to the need" : P.isNew ? "Add criterion" : "Save"}</button></div></div>`;
    }
    const inside = (/** @type {App} */ K, /** @type {Needs} */ X) => (C.pop?.pick ? picker(K) : editor(K, X));
    const popup = (/** @type {App} */ K, /** @type {Needs} */ X) =>
      C.pop
        ? `<div class="o01cr-g16 o01cr-veil" data-veil><div class="win one g5${C.pop.pick ? "" : " o01cr-pw"}${C.pop.drawn ? "" : " in"}" data-cr-win role="dialog" aria-modal="true" aria-label="Criterion">${inside(K, X)}</div></div>`
        : "";
    /* Re-draw only the window, in place: no entrance animation, the cursor in the same field. */
    /** @param {string} [focusFid] */
    function rp(/** @type {App} */ K, /** @type {Needs} */ X, focusFid) {
      const win = document.querySelector("#view .scr [data-cr-win]");
      if (!win) return again(K, true);
      const fid =
        focusFid || (document.activeElement instanceof HTMLElement ? document.activeElement.dataset.fid : undefined);
      win.className = `win one g5${C.pop?.pick ? "" : " o01cr-pw"}`;
      win.innerHTML = inside(K, X);
      K.icons();
      const el = fid && win.querySelector(`[data-fid="${fid}"]`);
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        el.focus({ preventScroll: true });
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
    function write(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {CritDraft} */ draft) {
      C.pop = { q: "", ...C.pop, draft, isNew: true, pick: false, line: "" };
      rp(K, X, "name");
    }
    const openPick = (/** @type {App} */ K) => {
      C.pop = picking();
      C.note = "";
      C.focus = '[data-fid="q"]';
      again(K, true);
    };
    function openEdit(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {string} */ id) {
      const m = X.model,
        c = m.crit.find(x => x.id === id);
      if (!c) return;
      const draft = {
        id,
        name: c.name,
        desc: c.def || "",
        type: c.must ? "must" : "nice",
        w: c.must ? 15 : m.S.w[c.id] || 0,
        keep: C.mine.some(x => x.name === c.name)
      };
      C.pop = { draft, isNew: false, pick: false, q: "" };
      C.note = "";
      again(K, true);
    }
    /* "Save it for other needs": one saved criterion per name */
    function keepMine(/** @type {CritDraft} */ d) {
      const old = C.mine.find(x => x.name === d.name);
      if (old) return Object.assign(old, { def: d.desc, must: d.type === "must" });
      if (LIB.some(x => x.name === d.name)) return;
      let u = 1;
      while (C.mine.some(x => x.id === "u" + u)) u++;
      C.mine.unshift({ id: "u" + u, mine: true, name: d.name, def: d.desc, must: d.type === "must" });
    }
    function save(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {boolean} */ another) {
      const P = C.pop,
        d = P?.draft;
      if (!P || !d) return;
      d.name = d.name.trim() || "New criterion";
      d.desc = d.desc.trim() || d.name;
      if (P.host) {
        const err = P.host.add({ name: d.name, desc: d.desc, type: d.type, w: d.w });
        if (err) {
          P.line = err;
          return rp(K, X);
        }
        if (d.keep) keepMine(d);
        const added = (P.added ?? 0) + 1;
        C.pop = another ? { ...picking(P.host), added, line: `${added} added to the need`, drawn: true } : null;
        return again(K, true);
      }
      const m = X.model;
      let c = m.crit.find(x => x.id === d.id);
      if (!c) {
        const id = X.critNewId();
        c = {
          id,
          name: d.name,
          def: d.desc,
          type: "Your criterion",
          ic: d.type === "must" ? "shield-check" : "pen-line",
          isNew: true
        };
        m.crit.push(c);
        if (d.type === "must") {
          c.must = true;
          m.musts.push(c);
        } else {
          m.scored.push(c);
          setW(m, id, d.w);
        }
      } else {
        c.name = d.name;
        c.def = d.desc;
        if (!c.isNew) c.edited = true;
        kind(m, c, d.type === "must", d.w);
        if (!c.must && d.w !== m.S.w[c.id]) setW(m, c.id, d.w);
      }
      if (d.keep) keepMine(d);
      m.apply();
      C.note = P.isNew ? `“${c.name}” is added.` : `“${c.name}” is saved.`;
      C.pop = null;
      saveW();
      saveSpec(m);
      again(K, true);
    }
    function popClick(/** @type {MouseEvent} */ e, /** @type {App} */ K, /** @type {Needs} */ X) {
      const P = C.pop;
      if (!P || !(e.target instanceof Element)) return;
      const t = near(e, "[data-a]"),
        a = t && t.dataset.a,
        v = t && t.dataset.v,
        d = P.draft;
      if (e.target.matches("[data-veil]") || a === "close") {
        C.pop = null;
        again(K, true);
      } else if (a === "libadd") {
        const l = libAll().find(x => x.id === v);
        if (!l) return;
        const o = { name: l.name, desc: l.def, type: "nice", w: 15 };
        if (!P.host) return write(K, X, { ...o, type: l.must ? "must" : "nice", keep: false });
        const err = P.host.add({ ...o, lib: true });
        if (!err) P.added = (P.added ?? 0) + 1;
        P.line = err || `Added: ${l.name}, as scored.`;
        again(K, true);
      } else if (a === "own") write(K, X, P.q.trim() ? draftOf(P.q.trim()) : { ...draftOf(""), name: "" });
      else if (a === "save" || a === "saveadd") save(K, X, a === "saveadd");
      else if (a === "back") {
        C.pop = { ...picking(P.host), added: P.added, drawn: true };
        again(K, true);
      } else if (a === "del") {
        const m = X.model,
          c = m.crit.find(x => x.id === d?.id);
        if (c && (c.must || m.scored.length > 1)) {
          drop(m, c.id);
          m.apply();
          saveW();
          saveSpec(m);
          C.note = `“${c.name}” is removed from this need.`;
        } else if (c) C.note = "A need keeps at least one scored criterion.";
        C.pop = null;
        again(K, true);
      } else if (a === "type" && d && v) {
        d.type = v;
        rp(K, X);
      } else if (a === "w" && d) {
        d.w = Math.max(5, Math.min(80, d.w + Number(v)));
        rp(K, X);
      }
    }
    function popInput(/** @type {Event} */ e, /** @type {App} */ K) {
      const el = e.target;
      if (!C.pop || !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
      const k = el.dataset.in;
      if (k === "q") {
        C.pop.q = el.value;
        const box = document.getElementById("pk-list");
        if (box) box.innerHTML = pickList(K);
        K.icons();
      } else if (C.pop.draft && (k === "name" || k === "desc")) C.pop.draft[k] = el.value;
    }
    const popChange = (/** @type {Event} */ e) => {
      const t = e.target;
      if (C.pop?.draft && t instanceof HTMLInputElement && t.dataset.ch === "keep") C.pop.draft.keep = t.checked;
    };
    function popKey(/** @type {PopKey} */ e, /** @type {App} */ K, /** @type {Needs} */ X) {
      const P = C.pop;
      if (!P) return;
      if (e.key === "Escape") {
        e.preventDefault();
        C.pop = P.host && P.draft ? { ...picking(P.host), added: P.added, drawn: true } : null;
        again(K, true);
      } else if (e.key === "Enter" && e.target instanceof HTMLElement && e.target.dataset.fid === "q" && P.q.trim()) {
        e.preventDefault();
        write(K, X, draftOf(P.q.trim()));
      }
    }
    const inPop = (/** @type {EventTarget | null} */ el) =>
      !!(C.pop && el instanceof Element && el.closest(".o01cr-veil"));
    /** the nearest ancestor of an event's target that matches, when it has a dataset */
    const near = (/** @type {Event} */ e, /** @type {string} */ sel) => {
      const t = e.target instanceof Element ? e.target.closest(sel) : null;
      return t instanceof HTMLElement ? t : null;
    };

    /* The weight of one criterion set by hand: the others share the rest in proportion. */
    function setW(/** @type {ScoreModel} */ m, /** @type {string} */ id, /** @type {number} */ v) {
      const ids = m.scored.map(c => c.id).filter(x => x !== id),
        rest = 100 - v,
        old = ids.reduce((a, x) => a + m.S.w[x], 0) || 1;
      let acc = 0;
      ids.forEach((x, i) => {
        const nv = i === ids.length - 1 ? rest - acc : Math.round((m.S.w[x] * rest) / old);
        m.S.w[x] = Math.max(0, nv);
        acc += m.S.w[x];
      });
      m.S.w[id] = v;
      m.S.from = "hand";
      m.apply();
      saveW();
    }
    /* ---------------- the calibration of the need ---------------- */
    /* "Calibrate" opens the ONE calibration screen, the one of the New need step: calib-dock.js on calib-engine.js, created here with the
     need's own criteria and people. A person carries the AI's reading of each criterion: its number, and the line it quoted as the proof. A
     person not read yet carries none. */
    /** @param {number | string | null} [v] */
    const cyr = v => {
      const r = /(\d{4})/.exec(String(v == null ? "" : v));
      return r ? r[1] : "";
    };
    /** @param {number | string | null} [f] @param {number | string | null} [t] */
    const cspan = (f, t) => {
      const a = cyr(f),
        z = cyr(t);
      return a && z ? (a === z ? a : `${a} to ${z}`) : a ? `${a} to today` : z;
    };
    const ctx = (
      /** @type {string | { name?: string, language?: string, label?: string, title?: string } | null | undefined} */ v
    ) =>
      typeof v === "string"
        ? v.trim()
        : v && typeof v === "object"
          ? String(v.name || v.language || v.label || v.title || "").trim()
          : "";
    function calPerson(/** @type {App} */ K, /** @type {ScoreModel} */ m, /** @type {Person} */ p) {
      const /** @type {{ [id: string]: number }} */ scores = {},
        /** @type {{ [id: string]: boolean }} */ musts = {},
        /** @type {{ [id: string]: string[] }} */ proof = {};
      m.crit.forEach(c => {
        const r = m.read(p, c);
        proof[c.id] = r.pending || r.status === "not_stated" ? [] : [r.ev];
        if (c.must) musts[c.id] = r.status !== "not_met";
        else scores[c.id] = r.v;
      });
      const roles = (p.positions || [])
        .slice(0, 3)
        .map(x => ({
          t: x.title || "",
          c: x.company || "",
          y: cspan(x.from, x.to),
          d: String(x.description || "").trim()
        }))
        .filter(x => x.t || x.c);
      return {
        id: "s" + K.idx(p),
        reviewId: p.bo?.id || p.id || "s" + K.idx(p),
        name: p.short || p.name || "",
        title: p.headline || p.current || "",
        place: K.city(p) || "",
        years: p.years_total != null ? `${p.years_total} years` : "",
        about: String(p.summary || "").trim(),
        roles,
        edu: (p.education || [])
          .map(e => (typeof e === "string" ? e : [e.degree, e.field, e.school].filter(Boolean).join(", ")))
          .filter(Boolean)
          .slice(0, 2),
        langs: [...new Set((p.languages || []).map(ctx).filter(Boolean))],
        skills: [...new Set((p.skills || []).map(ctx).filter(Boolean))],
        scores,
        musts,
        proof,
        unread: m.score(p) == null
      };
    }
    /* the controller of the need's calibration: made once per need, people and criteria; a redraw of the page mounts it again with its state */
    function calDock(/** @type {App} */ K, /** @type {Needs} */ X) {
      const m = X.model,
        sc = m.scored,
        mu = m.musts,
        ppl = calPeople(K, X.open);
      const key = JSON.stringify([
        X.open?.uid || X.open?.id || X.open?.need,
        ppl.map(p => [K.idx(p), p.bo?.id || p.id]),
        sc.map(c => [c.id, c.name]),
        mu.map(c => c.id)
      ]);
      if (C.cd && C.cdKey === key) return C.cd;
      if (C.cd) C.cd.destroy();
      const tot = sc.reduce((a, c) => a + (+m.S.w[c.id] || 0), 0);
      C.cdKey = key;
      C.cdUsed = false;
      const ctl = O01CALDOCK.review({
        people: ppl.map(p => calPerson(K, m, p)),
        criteria: sc.map(c => ({ id: c.id, name: c.name, w0: tot > 0 ? +m.S.w[c.id] || 0 : 1 })),
        musts: mu.map(c => ({ id: c.id, name: c.name })),
        saved: [],
        reviews: X.open?.reviews,
        applied: X.open?.reviewApplied,
        onReview(reviews, weights) {
          if (!X.open) return;
          X.open.reviews = reviews;
          if (weights) {
            Object.assign(m.S.w, weights);
            m.S.from = "round";
            X.open.reviewApplied = reviews.length;
            X.open.calib = { ...X.open.calib, at: new Date().toISOString() };
            C.cdUsed = true;
            m.apply();
            saveW();
          }
          X.save("needs");
        },
        onSave(list, w, applied) {
          /* only "Use these weights" (applied) changes the need, as the old screen's Apply did; an answer alone changes nothing stored */
          if (!applied || !list.some(e => e.k !== "cannot")) return;
          sc.forEach(c => {
            m.S.w[c.id] = applied.weights[c.id] != null ? applied.weights[c.id] : 0;
          });
          m.S.from = "round";
          if (X.open) X.open.calib = ctl.calib();
          C.cdUsed = true;
          m.apply();
          saveW();
          if (X.open) X.save("needs");
        }
      });
      C.cd = ctl;
      return ctl;
    }
    function calOpen() {
      if (C.cd) {
        C.cd.destroy();
        C.cd = null;
      }
      C.cdKey = null;
      C.cdUsed = false;
      C.view = "calib";
    }
    function calView(/** @type {App} */ K, /** @type {Needs} */ X) {
      const m = X.model,
        sc = m.scored;
      /* data-s-stop: this page's stop hook of the calibration (the old Stop had it): leave, the weights as they are unless "Use these weights" saved them */
      const right = `<button class="btn" data-cr-calx data-s-stop>${K.ic("arrow-left")}Back to the criteria</button>`;
      /* One criterion and one person are enough for individual review. */
      const body =
        !sc.length && !m.musts.length
          ? `<section class="card o01crc-st"><div class="o01nn-bnone o01cal-state" data-cal-state>${K.ic("scale")}<span>Add a criterion before reviewing people.</span><button class="btn sm" data-cal-hand>${K.ic("sliders-horizontal")}Set the weights by hand</button></div></section>`
          : `<div class="o01crc-dock" data-cr-dock></div>`;
      return `<div class="o01 o01yt o01crc">${head(K, openN(X), "Calibrate the weights", right)}${body}</div>`;
    }
    function calClose(/** @type {App} */ K) {
      if (C.cd?.pending()) return K.toast("Save or clear your decision before moving on");
      const used = C.cdUsed;
      if (C.cd) {
        C.cd.destroy();
        C.cd = null;
      }
      C.cdKey = null;
      C.cdUsed = false;
      C.view = "main";
      K.toast(used ? "New weights applied to the need" : "Calibration closed. The weights did not change.");
      again(K, false, true);
    }
    /* a reading of the AI came in: the example draws again, never while a window is open (someone is typing) */
    window.addEventListener("app:readings", () => {
      if (GK && !C.pop && C.view === "main" && document.querySelector("#view .o01cr-yx")) again(GK, true);
    });

    /* The window, for the Criteria step of a new need: host = { add(o) -> "" or a refusal line, redraw() }, o = { name, desc, type "must" or
     "nice", w, lib }. */
    O01CRPOP = {
      open(/** @type {App} */ K, X, host) {
        XX = X;
        HOST = host;
        ((X.spec && X.spec._mine) || []).forEach(x => {
          if (x && x.id && !C.mine.some(y => y.id === x.id)) C.mine.push(jc(x));
        });
        C.pop = picking(host);
        host.redraw();
        setTimeout(() => {
          const q = document.querySelector('#view [data-cr-win] [data-fid="q"]');
          if (q instanceof HTMLElement) q.focus();
        }, 30);
      },
      on: () => !!(C.pop && C.pop.host),
      html(/** @type {App} */ K, X) {
        if (!(C.pop && C.pop.host)) return "";
        XX = X;
        const h = popup(K, X);
        C.pop.drawn = true;
        return h;
      },
      inside: el => !!(C.pop && C.pop.host && inPop(el)),
      click: popClick,
      input: popInput,
      change: popChange,
      key(e, /** @type {App} */ K, X) {
        if (C.pop && C.pop.host) popKey(e, K, X);
      },
      close(/** @type {App} */ K) {
        C.pop = null;
        again(K, true);
      }
    };
    shared.SCREENS ??= {};
    shared.SCREENS["o01-criteria"] = {
      states: [["loaded", "Loaded"]],
      title: "Criteria",
      icon: "list-checks",
      nav: "o01-criteria",
      crumbs: (/** @type {App} */ K) => {
        const n = openN(data(K));
        return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}<a data-go="o01-need">${K.esc(n.need)}</a>${K.ic("chevron-right")}<b>Criteria</b>`;
      },
      acts: (/** @type {App} */ K) =>
        `<button class="btn" data-go="o01-need">${K.ic("users")}<span class="lbl">People</span></button><button class="btn${C.view === "calib" ? "" : " pri"}" data-go="o01-search" data-cr-newsearch>${K.ic("plus")}<span class="lbl">New search</span></button>`,
      html(/** @type {App} */ K) {
        GK = K;
        const X = data(K),
          m = X.model;
        if (X.real && !X.open)
          return `<div class="o01 o01nd"><div class="o01col"><section class="card o01ptw big" data-cr-noneed><div class="o01nt-empty"><span class="tile t-soft">${K.ic("list-checks")}</span><b>No need yet</b><small>Criteria belong to a need. Create a need first, then write its criteria.</small><button class="btn sm pri" data-go="o01-newneed">${K.ic("plus")}New need</button></div></section></div></div>`;
        if (C.prepFor !== X.open) {
          if (C.prepFor !== undefined)
            Object.assign(C, { base: null, pop: null, view: "main", note: "", unf: null, p: 0 });
          C.prepFor = X.open;
        }
        prep(m);
        if (!C.keep) C.note = ""; /* "… is saved" is said once, not on a later visit */
        /* "Add as criterion" of a search (cwq=<words>): the window opens on those words, once; back=<the search> draws the way back */
        const q = new URLSearchParams(location.search),
          w = q.get("cwq"),
          bk = q.get("back");
        if (q.get("view") === "o01-criteria") C.back = bk && /^state=(confirm|one)&s=\d+$/.test(bk) ? bk : "";
        if (C.cwq !== (w || "")) {
          C.cwq = w || "";
          C.pop = w ? { draft: draftOf(w.slice(0, 2000)), isNew: true, pick: false, q: "" } : null;
          if (w) C.focus = '[data-fid="desc"]';
        }
        /* "How this is computed" of a profile (crit=<id>&p=<id>): that criterion open and in view, that person in the example. Read once per
         new argument, so the person's own clicks are kept. */
        const pid = (K.arg && K.arg("p")) || "",
          want = (K.arg && K.arg("crit")) || "";
        if (pid !== (C.pidArg || "")) {
          C.pidArg = pid;
          C.pid = K.P.some(x => x.id === pid) ? pid : "";
        }
        if (want !== (C.critArg || "")) {
          C.critArg = want;
          if (m.crit.some(x => x.id === want)) Object.assign(C, { unf: want, toRow: want, pop: null, view: "main" });
        }
        if (shared.O01CRGO && Date.now() - shared.O01CRGO < 5000) {
          shared.O01CRGO = 0;
          if (C.view !== "calib" && ownCrit(X)) calOpen();
        }
        if (!ownCrit(X)) C.view = "main";
        return C.view === "calib" ? calView(K, X) : main(K, X);
      },
      mount(root, /** @type {App} */ K) {
        fitWho(root);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitWho(root));
        if (!O01CRFIT) {
          O01CRFIT = true;
          window.addEventListener("resize", () => {
            const r = document.querySelector("#view .o01ywho");
            if (r) fitWho(r.closest(".scr") || document);
          });
        }
        const X = data(K),
          m = X.model,
          calib = C.view === "calib";
        const dock = calib ? root.querySelector("[data-cr-dock]") : null;
        if (dock instanceof HTMLElement && O01CALDOCK) calDock(K, X).mount(dock);
        /* a phone: the calibration's head is not shown (its line sits under the top bar); its "Back to the criteria" is one of the top bar's actions */
        const acts = document.querySelector("#top .tacts");
        if (acts) {
          acts.querySelectorAll("[data-cr-tb]").forEach(b => b.remove());
          if (calib && PHONE()) {
            acts.insertAdjacentHTML(
              "beforeend",
              `<button type="button" class="btn" data-cr-tb aria-label="Back to the criteria">${K.ic("arrow-left")}</button>`
            );
            acts.lastElementChild?.addEventListener("click", () => calClose(K));
          }
        }
        /* the top bar may be drawn before the view is known */
        document.querySelector("[data-cr-newsearch]")?.classList.toggle("pri", !calib);
        if (C.back)
          root.firstElementChild?.insertAdjacentHTML(
            "afterbegin",
            `<a class="lnk o01cr-back" data-go="o01-searches" data-arg="${K.esc(C.back)}" data-cr-back>${K.ic("arrow-left")}Back to the search</a>`
          );
        K.icons();
        if (C.pop) C.pop.drawn = true;
        root.style.overflow = C.pop ? "hidden" : ""; /* the page behind the window does not scroll */
        if (C.keep && C.top != null) root.scrollTop = C.top;
        C.keep = C.quiet = false;
        if (C.toRow) {
          const r = root.querySelector(`[data-cr-row="${CSS.escape(C.toRow)}"]`);
          C.toRow = "";
          if (r) root.scrollTop += r.getBoundingClientRect().top - root.getBoundingClientRect().top - 12;
        }
        const focus = C.focus ? root.querySelector(C.focus) : null;
        if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
        C.focus = "";
        root.addEventListener("keydown", e => {
          if (!inPop(e.target)) return;
          e.stopPropagation();
          popKey(e, K, X);
        });
        root.addEventListener("input", e => inPop(e.target) && popInput(e, K));
        root.addEventListener("change", e => inPop(e.target) && popChange(e));
        root.addEventListener("click", e => {
          const at = (/** @type {string} */ s) => near(e, s);
          if (C.view === "calib") {
            if (at("[data-cr-calx],[data-cal-hand]")) calClose(K);
            return;
          }
          if (inPop(e.target)) return popClick(e, K, X);
          const row = at("[data-cr-row]"),
            step = at("[data-s-p]");
          const edit = at("[data-cr-edit]");
          if (edit) openEdit(K, X, edit.dataset.crEdit || "");
          else if (row && PHONE())
            openEdit(K, X, row.dataset.crRow || ""); /* a phone: a tap on a criterion opens its editor as a sheet */
          else if (row) {
            C.unf = C.unf === row.dataset.crRow ? null : row.dataset.crRow || null;
            again(K, true);
          } else if (at("[data-cr-add],[data-cr-addtop]")) openPick(K);
          else if (at("[data-cr-confirm]")) {
            X.confirmCrit();
            const wait = calPeople(K, X.open).some(p => X.scoreOf(p) == null);
            K.toast(
              `Criteria confirmed.${!wait ? "" : X.noAi ? " Connect an AI on Connections to get the scores." : " The AI now reads the people of this need."}`
            );
            again(K, false, true);
          } else if (step) {
            const top = calPeople(K, X.open),
              i = C.pid ? top.findIndex(x => x.id === C.pid) : C.p;
            C.pid = "";
            C.p = top.length ? (Math.max(0, i) + Number(step.dataset.sP) + top.length) % top.length : 0;
            again(K, true);
          } else if (at("[data-s-round]")) {
            calOpen();
            again(K, false, true);
          }
        });
      },
      /* the calibration's keys are the dock's own (calib-dock.js listens before the page); this page has no key of its own */
      key: () => false,
      esc(/** @type {App} */ K) {
        if (!C.pop) return;
        C.pop = null;
        again(K, true);
        return true;
      }
    };
  })();
}
