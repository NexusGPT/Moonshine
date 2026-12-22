/* O01TABLE: the one table of people. A column model goes in; html and mount come out.
   It carries what the table of the app starter has (search that also builds filters, filters on any column with removable chips, quick
   filters, saved views, sort on several levels, columns shown, hidden, ordered and sized, a tick per row with actions on the ticked rows,
   CSV export, the keyboard), plus what Moonshine adds: rows grouped by a column with a count and an average per group.
   The People page and the results of a search use it the same way as the page of one need. HANDOFF.md of lane draw-need-r says how.

   const T = O01TABLE({
     id, title, file,                    // file: the start of the exported file name
     cols(K) -> [{ id, g, l, w, td(p), v(p), t: "text"|"num"|"enum"|"list", opts, th, cl, group, quick, link, edit, gl(v) }],
     name: { l, w, td(p, rank), v(p), q(p) },  // the first column, fixed while the table moves sideways
     rows(K) -> people,  key(p) -> id,  tie(a, b),  sel() -> id of the open row,  open(id),  redraw(),
     views: [{ id, name, ic, st: { f, sort, group, hide } }],  head(K) -> html,  roll(rows) -> html,
     bulk(K, n) -> html,  act(name, ids),  edit(ids, colId, value),  editable: [colId] });
   T.html(K), T.mount(root, K), T.set(partial), T.keep(), T.esc1(), T.esc2(), T.key(k, e, K), T.state */
/** @import { App } from "../../../src/screen-types.ts" */
/**
 * @typedef {string | number | string[] | null | undefined} TCell the value of a column for one line
 * @typedef {{ c: string, op: string, v: string | string[] }} TFilter
 * @typedef {{ k: string, d: number }} TSort
 * @typedef {{ f: TFilter[], sort: TSort[], group: string | null, hide: string[] }} TView
 * @typedef {{ id: string, name: string, ic?: string, mine?: boolean, st: TView }} TSaved
 * @typedef {{ stale?: boolean, note?: string, menuNote?: boolean, items: { v: string, n: number }[] }} TFacet the values of a quick filter, asked from the answer
 * @typedef {{ q: string, f: TFilter[], sort: TSort[], view: string }} TRemoteAsk
 * @typedef {{ k: string, id: string | number, f: () => string, g?: boolean }} TItem one drawn line of the table
 * @typedef {{ f: TFilter[], sort: TSort[], group: string | null, hide: string[], order: string[], wd: { [colId: string]: number }, view: string, coll: string[], gone: (string | number)[], mine: TSaved[] }} TStored what the database keeps for one table
 */
/**
 * @template R
 * @typedef {{ id: string, g?: string, l: string, w?: number, t?: string, u?: string, qo?: number, dir?: string[], cl?: string,
 *   quick?: boolean, group?: boolean, must?: boolean, opts?: string[], gl?: (v: string) => string, fl?: string, ql?: string, th?: string,
 *   v: (r: R) => TCell, td?: (r: R, rank?: number) => string }} TCol
 */
/**
 * @template R
 * @typedef {{ l: string, g?: string, w?: number, v: (r: R) => string, q?: (r: R) => string, td: (r: R, rank?: number) => string }} TName
 */
/**
 * The lines are not in the page: the table asks the answer for the ones on screen.
 * @template R
 * @typedef {{ version(): number, total(): number, line(i: number): (R & { __gh?: undefined }) | { __gh: string } | undefined, gh(h: { __gh: string }, i: number): string,
 *   need(a: number, b: number): void, query(st: TRemoteAsk): void, every?(): Promise<R[]>, can: { filter?: string[], find?: string[], sort?: string[] },
 *   count(): number | string, of(): string, emptyTitle(): string, emptyText(): string, foot(first: number): string,
 *   viewCount(id: string): number | string, facet(id: string, text: string, st: TRemoteAsk): Promise<TFacet | null | undefined>,
 *   menuNote?(id: string, fx: TFacet): string | undefined }} TRemote
 */
/**
 * What a page gives the table.
 * @template R
 * @typedef {{ id: string, title?: string, file?: string, oneLabel?: boolean, store?: string, cols(K: App): TCol<R>[], name: TName<R>,
 *   rows(K: App): R[], key(r: R): string | number, tie?(a: R, b: R): number, last?: { col: string, is(r: R): boolean | number },
 *   sel?(): string | number | null, open(id: string | number): void, redraw(): void, views?: TSaved[], bulk?(K: App, n: number): string,
 *   remote?: TRemote<R>, remove?(ids: (string | number)[]): void, person?(r: R): import("../../../src/screen-types.ts").Person, editable?: string[],
 *   edit?(ids: (string | number)[], field: string, value: string, how?: string): unknown,
 *   beforeEdit?(o: { ids: (string | number)[], field: string, value: string }): boolean | Promise<boolean>,
 *   afterSlide?(): void, afterFill?(): void, banner?(K: App): string, head?(K: App): string, roll?(ps: R[]): string, rowCls?(r: R): string | undefined, hidden?(r: R, f: TFilter[]): boolean,
 *   always?(r: R): boolean, keepTicks?: boolean }} TableSpec
 */
/**
 * @template R
 * @typedef {{
 *   q: string, f: TFilter[], sort: TSort[], group: string | null, coll: Set<string>, hide: Set<string>,
 *   order: string[], wd: { [colId: string]: number }, tick: Set<string | number>, gone: Set<string | number>,
 *   view: string, menu: string | null, foc: string | number | null, sl: number, drag: null, vh: string[], qh: string[],
 *   saved: TSaved[], name: string, _scr?: typeof window | Element, _vis?: (string | number)[], _card?: HTMLElement,
 *   _win?: { list: TItem[], off: Float64Array, i0: number, i1: number, all?: number }, _C?: TCol<R>[],
 *   wy?: number, wvh?: number, st?: number, _onsc?: () => void, _fq0?: number, _fq?: string, _rzd?: number,
 *   _pq?: number, _pn?: number, _ft?: number, _qk?: string, _vmPick?: string | null, _tkt?: ReturnType<typeof setTimeout>,
 *   _ms?: number, _fx?: { [col: string]: TFacet }, _rl?: { n: number, v: number, list: TItem[] },
 *   _rc?: { K: App, vis: TCol<R>[], first: Set<number> }
 * }} TableState
 */
/**
 * @template R
 * @typedef {{ html(K: App): string, mount(root: Element, K: App): void, key(k: string, e: Pick<KeyboardEvent, "preventDefault">, K: App): boolean | undefined, keep(): void,
 *   state: TableState<R>, fill(): void, patch(): void, shown(): (string | number)[], set(p: Partial<TableState<R>>): void,
 *   restore(): boolean, persist(): void, menuOpen(): boolean, esc1(): boolean, esc2(): boolean }} Table
 */
/**
 * @typedef {{ <R>(spec: TableSpec<R>): Table<R>, edge?(bw: Element | null): void, attach?(bw: Element | null): void,
 *   last?: { name: string, csv: string, rows: number }, lastPdf?: { rows: number, html: string } }} TableFactory
 */
import { AppStore } from "./store.js";
import { O01X } from "./data.js";
import { APP } from "../_kit/app.js";
import { hit, near, one, oneOf, qsa } from "./dom.js";

