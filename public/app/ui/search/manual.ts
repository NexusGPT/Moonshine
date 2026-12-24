/* Select manually: every field of the search, one by one. The list under a field's search box is worked out here, so a click and the keyboard
   walk the same lines; each change is kept with the need's fields at once. */
import type { ListValue } from "../../../../src/screen-types-search.ts";
import type { App, Needs, SearchField } from "../../../../src/screen-types.ts";
import { AppStore } from "../store.ts";
import { APPSERVICE } from "../words.ts";
import { groupsOf, nrm, rank } from "./lists.ts";
import { M, SR, data, fmt } from "./state.ts";

/** the search box of the field that is open: what is typed, the group that is open and the line the keyboard is on */
export const T: { q: string; open: boolean; i: number; grp: string | null } = { q: "", open: false, i: 0, grp: null };
export const resetList = (q = "", open = false) => Object.assign(T, { q, open, i: 0, grp: null });

export const fieldOf = (X: Needs) => X.groups.find(x => x.id === M.grp) || X.groups[0];
export const nOf = (g: SearchField) => g.inc.length + g.exc.length;
/** SAMPLE: how many people match, fewer with each value left out */
export const manualCount = (X: Needs) =>
  Math.round(
    X.groups.reduce((n, g) => {
      g.base ??= g.inc.length;
      g.bexc ??= g.exc.length;
      return n * 1.07 ** Math.max(0, g.inc.length - g.base) * 0.94 ** Math.max(0, g.exc.length - g.bexc);
    }, 2140)
  );

export const change = (K: App, act: (g: SearchField) => void) => {
  const X = data(K);
  act(fieldOf(X));
  X.save("groups");
  K.redraw();
};
const without = (L: string[], v: string) => L.filter(x => x !== v);
export const add = (K: App, v: string) =>
  change(K, g => {
    g.sug = (g.sug || []).filter(x => x !== v);
    g.inc.push(v);
  });
export const drop = (K: App, v: string, side: "inc" | "exc") =>
  change(K, g => {
    g[side] = without(g[side], v);
  });
export const pin = (K: App, v: string) =>
  change(K, g => {
    const pins = g.pin || [];
    g.pin = pins.includes(v) ? without(pins, v) : [...pins, v];
  });
/** a value of a list of options: one of them, or several */
export const toggle = (K: App, v: string) =>
  change(K, g => {
    g.inc = g.inc.includes(v) ? without(g.inc, v) : g.one ? [v] : [...g.inc, v];
  });
export function openField(K: App, id: string) {
  M.grp = id;
  resetList();
  K.redraw();
}

/** the fields that hold a value, kept as a preset of the person */
export function keepPreset(K: App) {
  const X = data(K),
    r = SR(),
    groups = X.groups
      .filter(nOf)
      .map(x => ({ id: x.id, inc: [...x.inc], exc: [...x.exc], range: x.range || null, expr: x.expr || null }));
  r.presets = [...(r.presets || []), { at: new Date().toISOString(), need: X.openPlace(), groups }];
  AppStore.save("ui.search");
  K.toast(`Kept as preset ${r.presets.length}, with ${groups.length} fields`);
}

/* ---- the list under the search box of a field ---- */
export type Line = {
  v: string;
  /** a group of values, with how many it holds and how many are chosen */
  group?: { of: number; chosen: number };
  /** what kind of place it is, and the path it stands under */
  kind?: string;
  sub?: string;
  /** a typed value that is in no list */
  typed?: string;
};
export type Lines = { head?: string; n?: number; lines: Line[] }[];
const CAP = 60;
const parentOf = (x: ListValue) => (x.path?.includes(" > ") ? x.path.split(" > ").slice(0, -1).join(" > ") : undefined);
const lineOf = (x: ListValue): Line => ({ v: x.v, kind: x.k === "Country" ? undefined : x.k, sub: parentOf(x) });

