/* What a person does to a piece of the sentence: another value, another field, left out, the mark removed; each says what it did on one line
   with its Undo. The one small menu of the box is worked out here, so the mouse and the keyboard walk the same rows. */
import type { Needs, SearchField } from "../../../../src/screen-types.ts";
import { alts, article, finds, nrm, rank } from "./lists.ts";
import { F21, SN, YW, fld, nw, piecesOf, wordOf } from "./marks.ts";
import { setSentence } from "./service.ts";
import { B, EX, M, OV } from "./state.ts";

export type Row = {
  act: string;
  icon: string;
  label: string;
  /** the part of the label that was typed */
  typed?: string;
  tag?: string;
  /** opens a further menu */
  more?: boolean;
  k?: string;
  v?: string;
};
export type Menu = {
  icon: string;
  name: string;
  fam: string;
  unsure?: boolean;
  /** the words in its search field, when it has one */
  find?: string;
  question?: string;
  rows: Row[];
  /** the rows that act on the piece itself, under a line */
  acts: Row[];
  foot?: string;
};

const LEAVE: Row = { act: "out", icon: "ban", label: "Leave out" },
  CHANGE: Row = { act: "change", icon: "replace", label: "Change the field", more: true },
  UNMARK: Row = { act: "rm", icon: "eraser", label: "Remove the mark" };
const none: Partial<SearchField> = {};

function addMenu(q: string): Menu {
  const read = new Set(piecesOf(M.q).map(p => p.key)),
    left = F21.filter(id => !read.has(id)),
    nq = nrm(q.trim()),
    hit = left
      .map((id, i) => ({ id, i, r: nq ? rank({ v: SN[id] }, nq) : 0 }))
      .filter(x => x.r >= 0)
      .sort((a, b) => a.r - b.r || a.i - b.i);
  return {
    icon: "plus",
    name: "Add a field",
    fam: "other",
    find: "Search the fields",
    rows: hit
      .slice(0, 4)
      .map(({ id }) => ({ act: "field", icon: fld(id).ic, label: SN[id], typed: q, k: id, more: true })),
    acts: [],
    foot: `${Math.min(4, hit.length)} of ${left.length} fields not said yet`
  };
}

function findMenu(X: Needs, k: string, q: string): Menu {
  const f = fld(k),
    g = X.groups.find(y => y.id === k) || none,
    r = finds(X, k, q),
    typed = q.trim(),
    rows: Row[] = r.rows.map(v => ({ act: "add", icon: f.ic, label: v, typed: q, k, v }));
  if (typed && !r.rows.some(v => nw(v) === nw(typed)) && (g.live || !r.rows.length))
    rows.push({ act: "add", icon: "plus", label: `Add “${typed}”`, k, v: typed });
  return {
    icon: f.ic,
    name: `Add ${article(f.name)} ${f.name.toLowerCase()}`,
    fam: f.fam,
    find: `Search ${f.name.toLowerCase()}`,
    rows,
    acts: [],
    foot: r.of
      ? `${r.rows.length} of ${r.n} ${typed ? `matches in ${r.of} ` : ""}${(g.l || f.name).toLowerCase()}`
      : "Type a value, then Enter"
  };
}

