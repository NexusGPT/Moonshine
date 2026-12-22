/*
   Looks like shit"). The head: picture or initials, name, role line, fact chips (gender and birth year when the source gives them, owner
   5 Dec: "Keep and show them"), Skip, Add to the need, Back to the list. Left: About, Experience, Education, Skills. Right: the match box
   and one compact Contact box (each email and phone on one line with a copy button, then the links as chips, each address once).
   While the person is only the list line (lite: loading, or its record could not load) no Contact box is drawn: the list holds no contact
   (part F, F3). Gender and birth date come from the page's PRIV store only, never from the person object the score reads. O01SRP: full, contact. */
/** @import { App, Education, Needs, Person, PersonContact, PersonPrivate, Position, SearchRec, ServicePerson } from "../../../src/screen-types.ts" */
/** @typedef {{ ps: Position[], ed: Education[], sk: string[], lg: { name: string, level?: string }[], about: string }} Prof */
/** @typedef {{ fs: string | null | undefined, prof: (p: Person) => Prof, recent: <T extends { from?: unknown, to?: unknown }>(list: T[]) => T[], span: (a: unknown, b: unknown) => string, priv: (p: Person) => PersonPrivate | null, i: number, inNeed: boolean, avail?: (p: Person) => string, scored: boolean, ring: (p: Person, n: number) => string, parts: (p: Person) => string }} FullHelpers */
/** @typedef {{ k?: string, msg?: string }} RnState */
/** @typedef {{ error?: string | { message?: string }, outOfCredits?: boolean, busy?: string[], people?: ServicePerson[], contact?: { email?: string, phone?: string, askedAt?: string } }} PersonAnswer */
/** @typedef {{ st: number, j: PersonAnswer | null, msg: string }} PersonReply */
/** @typedef {{ record: number, email: number, phone: number }} RnCost */
/** @typedef {{ st: Map<string, RnState>, cost: RnCost | null, costAsk: boolean, fresh: Set<string>, hooks: (() => void)[], fill?: (p: Person, x: ServicePerson) => void, refull?: (id: string) => void, ticked?: () => Person[] }} RnStore */
import { APPSERVICE } from "./words.js";
import { O01X } from "./data.js";
import { APP } from "../_kit/app.js";
import { near, one } from "./dom.js";

/** @type {HTMLElement | null} */
export let O01RNPOP;
/**
 * @type {{
 *   full: (K: App, X: Needs, S: SearchRec, p: Person, h: FullHelpers) => string, contact: (K: App, p: Person, notAsked?: boolean) => string,
 *   fit: (K: App, p: Person) => string, born: (v: PersonPrivate | null) => string, MONTHS: string[],
 *   rnContact: (x: ServicePerson, base: PersonContact | undefined) => PersonContact, isRn: (p: Person) => boolean, rnId: (p: Person) => string,
 *   block: (K: App, p: Person) => string, ask: (p: Person) => Promise<void>, bulk: (K: App, people: Person[], from: HTMLElement) => void,
 *   cost: () => RnCost | null, RN: RnStore, redrawAll: () => void, canAsk: (p: Person, runId?: string) => boolean,
 *   ctBox: (K: App, p: Person, runId?: string) => string
 * }}
 */
