/* The big table (table/model.ts) of the people of the open search. One model serves every search: the columns, their widths and
   what is hidden stay as the person set them; the filters, the sort and the ticks go when another search opens. */
import type { App, Person, SearchRec } from "../../../../src/screen-types.ts";
import { type Col, type Model, tableModel } from "../table/model.ts";
import type { TSaved } from "../table/rules.ts";
import { MY, R, again, pid, pos, sc, str } from "./base.ts";
import { noContact } from "./crm.ts";
import { av, found, lastEdu, mail, otw, tel, words } from "./facts.ts";
import { inNeed } from "./need-add.ts";
import { best, matchOf } from "./own.ts";
import { nm, profOf } from "./person.ts";
import { isOut, mustRankOf, rowsOf } from "./rows.ts";

/** where a person stands: in the need or not yet, out of the list, or kept though the full record misses a word asked for */
export const NEED = "In the need",
  NEW = "New",
  OUT = "Out of the list",
  MISS = "Not matching";
const STAND = "stand";
/** the columns that start hidden: they are there to filter by */
const QUIET = [STAND, "city", "found"];

let on: { K: App; S: SearchRec } | null = null;
let T: Model<Person> | null = null;
const now = () => {
  if (!on) throw new Error("no search is open");
  return on;
};

export const education = (p: Person) => {
  const e = lastEdu(p);
  if (!e) return null;
  const what = [e.degree, e.field].filter(Boolean).join(", ");
  return { a: what || str(e.school), b: what ? str(e.school) : "" };
};
const contact = (p: Person) => [mail(p) ? "Email" : "", tel(p) ? "Phone" : ""].filter(Boolean);
const free = (p: Person) => [otw(p) ? "Open to work" : "", av(p) ? "Available" : ""].filter(Boolean);

function cols(): Col<Person>[] {
  const { K, S } = now(),
    ws = words(S),
    match: Col<Person> = {
      id: "match",
      l: "Match",
      g: "Fit",
      w: 200,
      t: "num",
      v: p => matchOf(S, p)?.r ?? null,
      dir: ["Last first", "Best first"]
    };
  const timed = S.people.some(p => free(p).length);
  const status: Col<Person> = {
    id: "status",
    l: "Availability",
    g: "Fit",
    w: 128,
    t: "enum",
    opts: ["Open to work", "Available"],
    quick: true,
    v: free
  };
  return [
    ...(best(K, S) ? [match] : []),
    ...(timed ? [status] : []),
    { id: "score", l: "Score", g: "Fit", w: 70, t: "num", v: p => sc(K, p) },
    {
      id: "role",
      l: "Current role",
      g: "Profile",
      w: 200,
      t: "text",
      v: p => [str(pos(p)[0]?.title || p.headline), str(pos(p)[0]?.company)].filter(Boolean).join(", ")
    },
    { id: "words", l: "Search words found", g: "Profile", w: 160, t: "list", v: p => found(p, ws) },
    { id: "lang", l: "Languages", g: "Profile", w: 108, t: "list", v: p => profOf(p).lg.map(l => l.name) },
    { id: "skills", l: "Skills", g: "Profile", w: 145, t: "list", v: p => profOf(p).sk },
    {
      id: "edu",
      l: "Education",
      g: "Profile",
      w: 160,
      t: "text",
      v: p => {
        const e = education(p);
        return e ? [e.a, e.b].filter(Boolean).join(", ") : "";
      }
    },
    { id: "city", l: "City", g: "Profile", w: 140, t: "text", v: p => K.city(p) },
    { id: "contact", l: "Contact", g: "Contact", w: 72, t: "enum", opts: ["Email", "Phone"], quick: true, v: contact },
    {
      id: STAND,
      l: "Standing",
      g: "In the need",
      w: 150,
      t: "enum",
      opts: [NEW, NEED, OUT, MISS],
      v: p => [inNeed(K, p) ? NEED : NEW, isOut(K, p) ? OUT : "", nm(p) ? MISS : ""].filter(Boolean)
    },
    { id: "found", l: "Found", g: "In the need", w: 150, t: "text", v: p => S.foundAt(p) }
  ];
}

const view = (id: string, name: string, hide: string[], stand?: string): TSaved => ({
  id,
  name,
  st: { f: stand ? [{ c: STAND, op: "in", v: [stand] }] : [], sort: [], group: null, hide }
});

/** the table of this search */
export function peopleTable(K: App, S: SearchRec) {
  on = { K, S };
  if (T) return T;
  const hide = [...new Set([...QUIET, ...(MY().hide || [])])];
  T = tableModel<Person>({
    id: "searches",
    title: "People of the search",
    file: "search",
    noun: ["person", "people"],
    findIn: "Find a person",
    cols,
    name: {
      l: "Person",
      g: "Person",
      w: 240,
      v: p => p.short || p.name || "Name not stated",
      q: p => `${p.name || ""} ${p.short || ""} ${now().K.city(p)}`
    },
    /* a run in progress shows the people it has read */
    rows: () => {
      const { K, S } = now(),
        ps = rowsOf(K, S);
      return isRunning() && R.run ? ps.slice(0, R.run.read) : ps;
    },
    key: p => pid(now().K, p),
    last: { col: "score", is: p => mustRankOf(now().K, p) },
    always: p => noContact(now().K, p) || nm(p),
    hidden: (p, f) => isOut(now().K, p) && !f.some(x => x.c === STAND && x.v.includes(OUT)),
    views: [
      view("all", "All", hide),
      view("new", "New", hide, NEW),
      view("need", NEED, hide, NEED),
      view("out", "Out", hide, OUT)
    ],
    open: id => {
      R.person = R.person === id ? null : Number(id);
      again(now().K);
    },
    redraw: () => again(now().K)
  });
  fresh();
  return T;
}
export const isRunning = () => !!R.run && R.run.s === R.sel;

/** another search opens: its people are not filtered by what was asked of the last one */
export function fresh() {
  if (!T) return;
  Object.assign(T.state, {
    q: "",
    f: [],
    sort: [],
    group: null,
    view: "all",
    tick: new Set(),
    menu: null,
    foc: null
  });
}
/** the people ticked, by their place */
export const ticked = () => [...(T?.state.tick ?? [])].map(Number);
export const untick = () => {
  if (T) T.state.tick = new Set();
};
/** the people in the order of the table, to walk from one to the next */
export const walk = () => (T && on ? T.look().shown.map(p => pid(now().K, p)) : []);
/** closes what is open over the table */
export const escTable = () => !!T && !!on && T.esc();
export const tableKey = (k: string, e: Pick<KeyboardEvent, "preventDefault">) => !!T && !!on && T.key(k, e);
