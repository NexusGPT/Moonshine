/* Find similar: up to five profiles to copy, what is taken from them, how deep and how many. The settings are kept by need in ui.search.sim,
   and as a draft among the need's searches until "Use this search" turns it into one. The cost is the server's own estimate, asked again for
   each change; an answer for older settings is dropped. */
import type { SimSeed } from "../../../../src/screen-types-search.ts";
import type { App, Needs, Search } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { O01X } from "../data.ts";
import { O01NEEDPPL } from "../screen-need.ts";
import { svcId } from "../searches/base.ts";
import { simFilter } from "../searches/similar-run.ts";
import { DRAFT } from "../shared.ts";
import { AppStore } from "../store.ts";
import { O01RUNMAX } from "../screen-search-read.ts";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { nrm } from "./lists.ts";
import { keyOf, nw } from "./marks.ts";
import { readText } from "./service.ts";
import { rangeLabel, rangeOf } from "./sentence.ts";
import { DR, SR, data, forNeed } from "./state.ts";
import type { SimCost, SimSet, SimSnap } from "./types.ts";

export const SPP: [string, string, string, string][] = [
  ["loc", "Location", "map-pin", "place"],
  ["lang", "Languages", "languages", "language"],
  ["key", "Keywords", "key-round", "keyword"],
  ["titles", "Job titles", "briefcase", "job title"],
  ["ind", "Industries", "factory", "industry"],
  ["years", "Years", "clock", "range of years"]
];
export const SP_DEPTH = 4,
  SP_MAX = 100,
  SP_STEP = 10,
  SP_SEEDS = 5;
