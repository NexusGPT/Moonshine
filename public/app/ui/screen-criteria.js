/* Moonshine version: the criteria of a need and the calibration of its weights. and then people can add rows themselves, like add a new number or remove a number so that they can add details like paragraphs";
   "just block the text descriptions"; "when you edit it you're able to see definition, how it's assessed, adding rule, and then you have
   scale, and being able kind of expand slightly more and more".
   This drawing: a criterion is one line that opens in three steps (definition, how Moonshine assesses it, the scale); the scale starts at the
   five levels 0, 3, 5, 7, 10, each level is one text block that takes paragraphs, the person adds or removes a number; the person creates
   new intrinsics; every way to add a criterion ends on the same three steps before it is added.
   REAL: the need, its five criteria, its ten people, their full profiles and their evidence. SAMPLE: everything the scoring model in data.js
   marks as sample, the rules of the two must-haves, the drafts of the add flow, the two rewritten definitions, the date of the last calibration. */
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE } from "./words.js";
import { AiSampleLine } from "./ai-sample-line.js";
import { AppDecide } from "./decide.js";
import { O01LOGO, O01X } from "./data.js";
import { O01NEEDCRIT, O01NEEDPPL } from "./screen-need.js";
import { O01CALDOCK } from "./calib-dock.js";
import { O01NNCAL } from "./screen-newneed.js";
import { shared } from "./shared.js";

