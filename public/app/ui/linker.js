/* Moonshine evidence linker (contract version "1"). No AI, no network, no random.
   Links one assessment criterion of a need to the passages of a person's profile that speak to it.
   window.AppLink.link(criterion, person) -> [{ field, label, quote, terms, strength }] best first, at most 3.
   window.AppLink.html(criterion, person) -> quiet HTML, "" when nothing links. */
export let AppLink;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const NOW_YEAR = 2026,
      FLOOR = 0.35,
      MAX = 3,
      QMAX = 180;

    /* ---- words ---- */
    const fold = s =>
      String(s == null ? "" : s)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
    const STOP = new Set(
      (
        "a an the of in on at to for and or with by from as is are be been was were it its this that these those his her their our your my we i he she they " +
        "de du des le la les un une et ou en au aux pour par avec sur dans est sont son sa ses leur " +
        "het een van en of in op met voor door aan bij is zijn te om naar " +
        "at least more most each every both one two three all any some other than then also very against between within after before about into over under without near far across through who which what when where how not no"
      ).split(" ")
    );
    /* words too common in profiles to carry a link on their own: weight 0 */
    const GENERIC = new Set(
      (
        "year years ans jaar jaren experience experiences ervaring work works worked working travail werk role roles field fields level levels " +
        "project projects projet projets project team teams equipe client clients klant site sites management manager managers gestion beheer " +
        "technical technique commercial commerciale large equivalent job jobs company companies daily people side board way time " +
        "senior junior lead leader head new good strong key main holds hold holding reach reaches reached position positions way ways way like make makes made keep kept sit"
      ).split(" ")
    );
    const SUF = [
      "ations",
      "ation",
      "ements",
      "ement",
      "ments",
      "ment",
      "ings",
      "ing",
      "ions",
      "ion",
      "ies",
      "ers",
      "es",
      "ed",
      "en",
      "er",
      "s",
      "e"
    ];
    const stem = w => {
      for (const s of SUF) if (w.length - s.length >= 4 && w.endsWith(s)) return w.slice(0, -s.length);
      return w;
    };
    const toks = s => {
      const out = [];
      const re = /[a-z0-9]+(?:-[a-z0-9]+)*/g;
      const f = fold(s);
      let m;
      while ((m = re.exec(f))) out.push({ w: m[0], i: m.index, n: m[0].length });
      return out;
    };

    /* ---- synonym table: concept id -> variants (EN, FR, NL); one or two words each ---- */
    const SYN = {
      french: "french francais frans franstalig francophone francese franzosisch",
      dutch:
        "dutch nederlands neerlandais flemish vlaams nederlandstalig olandese neerlandese neerlandes hollandes niederlandisch",
      english: "english anglais engels inglese ingles englisch",
      german: "german allemand duits deutsch",
      bilingual: "bilingual bilingue tweetalig",
      language: "language languages langue langues taal talen",
      contract: "contract contracts contrat contrats contractual contractuel overeenkomst contracten contracting",
      claim: "claim claims reclamation reclamations",
      dispute: "dispute disputes litige litiges geschil geschillen arbitration arbitrage",
      negotiation:
        "negotiation negotiate negotiated negotiating negotiator negociation negocier negocie onderhandeling onderhandelen onderhandeld",
      settlement: "settlement settle settled settling reglement schikking",
      variation: "variation variations change-order change-orders avenant avenants meerwerk",
      procurement:
        "procurement purchasing purchase purchases buyer buyers achats achat acheteur aankoop inkoop inkoper sourcing tender tenders aanbesteding appel-d-offres",
      infrastructure: "infrastructure infrastructures infra public-works travaux-publics openbare-werken",
      rail: "rail railway railways ferroviaire spoor spoorweg metro tram",
      road: "road roads highway motorway autoroute weg wegen" /* "route" left out: it shares its stem with "routing" */,
      grid: "grid grids high-voltage substation substations transmission reseau electricity electrique net hoogspanning",
      energy: "energy energie power utility utilities renewables renewable renouvelable hernieuwbare",
      water: "water eau wastewater",
      civil: "civil-works genie-civil burgerlijke-bouwkunde epc fidic earthworks earthwork terrassement grondwerken",
      building: "building buildings construction batiment batiments bouw gebouw gebouwen",
      master:
        "master masters msc m-sc mba ingenieur engineer ir licentiaat licence license phd doctorate doctorat doctoraat",
      bachelor: "bachelor bachelors bsc graduat baccalaureat licence-professionnelle professionele-bachelor",
      law: "law legal droit juridique rechten"
    };
    /* places: concept id -> variants */
    const PLACE = {
      brussels: "brussels bruxelles brussel",
      antwerp: "antwerp anvers antwerpen",
      ghent: "ghent gand gent",
      leuven: "leuven louvain",
      liege: "liege luik",
      namur: "namur namen",
      mons: "mons bergen",
      mechelen: "mechelen malines",
      charleroi: "charleroi",
      flanders: "flanders flemish-region vlaanderen flandre",
      wallonia: "wallonia walloon wallonie walloon-region",
      belgium: "belgium belgique belgie"
    };
    const LEX = new Map(),
      LEX2 = new Map(),
      PLACES = new Set(Object.keys(PLACE));
    /* where a language is the daily language of work (Brussels counts for both) */
    const REGION = {
      dutch: ["flanders", "antwerp", "ghent", "leuven", "mechelen", "brussels"],
      french: ["wallonia", "namur", "liege", "mons", "charleroi", "brussels"]
    };
    const addLex = tab => {
      for (const [id, v] of Object.entries(tab))
        for (const x of v.split(" ")) {
          const p = x.split("-");
          if (p.length === 2) {
            LEX2.set(stem(p[0]) + " " + stem(p[1]), id);
            LEX.set(x, id);
          } else if (p.length === 1) LEX.set(stem(x), id);
          else LEX.set(x, id);
        }
    };
    addLex(SYN);
    addLex(PLACE);
    for (const [id, v] of Object.entries(SYN))
      for (const x of v.split(" ")) if (x.split("-").length > 2) LEX.set(x, id); /* hyphenated words kept whole */

    /* text -> list of units { c: concept or stem, g: generic, s: start, e: end } */
    function units(text) {
      const t = toks(text),
        out = [];
      for (let k = 0; k < t.length; k++) {
        const a = t[k],
          sa = stem(a.w);
        if (k + 1 < t.length) {
          const b = t[k + 1],
            id = LEX2.get(sa + " " + stem(b.w));
          if (id) {
            out.push({ c: id, kind: 2, s: a.i, e: b.i + b.n });
            k++;
            continue;
          }
        }
        if (STOP.has(a.w) || /^\d+$/.test(a.w) || a.w.length < 2) continue;
        const id = LEX.get(a.w) || LEX.get(sa);
        if (id) out.push({ c: id, kind: 2, s: a.i, e: a.i + a.n });
        else if (GENERIC.has(a.w) || GENERIC.has(sa)) continue;
        else if (a.w.length >= 3) out.push({ c: "~" + sa, kind: 1, s: a.i, e: a.i + a.n });
      }
      return out;
    }

    /* ---- criterion reading ---- */
    const NUMW = {
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
      seven: 7,
      eight: 8,
      nine: 9,
      ten: 10,
      un: 1,
      deux: 2,
      trois: 3,
      cinq: 5,
      dix: 10,
      een: 1,
      twee: 2,
      drie: 3,
      vijf: 5,
      tien: 10
    };
    const cCache = new WeakMap();
    function readCrit(c) {
      if (c && typeof c === "object" && cCache.has(c)) return cCache.get(c);
      const keys = Array.isArray(c && c.keys) ? c.keys : [];
      const text = [c && c.name, c && c.def, c && c.label, c && c.short, keys.join(", ")].filter(Boolean).join(". ");
      const want = new Map(); /* concept -> weight */
      for (const u of units(text)) want.set(u.c, Math.max(want.get(u.c) || 0, u.kind === 2 ? 1 : 0.5));
      for (const k of keys) for (const u of units(k)) want.set(u.c, 1); /* a keyword the team chose is a full concept */
      const f = fold(text),
        type = fold((c && (c.type || c.factor)) || "");
      const ym = f.match(/(\d+|[a-z]+)\s*\+?\s*(?:years?|ans|jaar|jaren)\b/);
      const years = ym ? +ym[1] || NUMW[ym[1]] || 0 : 0;
      const langs = [...want.keys()].filter(k => ["french", "dutch", "english", "german"].includes(k));
      const kind =
        /language|langue|taal/.test(type) ||
        (langs.length >= 1 && /language|langue|taal|bilingual/.test(f)) ||
        langs.length >= 2
          ? "lang"
          : /stud|educ|degree|diplom/.test(type) || want.has("master") || want.has("bachelor")
            ? "study"
            : /locat|place|lieu|plaats/.test(type)
              ? "place"
              : "exp";
      const r = { want, years, langs, kind, places: [...want.keys()].filter(k => PLACES.has(k)) };
      if (c && typeof c === "object") cCache.set(c, r);
      return r;
    }
    /* field weight by kind of criterion */
    const FW = {
      exp: { experience: 1, summary: 0.85, headline: 0.8, skills: 0.75, education: 0.5, languages: 0, location: 0 },
      lang: { languages: 1, summary: 0.75, headline: 0.7, experience: 0.65, skills: 0.6, education: 0.4, location: 0 },
      study: { education: 1, headline: 0.6, experience: 0.6, summary: 0, skills: 0, languages: 0, location: 0 },
      place: { location: 1, experience: 0.8, summary: 0.6, headline: 0.5, education: 0.4, skills: 0, languages: 0 }
    };
    const LVL = [
      [/native|bilingual|moedertaal|maternel|natif|c2/, 1, "native or bilingual"],
      [/full|fluent|courant|vloeiend|c1/, 0.9, "full professional"],
      [/professional|working|professionnel|b2/, 0.8, "professional working"],
      [/limited|intermediate|b1|moyen/, 0.55, "limited working"],
      [/element|basic|beginner|notions|a1|a2|school/, 0.4, "elementary"]
    ];

    /* ---- profile reading: person -> passages ---- */
    const pCache = new WeakMap();
    const S = v => (v == null ? "" : typeof v === "object" ? v.name || v.title || v.text || "" : String(v)).trim();
    const sentences = t =>
      S(t)
        .split(/(?<=[.!?;])\s+|\n+/)
        .map(x => x.trim())
        .filter(x => x.length > 1);
    const yr = v => {
      if (v === "now" || v === "present" || v === "" || v == null) return NOW_YEAR;
      const n = parseInt(typeof v === "object" ? v.year : v, 10);
      return isFinite(n) ? n : NOW_YEAR;
    };
    function passages(p) {
      if (p && typeof p === "object" && pCache.has(p)) return pCache.get(p);
      const out = [],
        add = (field, label, quote, group, extra) => {
          quote = S(quote);
          if (quote) out.push({ field, label, quote, group, u: units(quote), ...extra });
        };
      add("headline", "Headline", p.headline, "h");
      sentences(p.summary || p.about).forEach(s => add("summary", "About", s, "s:" + s));
      const pos = p.positions || p.experience || p.experiences || [];
      pos.forEach((r, i) => {
        const co = S(r.company || r.companyName),
          from = r.from != null ? r.from : r.start,
          to = r.to != null ? r.to : r.end;
        const dated = from != null && from !== "",
          y0 = dated ? yr(from) : 0,
          y1 = dated ? yr(to) : 0;
        const yrs = dated ? Math.max(0.5, y1 - y0) : 0;
        const label =
          "Experience" +
          (co ? " at " + co : "") +
          (dated ? ", " + y0 + " to " + (to === "now" || to == null || to === "" ? "now" : y1) : "");
        const ex = { yrs, role: i };
        add("experience", label, r.title, "e" + i, { ...ex, title: true });
        if (r.industry) add("experience", label, r.industry, "e" + i, ex);
        sentences(r.description || r.desc).forEach(s => add("experience", label, s, "e" + i, ex));
        if (r.location) add("experience", label, r.location, "e" + i, { ...ex, loc: true });
      });
      const sk = (p.skills || []).map(S).filter(Boolean);
      sk.forEach(s => add("skills", "Skills", s, "k:" + s));
      (p.languages || []).forEach((l, i) => {
        const name = S(l),
          lv = fold(typeof l === "object" ? l.level || l.proficiency || "" : "");
        const m = LVL.find(x => x[0].test(lv.replace(/_/g, " ")));
        add("languages", "Languages", name + (m ? ", " + m[2] : ""), "l" + i, { lv: m ? m[1] : 0.7 });
      });
      (p.education || []).forEach((e, i) => {
        const line = [e.degree, e.field].map(S).filter(Boolean).join(", ");
        add("education", "Education" + (S(e.school) ? " at " + S(e.school) : ""), line, "d" + i);
      });
      add("location", "Location", p.location, "loc");
      if (p && typeof p === "object") pCache.set(p, out);
      return out;
    }

    /* ---- score one passage ---- */
    function scorePassage(q, r) {
      const fw = (FW[r.kind] || FW.exp)[q.field] || 0;
      if (!fw) return null;
      if (r.kind === "study" && q.field === "experience" && !q.title)
        return null; /* a degree word in a role counts only in its title */
      if (r.kind === "study" && r.want.has("master") && !q.u.some(u => u.c === "master"))
        return null; /* a degree criterion needs a degree of that level */
      let full = 0,
        half = 0;
      const hit = [],
        seen = new Set();
      for (const u of q.u) {
        const w = r.want.get(u.c);
        if (!w) continue;
        hit.push(u);
        if (seen.has(u.c)) continue;
        seen.add(u.c);
        if (w >= 1 && u.kind === 2) full++;
        else half++;
      }
      const s = full + 0.5 * half;
      if (s < 1) return null; /* one common word alone never links */
      let st = fw * Math.min(1, 0.55 + 0.2 * (s - 1));
      if (q.field === "languages") st = fw * (q.lv || 0.7);
      if (r.kind === "lang" && r.langs.length && !r.langs.some(l => seen.has(l)))
        return null; /* a language criterion needs the language named */
      if (r.places.length && q.loc && !r.places.some(l => seen.has(l))) return null;
      if (r.years && q.field !== "experience") st *= 0.8; /* a years criterion is answered by dated roles first */
      if (r.years && q.field === "experience" && q.yrs)
        st = st * (0.85 + 0.15 * Math.min(1, q.yrs / r.years)); /* a short role is still a role of that kind */
      if (q.title && r.kind === "exp")
        st = Math.min(1, st * 1.25); /* the job title says what the role was; a description sentence is weaker */
      return { st, hit };
    }

    function cut(q, hit) {
      if (q.length <= QMAX) return { quote: q, off: 0 };
      const first = hit.length ? hit[0].s : 0;
      let a = Math.max(0, first - 40);
      if (a > 0) {
        const sp = q.indexOf(" ", a);
        a = sp >= 0 && sp < first ? sp + 1 : a;
      }
      let b = Math.min(q.length, a + QMAX);
      if (b < q.length) {
        const sp = q.lastIndexOf(" ", b);
        if (sp > a) b = sp;
      }
      return { quote: q.slice(a, b), off: a };
    }

    function link(criterion, person) {
      if (!criterion || !person) return [];
      const r = readCrit(criterion);
      if (!r.want.size) return [];
      const best = new Map(); /* one link per group (one role, one skill, one language line) */
      for (const q of passages(person)) {
        const sc = scorePassage(q, r);
        if (!sc || sc.st < FLOOR) continue;
        const cur = best.get(q.group);
        if (!cur || sc.st > cur.sc.st || (sc.st === cur.sc.st && cur.q.title && !q.title)) best.set(q.group, { q, sc });
      }
      if (r.kind === "study" && r.want.has("master") && !best.size) {
        /* no degree at the wanted level: show the highest lower degree, weakly */
        const lower = passages(person).filter(q => q.field === "education" && q.u.some(u => u.c === "bachelor"));
        if (lower.length) {
          const q = lower[0];
          best.set(q.group, { q, sc: { st: 0.36, hit: q.u.filter(u => u.c === "bachelor") } });
        }
      }
      if (r.kind === "lang") {
        /* a wanted language the languages section does not list: the home region is a weak signal (the criterion's own assessment rule) */
        const P = passages(person),
          listed = new Set(P.filter(q => q.field === "languages").flatMap(q => q.u.map(u => u.c)));
        const regions = new Set(r.langs.filter(l => !listed.has(l)).flatMap(l => REGION[l] || []));
        const loc = P.find(q => q.field === "location"),
          hit = loc ? loc.u.filter(u => regions.has(u.c)) : [];
        if (hit.length) best.set(loc.group, { q: loc, sc: { st: 0.36, hit } });
      }
      const seenQ = new Set();
      const list = [...best.values()]
        .sort((a, b) => b.sc.st - a.sc.st || (a.q.role == null ? 99 : a.q.role) - (b.q.role == null ? 99 : b.q.role))
        .filter(x => {
          const k = x.q.label + "|" + x.q.quote;
          return !seenQ.has(k) && seenQ.add(k);
        }); /* the same line under the same label once; a role title equal to the headline stays */
      return list
        .slice(0, MAX)
        .map(({ q, sc }) => {
          const c = cut(q.quote, sc.hit),
            terms = [];
          for (const h of sc.hit) {
            const s = h.s - c.off,
              e = h.e - c.off;
            if (s >= 0 && e <= c.quote.length) {
              const t = c.quote.slice(s, e);
              if (!terms.includes(t)) terms.push(t);
            }
          }
          return { field: q.field, label: q.label, quote: c.quote, terms, strength: Math.round(sc.st * 100) / 100 };
        })
        .filter(x => x.terms.length);
    }

    /* ---- quiet HTML ---- */
    const esc = s =>
      String(s).replace(
        /[&<>"']/g,
        ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]
      );
    function mark(quote, terms) {
      const f = fold(quote),
        spans = [];
      for (const t of terms) {
        const ft = fold(t);
        let i = 0;
        while (ft && (i = f.indexOf(ft, i)) >= 0) {
          spans.push([i, i + ft.length]);
          i += ft.length;
        }
      }
      spans.sort((a, b) => a[0] - b[0]);
      let out = "",
        at = 0;
      for (const [s, e] of spans) {
        if (s < at) continue;
        out += esc(quote.slice(at, s)) + '<b class="alk-t">' + esc(quote.slice(s, e)) + "</b>";
        at = e;
      }
      return out + esc(quote.slice(at));
    }
    function style() {
      if (typeof document === "undefined" || document.getElementById("alk-style")) return;
      const st = document.createElement("style");
      st.id = "alk-style";
      st.textContent =
        ".alk{display:flex;flex-direction:column;gap:6px;margin:4px 0 0}" +
        ".alk-l{font-size:12.5px;line-height:1.45;color:var(--sub)}" +
        ".alk-lab{display:block;font-size:11.5px;color:var(--faint);margin-bottom:1px}" +
        ".alk-q{color:var(--sub)}.alk-t{color:var(--ink);font-weight:600}";
      document.head.appendChild(st);
    }
    function html(criterion, person) {
      const L = link(criterion, person);
      if (!L.length) return "";
      style();
      return (
        '<div class="alk">' +
        L.map(
          x =>
            '<div class="alk-l"><span class="alk-lab">' +
            esc(x.label) +
            '</span><span class="alk-q">' +
            mark(x.quote, x.terms) +
            "</span></div>"
        ).join("") +
        "</div>"
      );
    }

    AppLink = { version: "1", link, html };
  })();
}