export const SPU: {
  open: string | null;
  adding: string | null;
  pyr: boolean;
  find: string | null;
  pq: string;
  cost: { key: string | null; ans: SimCost | null };
  last: { [need: string]: SimSnap };
  over?: boolean;
  ct?: ReturnType<typeof setTimeout>;
} = { open: null, adding: null, pyr: false, find: null, pq: "", cost: { key: null, ans: null }, last: {} };
export const spKey = () => DR.for || "_";
export const spS = (K: App): SimSet => {
  const r = SR();
  if (!r.sim || typeof r.sim !== "object") r.sim = {};
  const k = spKey();
  let s = r.sim[k];
  if (!s || typeof s !== "object") s = r.sim[k] = { seeds: null, ed: {}, off: {}, depth: SP_DEPTH, max: SP_MAX };
  if (!s.ed || typeof s.ed !== "object") s.ed = {};
  if (!s.off || typeof s.off !== "object") s.off = {};
  if (!Number.isInteger(s.depth) || s.depth < 1 || s.depth > 10) s.depth = SP_DEPTH;
  if (!Number.isInteger(s.max) || s.max < 1) s.max = SP_MAX;
  if (!Array.isArray(s.seeds)) {
    const X = data(K),
      old = Array.isArray(r.pick) ? r.pick : null;
    s.seeds = (
      old ||
      (X.real
        ? []
        : spNeedPeople(K, X)
            .slice(0, 2)
            .map(p => p.id))
    )
      .slice(0, SP_SEEDS)
      .map(id => ({ t: "p", id }));
    s.dflt = true;
  }
  return Object.assign(s, { seeds: s.seeds });
};
const spDraft = (s: SimSet) => {
  const X = O01X,
    K = APP;
  if (!X || !Array.isArray(X.searches) || !s || !Array.isArray(s.seeds) || typeof X.save !== "function") return;
  const need = typeof X.openPlace === "function" ? X.openPlace() : null,
    i = X.searches.findIndex(x => x && x.draft === true && x.way === "similar" && x.need === need);
  const nameOf = (id: string | undefined) => K.P.find(p => String(p.id) === String(id))?.name || "";
  const seeds = s.seeds.map(z =>
    z.t === "p"
      ? { t: "p", id: z.id, name: nameOf(z.id) }
      : z.t === "li"
        ? { t: "li", url: z.url }
        : { t: z.t, name: z.name || "" }
  );
  if (!seeds.length) {
    if (i >= 0) {
      X.searches.splice(i, 1);
      X.save("searches");
    }
    return;
  }
  const d: Search =
    i >= 0
      ? X.searches[i]
      : { ...DRAFT, way: "similar", need, at: null, name: "Find similar (draft)", fields: {}, src: "", ic: "" };
  d.seeds = seeds;
  d.depth = s.depth;
  d.max = s.max;
  d.off = SPP.map(([k]) => k).filter(k => s.off[k]);
  if (K) {
    const v = spVals(K, s);
    Object.assign(d, { fields: Object.fromEntries(SPP.map(([k]) => [k, s.off[k] ? [] : v[k]])) });
  }
  d.edited = new Date().toISOString();
  if (i < 0) X.searches.push(d);
  X.save("searches");
};
const spSave = (s: SimSet | null | undefined) => {
  if (s) delete s.dflt;
  AppStore.save("ui.search");
  if (s && !s.dflt) spDraft(s);
};
export const spNeedPeople = (K: App, X: Needs) => {
  const n = forNeed(X) || X.open,
    P = n && O01NEEDPPL ? O01NEEDPPL.of(n).people : null,
    top = byScore(K, X);
  return P ? top.filter(p => P.includes(p)) : top;
};
export const spPerson = (K: App, id: string | undefined) => K.P.find(p => p && p.id === id) || null;
export const spHandle = (u: string | null | undefined) => {
  const m = String(u || "").match(/linkedin\.com\/in\/([^/?#\s]+)/i);
  return m ? m[1] : null;
};
const spFrom = (K: App, s: SimSet) => {
  const o: { [part: string]: string[] } = { loc: [], lang: [], key: [], titles: [], ind: [], years: [] },
    yrs: number[] = [],
    add = (k: string, v0: unknown) => {
      const v = String(v0 == null ? "" : v0).trim();
      if (v && !o[k].some(x => nw(x) === nw(v))) o[k].push(v);
    };
  s.seeds.forEach(z => {
    if (z.t === "p") {
      const p = spPerson(K, z.id);
      if (!p) return;
      const pl = String(p.location || "")
        .split(",")
        .map(x => x.trim())
        .filter(Boolean);
      if (pl.length) add("loc", pl[pl.length - 1]);
      for (const l of p.languages || []) add("lang", typeof l === "string" ? l : l?.name);
      for (const v of p.skills || []) add("key", v);
      (p.positions || []).forEach(x => {
        if (x) {
          add("titles", x.title);
          add("ind", x.industry);
        }
      });
      if (p.years_total != null && Number.isFinite(+p.years_total)) yrs.push(+p.years_total);
    } else if (z.t === "cv" && Array.isArray(z.f))
      z.f.forEach(x => {
        const k = {
          loc: "loc",
          lang: "lang",
          skills: "key",
          key: "key",
          titles: "titles",
          ind: "ind",
          years: "years"
        }[keyOf(x.type || x.field)];
        if (k === "years") yrs.push(...(String(x.text).match(/\d+/g) || []).map(Number).filter(v => v <= 60));
        else if (k) add(k, x.text);
      });
  });
  if (yrs.length) {
    const lo = Math.min(...yrs),
      hi = Math.max(...yrs);
    o.years = [lo === hi ? String(lo) : `${lo} to ${hi}`];
  }
  return o;
};
export const spVals = (K: App, s: SimSet) => {
  const b = spFrom(K, s);
  const o: { [part: string]: string[] } = {};
  SPP.forEach(([k]) => {
    const e = s.ed[k] || {},
      rm = new Set((e.rm || []).map(nw)),
      v = b[k].filter(x => !rm.has(nw(x)));
    (e.add || []).forEach(x => {
      if (!v.some(y => nw(y) === nw(x))) v.push(x);
    });
    o[k] = k === "years" ? v.slice(-1) : v;
  });
  return o;
};
export const spWhy = (s: SimSet) =>
  !s.seeds.length
    ? "No profile to copy yet"
    : s.seeds.every(z => z.t === "li")
      ? `A ${APPSERVICE.searchName} address is read when the search runs, not here`
      : "Not in these profiles";
export const spDsent = (d: number) =>
  d === 1
    ? "People like your profiles, and no further."
    : `People like your profiles, then people like those, ${d} times.`;
export const byScore = (K: App, X: Needs) =>
  X.critOK() ? [...K.P].sort((a, b) => (X.scoreOf(b) ?? 0) - (X.scoreOf(a) ?? 0)) : [...K.P];
export const spOut = (K: App, s: SimSet) =>
  s.seeds.map(z =>
    z.t === "li"
      ? { address: z.url }
      : z.t === "p"
        ? (p =>
            p && p.id != null ? { id: svcId(p), ...(spHandle(p.linkedin) ? { address: p.linkedin } : {}) } : null)(
            spPerson(K, z.id)
          )
        : null
  );
export const spCost = (K: App, s: SimSet, paint: () => void) => {
  const seeds = spOut(K, s).filter(Boolean),
    flt = simFilter(spSnap(K, s)),
    body = JSON.stringify({ seeds, depth: s.depth, max: s.max, ...(flt ? { filter: flt } : {}) });
  if (SPU.cost.key === body) return;
  SPU.cost = { key: body, ans: null };
  if (!seeds.length) {
    SPU.cost.ans = { none: true };
    return paint();
  }
  fetch("/api/v3/similar/estimate", { method: "POST", headers: { "content-type": "application/json" }, body })
    .then(async r => {
      let j = null;
      try {
        j = await r.json();
      } catch {
        j = null;
      }
      return { ok: r.ok, j };
    })
    .catch(() => ({ ok: false, j: null }))
    .then(({ ok, j }) => {
      if (SPU.cost.key !== body) return;
      const e = j?.error,
        lim = e && e.field === "max" && String(e.message || "").match(/to\s+([\d,]+)/);
      SPU.cost.ans =
        ok && j && Number.isFinite(j.ceiling)
          ? { likely: j.likely, ceiling: j.ceiling, available: j.available }
          : ok && j && j.ceiling == null && !e
            ? { free: true }
            : lim
              ? { over: +lim[1].replace(/,/g, "") }
              : e && e.field === "seeds"
                ? {
                    refused: String(e.message || "this address is not a profile").slice(0, 200)
                  }
                : e && e.field === "filter"
                  ? { places: String(e.message || "").slice(0, 200) }
                  : { down: true };
      paint();
    });
};
export const swOff = (K: App) => {
  const s = spS(K);
  return !spOut(K, s).some(Boolean) || !!(SPU.cost.ans && (SPU.cost.ans.refused || SPU.cost.ans.places));
};
export const swWhy = (K: App, z: SimSeed) =>
  z.t === "cv"
    ? `A resume cannot start the similar search: it needs the person's ${APPSERVICE.searchName} address`
    : z.t === "p" && !spHandle(spPerson(K, z.id)?.linkedin)
      ? `No ${APPSERVICE.searchName} address for this person: the similar search cannot start from them`
      : z.t === "li" && SPU.cost.ans && SPU.cost.ans.refused
        ? `The server refused this address: ${SPU.cost.ans.refused}`
        : "";
export const spSnap = (K: App, s: SimSet): SimSnap => {
  const V = spVals(K, s),
    parts: SimSnap["parts"] = {};
  SPP.forEach(([k]) => {
    parts[k] = { inc: V[k].slice(), off: !!s.off[k] };
  });
  return {
    seeds: s.seeds.map(z =>
      z.t === "cv"
        ? { t: "cv", name: z.name, size: z.size, st: z.st }
        : z.t === "p"
          ? { ...z, name: spPerson(K, z.id)?.name || "" }
          : { ...z }
    ),
    parts,
    location: parts.loc.off ? [] : parts.loc.inc.slice(),
    languages: parts.lang.off ? [] : parts.lang.inc.slice(),
    depth: s.depth,
    max: s.max,
    at: new Date().toISOString()
  };
};
export const spFields = (X: Needs, snap: SimSnap) => {
  const f: { [part: string]: { inc: string[]; exc: string[]; range: number[] | null } } = {};
  SPP.forEach(([k]) => {
    const p = snap.parts[k];
    if (!p || p.off || !p.inc.length || (k !== "key" && !X.groups.some(g => g.id === k))) return;
    if (k === "years") {
      const g = X.groups.find(y => y.id === "years"),
        r = rangeOf(p.inc[0], g || {});
      if (r) f.years = { inc: [rangeLabel(g || {}, r[0], r[1])], exc: [], range: r };
      return;
    }
    f[k] = { inc: p.inc.slice(), exc: [], range: null };
  });
  return f;
};
export const spSaveUse = (K: App, s: SimSet) => {
  const snap = spSnap(K, s);
  s.used = snap;
  SPU.last[spKey()] = snap;
  spSave(s);
  return snap;
};

/* ---- what a person does in the window: each change is kept at once ---- */
const kept = (K: App, s: SimSet) => {
  spSave(s);
  K.redraw();
};
const isFull = (K: App, s: SimSet) => {
  if (s.seeds.length >= SP_SEEDS) K.toast("Up to 5 profiles");
  return s.seeds.length >= SP_SEEDS;
};
export function addPerson(K: App, id: string) {
  const s = spS(K);
  if (isFull(K, s)) return;
  if (!s.seeds.some(z => z.t === "p" && z.id === id)) s.seeds.push({ t: "p", id });
  SPU.find = null;
  kept(K, s);
}
export function dropSeed(K: App, i: number) {
  const s = spS(K);
  s.seeds.splice(i, 1);
  kept(K, s);
}
/** a pasted profile address is a profile of its own; the address or the name of a person of the app is that person */
export function addPasted(K: App) {
  const s = spS(K),
    raw = SPU.pq.trim(),
    v = nrm(raw),
    h = spHandle(raw);
  if (isFull(K, s)) return;
  const same = (a: string | null, b: string | null) => !!a && !!b && nrm(a) === nrm(b),
    p = h
      ? K.P.find(x => same(spHandle(x.linkedin), h))
      : v && K.P.find(x => nrm(x.short || "").includes(v) || nrm(x.name || "").includes(v));
  if (p) {
    if (!s.seeds.some(z => z.t === "p" && z.id === p.id)) s.seeds.push({ t: "p", id: p.id });
  } else if (h) {
    if (!s.seeds.some(z => z.t === "li" && same(spHandle(z.url), h)))
      s.seeds.push({ t: "li", url: /^https?:\/\//i.test(raw) ? raw : "https://" + raw.replace(/^\/+/, "") });
  } else
    return K.toast(
      v
        ? `Not a ${APPSERVICE.searchName} profile address (its address holds /in/ and a name), and no person of ${APPBRAND.name} has this name`
        : `Paste a ${APPSERVICE.searchName} profile address`
    );
  SPU.pq = "";
  kept(K, s);
}
export async function addResume(K: App, f: File) {
  const s = spS(K);
  if (isFull(K, s)) return;
  const text = /^text\//.test(f.type) || /\.(txt|md|text)$/i.test(f.name),
    z: SimSeed = {
      t: "cv",
      name: f.name.slice(0, 120) || "Resume",
      size: f.size,
      st: text ? "reading" : "not",
      f: null
    };
  s.seeds.push(z);
  kept(K, s);
  if (!text) return;
  const read = await f.text().then(
    t => readText(t.slice(0, 6000)),
    () => null
  );
  z.f =
    read?.map(x => ({ type: String(x.type || ""), field: String(x.field || ""), text: x.text.trim().slice(0, 80) })) ??
    null;
  z.st = z.f ? "read" : "down";
  spSave(s);
  K.redraw();
}
const editOf = (s: SimSet, part: string) => (s.ed[part] = s.ed[part] || { add: [], rm: [] });
export function dropValue(K: App, part: string, v: string) {
  const s = spS(K),
    e = editOf(s, part),
    others = (L: string[] | undefined) => (L || []).filter(x => nw(x) !== nw(v));
  e.add = others(e.add);
  e.rm = [...others(e.rm), v];
  kept(K, s);
}
export function addValues(K: App, part: string, typed: string) {
  const s = spS(K),
    e = editOf(s, part);
  for (const v of typed.split(part === "years" ? /;/ : /[,;]/).map(x => x.trim())) {
    if (!v) continue;
    e.rm = (e.rm || []).filter(x => nw(x) !== nw(v));
    if (part === "years") e.add = [v];
    else if (!(e.add || []).some(x => nw(x) === nw(v))) e.add = [...(e.add || []), v];
  }
  kept(K, s);
}
export function takePart(K: App, part: string, on: boolean) {
  const s = spS(K);
  if (on) delete s.off[part];
  else s.off[part] = true;
  kept(K, s);
}
export function setDepth(K: App, depth: number) {
  const s = spS(K);
  s.depth = Math.max(1, Math.min(10, Math.round(depth) || SP_DEPTH));
  K.redraw();
  clearTimeout(SPU.ct);
  SPU.ct = setTimeout(() => {
    spSave(s);
    spCost(K, s, K.redraw);
  }, 160);
}
export function setMax(K: App, max: number) {
  const s = spS(K);
  SPU.over = max > O01RUNMAX;
  if (Number.isInteger(max) && max >= 1) s.max = Math.min(O01RUNMAX, max);
  kept(K, s);
}
/** the button beside the number: ten more or ten fewer, one by one under ten */
export const stepMax = (m: number, up: boolean) =>
  up ? Math.min(O01RUNMAX, m < SP_STEP ? SP_STEP : m + SP_STEP) : m <= SP_STEP ? Math.max(1, m - 1) : m - SP_STEP;