export let O01SRP;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (() => {
    const str = (/** @type {unknown} */ v) => (v == null ? "" : String(v).trim());
    const MONTHS = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December"
    ];
    const linkKey = (/** @type {unknown} */ u) =>
      str(u)
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/^www\./, "")
        .replace(/[?#].*$/, "")
        .replace(/\/+$/, "");
    const netName = (/** @type {unknown} */ n, /** @type {unknown} */ u) => {
      const v = str(n).toLowerCase() || (str(u).match(/^https?:\/\/(?:www\.)?([^./]+)\./i) || [])[1] || "";
      /** @type {{ [name: string]: string }} */
      const M = {
        linkedin: APPSERVICE.searchHead,
        github: "GitHub",
        stackoverflow: "Stack Overflow",
        twitter: "Twitter",
        x: "X",
        facebook: "Facebook",
        wordpress: "WordPress",
        gitlab: "GitLab",
        medium: "Medium"
      };
      return M[v.replace(/[\s_-]/g, "")] || (v ? v[0].toUpperCase() + v.slice(1) : "Profile");
    };
    /* each email and phone once, with its kind; each link once (the person's address in the people search counts) */
    /** @param {boolean} [notAsked] */
    function contact(/** @type {App} */ K, /** @type {Person} */ p, notAsked) {
      const c = p.contact || {},
        E = K.esc;
      const mails = [
        ...new Set(
          [
            c.recommendedPersonalEmail,
            ...(c.personalEmails || []),
            c.workEmail,
            ...(c.emails || []).map(e => e && e.address),
            p.email
          ]
            .map(str)
            .filter(Boolean)
        )
      ];
      const kind = (/** @type {string} */ a) =>
        a === str(c.recommendedPersonalEmail)
          ? "Personal, recommended"
          : (c.personalEmails || []).map(str).includes(a)
            ? "Personal"
            : a === str(c.workEmail)
              ? "Professional"
              : str(((c.emails || []).find(e => e && str(e.address) === a) || {}).type) || "Email";
      const tels = [...new Set([c.mobilePhone, ...(c.phones || []), p.phone].map(str).filter(Boolean))];
      const seen = new Set(),
        links = [...(p.linkedin ? [{ network: "linkedin", url: p.linkedin }] : []), ...(c.profiles || [])]
          .filter(q => q && /^https?:\/\//i.test(str(q.url)))
          .filter(q => {
            const k = linkKey(q.url);
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          });
      const line = (
        /** @type {string} */ ic,
        /** @type {string} */ v,
        /** @type {string} */ l,
        /** @type {string} */ href
      ) =>
        `<div class="o01sr-ct" data-ct="${ic}">${K.ic(ic)}<a class="e" href="${E(href)}" data-tip="${E(v)}">${E(v)}</a><small>${E(l)}</small><button class="btn icon xs" data-sr-copy="${E(v)}" aria-label="Copy ${E(v)}" data-tip="Copy">${K.ic("copy")}</button></div>`;
      const body = [
        ...mails.map(a => line("mail", a, kind(a), "mailto:" + a)),
        ...tels.map(t =>
          line("phone", t, t === str(c.mobilePhone) ? "Mobile" : "Phone", "tel:" + t.replace(/[^\d+]/g, ""))
        )
      ].join("");
      const ch = links
        .map(q => {
          const nm = netName(q.network, q.url);
          return `<a class="chip sm" href="${E(q.url)}" target="_blank" rel="noopener" data-ct-link data-tip="${E(q.url.replace(/^https?:\/\//i, ""))}">${K.ic(nm === APPSERVICE.searchHead ? "search" : "link")}${E(nm)}</a>`;
        })
        .join("");
      return (
        (body || (notAsked ? "" : `<p class="o01na" data-ct-none>No email or phone found for this person.</p>`)) +
        (ch ? `<div class="o01sr-cl">${ch}</div>` : "")
      ); /* notAsked: the e-mail and phone can still be asked (ctBox) */
    }
    const born = (/** @type {PersonPrivate | null} */ v) => {
      if (!v) return "";
      const d = str(v.birthDate),
        m = d.match(/^(\d{4})/);
      return m ? m[1] : v.birthYear ? String(v.birthYear) : "";
    };
    /* the whole birth date as the record gives it ("14 March 1979"), for the chip's tip: the chip shows the year as drawn, nothing is lost */
    const dob = (/** @type {PersonPrivate | null} */ v) => {
      const m = v ? str(v.birthDate).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/) : null;
      return m && m[2] ? (m[3] ? `${+m[3]} ` : "") + `${MONTHS[+m[2] - 1]} ${m[1]}` : "";
    };
    /* The search's own judgment of the person (p.fit, as the people search answered it), drawn apart from the app's score and never added
     to it: its number of 100 ("Search fit"), its one-line reason, and each requirement or preference it checked, one short line each
     (the profile text it rests on as the line's tip). Nothing when the search judged nothing. */
    /** @type {{ [verdict: string]: string[] }} */
    const FV = {
      met: ["Met", "good", "check"],
      not_met: ["Not met", "bad", "x"],
      not_shown: ["Not shown", "warn", "circle-help"]
    };
    function fit(/** @type {App} */ K, /** @type {Person} */ p) {
      const f = p && p.fit && typeof p.fit === "object" ? p.fit : null;
      if (!f) return "";
      const E = K.esc,
        n = typeof f.score === "number" && Number.isFinite(f.score) ? Math.round(f.score) : null,
        why = str(f.reason),
        cs = (Array.isArray(f.checks) ? f.checks : []).filter(c => c && Object.hasOwn(FV, c.verdict) && str(c.label));
      if (n == null && !why && !cs.length) return "";
      return `<div class="o01sr-sfit" data-search-fit>${n != null ? `<div class="o01sr-fsc"><span><b class="num" data-search-fit-score>${n}</b><small>out of 100, from ${E(APPSERVICE.search)}</small></span></div>` : ""}${why ? `<p data-search-fit-reason>${E(why)}</p>` : ""}${
        cs.length
          ? `<ul class="o01sr-sfc">${cs
              .map(c => {
                const v = FV[c.verdict];
                return `<li data-search-fit-check="${c.verdict}" data-tip="${E(v[0] + (str(c.evidence) ? ": " + str(c.evidence) : ""))}"><span class="o01mk t-${v[1]}">${K.ic(v[2])}</span><span class="e">${E(c.label)}</span>${c.field === "preference" ? "<small>preferred</small>" : ""}</li>`;
              })
              .join("")}</ul>`
          : ""
      }</div>`;
    }
    function full(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {SearchRec} */ S,
      /** @type {Person} */ p,
      /** @type {FullHelpers} */ h
    ) {
      const E = K.esc,
        f = h.prof(p),
        lite = !!p.lite,
        v = h.priv(p),
        g = v ? str(v.gender) : "",
        by = born(v);
      const p0 = (p.positions || [])[0] || {},
        role =
          [p0.title || p.headline, p0.company].map(str).filter(Boolean).join(" at ") ||
          str(p.current); /* drawing: "Software Developer at Brightmoor Systems" */
      /**
       * @param {string} id
       * @param {string} l
       * @param {string} ic
       * @param {string} body
       * @param {number} [n]
       */
      const sec = (id, l, ic, body, n) =>
        `<section class="card o01sr-ps2" data-sec="${id}"><h3>${K.ic(ic)}${l}${n ? `<span class="cntb">${n}</span>` : ""}</h3>${body}</section>`;
      /** @param {string} [t] */
      const none = t => `<p class="o01na">${t || "Not stated"}</p>`;
      /** @param {string} [a] */
      const chip = (/** @type {string} */ ic, /** @type {unknown} */ t, /** @type {string | undefined} */ a) =>
        `<span class="chip sm" ${a || ""}>${ic ? K.ic(ic) : ""}${E(t)}</span>`;
      const marks = `${p.open_to_work === true ? `<span class="o01sr-otw lg" data-otw>Open to work</span>` : ""}${h.avail ? h.avail(p) : ""}`,
        facts = [
          chip("map-pin", p.location || K.city(p) || "Place not stated"),
          p.years_total != null ? chip("clock", `${p.years_total} years of experience`) : "",
          f.lg.length ? chip("globe", f.lg.map(l => l.name).join(", ")) : "",
          g || by
            ? chip(
                "user",
                [g ? g[0].toUpperCase() + g.slice(1) : "", by ? "born " + by : ""].filter(Boolean).join(" · "),
                `data-pdl-facts${dob(v) ? ` data-tip="${E("Born " + dob(v))}"` : ""}`
              )
            : "",
          p.pdl ? chip("database", "From the paid people search") : p.bo ? chip("database", "In CRM") : "",
          chip("search", "Found by this search", `data-tip="${E("Found by " + S.name + ", " + S.foundAt(p))}"`)
        ].join("");
      const ps = h.recent(f.ps),
        ed = h.recent(f.ed),
        sk = f.sk;
      const left = [
        sec("about", "About", "user", f.about ? `<p class="o01sr-ft">${E(f.about)}</p>` : none()),
        sec(
          "exp",
          "Experience",
          "briefcase",
          ps.length
            ? ps
                .map(
                  x =>
                    `<div class="o01sr-job"><b>${E(x.title || "Role not stated")}</b><small>${E([x.company, h.span(x.from, x.to), x.location].filter(Boolean).join(" · "))}</small>${str(x.description) ? `<p>${E(x.description)}</p>` : ""}</div>`
                )
                .join("")
            : none(),
          ps.length
        ),
        sec(
          "edu",
          "Education",
          "book",
          ed.length
            ? ed
                .map(
                  x =>
                    `<div class="o01sr-job"><b>${E([x.degree, x.field].filter(Boolean).join(", ") || x.school || "Not stated")}</b><small>${E([x.degree || x.field ? x.school : "", h.span(x.from, x.to)].filter(Boolean).join(" · "))}</small></div>`
                )
                .join("")
            : none()
        ),
        sec(
          "skills",
          "Skills",
          "tag",
          sk.length
            ? `<div class="o01sr-fc">${sk
                .slice(0, 12)
                .map(x => `<span class="chip sm">${E(x)}</span>`)
                .join(
                  ""
                )}${sk.length > 12 ? `<button class="chip sm more" data-sr-skall data-tip="${E(sk.slice(12).join(", "))}">+${sk.length - 12}</button>` : ""}</div>`
            : none(),
          sk.length
        )
      ].join("");
      const match = h.scored
        ? `<div class="o01sr-fsc">${h.ring(p, 46)}<span><small>out of 100</small></span></div>${h.parts(p)}`
        : `<div class="o01sr-mn"><span class="o01sr-ring0 lg" aria-hidden="true">${K.ic("scale")}</span><div><b>Not scored yet</b><small>The need has no confirmed assessment criteria.</small></div></div><button class="btn pri sm" data-sr-setcrit>${K.ic("sparkles")}Set the criteria</button>`;
      const fst = h.fs || S.fullState,
        rnp = p.vendor === "renidly",
        sf = fit(K, p); /* renidly-info B1: a renidly person's own read state (h.fs), else the search's */
      const quiet = lite
        ? `<p class="muted o01sr-fx" data-full-state="${fst === "fail" ? "fail" : "wait"}">${fst === "fail" ? "The full record of this person could not be loaded. Shown: what the list holds." : "Loading the full record of this person."}${fst === "fail" && rnp ? `<button class="btn sm o01rn-rf" data-rn-refull="${E(p.id)}">${K.ic("rotate-cw")}Try again</button>` : ""}</p>`
        : "";
      return `<div class="o01sr-full o01sr-pf2" data-sr-fullbox role="dialog" aria-label="Full profile of ${E(p.name || p.short || "")}">
      <header class="o01sr-fh">${K.av(p, 64)}<div class="tt"><h2>${E(p.name || p.short || "Name not stated")}${marks}</h2><small>${E(role || "Role not stated")}</small><span class="o01sr-facts">${facts}</span></div><span class="sp"></span>
        <button class="btn" data-sr-skip="${h.i}">${K.ic("minus")}Skip</button>${h.inNeed ? `<span class="pill t-ink">${K.ic("check")}In the need</span>` : `<button class="btn pri" data-sr-add="${h.i}">${K.ic("bookmark")}Add to the need</button>`}<button class="btn" data-sr-full data-tip="Back to the list  Esc">${K.ic("minimize-2")}Back to the list</button></header>
      <div class="o01sr-fb">${quiet ? `<div class="o01sr-fq">${quiet}</div>` : ""}<div class="o01sr-fl">${left}</div><div class="o01sr-fr2">${sec("match", "Match with this need", "scale", match)}${sf ? sec("fit", "Search fit", "search", sf) : ""}${rnp ? sec("contact", "Contact", "mail", O01SRP.block(K, p) + (p.linkedin ? `<div class="o01sr-cl"><a class="chip sm" href="${E(p.linkedin)}" target="_blank" rel="noopener" data-ct-link data-tip="${E(p.linkedin.replace(/^https?:\/\//i, ""))}">${K.ic("search")}${APPSERVICE.searchHead}</a></div>` : "")) : lite ? "" : sec("contact", "Contact", "mail", ctBox(K, p, S.runId))}</div></div></div>`;
    }
    /* A person whose source is renidly (vendor "renidly") gets, in its Contact box, ONE button
     "Get full info": the email and the phones are asked only on its click (POST people-search/person { runId, id, contact: true }), never by a
     load, a hover or a redraw. The cost line reads GET people-search/person/cost once. States per person: never asked, asking, answered,
     partly failed, busy, out of credits. What a press returned goes on the person (contact) and, for a found person kept in a need, into its
     found record (X.foundContact). The block is drawn by rnBlock and redrawn in place (data-rn-box), so nothing else of the page moves. */
    /** @type {RnStore} */
    const RN = { st: new Map(), cost: null, costAsk: false, fresh: new Set(), hooks: [] };
    const isRn = (/** @type {Person} */ p) => !!(p && p.vendor === "renidly");
    const rnId = (/** @type {Person} */ p) => str(p && p.id).replace(/^pdl-/, "");
    /** @type {{ [ch: string]: string }} */
    const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
    const ATT = (/** @type {unknown} */ v) => String(v == null ? "" : v).replace(/[&<>"]/g, c => ENT[c]);
    const KK = () => APP;
    /* the person's contact as renidly answered it: the UI keeps phones as numbers (every reader of contact.phones reads strings); the server's
     phone list (number, type, line type, country, shared) is kept whole as phoneDetails */
    function rnContact(/** @type {ServicePerson} */ x, /** @type {Person["contact"]} */ base) {
      const c = { ...(base || {}) },
        /** @type {<T>(v: T[] | undefined) => T[]} */
        ar = v => (Array.isArray(v) ? v : []);
      c.workEmail = str(x.workEmail) || null;
      c.emailConfidence = str(x.emailConfidence) || null;
      c.emailCatchAll = typeof x.emailCatchAll === "boolean" ? x.emailCatchAll : null;
      const det = ar(x.phones)
        .filter(q => q && str(q.number))
        .map(q => ({
          number: str(q.number),
          type: str(q.type) || null,
          lineType: str(q.lineType) || null,
          country: str(q.country) || null,
          shared: typeof q.shared === "boolean" ? q.shared : null
        }));
      const nums = ar(x.phoneNumbers).map(str).filter(Boolean);
      c.phoneNumbers = nums.length ? nums : det.map(q => q.number);
      c.phones = c.phoneNumbers.slice();
      c.phoneDetails = det;
      const a = x.contactAsked && typeof x.contactAsked === "object" ? x.contactAsked : {};
      c.contactAsked = { ...(a.email ? { email: str(a.email) } : {}), ...(a.phone ? { phone: str(a.phone) } : {}) };
      c.contactAskedAt = str(x.contactAskedAt) || null;
      return c;
    }
    function cost() {
      if (RN.cost || RN.costAsk) return RN.cost;
      RN.costAsk = true;
      fetch("/api/v3/people-search/person/cost")
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          if (j && Number.isFinite(+j.email) && Number.isFinite(+j.phone)) {
            RN.cost = { record: +j.record || 0, email: +j.email, phone: +j.phone };
            redrawAll();
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!RN.cost) RN.costAsk = false;
        });
      return null;
    }
    const dm = (/** @type {unknown} */ iso) => {
      const d = new Date(str(iso));
      return Number.isFinite(d.getTime()) ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : "";
    };
    const kindOf = (/** @type {{ number?: string, lineType?: string | null, type?: string | null }} */ q) => {
      const k = str(q.lineType || q.type)
        .toLowerCase()
        .replace(/_/g, " ");
      return k ? k[0].toUpperCase() + k.slice(1) : "Phone";
    };
    const OUTNAME = (/** @type {unknown} */ s) =>
      str(s)
        .replace(/^The people search\b/, `${APPSERVICE.searchHead}, the paid people search,`)
        .replace(/ The people already read are kept\./, "")
        .replace(
          / Add credits, then press Continue\./,
          ` Add credits in ${APPSERVICE.search}, then press Get full info again.`
        );
    function rnBlock(/** @type {App} */ K, /** @type {Person} */ p) {
      const E = K.esc,
        c = p.contact || {},
        a = c.contactAsked || {},
        id = str(p.id),
        s = RN.st.get(id) || {},
        cs = RN.cost || cost();
      const mail = str(c.workEmail),
        det =
          Array.isArray(c.phoneDetails) && c.phoneDetails.length
            ? c.phoneDetails
            : (c.phones || []).map(n => ({ number: str(n) })).filter(q => q.number);
      const done = !!c.contactAskedAt || (!!a.email && !!a.phone),
        fr = RN.fresh.has(id) ? " o01sr-pvin" : "";
      const copy = (/** @type {string} */ v) =>
        `<button class="btn icon xs" data-rn-copy="${E(v)}" aria-label="Copy ${E(v)}" data-tip="Copy">${K.ic("copy")}</button>`;
      const cf = str(c.emailConfidence),
        cn = cf.replace(/%$/, ""),
        cv = /^\d+(\.\d+)?$/.test(cn) ? +cn : null,
        conf = !cf
          ? ""
          : cv != null
            ? `${Math.round(cv <= 1 && cn.includes(".") ? cv * 100 : cv)}% confidence`
            : `${cf.toLowerCase()} confidence`;
      const tags = [
        conf ? `<span class="pill t-mute o01rn-tag" data-rn-conf>${E(conf)}</span>` : "",
        c.emailCatchAll === true ? `<span class="pill t-warn o01rn-tag" data-rn-catch>catch-all domain</span>` : ""
      ].join("");
      const mailL = mail
        ? `<div class="o01sr-ct o01rn-l${fr}" data-ct="mail" data-rn-mail>${K.ic("mail")}<a class="e" href="mailto:${E(mail)}" data-tip="${E(mail)}">${E(mail)}</a>${copy(mail)}</div>${tags ? `<div class="o01rn-tags${fr}" data-rn-tags>${tags}</div>` : ""}`
        : a.email
          ? `<p class="o01na o01rn-l${fr}" data-rn-none="email">No email found</p>`
          : "";
      const telL = det.length
        ? det
            .map(
              q =>
                `<div class="o01sr-ct o01rn-l${fr}" data-ct="phone" data-rn-phone>${K.ic("phone")}<a class="e" href="tel:${E(q.number.replace(/[^\d+]/g, ""))}" data-tip="${E(q.number)}">${E(q.number)}</a><small>${E(kindOf(q))}</small>${copy(q.number)}</div>`
            )
            .join("")
        : a.phone
          ? `<p class="o01na o01rn-l${fr}" data-rn-none="phone">No phone found</p>`
          : "";
      const part1 = !!(a.email || a.phone) && !(a.email && a.phone);
      const head = `<div class="o01rn" data-rn-box="${E(id)}" data-rn-state="${done ? "answered" : s.k === "ask" || s.k === "busy" || s.k === "out" ? s.k : part1 ? "partial" : s.k || "never"}">`;
      if (done)
        return `${head}${mailL}${telL}<p class="muted o01rn-at${fr}" data-rn-done>Asked on ${E(dm(c.contactAskedAt || a.email || a.phone))}. Nothing more to ask.</p></div>`;
      if (!p.runId)
        return `${head}${mailL}${telL}<p class="muted o01rn-ln" data-rn-norun>The search that found this person is not known here, so ${APPSERVICE.search} cannot be asked from this page.</p></div>`;
      const per = (cs ? cs.email + cs.phone : 10) + (p.lite ? (cs ? cs.record : 1) : 0);
      if (s.k === "ask") {
        const sk = (a.email ? 0 : 1) + (a.phone ? 0 : 1);
        return `${head}${mailL}${telL}${`<span class="o01rn-sk" aria-hidden="true"></span>`.repeat(Math.max(sk, 2))}<button class="btn pri o01rn-b" data-rn-ask="${E(id)}" disabled aria-busy="true"><span class="o01sr-spin"></span>Asking ${APPSERVICE.search}…</button><p class="muted o01rn-ln" data-rn-line>Email and phone from ${APPSERVICE.search}</p></div>`;
      }
      const partial = !!(a.email || a.phone) && !(a.email && a.phone),
        miss = !a.email ? "email" : "phone",
        one = cs ? (miss === "email" ? cs.email : cs.phone) : 5;
      const line =
        s.k === "busy"
          ? `<p class="o01rn-ln o01rn-warn" data-rn-busy>This person is being asked by another request. Try again in a moment.</p>`
          : s.k === "out"
            ? `<p class="o01rn-ln o01rn-warn" data-rn-out>${E(OUTNAME(s.msg))}</p>`
            : partial
              ? `<p class="muted o01rn-ln" data-rn-partial>The ${miss} could not be read. Only the missing part is asked again · ${one} credits</p>`
              : s.k === "fail"
                ? `<p class="o01rn-ln o01rn-warn" data-rn-fail>${APPSERVICE.searchCap} did not answer: ${E(str(s.msg).replace(/[.\s]+$/, ""))}. Email and phone from ${APPSERVICE.search} · ${per} credits</p>`
                : `<p class="muted o01rn-ln" data-rn-line>Email and phone from ${APPSERVICE.search}${cs ? ` · ${per} credits` : ""}</p>`;
      const again = partial || s.k === "fail";
      return `${head}${mailL}${telL}<button class="btn pri o01rn-b" data-rn-ask="${E(id)}">${K.ic(again ? "rotate-cw" : "mail")}${again ? "Try again" : "Get full info"}</button>${line}</div>`;
    }
    /* the people drawn with a block, by id (the click finds its person here); in place: every block of that person is drawn again */
    /** @type {Map<string, Person>} */
    const SEEN = new Map();
    const seen = (/** @type {Person} */ p) => {
      if (p && p.id != null) SEEN.set(str(p.id), p);
      return p;
    };
    function redrawOne(/** @type {string} */ id) {
      const K = KK(),
        p = SEEN.get(id);
      if (!K || !p) return;
      document.querySelectorAll(`[data-rn-box="${ATT(id).replace(/["\\]/g, "\\$&")}"]`).forEach(el => {
        const w = document.createElement("div");
        w.innerHTML = rnBlock(K, p);
        const n = w.firstElementChild;
        if (n) {
          el.replaceWith(n);
          K.icons && K.icons();
        }
      });
    }
    function redrawAll() {
      [...SEEN.keys()].forEach(redrawOne);
    }
    /* a person of the answer laid on the person drawn: the search screen replaces the whole person (hook "fill", it knows its own person shape);
     any other page takes the contact only. A found person kept in a need gets its found record updated (data.js X.foundContact). */
    function take(/** @type {Person} */ p, /** @type {ServicePerson} */ x) {
      const fill = RN.fill;
      if (fill && !p.xf) fill(p, x);
      else p.contact = rnContact(x, p.contact);
      const X = O01X,
        q = X && X.foundOf && X.foundOf(p.id) ? X : null;
      if (q && typeof q.foundContact === "function" && p.contact) q.foundContact(p.id, p.contact);
    }
    /** @returns {Promise<PersonReply>} */
    const errOf = async (/** @type {Response} */ r) => {
      /** @type {PersonAnswer | null} */
      let j = null;
      try {
        j = await r.json();
      } catch (e) {
        j = null;
      }
      return {
        st: r.status,
        j,
        msg: str(j && j.error && (typeof j.error === "string" ? j.error : j.error.message || j.error))
      };
    };
    const isOut = (/** @type {unknown} */ m) => /no credits left/i.test(str(m));
    async function ask(/** @type {Person} */ p) {
      const id = str(p.id);
      if (!isRn(p) || !p.runId || (RN.st.get(id) || {}).k === "ask") return;
      RN.st.set(id, { k: "ask" });
      redrawOne(id);
      let res = null;
      try {
        const r = await fetch("/api/v3/people-search/person", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ runId: p.runId, id: rnId(p), contact: true })
        });
        res = await errOf(r);
      } catch (e) {
        res = { st: 0, j: null, msg: "the server could not be reached" };
      }
      const j = res.j,
        x = res.st === 200 && j && Array.isArray(j.people) ? j.people[0] : null;
      if (res.st === 409) RN.st.set(id, { k: "busy" });
      else if (x && j) {
        take(p, x);
        RN.fresh.add(id);
        setTimeout(() => {
          RN.fresh.delete(id);
        }, 600);
        RN.st.set(
          id,
          j.error
            ? j.outOfCredits || isOut(j.error)
              ? { k: "out", msg: str(j.error) }
              : { k: "fail", msg: str(j.error) }
            : {}
        );
        if (!j.error) RN.st.delete(id);
      } else if (res.st === 200 && j && Array.isArray(j.busy) && j.busy.length) RN.st.set(id, { k: "busy" });
      else
        RN.st.set(
          id,
          isOut(res.msg) || (j && j.outOfCredits)
            ? { k: "out", msg: res.msg }
            : { k: "fail", msg: res.msg || `the server answered ${res.st}` }
        );
      redrawOne(id);
      RN.hooks.forEach(f => {
        try {
          f();
        } catch (e) {
          /* a page's redraw */
        }
      });
    }
    /* B4: the bulk press of the ticked people of a search: one confirm popup (an .o01ov layer: the whole window darkens and blurs), then ONE request
     of at most 50 ids; the answer's people are laid on their persons, the busy ones are named busy; one toast counts the emails and phones read */
    const BULK_MAX = 50;
    function bulk(/** @type {App} */ K, /** @type {Person[]} */ people, /** @type {HTMLElement} */ from) {
      const ps = people.filter(p => isRn(p) && p.runId),
        n = ps.length;
      if (!n) return;
      const now = ps.slice(0, BULK_MAX),
        cs = RN.cost || cost(),
        per = cs ? cs.email + cs.phone : 10,
        rec1 = cs ? cs.record : 1,
        nl = now.filter(p => p.lite).length,
        C = now.length * per + nl * rec1;
      const pop = (O01RNPOP = document.createElement("div"));
      pop.className = "o01ov e29-ov o01rn-ov";
      pop.dataset.rnPop = "";
      pop.innerHTML = `<div class="e29-pop" role="dialog" aria-modal="true" aria-labelledby="o01rn-pt" style="width:min(460px,100%)"><div class="e29-ph"><span class="tile">${K.ic("mail")}</span><div class="t"><h3 id="o01rn-pt" data-rn-ptitle>Get full info for ${n} people</h3>
      <p data-rn-pbody>Email and phone from ${APPSERVICE.search}${n > BULK_MAX ? ", the first 50 now" : ""}: up to ${C} credits (${per} a person${nl ? `, plus ${rec1} for ${nl === 1 ? "the 1 person" : `each of the ${nl} people`} whose full record is not read yet` : ""}; a person already asked costs nothing)</p></div><button class="btn icon sm" data-rn-px aria-label="Close">${K.ic("x")}</button></div>
      <div class="e29-pf"><span class="sp"></span><button class="btn" data-rn-px>Cancel</button><button class="btn pri" data-rn-pgo>${K.ic("mail")}Get full info</button></div></div>`;
      document.body.appendChild(pop);
      K.icons && K.icons();
      const close = () => {
        window.removeEventListener("keydown", key, true);
        try {
          if (pop.matches(":popover-open")) pop.hidePopover();
        } catch (e) {
          /* not lifted */
        }
        pop.remove();
        if (O01RNPOP === pop) O01RNPOP = null;
        if (from && from.isConnected) from.focus({ preventScroll: true });
      };
      const key = (/** @type {KeyboardEvent} */ e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          close();
        }
      };
      window.addEventListener(
        "keydown",
        key,
        true
      ); /* on window: before the shell's own Escape (document, capture), which would close the side panel first */
      pop.addEventListener("click", e => {
        if (near(e, "[data-rn-px]") || e.target === pop) {
          e.preventDefault();
          return close();
        }
        if (near(e, "[data-rn-pgo]")) {
          e.preventDefault();
          close();
          go(K, now);
        }
      });
      setTimeout(() => {
        const b = one(pop, "[data-rn-pgo]");
        if (b) b.focus({ preventScroll: true });
      }, 30);
    }
    async function go(/** @type {App} */ K, /** @type {Person[]} */ now) {
      const runId = now[0].runId,
        list = now.filter(p => p.runId === runId);
      list.forEach(p => {
        RN.st.set(str(p.id), { k: "ask" });
        seen(p);
        redrawOne(str(p.id));
      });
      let res = null;
      try {
        const r = await fetch("/api/v3/people-search/person", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ runId, ids: list.map(rnId), contact: true })
        });
        res = await errOf(r);
      } catch (e) {
        res = { st: 0, j: null, msg: "the server could not be reached" };
      }
      const j = res.j,
        by = new Map(list.map(p => [rnId(p), p])),
        busy = new Set(j && Array.isArray(j.busy) ? j.busy.map(str) : []);
      let em = 0,
        ph = 0;
      if (res.st === 200 && j && Array.isArray(j.people)) {
        j.people.forEach(x => {
          const p = by.get(str(x && x.id));
          if (!p) return;
          take(p, x);
          const id = str(p.id);
          RN.fresh.add(id);
          setTimeout(() => RN.fresh.delete(id), 600);
          RN.st.delete(id);
          if (str(p.contact && p.contact.workEmail)) em++;
          if (((p.contact && p.contact.phoneNumbers) || []).length) ph++;
        });
        list.forEach(p => {
          const id = str(p.id);
          if (busy.has(rnId(p))) RN.st.set(id, { k: "busy" });
          else if ((RN.st.get(id) || {}).k === "ask")
            RN.st.set(
              id,
              j.error
                ? j.outOfCredits || isOut(j.error)
                  ? { k: "out", msg: str(j.error) }
                  : { k: "fail", msg: str(j.error) }
                : { k: "fail", msg: "renidly gave nothing for this person" }
            );
        });
        K.toast(
          `Full info read: ${em} ${em === 1 ? "email" : "emails"} and ${ph} ${ph === 1 ? "phone" : "phones"}${busy.size ? `; ${busy.size} ${busy.size === 1 ? "person is" : "people are"} being asked by another request` : ""}${j.error ? `. ${OUTNAME(j.error)}` : ""}`
        );
      } else {
        const out = isOut(res.msg);
        list.forEach(p =>
          RN.st.set(
            str(p.id),
            res.st === 409
              ? { k: "busy" }
              : out
                ? { k: "out", msg: res.msg }
                : { k: "fail", msg: res.msg || `the server answered ${res.st}` }
          )
        );
        K.toast(
          out
            ? OUTNAME(res.msg)
            : `${APPSERVICE.searchCap} did not answer: ${str(res.msg || "the server answered " + res.st).replace(/[.\s]+$/, "")}`
        );
      }
      list.forEach(p => redrawOne(str(p.id)));
      RN.hooks.forEach(f => {
        try {
          f();
        } catch (e) {
          /* a page's redraw */
        }
      });
    }
    /* "Get contact details": a person a run found, on a people search that gives a found person's e-mail and phone (boot.mjs app.search.contact,
     APPSERVICE.searchContact). Asked only on its click (POST people-search/contact { runId, id }), never by a load or a redraw; the
     server keeps the answer, so a press again, here or anywhere, costs nothing. The answer is laid on the person (contact.emails, .phones,
     .askedAt) and on the found record of a person kept in a need (X.foundContact); the box is drawn again in place (data-ct-box): the lines
     found, or contact()'s "No email or phone found". A refusal is said in the server's words, with Try again. */
    const CT = new Map(),
      CTP = new Map(); /* person id -> { k: "ask" } | { k: "fail", msg }; person id -> [person, run id] */
    const canAsk = (/** @type {Person} */ p, /** @type {string | undefined} */ runId) =>
      !!(APPSERVICE.searchContact && p && p.pdl && !p.vendor && !p.lite && runId);
    function ctBox(/** @type {App} */ K, /** @type {Person} */ p, /** @type {string | undefined} */ runId) {
      const id = str(p.id),
        E = K.esc,
        s = CT.get(id) || {},
        done = !!(p.contact && p.contact.askedAt);
      if (!canAsk(p, runId) && !done) return contact(K, p);
      CTP.set(id, [p, runId]);
      const btn = done
        ? ""
        : s.k === "ask"
          ? `<button class="btn pri o01rn-b" disabled aria-busy="true"><span class="o01sr-spin"></span>Asking ${APPSERVICE.search}…</button>`
          : `<button class="btn pri o01rn-b" data-ct-ask="${E(id)}">${K.ic(s.k === "fail" ? "rotate-cw" : "mail")}${s.k === "fail" ? "Try again" : "Get contact details"}</button>${s.k === "fail" ? `<p class="o01rn-ln o01rn-warn" data-ct-fail>${E(s.msg)}</p>` : `<p class="muted o01rn-ln">Email and phone from ${APPSERVICE.search}, paid with its credits once a person</p>`}`;
      return `<div class="o01rn" data-ct-box="${E(id)}">${contact(K, p, !done)}${btn}</div>`;
    }
    function ctRedraw(/** @type {string} */ id) {
      const K = KK(),
        [p, runId] = CTP.get(id) || [];
      if (!K || !p) return;
      document.querySelectorAll(`[data-ct-box="${ATT(id).replace(/["\\]/g, "\\$&")}"]`).forEach(el => {
        const w = document.createElement("div");
        w.innerHTML = ctBox(K, p, runId);
        const n = w.firstElementChild;
        if (n) {
          el.replaceWith(n);
          K.icons && K.icons();
        }
      });
    }
    async function ctAsk(/** @type {string} */ id) {
      const [p, runId] = CTP.get(id) || [];
      if (!p || (CT.get(id) || {}).k === "ask") return;
      CT.set(id, { k: "ask" });
      ctRedraw(id);
      let res;
      try {
        const r = await fetch("/api/v3/people-search/contact", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ runId, id: rnId(p) })
        });
        res = await errOf(r);
      } catch (e) {
        res = { st: 0, j: null, msg: "the server could not be reached" };
      }
      const c = res.st === 200 && res.j && res.j.contact;
      if (c) {
        CT.delete(id);
        p.contact = {
          ...(p.contact || {}),
          emails: c.email ? [{ address: c.email }] : [],
          phones: c.phone ? [c.phone] : [],
          askedAt: c.askedAt
        };
        const X = O01X;
        if (X && X.foundOf && X.foundOf(p.id) && typeof X.foundContact === "function") X.foundContact(p.id, p.contact);
      } else CT.set(id, { k: "fail", msg: res.msg || `the server answered ${res.st}` });
      ctRedraw(id);
    }
    /* one listener for the three places (the search screen's panel and full profile, the person page): the button, its copy buttons, and
     "Try again" of a full record that could not be read (the page draws again, which asks once more) */
    document.addEventListener(
      "click",
      e => {
        const b = near(e, "[data-rn-ask]");
        if (b && !(b instanceof HTMLButtonElement && b.disabled)) {
          e.preventDefault();
          e.stopPropagation();
          const p = SEEN.get(b.dataset.rnAsk ?? "");
          if (p) ask(p);
          return;
        }
        const ca = near(e, "[data-ct-ask]");
        if (ca && !(ca instanceof HTMLButtonElement && ca.disabled)) {
          e.preventDefault();
          e.stopPropagation();
          ctAsk(ca.dataset.ctAsk ?? "");
          return;
        }
        const c = near(e, "[data-rn-copy]");
        if (c) {
          e.preventDefault();
          e.stopPropagation();
          const v = c.dataset.rnCopy ?? "";
          try {
            navigator.clipboard.writeText(v).catch(() => {});
          } catch (x) {
            /* no clipboard */
          }
          const K = KK();
          if (K) K.toast(`Copied ${v}`);
          return;
        }
        const bk = near(e, "[data-rn-bulk]");
        if (bk) {
          e.preventDefault();
          e.stopPropagation();
          const K = KK(),
            ps = RN.ticked ? RN.ticked() : [];
          if (K && ps.length) bulk(K, ps, bk);
          return;
        }
        const f = near(e, "[data-rn-refull]");
        if (f) {
          e.preventDefault();
          e.stopPropagation();
          const fn = RN.refull;
          if (fn) fn(f.dataset.rnRefull ?? "");
        }
      },
      true
    );
    const block = (/** @type {App} */ K, /** @type {Person} */ p) => rnBlock(K, seen(p));
    O01SRP = {
      full,
      contact,
      fit,
      born,
      MONTHS,
      rnContact,
      isRn,
      rnId,
      block,
      ask,
      bulk,
      cost,
      RN,
      redrawAll,
      canAsk,
      ctBox
    };
  })();
}
