/* Moonshine decision model (contract version "1"). No AI, no network, no random.
   It is built from parts. A COMPUTED part uses logic on the profile: words joined by OR inside a group, groups joined by AND or OR,
   a group can be negated (NOT), and IF steps turn the computed number into points. A part READ BY APP reads one or many
   sections with a prompt; a computed filter can narrow what it reads. Parts add up by a stated rule; IF rules can cap the result.
     AppDecide.profile(person, ctx)       one shape for every person (seed people and people of the paid search)
     AppDecide.part(part, P, ctx)         one part on one profile -> { v, label, why, pts, pass, kept, found, pending }
     AppDecide.crit(criterion, P, ctx)    one criterion -> { parts, base, score, pass, expr, fired, pending }
     AppDecide.match(criteria, P, ctx)    a need -> { gate: { pass, failed }, lines, score }   score 0 to 100, or 0 when the gate fails
     AppDecide.sentence(part)             the part in plain words
   ctx.readings[key] is the 0 to 10 level Moonshine read for a part (absent = not read yet).
   ctx.now (optional) is the date a role still open ("to today") ends at. A Date gives its year; a text gives a year only when it
   is exactly four digits or starts with four digits followed by "-" ("2027", "2027-01-15"); a number gives its whole part
   (Math.floor). Whatever the form, the year is used only when it is a whole number from 1900 to 2200; anything else (0, negative,
   1e6, "12345", "9 Dec 2026", NaN, Infinity, true, an object, an invalid Date) gives the clock's year. A valid Date or year inside
   the range is used as given, also when it lies before a role's start. Until 9 Dec 2026 the engine held a year written as a constant,
   so from 1 January a current role counted one year short. The date ends an open role and nothing else: never an age.
   A profile is built at one date: a profile passed in already built keeps the date it was built at. */
import { APPBRAND } from "./words.js";

