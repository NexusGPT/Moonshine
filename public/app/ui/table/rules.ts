/* What a big table of the app does to its lines: filter, sort, find, count. No drawing and no page here, so the React table
   (table.tsx) and the tables still drawn as text (screen-table.ts) follow the same rules. */

/** the value of a column for one line */
export type TCell = string | number | string[] | null | undefined;
export type TFilter = { c: string; op: string; v: string | string[] };
export type TSort = { k: string; d: number };
export type TView = { f: TFilter[]; sort: TSort[]; group: string | null; hide: string[] };
export type TSaved = { id: string; name: string; ic?: string; mine?: boolean; st: TView };
/** what the database keeps for one table */
export type TStored = {
  f: TFilter[];
  sort: TSort[];
  group: string | null;
  hide: string[];
  order: string[];
  wd: { [colId: string]: number };
  view: string;
  coll: string[];
  gone: (string | number)[];
  mine: TSaved[];
};
/** the part of a column the rules read */
export type Values<R> = { id: string; l: string; t?: string; u?: string; opts?: string[]; v: (r: R) => TCell };

export const OPS: { [type: string]: string[][] } = {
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
export const OPL = Object.fromEntries(Object.values(OPS).flat());

export const low = (v: unknown) => String(v == null ? "" : v).toLowerCase();
export const has = (v: TCell, q: string | string[]) =>
  Array.isArray(v) ? v.some(x => low(x).includes(low(q))) : low(v).includes(low(q));
const empty = (v: TCell) => (Array.isArray(v) ? !v.length : v == null || v === "");
/** the values of one line in a column, as the filters compare them */
export const valuesOf = <R>(c: Values<R>, r: R) => [c.v(r)].flat().map(String);

export function test<R>(c: Values<R>, f: TFilter, r: R) {
  const v = c.v(r),
    vs = [f.v].flat();
  /* a number held back (a score while the criteria are not confirmed: null) leaves a number filter off */
  if (v === null && (f.op === "gte" || f.op === "lte" || f.op === "eq")) return true;
  switch (f.op) {
    case "in":
      /* nothing is picked yet: the filter holds nobody back */
      return !vs.length || valuesOf(c, r).some(x => vs.includes(x));
    case "out":
      return !valuesOf(c, r).some(x => vs.includes(x));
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

/** the order of two lines in one column: a list of steps in its own order, numbers as numbers, the rest by letter */
export function compare<R>(c: Values<R>, a: R, b: R) {
  const u = c.v(a),
    v = c.v(b);
  if (c.opts && c.t === "enum") return c.opts.indexOf(String(u)) - c.opts.indexOf(String(v));
  if (typeof u === "number" && typeof v === "number") return u - v;
  return low(u) < low(v) ? -1 : low(u) > low(v) ? 1 : 0;
}

/** the values a column can be filtered by */
export const optionsOf = <R>(c: Values<R>, rows: R[]) =>
  c.opts ? [...c.opts] : [...new Set(rows.flatMap(r => valuesOf(c, r)))].filter(Boolean).sort();

/** a cell of a file; words that start like a formula get a quote before them, so that no spreadsheet runs them */
export const csvCell = (v: TCell | undefined) => {
  const said = Array.isArray(v) ? v.join("; ") : v,
    text = typeof said === "string" && /^[=+\-@\t\r]/.test(said) ? `'${said}` : String(said ?? "");
  return `"${text.replaceAll('"', '""')}"`;
};
export const csvOf = (lines: TCell[][]) => lines.map(cells => cells.map(csvCell).join(",")).join("\n");
