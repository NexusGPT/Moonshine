/*

   O01REASON = {
     line(el, ctx)   mounts a reason line in el; ctx = { K, X, need, person, kind: "yes" | "no", up, onChange(reason), onSave(reason) };
                     returns { get(), set(reason), focus(), valid(), destroy() }
     ask(K, X, need, people, kind)   opens the pop-up (shared dark blurred layer); resolves [{ person, reason }] or null on Cancel
     save(need, person, kind, reason)   stores one choice and returns it
     choices(needId)    every choice of the need, oldest first
     proposals(needId)  { n, reasons, state, weights, texts, added }  (the weight rule is computed here, no AI; texts and added come from the server)
     decide(needId, key, accept)   applies or dismisses one proposal
     on(fn)             fn(kind, needId) after a save or a decide: kind is "choice" or "proposals"
   }
   reason = { good: [criterion id], weak: [criterion id], new: [text], text }
   choice = { id, person, name, kind, reason, by: { id, name }, at, was: { crit, read, score, person } }
   Stored through AppStore under "choices.<need>.<n>" (50 a document). With nostore=1 / sample mode: memory only, nothing written, no server call.
   A reason is valid with one token or three typed characters. A choice without a reason cannot be saved: save() refuses it. */
/** @import { App, Criterion, Need, Needs, Person, ScoreModel } from "../../../src/screen-types.ts" */
/** @import { NeedPageApi } from "./screen-need.js" */
/** @typedef {{ good: string[], weak: string[], new: string[], text: string }} Reason */
/** @typedef {{ id: string, name: string, kind: string, w: number | null, text: string }} SnapCrit */
/** @typedef {{ crit: SnapCrit[], read: { [criterionId: string]: { v: number | string | null | undefined, status: string } }, score: number | null, person: Partial<Person> }} Snapshot */
/** @typedef {{ id: string, person: string | number, name: string, kind: string, reason: Reason, by: { id: string, name: string }, at: string, was: Snapshot }} Choice */
/** @typedef {{ id: string, level?: string, add?: string, why?: string, from?: string[] }} AiText */
/** @typedef {{ name: string, text?: string, why?: string, from?: string[] }} AiAdded */
/** @typedef {{ state: string, texts: AiText[], added: AiAdded[], sample?: boolean }} AiState */
/** @typedef {Need | string} NeedRef */
/** @typedef {Need & { name?: string, __in?: boolean }} PickNeed a need as the picker lists it: askNeed marks the ones the people are already in */
/** @typedef {{ sub?: string | ((k: number, need: Need) => string), one?: boolean, needs?: PickNeed[], at?: number }} AskOpt */
/** @typedef {{ person: Person, reason: Reason }[] | { repick: number } | null} AskResult */
/** @typedef {{ K?: App, X?: Needs, need?: NeedRef, person?: Person | null, kind: string, up?: boolean, onChange?: (r: Reason) => void, onSave?: (r: Reason) => void }} LineCtx */
/** @typedef {{ get(): Reason, set(r: Reason | null | undefined, quiet?: boolean): void, focus(): void, valid(): boolean, destroy(): void }} LineApi */
/** @typedef {{ key: string, id: string, name: string, from: number, to: number, good: number, weak: number, why: string }} WeightLine */
/** @typedef {{ key: string, id: string, name: string, level: string | undefined, add: string | undefined, why: string | undefined, from: string[] }} TextLine */
/** @typedef {{ key: string, name: string, kind: string, text: string | undefined, why: string | undefined, from: string[] }} AddedLine */
/** @typedef {{ n: number, reasons: number, state: string, sample: boolean, weights: WeightLine[], texts: TextLine[], added: AddedLine[] }} Proposals */
/** @typedef {{ need: Need | null, res: { person: Person, reason: Reason }[] } | null} AskNeedResult */
/** @typedef {{
 *   line(el: HTMLElement, ctx: LineCtx): LineApi; ask(K: App, Xo: Needs, need: NeedRef, people: Person[], kind: string, opt?: AskOpt): Promise<AskResult>;
 *   askNeed(K: App, Xo: Needs, people: Person[], opt?: { sub?: AskOpt["sub"] }): Promise<AskNeedResult>;
 *   askSeq(K: App, Xo: Needs, people: Person[], nm: string, go: () => void, done?: () => void): boolean;
 *   noYes(need: NeedRef, people: Person[]): Person[]; openNeeds(Xo: Needs, people: Person[]): { n: Need, in: boolean }[];
 *   save(need: NeedRef, person: Person | string, kind: string, reason: Reason): Choice; choices(id: NeedRef): Choice[]; proposals(needId: NeedRef): Proposals;
 *   decide(needId: NeedRef, key: string, accept: boolean): boolean; on(fn: (kind: string, needKey: string) => void): () => void; valid(r: Reason | null | undefined): boolean;
 * }} ReasonApi what the other screens ask of the reasons */
import { AppStore } from "./store.js";
import { APPBRAND, APPWORDS } from "./words.js";
import { AiSampleLine } from "./ai-sample-line.js";
import { O01X } from "./data.js";
import { O01NEED, O01NEEDPPL } from "./screen-need.js";
import { O01TEAM } from "./screen-team.js";
import { APP } from "../_kit/app.js";
import { oneOf } from "./dom.js";