export let O01CRFIT, O01CRPOP, __o01crJudgeEv;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const reg = (id, def) => {
      (shared.SCREENS = shared.SCREENS || {})[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    let XX;
    const data = K => XX || (XX = shared.O01(K));
    const PHONE = () =>
      !!(
        window.matchMedia && window.matchMedia("(max-width:760px)").matches
      ); /* a window of 760 px or less: the phone form */
    const DEF = { c3: 40, c4: 25, i1: 35 },
      YEAR = 2026,
      PICK = [0, 3, 5, 7, 10];
    const C = {
      p: 0,
      view: "main",
      q: 3,
      skip: 0,
      pick: null,
      why: new Set(),
      no: new Set(),
      pins: [],
      more: new Set(),
      txt: "",
      notes: 1,
      w0: { ...DEF },
      from0: "team",
      cur: null,
      auto: false,
      last: null,
      open: new Set(["c3"]),
      sec: {},
      lvp: null,
      add: null,
      added: [],
      mine: [],
      nf: null,
      orig: null,
      top: 0,
      keep: false,
      quiet: false,
      focus: "",
      hl: true,
      vals: false,
      sc: null,
      kept: { 0: "new", 1: "new" }
    };
    /* the line under the card's title says when the weights were last calibrated, in the New need step's words ("Calibrated on <day>",
     "Calibrated on this page") */
    const FROM = {
      team: ["users-round", "Weights of the client team", "Calibrated on 12 November"],
      hand: ["sliders-horizontal", "Weights set by hand", "Changed just now"],
      round: ["scale", "Weights from your calibration", "Calibrated on this page"]
    };
    const RAMP = [
      "#eef0f3;color:#5b616b",
      "#eef0f3;color:#5b616b",
      "#e7edf4;color:#44566b",
      "color-mix(in srgb, var(--chart) 14%, #fff);color:color-mix(in srgb, var(--chart) 75%, #000)",
      "color-mix(in srgb, var(--chart) 19%, #fff);color:color-mix(in srgb, var(--chart) 75%, #000)",
      "color-mix(in srgb, var(--chart) 28%, #fff);color:color-mix(in srgb, var(--chart) 60%, #000)",
      "color-mix(in srgb, var(--chart) 40%, #fff);color:color-mix(in srgb, var(--chart) 60%, #000)",
      "color-mix(in srgb, var(--chart) 72%, #fff);color:#fff",
      "color-mix(in srgb, var(--chart) 83%, #fff);color:#fff",
      "color-mix(in srgb, var(--chart) 92%, #fff);color:#fff",
      "var(--chart);color:#fff"
    ].map(x => "background:" + x);
    /* SAMPLE drafts: in the build Moonshine writes them from the need. A draft keeps the levels 0, 3, 5, 7 and 10 of its ladder. */
    const LADDER = [
      "Nothing on the profile",
      "One weak sign, old",
      "One weak sign, recent",
      "Close to what is asked, once",
      "Close to what is asked, in several roles",
      "What is asked, once",
      "What is asked, once and recent",
      "What is asked, in several roles",
      "What is asked, in several recent roles",
      "What is asked, in most roles",
      "What is asked, in every role, with results named"
    ];
    const ILAD = [
      "No sign in the profile",
      "One vague word in the summary",
      "Claimed in the summary, no role shows it",
      "One role hints at it",
      "One role shows it in part",
      "One role shows it clearly",
      "Two roles show it",
      "Most roles show it",
      "Most roles show it, one result named",
      "Every recent role shows it, results named",
      "The whole career shows it, with results named and a growing scope"
    ];
    const YLAD = [
      "No professional experience",
      "1 year",
      "2 years",
      "3 years",
      "4 years",
      "5 years",
      "6 to 7 years",
      "8 to 9 years",
      "10 to 12 years",
      "13 to 15 years",
      "More than 15 years"
    ];
    const FLD = [
      "years",
      "skills",
      "titles",
      "ind",
      "level",
      "func",
      "lang",
      "pastco",
      "comp",
      "csize",
      "school",
      "degree",
      "field",
      "yrsco",
      "yrspos",
      "loc"
    ];
    const FDR = {
      years: {
        def: "Total years of professional work since the first role.",
        assess: [
          "Add the length of every role",
          "Overlapping roles count once",
          "Internships and student jobs do not count"
        ],
        scale: YLAD
      },
      yrsco: {
        def: "Years spent with the current employer.",
        assess: [
          "The start date of the first role at the current company",
          "Several roles at the same company add up",
          "A gap of more than a year starts a new count"
        ],
        scale: YLAD
      },
      yrspos: {
        def: "Years spent in the current role.",
        assess: [
          "The start date of the current role",
          "A change of title at the same company starts a new count",
          "A role with no dates counts as unknown"
        ],
        scale: YLAD
      },
      skills: {
        def: "Skills of the need that the profile lists or shows in its roles.",
        assess: [
          "Skills listed in the skills section",
          "A skill named in a role description counts double",
          `A skill passed as a ${APPSERVICE.searchName} assessment counts in full`
        ]
      },
      titles: {
        def: "Job titles held that are the title of the need or close to it.",
        assess: [
          "The titles of the last three roles first",
          "A close title in another language counts in full",
          "A title older than ten years counts for half"
        ]
      },
      ind: {
        def: "Years spent in the industries of the need.",
        assess: [
          "The industry of each employer",
          "The years spent in each of them",
          "A supplier of the industry counts for half"
        ]
      },
      level: {
        def: "Seniority reached, from entry level to director.",
        assess: [
          `The seniority that ${APPSERVICE.search} gives to the current title`,
          "The size of the teams or budgets named in the roles",
          "The years spent at the current level"
        ]
      },
      pastco: {
        def: "Has worked for the companies named in the need or for their direct peers.",
        assess: [
          "Each past employer against the list of the need",
          "A direct peer of a listed company counts for half",
          "The years spent there"
        ]
      },
      degree: {
        def: "Holds the degree the need asks for.",
        assess: [
          "The education section first",
          "An equivalent degree from another country counts",
          "A degree in progress counts as unsure"
        ],
        kind: "must"
      },
      lang: {
        def: "Speaks the languages the need asks for, at the level asked.",
        assess: [
          "The languages section first",
          "The language of the profile and of the role descriptions",
          "A role held in a region of that language is a weaker signal"
        ]
      }
    };
    /* SAMPLE rules of the two must-haves of the need: data.js gives them a name and a definition only. */
    const MUSTR = [
      [
        "The education section first",
        "A master in engineering, law or business counts",
        "Ten years in the job count as an equivalent"
      ],
      [
        "Add the years of each role in contract or claim management",
        "A commercial role on a project counts in full",
        "A role with no dates makes the answer unsure"
      ]
    ];
    const LIB = [
      {
        id: "x-stk",
        name: "Stakeholder management",
        ic: "users-round",
        def: "Keeps several parties aligned: client, contractor, authorities and internal teams.",
        assess: [
          "Roles that sit between two or more parties",
          "Steering committees, permits or public bodies named in the roles",
          "The size of the projects is a weaker signal"
        ],
        keys: ["stakeholder", "steering committee", "authorities", "coordination"]
      },
      {
        id: "x-ana",
        name: "Analytical",
        ic: "chart-column",
        def: "Breaks a problem into parts and decides from figures.",
        assess: [
          "Roles with analysis, modelling, audit or cost control",
          "Figures named in the descriptions",
          "A degree with a strong quantitative part is a weaker signal"
        ],
        keys: ["analysis", "model", "audit", "cost control"]
      },
      {
        id: "x-rig",
        name: "Rigour",
        ic: "ruler",
        def: "Works with method on contracts, records and deadlines.",
        assess: [
          "Roles with contract administration, quality or compliance",
          "Certifications of method or quality",
          "A clear, complete profile is a weaker signal"
        ],
        keys: ["compliance", "quality", "procedure", "ISO"]
      },
      {
        id: "x-aut",
        name: "Autonomy",
        ic: "compass",
        def: "Runs a scope alone and decides without daily supervision.",
        assess: [
          "Roles held alone on a site or a contract",
          "Freelance or interim assignments",
          "Short tenures with a growing scope count"
        ],
        keys: ["freelance", "interim", "sole", "independent"]
      },
      {
        id: "x-lead",
        name: "Leadership",
        ic: "flag",
        def: "Leads people toward a result and takes the decision when it is hard.",
        assess: [
          "Roles with a team, its size named",
          "Titles with lead, head or manager of people",
          "Results the team reached, named in the roles"
        ],
        keys: ["team lead", "head of", "managed a team"]
      },
      {
        id: "x-wri",
        name: "Written communication",
        ic: "pen-line",
        def: "Writes letters, claims and reports that a client or a court can rely on.",
        assess: [
          "Roles that produce contract letters, claims or reports",
          "The quality of the summary and of the role descriptions",
          "Publications are a weaker signal"
        ],
        keys: ["drafting", "correspondence", "report", "notice"]
      }
    ];
    const NEWR = [
      "Roles and descriptions that show it",
      "A result named in the profile counts more than a claim",
      "A claim in the summary alone is a weak signal"
    ];
    const WAYS = [
      ["field", "search", `A ${APPSERVICE.searchName} field`, "A fact the profile states: years, skills"],
      ["intr", "brain", "An intrinsic", `A quality ${APPBRAND.name} infers from the whole profile`],
      ["own", "pen-line", "Start from a sentence", `For this need only: ${APPBRAND.name} drafts it`]
    ];
    const dec = s =>
      String(s == null ? "" : s)
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&nbsp;/g, " ");
    const pct = v => Math.round(v * 100),
      yn = r => (r.status === "not_met" ? "No" : r.status === "not_stated" ? "Unsure" : "Yes");
    /* The confirmation of the assessment criteria. The state "unconfirmed" draws as if there were none, and saves nothing. */
    const ok = () => (C.unc ? null : XX && XX.open ? XX.critOK() : null);
    /* Real mode on the first day has no need yet (data.js: X.open undefined): the page draws with a plain title and no confirm button. */
    const NONEED = { need: "No need yet", client: "", clientTeam: "", tone: "ink" };
    const openN = X => X.open || NONEED;
    const ranked = K =>
      ok()
        ? [...K.P].sort((a, b) => b.score - a.score || K.idx(a) - K.idx(b))
        : [...K.P].sort((a, b) => K.idx(a) - K.idx(b));
    const confirmBar = K => {
      if (!XX || !XX.open) return "";
      const o = ok();
      return o
        ? `<span class="muted">Confirmed on ${K.esc(XX.okDate(o))}${o.by ? " by " + K.esc(o.by) : ""}</span>`
        : `<span class="muted">No person of this need has a score yet.</span><button class="btn pri" data-cr-confirm>${K.ic("check")}Confirm criteria</button>`;
    };
    /* The weights: one total, and each weight's share of 100. data.js divides the score by the total, so the shares are what counts. */
    const wTot = m => m.scored.reduce((a, c) => a + (m.S.w[c.id] || 0), 0);
    const wShare = (m, c) => {
      const t = wTot(m);
      return t ? ((m.S.w[c.id] || 0) * 100) / t : 0;
    };
    const wNote = (K, m) => {
      const t = wTot(m);
      return t && t !== 100
        ? `<p class="o01cr-wn" data-cr-wnote>${K.ic("info")}Weights add up to ${t}. ${K.esc(APPBRAND.name)} rescales them to 100%.</p>`
        : "";
    };
    const head = (K, n, title, right, pre) =>
      `<header class="o01nh o01yh">${O01LOGO(K, n, "lg")}<div class="tt"><h1>${title}</h1><small>${pre || ""}${[n.need, n.client, n.clientTeam].filter(Boolean).map(K.esc).join(" · ")}</small></div><span class="sp"></span>${right}</header>`;
    const allComputed = (K, m) => K.P.every(p => m.crit.every(c => m.read(p, c).computed));
    const neutral = (K, m) =>
      `<div class="o01neu"><span>An unsure answer counts as</span><div class="o01seg">${[
        ["Strict", 0],
        ["Cautious", 3],
        ["Middle", 5]
      ]
        .map(([l, v]) => `<button class="${m.S.neutral === v ? "on" : ""}" data-s-neu="${v}">${l} ${v}</button>`)
        .join(
          ""
        )}</div></div>${allComputed(K, m) ? `<p class="o01cr-wn" data-cr-neunote>${K.ic("info")}No effect now: every reading is computed, none is unsure.</p>` : ""}`;
    const snap = c =>
      JSON.stringify({ def: c.def, assess: c.assess, keys: c.keys, lv: c.lv, name: c.name, must: !!c.must });
    const libAll = () => [...C.mine, ...LIB];
    /* Saved (store.js): the weights, the unsure value and their origin in X.model (window.O01M), saved as "model".
     The texts in X.spec, saved as "spec": a criterion of the need keeps its edits under spec[id].my, a criterion added by a person
     is kept whole in spec._add, a removed criterion of the need is listed in spec._rm, the intrinsics of the team in spec._mine.
     The drawing states (state=... other than loaded) show the drawn data and never save. */
    const live = () => C.mode === "live" && XX;
    const jc = o => JSON.parse(JSON.stringify(o));
    const own = c => ({
      name: c.name,
      must: !!c.must,
      def: c.def,
      assess: [...c.assess],
      keys: [...c.keys],
      lv: c.lv.map(l => ({ n: l.n, t: l.t })),
      edited: !!c.edited,
      fromRound: !!c.fromRound
    });
    const saveW = () => {
      if (live()) XX.save("model");
    };
    function saveSpec(m) {
      if (!live()) return;
      const S = XX.spec;
      C.base[0].forEach(c => {
        if (!m.crit.includes(c)) return;
        if (c.edited || c.fromRound) (S[c.id] = S[c.id] || {}).my = own(c);
        else if (S[c.id]) delete S[c.id].my;
      });
      S._add = (XX.critAdded ? XX.critAdded() : m.crit.filter(c => c.isNew)).map(c => jc(c));
      if (!XX.critSample || XX.critSample()) S._rm = C.base[0].filter(c => !m.crit.includes(c)).map(c => c.id);
      S._mine = C.mine.map(x => jc(x));
      XX.save("spec");
    }
    /* The weights are brought back to a total of 100, in proportion. */
    function norm(m) {
      const tot = m.scored.reduce((s, c) => s + (m.S.w[c.id] || 0), 0);
      if (!tot) return;
      let acc = 0;
      m.scored.forEach((c, i) => {
        const v = i === m.scored.length - 1 ? 100 - acc : Math.round(((m.S.w[c.id] || 0) * 100) / tot);
        m.S.w[c.id] = v;
        acc += v;
      });
    }
    /* A removed criterion leaves the list and the score. A criterion of the need keeps a weight of 0 so the other screens still count it as nothing. */
    function drop(m, id) {
      const c = m.crit.find(x => x.id === id);
      if (!c) return null;
      [m.crit, m.scored, m.musts].forEach(a => {
        const i = a.indexOf(c);
        if (i >= 0) a.splice(i, 1);
      });
      const j = C.added.indexOf(c);
      if (j >= 0) C.added.splice(j, 1);
      if (!c.must) {
        if (c.isNew) delete m.S.w[c.id];
        else m.S.w[c.id] = 0;
        norm(m);
      }
      C.open.delete(id);
      if (C.lvp === id) C.lvp = null;
      return c;
    }
    /* The saved texts, the added criteria and the team's intrinsics, over the criteria of data.js. */
    function load(m) {
      const S = XX.spec;
      C.base[0].forEach(c => {
        const s = S[c.id] && S[c.id].my;
        if (!s) return;
        Object.assign(c, jc(s));
        if (s.must === undefined) return;
        /* a criterion of the need turned must-have or nice-to-have in the popup */
        const inM = m.musts.includes(c);
        if (c.must && !inM) {
          const i = m.scored.indexOf(c);
          if (i >= 0) m.scored.splice(i, 1);
          m.musts.push(c);
        } else if (!c.must && inM) {
          m.musts.splice(m.musts.indexOf(c), 1);
          m.scored.push(c);
          delete c.must;
          if (m.S.w[c.id] == null) m.S.w[c.id] = 10;
        }
      });
      if (!XX.critSample || XX.critSample())
        (S._rm || []).forEach(id => {
          if (C.base[0].some(c => c.id === id)) drop(m, id);
        });
      if (XX.critOf)
        m.crit
          .filter(c => c.isNew)
          .forEach(c => {
            if (!C.added.includes(c)) C.added.push(c);
            C.orig.set(c.id, snap(c));
          });
      else
        (S._add || []).forEach(o => {
          if (!o || !o.id || m.crit.some(x => x.id === o.id)) return;
          const c = jc(o);
          m.crit.push(c);
          (c.must ? m.musts : m.scored).push(c);
          C.added.push(c);
          C.orig.set(c.id, snap(c));
          if (!c.must && m.S.w[c.id] == null) m.S.w[c.id] = 10;
        });
      C.mine = (S._mine || []).map(x => jc(x));
      m.apply();
    }
    /* One redraw that keeps the place: the scroll of the page, the scroll of the two profiles, and no entrance animation for a change in place. */
    /* addwin: the add window is shared with the Criteria step of a new need; while a host (that step) holds it, a redraw is the host's */
    let HOST = null;
    const again = (K, quiet, fresh) => {
      if (HOST) {
        const h = HOST;
        if (!C.pop || !C.pop.host) HOST = null;
        return h.redraw();
      }
      const root = document.querySelector("#view .scr"),
        pa = root && root.querySelector('[data-s-pane="a"]'),
        pb = root && root.querySelector('[data-s-pane="b"]'),
        ad = root && root.querySelector(".o01adr");
      C.top = root ? root.scrollTop : 0;
      C.adt = ad ? ad.scrollTop : 0;
      C.keep = !fresh;
      C.quiet = !!quiet && !fresh;
      C.sc = !fresh && pa && pb ? [pa.scrollTop, pb.scrollTop] : null;
      K.redraw();
    };

    /* ---------------- the criteria ---------------- */
    function searchStrip(K, X) {
      const set = X.groups.filter(g => g.inc.length || g.exc.length),
        rest = X.groups.length - set.length;
      return `<section class="card o01ys"><div class="o01dh"><b>Search criteria</b><span class="chip sm">No weight</span><small></small><span class="chip sm">${K.ic("search")}${APPSERVICE.searchHead}</span><span class="chip sm">${K.ic("database")}CRM</span><a class="lnk" data-go="o01-search" data-arg="state=manual">Edit</a></div>
      <div class="o01ysg">${set.map(g => `<div><span>${K.ic(g.ic)}${g.l}</span>${g.inc.map(v => `<span class="chip sm">${K.esc(v)}</span>`).join("")}${g.exc.map(v => `<span class="chip sm x">${K.ic("ban")}${K.esc(v)}</span>`).join("")}</div>`).join("")}${rest > 0 ? `<a class="chip sm o01ymore" data-go="o01-search" data-arg="state=manual">${K.ic("plus")}${rest} more fields</a>` : ""}</div></section>`;
    }
    const faces = (K, ps, k, sz) =>
      ps
        .slice(0, k)
        .map(p => K.av(p, sz))
        .join("") + (ps.length > k ? `<em class="num">+${ps.length - k}</em>` : "");
    /* The 0 to 10 line: the levels written for this criterion sit on it, each person sits at the value Moonshine read. */
    function track(K, m, c, top) {
      const by = {},
        has = new Set(c.lv.map(l => l.n));
      if (ok())
        top.forEach(p => {
          const v = m.read(p, c).v;
          (by[v] = by[v] || []).push(p);
        });
      return `<div class="o01cr-trk"><i class="o01cr-ln"></i>${[...Array(11).keys()].map(v => `<span class="o01cr-tk" style="left:${v * 10}%">${has.has(v) ? `<b class="num" style="${RAMP[v]}">${v}</b>` : `<i class="o01cr-tke" data-s-lvn="${v}" role="button" tabindex="0" aria-label="Add the level ${v}" data-tip="${v}: not written, read between its neighbours. Click to write it"></i>`}</span>`).join("")}
      ${Object.keys(by)
        .map(
          v =>
            `<span class="o01cr-fc ${v == 0 ? "l" : v == 10 ? "r" : ""}" style="left:${v * 10}%" data-tip="${by[v].length} of the ${top.length} people are read at ${v}">${faces(K, by[v], 2, 20)}</span>`
        )
        .join("")}</div>`;
    }
    /* One level: its number, one text block (Enter makes a new paragraph), the people read inside its band. 0 and 10 stay. */
    function level(K, m, c, top, i) {
      const l = c.lv[i],
        hi = i < c.lv.length - 1 ? c.lv[i + 1].n - 1 : 10,
        ps = ok()
          ? top.filter(p => {
              const v = m.read(p, c).v;
              return v >= l.n && v <= hi;
            })
          : [],
        end = l.n === 0 || l.n === 10;
      return `<div class="o01cr-lv"><b class="num" style="${RAMP[l.n]}" data-tip="${hi > l.n ? `This text covers a reading of ${l.n} to ${hi}` : `This text covers a reading of ${l.n}`}">${l.n}</b>
      <div class="o01cr-tx o01e" contenteditable="true" spellcheck="false" data-s-ed="lv" data-i="${i}" data-ph="Say what a ${l.n} looks like on a profile">${K.esc(l.t)}</div>
      <span class="o01cr-f" data-tip="${ps.length} of the ${top.length} people are read from ${l.n}${hi > l.n ? " to " + hi : ""}">${ps.length ? faces(K, ps, 3, 20) : `<small>${ok() ? "No one" : "No score yet"}</small>`}</span>
      <span class="a">${end ? `<i class="o01cr-lock" data-tip="0 and 10 stay: they are the two ends of the scale">${K.ic("lock")}</i>` : `<button class="o01x" data-s-rmlv="${i}" data-tip="Remove this level" aria-label="Remove the level ${l.n}">${K.ic("x")}</button>`}</span></div>`;
    }
    /* The same three steps on the main page and in the add sheet: 1 definition, 2 how Moonshine assesses it, 3 the scale (or yes, unsure or no). */
    function steps(K, m, c, top, sheet, must) {
      const id = c.id,
        op = sheet ? null : (C.sec[id] = C.sec[id] || new Set(["as"])),
        on = s => sheet || op.has(s);
      const sh = (n, s, t, meta) =>
        sheet || !s
          ? `<div class="o01cr-sh"><b>${t}</b>${meta}</div>`
          : `<button class="o01cr-sh" data-s-sec="${s}"><b>${t}</b>${meta}<span class="sp"></span>${K.ic(on(s) ? "chevron-up" : "chevron-down")}</button>`;
      const src = c.edited
        ? ["pencil", "Edited by you"]
        : c.fromRound
          ? ["scale", "Rewritten from your reasons"]
          : c.isNew
            ? ["sparkles", "Draft written by " + APPBRAND.name]
            : sheet
              ? ["sparkles", "Draft written by " + APPBRAND.name]
              : ["sparkles", `Written by ${APPBRAND.name} from the need`];
      const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(n => !c.lv || !c.lv.some(l => l.n === n));
      const s1 = `<div class="o01cr-st on">${sh(1, "", "Definition", `<span class="sp"></span><span class="o01ysrc">${K.ic(src[0])}${K.esc(src[1])}</span>${c.edited && !sheet ? `<button class="btn xs" data-s-reset>${K.ic("rotate-ccw")}Reset</button>` : ""}${sheet ? "" : `<button class="btn xs" data-s-rmc ${!c.must && m.scored.length < 2 ? "disabled" : ""} data-tip="Remove this criterion from the need">${K.ic("trash-2")}Remove</button>`}`)}
      <p class="o01yf o01cr-def" contenteditable="true" spellcheck="false" data-s-ed="def" data-ph="Say what this criterion means for this need">${K.esc(c.def)}</p></div>`;
      const s2 = `<div class="o01cr-st ${on("as") ? "on" : ""}">${sh(2, "as", "How " + K.esc(APPBRAND.name) + " assesses it", `<small>${c.assess.length} rule${c.assess.length === 1 ? "" : "s"} · ${c.keys.length} keyword${c.keys.length === 1 ? "" : "s"}</small>`)}
      ${
        on("as")
          ? `<div class="o01cr-as"><div><ol class="o01yas">${c.assess.map((a, i) => `<li><span class="o01e" contenteditable="true" spellcheck="false" data-s-ed="as" data-i="${i}" data-ph="A rule ${K.esc(APPBRAND.name)} follows when it reads a profile">${K.esc(a)}</span><button class="o01x" data-s-rmas="${i}" data-tip="Remove this rule">${K.ic("x")}</button></li>`).join("")}</ol>
          <button class="btn xs o01yar" data-s-addas>${K.ic("plus")}Add a rule</button></div>
        <div><div class="o01cr-kl">Keywords that point to it</div><div class="o01sg">${c.keys.map((k, i) => `<span class="chip sm o01kc">${K.esc(k)}<button class="o01x" data-s-rmkey="${i}" data-tip="Remove">${K.ic("x")}</button></span>`).join("")}<label class="o01kin">${K.ic("plus")}<input data-s-key placeholder="Add a keyword"></label></div></div></div>`
          : `<p class="o01cr-pv">${c.assess.map((a, i) => `<b class="num">${i + 1}</b>${K.esc(a)}`).join("<i></i>")}</p>`
      }</div>`;
      const dm = sheet ? "" : ruleBlock(K, m, c);
      if (must)
        return `<div class="o01cr-steps">${s1}${s2}${dm}<div class="o01cr-st on">${sh(3, "", "Yes, unsure or no", "")}<div class="o01adm">${K.ic("shield")}<span>${K.esc(APPBRAND.name)} answers yes, unsure or no, each with how sure it is. A person leaves the list only on a sure no.</span></div></div></div>`;
      const s3 = `<div class="o01cr-st ${on("sc") ? "on" : ""}">${sh(3, "sc", "Scale from 0 to 10", `<small>${c.lv.length} levels written</small>`)}
      <div class="o01cr-sb">${track(K, m, c, top)}${
        on("sc")
          ? `<div class="o01cr-lvs">${c.lv.map((_, i) => level(K, m, c, top, i)).join("")}</div>
        <div class="o01cr-addl">${
          C.lvp === id
            ? `<span class="o01cr-q">Add the level</span>${free.map(n => `<button class="o01cr-nb num" style="${RAMP[n]}" data-s-lvn="${n}">${n}</button>`).join("")}<span class="sp"></span><button class="btn xs" data-s-lvp>Cancel</button>`
            : `<button class="btn xs" data-s-lvp ${free.length ? "" : "disabled"}>${K.ic("plus")}Add a level</button><small>Each level is one text. Enter starts a new paragraph.</small>`
        }</div>`
          : ""
      }</div></div>`;
      return `<div class="o01cr-steps">${s1}${s2}${dm}${s3}</div>`;
    }
    /* How Moonshine computes it: the rule of the criterion in decide.js (no AI). Words of a group are joined by OR, groups by AND or OR,
     a nice-to-have turns the number into points by IF steps, a must-have passes at its pass line. An edit writes X.model.rules[c.id]
     and saves "rules". A rule never edited is derived from the words of the criterion: it carries the mark "sample", like the step values. */
    function ruleBlock(K, m, c) {
      if (!m.ruleOf || !AppDecide) return "";
      const R = m.ruleOf(c),
        own = !!(m.rules && m.rules[c.id]),
        DEC = AppDecide,
        smp = t => `<em class="o01cr-smp" data-tip="${t}">sample</em>`;
      const parts = (R.parts || [])
        .map((pt, pi) => {
          const head = `<div class="o01cr-dms">${K.ic("calculator")}<span>${K.esc(DEC.sentence(pt))}</span></div>`;
          if (pt.kind !== "calc") return head;
          const gw = ["years", "found", "flag"].includes(pt.measure || "years");
          const gs = (pt.groups || [])
            .map(
              (g, gi) =>
                `${gi ? `<button class="o01cr-dmj" data-cr-join="${pi}" data-tip="Groups joined by AND or by OR. Click to change">${pt.join === "or" ? "OR" : "AND"}</button>` : ""}<span class="o01cr-dmg">${g.not ? `<b class="o01cr-dmn">NOT</b>` : ""}${(g.words || []).map((w, wi) => `${wi ? `<i>or</i>` : ""}<span class="chip sm">${K.esc(w)}<button class="o01x" data-cr-rmw="${pi}:${gi}:${wi}" data-tip="Remove this word">${K.ic("x")}</button></span>`).join("")}<input class="o01cr-dmi" data-cr-addw="${pi}:${gi}" placeholder="or a word" spellcheck="false"></span>`
            )
            .join("");
          const words = gw
            ? `<div class="o01cr-dmw">${gs}<button class="btn xs" data-cr-addg="${pi}">${K.ic("plus")}Add a group</button></div>`
            : "";
          const line = c.must
            ? `<div class="o01cr-dml"><span>${K.esc(leastLine(pt))}</span></div>`
            : (pt.steps || []).length
              ? `<div class="o01cr-dml"><span>${K.esc(countsLine(pt))}</span></div>`
              : "";
          return head + words + line;
        })
        .join("");
      return `<div class="o01cr-dm" data-cr-rule="${c.id}"><div class="o01cr-dmh"><b>How ${K.esc(APPBRAND.name)} computes it</b><span class="chip sm">${K.ic("calculator")}No AI</span>${own ? "" : smp("Derived from the words of the criterion until you edit it")}</div>${parts}</div>`;
    }
    /* The rule of a criterion, made editable: a derived rule is copied into X.model.rules first. */
    function ruleW(m, c) {
      if (!m.rules[c.id]) m.rules[c.id] = jc(m.ruleOf(c));
      return m.rules[c.id];
    }
    function ruleSaved(K, m) {
      m.apply();
      if (live()) XX.save("rules");
      again(K, true);
    }
    function row(K, m, c, top) {
      const vals = ok() ? top.map(p => m.read(p, c)) : [],
        fresh = c.isNew
          ? `<span class="pill t-info">New</span><em class="o01cr-smp" data-tip="This criterion is computed on the sample profiles of the need">sample</em>`
          : "",
        open = C.open.has(c.id);
      const body = open
        ? `<div class="o01cr-body" data-s-edit="${c.id}">${steps(K, m, c, top, false, !!c.must)}</div>`
        : "";
      if (c.must) {
        const y = vals.filter(r => r.status === "met" || r.status === "probable").length,
          u = vals.filter(r => r.status === "not_stated").length;
        return `<div class="o01yr must o01cr-m ${open ? "on" : ""}" data-s-crit="${c.id}"><span class="tile sm t-ink">${K.ic(c.ic)}</span><div class="t"><b>${K.esc(c.name)}${fresh}</b><small data-s-line>${K.esc(c.def)}</small></div>${ok() ? `<span class="o01yd"><b class="num">${y}</b>yes<i></i><b class="num">${u}</b>unsure<i></i><b class="num">${vals.length - y - u}</b>sure no</span>` : `<span class="o01yd">${XX.noScore(20)}</span>`}${K.ic(open ? "chevron-up" : "chevron-down")}</div>${body}`;
      }
      const w = m.S.w[c.id],
        intr = c.type === "Intrinsic";
      return `<div class="o01yr ${open ? "on" : ""}" data-s-crit="${c.id}"><span class="tile sm ${intr ? "t-blue" : "t-soft"}">${K.ic(c.ic)}</span><div class="t"><b>${K.esc(c.name)}${intr ? `<span class="pill t-info">Intrinsic</span>` : ""}${fresh}</b><small data-s-line>${K.esc(c.def)}</small></div>
        <span class="o01yb" data-tip="Value read for each of the ${vals.length} people">${vals.map(r => `<i style="height:${Math.max(8, r.v * 10)}%;opacity:${(0.35 + r.sure * 0.65).toFixed(2)}"></i>`).join("")}</span>
        <label class="o01yw" data-tip="Weight in the score"><input type="range" min="5" max="80" step="1" value="${w}" data-s-w="${c.id}"><b class="num">${w}%</b></label>${K.ic(open ? "chevron-up" : "chevron-down")}</div>${body}`;
    }
    function weightsCard(K, m) {
      const cal =
          m.S.from === "team" && O01NNCAL && O01X && O01X.open
            ? O01NNCAL(O01X.open.client, O01X.open.clientTeam)
            : null,
        f = cal
          ? cal.k === "none"
            ? [cal.ic, "Starting weights, not calibrated", cal.s]
            : [cal.ic, cal.t, cal.s]
          : FROM[m.S.from] || FROM.team;
      const at =
          m.S.from === "round" && XX && XX.open && XX.open.calib && XX.open.calib.at
            ? new Date(XX.open.calib.at)
            : null,
        sub =
          at && !isNaN(at)
            ? `Calibrated on ${at.getDate()} ${at.toLocaleString("en-GB", { month: "long" })}`
            : String(f[2] || "").replace(/ with \d+ choices$/, "");
      return `<section class="card o01yc"><div class="o01yfrom"><span class="tile sm t-soft">${K.ic(f[0])}</span><div class="t"><b>${f[1]}</b><small data-cr-calwhen>${K.esc(sub)}</small></div></div>
      <div class="o01wl">${m.scored.map(c => `<div><span>${K.esc(c.name)}</span><i><u style="width:${wShare(m, c)}%"></u></i><b class="num">${Math.round(wShare(m, c))}%</b></div>`).join("")}</div>${wNote(K, m)}
      <div class="o01ybtn"><button class="btn pri" data-s-round>${K.ic("scale")}Calibrate</button></div>
      </section>`;
    }
    /* the person's line under the name in "How a score is computed" takes two lines at most; past two lines whole words leave its end
     and it ends in "…"; the full text stays in its tip. Measured on the drawn line (its height), nothing is stored. */
    function fitWho(root) {
      root.querySelectorAll(".o01ywho .t small[data-tip]").forEach(e => {
        const full = e.getAttribute("data-tip"),
          lh = parseFloat(getComputedStyle(e).lineHeight) || 16,
          two = () => e.getBoundingClientRect().height <= lh * 2 + 1;
        e.textContent = full;
        if (two()) return;
        const w = full.split(" ");
        for (let k = w.length - 1; k > 0; k--) {
          e.textContent =
            w
              .slice(0, k)
              .join(" ")
              .replace(/[\s,·&-]+$/, "") + "…";
          if (two()) return;
        }
      });
    }
    function example(K, m, top) {
      if (!top.length)
        return `<section class="card o01yc"><div class="mh"><h3>How a score is computed</h3></div><p class="muted" data-cr-nopeople>No person in this need yet: the score shows here with the first person.</p></section>`;
      const p = (C.pid && top.find(x => x.id === C.pid)) || top[C.p % top.length],
        allC = ok() && m.crit.every(c => m.read(p, c).computed);
      return `<section class="card o01yc"><div class="mh"><h3>How a score is computed</h3><span class="sp"></span><button class="btn icon sm" data-s-p="-1" data-tip="Previous person">${K.ic("chevron-left")}</button><button class="btn icon sm" data-s-p="1" data-tip="Next person">${K.ic("chevron-right")}</button></div>
      <div class="o01ywho">${K.av(p, 34)}<div class="t"><b>${K.esc(p.short)}</b><small data-tip="${K.esc(p.current)}">${K.esc(p.current)}</small></div>${ok() ? K.ring(p, 34) : XX.noScore(34)}</div>
      <div class="o01yx"><div class="th"><span>Criterion</span><span>Read</span><span>Read by</span><span>${allC ? "Result" : "Counts as"}</span><span>Weight</span><span>Points</span></div>
        ${!ok() ? `<div><span class="e muted">No score yet</span></div>` : ""}${
          !ok()
            ? ""
            : m.musts
                .map(c => {
                  const r = m.read(p, c);
                  const by = r.computed ? "computed" : pct(r.sure) + "%";
                  return `<div><span class="e">${K.esc(c.name)}</span><span>${yn(r)}<small class="o01cr-rb2">${by}</small></span><span class="num">${by}</span><span class="m ${r.status === "not_met" ? "out" : ""}">${r.status === "not_met" ? "out of the list" : "stays in the list"}</span></div>`;
                })
                .join("")
        }
        ${
          !ok()
            ? ""
            : m.scored
                .map(c => {
                  const r = m.read(p, c);
                  const by = r.computed ? "computed" : pct(r.sure) + "%";
                  return `<div><span class="e">${K.esc(c.name)}</span><span class="num">${r.v}/10<small class="o01cr-rb2">${by}</small></span><span class="num">${by}</span><span class="num">${m.counts(p, c).toFixed(1)}</span><span class="num">${Math.round(wShare(m, c))}%</span><span class="num b">${((m.pts(p, c) * 100) / (wTot(m) || 1)).toFixed(1)}</span></div>`;
                })
                .join("")
        }
        <div class="sum"><span>Score</span><span></span><span></span><span></span><span class="num">100%</span><span class="num b" data-s-score>${ok() ? m.score(p) : "–"}</span></div></div>
      ${ok() ? wNote(K, m) : ""}<p class="o01yform">${allC ? "<b>Result</b> = the value the formula computes<br>Points = weight × result ÷ 10." : `<b>Counts as</b> = sure × value + (1 − sure) × ${m.S.neutral}<br><b>Points</b> = share of the weight × counts as ÷ 10`}</p></section>`;
    }

    /* ---------------- adding a criterion ---------------- */
    const newAdd = (way, pick) => ({
      way,
      pick,
      kind: (FDR[pick] || {}).kind || "scored",
      w: 15,
      name: "",
      say: "",
      drafted: false,
      d: null
    });
    const mk = o => ({
      id: "draft",
      name: o.name,
      type: o.type,
      ic: o.ic,
      src: o.src,
      def: o.def,
      assess: [...o.assess],
      keys: [...o.keys],
      lv: PICK.map(n => ({ n, t: o.scale[n] })),
      inferred: true
    });
    /* The draft the add sheet shows: every way ends on the same three steps, filled, editable. */
    function mkDraft(X, a) {
      if (a.way === "field") {
        const g = X.groups.find(x => x.id === a.pick);
        if (!g) return null;
        const d = FDR[g.id] || {};
        return mk({
          name: g.l,
          type: `${APPSERVICE.searchHead} field`,
          ic: g.ic,
          src: `Read from the field ${g.l} of the ${APPSERVICE.searchName}`,
          def: d.def || `What the profile shows for the field ${g.l}.`,
          assess: d.assess || [
            `The field ${g.l} of the profile`,
            "The same information in the role descriptions",
            "An old or vague entry counts for half"
          ],
          keys: (g.inc || []).slice(0, 6).map(String),
          scale: d.scale || LADDER
        });
      }
      if (a.way === "intr") {
        const l = libAll().find(x => x.id === a.pick);
        return l
          ? mk({
              name: l.name,
              type: "Intrinsic",
              ic: l.ic,
              src: l.mine ? "Your intrinsic, inferred from the whole profile" : "Inferred from the whole profile",
              def: l.def,
              assess: l.assess,
              keys: l.keys,
              scale: ILAD
            })
          : null;
      }
      if (!a.drafted || !a.name.trim() || !a.say.trim()) return null;
      return mk({
        name: a.name.trim(),
        type: "Your criterion",
        ic: "pen-line",
        src: `Drafted by ${APPBRAND.name} from your sentence`,
        def: a.say.trim(),
        assess: NEWR,
        keys: [],
        scale: ILAD
      });
    }
    const pref = () => AppStore.get("ui.criteria", { team: true }, 1);
    /* "Draft the criterion" asks the AI to read the need with the sentence of the person (POST ai/read-need). The sentence stays the definition;
     the AI gives the rules, the texts of the levels and a weight. When it is not reached, the sample draft stays with a note. */
    function askAI(K, X, a) {
      const d = a.d;
      if (!d) return;
      const need = (K.D.need && K.D.need.text) || openN(X).need,
        text = `${need}\n\nCriterion to add: ${a.name.trim()}. ${a.say.trim()}`;
      const done = () => {
        if (C.add === a && a.d === d) again(K, true);
      };
      /* With nostore=1 (seed data only, the click tests) no AI is called: the sample draft is shown with its note. */
      if (AppStore.off) {
        d.src = "AI not reached: sample shown";
        return;
      }
      d.src = "The AI is reading the need and your sentence";
      AppStore.ai("read-need", { text })
        .then(r => {
          const cs = r && Array.isArray(r.criteria) ? r.criteria : [],
            low = a.name.trim().toLowerCase(),
            c =
              cs.find(x =>
                String(x.name || "")
                  .toLowerCase()
                  .includes(low)
              ) || cs[cs.length - 1];
          if (!c) throw new Error("no criterion in the answer");
          const as = (Array.isArray(c.assess) ? c.assess : String(c.assess || "").split(/\n+|;\s*/))
            .map(x => String(x).trim())
            .filter(Boolean)
            .slice(0, 6);
          if (as.length) d.assess = as;
          const lv = (c.levels || [])
            .map(l => ({ n: Math.round(+l.score), t: String(l.text || "").trim() }))
            .filter(l => l.n >= 0 && l.n <= 10 && l.t);
          if (lv.length)
            d.lv.forEach(l => {
              const near = lv.reduce((b, x) => (Math.abs(x.n - l.n) < Math.abs(b.n - l.n) ? x : b));
              l.t = near.t;
            });
          if (+c.weight > 0) a.w = Math.max(5, Math.min(50, Math.round(+c.weight <= 1 ? +c.weight * 100 : +c.weight)));
          d.sample = r.sample === true; /* ai-sample-line: a sample answer is never said to be the AI's own */
          d.src = d.sample
            ? "Drafted from the need and your sentence"
            : lv.length
              ? "Drafted by the AI from the need and your sentence"
              : "Rules from the AI, levels: sample";
          done();
        })
        .catch(() => {
          d.src = "AI not reached: sample shown";
          done();
        });
    }
    /* The other weights shrink in proportion, the total stays 100. */
    function spread(m, w) {
      const tot = m.scored.reduce((s, c) => s + m.S.w[c.id], 0) || 1;
      let acc = 0;
      return m.scored.map((c, i) => {
        const nv = i === m.scored.length - 1 ? 100 - w - acc : Math.round((m.S.w[c.id] * (100 - w)) / tot);
        acc += nv;
        return [c, m.S.w[c.id], nv];
      });
    }
    function addNow(K, X, silent) {
      const a = C.add,
        m = X.model,
        d = a && a.d;
      if (!d) return;
      const name = (d.name || "").trim() || "New criterion";
      let k = 1;
      while (m.crit.some(x => x.id === "n" + k) || (X.critTaken && X.critTaken("n" + k))) k++;
      const c = {
        ...d,
        id: "n" + k,
        name,
        def: (d.def || "").trim() || name,
        assess: d.assess.filter(x => x.trim()),
        keys: [...d.keys],
        lv: d.lv.map(l => ({ ...l })),
        isNew: true
      };
      if (a.kind === "must") {
        c.must = true;
        c.ic = "shield-check";
        m.musts.push(c);
      } else {
        spread(m, a.w).forEach(([x, , nv]) => {
          m.S.w[x.id] = nv;
        });
        m.S.w[c.id] = a.w;
        m.scored.push(c);
        m.S.from = "hand";
      }
      C.orig.set(c.id, snap(c));
      C.open.add(c.id);
      C.sec[c.id] = new Set(["as"]);
      m.crit.push(c);
      C.added.push(c);
      C.add = null;
      C.nf = null;
      C.lvp = null;
      m.apply();
      saveW();
      saveSpec(m);
      if (!silent) K.toast(`${name} added. The ${K.P.length} scores are computed again.`);
    }
    function addSheet(K, X) {
      const a = C.add,
        m = X.model,
        d = a.d,
        top = ranked(K),
        all = libAll();
      const nf = C.nf
        ? `<div class="o01cr-nf o01adf"><b>New intrinsic</b><label class="o01in">${K.ic("type")}<input data-s-niname placeholder="Name, two or three words" value="${K.esc(C.nf.name)}"></label><textarea data-s-nisay rows="3" placeholder="What it means, in one sentence">${K.esc(C.nf.say)}</textarea>
        <div class="r"><button class="btn sm" data-s-newix>Cancel</button><button class="btn sm pri" data-s-newiok ${C.nf.name.trim() && C.nf.say.trim() ? "" : "disabled"}>${K.ic("plus")}Create the intrinsic</button></div></div>`
        : `<button class="o01cr-newi" data-s-newi>${K.ic("plus")}<span><b>New intrinsic</b><small>Saved for your team, for every need</small></span></button>`;
      const list =
        a.way === "field"
          ? `<div class="o01ado g2">${FLD.map(id => {
              const g = X.groups.find(x => x.id === id);
              return g
                ? `<button class="${a.pick === id ? "on" : ""}" data-s-apick="${id}">${K.ic(g.ic)}<span>${K.esc(g.l)}</span></button>`
                : "";
            }).join("")}</div>`
          : a.way === "intr"
            ? `${nf}<div class="o01ado">${all.map(l => `<button class="${a.pick === l.id ? "on" : ""}" data-s-apick="${l.id}">${K.ic(l.ic)}<span><b>${K.esc(l.name)}${l.mine ? `<em class="o01cr-yours">Yours</em>` : ""}</b><small>${K.esc(l.def)}</small></span></button>`).join("")}</div>`
            : `<div class="o01adf"><label class="o01in">${K.ic("type")}<input data-s-aname placeholder="Name, two or three words" value="${K.esc(a.name)}"></label><textarea data-s-asay rows="4" placeholder="What you look for, in one sentence">${K.esc(a.say)}</textarea><button class="btn sm pri" data-s-adraft ${a.name.trim() && a.say.trim() ? "" : "disabled"}>${K.ic("wand-sparkles")}${a.drafted ? "Draft again" : "Draft the criterion"}</button></div>`;
      const kind = `<div class="o01seg"><button class="${a.kind === "scored" ? "on" : ""}" data-s-akind="scored">Scored 0 to 10</button><button class="${a.kind === "must" ? "on" : ""}" data-s-akind="must">Must-have</button></div>`;
      const empty =
        a.way === "intr"
          ? [
              "Pick an intrinsic or create one",
              "Its definition, its rules and its five levels open here. You edit them before you add it."
            ]
          : [
              "Name it and say what you look for",
              K.esc(APPBRAND.name) +
                " drafts the definition, the rules and the five levels of the scale. You edit them before you add it."
            ];
      const right = !d
        ? `<div class="o01ade o01cr-emp">${K.ic("wand-sparkles")}<b>${empty[0]}</b><small>${empty[1]}</small><div class="o01cr-gh">${["Definition", "How " + K.esc(APPBRAND.name) + " assesses it", "Scale from 0 to 10", "Weight in the score"].map((l, i) => `<div><b>${l}</b><i style="width:${[78, 60, 88, 46][i]}%"></i></div>`).join("")}</div></div>`
        : `
      <div class="o01adh"><span class="tile ${d.type === "Intrinsic" ? "t-blue" : "t-soft"}">${K.ic(d.ic)}</span><div class="t"><input class="o01adn" data-s-aedn value="${K.esc(d.name)}" spellcheck="false"><small>${K.esc(d.type)} · ${K.esc(d.src)}</small>${d.sample && AiSampleLine ? AiSampleLine.html(true) : ""}</div>${kind}</div>
      <div class="o01cr-in" data-s-edit="draft">${steps(K, m, d, top, true, a.kind === "must")}</div>
      ${
        a.kind === "must"
          ? ""
          : `<div class="o01cr-wt"><div class="o01cr-sh"><b>Weight in the score</b></div><div class="o01adwt"><label class="o01yw"><input type="range" min="5" max="50" step="1" value="${a.w}" data-s-aw><b class="num">${a.w}%</b></label>
        <div class="o01wbar">${spread(m, a.w)
          .map(
            ([c, v, nv], i) =>
              `<span class="s${i % 4}" style="flex:${nv}" data-tip="${K.esc(c.name)}: ${v}% today, ${nv}% after"><em>${K.esc(c.name)}</em><strong class="num">${nv}%</strong></span>`
          )
          .join(
            ""
          )}<span class="new" style="flex:${a.w}" data-tip="The new criterion"><em>${K.esc(d.name)}</em><strong class="num">${a.w}%</strong></span></div></div></div>`
      }`;
      return `<div class="o01ov" data-s-addx><div class="o01sheet w-addc o01cr-shw"><header><span class="tile sm t-soft">${K.ic("list-plus")}</span><h2>Add a criterion</h2><span class="sp"></span><button class="btn icon sm" data-s-addx data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01adg"><div class="o01adl"><div class="o01lab">Start from</div>${WAYS.map(([id, ic, l, s]) => `<button class="o01adw ${a.way === id ? "on" : ""}" data-s-away="${id}"><span class="tile sm t-soft">${K.ic(ic)}</span><span><b>${l}</b><small>${K.esc(s)}</small></span></button>`).join("")}
          <div class="o01lab">${a.way === "field" ? `Fields of the ${APPSERVICE.searchName}` : a.way === "intr" ? `Intrinsics<span class="cntb">${all.length}</span>${C.mine.length ? `<span class="o01cr-lm">${C.mine.length} of yours</span>` : ""}` : "Your criterion"}</div>${list}</div>
        <div class="o01adr">${right}</div></div>
      <footer><span class="muted">${K.ic("refresh-cw")}The scores of the ${K.P.length} people are computed again when you add it.</span><span class="sp"></span><button class="btn" data-s-addx>Cancel</button><button class="btn pri" data-s-addok ${d ? "" : "disabled"}>${K.ic("plus")}Add criterion</button></footer></div></div>`;
    }
    /* A part is the shape of decide.js. The popup edits
     X.model.rules[c.id] and the criterion's own fields; Save writes them with the saves of this screen. No AI: "Write the formula" uses
     fixed rules, marked as a sample. */
    let GK = null;
    const gic = n => GK.ic(n),
      gesc = s => GK.esc(s == null ? "" : s);
    const DEC16 = () => AppDecide;
    const SEC16 = () => DEC16().SEC,
      SECK16 = () => Object.keys(SEC16()),
      LEVEL16 = () => DEC16().LEVEL,
      AZ = "ABCDEFGH",
      R11 = [...Array(11).keys()];
    const MEAS = {
      years: { label: "the years of the roles that match", short: "years in matching roles", cond: 1, secs: 0 },
      total: { label: "the years of every role", short: "total years", cond: 0, secs: 0 },
      found: { label: "how many of these are found", short: "number found", cond: 1, secs: 1 },
      flag: { label: "true or false", short: "true or false", cond: 1, secs: 1 },
      level: { label: "the seniority level", short: "seniority level", cond: 0, secs: 0 }
    };
    const DEF16 = {
      years: [
        3,
        [
          [0, 0],
          [1, 3],
          [3, 6],
          [5, 8],
          [8, 10]
        ]
      ],
      total: [
        5,
        [
          [0, 0],
          [3, 3],
          [5, 6],
          [8, 8],
          [12, 10]
        ]
      ],
      found: [
        1,
        [
          [0, 0],
          [1, 5],
          [2, 10]
        ]
      ],
      flag: [
        1,
        [
          [0, 0],
          [1, 10]
        ]
      ],
      level: [
        2,
        [
          [0, 0],
          [1, 4],
          [2, 7],
          [3, 9],
          [4, 10]
        ]
      ]
    };
    const ST16 = a => a.map(([at, s]) => ({ at, s })),
      G16 = (...w) => ({ words: w }),
      NG16 = (...w) => ({ words: w, not: true });
    const CP = (measure, groups, x = {}) => ({
      kind: "calc",
      on: true,
      measure,
      secs: [],
      groups,
      join: "and",
      min: DEF16[measure][0],
      steps: ST16(DEF16[measure][1]),
      share: 50,
      ...x
    });
    const AP = (key, secs, ask, levels, x = {}) => ({
      kind: "read",
      on: true,
      key,
      secs,
      only: false,
      ask,
      yes: "",
      levels: levels.map(([s, t]) => ({ s, t })),
      share: 50,
      ...x
    });
    /* The levels of a judged part go from 1 to 10 (the decision model answers a whole number from 1 to 10; owner signed the judge's lines).
     A new judged part starts at 1, 3, 5, 7, 10. Computed parts and the result of a criterion keep 0 to 10. */
    const L3 = [
      [1, "No sign of it"],
      [3, "A weak sign"],
      [5, "Some evidence"],
      [7, "Clear evidence"],
      [10, "Clear and repeated evidence"]
    ];
    /* A level text saved at 0 moves to 1; when 1 has a text already, the text of 0 joins it. */
    const lv110 = lv => {
      const out = (lv || []).filter(l => l.s >= 1).map(l => ({ s: Math.min(10, Math.round(l.s)), t: l.t })),
        z = (lv || []).filter(l => l.s < 1 && String(l.t || "").trim());
      z.forEach(l => {
        const one = out.find(x => x.s === 1);
        if (one) one.t = [one.t, l.t].filter(x => String(x || "").trim()).join(" ");
        else out.push({ s: 1, t: l.t });
      });
      return out.sort((a, b) => a.s - b.s);
    };
    const mk16 = (name, type, parts, x = {}) => ({
      id: "",
      name,
      desc: "",
      type,
      w: 15,
      parts,
      mix: "avg",
      gate: "all",
      rules: [],
      keep: true,
      ...x
    });
    const TPL = [
      [
        "years",
        "Years in a kind of role",
        "Sums the years of the roles that match your words",
        "sigma",
        "calc",
        () => mk16("Years in a kind of role", "nice", [CP("years", [G16()])])
      ],
      [
        "total",
        "Total years of experience",
        "Sums the years of every role",
        "sigma",
        "calc",
        () => mk16("Total years of experience", "nice", [CP("total", [])])
      ],
      [
        "found",
        "Words on the profile",
        "Counts which of your words are found, where you choose",
        "hash",
        "calc",
        () => mk16("Words on the profile", "nice", [CP("found", [G16()])])
      ],
      [
        "flag",
        "True or false",
        "Languages, a place, a degree: all of these, or any",
        "toggle-right",
        "calc",
        () => mk16("Languages spoken", "must", [CP("flag", [G16("French"), G16("Dutch")], { secs: ["lang"] })])
      ],
      [
        "level",
        "Seniority level",
        "Reads the level of the current role",
        "trending-up",
        "calc",
        () => mk16("Seniority level", "must", [CP("level", [])])
      ],
      [
        "read",
        "A judgement in your words",
        "The decision model reads the sections you tick and answers your question",
        "sparkles",
        "read",
        () => mk16("A judgement in your words", "nice", [AP("new", ["exp"], "", L3)])
      ],
      [
        "mix",
        "Years plus a judgement",
        "A computed number and a judgement, added up",
        "layers",
        "mix",
        () => mk16("Years plus a judgement", "nice", [CP("years", [G16()]), AP("new", ["exp"], "", L3)])
      ],
      [
        "filt",
        "A judgement on chosen roles",
        "A computed rule picks the roles; the decision model judges only those",
        "filter",
        "mix",
        () =>
          mk16(
            "A judgement on chosen roles",
            "nice",
            [CP("years", [G16()]), AP("new", ["exp"], "", L3, { only: true })],
            { mix: "max" }
          )
      ]
    ];
    /* A saved part may miss fields the editor shows: they get the defaults of the design, the rule computes the same. */
    const normPart = p =>
      p.kind === "read"
        ? (q => ({ ...q, levels: lv110(q.levels) }))({
            on: true,
            secs: ["exp"],
            only: false,
            ask: "",
            yes: "",
            levels: L3.map(([s, t]) => ({ s, t })),
            share: 50,
            ...jc(p)
          })
        : (() => {
            const ms = MEAS[p.measure] ? p.measure : "years";
            return {
              on: true,
              secs: [],
              groups: [],
              join: "and",
              min: DEF16[ms][0],
              steps: ST16(DEF16[ms][1]),
              share: 50,
              ...jc(p),
              measure: ms
            };
          })();
    const toDraft = (m, c) => {
      const R = m.ruleOf(c) || { parts: [] };
      return {
        id: c.id,
        name: c.name || "",
        desc: c.def || "",
        type: c.must ? "must" : "nice",
        w: c.must ? 15 : m.S.w[c.id] || 15,
        parts: (R.parts || []).map(normPart),
        mix: R.mix || "avg",
        gate: R.gate || "all",
        rules: jc(R.rules || []),
        keep: false
      };
    };
    /* the computation (decide.js) on the first person of the need */
    const ws16 = g => (g.words || []).map(w => String(w).trim()).filter(Boolean);
    /* A criterion as saved: data.js's reading, with the judge's saved readings. A draft changed in the popup: the rule engine on the draft. */
    const res16 = (c, p) => {
      const X = XX,
        sc = X && c.id && X.model.crit.find(x => x.id === c.id);
      if (
        sc &&
        p &&
        JSON.stringify((X.model.ruleOf(sc).parts || []).map(normPart)) === JSON.stringify(c.parts) &&
        (X.model.ruleOf(sc).gate || "all") === (c.gate || "all") &&
        (X.model.ruleOf(sc).mix || "avg") === (c.mix || "avg") &&
        JSON.stringify(X.model.ruleOf(sc).rules || []) === JSON.stringify(c.rules || [])
      ) {
        const r = X.model.read(p, sc).r;
        if (r) return r;
      }
      return DEC16().crit(c, p, { readings: (p && p.readings) || {} });
    };
    const live16 = c => c.parts.map((pt, i) => ({ pt, i })).filter(x => x.pt.on !== false);
    const kw = t => `<span class="k">${t}</span>`,
      wd = w => `<span class="wd">${gesc(w)}</span>`;
    const grpH = (g, solo) =>
      `${g.not ? kw("NOT") + " " : ""}<span class="gp">${solo && !g.not ? "" : "("}${ws16(g).map(wd).join(` <span class="o">OR</span> `)}${solo && !g.not ? "" : ")"}</span>`;
    const gsOf = pt => (pt.groups || []).filter(g => ws16(g).length);
    const logicH = pt => {
      const gs = gsOf(pt);
      return gs.length
        ? gs
            .map(g => grpH(g, gs.length === 1 && ws16(g).length === 1))
            .join(` <span class="o j">${pt.join === "or" ? "OR" : "AND"}</span> `)
        : `<em>no word yet</em>`;
    };
    const secsH = pt =>
      !(pt.secs || []).length || pt.secs.length === SECK16().length
        ? "the whole profile"
        : pt.secs.map(s => SEC16()[s]).join(", ");
    const yearsBefore = (c, pt) =>
      c.parts.slice(0, c.parts.indexOf(pt)).find(x => x.kind === "calc" && x.on !== false && x.measure === "years");
    const fx16 = (pt, c) =>
      pt.kind === "read"
        ? `${kw("JUDGE")} ${secsH(pt)}${pt.only && yearsBefore(c, pt) ? ` ${kw("ONLY")} the roles kept by ${AZ[c.parts.indexOf(yearsBefore(c, pt))]}` : ""}`
        : {
            years: `${kw("SUM YEARS")} of roles ${kw("WHERE")} ${logicH(pt)}`,
            total: `${kw("SUM YEARS")} of every role`,
            level: `${kw("LEVEL")} of the current role`,
            found: `${kw("COUNT")} of ${
              gsOf(pt)
                .map(g => grpH(g, ws16(g).length === 1))
                .join(", ") || "<em>no word yet</em>"
            } ${kw("IN")} ${secsH(pt)}`,
            flag: `${logicH(pt)} ${kw("IN")} ${secsH(pt)}`
          }[pt.measure];
    const atL = (pt, at) =>
      pt.measure === "years" || pt.measure === "total"
        ? `${at} y`
        : pt.measure === "level"
          ? LEVEL16()[at] || ""
          : pt.measure === "flag"
            ? at
              ? "true"
              : "false"
            : `${at} found`;
    const sorted16 = pt =>
      [...(pt.kind === "read" ? pt.levels.map(l => ({ at: l.s, s: l.s, t: l.t })) : pt.steps)].sort(
        (a, b) => a.at - b.at
      );
    const MIX16 = {
      avg: ["Average", "AVERAGE"],
      min: ["Lowest", "LOWEST"],
      max: ["Highest", "HIGHEST"],
      w: ["Weighted", "WEIGHTED"]
    };
    const CMPS = { lt: "<", le: "≤", eq: "=", ge: "≥", gt: ">" },
      ACTS = { cap: "the score is at most", zero: "the score is 0", floor: "the score is at least" };
    const factL = (c, on) =>
      on === "total"
        ? "total years"
        : on === "level"
          ? "seniority level"
          : c.parts[+on]
            ? `${AZ[+on]}, ${c.parts[+on].kind === "read" ? "the level the decision model gives" : MEAS[c.parts[+on].measure].short}`
            : "?";
    const ruleH = (c, r) =>
      `${kw("IF")} ${gesc(factL(c, r.on))} ${CMPS[r.cmp] || "<"} ${r.on === "level" ? LEVEL16()[r.n] || r.n : r.n} ${kw("THEN")} ${c.type === "must" ? "the person fails" : (ACTS[r.act] || ACTS.cap) + (r.act === "zero" ? "" : " " + r.v)}`;
    const kindIc = pt => gic(pt.kind === "read" ? "sparkles" : "calculator");
    const othersW = c =>
      XX ? XX.model.scored.filter(x => x.id !== c.id).reduce((a, x) => a + (XX.model.S.w[x.id] || 0), 0) : 0;
    function typeEd(c) {
      const nice = c.type === "nice",
        tot = othersW(c) + (nice ? c.w : 0);
      return `<div class="ty"><button class="ty-o must${nice ? "" : " on"}" data-a="type" data-v="must">${gic("shield-check")}<span><b>Must-have</b><small>A gate. The person passes or fails. A fail removes the person from the list. It gives no points.</small></span></button>
      <button class="ty-o nice${nice ? " on" : ""}" data-a="type" data-v="nice">${gic("gauge")}<span><b>Nice-to-have</b><small>Points. It scores 0 to 10. Its weight sets its share of the match score.</small></span></button>
      ${nice ? `<div class="wt"><span>Weight</span><button data-a="w" data-v="-5" aria-label="Less weight">−</button><b data-cr-w>${c.w}</b><button data-a="w" data-v="5" aria-label="More weight">+</button><em>${Math.round((c.w / (tot || 1)) * 100)}% of the match</em></div>` : `<div class="wt off"><em>no weight: it is a gate</em></div>`}</div>`;
    }
    const secChips = (pt, i) =>
      `<span class="cks">${SECK16()
        .map(
          s =>
            `<button class="ck${pt.secs.includes(s) ? " on" : ""}" data-a="sec" data-i="${i}" data-v="${s}">${gic(pt.secs.includes(s) ? "check-square" : "square")}${SEC16()[s]}</button>`
        )
        .join(
          ""
        )}${pt.kind === "calc" ? `<small>${pt.secs.length ? "" : "none ticked = the whole profile"}</small>` : ""}</span>`;
    function condEd(pt, i) {
      const found = pt.measure === "found",
        lead =
          pt.measure === "years"
            ? "A role counts when"
            : found
              ? gesc(APPBRAND.name) + " counts how many of these lines it finds"
              : "It is true when";
      const seg = found
        ? ""
        : `<span class="seg2"><button class="${pt.join !== "or" ? "on" : ""}" data-a="joinset" data-i="${i}" data-v="and">all</button><button class="${pt.join === "or" ? "on" : ""}" data-a="joinset" data-i="${i}" data-v="or">any</button></span><span class="w">of these lines ${pt.join === "or" ? "is" : "are"} true</span>`;
      return `<div class="cond${pt.groups.length > 4 ? " many" : ""}"><div class="cond-h"><span class="w">${lead}</span>${seg}</div>${pt.groups
        .map(
          (
            g,
            j
          ) => `${j && !found ? `<button class="jn" data-a="join" data-i="${i}" title="Click to switch between AND and OR">${pt.join === "or" ? "OR" : "AND"}</button>` : ""}
      <div class="cg">${found ? `<span class="neg fix">finds</span>` : `<button class="neg${g.not ? " on" : ""}" data-a="gnot" data-i="${i}" data-j="${j}" title="Click to switch between mentions and does not mention">${g.not ? "does NOT mention" : "mentions"}</button>`}<span class="chips">${ws16(
        g
      )
        .map(
          (w, k) =>
            `${k ? '<em class="or">or</em>' : ""}<span class="chip">${gesc(w)}<button data-a="kwx" data-i="${i}" data-j="${j}" data-v="${k}" aria-label="Remove ${gesc(w)}">${gic("x")}</button></span>`
        )
        .join(
          ""
        )}<input class="kw" data-in="kw" data-i="${i}" data-j="${j}" data-fid="kw-${i}-${j}" placeholder="${ws16(g).length ? "or another word" : "type a word, press Enter"}"></span>${pt.groups.length > 1 ? `<button class="x" data-a="grm" data-i="${i}" data-j="${j}" aria-label="Remove this line">${gic("x")}</button>` : ""}</div>`
        )
        .join("")}
      <button class="mini wide" data-a="gadd" data-i="${i}">${gic("plus")}${found ? "another line to count" : `${pt.join === "or" ? "OR" : "AND"} another line`}</button></div>`;
    }
    function calcEd(pt, i) {
      const m = MEAS[pt.measure];
      return `<div class="pe calc" data-part="${i}" data-kind="calc"><div class="pe-l"><span class="w">${gesc(APPBRAND.name)} computes</span><select class="sel" data-ch="measure" data-i="${i}" aria-label="What ${gesc(APPBRAND.name)} computes">${Object.entries(
        MEAS
      )
        .map(([k, v]) => `<option value="${k}"${k === pt.measure ? " selected" : ""}>${v.label}</option>`)
        .join("")}</select>${m.secs ? `<span class="w">in</span>${secChips(pt, i)}` : ""}</div>
      ${m.cond ? condEd(pt, i) : ""}</div>`;
    }
    function readEd(pt, i, c) {
      const yb = yearsBefore(c, pt);
      return `<div class="pe read" data-part="${i}" data-kind="read"><div class="pe-l"><span class="w">The decision model reads</span>${secChips(pt, i)}</div>
      ${yb ? `<div class="pe-l"><button class="ck only${pt.only ? " on" : ""}" data-a="only" data-i="${i}">${gic(pt.only ? "check-square" : "square")}${gic("filter")}only the roles kept by ${AZ[c.parts.indexOf(yb)]}, the computed rule</button><span class="w sml">The decision model reads less. A person with no kept role gets 0 and is not judged.</span></div>` : ""}
      <textarea class="ask" rows="2" data-in="ask" data-i="${i}" data-fid="ask-${i}" placeholder="The question the decision model answers, for example: can the person lead a negotiation alone?">${gesc(pt.ask)}</textarea></div>`;
    }
    function scaleEd(pt, i, c) {
      if (c.type === "must") {
        if (pt.kind === "read")
          return `<div class="gt"><span class="w">Passes when the decision model answers yes. Yes means</span><input class="txt" data-in="yes" data-i="${i}" data-fid="yes-${i}" value="${gesc(pt.yes)}" placeholder="what counts as yes"></div>`;
        if (pt.measure === "flag") return `<div class="gt"><span class="w">Passes when it is true.</span></div>`;
        if (pt.measure !== "flag")
          return `<div class="gt" data-cr-ro><span class="w">${gesc(leastLine(pt))}</span></div>`;
        if (pt.measure === "level")
          return `<div class="gt"><span class="w">Passes at</span><select class="sel" data-ch="minlv" data-i="${i}">${LEVEL16()
            .map((l, k) => `<option value="${k}"${k === pt.min ? " selected" : ""}>${l}</option>`)
            .join("")}</select><span class="w">or above</span></div>`;
        return `<div class="gt"><span class="w">Passes at</span><input class="num" data-in="min" data-i="${i}" data-fid="min-${i}" value="${pt.min}" aria-label="Minimum"><span class="w">${pt.measure === "found" ? "found or more" : "years or more"}</span></div>`;
      }
      const lv = [...pt.levels].sort((a, b) => a.s - b.s),
        free = R11.filter(n => n >= 1 && !lv.some(l => l.s === n));
      return `<div class="lv">${lv.map(l => `<div class="lvr"><b class="n">${l.s}</b><input class="txt" data-in="lv" data-i="${i}" data-j="${l.s}" data-fid="lv-${i}-${l.s}" value="${gesc(l.t)}" placeholder="What earns ${l.s}">${l.s <= 1 || l.s === 10 ? "" : `<button class="x" data-a="lvrm" data-i="${i}" data-v="${l.s}" aria-label="Remove level ${l.s}">${gic("x")}</button>`}</div>`).join("")}${free.length ? `<div class="addlv"><span>Add a level</span>${free.map(n => `<button class="mini" data-a="lvadd" data-i="${i}" data-v="${n}">${n}</button>`).join("")}</div>` : ""}</div>`;
    }
    function mixEd(c) {
      const l = live16(c);
      if (l.length < 2) return "";
      if (c.type === "must")
        return `<div class="mix"><span class="w">The person passes when</span><span class="seg2"><button class="${c.gate !== "any" ? "on" : ""}" data-a="gate" data-v="all">every part passes</button><button class="${c.gate === "any" ? "on" : ""}" data-a="gate" data-v="any">one part passes</button></span></div>`;
      return `<div class="mix"><span class="w">The parts add up by</span><span class="seg2">${Object.entries(MIX16)
        .map(([k, v]) => `<button class="${c.mix === k ? "on" : ""}" data-a="mix" data-v="${k}">${v[0]}</button>`)
        .join(
          ""
        )}</span>${c.mix === "w" ? l.map(x => `<span class="shr"><b>${AZ[x.i]}</b><b class="num" data-cr-ro>${x.pt.share}</b><small>%</small></span>`).join("") : `<span class="w sml">${{ avg: "each part counts the same", min: "the weakest part decides", max: "the strongest part decides" }[c.mix]}</span>`}</div>`;
    }
    function rulesEd(c) {
      return `<div class="rules" data-cr-ro>${c.rules.length ? c.rules.map(r => `<div class="rule"><code>${ruleH(c, r)}</code></div>`).join("") : `<p class="hint">No IF rule.</p>`}<p class="hint">${gesc(APPBRAND.name)} writes these with the formula. To change them, change the words and use Write the formula again.</p></div>`;
    }
    const foot16 = c =>
      `<div class="ed-foot">${C.pop.host && C.pop.isNew ? `<button class="cb ghost" data-a="kinds">${gic("arrow-left")}Back to the kinds</button>${C.pop.line ? `<span class="pk-note on" data-cr-wline>${gesc(C.pop.line)}</span>` : ""}` : ""}<label class="keep"><input type="checkbox" data-ch="keep"${c.keep !== false ? " checked" : ""}>Save it for other needs</label><span class="sp"></span>${C.pop.isNew ? "" : `<button class="cb ghost" data-a="del">Remove from this need</button>`}<button class="cb" data-a="close">${C.pop.isNew ? "Cancel" : "Close"}</button>${C.pop.host && C.pop.isNew ? `<button class="cb" data-a="saveadd">Add and choose another</button>` : ""}<button class="cb pri" data-a="save" data-cr-save>${C.pop.rbi ? "Save" : C.pop.host && C.pop.isNew ? "Add to the need" : C.pop.isNew ? "Add criterion" : "Save"}</button></div>`;
    const addPart = () =>
      `<div class="addp"><button data-a="addpart" data-v="calc">${gic("calculator")}<b>Computed</b><small>no AI: words, numbers, logic</small></button><button data-a="addpart" data-v="read">${gic("sparkles")}<b>Judged</b><small>by the decision model, with your question</small></button></div>`;
    const rmPart = i =>
      `<button class="x" data-a="rmpart" data-i="${i}" aria-label="Remove this part">${gic("trash-2")}</button>`;
    const ptsDesc = pt => {
      const st = sorted16(pt),
        lo = st.find(x => x.at <= 0),
        hi = st.filter(x => x.at > 0).reverse();
      return pt.measure === "flag"
        ? `true → ${(st.find(x => x.at >= 1) || { s: 10 }).s} · otherwise ${lo ? lo.s : 0}`
        : `${hi.map(x => `≥ ${atL(pt, x.at)} → ${x.s}`).join(" · ")}${hi.length ? " · " : ""}otherwise ${lo ? lo.s : 0}`;
    };
    const mustCmp = pt =>
      pt.kind === "read"
        ? "answers yes"
        : {
            years: `≥ ${pt.min} years`,
            total: `≥ ${pt.min} years`,
            found: `≥ ${pt.min}`,
            flag: "",
            level: `≥ ${LEVEL16()[pt.min] || LEVEL16()[0]}`
          }[pt.measure];
    /* A judged part in plain words: its question, the sections it reads, the roles it keeps, its level texts. */
    const judgedDesc = (pt, c, lvls) => {
      const yb = pt.only && yearsBefore(c, pt),
        lv = [...(pt.levels || [])].sort((a, b) => a.s - b.s).filter(l => String(l.t || "").trim());
      return `judged by the decision model: “${gesc(pt.ask || "no question yet")}” · reads ${secsH(pt)}${yb ? ` · only where part ${AZ[c.parts.indexOf(yb)]} matched` : ""}${lvls && lv.length ? ` · levels: ${lv.map(l => `${l.s} = ${gesc(l.t)}`).join(" · ")}` : ""}`;
    };
    /* full: the unfolded detail of the list also lists the level texts of a judged part; the popup shows them in its own pane. */
    /* The judge (POST ai/judge, a Nexus decision task on the decision model). Its state per person and part: wait, done, none (not stated),
     off (not set up on the server), err (not reached). The reading goes into p.readings[key], which decide.js reads; nothing is made up. */
    C.judge = C.judge || {};
    /* The button state per person: "wait" while data.js asks, "asked" when it answered nothing. The reading itself is data.js's. */
    const jLabel = (p, pt) => {
      const j = C.judge[p.id] || {};
      return j.state === "wait"
        ? "the decision model is answering"
        : j.state === "asked"
          ? "not judged yet: no answer from the decision model"
          : "not judged yet";
    };
    /* One path: X.judge (data.js) asks the judge for this person, saves the reading per need, criterion and part, and sends "app:readings". */
    function askJudge(K, X, c, pid) {
      const p = K.P.find(x => x.id === pid);
      if (!p || AppStore.off || !X.judge) return;
      C.judge[p.id] = { state: "wait" };
      redrawJudge();
      X.judge([p]).then(() => {
        const st = C.judge[p.id];
        if (st && st.state === "wait") C.judge[p.id] = { state: "asked" };
        redrawJudge();
      });
    }
    function redrawJudge() {
      if (!GK || !document.querySelector("#view .v-o01-criteria")) return;
      const X = XX;
      if (!X) return;
      if (C.pop && C.pop.draft) rp(GK, X);
      else again(GK, true);
    }
    if (!__o01crJudgeEv) {
      __o01crJudgeEv = 1;
      window.addEventListener("app:readings", e => {
        const id = e.detail && e.detail.id;
        if (id && C.judge && C.judge[id]) C.judge[id] = { state: "done" };
        redrawJudge();
      });
    }
    function formulaH(c, full, noEx) {
      const l = live16(c),
        must = c.type === "must";
      if (!l.length)
        return `<div class="f-r"><em>No formula yet. Describe the criterion and let ${gesc(APPBRAND.name)} write it, or add a part below.</em></div>`;
      const term = x => (x.pt.kind === "read" ? AZ[x.i] : "points of " + AZ[x.i]);
      let rows;
      if (must && l.length === 1)
        rows = `<div class="f-r tot1"><code>passes ${kw("IF")} ${fx16(l[0].pt, c)} ${mustCmp(l[0].pt)}</code></div>`;
      else
        rows =
          l
            .map(
              x =>
                `<div class="f-r ${x.pt.kind}"><span class="f-n">${AZ[x.i]}</span><span class="f-e">=</span><code>${fx16(x.pt, c)}</code></div><div class="f-s">${must ? "passes " + (mustCmp(x.pt) || "when true") : x.pt.kind === "read" ? judgedDesc(x.pt, c, full) : "points of " + AZ[x.i] + ":  " + ptsDesc(x.pt)}</div>`
            )
            .join("") +
          `<div class="f-r tot"><code>${must ? `passes ${kw("IF")} ${l.map(x => AZ[x.i]).join(` ${kw(c.gate === "any" ? "OR" : "AND")} `)}` : l.length > 1 ? `score = ${kw(MIX16[c.mix][1])}(${l.map(term).join(", ")})` : `score = ${term(l[0])}`}</code></div>`;
      const rules = c.rules.map(r => `<div class="f-r rl2"><code>${ruleH(c, r)}</code></div>`).join("");
      /* The example: the first person of the need with a result above 0 (a must-have: the first who passes); the first person when nobody has one. */
      if (noEx) return rows + rules;
      const exOf = () => {
        const pl = C.pid && GK.P.find(x => x.id === C.pid);
        if (pl) return [pl, res16(c, pl)];
        for (const p of GK.P) {
          const x = res16(c, p);
          if (must ? x.pass : x.score > 0) return [p, x];
        }
        return GK.P[0] ? [GK.P[0], res16(c, GK.P[0])] : [null, null];
      };
      const [p0, r] = exOf();
      if (!p0) return rows + rules;
      const bits = l
          .map(x => {
            const o = r.parts[x.i];
            const lb = x.pt.kind === "read" && o.pending ? jLabel(p0, x.pt) : o.label;
            return must ? `${gesc(lb)}` : `${AZ[x.i]} = ${gesc(lb)}${x.pt.kind === "calc" ? ` → ${o.pts} points` : ""}`;
          })
          .join(" · "),
        waitJ = l.some(x => x.pt.kind === "read" && r.parts[x.i] && r.parts[x.i].pending);
      return `${rows}${rules}<div class="f-x" data-cr-ex><span>Example</span>${gesc(p0.name)}: ${bits} → <b>${must && waitJ ? "not judged yet" : must ? (r.pass ? "passes" : "fails") : (l.length > 1 ? gesc(r.expr) : r.score + " of 10") + (r.fired.length ? `, then the IF rule gives ${r.score}` : "")}</b>${waitJ && !AppStore.off && (C.judge[p0.id] || {}).state !== "wait" && !!XX.judge ? `<button class="btn xs" data-cr-judge="${gesc(p0.id)}" data-tip="The decision model reads the sections of this person and answers the question">Ask the decision model</button>` : ""}</div>`;
    }
    /* addwin: the scale in plain words ("10 years or more gives 10", ..., "less gives 0"); a judged part: what each level looks like */
    function plainScale(pt) {
      if (pt.kind === "read")
        return [...(pt.levels || [])]
          .sort((a, b) => b.s - a.s)
          .map(l => `${l.s}: ${gesc(l.t || "not written yet")}`)
          .join(" · ");
      const st = sorted16(pt),
        u = pt.measure === "found" ? "found" : pt.measure === "years" || pt.measure === "total" ? "years" : "",
        lo = st.find(x => x.at <= 0);
      if (pt.measure === "flag")
        return `true gives ${(st.find(x => x.at >= 1) || { s: 10 }).s} · false gives ${lo ? lo.s : 0}`;
      return [
        ...st
          .filter(x => x.at > 0)
          .reverse()
          .map((x, k) => `${atL(pt, x.at).replace(/ y$/, " years")}${k ? "" : " or more"} gives ${x.s}`),
        `less gives ${lo ? lo.s : 0}`
      ].join(" · ");
    }
    /* It's a ... scale from 0 to 10"): no field for
     points or for a step's quantity. A scored criterion shows this page's own levels (track and level, the texts lv); the formula Moonshine wrote stays
     in the rule and shows read-only in one line; a must-have shows its pass line as text. */
    const lv0 = r => PICK.map(n => ({ n, t: (r && (r.parts || []).some(p => p.kind === "read") ? ILAD : LADDER)[n] }));
    function countsLine(pt) {
      if (!pt || pt.kind === "read") return "";
      const st = sorted16(pt),
        u = pt.measure === "found" ? "found" : pt.measure === "years" || pt.measure === "total" ? "years" : "",
        lo = st.find(x => x.at <= 0);
      if (pt.measure === "flag")
        return `${APPBRAND.name} counts it so: ${(st.find(x => x.at >= 1) || { s: 10 }).s} when true · ${lo ? lo.s : 0} when false`;
      return (
        `${APPBRAND.name} counts it so: ` +
        [
          ...st
            .filter(x => x.at > 0)
            .reverse()
            .map((x, k) => `${x.s} from ${pt.measure === "level" ? atL(pt, x.at) : x.at}${k || !u ? "" : " " + u}`),
          `${lo ? lo.s : 0} below that`
        ].join(" · ")
      );
    }
    const leastLine = pt =>
      !pt
        ? ""
        : pt.kind === "read"
          ? `Passes when ${APPBRAND.name} answers yes; a person leaves the results only on a sure no.`
          : pt.measure === "flag"
            ? "Passes when it is true."
            : `Passes at ${mustCmp(pt).replace("≥ ", "")}${pt.measure === "years" || pt.measure === "total" ? " or more" : " or above"}.`;
    function levelsH(K, c) {
      if (!Array.isArray(c.lv) || !c.lv.length) c.lv = lv0(c);
      const m = XX && XX.model;
      return `${track(K, m, c, [])}<div class="o01cr-lvs">${c.lv.map((_, k) => level(K, m, c, [], k)).join("")}</div>`;
    }
    function hostScale(c, pt, must) {
      if (must) return `<p class="g5-plain" data-cr-ro>${gesc(leastLine(pt))}</p>`;
      const cl = countsLine(pt);
      return `${levelsH(GK, c)}${cl ? `<p class="g5-plain" data-cr-plain data-cr-ro>${gesc(cl)}</p>` : ""}`;
    }
    /* addwin: the points go down as the years go down; a step that breaks the order is refused and said */
    function orderOk(pt) {
      const st = sorted16(pt);
      for (let k = 1; k < st.length; k++) if (st[k].s < st[k - 1].s) return false;
      return true;
    }
    function ptsEd(pt, i) {
      return `<p class="g5-plain" data-cr-ro>${gesc(countsLine(pt) || ptsDesc(pt))}</p>`;
    }
    const STOPW16 = new Set(
      "the a an of in on at to for and or not with without no more when who has have had is are was were be person people years year experience least most points count counts counted do does did their that this than as by from into it its also only must should each every role roles work worked working".split(
        " "
      )
    );
    const cleanW = w =>
      w
        .trim()
        .split(/\s+/)
        .filter(x => x && !STOPW16.has(x))
        .join(" ");
    const mustWords = tx => /\b(must|required|mandatory|has to|needs to)\b/i.test(tx);
    const nameOf = tx => {
      const w = String(tx).split(/[,.;]/)[0].trim().split(/\s+/).slice(0, 5).join(" ");
      return w ? w[0].toUpperCase() + w.slice(1) : "New criterion";
    };
    /* No AI task writes formulas yet: a few fixed rules stand in for it, and the result carries the mark "sample: written by fixed rules". */
    function writeFormula(text) {
      const raw = String(text || ""),
        t = " " + raw.toLowerCase().replace(/\s+/g, " ") + " ",
        parts = [];
      const langs = ["french", "dutch", "english", "german", "italian", "spanish", "arabic"].filter(x => t.includes(x));
      let neg = [];
      const n1 = t.match(/([a-z]+) (?:do|does) not count/),
        n2 = t.match(/(?:not counting|without|excluding|except) ([a-z ]+?)(?=[,.;]|$)/);
      if (n1) neg.push(n1[1]);
      if (n2) neg.push(...n2[1].split(/ or | and /).map(cleanW));
      neg = neg.filter(Boolean).map(w => (w.startsWith("intern") ? "intern" : w.replace(/s$/, "")));
      if (langs.length)
        parts.push(
          CP(
            "flag",
            langs.map(x => G16(x[0].toUpperCase() + x.slice(1))),
            { secs: ["lang"], join: / or /.test(t) && !/ and /.test(t) ? "or" : "and" }
          )
        );
      const deg = ["master", "msc", "llm", "bachelor", "phd", "degree"].filter(w => t.includes(w));
      if (deg.length) parts.push(CP("flag", [G16(...deg)], { secs: ["edu"] }));
      if (/\b(senior|seniority|junior|director|head of)\b/.test(t) && !/\byears?\b/.test(t))
        parts.push(CP("level", [], { min: 2 }));
      if (/\byears?\b/.test(t)) {
        const m = t.match(/years?\b[^.;]*?\b(?:in|as|on|with) ([^,.;]+)/),
          words = m
            ? m[1]
                .split(/ or | and |\//)
                .map(cleanW)
                .filter(w => w.length > 2)
                .slice(0, 5)
            : [];
        parts.push(
          words.length ? CP("years", neg.length ? [G16(...words), NG16(...neg)] : [G16(...words)]) : CP("total", [])
        );
      }
      const tech = [...new Set(raw.match(/\b[A-Z]{3,6}\b/g) || [])].filter(w => !["AND", "NOT"].includes(w));
      if (tech.length)
        parts.push(
          CP(
            "found",
            tech.slice(0, 4).map(w => G16(w)),
            {
              steps: ST16(
                tech.length > 1
                  ? [
                      [0, 0],
                      [1, 6],
                      [2, 10]
                    ]
                  : [
                      [0, 0],
                      [1, 10]
                    ]
              )
            }
          )
        );
      const yrs = parts.some(p => p.kind === "calc" && p.measure === "years");
      if (
        /\b(built|structured|led|managed|how far|depth|quality|strong|shaped|ownership|negotiat\w*|outcome|judg\w*)\b/.test(
          t
        ) ||
        !parts.length
      )
        parts.push(AP("gen", yrs ? ["exp"] : ["exp", "about"], raw.trim(), L3, { only: yrs }));
      return parts;
    }
    /* ran false or no check: nothing. C.ckOn: an answer of this visit carried a check, so the waiting line says so. ---- */
    const ckList = a => (Array.isArray(a) ? a : []).map(x => String(x)).filter(Boolean);
    const ckLine = ck => {
      if (!ck || ck.ran !== true) return "";
      const n = Number(ck.cases) || 0,
        mi = ckList(ck.missed),
        le = ckList(ck.leaked),
        again = ck.rewritten === true ? ` ${APPBRAND.name} rewrote the rule once after the check.` : "";
      const ok = !mi.length && !le.length,
        t = ok
          ? `Checked on ${n} invented profiles: all read as expected.${again}`
          : `Checked on ${n} invented profiles.${mi.length ? ` Still missed: ${mi.join(", ")}.` : ""}${le.length ? ` Wrongly accepted: ${le.join(", ")}.` : ""}${again}`;
      return `<p class="o01cr-ck${ok ? "" : " warn"}" data-cr-check="${ok ? "ok" : "faults"}">${gic(ok ? "shield-check" : "shield-alert")}<span>${gesc(t)}</span></p>`;
    };
    const ckSeen = ps => {
      if ((Array.isArray(ps) ? ps : []).some(p => p && p.check && typeof p.check === "object")) C.ckOn = true;
    };
    const GENMARK = `<em class="o01cr-smp" data-cr-genmark data-tip="The AI did not write it: fixed rules wrote this one">sample: written by fixed rules</em>`;
    /* Who wrote the formula: "ai", "fixed" (the sample mark), "wait" (the AI is writing), "none" (the AI built nothing, with its reason). */
    const genMark = c =>
      c.genBy === "ai" && !c.sample
        ? `<em class="o01cr-smp" data-cr-genmark data-tip="Written by the AI from your words. Check every part">written by the AI</em>`
        : c.genBy === "wait"
          ? `<em class="o01cr-smp" data-cr-genmark>${C.ckOn ? gesc(APPBRAND.name) + " is writing and checking the formula" : gesc(APPBRAND.name) + " is writing the formula"}</em>`
          : c.genBy === "none"
            ? `<em class="o01cr-smp" data-cr-genmark data-tip="${gesc(c.genWhy || "")}">the AI wrote nothing: ${gesc(c.genWhy || "no reason given")}</em>`
            : GENMARK;
    /* Ask the AI (POST ai/write-formula { sentence, kind }); the fixed rules stand in when it is not available or fails, and with nostore=1. */
    function genFormula(K, X, D) {
      const fixed = () => {
        D.parts = writeFormula(D.desc);
        D.rules = [];
        D.gen = true;
        D.genBy = "fixed";
        if (!D.name.trim()) D.name = nameOf(D.desc);
      };
      const tx = String(D.desc || "")
        .trim()
        .slice(0, 2000);
      if (!tx || AppStore.off) {
        fixed();
        if (C.pop && C.pop.draft === D) C.pop.tab = 0;
        return;
      }
      D.gen = true;
      D.genBy = "wait";
      D.check = null;
      AppStore.ai("write-formula", { sentence: tx, kind: D.type || null })
        .then(r => {
          if (r && r.sample === true) {
            D.check = null;
            return fixed();
          } /* J12.9: no AI connected (a sample answer): the fixed rules write it, marked "sample: written by fixed rules" */
          ckSeen(r && r.proposals);
          D.check =
            r && Array.isArray(r.proposals) && r.proposals[0] && r.proposals[0].check ? r.proposals[0].check : null;
          if (r && r.available && r.formula && Array.isArray(r.formula.parts)) {
            const f = r.formula;
            D.parts = f.parts.map(normPart);
            D.mix = f.mix || "avg";
            D.gate = f.gate || "all";
            D.rules = f.rules || [];
            if (f.type === "must" || f.type === "nice") D.type = f.type;
            if (!D.name.trim() && r.name) D.name = r.name;
            D.genBy = "ai";
            D.sample = r.sample === true;
          } else if (r && r.available) {
            D.genBy = "none";
            D.genWhy = r.reason || "";
          } else fixed();
        })
        .catch(() => fixed())
        .then(() => {
          if (C.pop && C.pop.draft === D) {
            C.pop.tab = 0;
            rp(K, X);
          }
        });
    }
    /* The definition notes of a criterion of the need, kept reachable at the bottom of the popup (folded). */
    function notes16(K, X, c0) {
      if (!c0 || (!(c0.assess || []).length && !(c0.lv || []).length)) return "";
      return `<details class="o01cr-notes"${C.pop.notes ? " open" : ""} data-cr-notes><summary>Notes for people only: they change no score</summary>
      ${(c0.assess || []).length ? `<div class="o01cr-nl"><b>How ${K.esc(APPBRAND.name)} assesses it</b><ul>${c0.assess.map(a => `<li>${gesc(a)}</li>`).join("")}</ul></div>` : ""}
      ${(c0.lv || []).length && !c0.must ? `<div class="o01cr-nl"><b>Scale texts</b><ul>${c0.lv.map(l => `<li><b class="num">${l.n}</b> ${gesc(l.t)}</li>`).join("")}</ul></div>` : ""}</details>`;
    }
    function typeG(c) {
      const nice = c.type === "nice",
        tot = othersW(c) + (nice ? c.w : 0);
      return `<div class="g5-ty"><span class="seg2 g5-seg"><button class="tmust${nice ? "" : " on"}" data-a="type" data-v="must">${gic("shield-check")}Must-have</button><button class="tnice${nice ? " on" : ""}" data-a="type" data-v="nice">${gic("gauge")}Nice-to-have</button></span>${nice ? `<span class="wt"><span>Weight</span><button data-a="w" data-v="-5" aria-label="Less weight">−</button><b data-cr-w>${c.w}</b><button data-a="w" data-v="5" aria-label="More weight">+</button><em>${Math.round((c.w / (tot || 1)) * 100)}% of the match</em></span>` : `<span class="wt off"><em>no weight: it is a gate</em></span>`}</div><p class="g5-tx">${nice ? "Points: it scores 0 to 10, and its weight sets its share of the match." : "A gate: the person passes or fails. A fail removes the person from the list. It gives no points."}</p>`;
    }
    function edGen(K, X) {
      const c = C.pop.draft,
        must = c.type === "must",
        lv = live16(c),
        c0 = X.model.crit.find(x => x.id === c.id);
      if (C.pop.tab !== "score" && !(c.parts[C.pop.tab] && c.parts[C.pop.tab].on !== false))
        C.pop.tab = lv.length ? lv[0].i : "score";
      const i = C.pop.tab,
        pt = i === "score" ? null : c.parts[i];
      const tabs = `${lv.map(x => `<button class="g5-tab${i === x.i ? " on" : ""}" data-a="tab" data-v="${x.i}" data-tab="${x.i}"><span class="lt${x.pt.kind === "read" ? " rd" : ""}">${AZ[x.i]}</span>${x.pt.kind === "read" ? "Judged" : "Computed"}</button>`).join("")}<button class="g5-tab${i === "score" ? " on" : ""}" data-a="tab" data-v="score" data-tab="score">${gic(must ? "shield-check" : "gauge")}${must ? "Result" : "Score"}</button><span class="sp"></span><button class="mini wide" data-a="addpart" data-v="calc">${gic("plus")}Computed</button><button class="mini wide" data-a="addpart" data-v="read">${gic("plus")}Judged</button>`;
      const pane = pt
        ? `<div class="g5-pane" data-pane="${pt.kind}"><div class="g5-ph"><b>${pt.kind === "read" ? "Judged by the decision model" : "Computed"}</b><small>${pt.kind === "read" ? K.esc(APPBRAND.name) + "&#39;s decision model reads these sections and answers the question" : "no AI: words, numbers, logic"}</small><span class="sp"></span>${rmPart(i)}</div>${pt.kind === "calc" ? calcEd(pt, i, c) : readEd(pt, i, c)}<div class="g5-pts" ${must ? "data-cr-least" : "data-cr-scale"}><span class="g5-pl" ${must ? "" : "data-cr-scale-t"}>${must ? "The least to pass" : "Scale from 0 to 10"}</span><div class="sc-e">${C.pop.host ? hostScale(c, pt, must) : `${must || pt.kind === "read" ? scaleEd(pt, i, c) : ptsEd(pt, i)}`}</div></div></div>`
        : `<div class="g5-pane" data-pane="score"><div class="g5-ph"><b>${must ? "Result" : "Score"}</b><small>${must ? "pass or fail" : "how the parts become one score of 0 to 10"}</small></div>${mixEd(c) || `<p class="hint">${must ? "One part: it passes or fails on that part." : "One part: its points are the score."}</p>`}${rulesEd(c)}</div>`;
      return `<div class="ed g5-ed"><div class="ed-head"><input class="name" data-in="name" data-fid="name" value="${gesc(c.name)}" placeholder="Name of the criterion" aria-label="Name"><button class="x big" data-a="close" aria-label="Close">${gic("x")}</button></div>
      <div class="g5-two"><div class="g5-L">
        <textarea class="ask" rows="2" data-in="desc" data-fid="desc" placeholder="Describe the criterion in your words. Example: years in procurement, internships do not count, more points when the person built the function." aria-label="The criterion in your words">${gesc(c.desc)}</textarea>
        <div class="g5-gen"><button class="cb pri" data-a="gen" data-gen>${gic("sparkles")}${c.parts.length ? "Write the formula again" : "Write the formula"}</button><small>${K.esc(APPBRAND.name)} writes the formula from your words</small></div>
        ${typeG(c)}
        <div class="g5-ft"><b>Formula</b><small>${c.gen ? "written from your words" : "this is how " + K.esc(APPBRAND.name) + " computes the criterion"}</small>${c.gen ? genMark(c) : ""}</div>
        <div class="fml" data-live="formula">${formulaH(c)}</div>${c.gen && c.genBy === "ai" ? ckLine(c.check) : ""}${c.gen && c.genBy === "ai" && c.sample && AiSampleLine ? AiSampleLine.html(true) : ""}
        ${C.pop.isNew ? "" : notes16(K, X, c0)}
      </div><div class="g5-R">
        <div class="g5-ft"><b>How ${K.esc(APPBRAND.name)} computes it</b><small>one part at a time</small></div>
        <div class="g5-tabs">${tabs}</div>${pane}
      </div></div>${foot16(c)}</div>`;
    }
    function pickList(K) {
      const q = C.pop.q.trim().toLowerCase(),
        m = s => !q || s.toLowerCase().includes(q),
        saved = libAll().filter(c => m(c.name)),
        tp = TPL.filter(t => m(t[1]) || m(t[2]));
      const kd = c => {
        const k = new Set(((c.rule && c.rule.parts) || [{ kind: "calc" }]).map(p => p.kind));
        return k.size > 1
          ? ["mix", "layers", "Computed and judged"]
          : k.has("read")
            ? ["read", "sparkles", "Judged"]
            : ["calc", "calculator", "Computed"];
      };
      const opt = t =>
        `<button class="pk-opt" data-a="tpl" data-v="${t[0]}" data-tpl="${t[0]}"><span class="pk-i ${t[4] === "calc" ? "rule" : t[4]}">${gic(t[3])}</span><b>${t[1]}</b><small>${t[2]}</small></button>`;
      const sec = (title, k) => {
        const l = tp.filter(t => t[4] === k);
        return l.length
          ? `<div class="pk-sec"><span>${title}</span><div class="pk-g">${l.map(opt).join("")}</div></div>`
          : "";
      };
      return `${saved.length ? `<div class="pk-sec"><span>Saved criteria, ready to reuse</span><div class="pk-g">${saved.map(c => `<button class="pk-opt" data-a="libadd" data-v="${c.id}" data-libadd="${c.id}"><span class="pk-i ${kd(c)[0] === "calc" ? "rule" : kd(c)[0]}">${gic(kd(c)[1])}</span><b>${gesc(c.name)}${c.mine ? `<em class="o01cr-yours">Yours</em>` : ""}</b><small>${c.must ? "Must-have" : "Nice-to-have"} · ${kd(c)[2]}</small></button>`).join("")}</div></div>` : ""}${sec("New: computed, no AI", "calc")}${sec("New: judged by the decision model", "read")}${sec("New: computed and judged, added up", "mix")}${q ? `<button class="pk-opt own" data-a="own" data-own><span class="pk-i">${gic("plus")}</span><b>${K.esc(APPBRAND.name)} writes the formula for “${gesc(C.pop.q.trim())}”</b><small>from your words; you can change every part after</small></button>` : ""}`;
    }
    const picker = K =>
      `<div class="pk"><div class="pk-in">${gic("sparkles")}<input data-in="q" data-fid="q" value="${gesc(C.pop.q)}" placeholder="Describe the criterion in your words: ${K.esc(APPBRAND.name)} writes the formula" aria-label="Find or name a criterion"><button class="cb pri" data-a="own" data-owntop>${gic("sparkles")}Write the formula</button><button class="x" data-a="close" aria-label="Close">${gic("x")}</button></div><p class="pk-note" data-cr-plainkinds>A must-have is a yes or a no. A person leaves the results only on a sure no. A scored criterion gives 0 to 10, counted with its weight.</p>${C.pop.line ? `<p class="pk-note on" data-cr-wline>${gesc(C.pop.line)}</p>` : ""}<div id="pk-list">${pickList(K)}</div></div>`;
    const popBody = (K, X) => (C.pop.pick ? picker(K) : edGen(K, X));
    const pop16 = (K, X) =>
      !C.pop
        ? ""
        : `<div class="o01cr-g16 o01cr-veil" data-veil><div class="win one g5${C.pop.pick ? "" : " o01cr-pw"}${C.pop.anim ? " in" : ""}" data-cr-win>${popBody(K, X)}</div></div>`;
    const typ = (t, txt) =>
      `<span class="g5-typ" data-t="${t}">${gic(t === "must" ? "shield-check" : "gauge")}${txt || ""}</span>`;
    function list16(K, X) {
      const m = X.model,
        tot = m.scored.reduce((a, c) => a + (m.S.w[c.id] || 0), 0) || 1;
      const row = c => {
        const must = !!c.must,
          w = m.S.w[c.id] || 0,
          open = C.unf === c.id;
        return `<tr class="r${open ? " on" : ""}" data-type="${must ? "must" : "nice"}" data-cr-row="${c.id}" data-crit="${c.id}" aria-expanded="${open}"><td class="g5-cc"><b>${gesc(c.name)}${c.isNew ? `<em class="o01cr-smp" data-tip="This criterion is computed on the sample profiles of the need">sample</em>` : ""}</b><small>${gesc(c.def)}</small></td><td class="nr">${must ? `<span class="gatew">${gic("shield-check")}Yes or no</span>` : `<b>${w}</b><small>${Math.round((w * 100) / tot)}% of the match</small>`}</td><td class="g5-go">${gic("chevron-right")}</td></tr>${open ? `<tr class="g5-u" data-detail="${c.id}"><td colspan="3"><div class="g5-uw"><div class="fml fmini">${formulaH(toDraft(m, c), true)}</div><button class="cb" data-cr-edit="${c.id}">${gic("pencil")}Edit</button></div></td></tr>` : ""}`;
      };
      return `<section class="card o01ya o01cr-g16"><div class="mh"><h3>Assessment criteria</h3><span class="cntb">${m.crit.length}</span><span class="muted">${m.musts.length} must-have, ${m.scored.length} scored</span>${wTot(m) !== 100 ? `<span class="muted" data-cr-wnote>· weights add up to ${wTot(m)}, ${K.esc(APPBRAND.name)} rescales them to 100%</span>` : ""}${C.note ? `<span class="note">${gic("check")}${gesc(C.note)}</span>` : ""}<span class="sp"></span><button class="btn sm pri" data-cr-rb>${gic("plus")}Add criteria</button></div>
      <table class="tbl t5"><thead><tr><th>Criterion</th><th class="nr">Weight</th><th></th></tr></thead><tbody>
      <tr class="g5-band"><td colspan="3">${typ("must", "Must-have, yes or no")}<small>A person leaves the results only on a sure no.</small></td></tr>${m.musts.map(row).join("")}
      <tr class="g5-band"><td colspan="3">${typ("nice", "Scored from 0 to 10, with a weight")}<small>its weight sets its share of the match</small></td></tr>${m.scored.map(row).join("")}
      <tr class="addrow"><td colspan="3"><button data-cr-add>${gic("plus")}Add a criterion</button></td></tr></tbody></table></section>`;
    }
    /* Re-draw only the popup, in place: no entrance animation, the same scroll, the cursor in the same field. */
    function rp(K, X, focusFid) {
      const root = document.querySelector("#view .scr"),
        win = root && root.querySelector("[data-cr-win]");
      if (!win) return again(K, true);
      const a = document.activeElement,
        fid = focusFid || (a && a.dataset && a.dataset.fid),
        pos = a && a.selectionStart;
      const v = root.querySelector(".o01cr-veil"),
        vs = v ? v.scrollTop : 0,
        dn = win.querySelector("[data-cr-notes]");
      if (dn) C.pop.notes = dn.open;
      win.className = `win one g5${C.pop.pick ? "" : " o01cr-pw"}`;
      win.innerHTML = popBody(K, X);
      K.icons();
      if (v) v.scrollTop = vs;
      if (fid) {
        const el = win.querySelector(`[data-fid="${fid}"]`);
        if (el) {
          el.focus({ preventScroll: true });
          try {
            const n = focusFid ? el.value.length : pos;
            el.setSelectionRange(n, n);
          } catch (e) {
            /* a field with no caret */
          }
        }
      }
    }
    function live2(K, X) {
      const win = document.querySelector("#view [data-cr-win]");
      if (!win || !C.pop || !C.pop.draft) return;
      const f = win.querySelector('[data-live="formula"]');
      if (f) {
        f.innerHTML = formulaH(C.pop.draft);
        K.icons();
      }
      const pt = C.pop.draft.parts[C.pop.tab],
        pl = win.querySelector("[data-cr-plain]"),
        od = win.querySelector("[data-cr-order]");
      if (pl && pt) pl.innerHTML = plainScale(pt);
      if (od) od.textContent = C.pop.order || "";
    }
    const libDraft = l => {
      const r = l.rule
        ? jc(l.rule)
        : {
            parts: [
              CP("found", (l.keys || []).length ? l.keys.map(k => G16(k)) : [G16()], {
                steps: ST16([
                  [0, 0],
                  [1, 5],
                  [2, 8],
                  [3, 10]
                ])
              })
            ]
          };
      return mk16(l.name, l.must ? "must" : "nice", (r.parts || []).map(normPart), {
        desc: l.def || "",
        gate: r.gate || "all",
        mix: r.mix || "avg",
        rules: r.rules || [],
        from: l.id
      });
    };
    function openPop(K, X, id) {
      const c = X.model.crit.find(x => x.id === id);
      if (!c) return;
      C.pop = { draft: toDraft(X.model, c), isNew: false, pick: false, q: "", anim: true, notes: false };
      C.note = "";
      again(K, true);
    }
    function startNew(K, X, d) {
      const h = C.pop && C.pop.host;
      C.pop = {
        draft: d,
        isNew: true,
        pick: false,
        q: "",
        anim: false,
        notes: false,
        ...(h ? { host: h, added: C.pop.added || 0, line: "" } : {})
      };
      if (h && !Array.isArray(d.lv)) d.lv = lv0(d);
      rp(K, X, "name");
    } /* addwin: a host keeps the window */
    /* Save: the rule in X.model.rules, the name and the description on the criterion, must or nice and the weight in the model. */
    /* A new criterion from a draft (the editor's "Add criterion", and each kept proposal of the window "Add criteria"). */
    function addNew16(K, X, D) {
      const m = X.model;
      D.name = String(D.name || "").trim() || "New criterion";
      const rule = { parts: jc(D.parts), gate: D.gate, mix: D.mix, rules: jc(D.rules) };
      let k = 1;
      while (m.crit.some(x => x.id === "n" + k) || (X.critTaken && X.critTaken("n" + k))) k++;
      const words = [
        ...new Set(
          D.parts.filter(p => p.kind === "calc").flatMap(p => (p.groups || []).filter(g => !g.not).flatMap(ws16))
        )
      ].slice(0, 8);
      const c = {
        id: "n" + k,
        name: D.name,
        def: D.desc.trim() || D.name,
        type: "Your criterion",
        ic: D.type === "must" ? "shield-check" : "pen-line",
        src: "Written from your words",
        assess: [...NEWR],
        keys: words,
        lv: PICK.map(n => ({ n, t: ILAD[n] })),
        inferred: true,
        isNew: true
      };
      if (D.type === "must") {
        c.must = true;
        m.musts.push(c);
      } else {
        spread(m, D.w).forEach(([x, , nv]) => {
          m.S.w[x.id] = nv;
        });
        m.S.w[c.id] = D.w;
        m.scored.push(c);
        m.S.from = "hand";
      }
      m.crit.push(c);
      C.added.push(c);
      C.orig.set(c.id, snap(c));
      if (D.keep !== false && !libAll().some(x => x.name === D.name)) {
        let u = 1;
        while (C.mine.some(x => x.id === "u" + u)) u++;
        C.mine.unshift({
          id: "u" + u,
          mine: true,
          name: D.name,
          ic: "sparkles",
          def: c.def,
          assess: [...NEWR],
          keys: words,
          must: D.type === "must",
          rule: jc(rule)
        });
      }
      if (D.from) C.lastFrom = D.from;
      m.rules[c.id] = rule;
      return c;
    }
    const hostOut = D => ({
      name: String(D.name || "").trim() || "New criterion",
      desc: String(D.desc || "").trim(),
      type: D.type,
      w: D.w,
      parts: jc(D.parts),
      gate: D.gate,
      mix: D.mix,
      rules: jc(D.rules || []),
      lv: (Array.isArray(D.lv) && D.lv.length ? D.lv : lv0(D)).map(l => ({ n: l.n, t: l.t }))
    });
    function save16(K, X, another) {
      if (C.pop.rbi) return rbTakeBack(K, X);
      if (C.pop.host && C.pop.isNew) {
        const P = C.pop,
          err = P.host.add(hostOut(P.draft));
        if (err) {
          P.line = err;
          return rp(K, X);
        }
        const nAdd = (P.added || 0) + 1;
        C.pop = another
          ? {
              draft: null,
              isNew: false,
              pick: true,
              q: "",
              anim: false,
              host: P.host,
              added: nAdd,
              line: `${nAdd} added to the need`
            }
          : null;
        return again(K, true);
      }
      const m = X.model,
        D = C.pop.draft,
        isNew = C.pop.isNew;
      D.name = D.name.trim() || "New criterion";
      const rule = { parts: jc(D.parts), gate: D.gate, mix: D.mix, rules: jc(D.rules) };
      let c;
      if (isNew) c = addNew16(K, X, D);
      else {
        c = m.crit.find(x => x.id === D.id);
        if (!c) return;
        c.name = D.name;
        c.def = D.desc.trim() || c.def;
        if (!c.isNew) c.edited = true;
        const wasMust = !!c.must,
          nowMust = D.type === "must";
        if (wasMust !== nowMust) {
          if (nowMust) {
            const i = m.scored.indexOf(c);
            if (i >= 0) m.scored.splice(i, 1);
            m.musts.push(c);
            c.must = true;
            if (c.isNew) delete m.S.w[c.id];
            else m.S.w[c.id] = 0;
            norm(m);
          } else {
            const i = m.musts.indexOf(c);
            if (i >= 0) m.musts.splice(i, 1);
            delete c.must;
            m.S.w[c.id] = 0;
            m.scored.push(c);
            setW(m, c.id, Math.max(5, Math.min(80, D.w)));
          }
        } else if (!nowMust && D.w !== m.S.w[c.id]) setW(m, c.id, Math.max(5, Math.min(80, D.w)));
      }
      m.rules[c.id] = rule;
      m.apply();
      C.note = isNew
        ? `“${c.name}” is added. The scores of the ${K.P.length} people are computed again.`
        : `“${c.name}” is saved.`;
      C.pop = null;
      saveW();
      saveSpec(m);
      if (live()) X.save("rules");
      again(K, true);
    }
    const num16 = v => {
      const n = parseFloat(v);
      return Number.isFinite(n) ? n : 0;
    };
    const newPart = (k, c) =>
      k === "calc"
        ? CP("years", [G16()])
        : AP("new", ["exp"], "", L3, {
            only: !!c.parts.find(p => p.kind === "calc" && p.on !== false && p.measure === "years")
          });
    function popClick(e, K, X) {
      if (e.target.matches && e.target.matches("[data-veil]")) {
        C.pop = null;
        return again(K, true);
      }
      const lvb = e.target.closest && e.target.closest("[data-s-lvn],[data-s-rmlv]");
      if (lvb && C.pop && C.pop.host && C.pop.draft) {
        const D0 = C.pop.draft;
        if (!Array.isArray(D0.lv)) D0.lv = lv0(D0);
        if (lvb.dataset.sLvn != null) {
          const n = +lvb.dataset.sLvn;
          if (!D0.lv.some(l => l.n === n)) {
            D0.lv.push({ n, t: "" });
            D0.lv.sort((a, b) => a.n - b.n);
          }
        } else {
          const k = +lvb.dataset.sRmlv,
            l = D0.lv[k];
          if (l && l.n !== 0 && l.n !== 10) D0.lv.splice(k, 1);
        }
        return rp(K, X);
      }
      const t = e.target.closest("[data-a]");
      if (!t) return;
      const d = t.dataset,
        a = d.a,
        P = C.pop,
        D = P.draft,
        i = +d.i,
        j = +d.j;
      if (a === "tpl") return startNew(K, X, TPL.find(x => x[0] === d.v)[5]());
      if (a === "libadd" && P.host) {
        const l = libAll().find(x => x.id === d.v);
        if (!l) return;
        const D0 = libDraft(l);
        D0.type = "nice";
        const err = P.host.add({ ...hostOut(D0), lib: true });
        if (!err) P.added = (P.added || 0) + 1;
        P.line = err || `Added: ${l.name}, as scored.`;
        P.anim = false;
        return again(K, true);
      }
      if (a === "libadd") {
        const l = libAll().find(x => x.id === d.v);
        return l && startNew(K, X, libDraft(l));
      }
      if (a === "own") {
        const tx = P.q.trim();
        if (!tx) return;
        const d = mk16(nameOf(tx), mustWords(tx) ? "must" : "nice", [], { desc: tx, gen: true });
        genFormula(K, X, d);
        return startNew(K, X, d);
      }
      if (a === "save") return save16(K, X);
      if (a === "saveadd") return save16(K, X, true);
      if (a === "kinds" && P.host) {
        C.pop = {
          draft: null,
          isNew: false,
          pick: true,
          q: "",
          anim: false,
          host: P.host,
          added: P.added || 0,
          line: ""
        };
        return again(K, true);
      }
      if (a === "close") {
        C.pop = null;
        return again(K, true);
      }
      if (a === "del") {
        const c = X.model.crit.find(x => x.id === D.id);
        if (c && !(!c.must && X.model.scored.length < 2)) {
          drop(X.model, c.id);
          X.model.apply();
          saveW();
          saveSpec(X.model);
          C.note = `“${c.name}” is removed from this need.`;
        }
        C.pop = null;
        return again(K, true);
      }
      if (!D) return;
      const pt = D.parts[i];
      if (a === "tab") {
        P.tab = d.v === "score" ? "score" : +d.v;
        return rp(K, X);
      }
      if (a === "gen") {
        genFormula(K, X, D);
        return rp(K, X);
      }
      if (a === "type") {
        D.type = d.v;
        D.rules.forEach(r => {
          r.act = d.v === "must" ? "fail" : r.act === "fail" ? "cap" : r.act;
        });
        return rp(K, X);
      }
      if (a === "w") {
        D.w = Math.max(5, Math.min(80, D.w + +d.v));
        return rp(K, X);
      }
      if (a === "addpart") {
        D.parts.push(newPart(d.v, D));
        const n = D.parts.length - 1;
        P.tab = n;
        return rp(K, X, d.v === "calc" ? `kw-${n}-0` : `ask-${n}`);
      }
      if (a === "rmpart") {
        D.parts.splice(i, 1);
        D.rules = D.rules.filter(r => String(r.on) !== String(i)).map(r => (+r.on > i ? { ...r, on: +r.on - 1 } : r));
        return rp(K, X);
      }
      if (a === "join") {
        pt.join = pt.join === "or" ? "and" : "or";
        return rp(K, X);
      }
      if (a === "joinset") {
        pt.join = d.v;
        return rp(K, X);
      }
      if (a === "gnot") {
        pt.groups[j].not = !pt.groups[j].not;
        return rp(K, X);
      }
      if (a === "gadd") {
        pt.groups.push(G16());
        return rp(K, X, `kw-${i}-${pt.groups.length - 1}`);
      }
      if (a === "grm") {
        pt.groups.splice(j, 1);
        return rp(K, X);
      }
      if (a === "kwx") {
        pt.groups[j].words = ws16(pt.groups[j]);
        pt.groups[j].words.splice(+d.v, 1);
        return rp(K, X, `kw-${i}-${j}`);
      }
      if (a === "sec") {
        pt.secs = pt.secs.includes(d.v)
          ? pt.secs.filter(s => s !== d.v)
          : SECK16().filter(s => s === d.v || pt.secs.includes(s));
        if (pt.kind === "read" && !pt.secs.length) pt.secs = [d.v];
        return rp(K, X);
      }
      if (a === "only") {
        pt.only = !pt.only;
        return rp(K, X);
      }
      if (a === "stepadd") {
        const l = pt.steps[pt.steps.length - 1] || { at: 0, s: 0 };
        pt.steps.push({
          at: l.at + (pt.measure === "found" || pt.measure === "level" ? 1 : 2),
          s: Math.min(10, l.s + 1)
        });
        return rp(K, X);
      }
      if (a === "steprm") {
        pt.steps.splice(j, 1);
        return rp(K, X);
      }
      if (a === "lvadd") {
        pt.levels.push({ s: +d.v, t: "" });
        return rp(K, X, `lv-${i}-${d.v}`);
      }
      if (a === "lvrm") {
        pt.levels = pt.levels.filter(l => l.s !== +d.v);
        return rp(K, X);
      }
      if (a === "mix") {
        D.mix = d.v;
        return rp(K, X);
      }
      if (a === "gate") {
        D.gate = d.v;
        return rp(K, X);
      }
      if (a === "ruleadd") {
        const f = live16(D)[0];
        D.rules.push({ on: f ? f.i : "total", cmp: "lt", n: 1, act: D.type === "must" ? "fail" : "cap", v: 3 });
        return rp(K, X);
      }
      if (a === "rulerm") {
        D.rules.splice(j, 1);
        return rp(K, X);
      }
    }
    function popInput(e, K, X) {
      const el = e.target,
        d = el.dataset,
        P = C.pop,
        D = P.draft,
        k = d.in;
      if (d.sEd === "lv" && D && Array.isArray(D.lv)) {
        const l = D.lv[+d.i];
        if (l) l.t = el.textContent;
        return;
      }
      if (!k) return;
      if (k === "q") {
        P.q = el.value;
        const box = document.getElementById("pk-list");
        if (box) {
          box.innerHTML = pickList(K);
          K.icons();
        }
        return;
      }
      if (!D || k === "kw") return;
      const i = +d.i,
        j = +d.j,
        pt = D.parts[i];
      if (k === "name") D.name = el.value;
      else if (k === "desc") D.desc = el.value;
      else if (k === "ask") pt.ask = el.value;
      else if (k === "yes") pt.yes = el.value;
      else if (k === "lv") {
        const l = pt.levels.find(x => x.s === j);
        if (l) l.t = el.value;
      } else if (k === "stpat" || k === "stps") {
        const st = pt.steps[j],
          old = { at: st.at, s: st.s };
        if (k === "stpat") st.at = num16(el.value);
        else st.s = Math.max(0, Math.min(10, num16(el.value)));
        if (C.pop.host && !orderOk(pt)) {
          Object.assign(
            st,
            old
          ); /* the order rule only in the shared window of a new need: the need page keeps its own editor as on base */
          el.value = k === "stpat" ? old.at : old.s;
          C.pop.order = `Refused: the points go down as the ${pt.measure === "found" ? "count" : "years"} go down, so a lower step cannot give more points than a higher one.`;
        } else C.pop.order = "";
      } else if (k === "min") pt.min = num16(el.value);
      else if (k === "share") pt.share = Math.max(0, num16(el.value));
      else if (k === "rulen") D.rules[j].n = num16(el.value);
      else if (k === "rulev") D.rules[j].v = Math.max(0, Math.min(10, num16(el.value)));
      else return;
      live2(K, X);
    }
    function popChange(e, K, X) {
      const el = e.target,
        d = el.dataset,
        D = C.pop && C.pop.draft,
        k = d.ch;
      if (!D || !k) return;
      const i = +d.i,
        j = +d.j,
        pt = D.parts[i];
      if (k === "keep") {
        D.keep = el.checked;
        return;
      }
      if (k === "measure") {
        const ms = el.value;
        pt.measure = ms;
        pt.min = DEF16[ms][0];
        pt.steps = ST16(DEF16[ms][1]);
        if (!MEAS[ms].cond) pt.groups = [];
        else if (!pt.groups.length) pt.groups = [G16()];
        if (!MEAS[ms].secs) pt.secs = [];
        return rp(K, X);
      }
      if (k === "minlv") {
        pt.min = +el.value;
        return rp(K, X);
      }
      if (k === "stpat") {
        pt.steps[j].at = +el.value;
        return rp(K, X);
      }
      if (k === "rulef") {
        D.rules[j].on = /^\d+$/.test(el.value) ? +el.value : el.value;
        return rp(K, X);
      }
      if (k === "rulec") {
        D.rules[j].cmp = el.value;
        return rp(K, X);
      }
      if (k === "rulea") {
        D.rules[j].act = el.value;
        return rp(K, X);
      }
    }
    function popKey(e, K, X) {
      const el = e.target,
        d = el.dataset || {},
        D = C.pop && C.pop.draft;
      if (!D || d.in !== "kw") return false;
      const g = D.parts[+d.i].groups[+d.j];
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        const add = el.value
          .split(",")
          .map(x => x.trim())
          .filter(Boolean);
        if (!add.length) return true;
        g.words = [...ws16(g), ...add];
        rp(K, X, d.fid);
        return true;
      }
      if (e.key === "Backspace" && !el.value && ws16(g).length) {
        g.words = ws16(g).slice(0, -1);
        rp(K, X, d.fid);
        return true;
      }
      return false;
    }

    /*
     States: empty, working, proposed, nothing, notsetup. A kept proposal becomes a criterion like one added by hand (same weight).
     No coloured edge on any box; no numbered steps; a redraw of the window keeps its place and does not animate again. */
    const RBMAX = 6000;
    const rbTyp = must =>
      `<span class="g5-typ" data-t="${must ? "must" : "nice"}">${gic(must ? "shield-check" : "gauge")}${must ? "Must-have" : "Nice-to-have"}</span>`;
    /* a proposal as a draft of the criterion editor (the same shape the editor saves) */
    const rbDraft = p =>
      mk16(p.name, p.type, p.parts.map(normPart), {
        desc: p.source,
        mix: p.mix || "avg",
        gate: p.gate || "all",
        rules: jc(p.rules || []),
        w: p.w,
        keep: false
      });
    function rbLine(p) {
      if (p.removed)
        return `<div class="rb-r off" data-rb-rule="${p.id}"><div class="rb-l"><b class="rb-n e">${gesc(p.name)}</b><span class="rb-gone">Removed</span><span class="sp"></span><button class="cb sm" data-rb-back>${gic("undo-2")}Put back</button></div></div>`;
      const must = p.type === "must";
      return `<div class="rb-r ${p.open ? "on" : ""}" data-rb-rule="${p.id}" data-type="${must ? "must" : "nice"}">
      <div class="rb-l"><button class="rb-op" data-rb-open aria-label="${p.open ? "Fold" : "Open"}">${gic(p.open ? "chevron-down" : "chevron-right")}</button>
        <b class="rb-n e">${gesc(p.name)}</b>${rbTyp(must)}<span class="rb-from e" data-rb-from>“${gesc(p.source)}”</span>
        <span class="rb-w">${must ? `<span class="gatew">gate</span>` : `<b class="num">${p.w}</b><small>weight</small>`}</span>
        <button class="x" data-rb-remove aria-label="Remove this rule" data-tip="Remove">${gic("trash-2")}</button></div>
      ${ckLine(p.check)}${p.open ? `<div class="rb-u"><div class="fml fmini rb-f">${formulaH(rbDraft(p), true, true)}</div><div class="rb-ua"><button class="cb sm" data-rb-edit>${gic("pencil")}Change it</button></div></div>` : ""}</div>`;
    }
    function rbBody(K, X) {
      const R = C.rb,
        st = R.st,
        ro = st === "working";
      const head = `<header class="rb-hd"><span class="tile sm t-soft">${gic("list-plus")}</span><h2>Add criteria</h2><span class="sp"></span>${st === "notsetup" ? "" : `<button class="rb-by" data-rb-hand>${gic("plus")}Add one by hand</button>`}<button class="x" data-rb-close aria-label="Close">${gic("x")}</button></header>`;
      const full = R.text.length >= RBMAX;
      const box = (
        rows,
        cls
      ) => `<div class="rb-boxw ${cls || ""}"><label class="rb-lab" for="rb-t">Write what the need asks</label>
      <textarea id="rb-t" class="rb-t" rows="${rows}" maxlength="${RBMAX}" data-rb-text ${ro ? "readonly" : ""} placeholder="For example: 8 years in contract management required, Dutch is a plus.">${gesc(R.text)}</textarea>
      <small class="rb-max" data-rb-max ${full ? "" : "hidden"}>The text is at its limit of 6,000 characters: ${K.esc(APPBRAND.name)} reads no more.</small></div>`;
      const propose = (lbl, pri, dis) =>
        `<button class="cb ${pri ? "pri" : ""}" data-rb-propose ${dis ? "disabled" : ""}>${gic(dis ? "loader-circle" : "sparkles")}${lbl}</button>`;
      if (st === "proposed") {
        const kept = R.props.filter(p => !p.removed).length;
        return `${head}<div class="rb-two"><div class="rb-L">${box(11, "tall")}<div class="rb-act">${propose("Propose rules again", false)}</div></div>
        <div class="rb-R"><div class="rb-rh"><b>Rules ${K.esc(APPBRAND.name)} found</b><span class="cntb">${R.props.length}</span></div>${R.sample && AiSampleLine ? AiSampleLine.html(true) : ""}
          <div class="rb-list" data-rb-scroll>${R.props.map(rbLine).join("")}
            ${R.left.length ? `<div class="rb-left" data-rb-left><div class="rb-lh">Left out</div>${R.left.map(x => `<div class="rb-lo" data-rb-lo>${gic("minus")}<span class="e"><b>${gesc(x.source)}</b>: ${gesc(x.reason)}</span></div>`).join("")}</div>` : ""}</div></div></div>
        <footer class="rb-ft"><span class="muted">A rule counts only once it is added to the need.</span><span class="sp"></span><button class="cb" data-rb-close>Cancel</button><button class="cb pri" data-rb-add ${kept ? "" : "disabled"}>${gic("plus")}Add ${kept} ${kept === 1 ? "rule" : "rules"} to the need</button></footer>`;
      }
      const msg =
        st === "working"
          ? `<div class="rb-msg" data-rb-msg>${gic("loader-circle")}<span>${K.esc(APPBRAND.name)} is reading your text.</span></div><div class="rb-sk" aria-hidden="true"><i></i><i></i><i></i></div>`
          : st === "nothing"
            ? `<div class="rb-msg" data-rb-msg>${gic("info")}<span>${gesc(R.reason || `${APPBRAND.name} found no requirement in this text.`)} Write what a person must have, or what would be a plus.</span></div>${R.sample && AiSampleLine ? AiSampleLine.html(true) : ""}`
            : st === "notsetup"
              ? `<div class="rb-msg" data-rb-msg>${gic("circle-alert")}<span>${K.esc(APPBRAND.name)} could not propose rules: it is not set up, or it gave no answer. Your text is kept.</span><span class="sp"></span><button class="cb sm" data-rb-hand>${gic("plus")}Add one by hand</button></div>`
              : "";
      const btn =
        st === "working"
          ? propose("Reading your text", true, true)
          : propose(st === "notsetup" ? "Try again" : "Propose rules", true);
      return `${head}${box(st === "empty" ? 9 : 7)}${msg}<div class="rb-act">${btn}</div>`;
    }
    const rb16 = (K, X) =>
      !C.rb
        ? ""
        : `<div class="o01cr-g16 o01cr-veil rb-veil" data-rb-veil><div class="rb-win ${C.rb.st === "proposed" ? "wide" : "narrow"}${C.rb.anim ? " in" : ""}" data-rb-win data-state="${C.rb.st}">${rbBody(K, X)}</div></div>`;
    /* Redraw the window in place: same element (no entrance animation), same scroll of the list, the cursor kept in the text box. */
    function rbRedraw(K, X) {
      const win = document.querySelector("#view [data-rb-win]");
      if (!win || !C.rb) return again(K, true);
      const ls = win.querySelector("[data-rb-scroll]"),
        a = document.activeElement,
        inBox = a && a.matches && a.matches("[data-rb-text]"),
        sel = inBox ? [a.selectionStart, a.selectionEnd] : null;
      if (ls) C.rb.scroll = ls.scrollTop;
      win.className = `rb-win ${C.rb.st === "proposed" ? "wide" : "narrow"}`;
      win.dataset.state = C.rb.st;
      win.innerHTML = rbBody(K, X);
      K.icons();
      const l2 = win.querySelector("[data-rb-scroll]");
      if (l2) l2.scrollTop = C.rb.scroll || 0;
      if (sel) {
        const t = win.querySelector("[data-rb-text]");
        if (t) {
          t.focus({ preventScroll: true });
          try {
            t.setSelectionRange(sel[0], sel[1]);
          } catch (e) {
            /* a box with no caret */
          }
        }
      }
    }
    function rbPropose(K, X) {
      const R = C.rb,
        tx = R.text.trim().slice(0, RBMAX);
      if (!tx || R.st === "working") return;
      if (AppStore.off) {
        R.st = "notsetup";
        return rbRedraw(K, X);
      } /* nostore=1: no call */
      R.st = "working";
      R.scroll = 0;
      rbRedraw(K, X);
      AppStore.ai("write-formula", { text: tx, kind: null })
        .then(a => {
          if (!a || a.available === false) {
            R.st = "notsetup";
            return;
          }
          ckSeen(a.proposals);
          R.sample = a.sample === true;
          R.props = (Array.isArray(a.proposals) ? a.proposals : [])
            .filter(p => p && p.formula && Array.isArray(p.formula.parts) && p.formula.parts.length)
            .map((p, i) => ({
              id: "p" + (i + 1),
              name: String(p.name || p.source || "New criterion").slice(0, 120),
              source: String(p.source || ""),
              type: p.formula.type === "must" ? "must" : "nice",
              parts: p.formula.parts.map(normPart),
              mix: p.formula.mix || "avg",
              gate: p.formula.gate || "all",
              rules: Array.isArray(p.formula.rules) ? p.formula.rules : [],
              w: mk16("", "nice", []).w,
              open: false,
              removed: false,
              check: p.check && typeof p.check === "object" ? p.check : null
            }));
          R.left = [
            ...(Array.isArray(a.left_out) ? a.left_out : []).map(x => ({
              source: String((x && x.source) || ""),
              reason: String((x && x.reason) || "")
            })),
            ...(Array.isArray(a.failed) ? a.failed : []).map(x => ({
              source: String((x && x.source) || ""),
              reason: `${APPBRAND.name} could not build a rule for this.`
            }))
          ];
          R.reason = String(a.reason || "");
          R.st = R.props.length ? "proposed" : "nothing";
        })
        .catch(() => {
          R.st = "notsetup";
        })
        .then(() => {
          if (C.rb === R) rbRedraw(K, X);
        });
    }
    /* "Add N rules to the need": every kept proposal becomes a criterion, as if added by hand; then one save. */
    function rbAddAll(K, X) {
      const m = X.model,
        kept = C.rb.props.filter(p => !p.removed);
      if (!kept.length) return;
      kept.forEach(p => addNew16(K, X, rbDraft(p)));
      m.apply();
      saveW();
      saveSpec(m);
      if (live()) X.save("rules");
      C.note = `${kept.length} ${kept.length === 1 ? "rule is" : "rules are"} added. The scores of the ${K.P.length} people are computed again.`;
      C.rb = null;
      again(K, true);
    }
    function rbClick(e, K, X) {
      const R = C.rb,
        t = e.target;
      if (t.matches && t.matches("[data-rb-veil]")) {
        C.rb = null;
        return again(K, true);
      }
      const b = t.closest(
        "[data-rb-close],[data-rb-hand],[data-rb-propose],[data-rb-open],[data-rb-remove],[data-rb-back],[data-rb-edit],[data-rb-add]"
      );
      if (!b) return;
      const row = b.closest("[data-rb-rule]"),
        p = row && R.props.find(x => x.id === row.dataset.rbRule);
      if (b.hasAttribute("data-rb-close")) {
        C.rb = null;
        return again(K, true);
      }
      if (b.hasAttribute("data-rb-hand")) {
        C.rb = null;
        C.pop = {
          draft: mk16("", "nice", [], { desc: "" }),
          isNew: true,
          pick: false,
          q: "",
          anim: true,
          notes: false
        };
        return again(K, true);
      }
      if (b.hasAttribute("data-rb-propose")) return rbPropose(K, X);
      if (b.hasAttribute("data-rb-add")) return rbAddAll(K, X);
      if (!p) return;
      if (b.hasAttribute("data-rb-open")) p.open = !p.open;
      else if (b.hasAttribute("data-rb-remove")) {
        p.removed = true;
        p.open = false;
      } else if (b.hasAttribute("data-rb-back")) p.removed = false;
      else if (b.hasAttribute("data-rb-edit")) {
        const d = rbDraft(p);
        d.id = "";
        C.pop = { draft: d, isNew: true, rbi: p.id, pick: false, q: "", anim: true, notes: false };
        const ls = document.querySelector("#view [data-rb-scroll]");
        if (ls) R.scroll = ls.scrollTop;
        return again(K, true);
      }
      rbRedraw(K, X);
    }
    /* "Change it" saved in the editor: the proposal in the window takes the editor's rule, name, words, kind and weight. */
    function rbTakeBack(K, X) {
      const D = C.pop.draft,
        p = C.rb && C.rb.props.find(x => x.id === C.pop.rbi);
      if (!p) {
        C.pop = null;
        return again(K, true);
      }
      Object.assign(p, {
        name: D.name.trim() || p.name,
        source: D.desc.trim() || p.source,
        type: D.type,
        parts: jc(D.parts),
        mix: D.mix,
        gate: D.gate,
        rules: jc(D.rules),
        w: D.w,
        open: true
      });
      C.pop = null;
      again(K, true);
    }
    const ownCrit = X => !X || !X.open || typeof O01NEEDCRIT !== "function" || O01NEEDCRIT(X.open);
    function main(K, X) {
      if (!ownCrit(X))
        return `<div class="o01 o01yt ${C.quiet ? "quiet" : ""}">${head(K, openN(X), "Criteria", "")}<section class="card o01ptw big" data-cr-nocrit><div class="o01nt-empty"><span class="tile t-soft">${K.ic("list-checks")}</span><b>No criteria yet</b><small>${K.esc(APPBRAND.name)} drafts the criteria of this need from its job text. You can also write them by hand on the need's Brief.</small><button class="btn sm pri" data-go="o01-need">${K.ic("file-text")}Open the Brief</button></div></section></div>`;
      const m = X.model,
        top = ranked(K);
      return `<div class="o01 o01yt ${C.quiet ? "quiet" : ""}">${head(K, openN(X), "Criteria", confirmBar(K))}
      ${searchStrip(K, X)}
      <div class="o01yg">${list16(K, X)}
        <div class="o01yr2">${weightsCard(K, m)}${example(K, m, top)}</div></div></div>${rb16(K, X)}${pop16(K, X)}`;
    }

    /* The weight of one criterion set by hand: the others share the rest in proportion. */
    function setW(m, id, v) {
      const ids = m.scored.map(c => c.id).filter(x => x !== id),
        rest = 100 - v,
        old = ids.reduce((a, x) => a + m.S.w[x], 0) || 1;
      let acc = 0;
      ids.forEach((x, i) => {
        const nv = i === ids.length - 1 ? rest - acc : Math.round((m.S.w[x] * rest) / old);
        m.S.w[x] = Math.max(0, nv);
        acc += m.S.w[x];
      });
      m.S.w[id] = v;
      m.S.from = "hand";
      m.apply();
      saveW();
    }
    /* ---------------- the calibration of the need ---------------- */
    /* "Calibrate" opens the ONE calibration screen, the one of the New need step: calib-dock.js (the thin bar, two compact
     blind profiles from calib-profile.js, the dock) on calib-engine.js, created here with the need's own scored criteria, its must-haves and its
     own people.
     A person is read as the New need step reads one (screen-newneed.js calRead): the criterion's rule (the need's model, m.ruleOf) run by decide.js
     on the profile fields only, with no reading of the CV text and no AI reading (a part that needs one is not judged). The saved result is the
     New need step's: the weights that "Use these weights" returns (a criterion left out counts 0, none is deleted) and n.calib { picks, w0, at }. */
    const cyr = v => {
      const r = /(\d{4})/.exec(String(v == null ? "" : v));
      return r ? r[1] : "";
    };
    const cspan = (f, t) => {
      const a = cyr(f),
        z = cyr(t);
      return a && z ? (a === z ? a : `${a} to ${z}`) : a ? `${a} to today` : z;
    };
    const ctx = v =>
      typeof v === "string"
        ? v.trim()
        : v && typeof v === "object"
          ? String(v.name || v.language || v.label || v.title || "").trim()
          : "";
    const calPeople = (K, need) =>
      [...O01NEEDPPL.of(need).people].sort((a, b) => b.score - a.score || K.idx(a) - K.idx(b));
    function calPerson(K, m, p) {
      const D = AppDecide;
      let P = null;
      try {
        P = D ? D.profile(p) : null;
      } catch (e) {
        P = null;
      }
      const read = c => {
        let v = 0,
          w = [];
        try {
          const rule = typeof m.ruleOf === "function" ? m.ruleOf(c) : null;
          if (D && rule && P) {
            const r = D.crit({ ...rule, id: c.id, type: c.must ? "must" : "nice" }, P, { readings: {} });
            v = c.must ? (r.pass ? 10 : 1) : Math.max(0, Math.min(10, Math.round(r.score) || 0));
            w = [...new Set((r.parts || []).filter(Boolean).flatMap(x => x.found || []))];
          }
        } catch (e) {
          v = 0;
        }
        return { v, w };
      };
      const scores = {},
        musts = {},
        proof = {};
      m.scored.forEach(c => {
        const r = read(c);
        scores[c.id] = r.v;
        proof[c.id] = r.w;
      });
      m.musts.forEach(c => {
        const r = read(c);
        musts[c.id] = r.v === 10;
        proof[c.id] = r.w;
      });
      const roles = (p.positions || [])
        .slice(0, 3)
        .map(x => ({
          t: x.title || "",
          c: x.company || "",
          y: cspan(x.from, x.to),
          d: String(x.description || "").trim()
        }))
        .filter(x => x.t || x.c);
      return {
        id: "s" + K.idx(p),
        reviewId: p.bo?.id || p.id || "s" + K.idx(p),
        name: p.short || p.name || "",
        title: p.headline || p.current || "",
        place: K.city(p) || "",
        years: p.years_total != null ? `${p.years_total} years` : "",
        about: String(p.summary || "").trim(),
        roles,
        edu: (p.education || [])
          .map(e => (typeof e === "string" ? e : [e.degree, e.field, e.school].filter(Boolean).join(", ")))
          .filter(Boolean)
          .slice(0, 2),
        langs: [...new Set((p.languages || []).map(ctx).filter(Boolean))],
        skills: [...new Set((p.skills || []).map(ctx).filter(Boolean))],
        scores,
        musts,
        proof
      };
    }
    /* the controller of the need's calibration: made once per need, people and criteria; a redraw of the page mounts it again with its state */
    function calDock(K, X) {
      const m = X.model,
        sc = m.scored,
        mu = m.musts,
        ppl = calPeople(K, X.open);
      const key = JSON.stringify([
        X.open?.uid || X.open?.id || X.open?.need,
        ppl.map(p => [K.idx(p), p.bo?.id || p.id]),
        sc.map(c => [c.id, c.name]),
        mu.map(c => c.id)
      ]);
      if (C.cd && C.cdKey === key) return C.cd;
      if (C.cd) C.cd.destroy();
      const tot = sc.reduce((a, c) => a + (+m.S.w[c.id] || 0), 0);
      C.cdKey = key;
      C.cdUsed = false;
      const ctl = O01CALDOCK.review({
        people: ppl.map(p => calPerson(K, m, p)),
        criteria: sc.map(c => ({ id: c.id, name: c.name, w0: tot > 0 ? +m.S.w[c.id] || 0 : 1 })),
        musts: mu.map(c => ({ id: c.id, name: c.name })),
        saved: [],
        reviews: X.open?.reviews,
        applied: X.open?.reviewApplied,
        onReview(reviews, weights) {
          if (!X.open) return;
          X.open.reviews = reviews;
          if (weights) {
            Object.assign(m.S.w, weights);
            m.S.from = "round";
            X.open.reviewApplied = reviews.length;
            X.open.calib = { ...X.open.calib, at: new Date().toISOString() };
            C.cdUsed = true;
            m.apply();
            saveW();
          }
          if (live()) X.save("needs");
        },
        onSave(list, w, applied) {
          /* only "Use these weights" (applied) changes the need, as the old screen's Apply did; an answer alone changes nothing stored */
          if (!applied || !list.some(e => e.k !== "cannot")) return;
          sc.forEach(c => {
            m.S.w[c.id] = applied.weights[c.id] != null ? applied.weights[c.id] : 0;
          });
          m.S.from = "round";
          if (X.open) X.open.calib = ctl.calib();
          C.cdUsed = true;
          m.apply();
          saveW();
          if (live() && X.open) X.save("needs");
        }
      });
      C.cd = ctl;
      return ctl;
    }
    function calOpen() {
      if (C.cd) {
        C.cd.destroy();
        C.cd = null;
      }
      C.cdKey = null;
      C.cdUsed = false;
      C.view = "calib";
    }
    function calView(K, X) {
      const m = X.model,
        sc = m.scored;
      /* data-s-stop: this page's stop hook of the calibration (the old Stop had it): leave, the weights as they are unless "Use these weights" saved them */
      const right = `<button class="btn" data-cr-calx data-s-stop>${K.ic("arrow-left")}Back to the criteria</button>`;
      /* One criterion and one person are enough for individual review. */
      const body =
        !sc.length && !m.musts.length
          ? `<section class="card o01crc-st"><div class="o01nn-bnone o01cal-state" data-cal-state>${K.ic("scale")}<span>Add a criterion before reviewing people.</span><button class="btn sm" data-cal-hand>${K.ic("sliders-horizontal")}Set the weights by hand</button></div></section>`
          : `<div class="o01crc-dock" data-cr-dock></div>`;
      return `<div class="o01 o01yt o01crc">${head(K, openN(X), "Calibrate the weights", right)}${body}</div>`;
    }
    function calClose(K) {
      if (C.cd?.pending()) return K.toast("Save or clear your decision before moving on");
      const used = C.cdUsed;
      if (C.cd) {
        C.cd.destroy();
        C.cd = null;
      }
      C.cdKey = null;
      C.cdUsed = false;
      C.view = "main";
      K.toast(used ? "New weights applied to the need" : "Calibration closed. The weights did not change.");
      again(K, false, true);
    }

    const SEL = [
      "neu",
      "p",
      "round",
      "crit",
      "fold",
      "sec",
      "add",
      "addx",
      "addok",
      "away",
      "apick",
      "akind",
      "adraft",
      "newi",
      "newix",
      "newiok",
      "lvp",
      "lvn",
      "rmlv",
      "rmas",
      "addas",
      "rmkey",
      "reset",
      "rmc"
    ]
      .map(x => `[data-s-${x}]`)
      .join(",");
    /* Gives each criterion of data.js its five levels, its rules and its keywords, once. */
    function prep(m) {
      if (C.orig) return;
      /* Own copies of the lists, so an edit never changes the seed texts of data.js in place. */
      m.crit.forEach(c => {
        c.lv = c.scale ? PICK.map(n => ({ n, t: c.scale[n][1] })) : c.lv || PICK.map(n => ({ n, t: ILAD[n] }));
        c.assess = [...(c.assess || MUSTR[m.musts.indexOf(c)] || NEWR)];
        c.keys = [...(c.keys || [])];
      });
      C.orig = new Map(m.crit.map(c => [c.id, snap(c)]));
      C.base = [m.crit, m.scored, m.musts].map(a => [...a]);
      load(m);
      C.ms = JSON.stringify(m.S);
    }
    /* host = { add(o) -> "" or a refusal line, redraw() }; o = { name, desc, type "must" or "nice", w, parts, gate, mix, rules, lib }: the shape
     this page saves into X.model.rules, so the scale set there is the scale the created need has. One code: the picker, the editor, the scale. */
    O01CRPOP = {
      /* the team's intrinsics are read where this page writes them (spec._mine), also when the Criteria page was not drawn first */
      open(K, X, host) {
        GK = K;
        XX = X;
        HOST = host;
        ((X.spec && X.spec._mine) || []).forEach(x => {
          if (x && x.id && !C.mine.some(y => y.id === x.id)) C.mine.push(jc(x));
        });
        C.pop = { draft: null, isNew: false, pick: true, q: "", anim: true, host, added: 0, line: "" };
        host.redraw();
        setTimeout(() => {
          const q = document.querySelector('#view [data-cr-win] [data-fid="q"]');
          if (q) q.focus();
        }, 30);
      },
      on: () => !!(C.pop && C.pop.host),
      html: (K, X) => {
        if (!(C.pop && C.pop.host)) return "";
        GK = K;
        XX = X;
        const h = pop16(K, X);
        C.pop.anim = false;
        return h;
      },
      inside: el => !!(C.pop && C.pop.host && el && el.closest && el.closest(".o01cr-veil")),
      click: (e, K, X) => popClick(e, K, X),
      input: (e, K, X) => popInput(e, K, X),
      change: (e, K, X) => popChange(e, K, X),
      key(e, K, X) {
        if (!(C.pop && C.pop.host)) return false;
        if (popKey(e, K, X)) return true;
        if (e.key === "Escape") {
          e.preventDefault();
          const P = C.pop;
          C.pop = P.draft
            ? { draft: null, isNew: false, pick: true, q: "", anim: false, host: P.host, added: P.added || 0, line: "" }
            : null;
          again(K, true);
          return true;
        }
        if (e.key === "Enter" && e.target.matches && e.target.matches('[data-fid="q"]') && C.pop.q.trim()) {
          e.preventDefault();
          popClick({ target: document.querySelector("#view [data-cr-win] [data-owntop]") }, K, X);
          return true;
        }
        return false;
      },
      close(K) {
        C.pop = null;
        again(K, true);
      },
      /* the same pieces for a row of the new need opened in place: the rule a criterion starts with, the scale in plain words, the order check,
       the formula with its example line (an invented person of the sample profiles) */
      rule: must => ({ parts: [AP("new", ["exp"], "", L3)], gate: "all", mix: "avg", rules: [] }),
      plain: pt => plainScale(pt),
      orderOk: pt => orderOk(pt),
      fx: (K, X, r, must) => {
        GK = K;
        XX = X;
        return formulaH({
          type: must ? "must" : "nice",
          parts: r.parts,
          gate: r.gate || "all",
          mix: r.mix || "avg",
          rules: r.rules || []
        });
      },
      levels: (K, c) => {
        GK = K;
        return levelsH(K, c);
      },
      lv0: r => lv0(r),
      counts: pt => countsLine(pt),
      least: pt => leastLine(pt),
      how: r =>
        (r.parts || []).some(p => p.kind === "read")
          ? ["sparkles", "Judged from the CV text"]
          : ["calculator", "Counted from the profile"]
    };
    reg("o01-criteria", {
      title: "Criteria",
      icon: "list-checks",
      nav: "o01-criteria",
      states: [
        ["loaded", "Criteria of the need: one opened"],
        ["unconfirmed", "Criteria not confirmed yet"],
        ["lines", "Every criterion folded"],
        ["scale", "A scale opened: 5 levels"],
        ["edit", "A level in two paragraphs, a level added"],
        ["add", `Add: a ${APPSERVICE.searchName} field`],
        ["add-intr", "Add: an intrinsic"],
        ["new-intr", "Add: a new intrinsic being named"],
        ["new-intr-made", "Add: the new intrinsic ready to add"],
        ["add-own", "Add: start from a sentence"],
        ["added", "The new criterion in the list"]
      ],
      crumbs: K => {
        const n = openN(data(K));
        return `<a data-go="o01-needs">Needs</a>${K.ic("chevron-right")}<a data-go="o01-need">${K.esc(n.need)}</a>${K.ic("chevron-right")}<b>Criteria</b>`;
      },
      acts: K =>
        `<button class="btn" data-go="o01-need">${K.ic("users")}<span class="lbl">People</span></button><button class="btn${C.view === "calib" ? "" : " pri"}" data-go="o01-search" data-cr-newsearch>${K.ic("plus")}<span class="lbl">New search</span></button>`,
      html(K, st) {
        GK = K;
        const X = data(K),
          m = X.model;
        if (X.real && !X.open)
          return `<div class="o01 o01nd"><div class="o01col"><section class="card o01ptw big" data-cr-noneed><div class="o01nt-empty"><span class="tile t-soft">${K.ic("list-checks")}</span><b>No need yet</b><small>Criteria belong to a need. Create a need first, then write its criteria.</small><button class="btn sm pri" data-go="o01-newneed">${K.ic("plus")}New need</button></div></section></div></div>`;
        if (C.prepFor !== X.open) {
          if (C.prepFor !== undefined)
            Object.assign(C, {
              orig: null,
              added: [],
              pop: null,
              add: null,
              rb: null,
              view: "main",
              pick: null,
              q: 3,
              skip: 0
            });
          C.prepFor = X.open;
        }
        prep(m);
        {
          const q = new URLSearchParams(location.search),
            w = q.get("cwq"),
            bk = q.get("back");
          if (q.get("view") === "o01-criteria") C.back = bk && /^state=(confirm|one)&s=\d+$/.test(bk) ? bk : "";
          if (!w && C.pfKey && C.pfKey !== location.search) {
            C.pfKey = "";
            C.rb = null;
          } /* the window a search opened does not come back on a later visit */
          if (w && C.pfKey !== location.search) {
            C.pfKey = location.search;
            C.rb = { st: "empty", text: w.slice(0, RBMAX), props: [], left: [], reason: "", anim: true, scroll: 0 };
            C.note = "";
            C.focus = "[data-rb-text]";
          }
        }
        if (st !== C.last && st === "loaded" && !C.mode) {
          /* The product: the saved criteria and weights, as they are. */
          C.last = st;
          C.mode = "live";
        } else if (st !== C.last) {
          C.last = st;
          C.unc = st === "unconfirmed";
          if (C.mode === "live") C.ms = JSON.stringify(m.S);
          C.mode = st === "loaded" ? "live" : "demo";
          C.added.forEach(c => C.orig.delete(c.id));
          [m.crit, m.scored, m.musts].forEach((a, i) => a.splice(0, a.length, ...C.base[i]));
          Object.keys(m.S.w).forEach(k => {
            if (!(k in DEF)) delete m.S.w[k];
          });
          m.crit.forEach(c => {
            Object.assign(c, JSON.parse(C.orig.get(c.id)));
            delete c.edited;
            delete c.fromRound;
          });
          Object.assign(m.S.w, DEF);
          m.S.from = "team";
          m.S.neutral = 3;
          Object.assign(C, {
            added: [],
            mine: [],
            nf: null,
            w0: { ...DEF },
            from0: "team",
            pick: null,
            why: new Set(),
            no: new Set(),
            pins: [],
            more: new Set(),
            txt: "",
            notes: 1,
            q: 3,
            skip: 0,
            view: "main",
            add: null,
            open: new Set(st === "lines" ? [] : ["c3"]),
            sec: {},
            lvp: null,
            hl: true,
            vals: false,
            sc: null,
            kept: { 0: "new", 1: "new" },
            focus: "",
            keep: false,
            quiet: false,
            adt: 0
          });
          if (st === "scale" || st === "edit") {
            C.sec.c3 = new Set(["sc"]);
            C.to = "c3";
          }
          if (st === "edit") {
            const c = m.scored.find(x => x.id === "c3");
            c.lv.find(l => l.n === 7).t =
              "5 years or more on one type of project, held as the contract owner.\n\nA site role counts only when the person signed or managed the contract, not when they ran the works.";
            c.lv.splice(4, 0, { n: 8, t: "5 years or more on two types of project, one of them grid or rail." });
            c.edited = true;
            C.lvp = "c3";
            C.focus = '[data-s-edit="c3"] [data-s-ed="lv"][data-i="3"]';
          }
          if (st === "add") C.add = newAdd("field", "years");
          if (st === "add-intr" || st === "added") C.add = newAdd("intr", "x-stk");
          if (st === "new-intr") {
            C.add = newAdd("intr", null);
            C.nf = { name: "Calm under pressure", say: "Stays clear and steady when a site or a client is in crisis." };
          }
          if (st === "new-intr-made") {
            C.mine = [
              {
                id: "u1",
                mine: true,
                name: "Calm under pressure",
                ic: "sparkles",
                def: "Stays clear and steady when a site or a client is in crisis.",
                assess: [...NEWR],
                keys: []
              }
            ];
            C.add = newAdd("intr", "u1");
          }
          if (st === "add-own")
            C.add = {
              ...newAdd("own", ""),
              name: "Site presence",
              say: "Has worked on site next to the works team, not only from an office.",
              drafted: true
            };
          if (C.add) C.add.d = mkDraft(X, C.add);
          C.pop = null;
          C.note = "";
          if (st === "added") {
            C.open = new Set();
            addNow(K, X, true);
            C.to = C.added[0].id;
          }
          /* design 16: the drawing states open the popup; the old in-place sheet is not drawn */
          if (st !== "added") C.add = null;
          if (st === "scale" || st === "edit")
            C.pop = {
              draft: toDraft(
                m,
                m.crit.find(x => x.id === "c3")
              ),
              isNew: false,
              pick: false,
              q: "",
              anim: false,
              notes: st === "edit"
            };
          if (st === "add" || st === "add-intr" || st === "new-intr" || st === "new-intr-made")
            C.pop = {
              draft: null,
              isNew: false,
              pick: true,
              q: st === "new-intr" ? "Calm under pressure" : "",
              anim: false
            };
          if (st === "add-own") {
            const d0 =
              "Years in contract or claim management, internships do not count. More points when the person led claims with a client.";
            C.pop = {
              draft: mk16("Contract and claim years", "nice", writeFormula(d0), { desc: d0, gen: true, w: 20 }),
              isNew: true,
              pick: false,
              q: "",
              anim: false
            };
          }
          if (st === "added") {
            C.add = null;
            C.open = new Set();
          }
          if (st === "loaded") {
            const o = JSON.parse(C.ms);
            Object.keys(m.S.w).forEach(k => delete m.S.w[k]);
            Object.assign(m.S.w, o.w);
            m.S.neutral = o.neutral;
            m.S.from = o.from;
            load(m);
          }
          m.apply();
        }
        /* A link "How this is computed" (data-arg="crit=<id>", from the full profile of a search) opens the list with that criterion unfolded
         and in view. Read once per new argument, so the person's own clicks are kept; an unknown id leaves the plain list. */
        /* The person the recruiter came from (p=<id> in the link): the score card and the example lines use that person. */
        const pid = (K.arg && K.arg("p")) || "";
        if (pid !== (C.pidArg || "")) {
          C.pidArg = pid;
          C.pid = K.P.some(x => x.id === pid) ? pid : "";
        }
        const want = (K.arg && K.arg("crit")) || "";
        if (want !== (C.critArg || "")) {
          C.critArg = want;
          if (want) {
            const c = m.crit.find(x => x.id === want);
            C.unf = c ? c.id : null;
            C.toRow = c ? c.id : "";
            if (c) {
              C.pop = null;
              C.view = "main";
            }
          }
        }
        if (shared.O01CRGO && Date.now() - shared.O01CRGO < 5000) {
          shared.O01CRGO = 0;
          if (C.view !== "calib" && ownCrit(X)) calOpen();
        }
        if (!ownCrit(X) && C.view !== "main") C.view = "main";
        return C.view === "calib" ? calView(K, X) : main(K, X);
      },
      mount(root, K) {
        fitWho(root);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitWho(root));
        if (!O01CRFIT) {
          O01CRFIT = true;
          window.addEventListener("resize", () => {
            const r = document.querySelector("#view .o01ywho");
            if (r) fitWho(r.closest(".scr") || document);
          });
        }
        GK = K;
        const X = data(K),
          m = X.model;
        if (C.view === "calib") {
          const h = root.querySelector("[data-cr-dock]");
          if (h && O01CALDOCK) calDock(K, X).mount(h);
        }
        /* a phone: the calibration's head is not shown (its line sits under the top bar); its "Back to the criteria" is one of the top bar's actions */
        {
          const acts = document.querySelector("#top .tacts");
          if (acts) {
            acts.querySelectorAll("[data-cr-tb]").forEach(b => b.remove());
            const bk = root.querySelector(".o01crc>.o01yh [data-cr-calx]");
            if (bk && PHONE()) {
              acts.insertAdjacentHTML(
                "beforeend",
                `<button type="button" class="btn" data-cr-tb aria-label="Back to the criteria">${K.ic("arrow-left")}</button>`
              );
              acts.lastElementChild.addEventListener("click", () => {
                const b = document.querySelector("#view .o01crc>.o01yh [data-cr-calx]");
                if (b) b.click();
              });
              K.icons();
            }
          }
        }
        {
          const ns = document.querySelector("[data-cr-newsearch]");
          if (ns) ns.classList.toggle("pri", C.view !== "calib");
        } /* the top bar may be drawn before the view is known */
        root.addEventListener("click", e => {
          if (C.view === "calib" && e.target.closest("[data-cr-calx],[data-cal-hand]")) {
            e.stopImmediatePropagation();
            calClose(K);
          }
        });
        if (C.back) {
          const ln = `<a class="lnk o01cr-back" data-go="o01-searches" data-arg="${K.esc(C.back)}" data-cr-back>${K.ic("arrow-left")}Back to the search</a>`;
          if (root.firstElementChild) root.firstElementChild.insertAdjacentHTML("afterbegin", ln);
          const hd = root.querySelector("[data-rb-win] .rb-hd .sp");
          if (hd) hd.insertAdjacentHTML("afterend", ln);
          K.icons();
        }
        if (C.pop) C.pop.anim = false;
        root.style.overflow = C.pop || C.rb ? "hidden" : ""; /* the page behind the popup does not scroll */
        if (C.rb) {
          C.rb.anim = false;
          const w = root.querySelector("[data-rb-win].in");
          if (w) w.addEventListener("animationend", () => w.classList.remove("in"), { once: true });
          const ls = root.querySelector("[data-rb-scroll]");
          if (ls) ls.scrollTop = C.rb.scroll || 0;
        }
        root.addEventListener(
          "scroll",
          e => {
            if (C.rb && e.target.matches && e.target.matches("[data-rb-scroll]")) C.rb.scroll = e.target.scrollTop;
          },
          true
        );
        if (C.toRow) {
          const r = root.querySelector(`[data-cr-row="${C.toRow}"]`);
          C.toRow = "";
          if (r) root.scrollTop += r.getBoundingClientRect().top - root.getBoundingClientRect().top - 12;
        }
        {
          const w = root.querySelector("[data-cr-win].in");
          if (w) w.addEventListener("animationend", () => w.classList.remove("in"), { once: true });
        }
        /* design 16: the list opens the popup; the popup has its own handlers, first */
        const inPop = el => el && el.closest && el.closest(".o01cr-veil");
        const critOf = el => {
          const h = el && el.closest("[data-s-edit]");
          if (!h) return null;
          const id = h.dataset.sEdit;
          return id === "draft" ? C.add && C.add.d : m.crit.find(x => x.id === id);
        };
        const scope = c => (c.id === "draft" ? '[data-s-edit="draft"]' : `[data-s-edit="${c.id}"]`);
        if (C.keep) {
          root.scrollTop = C.top;
          const ad = root.querySelector(".o01adr");
          if (ad) ad.scrollTop = C.adt || 0;
          C.keep = false;
        }
        if (C.sc)
          ["a", "b"].forEach((s, i) => {
            const pn = root.querySelector(`[data-s-pane="${s}"]`);
            if (pn) pn.scrollTop = C.sc[i];
          });
        C.quiet = false;
        if (C.to) {
          const r = root.querySelector(`[data-s-crit="${C.to}"]`);
          C.to = "";
          if (r) root.scrollTop += r.getBoundingClientRect().top - root.getBoundingClientRect().top - 12;
        }
        if (C.focus) {
          const f = root.querySelector(C.focus);
          C.focus = "";
          if (f) {
            f.focus({ preventScroll: true });
            if (f.isContentEditable) {
              const r = document.createRange(),
                s = getSelection();
              r.selectNodeContents(f);
              r.collapse(false);
              s.removeAllRanges();
              s.addRange(r);
            }
            const b = f.getBoundingClientRect(),
              v = (f.closest(".o01adr") || root).getBoundingClientRect();
            if (b.bottom > v.bottom - 20 || b.top < v.top) f.scrollIntoView({ block: "center" });
          }
        }
        /* The first change of a criterion of the need says so at once, without a redraw. */
        const touch = (c, el) => {
          if (c.id === "draft" || c.edited) return;
          c.edited = true;
          const h = el.closest("[data-s-edit]"),
            s = h && h.querySelector(".o01ysrc");
          if (!s) return;
          s.innerHTML = K.ic("pencil") + "Edited by you";
          if (!h.querySelector("[data-s-reset]"))
            s.insertAdjacentHTML("afterend", `<button class="btn xs" data-s-reset>${K.ic("rotate-ccw")}Reset</button>`);
          K.icons();
        };
        root.addEventListener("keydown", e => {
          if (C.pop && inPop(e.target)) {
            e.stopPropagation();
            if (popKey(e, K, X)) return;
            if (e.key === "Escape") {
              C.pop = null;
              again(K, true);
            }
            return;
          }
          const t = e.target;
          if (t.isContentEditable) {
            e.stopPropagation();
            if (e.key === "Escape" || (e.key === "Enter" && t.dataset.sEd !== "lv")) {
              e.preventDefault();
              t.blur();
            }
          } else if (t.matches("[data-cr-addw]") && e.key === "Enter") {
            const v = t.value.trim(),
              c = m.crit.find(x => x.id === t.closest("[data-cr-rule]").dataset.crRule);
            if (c && v) {
              const [pi, gi] = t.dataset.crAddw.split(":").map(Number);
              ruleW(m, c).parts[pi].groups[gi].words.push(v);
              C.focus = `[data-cr-rule="${c.id}"] [data-cr-addw="${pi}:${gi}"]`;
              ruleSaved(K, m);
            }
          } else if (t.matches("[data-s-key]") && e.key === "Enter") {
            const c = critOf(t),
              v = t.value.trim();
            if (c && v) {
              c.keys.push(v);
              touch(c, t);
              if (c.id !== "draft") saveSpec(m);
              C.focus = scope(c) + " [data-s-key]";
              again(K, true);
            }
          }
        });
        root.addEventListener("focusout", e => {
          const t = e.target;
          if (t.isContentEditable && !t.textContent.trim()) t.innerHTML = "";
        });
        root.addEventListener("input", e => {
          if (C.rb && e.target.matches && e.target.matches("[data-rb-text]")) {
            C.rb.text = e.target.value.slice(0, RBMAX);
            const mx = root.querySelector("[data-rb-max]");
            if (mx) mx.hidden = C.rb.text.length < RBMAX;
            return;
          }
          if (C.pop && inPop(e.target)) return popInput(e, K, X);
          const t = e.target,
            d = t.dataset,
            a = C.add;
          if (t.matches("[data-s-w],[data-s-aw]")) t.parentNode.querySelector("b").textContent = t.value + "%";
          else if (a && t.matches("[data-s-aname],[data-s-asay]")) {
            if (t.matches("[data-s-aname]")) a.name = t.value;
            else a.say = t.value;
            const b = root.querySelector("[data-s-adraft]");
            if (b) b.disabled = !(a.name.trim() && a.say.trim());
          } else if (C.nf && t.matches("[data-s-niname],[data-s-nisay]")) {
            if (t.matches("[data-s-niname]")) C.nf.name = t.value;
            else C.nf.say = t.value;
            const b = root.querySelector("[data-s-newiok]");
            if (b) b.disabled = !(C.nf.name.trim() && C.nf.say.trim());
          } else if (a && a.d && t.matches("[data-s-aedn]")) {
            a.d.name = t.value;
            const n = root.querySelector(".o01wbar .new em");
            if (n) n.textContent = t.value;
          } else if (d.sEd) {
            const c = critOf(t);
            if (!c) return;
            if (d.sEd === "def") {
              c.def = t.textContent.replace(/\n/g, " ");
              const s = root.querySelector(`[data-s-crit="${c.id}"] [data-s-line]`);
              if (s) s.textContent = c.def;
            } else if (d.sEd === "as") c.assess[+d.i] = t.textContent.replace(/\n/g, " ");
            else if (d.sEd === "lv") c.lv[+d.i].t = t.innerText.replace(/\n+$/, "");
            touch(c, t);
            if (c.id !== "draft") saveSpec(m);
          }
        });
        root.addEventListener("change", e => {
          if (C.pop && inPop(e.target)) return popChange(e, K, X);
          const t = e.target;
          if (t.matches("[data-s-team]")) {
            pref().team = t.checked;
            if (live()) AppStore.save("ui.criteria");
            return;
          }
          if (t.matches("[data-s-w]")) {
            setW(m, t.dataset.sW, +t.value);
            again(K, true);
          } else if (t.matches("[data-s-aw]") && C.add) {
            C.add.w = +t.value;
            again(K, true);
          }
        });
        root.addEventListener("click", e => {
          if (C.rb && !C.pop && e.target.closest("[data-rb-veil]")) return rbClick(e, K, X);
          if (e.target.closest("[data-cr-rb]")) {
            C.rb = { st: "empty", text: "", props: [], left: [], reason: "", anim: true, scroll: 0 };
            C.note = "";
            C.focus = "[data-rb-text]";
            return again(K, true);
          }
          const jb = e.target.closest("[data-cr-judge]");
          if (jb) {
            const det = jb.closest("[data-detail]"),
              c =
                C.pop && inPop(jb)
                  ? C.pop.draft
                  : det
                    ? toDraft(
                        m,
                        m.crit.find(x => x.id === det.dataset.detail)
                      )
                    : null;
            if (c) askJudge(K, X, c, jb.dataset.crJudge);
            return;
          }
          if (C.pop && inPop(e.target)) return popClick(e, K, X);
          const ed = e.target.closest("[data-cr-edit]");
          if (ed) return openPop(K, X, ed.dataset.crEdit);
          const op = e.target.closest("[data-cr-row]");
          if (op && PHONE())
            return openPop(K, X, op.dataset.crRow); /* a phone: a tap on a criterion opens its editor as a sheet */
          if (op) {
            C.unf = C.unf === op.dataset.crRow ? null : op.dataset.crRow;
            return again(K, true);
          }
          if (e.target.closest("[data-cr-add]")) {
            C.pop = { draft: null, isNew: false, pick: true, q: "", anim: true };
            C.note = "";
            C.focus = '[data-fid="q"]';
            return again(K, true);
          }
          const rb = e.target.closest("[data-cr-rmw],[data-cr-join],[data-cr-addg]");
          if (rb) {
            const c = m.crit.find(x => x.id === rb.closest("[data-cr-rule]").dataset.crRule);
            if (!c) return;
            const R = ruleW(m, c),
              d = rb.dataset;
            if (d.crRmw) {
              const [pi, gi, wi] = d.crRmw.split(":").map(Number),
                pt = R.parts[pi],
                g = pt.groups[gi];
              g.words.splice(wi, 1);
              if (!g.words.length && pt.groups.length > 1) pt.groups.splice(gi, 1);
            } else if (d.crJoin) {
              const pt = R.parts[+d.crJoin];
              pt.join = pt.join === "or" ? "and" : "or";
            } else if (d.crAddg) {
              const pt = R.parts[+d.crAddg];
              (pt.groups = pt.groups || []).push({ words: [] });
              C.focus = `[data-cr-rule="${c.id}"] [data-cr-addw="${d.crAddg}:${pt.groups.length - 1}"]`;
            }
            ruleSaved(K, m);
            return;
          }
          if (e.target.closest("[data-cr-confirm]")) {
            C.unc = false;
            X.confirmCrit();
            K.toast(`Criteria confirmed. The ${K.P.length} people of this need now have a score.`);
            again(K, false, true);
            return;
          }
          if (e.target.closest(".o01yw,[contenteditable],input,textarea,[data-go],[data-act],a[href]")) return;
          const t = e.target.closest(SEL);
          if (!t || (t.classList.contains("o01ov") && e.target !== t)) return;
          const d = t.dataset,
            has = x => t.hasAttribute(x),
            c = critOf(t),
            a = C.add;
          let quiet = true,
            fresh = false;
          if (d.sNeu != null) {
            m.S.neutral = +d.sNeu;
            m.apply();
            if (C.view === "main") saveW();
          } else if (d.sP) {
            if (C.pid) {
              const i = ranked(K).findIndex(x => x.id === C.pid);
              if (i >= 0) C.p = i;
              C.pid = "";
            }
            C.p = (C.p + +d.sP + K.P.length) % K.P.length;
          } else if (has("data-s-add")) {
            C.add = newAdd("field", "years");
            C.add.d = mkDraft(X, C.add);
            C.nf = null;
            C.lvp = null;
            quiet = false;
          } else if (has("data-s-addx")) {
            C.add = null;
            C.nf = null;
            C.lvp = null;
            quiet = false;
          } else if (d.sAway && a) {
            Object.assign(
              a,
              newAdd(d.sAway, d.sAway === "field" ? "years" : d.sAway === "intr" ? libAll()[0].id : ""),
              {
                name: a.name,
                say: a.say,
                drafted: a.drafted && d.sAway === "own",
                w: a.w
              }
            );
            a.d = mkDraft(X, a);
            C.nf = null;
            C.lvp = null;
            C.adt = 0;
          } else if (d.sApick && a) {
            Object.assign(a, { pick: d.sApick, kind: (FDR[d.sApick] || {}).kind || "scored" });
            a.d = mkDraft(X, a);
            C.nf = null;
            C.lvp = null;
            C.adt = 0;
          } else if (d.sAkind && a) a.kind = d.sAkind;
          else if (has("data-s-adraft") && a) {
            a.drafted = true;
            a.d = mkDraft(X, a);
            C.adt = 0;
            askAI(K, X, a);
          } else if (has("data-s-newi") && a) {
            C.nf = { name: "", say: "" };
            C.focus = "[data-s-niname]";
          } else if (has("data-s-newix")) C.nf = null;
          else if (has("data-s-newiok") && a && C.nf) {
            const u = {
              id: "u" + (C.mine.length + 1),
              mine: true,
              name: C.nf.name.trim(),
              ic: "sparkles",
              def: C.nf.say.trim(),
              assess: [...NEWR],
              keys: []
            };
            C.mine.unshift(u);
            C.nf = null;
            a.pick = u.id;
            a.kind = "scored";
            a.d = mkDraft(X, a);
            C.adt = 0;
            K.toast(`${u.name} saved with the intrinsics of your team. Every need can use it.`);
          } else if (has("data-s-addok") && a) {
            addNow(K, X);
            C.to = C.added[C.added.length - 1].id;
            C.keep = false;
            quiet = false;
            fresh = true;
          } else if (has("data-s-fold")) {
            C.open = new Set();
            C.lvp = null;
            quiet = false;
          } else if (d.sCrit) {
            if (!C.open.delete(d.sCrit)) C.open.add(d.sCrit);
            if (C.lvp === d.sCrit) C.lvp = null;
            quiet = false;
          } else if (d.sSec && c) {
            const s = C.sec[c.id];
            if (!s.delete(d.sSec)) s.add(d.sSec);
            if (d.sSec === "sc" && C.lvp === c.id) C.lvp = null;
            quiet = false;
          } else if (has("data-s-lvp") && c) C.lvp = C.lvp === c.id ? null : c.id;
          else if (d.sLvn && c) {
            const n = +d.sLvn;
            c.lv.push({ n, t: "" });
            c.lv.sort((x, y) => x.n - y.n);
            if (c.id !== "draft") c.edited = true;
            C.lvp = null;
            C.focus = `${scope(c)} [data-s-ed="lv"][data-i="${c.lv.findIndex(l => l.n === n)}"]`;
          } else if (d.sRmlv && c) {
            const l = c.lv[+d.sRmlv];
            c.lv.splice(+d.sRmlv, 1);
            if (c.id !== "draft") c.edited = true;
            K.toast(`Level ${l.n} removed. A value there falls between its neighbours.`);
          } else if (d.sRmas && c) {
            c.assess.splice(+d.sRmas, 1);
            if (c.id !== "draft") c.edited = true;
          } else if (has("data-s-addas") && c) {
            c.assess.push("");
            if (c.id !== "draft") c.edited = true;
            C.focus = `${scope(c)} [data-s-ed="as"][data-i="${c.assess.length - 1}"]`;
          } else if (d.sRmkey && c) {
            c.keys.splice(+d.sRmkey, 1);
            if (c.id !== "draft") c.edited = true;
          } else if (has("data-s-rmc") && c && c.id !== "draft") {
            if (!c.must && m.scored.length < 2) return;
            drop(m, c.id);
            m.apply();
            saveW();
            K.toast(`${c.name} removed. The ${K.P.length} scores are computed again.`);
            quiet = false;
          } else if (has("data-s-reset") && c) {
            Object.assign(c, JSON.parse(C.orig.get(c.id)));
            delete c.edited;
            delete c.fromRound;
            C.lvp = null;
          } else if (has("data-s-round")) {
            calOpen();
            quiet = false;
            fresh = true;
          }
          if (C.view === "main") saveSpec(m);
          again(K, quiet, fresh);
        });
      },
      /* the calibration's keys are the dock's own (calib-dock.js listens before the page); this page has no key of its own */
      key() {
        return false;
      },
      esc(K) {
        if (C.pop) {
          C.pop = null;
          again(K, true);
          return true;
        }
        if (C.rb) {
          C.rb = null;
          again(K, true);
          return true;
        }
        /* Escape while writing leaves the text first; the sheet stays open. */
        const f = document.activeElement;
        if (
          f &&
          f.closest &&
          f.closest("#view") &&
          (f.isContentEditable || f.matches("input:not([type=range]),textarea"))
        ) {
          f.blur();
          return true;
        }
        if (C.nf) {
          C.nf = null;
          again(K, true);
          return true;
        }
        if (C.add) {
          C.add = null;
          C.lvp = null;
          again(K, false);
          return true;
        }
        if (C.lvp) {
          C.lvp = null;
          again(K, true);
          return true;
        }
      }
    });
  })();
}
