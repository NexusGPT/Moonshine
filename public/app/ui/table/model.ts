/* The state of one big table and what can be done to it: find, filter, sort, group, pick columns, tick lines, keep views, make a
   file. table.tsx draws it; each call changes the state, keeps it for the person and asks the page to draw again. */
import { AppStore } from "../store.ts";
import {
  OPS,
  compare,
  has,
  low,
  optionsOf,
  test,
  valuesOf,
  type TCell,
  type TFilter,
  type TSaved,
  type TSort,
  type TStored,
  type TView,
  type Values
} from "./rules.ts";

export type Id = string | number;
export type Col<R> = Values<R> & {
  /** the category it stands under in the menu of columns */
  g: string;
  w: number;
  /** a filter of its own beside the search */
  quick?: boolean;
  /** the lines can be grouped by it */
  group?: boolean;
  /** whether a line has something to show in it: the column stands once a line read has, or once it sorts or filters */
  full?(r: R): boolean;
  /** takes the room of the columns left out */
  grow?: boolean;
  /** the words of its two sort orders, the high end first */
  dir?: [string, string];
};
/** what a remote table is asked */
export type Question = { q: string; f: TFilter[]; sort: TSort[]; view: string };
/** the lines come from the server, a page at a time: it finds, filters, sorts and counts */
export type Remote<R> = {
  /** the lines read so far, in the order of the answer */
  rows(): R[];
  /** how many lines match; null before the first answer */
  found(): number | null;
  all(): number;
  /** null while the server has not said it */
  viewCount(id: string): number | null;
  /** why the last question has no answer; "" when it has one */
  failed(): string;
  ask(s: Question): void;
  more(): void;
  /** the values of a column among the lines found, the most frequent first; null when a newer question replaced this one */
  values(col: string, word: string, s: Question): Promise<{ v: string; n: number }[] | null>;
  /** a line read before, whatever the question was */
  line(id: Id): R | undefined;
  /** every line that matches, for a file */
  every(): Promise<R[]>;
  /** the columns it can filter by and sort by */
  filter: string[];
  sort: string[];
  /** sorted lines can stand in parts that are sorted apart; null when they do not */
  parts(): { of(r: R): string; size(part: string): number } | null;
};
export type Spec<R> = {
  id: string;
  title: string;
  /** the start of the name of an exported file */
  file: string;
  noun: [one: string, many: string];
  /** what the empty search says it looks in */
  findIn?: string;
  cols(): Col<R>[];
  /** the first column: always shown, in its place while the others move sideways */
  name: { l: string; g: string; w: number; v(r: R): string; q?(r: R): string };
  rows(): R[];
  key(r: R): Id;
  tie?(a: R, b: R): number;
  /** when the first sort is by `col`, a higher number goes after the others */
  last?: { col: string; is(r: R): number };
  /** goes after the others in every sort */
  always?(r: R): boolean;
  /** counted, and shown only when a filter asks for it */
  hidden?(r: R, f: TFilter[]): boolean;
  views: [TSaved, ...TSaved[]];
  /** the column that can be changed in place and for every ticked line */
  edits?: string;
  edit?(ids: Id[], value: string, bulk: boolean): string | undefined;
  /** false, or a promise of false, stops the change */
  beforeEdit?(ids: Id[], value: string): boolean | Promise<boolean>;
  remove?(ids: Id[]): void;
  remote?: Remote<R>;
  open(id: Id): void;
  redraw(): void;
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const viewKey = (v: TView) => JSON.stringify([v.f || [], v.sort || [], v.group || null, [...(v.hide || [])].sort()]);
/** the lines drawn at first, and how many more come as the person scrolls */
export const BATCH = 60;

type State = {
  /** the words in the search */
  q: string;
  f: TFilter[];
  sort: TSort[];
  group: string | null;
  /** the groups that are folded */
  coll: Set<string>;
  hide: Set<string>;
  order: string[];
  wd: { [colId: string]: number };
  tick: Set<Id>;
  view: string;
  /** the menu that is open: "cols", "sort", "filter", "group", "export", "save", "edit" or "remove" */
  menu: string | null;
  /** the line the keys J and K are on */
  foc: Id | null;
  limit: number;
  saved: TSaved[];
};

export function tableModel<R>(spec: Spec<R>) {
  const S: State = {
    q: "",
    f: [],
    sort: [],
    group: null,
    coll: new Set(),
    hide: new Set(),
    order: [],
    wd: {},
    tick: new Set(),
    view: spec.views[0].id,
    menu: null,
    foc: null,
    limit: BATCH,
    saved: clone<TSaved[]>(spec.views)
  };

  const snap = (): TView => ({ f: clone(S.f), sort: clone(S.sort), group: S.group, hide: [...S.hide] });
  const viewOf = (id: string) => S.saved.find(v => v.id === id) ?? S.saved[0];
  function apply(v: TSaved) {
    S.view = v.id;
    S.f = clone(v.st.f || []);
    S.sort = clone(v.st.sort || []);
    S.group = v.st.group || null;
    S.hide = new Set(v.st.hide || []);
    S.coll = new Set();
    S.limit = BATCH;
  }
  apply(S.saved[0]);

  /* the filters, columns, widths and views of a table are kept in the database, one entry per table in "ui.table"; not in the sample */
  const kept = (): { [tableId: string]: TStored } | null =>
    AppStore && !AppStore.off ? AppStore.get("ui.table", {}, 1) : null;
  function persist() {
    const db = kept();
    if (!db) return;
    db[spec.id] = {
      ...snap(),
      order: [...S.order],
      wd: { ...S.wd },
      view: S.view,
      coll: [...S.coll],
      /* the people an older version took out by their place: kept as they were, read by nothing here */
      gone: db[spec.id]?.gone ?? [],
      mine: clone(S.saved.filter(v => v.mine))
    };
    AppStore.save("ui.table");
  }
  function restore() {
    const r = kept()?.[spec.id];
    if (!r) return;
    S.saved = [...clone<TSaved[]>(spec.views), ...clone(r.mine || [])];
    apply(viewOf(r.view));
    S.f = clone(r.f || []);
    S.sort = clone(r.sort || []);
    S.group = r.group || null;
    S.hide = new Set(r.hide || []);
    S.order = [...(r.order || [])];
    S.wd = { ...(r.wd || {}) };
    S.coll = new Set(r.coll || []);
  }
  restore();

  const { remote } = spec;
  let asked = "";
  /** asks the server when the question changed, or again when what it goes by did */
  function ask(again = false) {
    if (!remote) return;
    const now: Question = { q: S.q, f: S.f, sort: S.sort, view: S.view },
      key = JSON.stringify(now);
    if (key === asked && !again) return;
    asked = key;
    remote.ask(clone(now));
  }

  /** keeps what changed and draws the page again */
  const done = () => {
    persist();
    ask();
    spec.redraw();
  };
  const change = (what: () => void) => {
    what();
    S.limit = BATCH;
    done();
  };

  /** the columns in the person's order; a column moves inside its category only */
  function cols(): Col<R>[] {
    const all = spec.cols(),
      place = (c: Col<R>) => {
        const i = S.order.indexOf(c.id);
        return i < 0 ? 1000 + all.indexOf(c) : i;
      };
    return [...new Set(all.map(c => c.g))].flatMap(g => all.filter(c => c.g === g).sort((a, b) => place(a) - place(b)));
  }
  const nameCol: Values<R> = { id: "name", l: spec.name.l, t: "text", v: r => spec.name.v(r) };
  const colOf = (C: Values<R>[], id: string) => (id === "name" ? nameCol : C.find(c => c.id === id));

  function lines(C: Col<R>[], all: R[], view: Pick<TView, "f" | "sort"> = S, q = S.q) {
    const filters = view.f.flatMap(f => {
        const c = colOf(C, f.c);
        return c ? [{ c, f }] : [];
      }),
      sorts = view.sort.flatMap(s => {
        const c = colOf(C, s.k);
        return c ? [{ c, d: s.d }] : [];
      }),
      words = C.filter(c => c.t && c.t !== "num"),
      last = spec.last && view.sort[0]?.k === spec.last.col ? spec.last : null;
    return all
      .filter(
        r =>
          filters.every(({ c, f }) => test(c, f, r)) &&
          (!q || has((spec.name.q ?? spec.name.v)(r), q) || words.some(c => has(c.v(r), q))) &&
          !spec.hidden?.(r, view.f)
      )
      .sort((a, b) => {
        const end =
          Number(spec.always?.(a) ?? 0) - Number(spec.always?.(b) ?? 0) || (last ? last.is(a) - last.is(b) : 0);
        if (end) return end;
        for (const { c, d } of sorts) {
          const x = compare(c, a, b);
          if (x) return x * d;
        }
        return spec.tie?.(a, b) ?? 0;
      });
  }

  /** the columns a line had something in: once drawn, a column stays, whatever is searched next */
  const had = new Set<string>();
  const ROOM = 200;

  /** what is on screen now: worked out once per drawing */
  function look() {
    const C = cols(),
      all = remote ? remote.rows() : spec.rows(),
      rows = remote ? all : lines(C, all),
      part = remote?.parts() ?? null,
      bare = new Set<string>(),
      groupCol: Col<R> | undefined = part
        ? { id: "part", l: "", g: "", w: 0, v: part.of }
        : S.group
          ? C.find(c => c.id === S.group)
          : undefined,
      groups = new Map<string, R[]>();
    if (groupCol) {
      const order = part ? [] : optionsOf(groupCol, all),
        place = (k: string) => (order.includes(k) ? order.indexOf(k) : 999);
      const by = new Map<string, R[]>();
      for (const r of rows) {
        const k = String(groupCol.v(r));
        const rs = by.get(k);
        if (rs) rs.push(r);
        else by.set(k, [r]);
      }
      for (const k of [...by.keys()].sort((a, b) => place(a) - place(b))) groups.set(k, by.get(k) ?? []);
    }
    for (const c of C) {
      if (!c.full || had.has(c.id)) continue;
      if (all.some(c.full)) had.add(c.id);
      else if (all.length && !S.f.some(f => f.c === c.id) && !S.sort.some(s => s.k === c.id)) bare.add(c.id);
    }
    const mine = C.filter(c => !S.hide.has(c.id)),
      room = Math.min(
        ROOM,
        mine.reduce((sum, c) => sum + (bare.has(c.id) ? c.w : 0), 0)
      );
    shown = groupCol ? [...groups].flatMap(([k, rs]) => (S.coll.has(k) ? [] : rs)) : rows;
    return {
      C,
      all,
      rows,
      /** how many lines match, and how many there are */
      found: remote ? (remote.found() ?? 0) : rows.length,
      total: remote ? remote.all() : all.length,
      wait: remote ? remote.found() === null : false,
      /** how many lines a group holds, those not read yet with them */
      sizeOf: (k: string) => part?.size(k) ?? groups.get(k)?.length ?? 0,
      groupCol,
      groups,
      shown,
      vis: mine.filter(c => !bare.has(c.id)).map(c => (c.grow ? { ...c, w: c.w + room } : c)),
      /** the columns left out while no line has anything in them */
      bare,
      rank: new Map(remote ? [] : [...all].sort(spec.tie ?? (() => 0)).map((r, i) => [spec.key(r), i + 1])),
      changed: viewKey(snap()) !== viewKey(viewOf(S.view).st)
    };
  }
  let shown: R[] = [];

  const countOf = (v: TSaved, C: Col<R>[], all: R[]) =>
    remote ? remote.viewCount(v.id) : lines(C, all, { f: v.st.f || [], sort: [] }, "").length;
  /** the rules a filter on a column can have; the server knows "is", and a number's two bounds */
  const opsOf = (t = "text") =>
    !remote ? OPS[t] : t === "num" ? OPS.num.filter(([op]) => op !== "eq") : [["in", "is"]];
  const quick = (id: string) => S.f.find(f => f.c === id && f.op === "in");

  function setFilter(i: number, patch: Partial<TFilter>) {
    const f = { ...S.f[i], ...patch },
      c = colOf(spec.cols(), f.c);
    if (patch.c && c) {
      f.op = opsOf(c.t)[0][0];
      f.v = f.op === "in" ? [] : "";
    }
    if ((f.op === "in" || f.op === "out") && !Array.isArray(f.v)) f.v = [f.v];
    change(() => S.f.splice(i, 1, f));
  }

  /** what the words typed could also mean: a value of a column, or the word in one column */
  function suggest(C: Col<R>[], all: R[]) {
    if (!S.q || remote) return [];
    const values = C.filter(c => c.t === "enum").flatMap(c =>
        optionsOf(c, all)
          .filter(o => low(o).includes(low(S.q)))
          .map(o => ({ c: c.id, l: c.l, op: "in", v: o, n: all.filter(r => valuesOf(c, r).includes(o)).length }))
      ),
      words = [nameCol, ...C.filter(c => c.t === "text" || c.t === "list")]
        .map(c => ({ c: c.id, l: c.l, op: "has", v: S.q, n: all.filter(r => has(c.v(r), S.q)).length }))
        .filter(s => s.n);
    return [...values, ...words].slice(0, 6);
  }

  /** the change of the editable column, once the page has agreed to it */
  async function edit(ids: Id[], value: string, bulk: boolean, keepTicks = false) {
    S.menu = null;
    const yes = spec.beforeEdit?.(ids, value) ?? true;
    /* the page answers at once unless it asks the person something: then the menu closes under the question */
    if (yes instanceof Promise) spec.redraw();
    if (!(yes instanceof Promise ? await yes.catch(() => false) : yes)) return null;
    const said = spec.edit?.(ids, value, bulk);
    if (bulk && !keepTicks) S.tick = new Set();
    done();
    return (
      said || (bulk ? `${ids.length} ${spec.noun[ids.length === 1 ? 0 : 1]} moved to ${value}` : `Moved to ${value}`)
    );
  }

  /** how many sorts can follow each other */
  const most = remote ? 1 : 3;
  const lineOf = (r: R, vis: Col<R>[]): TCell[] => [spec.name.v(r), ...vis.map(c => c.v(r))];
  /** the lines and columns of a file: those of the view, or the ticked ones */
  async function sheet(which: "view" | "ticked") {
    const { all, rows, vis } = look(),
      ticked = () =>
        remote ? [...S.tick].flatMap(id => remote.line(id) ?? []) : all.filter(r => S.tick.has(spec.key(r))),
      rs = which === "ticked" ? ticked() : remote ? await remote.every() : rows;
    return { head: [spec.name.l, ...vis.map(c => c.l)], lines: rs.map(r => lineOf(r, vis)) };
  }

  /** "1 person", "1,204 people" */
  const many = (n: number) => `${n.toLocaleString("en-GB")} ${spec.noun[n === 1 ? 0 : 1]}`;
  return {
    spec,
    many,
    state: S,
    look,
    countOf,
    quick,
    suggest,
    setFilter,
    edit,
    sheet,
    persist,
    restore,
    ask,
    opsOf,
    /** the columns a filter or a sort can go by */
    filterable: (C: Col<R>[]) => C.filter(c => c.t && (!remote || remote.filter.includes(c.id))),
    sortable: (C: Col<R>[]) => C.filter(c => (remote ? remote.sort.includes(c.id) : c.t && c.t !== "list")),
    /** the values of a column a filter can pick, from the lines or from the server */
    async values(c: Col<R>, word = "") {
      if (remote) return remote.values(c.id, word, { q: S.q, f: S.f, sort: S.sort, view: S.view });
      const { all } = look();
      return optionsOf(c, all)
        .filter(o => low(o).includes(low(word)))
        .map(o => ({ v: o, n: all.filter(r => valuesOf(c, r).includes(o)).length }));
    },
    find: (q: string) => change(() => (S.q = q)),
    pick: (id: string, values: string[]) =>
      change(() => {
        S.f = S.f.filter(f => !(f.c === id && f.op === "in"));
        if (values.length) S.f.push({ c: id, op: "in", v: values });
      }),
    addFilter(id?: string) {
      const c = colOf(spec.cols(), id ?? spec.edits ?? remote?.filter[0] ?? "name");
      if (!c) return;
      S.f.push({ c: c.id, op: "", v: "" });
      setFilter(S.f.length - 1, { c: c.id });
    },
    take: (s: { c: string; op: string; v: string }) =>
      change(() => {
        S.f.push({ c: s.c, op: s.op, v: s.op === "in" ? [s.v] : s.v });
        S.q = "";
      }),
    dropFilter: (i: number) => change(() => S.f.splice(i, 1)),
    clear: () =>
      change(() => {
        S.q = "";
        S.f = [];
      }),
    sort: (sort: TSort[]) => change(() => (S.sort = sort.slice(0, most))),
    most,
    /** the header of a column: high numbers first, then the other way round */
    sortBy(id: string, more: boolean) {
      const c = colOf(spec.cols(), id),
        i = S.sort.findIndex(s => s.k === id),
        next = { k: id, d: i < 0 ? (c?.t === "num" ? -1 : 1) : -S.sort[i].d };
      change(() => {
        if (!more) S.sort = [S.sort.length === 1 || i < 0 ? next : { k: id, d: c?.t === "num" ? -1 : 1 }];
        else if (i >= 0) S.sort.splice(i, 1, next);
        else if (S.sort.length < most) S.sort.push(next);
      });
    },
    group: (id: string | null) =>
      change(() => {
        S.group = id;
        S.coll = new Set();
      }),
    fold: (k: string) =>
      change(() => {
        if (!S.coll.delete(k)) S.coll.add(k);
      }),
    foldAll: (all: boolean) => change(() => (S.coll = new Set(all ? look().groups.keys() : []))),
    show: (id: string, on: boolean) =>
      change(() => {
        if (on) S.hide.delete(id);
        else S.hide.add(id);
      }),
    showAll: () => change(() => (S.hide = new Set())),
    /** a column goes to the place of another one of its category */
    move(id: string, to: string) {
      const C = cols(),
        a = C.find(c => c.id === id),
        b = C.find(c => c.id === to);
      if (!a || !b || a === b || a.g !== b.g) return;
      const ids = C.map(c => c.id),
        at = ids.indexOf(to);
      ids.splice(ids.indexOf(id), 1);
      ids.splice(at, 0, id);
      S.order = ids;
      done();
    },
    resize(widths: { [colId: string]: number }) {
      Object.assign(S.wd, widths);
      done();
    },
    resetColumns() {
      S.wd = {};
      S.order = [];
      done();
    },
    tick(ids: Id[], on: boolean) {
      for (const id of ids)
        if (on) S.tick.add(id);
        else S.tick.delete(id);
      spec.redraw();
    },
    tickShown() {
      S.tick = new Set(look().rows.map(spec.key));
      spec.redraw();
    },
    untick() {
      S.tick = new Set();
      spec.redraw();
    },
    remove() {
      const n = S.tick.size;
      spec.remove?.([...S.tick]);
      S.tick = new Set();
      S.menu = null;
      done();
      return n;
    },
    view: (id: string) => change(() => apply(viewOf(id))),
    saveView(name: string) {
      let k = S.saved.length + 1;
      while (S.saved.some(v => v.id === `v${k}`)) k++;
      S.saved.push({ id: `v${k}`, name, ic: "bookmark", mine: true, st: snap() });
      S.view = `v${k}`;
      S.menu = null;
      done();
    },
    deleteView: (id: string) =>
      change(() => {
        S.saved = S.saved.filter(v => v.id !== id || !v.mine);
        apply(S.saved[0]);
      }),
    menu(id: string | null) {
      if (S.menu === id) return;
      S.menu = id;
      spec.redraw();
    },
    more() {
      if (S.limit >= shown.length) return remote?.more();
      S.limit += BATCH;
      spec.redraw();
    },
    /** back to the first view (and, outside the sample, to what the person left), with these changes */
    set(p: Partial<Pick<State, "q" | "f" | "sort" | "group" | "coll" | "tick" | "menu" | "saved" | "view">> = {}) {
      S.saved = [...clone<TSaved[]>(spec.views), ...(p.saved ?? [])];
      apply(viewOf(p.view ?? spec.views[0].id));
      S.q = "";
      S.tick = new Set();
      S.menu = null;
      S.foc = null;
      S.wd = {};
      S.order = [];
      const { saved: _saved, view: _view, ...rest } = p;
      Object.assign(S, rest);
      if (p.saved?.length) S.view = p.saved[p.saved.length - 1].id;
      if (!Object.keys(p).length) restore();
      ask();
    },
    /** the keys of the table; true when the key was one of them */
    key(k: string, e: Pick<KeyboardEvent, "preventDefault">): boolean {
      const ids = shown.map(spec.key),
        i = S.foc == null ? -1 : ids.indexOf(S.foc),
        to = { j: i + 1, ArrowDown: i + 1, k: i - 1, ArrowUp: i - 1 }[k];
      if (to != null) {
        e.preventDefault();
        if (!ids.length) return true;
        const at = Math.min(ids.length - 1, Math.max(0, to));
        S.foc = ids[at];
        S.limit = Math.max(S.limit, at + 10);
        spec.redraw();
        return true;
      }
      if (k === "x" && S.foc != null) {
        if (!S.tick.delete(S.foc)) S.tick.add(S.foc);
        spec.redraw();
        return true;
      }
      if (k === "Enter" && S.foc != null) {
        spec.open(S.foc);
        return true;
      }
      const menu = { f: "filter", e: "export" }[k];
      if (!menu) return false;
      e.preventDefault();
      S.menu = menu;
      spec.redraw();
      return true;
    },
    /** Escape: first the open menu, then the ticks, then the line in focus */
    esc(): boolean {
      if (S.menu) S.menu = null;
      else if (S.tick.size) S.tick = new Set();
      else if (S.foc != null) S.foc = null;
      else return false;
      spec.redraw();
      return true;
    }
  };
}
export type Model<R> = ReturnType<typeof tableModel<R>>;