function rowsOf(X: Needs): Menu | null {
  const mo = B.menu;
  if (!mo) return null;
  const q = mo.q || "";
  if (mo.view === "add") return addMenu(q);
  const x = mo.a == null ? undefined : piecesOf(M.q).find(p => p.a === mo.a);
  if (mo.a != null && !x) return null;
  const k = (x ? x.key : mo.k) ?? "",
    f = fld(k),
    head = { icon: f.ic, name: f.name, fam: f.fam };
  if (mo.view === "find") return findMenu(X, k, q);
  if (mo.view === "change")
    return {
      ...head,
      question: "Change the field to",
      rows: ["skills", "key", "titles", "comp", "ind", "loc"]
        .filter(id => id !== k)
        .slice(0, 4)
        .map(id => ({ act: "setk", icon: fld(id).ic, label: SN[id], k: id })),
      acts: []
    };
  if (!x) return null;
  if (x.unsure === "years")
    return {
      ...head,
      unsure: true,
      question: `“${x.t}” of what?`,
      rows: Object.keys(YW).map(id => ({ act: "setk", icon: fld(id).ic, label: YW[id], k: id })),
      acts: [LEAVE, UNMARK]
    };
  if (x.unsure)
    return {
      ...head,
      unsure: true,
      question: `Is ${x.t} ${article(f.name)} ${f.name.toLowerCase()}?`,
      rows: [
        { act: "keep", icon: "check", label: "Keep" },
        { act: "rm2", icon: "x", label: "Not this", tag: "plain words" }
      ],
      acts: [CHANGE, LEAVE]
    };
  const g = X.groups.find(y => y.id === k) || none,
    typed = q.trim(),
    found = typed ? finds(X, k, typed).rows : [],
    rows: Row[] = typed
      ? found.map(v => ({ act: "alt", icon: f.ic, label: v, typed: q, v }))
      : alts(X, k, x.t).map(r => ({ act: "alt", icon: r.ic, label: r.v, tag: r.tag, v: r.v }));
  if (typed && g.live && !found.some(v => nw(v) === nw(typed)))
    rows.push({ act: "alt", icon: "plus", label: `Use “${typed}”`, v: typed });
  return {
    ...head,
    find:
      g.list?.length || g.live
        ? k === "loc"
          ? "Search another place"
          : `Search ${(g.l || f.name).toLowerCase()}`
        : undefined,
    rows,
    acts: [CHANGE, LEAVE, UNMARK]
  };
}

/** the open menu, or null; a menu whose piece is gone from the text closes */
export function menuOf(X: Needs): Menu | null {
  const m = rowsOf(X);
  if (!m) B.menu = null;
  B.mi = Math.min(B.mi, Math.max(0, m ? m.rows.length + m.acts.length - 1 : 0));
  return m;
}

const quiet = () => Object.assign(B, { menu: null, ring: null, ringK: null, done: null, undo: null, kf: -1 });
/** the text was typed in: what was said about the older one goes */
export function typed(v: string) {
  quiet();
  setSentence(v);
}
/** another sentence, with its own left-out pieces */
export function startFrom(v: string) {
  EX().clear();
  typed(v);
}

export function openPiece(a: number) {
  const kf = B.kf;
  quiet();
  Object.assign(B, { kf, mi: 0, menu: { a, view: "value", q: "", from: "piece" } });
}
export function openAdd() {
  const open = B.menu?.from === "add";
  quiet();
  if (!open) Object.assign(B, { mi: 0, menu: { view: "add", q: "", from: "add" } });
}
/** the menu closes and says that nothing changed */
export function closeMenu() {
  if (!B.menu) return;
  quiet();
  B.done = { t: "Closed: nothing changed", soft: 1 };
}
/** a word under the box: read, it rings its pieces in the text; not said, it searches that field */
export function pressWord(k: string) {
  const P = piecesOf(M.q).filter(p => p.key === k && !p.unsure && !p.excl),
    open = B.menu?.from === "mark" && B.menu.k === k;
  quiet();
  if (P.length)
    Object.assign(B, {
      ring: P.map(p => p.t.toLowerCase()),
      ringK: k,
      done: { t: `${wordOf(k)}: ${P.map(p => p.t).join(" and ")}, ringed in the text`, soft: 1, find: 1 }
    });
  else if (!open) Object.assign(B, { mi: 0, menu: { k, view: "find", q: "", from: "mark" } });
}