export function linesOf(g: SearchField): { parts: Lines; none?: boolean; foot: string } {
  const q = T.q.trim(),
    nq = nrm(q),
    list = g.list || [],
    chosen = (v: string) => g.inc.includes(v) || g.exc.includes(v);
  if (g.live) {
    const sample = [...new Set([...(g.sug || []), ...g.inc])].filter(v => !nq || nrm(v).includes(nq)),
      typed = q && !sample.some(v => nrm(v) === nq);
    return {
      parts: [
        ...(typed
          ? [{ lines: [{ v: q, typed: `Add “${q}”`, sub: `${APPSERVICE.searchCap} matches it as you type` }] }]
          : []),
        ...(sample.length ? [{ head: "Sample suggestions", n: sample.length, lines: sample.map(v => ({ v })) }] : [])
      ],
      foot: `Sample. ${APPSERVICE.searchCap} suggests live`
    };
  }
  const groups = groupsOf(list),
    of = (name: string) => list.filter(x => x.g === name),
    used = (name: string) => of(name).filter(x => chosen(x.v)).length;
  if (!q && groups.length > 1 && !T.grp)
    return {
      parts: [
        {
          lines: groups
            .map(v => ({ v, group: { of: of(v).length, chosen: used(v) } }))
            .sort((a, b) => Number(b.group.chosen > 0) - Number(a.group.chosen > 0))
        }
      ],
      foot: `${fmt(list.length)} values, ${groups.length} groups`
    };
  const all = q
      ? list
          .map(x => ({ x, r: rank(x, nq) }))
          .filter(a => a.r >= 0)
          .sort((a, b) => a.r - b.r)
          .map(a => a.x)
      : list.filter(x => !T.grp || x.g === T.grp),
    shown = all.slice(0, CAP);
  if (!all.length)
    return {
      none: true,
      parts:
        g.id === "loc"
          ? [
              {
                lines: [
                  { v: q, typed: `Find “${q}” in ${APPSERVICE.search}`, sub: "Cities are found live as you type" }
                ]
              }
            ]
          : [],
      foot: `0 of ${fmt(list.length)} match`
    };
  return {
    parts:
      q && groups.length > 1
        ? groupsOf(shown).map(name => {
            const lines = shown.filter(x => x.g === name).map(lineOf);
            return { head: name, n: lines.length, lines };
          })
        : [{ lines: shown.map(lineOf) }],
    foot:
      all.length > CAP
        ? `${CAP} of ${fmt(all.length)} shown. Type more to narrow.`
        : q
          ? `${fmt(all.length)} of ${fmt(list.length)} match`
          : `${fmt(all.length)} values`
  };
}

/** a line is taken: a group opens, a value is added or taken away; `out` leaves the value out of the search */
export function takeLine(K: App, line: Line | undefined, out: boolean) {
  if (!line) return;
  if (line.group) {
    Object.assign(T, { grp: line.v, i: 0 });
    return K.redraw();
  }
  if (T.q.trim()) resetList();
  change(K, g => {
    const [to, from] = out ? (["exc", "inc"] as const) : (["inc", "exc"] as const);
    g[from] = without(g[from], line.v);
    g[to] = g[to].includes(line.v) ? without(g[to], line.v) : [...g[to], line.v];
  });
}

/** the keys of the search box: true when the key was used */
export function listKey(K: App, key: string, shift: boolean) {
  const lines = linesOf(fieldOf(data(K))).parts.flatMap(p => p.lines),
    n = lines.length;
  if (key === "ArrowDown" || key === "ArrowUp") {
    if (T.open && n) T.i = (T.i + (key === "ArrowDown" ? 1 : n - 1)) % n;
    T.open = true;
  } else if (key === "Enter") {
    if (T.open) {
      takeLine(K, lines[T.i], shift);
      return true;
    }
    T.open = true;
  } else if (key === "Escape" && T.open) T.open = false;
  else if (key === "Backspace" && !T.q && T.grp) Object.assign(T, { grp: null, i: 0 });
  else return false;
  K.redraw();
  return true;
}

/** the words a phrase holds that the people search skips, with the phrase as it is searched */
export function skipped(g: SearchField) {
  const stop = g.stop || [];
  for (const phrase of (g.expr || "").match(/"[^"]+"/g) || []) {
    const words = phrase.slice(1, -1).split(/\s+/),
      gone = words.filter(w => stop.includes(w.toLowerCase()));
    if (gone.length) return { phrase, gone, left: `"${words.filter(w => !gone.includes(w)).join(" ")}"` };
  }
  return null;
}