/** @type {ReasonApi} */
export let O01REASON;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const ST = () => AppStore,
      OFF = () => !ST() || ST().off,
      PER = 50;
    /* J22.3: the sample-answer line beside the reason menu while the reasons are written by the canned runner. Known from the last answer of
     ai-reasons (its sample flag), else from GET /api/v3/connections (the card of kind "ai-steps" named "canned"), asked once. */
    /** @type {boolean | null} */
    let SAMPLE = null,
      askedConn = false;
    const askConn = () => {
      if (askedConn || OFF() || SAMPLE != null) return;
      askedConn = true;
      fetch("/api/v3/connections")
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          const c =
            j && Array.isArray(j.cards)
              ? j.cards.find((/** @type {{ kind?: string }} */ x) => x && x.kind === "ai-steps")
              : null;
          if (SAMPLE == null && c) SAMPLE = c.name === "canned";
        })
        .catch(e => console.info("[app reasons] connections: " + e));
    };
    const sampleOn = () => SAMPLE === true;
    const esc = (/** @type {unknown} */ s) =>
      String(s == null ? "" : s).replace(
        /[&<>"]/g,
        c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c
      );
    /** @type {{ [icon: string]: string }} */
    const PATH = {
      "thumbs-up":
        '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
      "thumbs-down":
        '<path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/>',
      plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
      minus: '<path d="M5 12h14"/>',
      x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
      bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
      sparkles: '<path d="M9.94 14.34 12 21l2.06-6.66L21 12l-6.94-2.34L12 3 9.94 9.66 3 12z"/>'
    };
    /* inline icons: no scan of the whole page by the icon library while a person types */
    const ic = (/** @type {string} */ n) =>
        `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATH[n] || ""}</svg>`,
      icons = () => {};
    const still = () =>
      document.documentElement.classList.contains("still") ||
      !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const nkey = (/** @type {NeedRef | null | undefined} */ need) =>
      need == null
        ? ""
        : typeof need === "string"
          ? need
          : O01NEED && O01NEED.key
            ? O01NEED.key(need)
            : String(need.id != null ? need.id : need.client + "|" + need.need);
    const san = (/** @type {string} */ s) =>
      String(s)
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "need";
    /** @type {{ [needKey: string]: Choice[] }} */
    const mem = {},
      /** @type {{ [needKey: string]: AiState }} */
      ai = {},
      /** @type {{ [needKey: string]: string[] }} */
      dec = {},
      /** @type {((kind: string, needKey: string) => void)[]} */
      subs = [],
      /** @type {{ [needKey: string]: ReturnType<typeof setTimeout> }} */
      tm = {};
    /** @returns {Needs} */
    const X = () => O01X;
    const M = () => X().model;
    /** @returns {Reason} */
    const empty = () => ({ good: [], weak: [], new: [], text: "" });
    const valid = (/** @type {Reason | null | undefined} */ r) =>
      !!r &&
      ((r.good || []).length + (r.weak || []).length + (r.new || []).length > 0 ||
        String(r.text || "").trim().length >= 3);
    const needOf = (/** @type {string} */ id) => {
      const x = X();
      return (x && x.needs.find(n => nkey(n) === id)) || x.open;
    };

    /* ---------- the store ---------- */
    const docKey = (/** @type {string} */ id, /** @type {number} */ n) => `choices.${san(id)}.${n}`;
    function load(/** @type {string} */ id) {
      if (mem[id]) return mem[id];
      /** @type {Choice[]} */
      const out = [];
      if (OFF()) return (mem[id] = out);
      for (let n = 0; n < 200; n++) {
        /** @type {Choice[]} */
        const d = ST().get(docKey(id, n), [], 1);
        out.push(...d);
        if (d.length < PER) break;
      }
      return (mem[id] = out);
    }
    const persist = (/** @type {string} */ id, /** @type {Choice} */ c) => {
      if (OFF()) return;
      const all = load(id),
        n = Math.floor((all.length - 1) / PER),
        /** @type {Choice[]} */
        d = ST().get(docKey(id, n), [], 1);
      if (!d.some(x => x.id === c.id)) d.push(c);
      ST().save(docKey(id, n));
    };
    const decKeys = (/** @type {string} */ id) => {
      if (dec[id]) return dec[id];
      if (OFF()) return (dec[id] = []);
      return (dec[id] = ST().get(`choices.${san(id)}.dec`, [], 1));
    };
    const emit = (/** @type {string} */ kind, /** @type {string} */ id) =>
      subs.slice().forEach(f => {
        try {
          f(kind, id);
        } catch (e) {
          console.error(e);
        }
      });

    /* ---------- what Moonshine knew at the moment of the choice ---------- */
    function snapshot(/** @type {Person | null | undefined} */ p) {
      const m = M(),
        c = JSON.parse(JSON.stringify(p || {}));
      delete c.picture;
      delete c.img;
      /** @type {Snapshot["read"]} */
      const read = {};
      m.crit.forEach(k => {
        if (!p) return;
        try {
          const r = m.read(p, k);
          read[k.id] = { v: r.v, status: r.status };
        } catch (e) {
          /* not read */
        }
      });
      return {
        crit: m.crit.map(k => ({
          id: k.id,
          name: k.name,
          kind: k.must ? "must" : k.type || "scored",
          w: k.must ? null : m.S.w[k.id] || 0,
          text: k.def || ""
        })),
        read,
        score: p ? p.score : null,
        person: c
      };
    }
    const me = () => {
      const t = O01TEAM && O01TEAM.me && O01TEAM.me(),
        u = ST() && ST().me && ST().me();
      return {
        id: (u && u.userId) || "",
        name: (t && t.n) || (APP && APP.H && APP.H.member) || "Someone"
      };
    };
    function save(
      /** @type {NeedRef} */ need,
      /** @type {Person | string} */ person,
      /** @type {string} */ kind,
      /** @type {Reason} */ reason
    ) {
      if (!valid(reason)) throw new Error("A choice needs a reason");
      const id = nkey(need),
        p = person && typeof person === "object" ? person : APP.P.find(x => x.id === person);
      const c = {
        id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        person: p ? (p.id != null ? p.id : APP.idx(p)) : typeof person === "object" ? "" : person,
        name: p ? p.short || p.name : "",
        kind,
        reason: {
          good: [...(reason.good || [])],
          weak: [...(reason.weak || [])],
          new: [...(reason.new || [])],
          text: String(reason.text || "").trim()
        },
        by: me(),
        at: new Date().toISOString(),
        was: snapshot(p)
      };
      load(id).push(c);
      persist(id, c);
      emit("choice", id);
      askSoon(id);
      return c;
    }
    const choices = (/** @type {NeedRef} */ id) => load(nkey(id)).slice();

    /* ---------- the words go to the server once after a save (never while typing) ---------- */
    function askSoon(/** @type {string} */ id) {
      if (OFF()) return;
      clearTimeout(tm[id]);
      tm[id] = setTimeout(async () => {
        const n = needOf(id),
          m = M(),
          list = load(id);
        if (!n || !list.length) return;
        ai[id] = Object.assign(ai[id] || {}, { state: "asking" });
        emit("proposals", id);
        try {
          const r = await fetch("/api/v3/ai-reasons", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              need: {
                title: n.need,
                criteria: m.crit.map(c => ({
                  id: c.id,
                  name: c.name,
                  kind: c.must ? "must" : "nice",
                  text: c.def || "",
                  levels: []
                }))
              },
              reasons: list.map(c => ({
                kind: c.kind,
                good: c.reason.good,
                weak: c.reason.weak,
                new: c.reason.new,
                text: c.reason.text
              }))
            })
          });
          const j = r.ok ? await r.json() : null;
          if (j && j.available !== false) SAMPLE = j.sample === true;
          ai[id] = !j
            ? { state: "failed", texts: [], added: [] }
            : j.available === false
              ? { state: "none", texts: [], added: [] }
              : {
                  state: "ready",
                  texts: Array.isArray(j.texts) ? j.texts : [],
                  added: Array.isArray(j.added) ? j.added : [],
                  sample: j.sample === true
                };
        } catch (e) {
          ai[id] = { state: "failed", texts: [], added: [] };
        }
        emit("proposals", id);
      }, 600);
    }

    /* The weight rule: a reason names a criterion by a token or by a word of the criterion's name in its own words (4 letters or more,
     a final "s" aside), once per reason. Named good in a Select or weak in a Skip, the criterion decided the choice: STEP points; named
     the other way: half a step back. The weights are then put back to 100 and the one criterion that moves most (3 points or more)
     is proposed: accepting it spreads the rest over the others in their own proportions (setWeight). */
    const STEP = 10;
    const stems = (/** @type {string | undefined} */ t) =>
      new Set(
        String(t || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .split(/[^a-z0-9]+/)
          .filter(w => w.length >= 4)
          .map(w => w.replace(/s$/, ""))
      );
    function weightLines(/** @type {string} */ id, /** @type {Choice[]} */ list) {
      const m = M(),
        sc = m.crit.filter(c => !c.must);
      if (!sc.length) return [];
      /** @type {{ [criterionId: string]: { good: number, weak: number, d: number } }} */
      const cnt = {},
        /** @type {{ [criterionId: string]: Set<string> }} */
        nm = {};
      sc.forEach(c => {
        cnt[c.id] = { good: 0, weak: 0, d: 0 };
        nm[c.id] = stems(c.name);
      });
      list.forEach(ch => {
        const r = ch.reason || {},
          said = stems(r.text),
          good = new Set(r.good || []),
          weak = new Set(r.weak || []);
        sc.forEach(c => {
          if (good.has(c.id) || weak.has(c.id)) return;
          if ([...said].some(w => nm[c.id].has(w))) (ch.kind === "yes" ? good : weak).add(c.id);
        });
        good.forEach(k => {
          const o = cnt[k];
          if (!o) return;
          o.good++;
          o.d += ch.kind === "yes" ? STEP : -STEP / 2;
        });
        weak.forEach(k => {
          const o = cnt[k];
          if (!o) return;
          o.weak++;
          o.d += ch.kind === "no" ? STEP : -STEP / 2;
        });
      });
      const raw = sc.map(c => Math.max(5, (m.S.w[c.id] || 0) + cnt[c.id].d)),
        tot = raw.reduce((a, b) => a + b, 0) || 1,
        exact = raw.map(v => (v * 100) / tot);
      const to = exact.map(Math.floor);
      let left = 100 - to.reduce((a, b) => a + b, 0);
      exact
        .map((v, i) => [v - Math.floor(v), i])
        .sort((a, b) => b[0] - a[0])
        .forEach(([, i]) => {
          if (left > 0) {
            to[i]++;
            left--;
          }
        });
      /** @type {{ key: string, id: string, name: string, from: number, to: number, good: number, weak: number, why: string }[]} */
      const out = [];
      sc.forEach((c, i) => {
        const from = m.S.w[c.id] || 0,
          o = cnt[c.id];
        if (Math.abs(to[i] - from) < 3) return;
        out.push({
          key: `w:${c.id}:${list.length}`,
          id: c.id,
          name: c.name,
          from,
          to: to[i],
          good: o.good,
          weak: o.weak,
          why:
            o.good + o.weak
              ? `Named good in ${o.good} ${o.good === 1 ? "reason" : "reasons"}, weak in ${o.weak}`
              : "Never named in a reason"
        });
      });
      return out.sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from)).slice(0, 1);
    }
    function proposals(/** @type {NeedRef} */ needId) {
      const id = nkey(needId),
        list = load(id),
        skip = new Set(decKeys(id)),
        a = ai[id] || { state: "none", texts: [], added: [] };
      const key = (/** @type {string} */ t, /** @type {{ id?: string, name?: string }} */ o, /** @type {number} */ i) =>
        `${t}:${o.id || o.name || i}:${list.length}`;
      return {
        n: list.length,
        reasons: list.filter(c => valid(c.reason)).length,
        state: a.state,
        sample:
          a.state === "ready" &&
          a.sample === true &&
          !!((a.texts || []).length || (a.added || []).length) /* the line only beside an answer that shows */,
        weights: weightLines(id, list).filter(w => !skip.has(w.key)),
        texts: (a.texts || [])
          .map((t, i) => {
            const c = M().crit.find(x => x.id === t.id);
            return {
              key: key("t", t, i),
              id: t.id,
              name: (c && c.name) || t.id,
              level: t.level,
              add: t.add,
              why: t.why,
              from: t.from || []
            };
          })
          .filter(t => !skip.has(t.key)),
        added: (a.added || [])
          .map((t, i) => ({
            key: key("a", t, i),
            name: t.name,
            kind: "nice",
            text: t.text,
            why: t.why,
            from: t.from || []
          }))
          .filter(t => !skip.has(t.key))
      };
    }
    function setWeight(/** @type {ScoreModel} */ m, /** @type {string} */ id, /** @type {number} */ to) {
      const sc = m.crit.filter(c => !c.must),
        rest = sc.filter(c => c.id !== id),
        room = 100 - to,
        tot = rest.reduce((a, c) => a + (m.S.w[c.id] || 0), 0) || 1;
      const ex = rest.map(c => ((m.S.w[c.id] || 0) * room) / tot),
        fl = ex.map(Math.floor);
      let left = room - fl.reduce((a, b) => a + b, 0);
      ex.map((v, i) => [v - Math.floor(v), i])
        .sort((a, b) => b[0] - a[0])
        .forEach(([, i]) => {
          if (left > 0) {
            fl[i]++;
            left--;
          }
        });
      m.S.w[id] = to;
      rest.forEach((c, i) => {
        m.S.w[c.id] = fl[i];
      });
    }
    function decide(/** @type {NeedRef} */ needId, /** @type {string} */ key, /** @type {boolean} */ accept) {
      const id = nkey(needId),
        p = proposals(id),
        x = X(),
        m = M();
      let any = false;
      const w = p.weights.find(o => o.key === key),
        t = p.texts.find(o => o.key === key),
        a = p.added.find(o => o.key === key);
      if (!w && !t && !a) return false;
      if (accept) {
        if (w) {
          setWeight(m, w.id, w.to);
          m.apply();
          x.save("model");
          if (!OFF()) x.save("data");
        } else if (t) {
          const c = m.crit.find(k => k.id === t.id);
          if (c) {
            c.def = `${c.def || ""} ${t.add || ""}`.trim();
            x.save("model");
            if (!OFF()) x.save("data");
          }
        } else if (a && typeof x.addCrit === "function") {
          x.addCrit([
            { name: a.name, source: String(a.text || "").trim() || a.name, must: false }
          ]); /* addCrit keeps `source` as the description of the new criterion: it starts with the proposal's text */
        }
        any = true;
      }
      const d = decKeys(id);
      if (!d.includes(key)) d.push(key);
      if (!OFF()) ST().save(`choices.${san(id)}.dec`);
      emit("proposals", id);
      return accept ? any : true;
    }

    /* ---------- the reason line ---------- */
    /** @type {{ [status: string]: string }} */
    const READ = { met: "Met", probable: "Likely", not_stated: "Not stated", not_met: "Not met" };
    const strength = (/** @type {{ status: string, v?: number | string | null } | null} */ r) =>
      !r
        ? 5
        : r.status === "met" && r.v == null
          ? 9
          : r.v != null
            ? +r.v
            : r.status === "met"
              ? 9
              : r.status === "probable"
                ? 7
                : r.status === "not_stated"
                  ? 4
                  : 0;
    function items(/** @type {LineCtx} */ ctx, /** @type {string} */ typed) {
      const m = M(),
        q = typed.trim().toLowerCase(),
        p = ctx.person;
      const list = m.crit.map(c => {
        /** @type {ReturnType<ScoreModel["read"]> | null} */
        let r = null;
        try {
          r = p ? m.read(p, c) : null;
        } catch (e) {
          r = null;
        }
        const s = strength(r),
          good = p ? s >= 6 : ctx.kind !== "no";
        return {
          id: c.id,
          name: c.name,
          good,
          label: !p ? "" : c.must ? (r && READ[r.status]) || "" : `${Math.round(s)} of 10`,
          hit: q && c.name.toLowerCase().includes(q) ? 1 : 0,
          s
        };
      });
      list.sort((a, b) => b.hit - a.hit || (ctx.kind === "no" ? a.s - b.s : b.s - a.s));
      return list;
    }
    function line(/** @type {HTMLElement} */ el, /** @type {LineCtx} */ ctx) {
      askConn();
      let R = empty(),
        open = false,
        hi = -1,
        /** @type {ReturnType<typeof items>} */
        list = [],
        dead = false;
      const m = () => M(),
        nameOf = (/** @type {string} */ id) => m().crit.find(c => c.id === id)?.name || id;
      el.classList.add("o01rs-host");
      el.innerHTML = `<div class="o01rs" data-rs-line><span class="o01rs-tks"></span><input class="o01rs-in" data-rs-in autocomplete="off" spellcheck="false" aria-label="Why?" aria-autocomplete="list"><div class="o01rs-mn" data-rs-menu hidden></div></div>`;
      const box = el.querySelector(".o01rs"),
        tks = box?.querySelector(".o01rs-tks"),
        inp = box?.querySelector("input"),
        mn = box?.querySelector(".o01rs-mn");
      if (
        !(
          box instanceof HTMLElement &&
          tks instanceof HTMLElement &&
          inp instanceof HTMLInputElement &&
          mn instanceof HTMLElement
        )
      )
        throw new Error("The reason line's markup is missing");
      const pop = el.closest(".o01ov");
      if (pop) {
        mn.classList.add("fx");
        pop.appendChild(mn);
      }
      const tk = (
        /** @type {string} */ cls,
        /** @type {string} */ icn,
        /** @type {string} */ t,
        /** @type {string} */ kind,
        /** @type {string} */ v
      ) => `<span class="o01rs-tk ${cls}" data-rs-tk="${kind}" data-v="${esc(v)}">${ic(icn)}${esc(t)}</span>`;
      const draw = () => {
        tks.innerHTML =
          R.good.map(i => tk("g", "thumbs-up", nameOf(i), "good", i)).join("") +
          R.weak.map(i => tk("w", "thumbs-down", nameOf(i), "weak", i)).join("") +
          R.new.map(t => tk("n", "plus", t, "new", t)).join("");
        inp.placeholder = R.good.length + R.weak.length + R.new.length ? "" : "Why? Type, or pick a criterion";
        if (tks.children.length) icons();
      };
      const change = () => {
        box.classList.toggle("ok", valid(R));
        if (typeof ctx.onChange === "function") ctx.onChange(get());
      };
      const get = () => ({ good: [...R.good], weak: [...R.weak], new: [...R.new], text: R.text });
      const place = () => {
        if (!mn.classList.contains("fx")) return;
        const b = box.getBoundingClientRect();
        mn.style.left = b.left + "px";
        mn.style.width = Math.max(340, b.width) + "px";
        if (ctx.up) {
          mn.style.bottom = innerHeight - b.top + 6 + "px";
          mn.style.top = "auto";
        } else {
          mn.style.top = b.bottom + 6 + "px";
        }
      };
      const menu = () => {
        const typed = inp.value;
        list = items(ctx, typed);
        const q = typed.trim();
        const rows = list
          .map(
            (c, i) =>
              `<div class="o01rs-mi ${i === hi ? "on" : ""}" data-rs-mi="${i}" role="option"><span class="${c.good ? "g" : "w"}">${ic(c.good ? "thumbs-up" : "thumbs-down")}</span>${esc(c.name)}<small>${esc(c.label)}</small></div>`
          )
          .join("");
        const nw =
          q.length >= 3
            ? `<div class="o01rs-ms">Your own words</div><div class="o01rs-mi ${hi === list.length ? "on" : ""}" data-rs-mi="${list.length}" role="option"><span class="b">${ic("plus")}</span>New criterion: "${esc(q)}"<small>${esc(APPBRAND.name)} writes it</small></div>`
            : "";
        mn.innerHTML = `<div class="o01rs-ms">Criteria of this need</div>${rows}${nw}${sampleOn() && AiSampleLine ? AiSampleLine.html(true) : ""}`;
        open = true;
        mn.hidden = false;
        box.classList.toggle("up", !!ctx.up && !mn.classList.contains("fx"));
        place();
        icons();
      };
      const close = () => {
        open = false;
        hi = -1;
        mn.hidden = true;
      };
      const add = (/** @type {number} */ i) => {
        const q = inp.value.trim();
        if (i === list.length) {
          if (q.length < 3) return;
          R.new.push(q);
        } else {
          const c = list[i];
          if (!c) return;
          const a = c.good ? R.good : R.weak,
            o = c.good ? R.weak : R.good;
          if (o.includes(c.id)) o.splice(o.indexOf(c.id), 1);
          if (!a.includes(c.id)) a.push(c.id);
        }
        inp.value = "";
        R.text = "";
        close();
        draw();
        change();
        inp.focus();
      };
      inp.addEventListener("input", () => {
        R.text = inp.value;
        hi = -1;
        if (inp.value.trim()) menu();
        else close();
        change();
      });
      inp.addEventListener("focus", () => box.classList.add("act"));
      inp.addEventListener("blur", () => {
        box.classList.remove("act");
        setTimeout(() => {
          if (!dead && document.activeElement !== inp) close();
        }, 160);
      });
      inp.addEventListener("keydown", e => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!open) {
            hi = -1;
            menu();
          }
          const n = list.length + (inp.value.trim().length >= 3 ? 1 : 0);
          hi = e.key === "ArrowDown" ? (hi + 1 >= n ? -1 : hi + 1) : hi - 1 < -1 ? n - 1 : hi - 1;
          menu();
          const on = mn.querySelector(".on");
          if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
        } else if (e.key === "Enter") {
          e.preventDefault();
          if (open && hi > -1) return add(hi);
          if (valid(R) && typeof ctx.onSave === "function") {
            e.stopPropagation();
            ctx.onSave(get());
          }
        } else if (e.key === "Escape") {
          if (open) {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        } else if (e.key === "Backspace" && !inp.value) {
          const k = R.new.length ? R.new : R.weak.length ? R.weak : R.good;
          if (k.length) {
            k.pop();
            draw();
            change();
          }
        }
      });
      box.addEventListener("mousedown", e => {
        if (e.target instanceof Element && e.target.closest(".o01rs-mi")) e.preventDefault();
      });
      const click = (/** @type {MouseEvent} */ e) => {
        const t = e.target instanceof Element ? e.target : null,
          mi = t?.closest("[data-rs-mi]");
        if (mi instanceof HTMLElement && mn.contains(mi)) return add(Number(mi.dataset.rsMi));
        if (t?.closest(".o01rs") && !t.closest(".o01rs-mn")) {
          inp.focus();
          if (!inp.value) {
            hi = -1;
            menu();
          }
        }
      };
      box.addEventListener("click", click);
      mn.addEventListener("click", click);
      draw();
      change();
      return {
        get,
        /**
         * @param {Reason | null | undefined} r
         * @param {boolean} [quiet]
         */
        set(r, quiet) {
          R = Object.assign(empty(), {
            good: [...((r && r.good) || [])],
            weak: [...((r && r.weak) || [])],
            new: [...((r && r.new) || [])],
            text: (r && r.text) || ""
          });
          if (inp.value !== R.text) inp.value = R.text;
          draw();
          if (quiet) box.classList.toggle("ok", valid(R));
          else change();
        },
        focus() {
          inp.focus();
        },
        valid: () => valid(R),
        destroy() {
          dead = true;
          if (mn.parentNode) mn.remove();
          el.innerHTML = "";
          el.classList.remove("o01rs-host");
        }
      };
    }

    /* ---------- the pop-up (one line per person) ---------- */
    /* yes-reason (Y3, Y4): opt = { sub } names the act on the second line ("1 person, from the search to the need", "N people, into the sequence <name>");
     past 50 people (or opt.one) the pop-up holds the line "Same reason for all" alone ("N people: one reason for all") and each person gets that reason. */
    /**
     * @param {App} K
     * @param {Needs} Xo
     * @param {NeedRef} need
     * @param {Person[]} people
     * @param {string} kind
     * @param {AskOpt} [opt]
     * @returns {Promise<AskResult>}
     */
    function ask(K, Xo, need, people, kind, opt) {
      return new Promise(resolve => {
        /** @type {NeedPageApi & { stepOf?(p: Person): string }} */
        const stepper = O01NEED;
        const yes = kind !== "no",
          ps = people.filter(Boolean),
          n = ps.length,
          from = (/** @type {Person} */ p) => (stepper && stepper.stepOf ? stepper.stepOf(p) : APPWORDS.stage(0));
        const o = opt || {},
          one = n > 1 && (n > 50 || !!o.one),
          pk =
            Array.isArray(o.needs) && o.needs.length
              ? { at: Math.max(0, o.at || 0) }
              : null; /* reason-b (R4, R5): opt.needs draws the need picker above the lines; a change resolves { repick: i } */
        const root = document.createElement("div");
        root.className = "o01ov o01rs-ov";
        root.setAttribute("data-rs-pop", "");
        root.innerHTML = `<div class="o01sheet o01rs-dlg" role="dialog" aria-label="${yes ? `Why ${esc(APPWORDS.stage(1))}?` : "Why Skipped?"}"><header class="o01rs-dh"><span class="tile sm t-soft">${ic(yes ? "bookmark" : "minus")}</span><b>${yes ? `Why ${esc(APPWORDS.stage(1))}?` : "Why Skipped?"}</b><small data-rs-sub>${o.sub ? esc(o.sub) : n === 1 ? `1 person${yes ? ", from " + esc(from(ps[0])) + " to " + esc(APPWORDS.stage(1)) : ""}` : `${n} people, one line each`}</small><span class="sp"></span><button class="btn icon sm" data-rs-x aria-label="Cancel" data-tip="Cancel  Esc">${ic("x")}</button></header>
        ${pk ? `<div class="o01rs-all o01rs-need"><span>For the need</span><select class="o01rs-sel" data-rs-need aria-label="For the need">${(o.needs || []).map((x, i) => `<option value="${i}"${i === pk.at ? " selected" : ""}>${esc(x.need || x.name || "Need")}${x.__in ? " · in it" : ""}</option>`).join("")}</select></div>` : ""}
        ${n > 1 ? `<div class="o01rs-all${one ? " one" : ""}"><span>Same reason for all${one ? `<small data-rs-one>${n} people: one reason for all</small>` : ""}</span><div data-rs-all></div></div>` : ""}
        <div class="o01rs-ls"${one ? " hidden" : ""}>${one ? "" : ps.map((p, i) => `<div class="o01rs-pr" data-rs-row="${i}"><div class="who">${K.av(p, 28)}<span class="t"><b>${esc(p.short)}</b><small>${esc(K.city(p))}${p.years_total != null ? " · " + p.years_total + " years" : ""}</small></span></div><div data-rs-ln="${i}"></div></div>`).join("")}</div>
        <footer class="o01rs-df"><small>${ic("sparkles")}${esc(APPBRAND.name)} then reviews the reasons and may propose changes to the criteria. Nothing changes before you accept.</small><button class="btn" data-rs-x>Cancel</button><button class="btn pri" data-rs-ok disabled>${one ? "Save" : `0 of ${n} reasons`}</button></footer></div>`;
        document.body.appendChild(
          root
        ); /* on the body, not the screen: a redraw of the page must not take the window away */
        const ok = root.querySelector("[data-rs-ok]"),
          /** @type {(ReturnType<typeof line> | undefined)[]} */
          lines = [],
          /** @type {Reason[]} */
          pend = [],
          /** @type {Set<number>} */
          touched = new Set();
        if (!(ok instanceof HTMLButtonElement)) throw new Error("The reason pop-up's markup is missing");
        let done = false,
          /** @type {ReturnType<typeof line> | null} */
          allLine = null,
          /** @type {ReturnType<typeof setTimeout> | 0} */
          timer = 0;
        /** @type {Reason[]} */
        const applied = [],
          cur = (/** @type {number} */ i) =>
            !touched.has(i) && pend[i] ? pend[i] : lines[i] ? lines[i].get() : empty(),
          val = (/** @type {number} */ i) => valid(cur(i)),
          get = (/** @type {number} */ i) => cur(i);
        const sync = (/** @type {number} */ i) => {
          if (lines[i] && !touched.has(i) && pend[i] && applied[i] !== pend[i]) {
            lines[i].set(pend[i], true);
            applied[i] = pend[i];
          }
        }; /* the typed reason reaches the lines in view; the others when they come into view or into focus */
        const seeIn = () => {
          const ls = root.querySelector(".o01rs-ls");
          if (!(ls instanceof HTMLElement)) return;
          const a = Math.max(0, Math.floor(ls.scrollTop / 46) - 1);
          for (let i = a; i < Math.min(n, a + 12); i++) sync(i);
        };
        const upd = () => {
          if (one) {
            const v = !!allLine && allLine.valid();
            ok.disabled = !v;
            ok.innerHTML = `Save<span class="kbds"><kbd>↵</kbd></span>`;
            return;
          }
          let k = 0;
          for (let i = 0; i < n; i++) if (val(i)) k++;
          ok.disabled = k < n;
          ok.innerHTML = k < n ? `${k} of ${n} reasons` : `Save<span class="kbds"><kbd>↵</kbd></span>`;
        };
        const finish = (/** @type {AskResult} */ v) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          document.removeEventListener("keydown", esc2, true);
          lines.forEach(l => l && l.destroy());
          if (allLine) allLine.destroy();
          root.remove();
          resolve(v);
        };
        const esc2 = (/** @type {KeyboardEvent} */ e) => {
          if (e.key === "Escape" && !e.defaultPrevented) {
            e.preventDefault();
            e.stopPropagation();
            finish(null);
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !ok.disabled) {
            e.preventDefault();
            ok.click();
          }
        };
        document.addEventListener("keydown", esc2, true);
        const saveAll = () =>
          finish(ps.map((p, i) => ({ person: p, reason: one && allLine ? allLine.get() : get(i) })));
        const next = (/** @type {number} */ i) => {
          if (one) {
            if (!ok.disabled) saveAll();
            return;
          }
          let j = -1;
          for (let k = i + 1; k < n && j < 0; k++) if (!val(k)) j = k;
          if (j < 0) for (let k = 0; k < n && j < 0; k++) if (!val(k)) j = k;
          if (j > -1) {
            mount(j);
            lines[j]?.focus();
            const r = root.querySelector(`[data-rs-row="${j}"]`);
            if (r && r.scrollIntoView) r.scrollIntoView({ block: "nearest" });
          } else if (!ok.disabled) saveAll();
        };
        const mount = (/** @type {number} */ i) => {
          if (lines[i] || i >= n) return;
          const el = root.querySelector(`[data-rs-ln="${i}"]`);
          if (!(el instanceof HTMLElement)) return;
          lines[i] = line(el, {
            K,
            X: Xo,
            need,
            person: ps[i],
            kind: yes ? "yes" : "no",
            onChange: () => upd(),
            onSave: () => next(i)
          });
          sync(i);
          const inp = el.querySelector("input");
          inp?.addEventListener("focus", () => sync(i));
          el.addEventListener("input", () => touched.add(i), true);
        };
        /* the first lines at once (the pop-up is on screen in one frame), the rest in small chunks after it */
        const first = one ? 0 : Math.min(n, 9);
        for (let i = 0; i < first; i++) mount(i);
        let at = first;
        const chunk = () => {
          if (done) return;
          for (let k = 0; k < 6 && at < n; k++, at++) mount(at);
          if (at < n) timer = setTimeout(chunk, 0);
        };
        if (!one && at < n) timer = setTimeout(chunk, 30);
        if (n > 1) {
          const allEl = root.querySelector("[data-rs-all]");
          if (allEl instanceof HTMLElement)
            allLine = line(allEl, {
              K,
              X: Xo,
              need,
              person: null,
              kind: yes ? "yes" : "no",
              onChange: (/** @type {Reason} */ r) => {
                if (one) return upd();
                for (let i = 0; i < n; i++) if (!touched.has(i)) pend[i] = r;
                seeIn();
                upd();
              },
              onSave: () => next(-1)
            });
        }
        root.addEventListener("click", e => {
          const t = e.target instanceof Element ? e.target : null;
          if (e.target === root || t?.closest("[data-rs-x]")) finish(null);
          else if (t?.closest("[data-rs-ok]") && !ok.disabled) saveAll();
        });
        const sel = oneOf(root, "[data-rs-need]", HTMLSelectElement);
        if (sel) {
          sel.addEventListener("change", () => finish({ repick: +sel.value }));
          /* the arrows change the need on every system (a closed select on a Mac opens its menu on an arrow instead) */
          sel.addEventListener("keydown", e => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const j = Math.max(
              0,
              Math.min(sel.options.length - 1, sel.selectedIndex + (e.key === "ArrowDown" ? 1 : -1))
            );
            if (j !== sel.selectedIndex) {
              sel.selectedIndex = j;
              finish({ repick: j });
            }
          });
        }
        root.querySelector(".o01rs-ls")?.addEventListener("scroll", seeIn, { passive: true });
        upd();
        const f0 = sel || allLine || lines[0];
        if (f0) f0.focus();
      });
    }
    /* reason-b (R3, R4): the people of a list with no saved "yes" choice on the need (the newest choice of a person counts) */
    const pkey = (/** @type {Person | string} */ p) =>
      p && typeof p === "object" ? String(p.id != null ? p.id : APP.idx(p)) : String(p);
    function noYes(/** @type {NeedRef} */ need, /** @type {Person[]} */ people) {
      /** @type {Map<string, string>} */
      const last = new Map();
      choices(need).forEach(c => last.set(String(c.person), c.kind));
      return (people || []).filter(p => p && last.get(pkey(p)) !== "yes");
    }
    /* The open needs (not paused, archived or filled), the ones a person
     is already in first; one pick for the group; then the reason lines for the people with no "yes" on the picked need. Resolves { need, res } (res [] when
     nobody is left to ask) or null on Cancel; with no open need it resolves { need: null, res: [] } at once and opens nothing. */
    /* open-rule: whether a need is closed is asked of data.js (Xo.needOpen); a paused or filled need is still left out here */
    function openNeeds(/** @type {Needs} */ Xo, /** @type {Person[]} */ people) {
      const ns = ((Xo && Xo.needs) || []).filter(n => n && Xo.needOpen(n) && !["paused", "filled"].includes(n.state)),
        P = O01NEEDPPL;
      const inIt = (/** @type {Need} */ n) => {
        try {
          if (!P) return false;
          /** @type {Set<string | null>} */
          const w = new Set(P.of(n).who || []);
          return people.some(p => w.has(P.who(p)));
        } catch (e) {
          return false;
        }
      };
      const a = ns.map(n => ({ n, in: inIt(n) }));
      return a.filter(x => x.in).concat(a.filter(x => !x.in));
    }
    /**
     * @param {App} K
     * @param {Needs} Xo
     * @param {Person[]} people
     * @param {{ sub?: AskOpt["sub"] }} [opt]
     */
    function askNeed(K, Xo, people, opt) {
      const o = opt || {},
        L = openNeeds(Xo, people);
      if (!L.length) return Promise.resolve({ need: null, res: [] });
      const needs = L.map(x => Object.assign(Object.create(x.n), { __in: x.in, need: x.n.need }));
      /** @returns {Promise<AskNeedResult>} */
      const go = (/** @type {number} */ at) => {
        const need = L[at].n,
          ps = noYes(need, people),
          k = ps.length;
        const sub =
          typeof o.sub === "function"
            ? o.sub(k, need)
            : `${k} ${k === 1 ? "person" : "people"}, for the need ${need.need || ""}`;
        return ask(K, Xo, need, ps, "yes", { sub, needs, at }).then(r =>
          r && "repick" in r ? go(r.repick) : r ? { need, res: r } : null
        );
      };
      return go(0);
    }
    /* reason-b (R4): an add to the sequence <nm> that names no need: askNeed, then Save stores each reason on the picked need and go() adds; Cancel: done() only.
     Returns false (and asks nothing) when there is no open need: the caller adds at once. */
    /**
     * @param {App} K
     * @param {Needs} Xo
     * @param {Person[]} people
     * @param {string} nm
     * @param {() => void} go
     * @param {() => void} [done]
     */
    function askSeq(K, Xo, people, nm, go, done) {
      const ps = (people || []).filter(Boolean);
      if (!openNeeds(Xo, ps).length) return false;
      askNeed(K, Xo, ps, {
        sub: (k, n) =>
          k
            ? `${k} ${k === 1 ? "person" : "people"}, into the sequence ${nm}, for the need ${n.need}`
            : `Every person has a reason on the need ${n.need}`
      }).then(r => {
        const picked = r && r.need;
        if (r && picked) r.res.forEach(x => save(picked, x.person, "yes", x.reason));
        if (r) go();
        if (done) done();
      });
      return true;
    }
    O01REASON = {
      line,
      ask,
      askNeed,
      askSeq,
      noYes,
      openNeeds,
      save,
      choices,
      proposals,
      decide,
      on: (/** @type {(kind: string, needKey: string) => void} */ fn) => {
        if (typeof fn === "function") subs.push(fn);
        return () => {
          const i = subs.indexOf(fn);
          if (i > -1) subs.splice(i, 1);
        };
      },
      valid
    };
  })();
}