export let AppDecide;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function (root) {
    "use strict";
    const D = {};
    const fold = s =>
      String(s == null ? "" : s)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
    const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    /* A word matches where a word of the text STARTS.
     A word written with "=" in front ("=leed", "=leed ap") is matched as a whole word, exactly, with no plural, whatever its length,
     so "=leed" finds "LEED" and "LEED-certified" and never "Leeds". The "=" is never shown: found words and sentences drop it. */
    /* the product's name of the settings (ui/words.js), in the words a person reads; the product's own name where no page set one */
    const PN = () => (APPBRAND && APPBRAND.name) || "Moonshine";
    const EXACT = /^\s*=\s*/,
      bare = w => String(w).replace(EXACT, "");
    const hasR0 = (text, w) => {
      const exact = EXACT.test(String(w)),
        k = fold(bare(w)).trim();
      if (!k) return false;
      const short = k.split(/\s+/).pop().length <= 3;
      return new RegExp(
        "(^|[^a-z0-9])" + esc(k) + (exact ? "(?=$|[^a-z0-9])" : short ? "(?:'?s)?(?=$|[^a-z0-9])" : "")
      ).test(text);
    };
    /* Every word or phrase matches WHOLE words, whatever its length; a plural
     "s" only when its last token has 3 characters or fewer; a word ending "*" is a stem and matches where a word starts ("tile lay*" finds
     "Tile layer"); a saved "=" word stays whole, no plural. A part without the stamp keeps the rule above, unchanged. The words are
     shown as written ("tile lay*"); only the "=" is dropped, as before. */
    const R2 = "r2",
      STEM = /\s*\*\s*$/;
    const hasR2 = (text, w) => {
      const exact = EXACT.test(String(w)),
        stem = STEM.test(String(w)),
        k = fold(bare(w).replace(STEM, "")).trim();
      if (!k) return false;
      const short = k.split(/\s+/).pop().length <= 3;
      return new RegExp(
        "(^|[^a-z0-9])" + esc(k) + (stem ? "" : exact || !short ? "(?=$|[^a-z0-9])" : "(?:'?s)?(?=$|[^a-z0-9])")
      ).test(text);
    };
    const has = (text, w, rule) => (rule === R2 ? hasR2(text, w) : hasR0(text, w));
    const words = g => ((g && g.words) || []).map(w => String(w).trim()).filter(Boolean);
    const yr = v => {
      if (typeof v === "number" && Number.isFinite(v)) return v;
      const m = String(v == null ? "" : v).match(/\d{4}/);
      return m ? +m[0] : null;
    };
    const r1 = n => Math.round(n * 10) / 10;
    const isDate = v => Object.prototype.toString.call(v) === "[object Date]";
    const yearOf = now => {
      const y = isDate(now)
        ? now.getFullYear()
        : typeof now === "number"
          ? Math.floor(now)
          : typeof now === "string" && /^\d{4}(-|$)/.test(now)
            ? +now.slice(0, 4)
            : NaN;
      return Number.isInteger(y) && y >= 1900 && y <= 2200 ? y : new Date().getFullYear();
    };
    const LEVEL = ["Junior", "Confirmed", "Senior", "Lead", "Director"];
    const SEC = {
      exp: "Experience",
      cur: "Current role",
      about: "About",
      skills: "Skills",
      lang: "Languages",
      edu: "Education",
      loc: "Location"
    };

    /* ---- one shape for every person ---- */
    function profile(p, ctx) {
      if (p && p.__appProfile) return p;
      p = p || {};
      const now = yearOf(ctx && ctx.now);
      const roles = (p.positions || p.roles || []).filter(Boolean).map((r, i) => {
        const y0 = yr(r.from != null ? r.from : r.y0),
          y1 = yr(r.to != null ? r.to : r.y1);
        return {
          i,
          title: String(r.title || r.t || ""),
          company: String(r.company || r.c || ""),
          y0,
          y1,
          text: fold([r.title || r.t, r.description || r.d, r.industry].filter(Boolean).join(" "))
        };
      });
      const span = rs => {
        /* years covered by these roles; two roles at the same time count once */
        const iv = rs
          .filter(r => r.y0 != null)
          .map(r => [r.y0, Math.max(r.y1 == null ? now : r.y1, r.y0 + 0.5)])
          .sort((a, b) => a[0] - b[0]);
        let sum = 0,
          end = -Infinity;
        iv.forEach(([a, b]) => {
          if (b > end) {
            sum += b - Math.max(a, end);
            end = b;
          }
        });
        return r1(sum);
      };
      const total = roles.some(r => r.y0 != null) ? span(roles) : Number.isFinite(+p.years_total) ? +p.years_total : 0;
      const cur = roles[0] || { title: "", text: "" },
        ct = fold(cur.title || p.headline || "");
      /* The level is a job level read from the current title (else the headline), never an age. The first group with a word wins: Director (4),
       Lead (3), Senior (2), Junior (0); with none, the years: 8 or more Senior (2), 3 or more Confirmed (1), else Junior (0). The title is
       prepared first: lower case, no accent, the dots of an initialism removed ("V.P." gives "vp"), any other dot,
       hyphen, slash, comma or bracket a space ("Vice-President", "team-leader", "Sr.Engineer", "(Senior)"). A word counts when no LETTER
       stands right before or after it (a digit may: "Senior2", "Lead1"), so "International" never reads "intern", "Partnerships" never
       "partner", "Head office" never "head of". "senior" and "junior" also count at the start of a longer word ("Seniorconsultant"),
       except seniority, seniorities, juniority, juniorities and juniorate. */
      const lt = ct
          .replace(/(?<![a-z])([a-z])\./g, "$1")
          .replace(/[.\-\/,()[\]{}]/g, " ")
          .replace(/\s+/g, " "),
        lw = re => new RegExp("(?:^|[^a-z])(?:" + re + ")").test(lt),
        level =
          p.level != null
            ? p.level
            : lw("(?:director|directors|head of|chief|vp|svp|evp|avp|vice president|partner|partners)(?![a-z])")
              ? 4
              : lw(
                    "(?:lead|leads|leader|leaders|teamlead|teamleader|projectlead|projectleader|techlead|principal|manager of)(?![a-z])"
                  )
                ? 3
                : lw("senior(?!it(?:y|ies))|(?:sr|expert|experts)(?![a-z])")
                  ? 2
                  : lw("junior(?!it(?:y|ies)|ate)|(?:jr|intern|trainee|trainees|assistant|assistants)(?![a-z])")
                    ? 0
                    : total >= 8
                      ? 2
                      : total >= 3
                        ? 1
                        : 0;
      const edu = (p.education || []).map(e =>
        typeof e === "string"
          ? e
          : [e.degree, (e.degrees || []).join(" "), e.field, (e.majors || []).join(" "), e.school]
              .filter(Boolean)
              .join(" ")
      );
      const langs = (p.languages || p.lang || []).map(l => (typeof l === "string" ? l : l && l.name)).filter(Boolean);
      const P = {
        __appProfile: true,
        name: p.name || p.n || "",
        roles,
        span,
        total,
        level,
        about: [p.headline, p.summary, p.about].filter(Boolean).join(" "),
        skills: (p.skills || []).map(String),
        langs,
        edu,
        loc: String(p.location || p.loc || "")
      };
      P.sec = {
        exp: roles.map(r => r.text).join(" "),
        cur: fold(cur.title || "") + " " + (cur.text || ""),
        about: fold(P.about),
        skills: fold(P.skills.join(" ")),
        lang: fold(langs.join(" ")),
        edu: fold(edu.join(" ")),
        loc: fold(P.loc)
      };
      return P;
    }
    const textOf = (P, secs) => (secs && secs.length ? secs : Object.keys(SEC)).map(s => P.sec[s] || "").join(" ");

    /* ---- the logic of a computed part: (a OR b) AND (c OR d) AND NOT (e) ---- */
    function cond(part, text) {
      const gs = (part.groups || []).filter(g => words(g).length);
      if (!gs.length) return { v: true, groups: [], none: true };
      const groups = gs.map(g => {
        const found = words(g)
          .filter(w => has(text, w, part.match))
          .map(bare);
        return { v: g.not ? !found.length : found.length > 0, found, not: !!g.not };
      });
      return { v: part.join === "or" ? groups.some(g => g.v) : groups.every(g => g.v), groups };
    }
    const stepOf = (steps, v) =>
      [...(steps || [])]
        .sort((a, b) => a.at - b.at)
        .filter(s => v >= s.at)
        .pop();
    function calc(part, P) {
      const m = part.measure || "years";
      let v = 0,
        why = "",
        kept = [],
        found = [],
        label = "";
      if (m === "years") {
        const ks = P.roles.filter(r => cond(part, r.text).v);
        kept = ks.map(r => r.i);
        v = P.span(ks);
        found = [
          ...new Set(
            P.roles.flatMap(r =>
              cond(part, r.text)
                .groups.filter(g => !g.not)
                .flatMap(g => g.found)
            )
          )
        ];
        why = ks.length
          ? `${ks.length} of ${P.roles.length} roles kept: ${ks.map(r => `${r.title || "role"} (${r.y0 || "?"} to ${r.y1 || "today"})`).join(", ")} = ${v} years`
          : P.roles.length
            ? "no role matches"
            : "the profile lists no role";
        label = `${v} years`;
      } else if (m === "total") {
        v = P.total;
        kept = P.roles.map(r => r.i);
        why = `${P.roles.length} roles = ${v} years`;
        label = `${v} years`;
      } else if (m === "level") {
        v = P.level;
        why = `${(P.roles[0] && P.roles[0].title) || "current role"}: ${LEVEL[v]}`;
        label = LEVEL[v];
      } else {
        const c = cond(part, textOf(P, part.secs)),
          pos = c.groups.filter(g => !g.not);
        found = pos.flatMap(g => g.found);
        if (m === "found") {
          v = pos.filter(g => g.v).length;
          label = `${v} of ${pos.length}`;
          why = found.length ? `found: ${found.join(", ")}` : "none found";
        } else {
          v = c.v && !c.none ? 1 : 0;
          label = v ? "true" : "false";
          why = found.length ? `found: ${found.join(", ")}` : "none found";
        }
      }
      const st = stepOf(part.steps, v),
        min = part.min == null ? 1 : part.min;
      return {
        kind: "calc",
        measure: m,
        v,
        label,
        why,
        kept,
        found,
        pts: st ? st.s : 0,
        step: st || null,
        pass: v >= min
      };
    }
    function read(part, P, ctx, prev) {
      const src = part.only ? prev.find(o => o && o.kind === "calc" && o.measure === "years") : null;
      const roles = src ? src.kept : P.roles.map(r => r.i),
        secs = part.secs && part.secs.length ? part.secs : ["exp"];
      if (src && !roles.length)
        return {
          kind: "read",
          v: 0,
          label: "nothing to read",
          why: `the computed filter keeps no role, so ${PN()} reads nothing`,
          skipped: true,
          roles: [],
          secs,
          pts: 0,
          pass: false
        };
      const got = ctx && ctx.readings ? ctx.readings[part.key] : undefined,
        pending = got == null,
        v = pending ? 0 : Math.max(0, Math.min(10, +got));
      const where =
        secs.map(s => SEC[s] || s).join(", ") +
        (src ? `, only the ${roles.length} kept role${roles.length === 1 ? "" : "s"}` : "");
      const lv = pending
        ? null
        : [...(part.levels || [])]
            .sort((a, b) => a.s - b.s)
            .filter(l => v >= l.s)
            .pop();
      return {
        kind: "read",
        v,
        label: pending ? "not read yet" : `level ${v}`,
        why: pending ? `${PN()} reads ${where} when asked` : `read in ${where}${lv && lv.t ? `: ${lv.t}` : ""}`,
        pending,
        roles,
        secs,
        pts: v,
        pass: !pending && v >= (part.min == null ? 5 : part.min)
      };
    }
    const part = (pt, P, ctx, prev) =>
      pt.kind === "read" ? read(pt, profile(P, ctx), ctx || {}, prev || []) : calc(pt, profile(P, ctx));

    /* ---- a criterion: its parts, how they add up, its IF rules ---- */
    const CMP = {
      lt: (a, b) => a < b,
      le: (a, b) => a <= b,
      eq: (a, b) => a === b,
      ge: (a, b) => a >= b,
      gt: (a, b) => a > b
    };
    const MIXW = { avg: "average", min: "lowest", max: "highest", w: "weighted average" };
    function crit(c, person, ctx) {
      const P = profile(person, ctx),
        outs = [];
      (c.parts || []).forEach(pt => outs.push(pt.on === false ? null : part(pt, P, ctx, outs)));
      const live = outs.map((o, i) => ({ o, i, pt: c.parts[i] })).filter(x => x.o),
        pending = live.some(x => x.o.pending),
        fired = [];
      if (c.type === "must") {
        let pass = live.length > 0 && (c.gate === "any" ? live.some(x => x.o.pass) : live.every(x => x.o.pass));
        (c.rules || []).forEach((r, k) => {
          const a = fact(r, outs, P);
          if (a != null && CMP[r.cmp || "lt"](a, +r.n) && r.act === "fail") {
            pass = false;
            fired.push(k);
          }
        });
        return {
          parts: outs,
          pass,
          pending,
          fired,
          expr:
            live.map(x => (x.o.pass ? "passes" : "fails")).join(c.gate === "any" ? " OR " : " AND ") +
            " = " +
            (pass ? "passes" : "fails")
        };
      }
      const pv = live.map(x => x.o.pts);
      let base = 0,
        expr = "";
      if (pv.length === 1) {
        base = pv[0];
        expr = String(base);
      } else if (pv.length) {
        if (c.mix === "min") {
          base = Math.min(...pv);
          expr = `lowest of (${pv.join(", ")}) = ${base}`;
        } else if (c.mix === "max") {
          base = Math.max(...pv);
          expr = `highest of (${pv.join(", ")}) = ${base}`;
        } else if (c.mix === "w") {
          const sh = live.map(x => +x.pt.share || 0),
            tot = sh.reduce((a, b) => a + b, 0) || 1;
          base = r1(pv.reduce((a, v, k) => a + v * sh[k], 0) / tot);
          expr = pv.map((v, k) => `${v} × ${Math.round((sh[k] / tot) * 100)}%`).join(" + ") + ` = ${base}`;
        } else {
          base = r1(pv.reduce((a, b) => a + b, 0) / pv.length);
          expr = `(${pv.join(" + ")}) / ${pv.length} = ${base}`;
        }
      }
      let score = base;
      (c.rules || []).forEach((r, k) => {
        const a = fact(r, outs, P);
        if (a == null || !CMP[r.cmp || "lt"](a, +r.n)) return;
        const before = score;
        if (r.act === "zero") score = 0;
        else if (r.act === "floor") score = Math.max(score, +r.v);
        else score = Math.min(score, +r.v);
        if (score !== before) fired.push(k);
      });
      return { parts: outs, base, score, pending, fired, expr, pass: score > 0 };
    }
    const fact = (r, outs, P) =>
      r.on === "total" ? P.total : r.on === "level" ? P.level : outs[+r.on] ? outs[+r.on].v : null;

    /* ---- a need: the gate, then the points ---- */
    function match(crits, person, ctx) {
      const P = profile(person, ctx),
        cx = id => (ctx && ctx[id] ? ctx[id] : ctx || {});
      const lines = (crits || []).map(c => ({ c, r: crit(c, P, cx(c.id)) })),
        musts = lines.filter(l => l.c.type === "must"),
        nices = lines.filter(l => l.c.type !== "must");
      const failed = musts.filter(l => !l.r.pass).map(l => l.c.id),
        tw = nices.reduce((a, l) => a + (+l.c.w || 0), 0) || 1;
      const pts = nices.reduce((a, l) => a + (l.r.score * (+l.c.w || 0)) / tw, 0);
      return {
        gate: { pass: !failed.length, failed },
        lines,
        points: Math.round(pts * 10),
        score: failed.length ? 0 : Math.round(pts * 10),
        pending: lines.some(l => l.r.pending)
      };
    }

    /* ---- plain words ---- */
    const orList = g =>
      words(g)
        .map(w => (EXACT.test(w) ? `${bare(w)} (whole word)` : w))
        .join(" or ");
    function logic(pt) {
      const gs = (pt.groups || []).filter(g => words(g).length);
      return gs
        .map(g => (g.not ? "not " : "") + (gs.length > 1 ? `(${orList(g)})` : orList(g)))
        .join(pt.join === "or" ? " or " : " and ");
    }
    function sentence(pt) {
      const secs = (pt.secs && pt.secs.length ? pt.secs : Object.keys(SEC)).map(s => SEC[s] || s).join(", "),
        lg = logic(pt);
      if (pt.kind === "read")
        return `${PN()} reads ${(pt.secs && pt.secs.length ? pt.secs : ["exp"]).map(s => SEC[s] || s).join(", ")}${pt.only ? ", only the roles the computed rule keeps" : ""}${pt.ask ? `, for: ${pt.ask}` : ""}`;
      return {
        years: `Sums the years of the roles that mention ${lg || "any word"}`,
        total: "Sums the years of every role",
        level: "Reads the seniority level of the current role",
        found: `Counts how many of these are found in ${secs}: ${lg}`,
        flag: `Checks in ${secs}: ${lg}`
      }[pt.measure || "years"];
    }
    Object.assign(D, {
      profile,
      part,
      crit,
      match,
      cond,
      sentence,
      logic,
      stepOf,
      LEVEL,
      SEC,
      MIXW,
      has: (t, w, rule) => has(fold(t), w, rule),
      fold,
      R2
    });
    AppDecide = D;
    if (typeof module !== "undefined" && module.exports) module.exports = D;
  })(typeof window !== "undefined" ? window : globalThis);
}
