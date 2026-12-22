/* Keywords are groups: a person matches with at least one word of each group (any of, and any of).
   The order: location, languages, keywords, experience, then the rest. O01SRL: line(K, X, S, o), rows(K, X, S, o), KG_MAX, KW_MAX. */
/** @import { App, KeywordOffer, Needs, SearchCrit, SearchField, SearchLike, SearchRec } from "../../../src/screen-types.ts" */
/** @typedef {{ kg: string[][], kgl: (string | null)[], kgf: boolean[], kgo: KeywordOffer[] }} KwState */
/** @typedef {{ clAdd?: string | number | null, kwAdd?: number | null, kwAll?: Set<number>, offAll?: boolean }} CritUi */
/** @typedef {{ R: CritUi, bare?: boolean, nSug?: number, tag?: (id: string, v: string) => string, share?: (id: string) => string, extra?: (id: string) => string, when?: (id: string) => string, sug?: string, notes?: string }} RowsOpts */
import { APPSERVICE } from "./words.js";
import { O01SRC } from "./screen-searches-cols.js";
import { O01DFLTPLACE } from "./screen-searches.js";

/**
 * @type {{
 *   line: (K: App, X: Needs, S: SearchRec, o: { nSug?: number }) => string, rows: (K: App, X: Needs, S: SearchLike, o: RowsOpts) => string,
 *   order: (S: SearchLike) => SearchCrit[], nOf: (S: SearchLike) => number, KG_MAX: number, KW_MAX: number,
 *   kst: (S: SearchLike) => KwState, norm: (st: KwState) => KwState, offer: (st: KwState, j: number) => KwState,
 *   gdel: (st: KwState, i: number) => KwState, offOf: (more: unknown) => KeywordOffer[]
 * }}
 */
