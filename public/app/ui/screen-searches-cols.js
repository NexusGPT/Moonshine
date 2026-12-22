/*
   Person, Score, Current role, Search words found, Languages, Skills, Education, Contact. Everything is read from the person in the page:
   no call. The words found are the words of the search's keyword groups found in the person's title, summary, skills or experience lines.
   O01SRC: cols(K, S, h), words(S), found(p, ws), mail(p), tel(p), otw(p), filters(rows, R, S, h). */
/** @import { App, Education, ListCounts, Person, SearchCol, SearchLike, SearchRec } from "../../../src/screen-types.ts" */
/** @typedef {{ seg?: string, tg?: Set<string> }} ListPick */
import { O01CO } from "./data.js";

/**
 * @type {{
 *   groups: (S: SearchLike) => string[][], words: (S: SearchLike) => string[], found: (p: Person, ws: string[]) => string[],
 *   mails: (p: Person) => string[], tels: (p: Person) => string[], mail: (p: Person) => boolean, tel: (p: Person) => boolean,
 *   otw: (p: Person) => boolean, lastEdu: (p: Person) => Education | null,
 *   cols: (K: App, S: SearchRec, h: { avail?: (p: Person) => string, score: (p: Person) => string }) => SearchCol[],
 *   filters: (rows: Person[], R: ListPick, h: { inNeed: (p: Person) => boolean }) => { n: ListCounts, rows: Person[] },
 *   bar: (K: App, R: ListPick, n: ListCounts) => string, fit: (root: HTMLElement) => void
 * }}
 */