export function pick(X: Needs, i: number) {
  const m = menuOf(X),
    row = m && [...m.rows, ...m.acts][i],
    mo = B.menu;
  if (!row || !mo) return;
  if (row.act === "change") return void Object.assign(B, { mi: 0, menu: { ...mo, view: "change" } });
  if (row.act === "field")
    return void Object.assign(B, { mi: 0, menu: { k: row.k, view: "find", q: "", from: mo.from } });
  const o = OV(),
    x = piecesOf(M.q).find(p => p.a === mo.a),
    was = { q: M.q, ov: JSON.stringify(o.ov), force: JSON.stringify(o.force), ex: [...EX()] },
    v = row.v ?? "",
    field = SN[row.k ?? ""] ?? "",
    set = (t: string, ch: { k?: string; keep?: boolean; rm?: boolean }) => {
      o.ov[t.toLowerCase()] = { ...o.ov[t.toLowerCase()], ...ch };
    },
    after = (text: string, t: string, ring?: string) => {
      quiet();
      setSentence(text);
      Object.assign(B, { undo: was, done: { t }, ring: ring ? [ring.toLowerCase()] : null });
    };
  if (row.act === "add") {
    const cur = M.q.replace(/[\s,.;]+$/, "");
    o.force = o.force.filter(f => nw(f.t) !== nw(v)).concat({ t: v, k: row.k ?? "" });
    return after(cur ? `${cur}, ${v}` : v, `${field}: ${v} is added to the text`, v);
  }
  if (!x) return void quiet();
  switch (row.act) {
    case "alt":
      o.force = o.force.filter(f => nw(f.t) !== nw(x.t) && nw(f.t) !== nw(v)).concat({ t: v, k: x.key });
      return after(M.q.slice(0, x.a) + v + M.q.slice(x.b), `${x.t} is now ${v}`, v);
    case "setk":
      set(x.t, { k: row.k, keep: true });
      return after(
        M.q,
        x.unsure === "years"
          ? `${x.t} is now read as ${YW[row.k ?? ""].toLowerCase()}`
          : `${x.t} is now read as ${article(field)} ${field.toLowerCase()}`,
        x.t
      );
    case "out":
      EX().add(x.t.toLowerCase());
      return after(M.q, `People ${x.key === "loc" || x.key === "ind" ? "in" : "with"} ${x.t} are left out`, x.t);
    case "rm":
      set(x.t, { rm: true });
      return after(M.q, `The mark on ${x.t} is removed: the word stays in the text`);
    case "rm2":
      set(x.t, { rm: true });
      return after(M.q, `${x.t} is now plain words`);
    case "keep": {
      const name = SN[x.key] || "keyword";
      set(x.t, { keep: true });
      return after(M.q, `${x.t} is kept as ${article(name)} ${name.toLowerCase()}`, x.t);
    }
  }
}

export function undo() {
  const u = B.undo,
    o = OV();
  if (!u) return;
  o.ov = JSON.parse(u.ov);
  o.force = JSON.parse(u.force);
  quiet();
  setSentence(u.q);
  M.ex = new Set(u.ex || []);
}

/** The keys of the box. In the menu: up and down walk its rows, Enter picks, Escape closes. In the text: Tab goes to the pieces, left and
    right move between them, Enter opens the menu of one, Escape goes back to the text. True when the key was used. */
export function boxKey(X: Needs, e: { key: string; mod: boolean; shift: boolean; inText: boolean }) {
  const m = menuOf(X),
    down = e.key === "ArrowDown";
  if (m) {
    const n = m.rows.length + m.acts.length;
    if (down || e.key === "ArrowUp") {
      if (n) B.mi = (B.mi + (down ? 1 : n - 1)) % n;
      return true;
    }
    if (e.key === "Enter" && !e.mod) {
      pick(X, B.mi);
      return true;
    }
    if (e.key !== "Escape") return false;
    closeMenu();
    return true;
  }
  if (!e.inText) return false;
  const P = piecesOf(M.q);
  if (B.kf < 0) {
    if (!P.length || e.key !== "Tab" || e.shift || e.mod) return false;
    B.kf = 0;
    B.done = null;
    return true;
  }
  if (e.key === "ArrowRight" || e.key === "ArrowLeft")
    B.kf = Math.max(0, Math.min(P.length - 1, B.kf + (e.key === "ArrowRight" ? 1 : -1)));
  else if (e.key === "Enter" && !e.mod && P[B.kf]) openPiece(P[B.kf].a);
  else {
    B.kf = -1;
    return e.key === "Escape";
  }
  return true;
}
