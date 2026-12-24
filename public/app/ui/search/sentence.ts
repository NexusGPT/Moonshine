/* A sentence turned into the criteria of a search: what write-search or read-search answered, else the pieces of the box; and the search
   kept from it. What a person changed on a piece wins for its words, and a protected trait never becomes a criterion. */
import type { SearchFieldState } from "../../../../src/screen-types-search.ts";
import type {
  AiAside,
  AiValue,
  Needs,
  ReadSearchAnswer,
  Search,
  SearchField,
  WriteSearchAnswer
} from "../../../../src/screen-types.ts";
import { O01SRL } from "../screen-searches-crit.ts";
import { APPSERVICE } from "../words.ts";
import { DET, RID, nw, piecesOf, wordAt } from "./marks.ts";
import { AV, M, OV, WAYS, avKind } from "./state.ts";
import type { Piece, ReadOut } from "./types.ts";

export const RANGE_B: { [key: string]: number[] } = {
  years: [0, 30],
  yrsco: [0, 20],
  yrspos: [0, 20],
  grad: [1985, 2025]
};
export const spanOf = (s: string, w0: unknown) => {
  const w = String(w0 || "");
  const a = w ? String(s).toLowerCase().indexOf(w.toLowerCase()) : -1;
  return a >= 0 ? [a, a + w.length] : null;
};
export const meets = (s: string, w: unknown, t: unknown) => {
  const p = spanOf(s, w),
    q = spanOf(s, t);
  return !!p && !!q && p[0] < q[1] && q[0] < p[1];
};
export const rangeLabel = (g: Partial<SearchField>, lo: number, hi: number) => {
  const u = g.unit ? " " + g.unit : "",
    top = (RANGE_B[g.id ?? ""] || [g.min || 0, g.max || 30])[1];
  return hi >= top ? `${lo}${u} ${g.more || "or more"}` : `${lo} to ${hi}${u}`;
};
export const rangeOf = (t: string, g: Partial<SearchField>) => {
  const n = (String(t).match(/\d+/g) || []).map(Number),
    mx = g.max || 30;
  if (!n.length) return null;
  if (/up to|at most|max|no more than/i.test(t)) return [0, n[0]];
  return n.length > 1 ? [Math.min(n[0], n[1]), Math.max(n[0], n[1])] : [n[0], Math.max(n[0], mx)];
};
export const pieceInto = (X: Needs, o: { [fieldId: string]: SearchFieldState }, x: Piece) => {
  const g = X.groups.find(y => y.id === x.key) || X.groups.find(y => y.id === "key");
  if (!g) return o;
  o[g.id] ||= { inc: [], exc: [], range: null };
  const f = o[g.id];
  if (g.kind === "range" && !x.excl) {
    const r = rangeOf(x.t, g);
    if (r) {
      f.range = r;
      f.inc = [
        r[1] >= (g.max || 30) ? `${r[0]} ${g.unit || "years"} or more` : `${r[0]} to ${r[1]} ${g.unit || "years"}`
      ];
      return o;
    }
  }
  const L = x.excl ? f.exc : f.inc;
  if (!L.some(y => nw(y) === nw(x.t))) L.push(x.t);
  return o;
};
export function aiMerge(X: Needs, s: string, ans: ReadSearchAnswer) {
  const o = OV(),
    P = piecesOf(s),
    hand = P.filter(x => x.excl || x.src === "pick" || o.ov[x.t.toLowerCase()]?.k);
  const handW = [...hand.map(x => x.t), ...Object.keys(o.ov).filter(k => o.ov[k]?.rm && wordAt(s, k) >= 0)];
  const aside: AiAside[] = (Array.isArray(ans.set_aside) ? ans.set_aside : [])
    .filter(a => a && AIKINDS.includes(a.kind))
    .map(a => ({
      kind: a.kind,
      label: String(a.label || a.words || "")
        .trim()
        .slice(0, 80),
      words: String(a.words || "")
    }));
  const prot = aside
      .filter(a => a.kind === "protected_trait")
      .map(a => a.words)
      .filter(Boolean),
    isProt = (w: unknown) => prot.some(t => meets(s, w, t));
  const blocked = (w: unknown) => handW.some(t => meets(s, w, t)) || isProt(w),
    fields: { [fieldId: string]: SearchFieldState } = {},
    added: { [fieldId: string]: string[] } = {},
    unsure: { field: string; side: string; value: string; words: string }[] = [];
  const slot = (id: string) => {
    fields[id] ||= { inc: [], exc: [], range: null };
    return fields[id];
  };
  (Array.isArray(ans.criteria) ? ans.criteria : []).forEach(c => {
    const g = c && (X.groups.find(y => y.id === c.field) || X.groups.find(y => y.id === "key"));
    if (!g) return;
    const sides: ["inc" | "exc", AiValue[] | undefined][] = [
      ["inc", c.include],
      ["exc", c.exclude]
    ];
    for (const [side, vs] of sides)
      for (const v of Array.isArray(vs) ? vs : []) {
        if (!v || typeof v.value !== "string" || !v.value.trim() || blocked(v.words)) continue;
        const val = v.value.trim();
        if (v.sure === false) {
          if (!unsure.some(u => u.field === g.id && nw(u.value) === nw(val)))
            unsure.push({ field: g.id, side, value: val, words: String(v.words || "") });
          continue;
        }
        const f = slot(g.id),
          at = f[side].findIndex(y => nw(y) === nw(val)),
          ad = added[g.id] || [];
        if (at >= 0) {
          const was = f[side][at];
          if (v.origin !== "added" && ad.includes(was)) {
            f[side][at] = val;
            added[g.id] = ad.filter(y => y !== was);
          }
          continue;
        }
        f[side].push(val);
        if (v.origin === "added" && side === "inc") {
          added[g.id] = ad;
          ad.push(val);
        }
      }
    const r = c.range;
    const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
    if (g.kind === "range" && r && typeof r === "object" && (num(r.min) || num(r.max)) && !blocked(r.words)) {
      const b = RANGE_B[g.id] || [g.min || 0, g.max || 30],
        lo = num(r.min) ? r.min : b[0],
        hi = num(r.max) ? r.max : b[1],
        f = slot(g.id);
      f.range = [lo, hi];
      f.inc = [rangeLabel(g, lo, hi)];
    }
  });
  hand.forEach(x => {
    if (!isProt(x.t)) {
      const g = X.groups.find(y => y.id === x.key) || X.groups.find(y => y.id === "key");
      if (g && fields[g.id] && g.kind === "range" && !x.excl)
        fields[g.id] = { inc: [], exc: fields[g.id].exc, range: null };
      pieceInto(X, fields, x);
    }
  });
  Object.keys(fields).forEach(k => {
    const f = fields[k];
    if (!f.inc.length && !f.exc.length && !f.range) delete fields[k];
  });
  const when: { [fieldId: string]: string } = {};
  (Array.isArray(ans.criteria) ? ans.criteria : []).forEach(c => {
    if (c && (c.field === "titles" || c.field === "comp") && c.when && ["current", "past", "any"].includes(c.when))
      when[c.field] = c.when;
  });
  const txt = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : "");
  const reasons = (Array.isArray(ans.reasons) ? ans.reasons : [])
    .map(r => r && { use: txt(r.use, 20), why: txt(r.why, 300), words: txt(r.words, 200) })
    .filter(r => r?.why && !isProt(r.words))
    .slice(0, 6);
  const research = (Array.isArray(ans.research) ? ans.research : [])
    .map(r => r && { term: txt(r.term, 80), question: txt(r.question, 300) })
    .filter(r => r?.term && !isProt(r.term))
    .slice(0, 6);
  const shares: { [key: string]: number } = {};
  const sh = ans.shares;
  if (sh && typeof sh === "object")
    Object.keys(sh).forEach(k => {
      const v = +sh[k];
      if (Number.isFinite(v) && v >= 0 && v <= 100) shares[k] = Math.round(v);
    });
  (Array.isArray(ans.evaluate) ? ans.evaluate : []).forEach(e => {
    const l = e && txt(e.label, 80),
      w = e && txt(e.words, 200);
    if (l && !isProt(w) && !aside.some(a => a.words && w && meets(s, a.words, w)))
      aside.push({ kind: "no_field", label: l, words: w, why: txt(e.why, 200) });
  });
  const tc = (Array.isArray(ans.criteria) ? ans.criteria : []).find(
      c => c && c.field === "titles" && c.employer && typeof c.employer.concept === "string"
    ),
    employer =
      tc?.employer && fields.titles
        ? {
            titles: {
              concept: txt(tc.employer.concept, 40),
              label: txt(tc.employer.label, 120) || "Any job at an employer of this kind",
              why: txt(tc.employer.why, 300)
            }
          }
        : null;
  return {
    fields,
    employer,
    aiRead: {
      ok: true,
      added,
      unsure,
      aside,
      when,
      reasons,
      research,
      shares,
      ms: Number.isFinite(ans.ms) ? ans.ms : null
    }
  };
}
export const AIKINDS = ["soft_trait", "protected_trait", "no_field"];
export const AIW_MS = 40000;
export const readOf = (
  X: Needs,
  s: string,
  ans: (ReadSearchAnswer & WriteSearchAnswer) | null,
  via: string
): ReadOut => {
  if (via === "write") {
    const f: { [fieldId: string]: SearchFieldState } = {};
    const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
    const F: NonNullable<WriteSearchAnswer["fields"]> = ans?.fields && typeof ans.fields === "object" ? ans.fields : {};
    Object.keys(F).forEach(id => {
      const v = F[id],
        g = X.groups.find(y => y.id === id);
      if (!g || !v || typeof v !== "object" || id === "key") return;
      if (v.range && (num(v.range.min) || num(v.range.max))) {
        const b = RANGE_B[id] || [g.min || 0, g.max || 30],
          lo = num(v.range.min) ? v.range.min : b[0],
          hi = num(v.range.max) ? v.range.max : b[1];
        f[id] = { inc: [rangeLabel(g, lo, hi)], exc: [], range: [lo, hi] };
        return;
      }
      const inc = [
        ...new Set((Array.isArray(v.inc) ? v.inc : []).map(x => String(x == null ? "" : x).trim()).filter(Boolean))
      ];
      if (inc.length) f[id] = { inc, exc: [], range: null };
    });
    const k: {
      inc?: (string | number | null)[];
      groups?: (string | number | null)[][];
      labels?: (string | null)[];
      more?: unknown;
    } = F.key || {};
    const kg = (
      Array.isArray(k.groups) && k.groups.length ? k.groups : Array.isArray(k.inc) && k.inc.length ? [k.inc] : []
    )
      .filter(Array.isArray)
      .map(g => [...new Set(g.map(x => String(x == null ? "" : x).trim()).filter(Boolean))].slice(0, 40))
      .filter(g => g.length);
    {
      const seen = new Set(kg.flat().map(x => x.toLowerCase()));
      (Array.isArray(k.inc) ? k.inc : [])
        .map(x => String(x == null ? "" : x).trim())
        .filter(x => x && !seen.has(x.toLowerCase()))
        .forEach(x => {
          seen.add(x.toLowerCase());
          kg.push([x]);
        });
      kg.splice(8);
    }
    const kgl = (Array.isArray(k.labels) ? k.labels : [])
        .slice(0, kg.length)
        .map(x => (x == null ? null : String(x).trim().slice(0, 80) || null)),
      kgo = O01SRL ? O01SRL.offOf(k.more) : [];
    if (kg.length)
      f.key = {
        inc: [...new Set(kg.flat())],
        exc: [],
        range: null,
        groups: kg,
        labels: kgl,
        ...(kgo.length ? { more: kgo } : {})
      };
    const notes = (Array.isArray(ans?.notes) ? ans.notes : [])
      .map(x =>
        String(typeof x === "string" ? x : (x && (x.why || x.text || x.note)) || "")
          .trim()
          .slice(0, 300)
      )
      .filter(Boolean)
      .slice(0, 6);
    return {
      fields: f,
      kg: kg.length ? kg : null,
      kgl,
      kgf: [],
      kgo,
      aiRead: {
        ok: true,
        via: "write-search",
        added: {},
        unsure: [],
        aside: [],
        when: {},
        reasons: notes.map(why => ({ use: "", why, words: "" })),
        research: [],
        shares: {},
        ms: Number.isFinite(ans?.ms) ? (ans?.ms ?? null) : null
      }
    };
  }
  if (via === "read") {
    const A = aiMerge(X, s, ans ?? {});
    return { fields: A.fields, kg: null, aiRead: A.aiRead, employer: A.employer };
  }
  const init: { [fieldId: string]: SearchFieldState } = {};
  return {
    fields: piecesOf(s)
      .filter(x => !x.excl)
      .reduce((o, x) => pieceInto(X, o, x), init),
    kg: null,
    aiRead: via === "box" ? null : { ok: false }
  };
};
export function addRead(X: Needs) {
  const R = M.read;
  if (!R) throw new Error("Missing M.read");
  const src = [...M.src],
    d = new Date(),
    day = d.toLocaleDateString("en-GB", { day: "numeric", month: "long" }),
    av = AV(),
    bk = M.src.has("CRM") ? avKind(av) : null;
  const fields = JSON.parse(JSON.stringify(R.fields));
  if (fields.key && R.kg?.length) fields.key.groups = JSON.parse(JSON.stringify(R.kg));
  const Wn = WAYS.find(x => x[0] === R.way);
  const it: Search = {
    name:
      (Wn ? Wn[1] : R.way === "file" ? "From a file" : "From a sentence") +
      ", " +
      (src.map(s => (s === "LinkedIn" ? APPSERVICE.searchHead : s)).join(" and ") || "no source"),
    src: src.length === 1 ? src[0] : src.join(" and "),
    ic: src.length === 1 && src[0] === "CRM" ? "database" : "search",
    sched: "Once, " + day,
    found: 0,
    fresh: 0,
    state: "Running",
    text: R.text,
    way: R.way || "sentence",
    ...(R.when ? { when: { ...R.when } } : {}),
    at: d.toISOString(),
    need: X.sgFor && X.needs.includes(X.sgFor) ? X.needs.indexOf(X.sgFor) : X.openPlace(),
    fields,
    max: R.max || 100,
    ...(R.sim ? { sim: JSON.parse(JSON.stringify({ ...R.sim, max: R.max || R.sim.max })) } : {}),
    ...(R.kg?.length ? { kg: JSON.parse(JSON.stringify(R.kg)) } : {}),
    kgl: (R.kgl || []).slice(),
    kgf: (R.kgf || []).slice(),
    kgo: JSON.parse(JSON.stringify(R.kgo || [])),
    fieldsFound: DET.map(x => x[0]).filter(l => fields[RID[l]] && fields[RID[l]].inc.length),
    ...(R.aiRead ? { aiRead: JSON.parse(JSON.stringify(R.aiRead)) } : {}),
    ...(R.employer ? { employer: R.employer } : {}),
    ...(bk && bk !== "candidates" ? { bkind: bk, ...(av.soon ? { bdays: av.days } : {}) } : {})
  };
  const di =
    it.way === "similar"
      ? X.searches.findIndex(x => x && x.draft === true && x.way === "similar" && x.need === it.need)
      : -1;
  if (di >= 0) X.searches[di] = it;
  else X.searches.push(it);
  X.confirmSearch(it);
  X.save("searches");
  return di >= 0 ? di : X.searches.length - 1;
}
export const manWhen = (X: Needs) => {
  const o: { [key: string]: string } = {};
  X.groups
    .filter(g => (g.id === "titles" || g.id === "comp") && Array.isArray(g.opt))
    .forEach(g => {
      const t = String((g.opt || [])[g.oi || 0] || "").toLowerCase();
      o[g.id] = /current or past/.test(t) ? "any" : /past/.test(t) ? "past" : "current";
    });
  return o;
};