export let O01SRC;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const str = (/** @type {unknown} */ v) => (v == null ? "" : String(v).trim());
    const low = (/** @type {unknown} */ v) => str(v).toLowerCase();
    const pos = (/** @type {Person} */ p) => (p && p.positions) || [];
    const yearNow = () => new Date().getFullYear();
    /* the keyword groups of a search: its own groups, else its keyword values as one group */
    /* change 2: inc and groups in step; a keyword in no group is a group of its own, last (as the server reads it) */
    const groups = (/** @type {SearchLike} */ S) => {
      const c = S && Array.isArray(S.crit) ? S.crit.find(x => x && x.id === "key") : null;
      if (S && Array.isArray(S.kg) && S.kg.some(g => Array.isArray(g) && g.length)) {
        const G = S.kg.filter(g => Array.isArray(g) && g.length).map(g => g.slice()),
          all = new Set(G.flat().map(low));
        (c ? c.inc : [])
          .map(str)
          .filter(w => w && !all.has(low(w)))
          .forEach(w => {
            all.add(low(w));
            G.push([w]);
          });
        return G.slice(0, 8);
      }
      return c && c.inc.length
        ? [
            [
              ...new Set(
                c.inc
                  .flatMap(v => str(v).split(/\s+OR\s+/i))
                  .map(v => v.replace(/^[("\s]+|[)"\s]+$/g, ""))
                  .filter(Boolean)
              )
            ]
          ]
        : [];
    };
    const words = (/** @type {SearchLike} */ S) => [...new Set(groups(S).flat().map(str).filter(Boolean))];
    const hay = (/** @type {Person} */ p) =>
      [
        p.headline,
        p.current,
        p.summary,
        ...(p.skills || []).map((/** @type {string | { name?: string }} */ s) =>
          typeof s === "string" ? s : s && s.name
        ),
        ...pos(p).map(x => [x.title, x.company, x.description].join(" "))
      ]
        .map(low)
        .join(" \n ");
    const esc = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const found = (/** @type {Person} */ p, /** @type {string[]} */ ws) => {
      const h = hay(p);
      return ws.filter(w => {
        const v = low(w).replace(/"/g, "");
        return v && new RegExp("(^|[^\\p{L}\\p{N}])" + esc(v) + "($|[^\\p{L}\\p{N}])", "u").test(h);
      });
    };
    const mails = (/** @type {Person} */ p) => {
      /** @type {Partial<NonNullable<Person["contact"]>>} */
      const c = (p && p.contact) || {};
      return [
        c.workEmail,
        ...(c.personalEmails || []),
        c.recommendedPersonalEmail,
        ...(c.emails || []).map(e => e && e.address),
        p && p.email,
        ...((p && p.emails) || [])
      ]
        .map(v => (typeof v === "string" ? str(v) : str(v && v.address)))
        .filter(Boolean);
    };
    const tels = (/** @type {Person} */ p) => {
      /** @type {Partial<NonNullable<Person["contact"]>>} */
      const c = (p && p.contact) || {};
      return [c.mobilePhone, ...(c.phones || []), p && p.phone, ...((p && p.phones) || [])].map(str).filter(Boolean);
    };
    /* change 1: "Available" = available now or free within 60 days, as the People page counts it */
    const av = (/** @type {Person} */ p) => {
      const a = p && p.bo && p.bo.availability;
      if (!a) return false;
      const t = Date.parse(String(a).slice(0, 10));
      return !Number.isFinite(t) || t <= Date.now() + 60 * 864e5;
    };
    const mail = (/** @type {Person} */ p) => mails(p).length > 0 || !!(p && p.lite && p.cm),
      tel = (/** @type {Person} */ p) => tels(p).length > 0 || !!(p && p.lite && p.ct),
      otw = (/** @type {Person} */ p) => !!(p && p.open_to_work === true);
    /* the latest degree: an open end first, then the later end */
    const lastEdu = (/** @type {Person} */ p) => {
      const L = ((p && p.education) || []).filter(x => x && (x.school || x.degree));
      if (!L.length) return null;
      const yr = (/** @type {unknown} */ v) => {
        const m = str(v).match(/\d{4}/);
        return m ? +m[0] : 0;
      };
      return L.slice().sort((a, b) => (yr(b.to) || yr(b.from)) - (yr(a.to) || yr(a.from)))[0];
    };
    /** @type {{ [name: string]: string }} */
    const LC = {
      french: "FR",
      dutch: "NL",
      english: "EN",
      german: "DE",
      spanish: "ES",
      italian: "IT",
      portuguese: "PT",
      arabic: "AR",
      polish: "PL",
      turkish: "TR",
      russian: "RU",
      chinese: "ZH",
      japanese: "JA",
      flemish: "NL",
      romanian: "RO",
      greek: "EL",
      anglais: "EN",
      "français": "FR",
      francais: "FR",
      "néerlandais": "NL",
      neerlandais: "NL",
      allemand: "DE",
      espagnol: "ES",
      italien: "IT",
      arabe: "AR",
      portugais: "PT",
      nederlands: "NL",
      engels: "EN",
      frans: "FR",
      duits: "DE"
    };
    const code = (/** @type {string} */ n) => LC[low(n).split(/[\s(-]/)[0]] || (n.length <= 3 ? n.toUpperCase() : n);
    const inRole = (/** @type {Person} */ p) => {
      const f = pos(p)[0] && pos(p)[0].from;
      if (!f) return "";
      const n = yearNow() - (Number(String(f).match(/\d{4}/)?.[0]) || +f);
      return !Number.isFinite(n) ? "" : n < 1 ? "new in the role" : n === 1 ? "1 year" : n + " years";
    };
    function cols(
      /** @type {App} */ K,
      /** @type {SearchRec} */ S,
      /** @type {{ avail?: (p: Person) => string, score: (p: Person) => string }} */ h
    ) {
      const na = `<span class="o01na">Not stated</span>`,
        E = K.esc;
      /**
       * @param {string[]} xs
       * @param {number} k
       * @param {string} [cls]
       */
      const chips = (xs, k, cls) =>
        xs.length
          ? `<span class="o01sr-chs" data-n="${xs.length}">${xs
              .slice(0, k)
              .map(x => `<span class="o01sr-ch ${cls || ""}" data-tip="${E(x)}">${E(x)}</span>`)
              .join(
                ""
              )}${xs.length > k ? `<span class="o01sr-ch more num" data-tip="${E(xs.slice(k).join(", "))}">+${xs.length - k}</span>` : ""}</span>`
          : na;
      const two = (/** @type {string} */ a, /** @type {string} */ b) =>
        `<span class="o01sr-2"><b class="e" data-tip="${E(a)}">${E(a)}</b>${b ? `<span>${b}</span>` : ""}</span>`;
      const ws = words(S);
      return [
        {
          id: "status",
          l: "Availability",
          w: "minmax(108px,.6fr)",
          td: (/** @type {Person} */ p) => {
            const o = otw(p) ? `<i class="o01sr-otw" data-otw>Open to work</i>` : "",
              a = h.avail ? h.avail(p) : "";
            return o || a ? `<span class="o01sr-st">${o}${a}</span>` : "";
          }
        } /* drawing: an empty cell when the source says nothing */,
        { id: "score", l: "Score", w: "64px", sort: "score", cl: "ctr", td: (/** @type {Person} */ p) => h.score(p) },
        {
          id: "role",
          l: "Current role",
          w: "minmax(180px,1.15fr)",
          cl: "g0",
          td: (/** @type {Person} */ p) => {
            const p0 = pos(p)[0] || {},
              t = str(p0.title || p.headline),
              c = str(p0.company),
              y = inRole(p);
            return t || c
              ? two(
                  t || "Role not stated",
                  c
                    ? `${O01CO ? O01CO(K, c, p0.website) : ""}<span class="e" data-tip="${E(c + (y ? " · " + y : ""))}">${E(c)}${y ? " · " + E(y) : ""}</span>`
                    : ""
                )
              : na;
          }
        },
        {
          id: "words",
          l: "Search words found",
          w: "minmax(144px,.8fr)",
          /* part H (H10): the head on one line */ td: (/** @type {Person} */ p) => {
            const f = ws.length ? found(p, ws) : [];
            return f.length ? chips(f, 1, "kw") : `<span class="o01na" data-words-none>None found</span>`;
          }
        } /* two words when they fit, else one and "+N" */,
        {
          id: "lang",
          l: "Languages",
          w: "112px",
          td: (/** @type {Person} */ p) => {
            const L = (p.languages || []).map(l => str(l && typeof l === "object" ? l.name : l)).filter(Boolean);
            return L.length
              ? `<span class="o01sr-chs" data-n="${L.length}" data-tip="${E(L.join(", "))}">${L.slice(0, 2)
                  .map(n => `<span class="o01sr-ch">${E(code(n))}</span>`)
                  .join("")}${L.length > 2 ? `<span class="o01sr-ch more num">+${L.length - 2}</span>` : ""}</span>`
              : na;
          }
        },
        {
          id: "skills",
          l: "Skills",
          w: "minmax(114px,.85fr)",
          /* part H: 16 px to Search words found, so the table still fits 1280 */ td: (/** @type {Person} */ p) =>
            chips(
              (p.skills || [])
                .map((/** @type {string | { name?: string, v?: string }} */ s) =>
                  str(typeof s === "string" ? s : s && (s.name || s.v))
                )
                .filter(Boolean),
              2
            )
        },
        {
          id: "edu",
          l: "Education",
          w: "minmax(120px,.75fr)",
          td: (/** @type {Person} */ p) => {
            const e = lastEdu(p);
            return e
              ? two(
                  str([e.degree, e.field].filter(Boolean).join(", ")) || str(e.school),
                  e.degree || e.field ? `<span class="e" data-tip="${E(str(e.school))}">${E(str(e.school))}</span>` : ""
                )
              : na;
          }
        },
        {
          id: "contact",
          l: "Contact",
          w: "70px",
          cl: "ctr",
          td: (/** @type {Person} */ p) => {
            const m = mail(p),
              t = tel(p);
            return `<span class="o01sr-ci ${m ? "on" : ""}" ${m ? 'tabindex="0" role="button" aria-label="Email found: open the profile"' : ""} data-contact-mail="${m ? 1 : 0}" data-tip="${m ? "Email found" : "No email found"}">${K.ic("mail")}</span><span class="o01sr-ci ${t ? "on" : ""}" ${t ? 'tabindex="0" role="button" aria-label="Phone found: open the profile"' : ""} data-contact-tel="${t ? 1 : 0}" data-tip="${t ? "Phone found" : "No phone found"}">${K.ic("phone")}</span>`;
          }
        }
      ];
    }
    /* the filters above the list: All, New (not in the need yet), In the need; the toggles Open to work, Email, Phone (all must hold) */
    function filters(
      /** @type {Person[]} */ rows,
      /** @type {ListPick} */ R,
      /** @type {{ inNeed: (p: Person) => boolean }} */ h
    ) {
      const seg = R.seg || "all",
        tg = R.tg || new Set();
      /** @type {ListCounts} */
      const n = {
        all: rows.length,
        new: rows.filter(p => !h.inNeed(p)).length,
        need: rows.filter(p => h.inNeed(p)).length,
        otw: rows.filter(otw).length,
        av: rows.filter(av).length,
        mail: rows.filter(mail).length,
        tel: rows.filter(tel).length
      };
      const out = rows.filter(
        p =>
          (seg === "all" || (seg === "new" ? !h.inNeed(p) : h.inNeed(p))) &&
          (!tg.has("otw") || otw(p)) &&
          (!tg.has("av") || av(p)) &&
          (!tg.has("mail") || mail(p)) &&
          (!tg.has("tel") || tel(p))
      );
      return { n, rows: out };
    }
    function bar(/** @type {App} */ K, /** @type {ListPick} */ R, /** @type {ListCounts} */ n) {
      const seg = R.seg || "all",
        tg = R.tg || new Set();
      const sb = (/** @type {keyof ListCounts} */ id, /** @type {string} */ l) =>
        `<button class="${seg === id ? "on" : ""}" data-sr-seg="${id}" aria-pressed="${seg === id}">${l} <small class="num">${n[id]}</small></button>`;
      const tb = (/** @type {keyof ListCounts} */ id, /** @type {string} */ l, /** @type {string} */ ic) =>
        `<button class="o01sr-tg ${tg.has(id) ? "on" : ""}" data-sr-tg="${id}" aria-pressed="${tg.has(id)}">${ic === "dot" ? `<i class="dot"></i>` : K.ic(ic)}${l} <small class="num">${n[id]}</small></button>`;
      return `<span class="o01sr-seg" role="group" aria-label="Which people">${sb("all", "All")}${sb("new", "New")}${sb("need", "In the need")}</span>${n.otw ? tb("otw", "Open to work", "dot") : ""}${n.av ? tb("av", "Available", "calendar") : ""}${tb("mail", "Email", "mail")}${tb("tel", "Phone", "phone")}`;
    }
    /* change 1: chips are never cut. A cell whose chips do not fit shows fewer, and its "+N" counts the rest (the first chip always stays) */
    function fit(/** @type {HTMLElement} */ root) {
      root.querySelectorAll(".o01sr-v2 .o01sr-chs[data-n]").forEach(c => {
        if (!(c instanceof HTMLElement)) return;
        const ch = [...c.querySelectorAll(".o01sr-ch:not(.more)")].filter(x => x instanceof HTMLElement),
          n = Number(c.dataset.n);
        ch.forEach(x => {
          x.hidden = false;
        });
        let m = c.querySelector(".o01sr-ch.more");
        const cell = c.parentElement;
        if (!cell) return;
        const lim = () =>
          cell.getBoundingClientRect().right -
          (parseFloat(getComputedStyle(cell).paddingRight) || 0) +
          0.5; /* the cell's own edge: the chip row itself shrinks */
        for (let k = ch.length - 1; k >= 1 && (m || ch[k]).getBoundingClientRect().right > lim(); k--) {
          ch[k].hidden = true;
          if (!m) {
            m = document.createElement("span");
            m.className = "o01sr-ch more num";
            c.appendChild(m);
          }
          m.textContent = "+" + (n - ch.filter(x => !x.hidden).length);
        }
      });
    }
    O01SRC = { fit, cols, words, groups, found, mail, tel, otw, mails, tels, filters, bar, lastEdu };
  })();
}