export let O01SRL;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const KG_MAX = 8,
      KW_MAX = 40,
      SHOW = 9;
    const FIRST = ["loc", "lang", "key", "years"];
    /** @type {{ [id: string]: string[] }} */
    const LAB = {
      loc: ["map-pin", "Location"],
      lang: ["globe", "Languages"],
      key: ["tag", "Keywords"],
      years: ["clock", "Experience"],
      titles: ["briefcase", "Job titles"]
    };
    /* part G (G3): a field's label, never its key: the line's own label (a database search writes src "In the CRM", yrs "Last placement"), then
     the field list, then the names of the fields Moonshine itself adds; a field with none of them reads "Other criterion" */
    /** @type {{ [id: string]: string[] }} */
    const KNOWN = {
      src: ["database", "In CRM"],
      yrs: ["calendar", "Last placement"],
      rules: ["shield", "Rules of contact"]
    };
    const labOf = (/** @type {Needs} */ X, /** @type {string} */ id, /** @type {SearchCrit | undefined} */ c) =>
      LAB[id] ||
      ((/** @type {Partial<SearchField>} */ g) => [
        (c && c.ic) || g.ic || (KNOWN[id] || [])[0] || "list-checks",
        (c && c.l && c.l !== id ? c.l : "") || g.l || (KNOWN[id] || [])[1] || "Other criterion"
      ])((X.groups || []).find(g => g.id === id) || {});
    const order = (/** @type {SearchLike} */ S) => {
      const C = (S.crit || []).filter(c => c && (c.inc.length || c.exc.length));
      return [...FIRST.map(id => C.find(c => c.id === id)).filter(c => !!c), ...C.filter(c => !FIRST.includes(c.id))];
    };
    const gs = (/** @type {SearchLike} */ S) => O01SRC.groups(S);
    const nOf = (/** @type {SearchLike} */ S) => order(S).length;
    /* The read answers key.groups (required, with key.labels) and
     key.more (offered: [{ label, words }]). A click on an offered chip makes it a required group; removing a group that came from the offer
     puts it back. One shape for the page of a search and the New search box: { kg, kgl (labels), kgf (came from the offer), kgo (offered) } ---- */
    const OFF_SHOW = 6;
    const kst = (/** @type {SearchLike} */ S) => ({
      kg: gs(S).map(g => g.slice()),
      kgl: (S.kgl || []).slice(),
      kgf: (S.kgf || []).slice(),
      kgo: (S.kgo || []).map(o => ({ label: o.label, words: o.words.slice() }))
    });
    const norm = (/** @type {KwState} */ st) => {
      const n = st.kg.length;
      while (st.kgl.length < n) st.kgl.push(null);
      while (st.kgf.length < n) st.kgf.push(false);
      const keep = st.kg
        .map((g, i) => ((g || []).some(w => String(w).trim()) ? i : -1))
        .filter(i => i >= 0)
        .slice(0, KG_MAX);
      st.kg = keep.map(i => [...new Set(st.kg[i].map(w => String(w).trim()).filter(Boolean))].slice(0, KW_MAX));
      st.kgl = keep.map(i => st.kgl[i] || null);
      st.kgf = keep.map(i => !!st.kgf[i]);
      return st;
    };
    const offer = (/** @type {KwState} */ st, /** @type {number} */ j) => {
      const o = st.kgo[j];
      if (!o || st.kg.length >= KG_MAX) return st;
      st.kgo.splice(j, 1);
      norm(st);
      st.kg.push(o.words.slice(0, KW_MAX));
      st.kgl.push(o.label);
      st.kgf.push(true);
      return st;
    };
    const gdel = (/** @type {KwState} */ st, /** @type {number} */ i) => {
      norm(st);
      if (!st.kg[i]) return st;
      const w = st.kg.splice(i, 1)[0],
        l = st.kgl.splice(i, 1)[0],
        f = st.kgf.splice(i, 1)[0];
      if (f) st.kgo.push({ label: l || w[0], words: w });
      return st;
    };
    /* the offered groups of an answer's key.more, cleaned: each { label, words } with at least one word */
    const offOf = (/** @type {unknown} */ more) =>
      (Array.isArray(more) ? more : [])
        .map(o =>
          o && Array.isArray(o.words)
            ? {
                label: String(o.label || o.words[0] || "")
                  .trim()
                  .slice(0, 80),
                words: [
                  ...new Set(
                    o.words.map((/** @type {unknown} */ w) => String(w == null ? "" : w).trim()).filter(Boolean)
                  )
                ].slice(0, KW_MAX)
              }
            : null
        )
        .filter(/** @returns {o is KeywordOffer} */ o => !!(o && o.words.length && o.label));
    const narrow = (/** @type {App} */ K, /** @type {SearchLike} */ S, /** @type {CritUi} */ R) => {
      const L = S.kgo || [];
      if (!L.length) return "";
      const all = R.offAll,
        shown = all ? L : L.slice(0, OFF_SHOW);
      return `<div class="o01sr-nar" data-kw-narrow><small>Narrow with</small>${shown.map((o, j) => `<button class="o01sr-v add o01sr-ofr" data-kw-offer="${j}" data-tip="${K.esc(o.words.join(", "))}">${K.ic("plus")}${K.esc(o.label)} <em class="num">· ${o.words.length}</em></button>`).join("")}${L.length > OFF_SHOW && !all ? `<button class="o01sr-v add" data-kw-offall>+${L.length - OFF_SHOW}</button>` : ""}</div>`;
    };
    /* the line at rest: one chip per field, a suggestion as a dashed chip */
    function line(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {SearchRec} */ S,
      /** @type {{ nSug?: number }} */ o
    ) {
      const E = K.esc,
        C = order(S),
        g = gs(S),
        has = (/** @type {string} */ id) => C.some(c => c.id === id);
      /* part D (the hint lane's T1): each chip of the line carries the whole value as its hint, since the line shows only the first one and "+N" */
      /**
       * @param {string} id
       * @param {string} val
       * @param {string} [cls]
       * @param {string} [tip]
       */
      const chip = (id, val, cls, tip) => {
        const [ic, l] = labOf(
          X,
          id,
          C.find(c => c.id === id)
        );
        return `<span class="o01sr-crl-g ${cls || ""}" data-cl="${id}" data-tip="${E(l + ": " + (tip || "Any"))}">${K.ic(ic)}<span class="k">${E(l)}</span>${val}</span>`;
      };
      const all = (/** @type {SearchCrit} */ c) => [...c.inc, ...c.exc.map(v => "not " + v)].join(", ");
      const first = (/** @type {SearchCrit} */ c) =>
        `${E(c.inc[0] || "")}${c.inc.length > 1 ? ` <em class="num">+${c.inc.length - 1}</em>` : ""}${c.exc.length ? ` <em class="x">not ${E(c.exc[0])}${c.exc.length > 1 ? " +" + (c.exc.length - 1) : ""}</em>` : ""}`;
      const parts = [];
      const kc = S.kwCut,
        kn = kc ? (+kc.words || 0) + (+kc.long || 0) : 0;
      const kwn = kn
        ? ` <em class="o01sk-kwn" data-o01sk-kwn data-tip="${E(`${kn} ${kn === 1 ? "word is" : "words are"} not searched: the people search takes at most 8 groups, 40 words a group and 60 characters a word, and a run at most 12 queries. Details: the run's counters`)}">${kn} not searched</em>`
        : "";
      C.forEach(c => {
        if (c.id === "key")
          parts.push(
            chip(
              "key",
              (g.map(w => `${E(w[0])}${w.length > 1 ? ` <em class="num">+${w.length - 1}</em>` : ""}`).join(" · ") ||
                first(c)) + kwn,
              "",
              g.length ? g.map((w, i) => (i ? "and any of " : "any of ") + w.join(", ")).join("; ") : all(c)
            )
          );
        else parts.push(chip(c.id, first(c), "", all(c)));
        if (c.id === "loc" && !has("lang")) parts.push(chip("lang", "Any", "off"));
      });
      /* the default place of a search that names none: screen-searches.js dfltPlace, the one decision the search's body reads too; none: no chip */
      const dp = O01DFLTPLACE ? O01DFLTPLACE(S) : null;
      if (dp && dp.place)
        parts.unshift(
          chip(
            "loc",
            `${E(dp.place)} <small class="o01sk-dflt">default</small><button type="button" class="o01sr-v-x o01sk-npx" data-o01sk-noplace aria-label="Search everywhere" data-tip="Remove: search everywhere">${K.ic("x")}</button>`,
            "o01sk-dloc",
            `${dp.place}, by default: ${dp.why}, as the search names no place`
          ),
          ...(has("lang") ? [] : [chip("lang", "Any", "off")])
        );
      else if (!has("loc") && !has("lang")) parts.unshift(chip("lang", "Any", "off"));
      /* part C2: "N to narrow" sits after the chips, always seen (the chips that do not fit the line hide) */
      if (o.nSug)
        parts.push(
          `<button class="o01sr-crl-g sug" data-cl-tog data-cl-sug data-tip="Suggested by the AI reading, not searched yet: open the criteria to keep one">${K.ic("users")}${o.nSug} ${o.nSug === 1 ? "suggestion" : "suggestions"}</button>`
        );
      return `<section class="card o01sr-crl" data-crit-line><button class="o01sr-crl-t" data-cl-tog aria-expanded="false">${K.ic("chevron-down")}Criteria <span class="cntb">${C.length}</span></button><span class="o01sr-crl-gs">${parts.join("") || `<span class="o01na">No search criterion yet</span>`}</span>${(S.kgo || []).length ? `<button class="o01sr-crl-g sug" data-cl-tog data-cl-key data-kw-narrow-n data-tip="Keyword groups offered to narrow the search: open the criteria to add one">${K.ic("tag")}${S.kgo?.length} to narrow</button>` : ""}<a class="lnk o01sr-crl-e" data-cl-tog>Edit</a></section>`;
    }
    /* opened in place: one row per field; values can be removed and added; keywords as groups */
    function rows(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {SearchLike} */ S,
      /** @type {RowsOpts} */ o
    ) {
      const E = K.esc,
        C = order(S),
        g = gs(S),
        R = o.R;
      const x = (/** @type {string} */ id, /** @type {string} */ v) =>
        `<button class="o01sr-v-x" data-cl-del="${E(id)}" data-v="${E(v)}" aria-label="Remove ${E(v)}" data-tip="Remove">${K.ic("x")}</button>`;
      /**
       * @param {string} id
       * @param {string} [l]
       */
      const add = (id, l) =>
        R.clAdd === id
          ? `<input class="o01sr-v in" data-cl-in="${E(id)}"${id === "loc" ? ` data-o01pk autocomplete="off" placeholder="Type a place, then Enter"` : ` placeholder="Type, then Enter"`} aria-label="Add a value">`
          : /* place-pick L2: the Location field offers the places of the people search (place-pick.js) */ `<button class="o01sr-v add" data-cl-add="${E(id)}">${K.ic("plus")}${l || "Add"}</button>`;
      /**
       * @param {string} id
       * @param {string} v
       * @param {boolean} [ex]
       */
      const val = (id, v, ex) =>
        `<span class="o01sr-v ${ex ? "x" : ""}">${ex ? K.ic("ban") : ""}${E(v)}${o.tag ? o.tag(id, v) : ""}${x(id, v)}</span>`;
      /**
       * @param {string} id
       * @param {string} body
       * @param {string} [extra]
       */
      const row = (id, body, extra) => {
        const [ic, l] = labOf(
          X,
          id,
          C.find(c => c.id === id)
        );
        return `<div class="o01sr-cr2" data-cl-row="${E(id)}"><span class="lab">${K.ic(ic)}${E(l)}${extra || ""}</span><span class="vals">${body}</span></div>`;
      };
      const vals = (/** @type {SearchCrit} */ c) =>
        [...c.inc.map(v => val(c.id, v)), ...c.exc.map(v => val(c.id, v, true))].join("");
      const out = [];
      const cl = C.find(c => c.id === "loc");
      out.push(row("loc", `${cl ? vals(cl) : ""}${add("loc")}`));
      const cg = C.find(c => c.id === "lang");
      out.push(row("lang", `${cg ? vals(cg) : `<span class="o01sr-v any">Any language</span>`}${add("lang")}`));
      const kgs = !g.length ? [[]] : R.kwAdd === g.length ? [...g, []] : g;
      out.push(
        row(
          "key",
          kgs
            .map((w, i) => {
              const all = R.kwAll && R.kwAll.has(i),
                shown = all ? w : w.slice(0, SHOW);
              return `<span class="o01sr-kg" data-kg="${i}"><small>${i ? "and any of" : "any of"}</small>${w.length && (kgs.length > 1 || (S.kgf || [])[i]) ? `<button class="o01sr-v-x o01sr-kgx" data-kw-gdel="${i}" aria-label="Remove this group" data-tip="Remove this group">${K.ic("x")}</button>` : ""}${shown.map(v => `<span class="o01sr-v">${E(v)}${o.tag ? o.tag("key", v) : ""}<button class="o01sr-v-x" data-kw-del="${i}" data-v="${E(v)}" aria-label="Remove ${E(v)}" data-tip="Remove">${K.ic("x")}</button></span>`).join("")}${w.length > SHOW && !all ? `<button class="o01sr-v add" data-kw-more="${i}">+${w.length - SHOW}</button>` : ""}${w.length >= KW_MAX ? `<small>${KW_MAX} words at most</small>` : R.kwAdd === i ? `<input class="o01sr-v in" data-kw-in="${i}" placeholder="A word, then Enter" aria-label="Add a word">` : `<button class="o01sr-v add" data-kw-add="${i}">${K.ic("plus")}Add</button>`}</span>`;
            })
            .join("") +
            (kgs.length < KG_MAX && kgs[kgs.length - 1].length
              ? `<button class="o01sr-v add" data-kw-newg>${K.ic("plus")}New group</button>`
              : "") +
            narrow(K, S, R)
        )
      );
      const cy = C.find(c => c.id === "years");
      out.push(
        row("years", `${cy ? vals(cy) : `<span class="o01sr-v any">Any</span>`}${o.share ? o.share("years") : ""}`)
      );
      C.filter(c => !FIRST.includes(c.id)).forEach(c =>
        out.push(
          row(
            c.id,
            `${vals(c)}${o.extra ? o.extra(c.id) : ""}${add(c.id)}${o.share ? o.share(c.id) : ""}`,
            o.when ? o.when(c.id) : ""
          )
        )
      ); /* part D: every thin field keeps its share text (P2) */
      if (!C.some(c => c.id === "titles"))
        out.push(
          row(
            "titles",
            `<span class="o01sr-v any">Not used as a filter: the role is searched as keywords, which is wider</span>${R.clAdd === "titles" ? add("titles") : `<button class="o01sr-v add" data-cl-add="titles">${K.ic("plus")}Add an exact title</button>`}`
          )
        );
      if (o.sug) out.push(o.sug);
      if (o.bare) return `<div class="o01sr-crl-rows" data-crit-rows>${out.join("")}</div>`;
      return `<section class="card o01sr-crl open" data-crit-line data-crit-open><div class="o01sr-crl-h"><button class="o01sr-crl-t" data-cl-tog aria-expanded="true">${K.ic("chevron-up")}Criteria <span class="cntb">${C.length}</span></button><span class="muted">A person matches when the profile holds at least one word of each keyword group.</span><span class="sp"></span><a class="lnk o01sr-crl-f" data-sr-fields data-tip="Every ${APPSERVICE.searchName} field of this search">All fields</a><a class="lnk o01sr-crl-e" data-cl-tog>Done</a></div>
      <div class="o01sr-crl-rows">${out.join("")}</div>${o.notes ? `<div class="o01sr-crl-notes">${o.notes}</div>` : ""}</section>`;
    }
    O01SRL = { line, rows, order, nOf, KG_MAX, KW_MAX, kst, norm, offer, gdel, offOf };
  })();
}