/** @type {TableFactory} */
export let O01TABLE;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const /** @type {{ [key: string]: string[][] }} */ OPS = {
        text: [
          ["has", "contains"],
          ["not", "does not contain"],
          ["empty", "is empty"],
          ["full", "is not empty"]
        ],
        list: [
          ["has", "contains"],
          ["not", "does not contain"],
          ["empty", "is empty"]
        ],
        enum: [
          ["in", "is"],
          ["out", "is not"]
        ],
        num: [
          ["gte", "at least"],
          ["lte", "at most"],
          ["eq", "equal to"]
        ]
      };
    const OPL = Object.fromEntries(Object.values(OPS).flat());
    const low = (/** @type {unknown} */ v) => String(v == null ? "" : v).toLowerCase();
    const has = (/** @type {TCell} */ v, /** @type {string | string[]} */ q) =>
      Array.isArray(v) ? v.some(x => low(x).includes(low(q))) : low(v).includes(low(q));
    const empty = (/** @type {TCell} */ v) => (Array.isArray(v) ? !v.length : v == null || v === "");
    /**
     * @template R
     * @param {TCol<R>} c
     * @param {TFilter} f
     * @param {R} p
     */
    function test(c, f, p) {
      const v = c.v(p),
        vs = [f.v].flat();
      /* 4 Dec, confirm: a number held back (a score while the criteria are not confirmed: null) leaves a number filter off */
      if (v === null && (f.op === "gte" || f.op === "lte" || f.op === "eq")) return true;
      switch (f.op) {
        case "in":
          return Array.isArray(v) ? v.some(x => vs.includes(String(x))) : vs.includes(String(v));
        case "out":
          return Array.isArray(v) ? !v.some(x => vs.includes(String(x))) : !vs.includes(String(v));
        case "has":
          return f.v === "" || has(v, f.v);
        case "not":
          return f.v === "" || !has(v, f.v);
        case "empty":
          return empty(v);
        case "full":
          return !empty(v);
        case "gte":
          return f.v === "" || Number(v) >= +f.v;
        case "lte":
          return f.v === "" || Number(v) <= +f.v;
        case "eq":
          return f.v === "" || Number(v) === +f.v;
      }
      return true;
    }
    const clone = /** @template T @param {T} x @returns {T} */ x => JSON.parse(JSON.stringify(x));

    /**
     * @template R
     * @param {TableSpec<R>} spec
     * @returns {Table<R>}
     */
    O01TABLE = function (spec) {
      /** @type {TableState<R>} */
      const S = {
        q: "",
        f: [],
        sort: [],
        group: null,
        coll: new Set(),
        hide: new Set(),
        order: [],
        wd: {},
        tick: new Set(),
        gone: new Set(),
        view: "all",
        menu: null,
        foc: null,
        sl: 0,
        drag: null,
        vh: [],
        qh: [],
        saved: clone(spec.views || []),
        name: ""
      };
      const first = S.saved[0];
      const stOf = (/** @type {TSaved | undefined} */ v) => (v && v.st) || { f: [], sort: [], group: null, hide: [] };
      const snap = () => ({ f: clone(S.f), sort: clone(S.sort), group: S.group, hide: [...S.hide].sort() });
      const same = (/** @type {TView} */ a, /** @type {TView} */ b) =>
        JSON.stringify({ ...a, hide: [...(a.hide || [])].sort() }) ===
        JSON.stringify({ ...b, hide: [...(b.hide || [])].sort() });
      function apply(/** @type {TSaved | undefined} */ v) {
        const st = stOf(v);
        S.view = v ? v.id : "all";
        S.f = clone(st.f || []);
        S.sort = clone(st.sort || []);
        S.group = st.group || null;
        S.hide = new Set(st.hide || []);
        S.coll = new Set();
      }
      if (first) apply(first);
      /* 4 Dec, v3-need: each table keeps its columns, order, widths, sort, groups, filters and saved views in the database,
       one entry per table id in AppStore "ui.table". Off with ?nostore=1: the drawings and the click tests stay as they were. */
      const STO = AppStore,
        pdb = /** @returns {{ [tableId: string]: TStored } | null} */ () =>
          STO && !STO.off && spec.id ? STO.get("ui.table", {}, 1) : null;
      const noPlaces = () => !!spec.remove && !!(O01X && O01X.real) && !!STO && !STO.off;
      function persist() {
        const db = pdb();
        if (!db) return;
        const g0 = db[spec.id] && db[spec.id].gone;
        db[spec.id] = {
          f: clone(S.f),
          sort: clone(S.sort),
          group: S.group,
          hide: [...S.hide],
          order: [...S.order],
          wd: { ...S.wd },
          view: S.view,
          coll: [...S.coll],
          gone: noPlaces() ? (g0 === undefined ? [] : g0) : [...S.gone],
          mine: clone(S.saved.filter(v => v.mine))
        };
        STO.save("ui.table");
        /* a table whose spec names its own store key (spec.store, e.g. "ui.people") also keeps its view and filters there, for the person */
        if (spec.store) {
          /** @type {{ view?: string, f?: TFilter[] }} */
          const own = STO.get(spec.store, {}, 1);
          if (own && typeof own === "object") {
            own.view = S.view;
            own.f = clone(S.f);
            STO.save(spec.store);
          }
        }
      }
      function restore() {
        const db = pdb(),
          r = db && db[spec.id];
        if (!r) return false;
        S.saved = S.saved.filter(v => !v.mine).concat(clone(r.mine || []));
        Object.assign(S, {
          f: clone(r.f || []),
          sort: clone(r.sort || []),
          group: r.group || null,
          hide: new Set(r.hide || []),
          order: [...(r.order || [])],
          wd: { ...(r.wd || {}) },
          coll: new Set(r.coll || []),
          gone: new Set(noPlaces() ? [] : r.gone || [])
        });
        S.view = S.saved.some(v => v.id === r.view) ? r.view : first ? first.id : "all";
        return true;
      }
      restore();

      /* the columns in their order: the order is kept inside each category, so the categories stay together */
      /** @returns {TCol<R>[]} */
      function cols(/** @type {App} */ K) {
        const all = spec.cols(K),
          gs = [...new Set(all.map(c => c.g))];
        const rk = (/** @type {TCol<R>} */ c) => {
          const i = S.order.indexOf(c.id);
          return i < 0 ? 1000 + all.indexOf(c) : i;
        };
        return gs.flatMap(g => all.filter(c => c.g === g).sort((a, b) => rk(a) - rk(b)));
      }
      const colById = (/** @type {TCol<R>[]} */ C, /** @type {string} */ id) =>
        id === "name" ? { id: "name", l: spec.name.l, v: spec.name.v, t: "text" } : C.find(c => c.id === id);
      const colMust = (/** @type {TCol<R>[]} */ C, /** @type {string} */ id) => {
        const c = colById(C, id);
        if (!c) throw new Error("no column " + id);
        return c;
      };
      const W = (/** @type {TCol<R>} */ c) => S.wd[c.id] || c.w;
      const gtOf = (/** @type {TCol<R>[]} */ vis) =>
        ["38px", (S.wd.name || spec.name.w || 224) + "px", ...vis.map(c => W(c) + "px")].join(" ");
      /* spec.remote (lane people-copy): the lines are not in the page. total() places, line(i) when loaded, need(i0, i1) asks, query(st) on a change; without it nothing below changes */
      const rm = () => spec.remote || null;
      const stNow = () => ({ q: S.q, f: S.f, sort: S.sort, view: S.view });
      function qsync() {
        const k = JSON.stringify(stNow());
        if (k !== S._qk) {
          S._qk = k;
          rm()?.query(stNow());
        }
      }
      const base = (/** @type {App} */ K) =>
        rm() ? [] : noPlaces() ? spec.rows(K) : spec.rows(K).filter(p => !S.gone.has(spec.key(p)));
      const qhit = (/** @type {TCol<R>[]} */ C, /** @type {R} */ p) =>
        !S.q ||
        [
          spec.name.q ? spec.name.q(p) : spec.name.v(p),
          ...C.filter(c => c.t === "text" || c.t === "enum" || c.t === "list").map(c => c.v(p))
        ].some(v => has(v, S.q));
      /** @param {boolean} [q] */
      /** @param {{ f: TFilter[]; count: number; sort: TSort[]; group: string | null; hide: string[]; }} [st] */
      /** @param {boolean} [q] */
      /** @param {{ f: TFilter[]; count: number; sort: TSort[]; group: string | null; hide: string[]; }} [st] */
      /** @param {boolean} [q] */
      /** @param {{ f: TFilter[]; count: number; sort: TSort[]; group: string | null; hide: string[]; }} [st] */
      /** @param {boolean} [q] */
      /** @param {{ f: TFilter[]; count: number; sort: TSort[]; group: string | null; hide: string[]; }} [st] */
      /** @param {boolean} [q] */
      /** @param {{ f: TFilter[]; count: number; sort: TSort[]; group: string | null; hide: string[]; }} [st] */
      /** @param {boolean} [q] */
      /** @param {{ f: TFilter[]; count: number; sort: TSort[]; group: string | null; hide: string[]; }} [st] */
      /** @param {boolean} [q] */
      /** @param {{ f: TFilter[]; count: number; sort: TSort[]; group: string | null; hide: string[]; }} [st] */
      /**
       * @param {App} K
       * @param {TCol<R>[]} C
       * @param {{ f: TFilter[]; count?: number; sort: TSort[]; group?: string | null; hide?: string[]; }} [st]
       * @param {boolean} [q]
       */
      function rowsOf(K, C, st, q) {
        const f = st ? st.f : S.f,
          srt = st ? st.sort : S.sort,
          B = base(K);
        /* spec.hidden(p, filters): a row a page keeps in its base (so a quick filter can count it) but does not show unless a filter asks for it
         (the need page: a skipped person). A spec without `hidden` behaves as before. */
        const r = B.filter(
          p =>
            f.every(x => {
              const c = colById(C, x.c);
              return !c || test(c, x, p);
            }) &&
            (q === false || qhit(C, p)) &&
            !(spec.hidden && spec.hidden(p, f))
        );
        if (st && st.count) return r; /* a view's count needs the people, not their order */
        /* 4 Dec 14:45: spec.last = { col, is(p) }: when the first sort level is that column, the rows where is(p) go after the others (a number: the higher, the later) */
        r.sort((a, b) => {
          if (spec.always) {
            const y = (spec.always(a) ? 1 : 0) - (spec.always(b) ? 1 : 0);
            if (y) return y;
          }
          if (spec.last && srt.length && srt[0].k === spec.last.col) {
            const x = Number(spec.last.is(a)) - Number(spec.last.is(b));
            if (x) return x;
          }
          for (const s of srt) {
            const c = colById(C, s.k);
            if (!c) continue;
            const u = c.v(a),
              v = c.v(b);
            const x =
              c.opts && c.t === "enum"
                ? c.opts.indexOf(String(u)) - c.opts.indexOf(String(v))
                : typeof u === "number" && typeof v === "number"
                  ? u - v
                  : low(u) < low(v)
                    ? -1
                    : low(u) > low(v)
                      ? 1
                      : 0;
            if (x) return x * s.d;
          }
          return spec.tie ? spec.tie(a, b) : 0;
        });
        return r;
      }
      const opts = (/** @type {App} */ K, /** @type {TCol<R>} */ c) =>
        c.opts
          ? [
              ...c.opts
            ] /* empty-states r6 A1: a plain list of what shows (a view's hidden places are not counted, shown or picked) */
          : [
              ...new Set(
                base(K)
                  .flatMap(p => [c.v(p)].flat())
                  .map(String)
              )
            ]
              .filter(Boolean)
              .sort();
      const fLabel = (/** @type {TCol<R>[]} */ C, /** @type {TFilter} */ f) => {
        const c = colById(C, f.c);
        if (!c) return "";
        const v = [f.v].flat();
        return `<b>${c.l}</b> ${OPL[f.op] || f.op}${f.op === "empty" || f.op === "full" ? "" : ` <em>${v.length > 2 ? v.slice(0, 2).join(" or ") + ` or ${v.length - 2} more` : v.join(" or ")}${c.u ? " " + c.u : ""}</em>`}`;
      };

      /* ---------- pieces ---------- */
      const pw = (
        /** @type {App} */ K,
        /** @type {string} */ id,
        /** @type {string} */ btn,
        /** @type {(() => string)} */ pop
      ) => `<span class="o01nt-pw">${btn}${S.menu === id ? pop() : ""}</span>`;
      const ck = (/** @type {App} */ K, /** @type {boolean} */ on) =>
        `<i class="o01nt-ck ${on ? "on" : ""}">${K.ic("check")}</i>`;
      const ok1 = (/** @type {App} */ K, /** @type {boolean} */ on) =>
        `<i class="o01nt-ok ${on ? "on" : ""}" aria-hidden="true">${K.ic("check")}</i>`;
      const vmShow = (/** @type {string} */ id) =>
        S.vh.includes(id) ||
        (S._vmPick === id && S.view === id); /* the view picked from "More views" stays in the menu, ticked */
      function viewTabs(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        return `<div class="o01nt-vt" data-xwide>${S.saved
          .map(v => {
            const n = rm()
              ? rm()?.viewCount(v.id)
              : rowsOf(K, C, { ...stOf(v), f: stOf(v).f || [], count: 1 }, false).length;
            return `<button class="${S.view === v.id ? "on" : ""}" data-t-view="${v.id}" ${S.vh.includes(v.id) ? "hidden" : ""}>${K.ic(v.ic || "bookmark")}<span>${K.esc(v.name)}</span><em class="num">${n}</em>${v.mine ? `<i class="x" data-t-vdel="${v.id}" data-tip="Delete this view">${K.ic("x")}</i>` : ""}</button>`;
          })
          .join("")}</div>${vMore(K, C)}`;
      }
      /* 4 Dec, fix-table: a narrow table never cuts a view tab in a word. The tabs that do not fit whole move into "More views";
       mount() measures which, so the row of tabs is the same idea at every width */
      function vMore(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        const n = S.vh.length;
        return `<span class="o01nt-pw o01nt-vmw" ${n ? "" : "hidden"}><button class="btn sm o01nt-vm ${S.menu === "vmore" ? "on" : ""}" data-t-menu="vmore" ${S.menu === "vmore" ? "" : `data-tip="The views that do not fit here"`}>More<em class="num" data-t-vmn>${n}</em>${K.ic("chevron-down")}</button>${S.menu === "vmore" ? `<div class="o01nt-pop o01nt-menu r"><small class="h">More views</small>${S.saved.map(v => `<button class="${S.view === v.id ? "on" : ""}" role="menuitemradio" aria-checked="${S.view === v.id}" data-t-view="${v.id}" data-t-vmi="${v.id}" ${vmShow(v.id) ? "" : "hidden"}>${ok1(K, S.view === v.id)}<span>${K.esc(v.name)}</span><em class="num">${rm() ? rm()?.viewCount(v.id) : rowsOf(K, C, { ...stOf(v), f: stOf(v).f || [], count: 1 }, false).length}</em></button>`).join("")}</div>` : ""}</span>`;
      }
      /* 4 Dec, fix-table: a quick filter the page hides for room stays reachable under "More filters" */
      function qMore(
        /** @type {App} */ K,
        /** @type {TCol<R>[]} */ C,
        /** @type {TCol<R>[]} */ qc,
        /** @type {(id: string) => number} */ qn
      ) {
        const hid = qc.filter(c => S.qh.includes(c.id)),
          on = hid.some(c => qn(c.id)),
          m = S.menu || "";
        const pop =
          m === "qmore"
            ? `<div class="o01nt-pop o01nt-menu"><small class="h">More quick filters</small>${qc.map(c => `<button data-t-menu="qfm:${c.id}" data-t-qmi="${c.id}" ${S.qh.includes(c.id) ? "" : "hidden"}>${K.ic("list-filter")}<span>${K.esc(c.l)}</span>${qn(c.id) ? `<em class="num">${qn(c.id)}</em>` : ""}</button>`).join("")}</div>`
            : m.startsWith("qfm:") && colById(C, m.slice(4))
              ? quickPop(K, C, colMust(C, m.slice(4)))
              : "";
        return `<span class="o01nt-pw o01nt-qmw" ${hid.length ? "" : "hidden"}><button class="btn sm o01nt-qm ${on ? "act" : ""} ${m === "qmore" || m.startsWith("qfm:") ? "on" : ""}" data-t-menu="qmore" ${S.menu === "qmore" || (S.menu || "").startsWith("qfm:") ? "" : `data-tip="The quick filters that do not fit here"`}>More<em class="num" data-t-qmn>${hid.length}</em>${K.ic("chevron-down")}</button>${pop}</span>`;
      }
      function savePop(/** @type {App} */ K) {
        return `<div class="o01nt-pop o01nt-svp r"><b>Save this view</b><label class="o01in"><input data-t-vname placeholder="Name of the view" value="${K.esc(S.name)}"></label>
        <small>${K.ic("users")}Saved with its filters, sort, groups and columns. Your team sees it.</small>
        <footer><button class="btn sm" data-t-menu="save">Cancel</button><button class="btn sm pri" data-t-vsave>Save view</button></footer></div>`;
      }
      function exportPop(/** @type {App} */ K, /** @type {R[]} */ fil) {
        const n = S.tick.size;
        return `<div class="o01nt-pop o01nt-menu r x2"><button data-t-csv="view">${K.ic("file-spreadsheet")}<span><b>CSV of this view</b><small>${fil.length} people, the columns shown</small></span></button>
        <button data-t-csv="ticked" ${n ? "" : "disabled"}>${K.ic("list-checks")}<span><b>CSV of the ticked people</b><small>${n ? n + " people" : "Tick people first"}</small></span></button>
        <button data-t-pdf>${K.ic("file-text")}<span><b>PDF of this view</b><small>To send to the client, with your logo</small></span></button></div>`;
      }
      function quickPop(/** @type {App} */ K, /** @type {TCol<R>[]} */ C, /** @type {TCol<R>} */ c) {
        if (rm()) return rquick(K, c);
        const cur = S.f.find(f => f.c === c.id && f.op === "in"),
          on = cur ? [cur.v].flat() : [],
          B = base(K);
        return `<div class="o01nt-pop o01nt-menu">${opts(K, c)
          .map(o => {
            const n = B.filter(p => [c.v(p)].flat().map(String).includes(o)).length;
            return `<button class="${on.includes(o) ? "on" : ""}" data-t-qv="${c.id}" data-v="${K.esc(o)}">${ck(K, on.includes(o))}<span>${c.gl ? c.gl(o) : K.esc(o)}</span><em class="num">${n}</em></button>`;
          })
          .join("")}
        ${on.length ? `<footer><button class="btn xs" data-t-qclr="${c.id}">Clear</button></footer>` : ""}</div>`;
      }
      /* remote: the menu of one quick filter, its values and counts asked from the answer (facets), a find box for the long ones */
      const fitems = (/** @type {App} */ K, /** @type {TCol<R>} */ c, /** @type {string[]} */ on) => {
        const fx = S._fx && S._fx[c.id];
        return fx
          ? fx.items.length
            ? fx.items
                .map(
                  o =>
                    `<button class="${on.includes(o.v) ? "on" : ""}" data-t-qv="${c.id}" data-v="${K.esc(o.v)}">${ck(K, on.includes(o.v))}<span>${K.esc(o.v)}</span><em class="num">${o.n.toLocaleString("en-GB")}</em></button>`
                )
                .join("")
            : `<p class="o01nt-none">Nothing to pick</p>`
          : `<p class="o01nt-none">Loading</p>`;
      };
      const note = (/** @type {string} */ id, /** @type {TFacet} */ fx) =>
        rm()?.menuNote ? (rm()?.menuNote?.(id, fx) ?? "") : fx.note || "";
      function rquick(/** @type {App} */ K, /** @type {TCol<R>} */ c) {
        const cur = S.f.find(f => f.c === c.id && f.op === "in"),
          on = cur ? [cur.v].flat() : [],
          fx = S._fx && S._fx[c.id];
        return `<div class="o01nt-pop o01nt-menu o01pp-fm">${(rm()?.can.find || []).includes(c.id) ? `<label class="o01in o01pp-ff">${K.ic("search")}<input data-t-qfind="${c.id}" placeholder="Find a ${K.esc((c.fl || c.l).toLowerCase())}" value="${K.esc(S._fq || "")}" autocomplete="off"></label>` : ""}<small class="h" data-t-fnote>${fx ? K.esc(note(c.id, fx)) : "Asking the copy"}</small><div data-t-fl>${fitems(K, c, on)}</div>${on.length ? `<footer><button class="btn xs" data-t-qclr="${c.id}">Clear</button></footer>` : ""}</div>`;
      }
      const qid = (/** @type {string} */ m) =>
        /^qfm?:/.test(m)
          ? m.slice(m.indexOf(":") + 1)
          : null; /* the column of an open quick-filter menu, "qf:<id>" or, under More, "qfm:<id>" */
      function rfacet(
        /** @type {HTMLElement} */ card,
        /** @type {App} */ K,
        /** @type {string} */ id,
        /** @type {string} */ text
      ) {
        const c = (S._C || []).find(x => x.id === id);
        if (!c) return;
        const tk = (S._ft = (S._ft || 0) + 1);
        rm()
          ?.facet(id, text || "", stNow())
          .then(fx => {
            if (tk !== S._ft || !fx || fx.stale) return;
            S._fx = S._fx || {};
            S._fx[id] = fx;
            if (S._card && S._card.isConnected) card = S._card;
            if (!card.isConnected || qid(S.menu || "") !== id) return;
            const cur = S.f.find(f => f.c === id && f.op === "in"),
              on = cur ? [cur.v].flat() : [],
              l = one(card, "[data-t-fl]"),
              nt = one(card, "[data-t-fnote]");
            if (l) l.innerHTML = fitems(K, c, on);
            if (nt) nt.textContent = note(id, fx);
            K.icons && K.icons();
          });
      }
      /* remote: the number columns the answer can filter (spec.remote.can.filter), each by a lower or an upper bound */
      const RNUM = OPS.num.filter(([o]) => o !== "eq");
      const rnum = (/** @type {TCol<R>[]} */ C) =>
        C.filter(c => c.t === "num" && !c.quick && (rm()?.can.filter || []).includes(c.id));
      function filterPop(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        if (rm()) {
          const nc = rnum(C),
            ed = (/** @type {TFilter} */ f) => nc.find(c => c.id === f.c);
          const row = (/** @type {TFilter} */ f, /** @type {number} */ i) => {
            const c = ed(f);
            return c
              ? `<select data-t-fc="${i}">${nc.map(x => `<option value="${x.id}" ${x.id === c.id ? "selected" : ""}>${K.esc(x.l)}</option>`).join("")}</select>
          <select data-t-fo="${i}">${RNUM.map(([o, l]) => `<option value="${o}" ${o === f.op ? "selected" : ""}>${l}</option>`).join("")}</select>
          <input data-t-fv="${i}" type="number" min="0" value="${K.esc([f.v].flat()[0] || "")}" placeholder="${K.esc(c.u || "Number")}">`
              : `<span class="o01nt-nv e">${fLabel(C, f)}</span>`;
          };
          return `<div class="o01nt-pop o01nt-fp r"><header><b>Filters</b><span class="sp"></span>${S.f.length ? `<button class="lnk" data-t-fclr>Clear all</button>` : ""}</header>${S.f.length ? S.f.map((f, i) => `<div class="o01nt-fr"><span class="w">${i ? "and" : "Where"}</span>${row(f, i)}<button class="btn icon xs" data-t-fx="${i}" data-tip="Remove this filter">${K.ic("x")}</button></div>`).join("") : `<p class="o01nt-none">No filter yet. Pick a column below.</p>`}<footer>${C.filter(
            c => c.quick
          )
            .map(c => `<button class="btn sm" data-t-menu="qf:${c.id}">${K.ic("plus")}${K.esc(c.l)}</button>`)
            .join(
              ""
            )}${nc.length ? `<button class="btn sm" data-t-fadd>${K.ic("plus")}Add a filter</button>` : ""}</footer></div>`;
        }
        const fc = [colMust(C, "name"), ...C.filter(c => c.t)];
        const val = (/** @type {TFilter} */ f, /** @type {number} */ i, /** @type {TCol<R>} */ c) =>
          f.op === "empty" || f.op === "full"
            ? `<span class="o01nt-nv"></span>`
            : c.t === "enum"
              ? `<select data-t-fv="${i}">${opts(K, c)
                  .map(o => `<option ${[f.v].flat()[0] === o ? "selected" : ""}>${K.esc(o)}</option>`)
                  .join("")}</select>`
              : `<input data-t-fv="${i}" ${c.t === "num" ? `type="number"` : ""} value="${K.esc([f.v].flat()[0] || "")}" placeholder="${c.t === "num" ? "Number" : "Text"}">`;
        return `<div class="o01nt-pop o01nt-fp r"><header><b>Filters</b><span class="sp"></span>${S.f.length ? `<button class="lnk" data-t-fclr>Clear all</button>` : ""}</header>
        ${
          S.f.length
            ? S.f
                .map((f, i) => {
                  const c = colById(C, f.c) || fc[0];
                  return `<div class="o01nt-fr"><span class="w">${i ? "and" : "Where"}</span>
          <select data-t-fc="${i}">${fc.map(x => `<option value="${x.id}" ${x.id === c.id ? "selected" : ""}>${K.esc(x.l)}</option>`).join("")}</select>
          <select data-t-fo="${i}">${OPS[c.t ?? "text"].map(([o, l]) => `<option value="${o}" ${o === f.op ? "selected" : ""}>${l}</option>`).join("")}</select>
          ${f.op === "in" && [f.v].flat().length > 1 ? `<span class="o01nt-nv e">${K.esc([f.v].flat().join(", "))}</span>` : val(f, i, c)}
          <button class="btn icon xs" data-t-fx="${i}" data-tip="Remove this filter">${K.ic("x")}</button></div>`;
                })
                .join("")
            : `<p class="o01nt-none">No filter yet. Any column can filter the table.</p>`
        }
        <footer><button class="btn sm" data-t-fadd>${K.ic("plus")}Add a filter</button></footer></div>`;
      }
      function sortPop(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        if (rm())
          return `<div class="o01nt-pop o01nt-menu r"><small class="h">Sort the people by</small>${C.filter(
            c => c.t && (rm()?.can.sort || []).includes(c.id)
          )
            .concat([colMust(C, "name")])
            .map(c => {
              const s = S.sort.find(x => x.k === c.id);
              return `<button class="${s ? "on" : ""}" role="menuitemradio" aria-checked="${!!s}" data-t-sort="${c.id}">${ok1(K, !!s)}<span>${K.esc(c.l)}</span>${s ? K.ic(s.d < 0 ? "arrow-down" : "arrow-up") : ""}</button>`;
            })
            .join(
              ""
            )}${S.sort.length ? `<footer><button class="btn xs" data-t-sx="0">Back to the default order</button></footer>` : ""}</div>`;
        const sc = [colMust(C, "name"), ...C.filter(c => c.t && c.t !== "list")];
        return `<div class="o01nt-pop o01nt-fp s r"><header><b>Sort</b><span class="sp"></span><small class="muted">Shift and click a header adds a level</small></header>
        ${S.sort
          .map((s, i) => {
            const c = colById(C, s.k);
            return `<div class="o01nt-fr"><span class="w">${i ? "then" : "By"}</span><select data-t-sk="${i}">${sc.map(x => `<option value="${x.id}" ${x.id === s.k ? "selected" : ""}>${K.esc(x.l)}</option>`).join("")}</select>
          <button class="btn sm o01nt-dir" data-t-sd="${i}">${K.ic(s.d < 0 ? "arrow-down-wide-narrow" : "arrow-up-narrow-wide")}${c && c.dir ? c.dir[s.d < 0 ? 0 : 1] : c && c.t === "num" ? (s.d < 0 ? "Highest first" : "Lowest first") : s.d < 0 ? "Z to A" : "A to Z"}</button>
          <button class="btn icon xs" data-t-sx="${i}" data-tip="Remove this level">${K.ic("x")}</button></div>`;
          })
          .join("")}
        <footer><button class="btn sm" data-t-sadd ${S.sort.length >= 3 ? "disabled" : ""}>${K.ic("plus")}Add a level</button></footer></div>`;
      }
      function groupPop(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        const gc = C.filter(c => c.group);
        return `<div class="o01nt-pop o01nt-menu r"><small class="h">Group the people by</small>
        <button class="${S.group ? "" : "on"}" data-t-grp="">${ck(K, !S.group)}<span>No groups</span></button>
        ${(() => {
          const L = rowsOf(K, C, {
            f: S.f,
            sort: [],
            count: 1
          }); /* lane need-people B1: the number of groups that SHOW for a column (the distinct values of the people listed now, as body() draws them), never the number of possible values */
          return gc
            .map(c => {
              const g = new Set(L.map(p => String(c.v(p)))).size;
              return `<button class="${S.group === c.id ? "on" : ""}" data-t-grp="${c.id}">${ck(K, S.group === c.id)}<span>${K.esc(c.l)}</span><em>${g} ${g === 1 ? "group" : "groups"}</em></button>`;
            })
            .join("");
        })()}
        ${S.group ? `<footer><button class="btn xs" data-t-gall="1">Collapse all</button><button class="btn xs" data-t-gall="0">Expand all</button></footer>` : ""}</div>`;
      }
      function colsPop(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        /* spec.name.g: the group of the pinned name column; drawn first, the name ticked and locked (it always stays) */
        const ng = spec.name.g
          ? `<div class="g" data-t-cg="${K.esc(spec.name.g)}"><small>${K.esc(spec.name.g)}</small><div class="o01nt-ci on lock" data-t-ci="name"><button disabled aria-disabled="true" data-tip="The name always stays"><i class="ck">${K.ic("check")}</i><span>${K.esc(spec.name.l)}</span></button><i class="o01nt-lk">${K.ic("lock")}</i></div></div>`
          : "";
        return `<div class="o01cm o01nt-cm"><div class="cols">${ng}${[...new Set(C.map(c => c.g))]
          .map(
            g =>
              `<div class="g" data-t-cg="${K.esc(g)}"><small>${g}</small>${C.filter(c => c.g === g)
                .map(
                  c =>
                    `<div class="o01nt-ci ${S.hide.has(c.id) ? "" : "on"}" data-t-ci="${c.id}"><button data-t-col="${c.id}"><i class="ck">${K.ic("check")}</i><span>${K.esc(c.l)}</span></button><i class="o01nt-grip" data-t-grip="${c.id}" data-tip="Drag to move inside ${K.esc(g)}">${K.ic("grip-vertical")}</i></div>`
                )
                .join("")}</div>`
          )
          .join("")}</div>
        <footer><span class="muted">${K.ic("pin")}The name always stays</span><span class="sp"></span><button class="btn xs" data-t-wreset ${Object.keys(S.wd).length || S.order.length ? "" : "disabled"}>Reset order and widths</button><button class="btn xs" data-t-colall ${S.hide.size ? "" : "disabled"}>Show all</button></footer></div>`;
      }
      function editPop(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        const ec = (spec.editable || []).map(id => colById(C, id)).filter(c => !!c);
        return `<div class="o01nt-pop o01nt-menu">${ec
          .map(
            c =>
              `<small class="h">Set ${K.esc(c.l.toLowerCase())} for ${S.tick.size} people</small>${opts(K, c)
                .map(
                  o =>
                    `<button data-t-bedit="${c.id}" data-v="${K.esc(o)}">${ck(K, false)}<span>${c.gl ? c.gl(o) : K.esc(o)}</span></button>`
                )
                .join("")}`
          )
          .join("")}</div>`;
      }
      function rmPop(/** @type {App} */ K) {
        const ps = base(K).flatMap(r => (S.tick.has(spec.key(r)) && spec.person?.(r)) || []);
        return `<div class="o01nt-pop o01nt-svp r"><b>Remove ${ps.length} people from this need?</b><div class="o01nt-rml">${ps.map(p => `<span>${K.av(p, 22)}${K.esc(p.short)}</span>`).join("")}</div>
        <small>${K.ic("info")}They stay in People and in the CRM. Their messages are kept.</small>
        <footer><button class="btn sm" data-t-menu="rm">Cancel</button><button class="btn sm o01nt-bad" data-t-rmok>Remove ${ps.length}</button></footer></div>`;
      }
      function suggest(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        if (!S.q || rm()) return "";
        const B = base(K),
          /** @type {{ c: TCol<R>, op: string, v: string, n: number }[]} */
          out = [];
        C.filter(c => c.t === "enum").forEach(c =>
          opts(K, c).forEach(o => {
            if (low(o).includes(low(S.q)))
              out.push({ c, op: "in", v: o, n: B.filter(p => [c.v(p)].flat().map(String).includes(o)).length });
          })
        );
        [colMust(C, "name"), ...C]
          .filter(c => c.t === "text" || c.t === "list")
          .forEach(c => {
            const n = B.filter(p =>
              has(c.v(p), S.q)
            ).length; /* the Name column is kept apart from the others (colById): it is offered first */
            if (n) out.push({ c, op: "has", v: S.q, n });
          });
        const hits = rowsOf(K, C).length;
        return `<div class="o01nt-pop o01nt-menu o01nt-sg" data-t-sugg><button data-t-sugq>${K.ic("search")}<span>Find <b>${K.esc(S.q)}</b> in every column</span><em class="num">${hits}</em></button>
        ${
          out.length
            ? `<small class="h">Or filter</small>${out
                .slice(0, 6)
                .map(
                  s =>
                    `<button data-t-sug="${s.c.id}" data-op="${s.op}" data-v="${K.esc(s.v)}">${K.ic("list-filter")}<span><b>${K.esc(s.c.l)}</b> ${OPL[s.op]} <em>${K.esc(s.v)}</em></span><em class="num">${s.n}</em></button>`
                )
                .join("")}`
            : ""
        }</div>`;
      }
      function bar(/** @type {App} */ K, /** @type {TCol<R>[]} */ C, /** @type {{ length: number }} */ fil) {
        const n = S.tick.size;
        if (n)
          return `<div class="o01nt-bar sel"><span class="o01nt-n"><b class="num">${n}</b>ticked</span>${spec.bulk ? spec.bulk(K, n) : ""}
        ${spec.editable ? pw(K, "edit", `<button class="btn sm ${S.menu === "edit" ? "on" : ""}" data-t-menu="edit">${K.ic("pencil")}Set status${K.ic("chevron-down")}</button>`, () => editPop(K, C)) : ""}
        <button class="btn sm" data-t-csv="ticked">${K.ic("download")}Export CSV</button>
        ${pw(K, "rm", `<button class="btn sm" data-t-menu="rm">${K.ic("user-minus")}Remove</button>`, () => rmPop(K))}
        <span class="sp"></span>${rm() ? "" : `<button class="btn sm" data-t-tickv>Tick all ${fil.length}</button>`}<button class="btn sm" data-t-untick data-tip="Clear the ticks  Esc">${K.ic("x")}Clear</button></div>`;
        const qc = C.filter(c => c.quick).sort((x, y) => (x.qo || 0) - (y.qo || 0));
        const qn = (/** @type {string} */ id) => {
          const f = S.f.find(x => x.c === id && x.op === "in");
          return f ? [f.v].flat().length : 0;
        };
        const gl = S.group ? colMust(C, S.group).l : "";
        return `<div class="o01nt-bar"><span class="o01nt-qw"><label class="o01in o01nt-q">${K.ic("search")}<input data-t-q placeholder="${rm() ? "Find a name, a title, a skill" : "Search, or type a value to filter"}" value="${K.esc(S.q)}" autocomplete="off">${K.kbd("/")}</label>${suggest(K, C)}</span>
        <span class="o01nt-qfs">${qc.map(c => pw(K, "qf:" + c.id, `<button class="btn sm o01nt-qf ${qn(c.id) ? "act" : ""} ${S.menu === "qf:" + c.id ? "on" : ""}" data-t-menu="qf:${c.id}">${K.esc(c.ql || c.l)}${qn(c.id) ? `<em class="num">${qn(c.id)}</em>` : ""}${K.ic("chevron-down")}</button>`, () => quickPop(K, C, c))).join("")}</span>${qc.length ? qMore(K, C, qc, qn) : ""}
        <span class="sp"></span>
        ${pw(K, "filter", `<button class="btn sm ${S.f.length ? "act" : ""} ${S.menu === "filter" ? "on" : ""}" data-t-menu="filter">${K.ic("list-filter")}Filter${S.f.length ? `<em class="num">${S.f.length}</em>` : ""}</button>`, () => filterPop(K, C))}
        ${pw(K, "sort", `<button class="btn sm ${S.menu === "sort" ? "on" : ""}" data-t-menu="sort">${K.ic("arrow-up-down")}Sort${S.sort.length > 1 ? `<em class="num">${S.sort.length}</em>` : ""}</button>`, () => sortPop(K, C))}
        ${rm() ? "" : pw(K, "group", `<button class="btn sm ${S.group ? "act" : ""} ${S.menu === "group" ? "on" : ""}" data-t-menu="group">${K.ic("rows-3")}${S.group ? `Group: ${K.esc(gl)}` : "Group"}</button>`, () => groupPop(K, C))}
        ${pw(K, "cols", `<button class="btn sm ${S.menu === "cols" ? "on" : ""}" data-t-menu="cols">${K.ic("columns-3")}Columns<em class="num">${C.length - S.hide.size} of ${C.length}</em></button>`, () => colsPop(K, C))}</div>`;
      }
      function chips(/** @type {App} */ K, /** @type {TCol<R>[]} */ C) {
        if (!S.f.length && !S.group) return "";
        return `<div class="o01nt-chips">${S.f.map((f, i) => `<span class="o01nt-fc">${K.ic("list-filter")}<span>${fLabel(C, f)}</span><button data-t-fx="${i}" data-tip="Remove">${K.ic("x")}</button></span>`).join("")}
        ${S.group ? `<span class="o01nt-fc g">${K.ic("rows-3")}<span>Grouped by <b>${K.esc(colMust(C, S.group).l)}</b></span><button data-t-grp="" data-tip="No groups">${K.ic("x")}</button></span>` : ""}
        ${S.f.length ? `<button class="lnk" data-t-fclr>Clear all filters</button>` : ""}</div>`;
      }
      /*
       Counted on the shown columns. Opt-in per table: the Clients list sets it; a table without it is drawn as before. */
      function head(/** @type {App} */ K, /** @type {TCol<R>[]} */ C, /** @type {TCol<R>[]} */ vis) {
        /** @type {{ l: string | undefined, n: number }[]} */
        const gs = [];
        vis.forEach(c => {
          const g = gs[gs.length - 1];
          if (g && g.l === c.g) g.n++;
          else gs.push({ l: c.g, n: 1 });
        });
        /** @type {Set<number>} */
        const first = new Set();
        let at = 0;
        gs.forEach(g => {
          first.add(at);
          at += g.n;
        });
        const lev = (/** @type {string} */ k) => S.sort.findIndex(s => s.k === k);
        const arrow = (/** @type {string} */ k) => {
          const i = lev(k);
          return i < 0
            ? ""
            : K.ic(S.sort[i].d < 0 ? "arrow-down" : "arrow-up") +
                (S.sort.length > 1 ? `<sup class="num">${i + 1}</sup>` : "");
        };
        const sh = (/** @type {string} */ k, /** @type {string} */ inner) =>
          `<button class="o01sh ${lev(k) === 0 ? "on" : lev(k) > 0 ? "on2" : ""}" data-t-sort="${k}" data-tip="Sort by this column. Shift and click: a second level">${inner}${arrow(k)}</button>`;
        const allT = S._vis && S._vis.length > 0 && S._vis.every(id => S.tick.has(id));
        return {
          first,
          html: `<div class="o01tr th grp"><span class="bc bs0 bsx" style="grid-column:span 2">Person</span>${gs.map(g => (g.n > 1 || !spec.oneLabel ? `<span class="bc g0" style="grid-column:span ${g.n}"><em>${g.l}</em></span>` : `<span class="bc g0 g1" style="grid-column:span 1"></span>`)).join("")}</div>
        <div class="o01tr th"><span class="bc bs0"><label class="o01ck" data-tip="Tick every person shown"><input type="checkbox" data-t-tickall ${allT ? "checked" : ""}></label></span><span class="bc bs1">${sh("name", K.esc(spec.name.l))}</span>${vis.map((c, j) => `<span class="bc ${first.has(j) ? "g0" : ""} ${c.cl || ""}">${c.t && c.t !== "list" ? sh(c.id, c.th || K.esc(c.l)) : c.th || K.esc(c.l)}<i class="o01nt-rz" data-t-rz="${c.id}" data-tip="Drag to size. Double click: back to normal"></i></span>`).join("")}</div>`
        };
      }
      function row(
        /** @type {App} */ K,
        /** @type {R} */ p,
        /** @type {number} */ rank,
        /** @type {TCol<R>[]} */ vis,
        /** @type {Set<number>} */ first
      ) {
        const id = spec.key(p),
          tk = S.tick.has(id),
          sel = spec.sel && spec.sel() === id;
        return `<div class="o01tr ${sel ? "on" : ""} ${tk ? "tk" : ""} ${S.foc === id ? "fc" : ""} ${spec.rowCls ? spec.rowCls(p) || "" : ""}" data-t-row="${id}"${rm() ? ` data-t-i="${rank - 1}"` : ""}><span class="bc bs0"><label class="o01ck"><input type="checkbox" data-t-tick="${id}" ${tk ? "checked" : ""}></label></span>
        <span class="bc bs1 who">${spec.name.td(p, rank)}</span>${vis.map((c, j) => `<span class="bc ${first.has(j) ? "g0" : ""} ${c.cl || ""}">${c.td ? c.td(p) : ""}</span>`).join("")}</div>`;
      }
      /* remote: one place per line found; a place not loaded yet is a grey line of the height of a plain row */
      const skel = (/** @type {number} */ i, /** @type {TCol<R>[]} */ vis) =>
        `<div class="o01tr o01pp-sk" data-t-i="${i}" style="height:${Math.round(EST.r)}px"><span class="bc bs0"></span><span class="bc bs1 who"><i class="o01pp-skb w1"></i></span>${vis.map(() => `<span class="bc"><i class="o01pp-skb"></i></span>`).join("")}</div>`;
      function rlist() {
        const R = rm();
        if (!R) return [];
        const n = R.total(),
          v = R.version();
        if (S._rl && S._rl.n === n && S._rl.v === v) return S._rl.list;
        /** @type {TItem[]} */
        const list = new Array(n);
        for (let i = 0; i < n; i++)
          list[i] = {
            k: "p" + i,
            id: i,
            f: () => {
              const p = R.line(i),
                rc = S._rc;
              if (!rc) return "";
              return p ? (p.__gh !== undefined ? R.gh(p, i) : row(rc.K, p, i + 1, rc.vis, rc.first)) : skel(i, rc.vis);
            }
          };
        S._rl = { n, v, list };
        return list;
      }
      function body(
        /** @type {App} */ K,
        /** @type {TCol<R>[]} */ C,
        /** @type {TCol<R>[]} */ vis,
        /** @type {Set<number>} */ first,
        /** @type {R[]} */ fil,
        /** @type {Map<string | number, number> | null} */ ranks
      ) {
        if (rm()) {
          S._rc = { K, vis, first };
          return rm()?.total()
            ? win(rlist())
            : `<div class="o01nt-empty"><span class="tile t-soft">${K.ic("search-x")}</span><b>${K.esc(rm()?.emptyTitle())}</b><small>${K.esc(rm()?.emptyText())}</small>${S.q || S.f.length ? `<button class="btn sm" data-t-reset>${K.ic("rotate-ccw")}Clear the search and filters</button>` : ""}</div>`;
        }
        if (!fil.length)
          return `<div class="o01nt-empty"><span class="tile t-soft">${K.ic("search-x")}</span><b>No one matches</b><small>${S.q ? `Nothing for “${K.esc(S.q)}”` : `${S.f.length > 1 ? S.f.length + " filters leave" : "The filter leaves"} no one`} in the ${base(K).length} people of this list</small><button class="btn sm" data-t-reset>${K.ic("rotate-ccw")}Clear the search and filters</button></div>`;
        const R = (/** @type {R} */ p) => ({
          k: "r" + spec.key(p),
          id: spec.key(p),
          f: () => row(K, p, ranks?.get(spec.key(p)) ?? 0, vis, first)
        });
        if (!S.group) return win(fil.map(R));
        const gc = colMust(C, S.group),
          order = opts(K, gc),
          m = new Map();
        fil.forEach(p => {
          const k = String(gc.v(p));
          if (!m.has(k)) m.set(k, []);
          m.get(k).push(p);
        });
        const keys = [...m.keys()].sort(
          (a, b) => (order.indexOf(a) < 0 ? 999 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 999 : order.indexOf(b))
        );
        return win(
          keys.flatMap(k => {
            const ps = m.get(k),
              cl = S.coll.has(k);
            return [
              {
                k: "g" + k,
                g: 1,
                f: () =>
                  `<div class="o01nt-gh ${cl ? "cl" : ""}" data-t-gh="${K.esc(k)}"><span class="o01nt-ghi">${K.ic("chevron-down")}${gc.gl ? gc.gl(k) : `<b class="o01nt-gl">${K.esc(k)}</b>`}<span class="o01nt-gn num">${ps.length} ${ps.length > 1 ? "people" : "person"}</span>${spec.roll ? spec.roll(ps) : ""}</span></div>`
              },
              ...(cl ? [] : ps.map(R))
            ];
          })
        );
      }
      /* Each drawn row is measured; a row never drawn counts with the measured height of a plain row
       (an opened row, a group row and a row "out of the list" keep their own measured height). The list, the ticks, tick-all and
       the table's own search still work on every row; the keys J and K scroll the focused row into view and draw it. */
      const WMIN = 150,
        OVER = 800,
        HT = new Map(),
        EST = { r: 49, g: 41 };
      const hOf = (/** @type {TItem} */ it) => HT.get(it.k) || (it.g ? EST.g : EST.r);
      function remoteVis(/** @type {TItem[]} */ list, /** @type {number} */ a, /** @type {number} */ b) {
        const R = rm(),
          /** @type {(string | number)[]} */
          k = [];
        if (!R) return;
        for (let i = a; i < b; i++) {
          const p = R.line(i);
          if (p && p.__gh === undefined) k.push(spec.key(p));
        }
        S._vis = k;
      }
      function span(/** @type {TItem[]} */ list) {
        const n = list.length,
          off = new Float64Array(n + 1);
        const rr = !!rm();
        for (let i = 0; i < n; i++) off[i + 1] = off[i] + (rr ? EST.r : hOf(list[i]));
        if (n <= WMIN) {
          if (rm()) {
            rm()?.need(0, n);
            remoteVis(list, 0, n);
          }
          return (S._win = { list, off, i0: 0, i1: n, all: 1 });
        }
        const y0 = Math.max(0, S.wy || 0),
          y1 = y0 + (S.wvh || innerHeight || 900);
        let i0 = Math.min(n, Math.floor(Math.max(0, y0 - OVER) / EST.r));
        if (!rm()) {
          i0 = 0;
          while (i0 < n && off[i0 + 1] < y0 - OVER) i0++;
        } else {
          while (i0 > 0 && off[i0] > y0 - OVER) i0--;
          while (i0 < n && off[i0 + 1] < y0 - OVER) i0++;
        }
        let i1 = i0;
        while (i1 < n && off[i1] < y1 + OVER) i1++;
        if (rm()) {
          rm()?.need(i0, i1);
          remoteVis(list, i0, i1);
        }
        return (S._win = { list, off, i0, i1 });
      }
      const rows2 = (/** @type {TItem[]} */ list, /** @type {number} */ a, /** @type {number} */ b) =>
        list
          .slice(a, b)
          .map(it => it.f())
          .join("");
      function win(/** @type {TItem[]} */ list) {
        const w = span(list);
        if (w.all) return rows2(list, 0, list.length);
        const sp = (/** @type {string} */ k, /** @type {number} */ h) =>
          `<div class="o01nt-sp" data-t-sp="${k}" style="height:${Math.round(h)}px;flex:none" aria-hidden="true"></div>`;
        return sp("t", w.off[w.i0]) + rows2(list, w.i0, w.i1) + sp("b", w.off[list.length] - w.off[w.i1]);
      }
      /* where the screen is, in the coordinates of the list: from the top spacer (the body itself has no box) */
      const scroller = (/** @type {Element | null} */ el) => {
        for (let e = el && el.parentElement; e; e = e.parentElement) {
          const o = getComputedStyle(e).overflowY;
          if ((o === "auto" || o === "scroll") && e.clientHeight) return e;
        }
        return window;
      };
      function view(/** @type {HTMLElement} */ card) {
        const sp = one(card, '[data-t-sp="t"]'),
          sc = S._scr;
        if (!sp || !sc) return null;
        const top = sc instanceof Element ? sc.getBoundingClientRect().top : 0,
          h = sc instanceof Element ? sc.clientHeight : innerHeight;
        return {
          y0: top - sp.getBoundingClientRect().top,
          h: rm() ? Math.min(h, 2 * innerHeight) : h
        }; /* a box that is as tall as its content never draws every line */
      }
      function measure(/** @type {HTMLElement} */ card) {
        const b = one(card, "[data-t-body]");
        if (!b) return;
        let plain = 0;
        qsa(b, ":scope > [data-t-row], :scope > [data-t-gh]").forEach(e => {
          const h = e.offsetHeight;
          if (!h) return;
          if (e.dataset.tGh != null) {
            HT.set("g" + e.dataset.tGh, h);
            EST.g = h;
          } else {
            const k = "r" + e.dataset.tRow;
            if (e.className.replace(/\b(o01tr|tk|fc)\b/g, "").trim()) HT.set(k, h);
            else {
              HT.delete(k);
              if (!plain) plain = h;
            }
          }
        });
        if (plain) EST.r = plain;
      }
      /**
       * @param {HTMLElement} card
       * @param {boolean} [force]
       */
      function slide(card, force) {
        const t0 = window.__slideMs ? performance.now() : 0;
        try {
          return slide1(card, force);
        } finally {
          if (t0) window.__slideMs?.push(performance.now() - t0);
        }
      } /* a test sets window.__slideMs = [] to read the cost of each slide */
      /**
       * @param {HTMLElement} card
       * @param {boolean} [force]
       */
      function slide1(card, force) {
        const W0 = S._win;
        if (!W0 || W0.all || !card.isConnected) return;
        const v = view(card);
        if (!v) return;
        S.wy = v.y0;
        S.wvh = v.h;
        const { off, i0, i1, list } = W0;
        if (
          !force &&
          off[i0] <= Math.max(0, v.y0 - OVER / 3) &&
          (i1 >= list.length || off[i1] >= v.y0 + v.h + OVER / 3)
        )
          return;
        const b = one(card, "[data-t-body]");
        if (!b) return;
        /* the row at the top of the screen stays where it is: a spacer whose height changes with a new measure never moves the rows seen */
        const top0 = S._scr instanceof Element ? S._scr.getBoundingClientRect().top : 0,
          an = [...qsa(b, ":scope > [data-t-row]")].find(r => r.getBoundingClientRect().bottom > top0),
          ay = an && an.getBoundingClientRect().top,
          aid = an && an.dataset.tRow;
        /* only the rows that come into the window are drawn, only the rows that leave it are removed; the rows that stay are kept */
        const tsp = one(b, ':scope > [data-t-sp="t"]'),
          bsp = one(b, ':scope > [data-t-sp="b"]'),
          kids = [...b.children];
        const w = span(list);
        let fresh = null;
        if (tsp && bsp && kids.length - 2 === i1 - i0 && w.i0 < i1 && w.i1 > i0) {
          const it = kids.slice(1, -1);
          for (let i = i0; i < Math.min(w.i0, i1); i++) it[i - i0].remove();
          for (let i = Math.max(w.i1, i0); i < i1; i++) it[i - i0].remove();
          if (w.i0 < i0) tsp.insertAdjacentHTML("afterend", rows2(list, w.i0, i0));
          if (w.i1 > i1) bsp.insertAdjacentHTML("beforebegin", rows2(list, i1, w.i1));
          fresh = [];
          for (let r = tsp.nextElementSibling, n = i0 - w.i0; n > 0 && r; n--, r = r.nextElementSibling) fresh.push(r);
          for (let r = bsp.previousElementSibling, n = w.i1 - i1; n > 0 && r; n--, r = r.previousElementSibling)
            fresh.push(r);
          tsp.style.height = Math.round(w.off[w.i0]) + "px";
          bsp.style.height = Math.round(w.off[list.length] - w.off[w.i1]) + "px";
        } else b.innerHTML = win(list);
        measure(card);
        const a2 = aid != null && one(b, `:scope > [data-t-row="${CSS.escape(aid)}"]`);
        if (a2) {
          const d = a2.getBoundingClientRect().top - (ay ?? 0);
          if (Math.abs(d) >= 1) {
            if (S._scr instanceof Element) S._scr.scrollTop += d;
            else window.scrollBy(0, d);
          }
        }
        const K = APP;
        if (K && K.icons) K.icons();
        const bw = one(card, ".o01bw"),
          tbx = bw && one(bw, ".o01tb.big");
        /* a wheel step changes no column: the new lines take the hidden columns of the last full pass (their cells get the same class), and the pass itself (it measures every head cell) waits for a sideways move or a resize */
        if (fresh && tbx && tbx.__hide) {
          const hd = tbx.__hide;
          if (hd.length)
            fresh.forEach(r =>
              hd.forEach(i => {
                const c = r.children[i];
                if (c) c.classList.add("o01nt-xh");
              })
            );
        } else if (bw) O01TABLE.edge?.(bw);
        foot(card);
        if (spec.afterSlide) spec.afterSlide();
      }
      /* the keys J and K: a focused row that is not drawn yet is scrolled to and drawn first */
      function reveal(/** @type {HTMLElement} */ card, /** @type {string | number | null} */ id) {
        const W0 = S._win;
        if (!W0 || W0.all) return;
        const j = W0.list.findIndex(it => it.k === "r" + id);
        if (j < 0 || (j >= W0.i0 && j < W0.i1)) return;
        const v = view(card);
        if (!v) return;
        const y = W0.off[j],
          dy = y < v.y0 ? y - v.y0 - 8 : W0.off[j + 1] - (v.y0 + v.h) + 8;
        if (S._scr instanceof Element) S._scr.scrollTop += dy;
        else window.scrollBy(0, dy);
        slide(card, true);
      }

      /* ---------- the table ---------- */
      function html(/** @type {App} */ K) {
        const C = cols(K),
          vis = C.filter(c => !S.hide.has(c.id)),
          fil = rm() ? [] : rowsOf(K, C),
          B = base(K);
        const ranks = new Map([...B].sort(spec.tie || (() => 0)).map((p, i) => [spec.key(p), i + 1]));
        if (rm()) {
          if (S._qk === undefined) qsync();
        } else S._vis = fil.map(spec.key);
        S._C = C;
        const dirty = !same(snap(), stOf(S.saved.find(v => v.id === S.view)));
        const h = head(K, C, vis);
        return `<section class="card o01ptw big o01nt-card" data-t-card><div class="mh o01nt-mh"><h3>${K.esc(spec.title || "People")}</h3><span class="cntb"><b data-t-count>${rm() ? rm()?.count() : fil.length}</b><span data-t-of>${rm() ? rm()?.of() : fil.length < B.length ? ` of ${B.length}` : ""}</span></span>${spec.head ? spec.head(K) : ""}
          ${viewTabs(K, C)}${dirty ? pw(K, "save", `<button class="btn sm o01nt-save ${S.menu === "save" ? "on" : ""}" data-t-menu="save">${K.ic("bookmark-plus")}Save view</button>`, () => savePop(K)) : ""}
          ${pw(K, "export", `<button class="btn sm ${S.menu === "export" ? "on" : ""}" data-t-menu="export">${K.ic("download")}Export${K.ic("chevron-down")}</button>`, () => exportPop(K, fil))}</div>
        ${spec.banner ? spec.banner(K) : ""}${bar(K, C, fil)}${chips(K, C)}
        <div class="o01bw" data-xwide><div class="o01tb ppl big o01nt-tb" style="--gt:${gtOf(vis)}">${h.html}<div class="o01nt-body" data-t-body>${body(K, C, vis, h.first, fil, ranks)}</div></div></div>
        ${rm() ? `<div class="o01pp-ft" data-t-foot>${rm()?.foot(0)}</div>` : ""}<i class="o01nt-rf" hidden></i><button class="o01nt-mc" data-t-mc hidden data-tip="Scroll the table sideways  Shift and wheel"><span data-t-mcn></span>${K.ic("chevron-right")}</button>
        ${
          S.menu && S.menu.startsWith("st:")
            ? `<div class="o01nt-pop o01nt-menu o01nt-cellpop" data-t-cellpop>${(() => {
                const c = colMust(C, "status"),
                  id = S.menu.slice(3),
                  p = B.find(x => String(spec.key(x)) === id),
                  cur = p ? String(c.v(p)) : "";
                return `<small class="h">Move to</small>${opts(K, c)
                  .map(
                    o =>
                      `<button class="${o === cur ? "on" : ""}" data-t-cedit="status" data-id="${id}" data-v="${K.esc(o)}">${ck(K, o === cur)}<span>${c.gl ? c.gl(o) : K.esc(o)}</span></button>`
                  )
                  .join("")}`;
              })()}</div>`
            : ""
        }</section>`;
      }
      function keep() {
        const w = one(document, "#view .o01nt-card .o01bw");
        if (w) {
          S.sl = w.scrollLeft;
          S.st = w.scrollTop;
        }
      }
      const redraw = () => {
        keep();
        persist();
        if (rm()) qsync();
        spec.redraw();
      };
      /* remote: the answer (or a page of it) came; the rows, the count and the foot are painted again, the page is not redrawn */
      function fill() {
        if (S._fq0) return;
        S._fq0 = requestAnimationFrame(() => {
          S._fq0 = 0;
          fill1();
        });
      }
      /*
       Before, each page redrew the whole window (fill1: about 10 ms of script plus the layout of every line, measured in a trace of the scroll). */
      function patch() {
        if (S._pq || S._fq0) return;
        S._pq = requestAnimationFrame(() => {
          S._pq = 0;
          const card = S._card,
            R = rm(),
            rc = S._rc;
          if (!R || !card || !card.isConnected || !rc) return;
          const b = one(card, "[data-t-body]");
          if (!b) return;
          const sk = qsa(b, ":scope > .o01pp-sk[data-t-i]");
          if (!sk.length) return;
          const tbx = one(card, ".o01tb.big"),
            hd = (tbx && tbx.__hide) || [],
            t = document.createElement("template");
          let n = 0;
          sk.forEach(e => {
            const i = Number(e.dataset.tI),
              p = R.line(i);
            if (!p) return;
            t.innerHTML = p.__gh !== undefined ? R.gh(p, i) : row(rc.K, p, i + 1, rc.vis, rc.first);
            const r = t.content.firstElementChild;
            if (!r) return;
            hd.forEach(j => {
              const c = r.children[j];
              if (c) c.classList.add("o01nt-xh");
            });
            e.replaceWith(r);
            n++;
          });
          if (!n) return;
          if (S._win && !S._win.all) remoteVis(S._win.list, S._win.i0, S._win.i1);
          const K = APP;
          if (K && K.icons) K.icons();
          if (spec.afterSlide) spec.afterSlide();
        });
      }
      function fill1() {
        const card = S._card,
          R = rm();
        if (!R || !card || !card.isConnected || !S._C) return;
        const b = one(card, "[data-t-body]");
        if (!b) return;
        b.innerHTML = body(
          APP,
          S._C,
          S._C.filter(c => !S.hide.has(c.id)),
          S._rc ? S._rc.first : new Set(),
          [],
          null
        );
        measure(card);
        const c = one(card, "[data-t-count]"),
          o = one(card, "[data-t-of]");
        if (c) c.textContent = String(R.count());
        if (o) o.textContent = R.of();
        foot(card);
        qsa(card, "[data-t-view] em.num").forEach(e => {
          const vw = e.closest("[data-t-view]");
          if (vw instanceof HTMLElement) e.textContent = String(R.viewCount(vw.dataset.tView ?? ""));
        });
        APP.icons && APP.icons();
        const mn = one(card, "[data-t-fnote]"),
          qm = S.menu ? qid(S.menu) : null;
        if (mn && qm && S._fx && S._fx[qm]) mn.textContent = note(qm, S._fx[qm]);
        if (spec.afterFill) spec.afterFill();
      }
      function foot(/** @type {HTMLElement | null} */ card) {
        const f = card && one(card, "[data-t-foot]");
        if (f && rm()) f.innerHTML = rm()?.foot(Math.max(0, Math.floor((S.wy || 0) / EST.r))) ?? "";
      }
      /* spec.beforeEdit({ ids, field, value }) is asked before a status edit: false, or a promise that resolves to false, cancels it */
      const ask = (
        /** @type {(string | number)[]} */ ids,
        /** @type {string} */ field,
        /** @type {string} */ value,
        /** @type {() => void} */ go
      ) => {
        const r = spec.beforeEdit ? spec.beforeEdit({ ids, field, value }) : true;
        if (r === false) return;
        if (r instanceof Promise)
          return void r.then(
            (/** @type {boolean} */ a) => {
              if (a !== false) {
                go();
                redraw();
              }
            },
            () => {}
          );
        go();
      };
      function paintBody(/** @type {HTMLElement} */ root, /** @type {App} */ K) {
        if (rm()) {
          qsync();
          return;
        }
        const C = S._C || cols(K),
          vis = C.filter(c => !S.hide.has(c.id)),
          fil = rowsOf(K, C),
          B = base(K),
          h = head(K, C, vis);
        const ranks = new Map([...B].sort(spec.tie || (() => 0)).map((p, i) => [spec.key(p), i + 1]));
        S._vis = fil.map(spec.key);
        const b = one(root, "[data-t-body]");
        if (b) {
          b.innerHTML = body(K, C, vis, h.first, fil, ranks);
          if (S._card) measure(S._card);
        }
        const c = one(root, "[data-t-count]");
        if (c) c.textContent = String(fil.length);
        const o = one(root, "[data-t-of]");
        if (o) o.textContent = fil.length < B.length ? ` of ${B.length}` : "";
        const w = one(root, ".o01nt-qw"),
          old = w && one(w, "[data-t-sugg]");
        if (old) old.remove();
        if (w && S.q) w.insertAdjacentHTML("beforeend", suggest(K, C));
        K.icons && K.icons();
      }
      /* remote: every line of the view is asked from the answer (spec.remote.every) before the file is made */
      function download(/** @type {App} */ K, /** @type {string} */ which) {
        const C = cols(K),
          vis = C.filter(c => !S.hide.has(c.id));
        if (rm() && rm()?.every) {
          rm()
            ?.every?.()
            .then(all => write(K, vis, which === "ticked" ? all.filter(p => S.tick.has(spec.key(p))) : all));
          return;
        }
        write(K, vis, which === "ticked" ? base(K).filter(p => S.tick.has(spec.key(p))) : rowsOf(K, C));
      }
      function write(/** @type {App} */ K, /** @type {TCol<R>[]} */ vis, /** @type {R[]} */ ps) {
        const q = (/** @type {TCell} */ v) =>
          `"${String(Array.isArray(v) ? v.join("; ") : v == null ? "" : v).replaceAll('"', '""')}"`;
        const csv = [
          [spec.name.l, ...vis.map(c => c.l)].map(q).join(","),
          ...ps.map(p => [spec.name.v(p), ...vis.map(c => (c.v ? c.v(p) : ""))].map(q).join(","))
        ].join("\n");
        const name = `${spec.file || "people"}-2026-12-04.csv`;
        try {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
          a.download = name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        } catch (e) {
          /* the drawing still says what it made */
        }
        O01TABLE.last = { name, csv, rows: ps.length };
        K.toast(`${name}: ${ps.length} people, ${vis.length + 1} columns`);
      }
      /* 4 Dec, v3-need: the PDF is made in the page: the rows on screen go to the print view of the browser, which saves them as a PDF */
      function pdf(/** @type {App} */ K) {
        const C = cols(K),
          vis = C.filter(c => !S.hide.has(c.id)),
          ps = rowsOf(K, C),
          e = (/** @type {TCell} */ v) => K.esc(String(Array.isArray(v) ? v.join(", ") : v == null ? "" : v));
        const doc = `<!doctype html><html><head><meta charset="utf-8"><title>${e(spec.title || "People")}</title><style>body{font:11px Inter,system-ui,sans-serif;margin:24px;color:#111827}h1{font-size:16px;margin:0 0 4px}small{color:#6b7280}table{border-collapse:collapse;width:100%;margin-top:12px}th,td{border-bottom:1px solid #e5e7eb;padding:4px 6px;text-align:left;vertical-align:top}th{font-weight:600;background:#f9fafb}</style></head><body><h1>${e(spec.title || "People")}</h1><small>${ps.length} people, 4 December 2026</small><table><tr><th>${e(spec.name.l)}</th>${vis.map(c => `<th>${e(c.l)}</th>`).join("")}</tr>${ps.map(p => `<tr><td>${e(spec.name.v(p))}</td>${vis.map(c => `<td>${e(c.v ? c.v(p) : "")}</td>`).join("")}</tr>`).join("")}</table></body></html>`;
        O01TABLE.lastPdf = { rows: ps.length, html: doc };
        try {
          const f = document.createElement("iframe");
          f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
          document.body.appendChild(f);
          f.contentDocument?.open();
          f.contentDocument?.write(doc);
          f.contentDocument?.close();
          setTimeout(() => {
            try {
              f.contentWindow?.focus();
              f.contentWindow?.print();
            } catch (x) {
              /* no print view in this browser */
            }
            setTimeout(() => f.remove(), 60000);
          }, 50);
        } catch (x) {
          /* no print view in this browser */
        }
        K.toast(`PDF of ${ps.length} people: choose Save as PDF in the print view`);
      }
      function setF(/** @type {number} */ i, /** @type {Partial<TFilter>} */ patch, /** @type {App} */ K) {
        const C = S._C || cols(K),
          f = { ...S.f[i], ...patch },
          c = colById(C, f.c);
        if (patch.c && c) {
          f.op = OPS[c.t ?? "text"][0][0];
          f.v = c.t === "enum" ? opts(K, c)[0] || "" : "";
        }
        if (patch.op && (patch.op === "in" || patch.op === "out") && Array.isArray(f.v)) f.v = f.v[0];
        S.f[i] = f;
      }

      /* 4 Dec, fix-table: measure the head of the table. View tabs that do not fit whole go under "More views" (the open view stays);
       quick filters the page hides for room are counted under "More filters" */
      /** @type {CanvasRenderingContext2D | null} */
      let fitCx = null;
      function fit(/** @type {HTMLElement} */ card) {
        const vt = one(card, ".o01nt-vt"),
          vm = one(card, ".o01nt-vmw");
        if (vt && vm) {
          const bs = [...qsa(vt, "[data-t-view]")],
            over = () =>
              vt.scrollWidth > vt.clientWidth + 6; /* 6px: less than the inner padding of a tab, so no letter is cut */
          bs.forEach(b => {
            b.hidden = false;
          });
          vm.hidden = true;
          /** @type {string[]} */
          const hid = [];
          if (vt.getClientRects().length && over()) {
            vm.hidden = false;
            for (let i = bs.length - 1; i >= 0 && over(); i--) {
              if (bs[i].classList.contains("on")) continue;
              bs[i].hidden = true;
              hid.unshift(bs[i].dataset.tView ?? "");
            }
          }
          S.vh = hid;
          vm.hidden = !hid.length;
          const n = one(vm, "[data-t-vmn]");
          if (n) n.textContent = String(hid.length);
          qsa(vm, "[data-t-vmi]").forEach(b => {
            b.hidden = !vmShow(b.dataset.tVmi ?? "");
          });
          const on = one(vt, "button.on");
          if (on && over()) vt.scrollLeft = Math.max(0, on.offsetLeft - 4);
        }
        /* 4 Dec, fix2-table: the search box never shows half a word of its placeholder */
        const qi = oneOf(card, "[data-t-q]", HTMLInputElement);
        if (qi && qi.getClientRects().length) {
          const full = rm() ? "Find a name, a title, a skill" : "Search, or type a value to filter",
            cs = getComputedStyle(qi),
            cx = (fitCx = fitCx || document.createElement("canvas").getContext("2d"));
          if (cx) cx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const fits = (/** @type {string} */ words) => !cx || cx.measureText(words).width <= room;
          const room = qi.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
          qi.placeholder = fits(full)
            ? full
            : fits(rm() ? "Find a name or a skill" : "Search or filter")
              ? rm()
                ? "Find a name or a skill"
                : "Search or filter"
              : rm()
                ? "Find a person"
                : "Search";
        }
        const qm = one(card, ".o01nt-qmw");
        if (qm) {
          const qh = [...qsa(card, '.o01nt-qfs [data-t-menu^="qf:"]')]
            .filter(b => !b.getClientRects().length)
            .map(b => (b.dataset.tMenu ?? "").slice(3));
          S.qh = qh;
          qm.hidden = !qh.length;
          const n = one(qm, "[data-t-qmn]");
          if (n) n.textContent = String(qh.length);
          qsa(qm, "[data-t-qmi]").forEach(b => {
            b.hidden = !qh.includes(b.dataset.tQmi ?? "");
          });
        }
      }
      const cue = (/** @type {HTMLElement} */ card, /** @type {HTMLElement | null} */ bw) => O01TABLE.edge?.(bw);
      function mount(/** @type {HTMLElement} */ root, /** @type {App} */ K) {
        const card = one(root, "[data-t-card]");
        if (!card) return;
        const bw = one(card, ".o01bw"),
          tb = one(card, ".o01nt-tb");
        {
          const sc =
            S._scr && (S._scr === window || (S._scr instanceof Element && S._scr.isConnected && S._scr.contains(card)))
              ? S._scr
              : scroller(one(card, ".o01tb") || card);
          if (S._scr !== sc) {
            if (S._scr && S._onsc) S._scr.removeEventListener("scroll", S._onsc);
            S._scr = sc;
            let raf = 0;
            S._onsc = () => {
              if (!raf)
                raf = requestAnimationFrame(() => {
                  raf = 0;
                  if (S._card) slide(S._card);
                });
            };
            sc.addEventListener("scroll", S._onsc, { passive: true });
          }
          if (sc instanceof Element && sc.classList.contains("o01bw") && S.st) {
            sc.scrollTop = S.st;
            S.wy = Math.max(0, S.st - 72);
          }
          S._card = card;
          measure(card);
          if (S._win && !S._win.all) slide(card, true);
        }
        if (bw && tb) tb.style.setProperty("--vw", bw.clientWidth + "px");
        fit(card);
        /* the tabs widen when the web font arrives after mount: measure again then */
        const refit = () => {
          if (card.isConnected) {
            fit(card);
            if (bw) cue(card, bw);
          }
        };
        if (document.fonts && document.fonts.status !== "loaded") document.fonts.ready.then(refit);
        setTimeout(refit, 250);
        if (bw) {
          O01TABLE.attach?.(bw);
          bw.scrollLeft = Math.min(S.sl, bw.scrollWidth);
          if (window.ResizeObserver && !card.__ro) {
            /** @type {Map<Element, number>} */
            const sz = new Map();
            const ro = (card.__ro = new ResizeObserver(es => {
              let ch = false;
              es.forEach(x => {
                const w = Math.round(x.contentRect.width);
                if (sz.get(x.target) !== w) {
                  sz.set(x.target, w);
                  ch = true;
                }
              });
              if (ch && card.isConnected) {
                fit(card);
                cue(card, bw);
              }
            }));
            [card, one(card, ".o01nt-mh"), one(card, ".o01nt-vt"), one(card, ".o01nt-bar")]
              .filter(x => !!x)
              .forEach(x => ro.observe(x));
          }
        }
        const cp = one(card, "[data-t-cellpop]"),
          an = S.menu && S.menu.startsWith("st:") && one(card, `[data-t-menu="${S.menu}"]`);
        if (cp && an) {
          const a = an.getBoundingClientRect(),
            r = card.getBoundingClientRect();
          cp.style.top = a.bottom - r.top + 6 + "px";
          cp.style.left = Math.max(8, Math.min(r.width - 230, a.left - r.left)) + "px";
        } else if (cp) cp.remove();
        const tv = one(card, ".o01nt-vt .on");
        if (tv && tv.parentElement && tv.parentElement.scrollWidth > tv.parentElement.clientWidth)
          tv.scrollIntoView({ block: "nearest", inline: "nearest" });
        {
          const pops = qsa(card, ".o01nt-pop");
          if (S._pn) {
            pops.forEach(p => p.classList.add("o01pp-popin"));
            S._pn = 0;
          }
          const ch = one(card, ".o01nt-chips"),
            pp = one(card, ".o01nt-qfs .o01nt-pop");
          if (ch && pp)
            pp.style.marginTop = ch.offsetHeight + 2 + "px"; /* a menu never covers the chips and Clear all filters */
        }
        const qf = oneOf(card, "[data-t-qfind]", HTMLInputElement);
        if (qf && !qf.value) setTimeout(() => qf.focus(), 30);
        const vn = one(card, "[data-t-vname]");
        if (vn && document.documentElement.classList.contains("still") === false) setTimeout(() => vn.focus(), 30);
        card.addEventListener("mousedown", e => {
          if (near(e, "[data-t-sugg]")) e.preventDefault();
        });
        card.addEventListener("click", e => {
          if (near(e, ".o01ck,a[href]")) return;
          if (S._rzd && near(e, "[data-t-rz]")) return;
          {
            const hc = !near(e, "[data-t-sort]") && near(e, ".o01tr.th:not(.grp) .bc"),
              sb = hc && one(hc, "[data-t-sort]");
            if (sb) {
              sb.click();
              return;
            }
          } /* the whole head cell of a sortable column is the button, its edge of 8 px included (a click with no drag) */
          const t = near(
            e,
            "[data-t-menu],[data-t-view],[data-t-vdel],[data-t-vsave],[data-t-csv],[data-t-pdf],[data-t-qv],[data-t-qclr],[data-t-fadd],[data-t-fx],[data-t-fclr],[data-t-sadd],[data-t-sd],[data-t-sx],[data-t-grp],[data-t-gall],[data-t-col],[data-t-colall],[data-t-wreset],[data-t-bedit],[data-t-cedit],[data-t-rmok],[data-t-untick],[data-t-tickv],[data-t-sort],[data-t-gh],[data-t-sug],[data-t-sugq],[data-t-reset],[data-t-pick],[data-t-row]"
          );
          const inPop = near(e, ".o01nt-pop,.o01nt-cm,.o01nt-pw");
          if (!t) {
            if (S.menu && !inPop) {
              S.menu = null;
              redraw();
            }
            return;
          }
          const d = t.dataset;
          if (d.tRow != null) {
            if (near(e, "button,[data-act],input,select")) return;
            if (S.menu) {
              S.menu = null;
            }
            S.foc = isNaN(+d.tRow) ? d.tRow : +d.tRow;
            spec.open(S.foc);
            return;
          }
          e.stopPropagation();
          if (d.tMenu != null) {
            S.menu = S.menu === d.tMenu ? null : d.tMenu;
            S._pn = S.menu ? 1 : 0;
            if (d.tMenu === "save" && S.menu) S.name = "";
          } else if (d.tVdel) {
            S.saved = S.saved.filter(v => v.id !== d.tVdel);
            apply(S.saved[0]);
            K.toast("View deleted");
          } else if (d.tView != null) {
            S._vmPick = d.tVmi != null ? d.tVmi : null;
            apply(S.saved.find(v => v.id === d.tView));
          } else if (d.tVsave != null) {
            const vne = oneOf(card, "[data-t-vname]", HTMLInputElement),
              nm = (vne ? vne.value : "") || "";
            if (!nm.trim()) {
              K.toast("Give the view a name");
              return;
            }
            let k = S.saved.length + 1;
            while (S.saved.some(v => v.id === "v" + k)) k++;
            const id = "v" + k;
            S.saved.push({ id, name: nm.trim(), ic: "bookmark", mine: true, st: snap() });
            S.view = id;
            S.menu = null;
            K.toast(`View “${nm.trim()}” saved for your team`);
          } else if (d.tCsv) {
            download(K, d.tCsv);
            S.menu = null;
          } else if (d.tPdf != null) {
            S.menu = null;
            pdf(K);
          } else if (d.tQv) {
            const v = d.v ?? "",
              f = S.f.find(x => x.c === d.tQv && x.op === "in");
            if (!f) S.f.push({ c: d.tQv, op: "in", v: [v] });
            else {
              const a = [f.v].flat(),
                i = a.indexOf(v);
              if (i < 0) a.push(v);
              else a.splice(i, 1);
              f.v = a;
              if (!a.length) S.f = S.f.filter(x => x !== f);
            }
          } else if (d.tQclr) S.f = S.f.filter(x => !(x.c === d.tQclr && x.op === "in"));
          else if (d.tFadd != null && rm()) {
            const c = rnum(cols(K))[0];
            if (c) S.f.push({ c: c.id, op: "gte", v: "" });
          } else if (d.tFadd != null) {
            const C = cols(K),
              c = C.find(x => x.id === "status") || C[0];
            S.f.push({ c: c.id, op: OPS[c.t ?? "text"][0][0], v: c.t === "enum" ? opts(K, c)[0] : "" });
          } else if (d.tFx != null) S.f.splice(+d.tFx, 1);
          else if (d.tFclr != null) S.f = [];
          else if (d.tSadd != null) {
            const C = cols(K),
              used = S.sort.map(s => s.k),
              c =
                C.find(x => x.t === "num" && !used.includes(x.id)) ||
                C.find(x => x.t && x.t !== "list" && !used.includes(x.id));
            if (c && S.sort.length < 3) S.sort.push({ k: c.id, d: c.t === "num" ? -1 : 1 });
          } else if (d.tSd != null) S.sort[+d.tSd].d *= -1;
          else if (d.tSx != null) S.sort.splice(+d.tSx, 1);
          else if (d.tGrp != null) {
            S.group = d.tGrp || null;
            S.coll = new Set();
            S.menu = null;
          } else if (d.tGall != null) {
            const C = cols(K),
              gc = colMust(C, S.group ?? "");
            S.coll = d.tGall === "1" ? new Set(rowsOf(K, C).map(p => String(gc.v(p)))) : new Set();
          } else if (d.tGh != null) {
            if (!S.coll.delete(d.tGh)) S.coll.add(d.tGh);
          } else if (d.tCol) {
            if (near(e, "[data-t-grip]")) return;
            if (!S.hide.delete(d.tCol)) S.hide.add(d.tCol);
          } else if (d.tColall != null) S.hide = new Set();
          else if (d.tWreset != null) {
            S.wd = {};
            S.order = [];
          } else if (d.tBedit) {
            const ids = [...S.tick],
              f = d.tBedit,
              v = d.v ?? "",
              keepT = spec.keepTicks && t.hasAttribute("data-s-keep");
            S.menu = null;
            ask(ids, f, v, () => {
              const said = spec.edit?.(ids, f, v, "bulk");
              if (!keepT) S.tick = new Set(); /* a page button marked data-s-keep keeps the ticks */
              K.toast(typeof said === "string" ? said : `${ids.length} people moved to ${v}`);
            });
          } else if (d.tCedit) {
            const f = d.tCedit,
              v = d.v ?? "",
              eid = isNaN(+(d.id ?? "")) ? (d.id ?? "") : +(d.id ?? "");
            S.menu = null;
            ask([eid], f, v, () => {
              spec.edit?.([eid], f, v);
              K.toast(`Moved to ${v}`);
            });
          } else if (d.tRmok != null) {
            const n = S.tick.size;
            if (spec.remove) spec.remove([...S.tick]);
            else S.tick.forEach(id => S.gone.add(id));
            S.tick = new Set();
            S.menu = null;
            K.toast(`${n} people removed from this need. They stay in People.`);
          } else if (d.tUntick != null) S.tick = new Set();
          else if (d.tTickv != null) S.tick = new Set(S._vis);
          else if (d.tSort) {
            const k = d.tSort,
              C = cols(K),
              c = colById(C, k),
              dd = c && c.t === "num" ? -1 : 1,
              i = S.sort.findIndex(s => s.k === k);
            if (e.shiftKey && !rm()) {
              if (i < 0) {
                if (S.sort.length < 3) S.sort.push({ k, d: dd });
              } else if (i > 0) S.sort[i].d *= -1;
              else S.sort[0].d *= -1;
            } else S.sort = [{ k, d: i === 0 && S.sort.length === 1 ? -S.sort[0].d : dd }];
          } else if (d.tSug) {
            S.f.push({ c: d.tSug, op: d.op ?? "", v: d.op === "in" ? [d.v ?? ""] : (d.v ?? "") });
            S.q = "";
          } else if (d.tSugq != null) {
            S.menu = null;
            const s = one(card, "[data-t-sugg]");
            if (s) s.remove();
            return;
          } else if (d.tReset != null) {
            S.q = "";
            S.f = [];
          } else if (d.tPick) {
            S.f = S.f.filter(x => x.c !== d.tPick);
            S.f.push({ c: d.tPick, op: "in", v: [d.v ?? ""] });
            K.toast(`Filtered to ${d.v}`);
          }
          if (rm() && S.menu && /^qfm?:/.test(S.menu)) {
            if (d.tMenu != null) S._fq = "";
            rfacet(card, K, qid(S.menu) ?? "", S._fq ?? "");
          }
          const stay =
            d.tMenu != null ||
            d.tQv ||
            d.tQclr ||
            d.tFadd != null ||
            (d.tFx != null && inPop) ||
            d.tSadd != null ||
            d.tSd != null ||
            d.tSx != null ||
            d.tCol ||
            d.tColall != null ||
            d.tWreset != null ||
            d.tGall != null;
          if (!stay) S.menu = null;
          redraw();
        });
        card.addEventListener("change", e => {
          const t = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement ? e.target : null;
          if (!t) return;
          const d = t.dataset;
          if (d.tTick != null) {
            const id = isNaN(+d.tTick) ? d.tTick : +d.tTick;
            if (!S.tick.delete(id)) S.tick.add(id);
            S.menu = null;
            /* Part C: the tick shows at once (the row, the bar, the head's box); the page's own redraw follows after that frame */
            const row = t.closest("[data-t-row]"),
              b0 = one(card, ".o01nt-bar"),
              C = S._C || cols(K);
            if (row) row.classList.toggle("tk", S.tick.has(id));
            if (b0) {
              b0.outerHTML = bar(K, C, S._vis || []);
              K.icons && K.icons();
            }
            const ta = oneOf(card, "[data-t-tickall]", HTMLInputElement);
            if (ta) ta.checked = !!(S._vis && S._vis.length && S._vis.every(x => S.tick.has(x)));
            clearTimeout(S._tkt);
            S._tkt = setTimeout(() => requestAnimationFrame(() => setTimeout(redraw, 0)), 0);
            return;
          }
          if (d.tTickall != null) {
            S.tick = new Set(t instanceof HTMLInputElement && t.checked ? S._vis : []);
            return redraw();
          }
          if (d.tFc != null) {
            setF(+d.tFc, { c: t.value }, K);
            return redraw();
          }
          if (d.tFo != null) {
            setF(+d.tFo, { op: t.value }, K);
            return redraw();
          }
          if (d.tFv != null) {
            const f = S.f[+d.tFv];
            f.v = f.op === "in" || f.op === "out" ? [t.value] : t.value;
            return redraw();
          }
          if (d.tSk != null) {
            const C = cols(K),
              c = colById(C, t.value);
            S.sort[+d.tSk] = { k: t.value, d: c && c.t === "num" ? -1 : 1 };
            return redraw();
          }
        });
        card.addEventListener("input", e => {
          const t = e.target instanceof HTMLInputElement ? e.target : null;
          if (!t) return;
          if (t.matches("[data-t-q]")) {
            S.q = t.value.trim();
            paintBody(card, K);
          } else if (t.matches("[data-t-vname]")) S.name = t.value;
          else if (t.matches("[data-t-qfind]")) {
            S._fq = t.value;
            rfacet(card, K, t.dataset.tQfind ?? "", t.value);
          }
        });
        card.addEventListener("keydown", e => {
          const t = e.target instanceof HTMLInputElement ? e.target : null;
          if (!t) return;
          if (t.matches("[data-t-q]") && e.key === "Enter") {
            const s = one(card, "[data-t-sugg]");
            if (s) s.remove();
            t.blur();
          }
          if (t.matches("[data-t-q]") && e.key === "Escape" && t.value) {
            e.stopPropagation();
            t.value = "";
            S.q = "";
            paintBody(card, K);
          }
          if (t.matches("[data-t-qfind]") && e.key === "Escape") {
            e.stopPropagation();
            S.menu = null;
            redraw();
            return;
          }
          if (t.matches("[data-t-vname]") && e.key === "Enter") {
            const b = one(card, "[data-t-vsave]");
            if (b) b.click();
          }
        });
        card.addEventListener("focusout", e => {
          if (hit(e, "[data-t-q]"))
            setTimeout(() => {
              const s = one(card, "[data-t-sugg]");
              if (s && document.activeElement !== e.target) s.remove();
            }, 120);
        });
        /* a column is made wider or narrower by the edge of its header; a column moves inside its category by its grip */
        card.addEventListener("mousedown", e => {
          const rz = near(e, "[data-t-rz]");
          if (rz && tb) {
            e.preventDefault();
            e.stopPropagation();
            const id = rz.dataset.tRz ?? "",
              C = cols(K),
              c = colMust(C, id),
              x0 = e.clientX,
              w0 = W(c) ?? NaN;
            let on = false;
            const mv = (/** @type {MouseEvent} */ ev) => {
              if (!on) {
                if (Math.abs(ev.clientX - x0) < 3) return;
                on = true;
                card.classList.add("o01nt-rzing");
              }
              S.wd[id] = Math.max(64, Math.min(480, Math.round(w0 + ev.clientX - x0)));
              tb.style.setProperty("--gt", gtOf(C.filter(x => !S.hide.has(x.id))));
            };
            const up = () => {
              removeEventListener("mousemove", mv);
              removeEventListener("mouseup", up);
              if (!on) return;
              card.classList.remove("o01nt-rzing");
              persist();
              S._rzd = 1;
              setTimeout(() => {
                S._rzd = 0;
              }, 0);
            };
            addEventListener("mousemove", mv);
            addEventListener("mouseup", up);
            return;
          }
          const gp = near(e, "[data-t-grip]");
          if (gp) {
            e.preventDefault();
            const id = gp.dataset.tGrip ?? "",
              item = gp.closest("[data-t-ci]"),
              grp = gp.closest("[data-t-cg]");
            if (!item || !grp) return;
            item.classList.add("drag");
            const mv = (/** @type {MouseEvent} */ ev) => {
              const its = qsa(grp, "[data-t-ci]").filter(x => x !== item),
                at = its.find(x => {
                  const r = x.getBoundingClientRect();
                  return ev.clientY < r.top + r.height / 2;
                });
              grp.insertBefore(item, at || null);
            };
            const up = () => {
              removeEventListener("mousemove", mv);
              removeEventListener("mouseup", up);
              item.classList.remove("drag");
              const C = cols(K),
                mine = qsa(grp, "[data-t-ci]").map(x => x.dataset.tCi),
                g = colMust(C, id).g;
              let j = 0;
              S.order = C.map(c => (c.g === g ? (mine[j++] ?? "") : c.id));
              redraw();
            };
            addEventListener("mousemove", mv);
            addEventListener("mouseup", up);
          }
        });
        card.addEventListener("dblclick", e => {
          const rz = near(e, "[data-t-rz]");
          if (rz) {
            delete S.wd[rz.dataset.tRz ?? ""];
            redraw();
          }
        });
      }

      function key(
        /** @type {string} */ k,
        /** @type {Pick<KeyboardEvent, "preventDefault">} */ e,
        /** @type {App} */ K
      ) {
        const ids = S._vis || [],
          i = ids.indexOf(S.foc ?? "");
        const mark = () => {
          if (S._card && S._card.isConnected) reveal(S._card, S.foc);
          qsa(document, "#view .o01nt-card [data-t-row].fc").forEach(r => r.classList.remove("fc"));
          const r = one(document, `#view .o01nt-card [data-t-row="${S.foc}"]`);
          if (r) {
            r.classList.add("fc");
            r.scrollIntoView({ block: "nearest" });
          }
        };
        if (k === "/") {
          e.preventDefault();
          const q = one(document, "#view .o01nt-card [data-t-q]");
          if (q) q.focus();
          return true;
        }
        if (k === "j" || k === "ArrowDown") {
          e.preventDefault();
          S.foc = ids[Math.min(ids.length - 1, i + 1)];
          mark();
          return true;
        }
        if (k === "k" || k === "ArrowUp") {
          e.preventDefault();
          S.foc = ids[Math.max(0, i - 1)];
          mark();
          return true;
        }
        if (k === "x" && S.foc != null) {
          if (!S.tick.delete(S.foc)) S.tick.add(S.foc);
          redraw();
          return true;
        }
        if (k === "Enter" && S.foc != null) {
          spec.open(S.foc);
          return true;
        }
        if (k === "f") {
          S.menu = "filter";
          redraw();
          return true;
        }
        if (k === "e") {
          S.menu = "export";
          redraw();
          return true;
        }
      }
      return {
        html,
        mount,
        key,
        keep,
        state: S,
        fill,
        patch,
        shown: () => {
          const w = S._win;
          return w
            ? w.list
                .slice(w.i0, w.i1)
                .filter(it => !it.g)
                .map(it => it.id)
            : [];
        },
        set(/** @type {Partial<TableState<R>>} */ p) {
          S.saved = S.saved.filter(v => !v.mine).concat(p.saved || []);
          apply(p.view ? S.saved.find(v => v.id === p.view) : first);
          Object.assign(S, {
            q: "",
            tick: new Set(),
            gone: new Set(),
            menu: null,
            foc: null,
            sl: 0,
            wd: {},
            order: [],
            name: "",
            _qk: undefined,
            _fx: {}
          });
          const { view, saved, ...rest } = p;
          void view;
          Object.assign(S, rest);
          if (saved && saved.length) S.view = saved[saved.length - 1].id;
          if (!Object.keys(p).length) restore();
        },
        restore,
        persist,
        menuOpen: () => !!S.menu,
        esc1() {
          if (S.menu) {
            S.menu = null;
            redraw();
            return true;
          }
          return false;
        },
        esc2() {
          if (S.tick.size) {
            S.tick = new Set();
            redraw();
            return true;
          }
          if (S.foc != null) {
            S.foc = null;
            qsa(document, "#view .o01nt-card .fc").forEach(r => r.classList.remove("fc"));
            return true;
          }
          return false;
        }
      };
    };

    /* 4 Dec, fix2-table (DECISIONS T2, T3, T4): a column shows whole or not at all, at both edges of every big table of people.
     A column cut by the right edge, or by the pinned Name column after a sideways move, is hidden in full (its header and its cells);
     the right edge keeps a soft white edge. The pill "N more columns" counts the hidden columns, sits in the group header row and never
     covers a group label: a label under it yields in full. It runs at rest, on each sideways move, on each resize, and when a side panel
     makes the table narrower. Tables drawn by a page of their own (the people of one search) get the same edge. */
    const SOFT = 12;
    O01TABLE.edge = function (bw) {
      const host = bw && bw.parentElement,
        tb = bw && one(bw, ".o01tb.big");
      if (!host || !tb || !bw.isConnected) return;
      bw.classList.toggle("o01scd", bw.scrollLeft > 2);
      const hr = one(tb, ".o01tr.th:not(.grp)"),
        gr = one(tb, ".o01tr.th.grp");
      if (!hr) return;
      let rf = one(host, ":scope > .o01nt-rf"),
        mc = one(host, ":scope > .o01nt-mc");
      if (!rf) {
        rf = document.createElement("i");
        rf.className = "o01nt-rf";
        rf.hidden = true;
        host.appendChild(rf);
      }
      if (!mc) {
        const A = APP;
        host.insertAdjacentHTML(
          "beforeend",
          `<button class="o01nt-mc" data-t-mc hidden data-tip="Show the next columns  Shift and wheel"><span data-t-mcn></span>${A && A.ic ? A.ic("chevron-right") : "›"}</button>`
        );
        mc = one(host, ":scope > .o01nt-mc");
        if (A && A.icons) A.icons();
      }
      if (!mc) return;
      if (!mc.__go) {
        mc.__go = true;
        mc.addEventListener("click", e => {
          e.stopPropagation();
          const n = bw.__next;
          bw.scrollBy({ left: n != null ? n : Math.max(160, bw.clientWidth / 2), behavior: "smooth" });
        });
      }
      qsa(tb, ".o01nt-xh,.o01nt-xg").forEach(x => x.classList.remove("o01nt-xh", "o01nt-xg"));
      const H = host.getBoundingClientRect(),
        R = bw.getBoundingClientRect(),
        right = R.left + bw.clientWidth;
      const hc = [...hr.children],
        rc = hc.map(c => c.getBoundingClientRect()),
        pin = one(hr, ".bs1"),
        pinR = pin ? pin.getBoundingClientRect().right : R.left;
      const idx = hc.map((c, i) => i).filter(i => !hc[i].classList.contains("bs0") && !hc[i].classList.contains("bs1"));
      tb.style.setProperty(
        "--stk",
        Math.round(pinR - R.left + 11) + "px"
      ); /* a group label held at the left edge starts after the pinned column */
      /* T3: room after the last column, so that the table moved to its end starts a whole column at the pinned column (the empty part
       is at the far end of the table, never between the name and the first column) */
      {
        const W = right - pinR,
          ws = idx.map(i => rc[i].width),
          all = ws.reduce((a, x) => a + x, 0);
        let s = 0;
        for (let j = ws.length - 1; j >= 0 && s + ws[j] <= W + 0.5; j--) s += ws[j];
        const pad = all > W + 0.5 && s > 0 ? Math.max(0, Math.floor(W - s)) : 0;
        if (tb.__pad !== pad) {
          tb.__pad = pad;
          tb.style.paddingRight = pad ? pad + "px" : "";
        }
      }
      const whole = idx.filter(i => rc[i].left >= pinR - 1 && rc[i].right <= right + 1);
      const rcut = idx.find(i => rc[i].left < right - 1 && rc[i].right > right + 1),
        lcut = idx.find(i => rc[i].left < pinR - 1 && rc[i].right > pinR + 1);
      /* every column keeps its own width: the column the right edge cuts runs under the edge and the mark "N more columns" lies over it (only a column cut at the pinned name on the left hides whole) */
      const hide = whole.length ? [lcut].filter(i => i != null) : [];
      tb.__hide = hide.slice();
      if (hide.length)
        qsa(tb, ".o01tr:not(.grp)").forEach(row =>
          hide.forEach(i => {
            const c = row.children[i];
            if (c) c.classList.add("o01nt-xh");
          })
        );
      const rl = right;
      /* group labels: a group that starts in the hidden part goes with it; a label never runs into the hidden part */
      if (gr)
        [...gr.children].forEach(g => {
          if (g.classList.contains("bs0")) return;
          const r = g.getBoundingClientRect(),
            em = one(g, "em");
          if (r.left >= rl - 1) {
            if (r.left < right - 1) g.classList.add("o01nt-xg");
          } else if (em) {
            const a = em.getBoundingClientRect();
            if ((a.right > rl - 2 && a.left < rl) || (a.left < pinR - 1 && a.right > pinR))
              em.classList.add("o01nt-xg");
          }
        });
      const n = idx.filter(i => rc[i].right > rl + 1).length,
        first = idx.find(i => rc[i].right > rl + 1);
      bw.__next = first != null ? Math.round(rc[first].left - pinR) : null;
      rf.hidden = rl >= right;
      if (!rf.hidden)
        Object.assign(rf.style, {
          left: rl - H.left - SOFT + "px",
          width: SOFT + "px",
          right: "auto",
          top: R.top - H.top + "px",
          height: Math.max(0, bw.clientHeight) + "px"
        });
      mc.hidden = !n;
      if (!n) return;
      const gh = gr ? gr.getBoundingClientRect() : R;
      const mcn = one(mc, "[data-t-mcn]");
      if (mcn) mcn.textContent = n + (n > 1 ? " more columns" : " more column");
      mc.style.top = gh.top - H.top + Math.max(0, (gh.height - 22) / 2) + "px";
      mc.style.right = Math.max(4, H.right - right + 6) + "px";
      /* T4: the pill sits in free space of the group header row; a label it would touch yields in full */
      const m = mc.getBoundingClientRect();
      if (gr)
        qsa(gr, ".bc em").forEach(em => {
          if (em.classList.contains("o01nt-xg")) return;
          const a = em.getBoundingClientRect();
          if (a.width && a.left < m.right + 4 && a.right > m.left - 6) em.classList.add("o01nt-xg");
        });
    };
    O01TABLE.attach = function (bw) {
      if (!bw || bw.__edge) {
        if (bw) O01TABLE.edge?.(bw);
        return;
      }
      bw.__edge = true;
      const host = bw.parentElement;
      if (host && getComputedStyle(host).position === "static") host.style.position = "relative";
      const go = () => {
        if (bw.isConnected) O01TABLE.edge?.(bw);
      };
      bw.addEventListener("scroll", go, { passive: true });
      if (window.ResizeObserver) {
        let w0 = -1;
        new ResizeObserver(() => {
          const w = bw.clientWidth;
          if (w !== w0) {
            w0 = w;
            go();
          }
        }).observe(bw);
      }
      if (document.fonts && document.fonts.status !== "loaded") document.fonts.ready.then(go);
      setTimeout(go, 250);
      go();
    };
    /* the people of one search draw the same big table themselves: give it the same edge when it appears */
    let scan = 0;
    const look = () => {
      scan = 0;
      qsa(document, "#view .o01bw").forEach(bw => {
        if (!bw.__edge && one(bw, ".o01tb.big")) O01TABLE.attach?.(bw);
      });
    };
    new MutationObserver(() => {
      if (!scan) scan = requestAnimationFrame(look);
    }).observe(document.documentElement, { childList: true, subtree: true });
  })();
}
