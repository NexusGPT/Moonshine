/* The "Add to CRM" side panel: what Moonshine will write to CRM, read before anything is written (board 15-crm-write, drawing A1
   "Read first"; the other states drawn in alternative A, built here in the A1 look). Styles: lane-crm-write.css, classes bwp-.

   Opens only on a recruiter's action: AppCrmWrite.open(person, opts), or a click on an element carrying data-crm-write
   (its value is the kind: "candidate", "note" or "state"; data-crm-person="<index in People>" names the person, else the person of
   the open person page). It never opens by itself and sends nothing on open but one read: GET /api/v3/crm/write. One click sends exactly one
   POST /api/v3/crm/write { kind, person, fields, leftOut }; a field left out is in leftOut and never in fields.
   A person marked "Do not contact" in CRM gets a note only, never a message draft.
   Values: only what the person record holds. A value the record lacks shows "Not stated" and is not sent (real mode shows no invented
   value). The words Moonshine chooses itself (the source, the state "Sourced", the comment) are named as such in the code below.
   Sample: while the server is not in real mode the panel carries the "sample" mark. */
/** @import { Person } from "../../../src/screen-types.ts" */
/** @typedef {{ title: string, company: string, town: string, from: string, to: string }} RoleValue */
/** @typedef {string | (string | string[])[] | RoleValue} FldValue */
/** @typedef {{ k: string, l: string, i: string, on: boolean, pick?: string[], fixed?: boolean, wrap?: boolean, need?: boolean, who?: boolean }} FldBase */
/** @typedef {FldBase & { role: true, chips?: false, was?: undefined, v: RoleValue }} RoleFld */
/** @typedef {FldBase & { chips: true, role?: false, was?: undefined, v: (string | string[])[] }} ChipFld */
/** @typedef {FldBase & { chips?: false, role?: false, was?: string, v: string }} TextFld */
/** @typedef {RoleFld | ChipFld | TextFld} Fld */
/** @typedef {{ written?: boolean, crmId?: string | number | null, available?: boolean, reason?: string, exists?: boolean, error?: { message?: string, field?: string }, field?: string }} WriteAnswer */
/** @typedef {{ kind?: string, type?: string, text?: string, need?: string, to?: string }} WriteOpts */
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE, APPWORDS } from "./words.js";
import { APP } from "../_kit/app.js";
import { near, one } from "./dom.js";

/** @typedef {{ kind: string, person: { id: string, name: string | null, linkedin: string | null, crmId: string | null }, fields: { [key: string]: FldValue }, leftOut: string[] }} WriteBody */
/** @type {{ version: string, open: (person: Person | null | undefined, opts?: WriteOpts) => boolean, close: () => boolean, isOpen: () => boolean, body: () => WriteBody | null, phase: () => string }} */
export let AppCrmWrite;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const PATH = "/api/v3/crm/write";
    const esc = (/** @type {unknown} */ s) =>
      String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const ic = (/** @type {string} */ n, c = "") => `<i data-lucide="${n}" class="ic ${c}"></i>`;
    const NS = "Not stated";
    const STATES = [
      "Sourced",
      "Selected",
      "1st Interview",
      "2nd Interview",
      "Offer",
      "Hired",
      "Not retained"
    ]; /* the states Moonshine offers; CRM keeps its own list */
    const srcLab = (/** @type {string} */ v) =>
      v === "LinkedIn" && APPSERVICE
        ? APPSERVICE.searchHead
        : v === "Moonshine" && APPBRAND
          ? APPBRAND.name
          : v; /* the source value sent to the CRM stays; a person reads the people search's label, or the product's name of the settings */
    const lab = (/** @type {string} */ v) =>
      APPWORDS
        ? APPWORDS.stageOf(v)
        : v; /* a state value stays the key sent to the CRM; a stage of the funnel is drawn with the settings' word */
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
    const today = () => {
      const d = new Date();
      return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    };

    /* ---------- the panel's memory (one panel at a time) ---------- */
    /** @type {{ open: boolean, kind: string, person: Person | null, opts: WriteOpts, F: Fld[], choose: boolean, edit: string | null, phase: string, reason: string, field: string | null, crmId: string | number | null, server: { mode: string, enabled: boolean, reason: string } | null, sent: number, top: number, el: HTMLElement | null }} */
    const S = {
      open: false,
      kind: "candidate",
      person: null,
      opts: {},
      F: [],
      choose: false,
      edit: null,
      phase: "review",
      reason: "",
      field: null,
      crmId: null,
      server: null,
      sent: 0,
      top: 0,
      el: null
    };

    const str = (/** @type {unknown} */ v) => (v == null ? "" : String(v)).trim();
    /**
     * @template T
     * @param {T | T[] | null | undefined | ""} v
     * @returns {T[]}
     */
    const list = v => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]);
    const firstLast = (/** @type {Person} */ p) => {
      const parts = str(p.name).split(/\s+/).filter(Boolean);
      return [str(p.first) || parts[0] || "", str(p.last) || parts.slice(1).join(" ")];
    };
    const placeOf = (/** @type {string | undefined} */ loc) => {
      const parts = str(loc)
        .split(",")
        .map(x => x.trim())
        .filter(Boolean);
      return [parts[0] || "", parts.length > 1 ? parts[parts.length - 1] : ""];
    };
    const yearsOf = (/** @type {Person} */ p) => {
      if (Number.isFinite(Number(p.years)) && Number(p.years) > 0) return Number(p.years);
      const ys = list(p.positions)
        .map(x => Number(x.from))
        .filter(Number.isFinite);
      return ys.length ? new Date().getFullYear() - Math.min(...ys) : 0;
    };
    const band = (/** @type {number} */ y) =>
      !y
        ? ""
        : y > 10
          ? "More than 10 years"
          : y >= 5
            ? "5 to 10 years"
            : y >= 2
              ? "2 to 5 years"
              : "Less than 2 years";
    const langs = (/** @type {Person} */ p) =>
      list(p.languages)
        .map(l => (typeof l === "string" ? [l, ""] : [str(l && l.name), str(l && l.level)]))
        .filter(x => x[0]);
    const names = (/** @type {Person["training"]} */ v) =>
      list(v)
        .map(x => (typeof x === "string" ? x : str(x && (x.name || x.degree || x.title))))
        .filter(Boolean);
    const dnc = (/** @type {Person | null} */ p) =>
      !!(p && (p.dnc || (p.bo && p.bo.state && /do not contact/i.test(str(p.bo.state.label || p.bo.state)))));
    const crmNo = (/** @type {Person | null} */ p) => {
      const id = p && (p.crmId || (p.bo && p.bo.id));
      return id == null ? "" : String(id).split(":").pop();
    };
    /* The copy marks each link: linkedinFrom "crm" (CRM's own
     field) or "file" (read from a CV), null when it has none. The link goes to CRM only when it came from CRM; a person with no
     linkedinFrom at all is not a person of the copy (the people search found them: the link is that service's own) and keeps it. */
    const linkOf = (/** @type {Person} */ p) => {
      const l = str(p && p.linkedin);
      if (!l) return "";
      return p && Object.prototype.hasOwnProperty.call(p, "linkedinFrom") ? (p.linkedinFrom === "crm" ? l : "") : l;
    };
    const crmState = (/** @type {Person | null} */ p) =>
      str(p && p.bo && p.bo.state && (p.bo.state.label || p.bo.state)) || str(p && p.crmState);

    /* one field: key, label, icon, value (text, list of texts, list of [name, level], or a role), sent or left out */
    /**
     * @overload
     * @param {string} k
     * @param {string} l
     * @param {string} i
     * @param {string} v
     * @param {Partial<FldBase> & { was?: string }} [extra]
     * @returns {TextFld}
     */
    /**
     * @overload
     * @param {string} k
     * @param {string} l
     * @param {string} i
     * @param {RoleValue} v
     * @param {Partial<FldBase> & { role: true }} extra
     * @returns {RoleFld}
     */
    /**
     * @overload
     * @param {string} k
     * @param {string} l
     * @param {string} i
     * @param {(string | string[])[]} v
     * @param {Partial<FldBase> & { chips: true }} extra
     * @returns {ChipFld}
     */
    /**
     * @param {string} k
     * @param {string} l
     * @param {string} i
     * @param {FldValue} v
     * @param {Partial<FldBase> & { was?: string, role?: boolean, chips?: boolean }} [extra]
     */
    function fld(k, l, i, v, extra) {
      return {
        k,
        l,
        i,
        v,
        on: true,
        ...extra
      };
    }
    const has = (/** @type {FldValue | undefined} */ v) =>
      Array.isArray(v) ? v.length > 0 : v && typeof v === "object" ? !!v.title : str(v) !== "";

    function fieldsOf(/** @type {string} */ kind, /** @type {Person} */ p, /** @type {WriteOpts} */ o) {
      if (kind === "note")
        return [
          fld("type", "Type", "phone", str(o.type) || "Call", { pick: ["Call", "Email", "Meeting", "Note"] }),
          fld("date", "Date", "calendar", today(), { fixed: true }),
          fld("text", "Text", "message-square", str(o.text), { wrap: true, need: true }),
          fld("need", "Need", "briefcase", str(o.need))
        ];
      if (kind === "state")
        return [fld("state", "State", "flag", str(o.to) || STATES[2], { pick: STATES, was: crmState(p) || NS })];
      const [first, last] = firstLast(p),
        pos = list(p.positions),
        [town, country] = placeOf(p.location);
      const roles = pos.slice(0, 3).map((r, i) =>
        fld(
          "role" + (i + 1),
          "Role",
          "building-2",
          {
            title: str(r.title),
            company: str(r.company),
            town: placeOf(r.location)[0],
            from: str(r.from),
            to: r.to == null || /^(now|today|present)$/i.test(str(r.to)) ? "today" : str(r.to)
          },
          { role: true }
        )
      );
      return [
        fld("first", "First name", "user", first, { who: true }),
        fld("last", "Last name", "user", last, { who: true }),
        fld("title", "Title", "briefcase", str(p.headline || p.title || (pos[0] && pos[0].title)), { who: true }),
        fld("town", "Town", "map-pin", town, { who: true }),
        fld("country", "Country", "globe", country, { who: true }),
        fld("email", "Email", "mail", str(p.email || p.contact?.workEmail || p.contact?.emails?.[0]?.address)),
        fld("source", "Source", "link", linkOf(p) ? "LinkedIn" : "Moonshine", {
          pick: ["LinkedIn", "Moonshine", "Referral", "Other"]
        }) /* Moonshine's choice: where the person was found; "LinkedIn" only with a link CRM may take (linkOf) */,
        fld("state", "State", "flag", "Sourced", {
          pick: STATES
        }) /* Moonshine's choice: a new candidate starts at "Sourced" */,
        fld("avail", "Availability", "calendar", str(p.availability)),
        fld("mob", "Mobility", "car", str(p.mobility)),
        fld(
          "comment",
          "Comment",
          "message-square",
          o.need ? `Found by ${APPBRAND.name} for ${str(o.need)}.` : `Found by ${APPBRAND.name}.`,
          { wrap: true }
        ) /* Moonshine's words */,
        fld("skills", "Skills", "sparkles", names(p.skills), { chips: true }),
        fld("band", "Experience", "clock", band(yearsOf(p))),
        fld("training", "Training", "book-open", names(p.training).join("; ")),
        fld("langs", "Languages", "languages", langs(p), { chips: true }),
        fld("diplomas", "Diplomas", "graduation-cap", names(p.education || p.diplomas).join("; "), { wrap: true }),
        fld("expert", "Expertise", "target", names(p.expertise), { chips: true }),
        fld("activity", "Activity areas", "factory", names(p.industries || p.activity), { chips: true }),
        fld("tools", "Tools", "wrench", names(p.tools), { chips: true }),
        ...roles
      ];
    }

    const sends = () => S.F.filter(f => f.on && has(f.v) && !(f.need && !has(f.v)));
    const leftOut = () => S.F.filter(f => !f.on && has(f.v)).map(f => f.k);
    const missingNeed = () => S.F.some(f => f.need && !has(f.v));
    const sample = () => !(S.server && S.server.mode === "real");
    const enabled = () => !!(S.server && S.server.enabled === true);

    /* the signed-in person: the store's answer (real), else the kit's sample member (marked sample with the panel) */
    function me() {
      const st = AppStore && typeof AppStore.me === "function" ? AppStore.me() : null;
      if (st && (st.name || st.email)) return str(st.name) || str(st.email);
      if (sample() && APP && APP.H && str(APP.H.member)) return str(APP.H.member);
      return "";
    }
    const you = () => {
      const n = me();
      return n ? `you (${esc(n)})` : "you";
    };

    /* ---------- drawing ---------- */
    const vtext = (/** @type {Fld} */ f) =>
      Array.isArray(f.v)
        ? f.v.map(x => (Array.isArray(x) ? (x[1] ? `${x[0]} ${x[1]}` : x[0]) : x)).join(", ")
        : f.role
          ? `${f.v.title}, ${f.v.company}`
          : str(f.v);
    function vhtml(/** @type {Fld} */ f) {
      if (!has(f.v)) return `<span class="e bwp-ns">${NS}</span>`;
      if (f.chips)
        return `<span class="bwp-chips">${f.v.map(x => (Array.isArray(x) ? `<span class="bwp-c">${esc(x[0])}${x[1] ? ` <small>${esc(x[1])}</small>` : ""}</span>` : `<span class="bwp-c">${esc(x)}</span>`)).join("")}</span>`;
      if (f.was !== undefined)
        return `<span class="bwp-chg"><span class="pill t-mute">${esc(f.k === "source" ? srcLab(f.was) : f.was)}</span>${ic("arrow-right", "to")}<b>${esc(f.k === "state" ? lab(f.v) : f.k === "source" ? srcLab(f.v) : f.v)}</b></span>`;
      return f.wrap
        ? esc(f.v)
        : `<span class="e">${esc(f.k === "state" ? lab(String(f.v)) : f.k === "source" ? srcLab(String(f.v)) : f.v)}</span>`;
    }
    const tick = (/** @type {Fld} */ f) =>
      `<span class="bwp-tk ${f.on ? "on" : ""}" role="checkbox" tabindex="-1" aria-checked="${f.on}" data-bw-tick="${f.k}" title="${f.on ? "Leave this field out" : "Send this field"}">${f.on ? ic("check") : ""}</span>`;
    const locked = () => S.phase === "writing";
    function acts(/** @type {Fld} */ f, leave = true) {
      if (locked() || f.fixed) return "";
      return `<span class="bwp-a"><button class="bwp-b" data-bw-change="${f.k}">Change</button>${leave && !f.need ? `<button class="bwp-b" data-bw-leave="${f.k}">Leave out</button>` : ""}</span>`;
    }
    function editor(/** @type {Fld} */ f) {
      if (f.pick)
        return `<select class="bwp-in" data-bw-input="${f.k}" aria-label="${esc(f.l)}">${f.pick.map(x => `<option value="${esc(x)}"${x === f.v ? " selected" : ""}>${esc(f.k === "state" ? lab(x) : f.k === "source" ? srcLab(x) : x)}</option>`).join("")}</select>`;
      if (f.wrap)
        return `<textarea class="bwp-in" rows="3" data-bw-input="${f.k}" aria-label="${esc(f.l)}">${esc(vtext(f))}</textarea>`;
      return `<input class="bwp-in" data-bw-input="${f.k}" aria-label="${esc(f.l)}" value="${esc(vtext(f))}">`;
    }
    function line(/** @type {Fld} */ f) {
      const out = !f.on && has(f.v),
        bad = S.phase === "refused" && S.field === f.k,
        ed = S.edit === f.k;
      if (f.role)
        return `<div class="bwp-rl ${out ? "out" : ""}" data-f="${f.k}" tabindex="0">${tick(f)}${ic("building-2")}<span class="t">${esc(f.v.title)} <small>· ${esc([f.v.company, f.v.town].filter(Boolean).join(", "))}</small></span><span class="y">${esc(f.v.from)} to ${esc(f.v.to)}</span>${out ? `<span class="bwp-lo">Left out</span><button class="bwp-keep" data-bw-send="${f.k}">Send</button>` : acts(f)}</div>`;
      const mail = f.k === "email" && S.kind === "candidate" && has(f.v) && !locked();
      const right = out
        ? `<span class="bwp-lo">Left out</span><button class="bwp-keep" data-bw-send="${f.k}">Send</button>`
        : mail
          ? `<button class="bwp-keep" data-bw-leave="${f.k}">Leave out</button>${acts(f, false)}`
          : acts(f);
      return `<div class="bwp-r ${bad ? "bad" : ""} ${out ? "out" : ""} ${ed ? "edit" : ""}" data-f="${f.k}" tabindex="0">${tick(f)}${ic(f.i)}<span class="bwp-l">${esc(f.l)}</span><span class="bwp-v ${f.wrap ? "wrap" : ""}">${ed ? editor(f) : vhtml(f)}</span>${ed ? `<span class="bwp-a on"><button class="bwp-b" data-bw-save="${f.k}">Done</button></span>` : right}</div>`;
    }
    const get = (/** @type {string | null} */ k) => S.F.find(f => f.k === k);
    /* a field the panel always draws for this kind: its absence is a bug */
    const must = (/** @type {string} */ k) => {
      const f = get(k);
      if (!f) throw new Error(`Missing field ${k}`);
      return f;
    };
    function who() {
      const W = ["first", "last", "title", "town", "country"].map(k => must(k)),
        ed = W.find(f => f.k === S.edit);
      if (ed) return W.map(line).join("");
      const span = (/** @type {Fld} */ f) =>
        `${tick(f)}<span data-f="${f.k}" class="${f.on ? "" : "out"}">${has(f.v) ? esc(f.v) : NS}</span>`;
      return `<div class="bwp-who" tabindex="0"><b>${span(W[0])} ${span(W[1])}</b><span class="s">${span(W[2])} · ${span(W[3])}, ${span(W[4])}</span>${locked() ? "" : `<span class="bwp-a"><button class="bwp-b" data-bw-change="first">Change</button></span>`}</div>`;
    }
    const n = () => sends().length;
    const SMP = () => (sample() ? `<em class="bwp-smp" data-bw-smp>sample</em>` : "");
    const TITLE = () =>
      ({ candidate: "Add to the CRM", note: "Add a note in the CRM", state: "Change the state in the CRM" })[S.kind];
    const head = () =>
      `<header class="bwp-hd"><h2>${TITLE()}</h2>${SMP()}<span class="sp"></span><button class="bwp-x" aria-label="Close" data-bw-close>${ic("x")}</button></header>`;
    /* the person the panel is open on: the panel is drawn only while one is set */
    const who1 = () => {
      if (!S.person) throw new Error("The panel has no person");
      return S.person;
    };
    function target() {
      const p = who1();
      if (S.kind === "candidate")
        return `<div class="bwp-cnt" data-bw-target>${ic("user-plus")}<span>A new candidate in the CRM · <b data-bw-count>${n()} fields</b> will be written</span><span class="sp"></span>${locked() ? "" : `<button class="bwp-sw" role="switch" aria-checked="${S.choose}" data-bw-choose><i class="t"></i>Choose fields</button>`}</div>`;
      const no = crmNo(p);
      return `<div class="bwp-tg" data-bw-target>${ic("database")}<span>Writes to <b>${esc(p.name)}${no ? `, candidate ${esc(no)}` : ""}</b> in the CRM</span><span class="sp"></span>${dnc(p) ? `<span class="bwp-dnc" data-bw-dnc>${ic("ban")}Do not contact</span>` : crmState(p) ? `<span class="pill t-mute">${esc(crmState(p))}</span>` : ""}</div>`;
    }
    const dncLine = () =>
      dnc(S.person)
        ? `<div class="bwp-note" data-bw-dnc>${ic("ban")}<span>The CRM marks ${esc(who1().name)} "Do not contact". A note only: the note does not change the mark, and ${esc(APPBRAND.name)} writes no message to this person.</span></div>`
        : "";
    const offLine = () =>
      S.server && !enabled() && S.phase !== "off"
        ? `<div class="bwp-note" data-bw-off>${ic("cloud-off")}<span><b>${esc(S.server.reason || "Writing to the CRM is switched off on this server")}.</b> You can read and change the fields; nothing can be written yet.</span></div>`
        : "";
    function errBox() {
      if (S.phase === "refused") {
        const f = get(S.field),
          what = f ? `Change the ${f.l.toLowerCase()} or leave it out` : "Change the fields";
        return `<div class="bwp-err" data-bw-err>${ic("circle-alert")}<span><b>The CRM refused the write.</b> The CRM's reason: "${esc(S.reason)}" ${what}, then try again. Nothing was written; your changes are kept.</span></div>`;
      }
      if (S.phase === "off")
        return `<div class="bwp-err" data-bw-err>${ic("cloud-off")}<span><b>Not written.</b> The server answered: "${esc(S.reason)}". Nothing was written; your changes are kept.</span></div>`;
      if (S.phase === "failed")
        return `<div class="bwp-err" data-bw-err>${ic("circle-alert")}<span><b>${esc(APPBRAND.name)} could not send the write.</b> ${esc(S.reason)}. Nothing was written; your changes are kept.</span></div>`;
      if (S.phase === "writing")
        return `<div class="bwp-wk" data-bw-wk>${ic("loader-circle", "bwp-spin")}<span>${esc(APPBRAND.name)} is writing to the CRM. The fields are locked until the CRM answers.</span></div>`;
      return "";
    }
    function meta() {
      const NOT = {
        candidate: "score, needs, notes, messages, photo",
        note: "score, needs, other notes, messages, photo",
        state: "status in other needs, score, notes"
      }[S.kind];
      if (S.kind === "candidate")
        return `<div class="bwp-meta" data-bw-meta>${sample() ? `No match in the CRM by ${APPSERVICE.search} link or name. ` : ""}Owner in the CRM: <b data-bw-owner>${you()}</b>. Not sent: ${NOT}.</div>`;
      return `<div class="bwp-meta" data-bw-meta>${S.kind === "note" ? "Written in the CRM by" : "Changed in the CRM by"}: <b data-bw-owner>${you()}</b>. Not sent: ${NOT}.</div>`;
    }
    function foot() {
      if (S.phase === "writing")
        return `<footer class="bwp-ft"><span class="muted">Writing ${n()} fields. Keep this page open.</span><span class="sp"></span><button class="btn" disabled>Cancel</button><button class="btn pri" disabled data-bw-write>${ic("loader-circle", "bwp-spin")}Writing to the CRM</button></footer>`;
      const again = S.phase === "refused" || S.phase === "failed",
        can = enabled() && n() > 0 && !missingNeed();
      const why = !S.server
        ? "Reading the server"
        : !enabled()
          ? "Writing is switched off"
          : missingNeed()
            ? "Write the text of the note first"
            : "Nothing is written before you click.";
      return `<footer class="bwp-ft"><span class="muted" data-bw-nothing>${why}</span><span class="sp"></span><button class="btn" data-bw-close>Cancel</button><button class="btn pri" data-bw-write ${can ? "" : "disabled"}>${ic(again ? "rotate-cw" : "database")}${again ? "Try again" : "Write to the CRM"}</button></footer>`;
    }
    function result() {
      const p = who1();
      if (S.phase === "exists")
        return `<div class="bwp-ok" data-bw-exists><span class="tile">${ic("database")}</span><h3>Already in the CRM</h3><p>The CRM already holds ${esc(p.name)} as candidate <span class="num">${esc(S.crmId)}</span>. Nothing was written.</p><div class="row"><button class="btn pri" data-bw-asnote>${ic("sticky-note")}Add a note instead</button><button class="btn" data-bw-close>Close</button></div></div>`;
      const what =
        S.kind === "candidate"
          ? `${esc(p.name)} is in the CRM as candidate <span class="num">${esc(S.crmId)}</span>. ${S.sent} fields written, with you as owner.`
          : S.kind === "note"
            ? `The note is in the CRM as action <span class="num">${esc(S.crmId)}</span>.`
            : `${esc(p.name)} is now "${esc(must("state").v)}" in the CRM.`;
      return `<div class="bwp-ok" data-bw-ok><span class="tile">${ic("check")}</span><h3>Written to the CRM</h3><p>${what}</p><div class="row"><button class="btn" data-bw-close>Close</button></div></div>`;
    }
    function inner() {
      if (S.phase === "written" || S.phase === "exists") return `${head()}${result()}`;
      let body;
      if (S.kind === "candidate") {
        const L = (/** @type {string} */ k) => line(must(k));
        body =
          `${who()}${["email", "source", "state", "avail", "mob", "comment"].map(L).join("")}<div class="bwp-st">Skills and background</div>${["skills", "band", "training", "langs", "diplomas", "expert", "activity", "tools"].map(L).join("")}` +
          (S.F.some(f => f.role)
            ? `<div class="bwp-st">Past roles</div>${S.F.filter(f => f.role)
                .map(line)
                .join("")}`
            : "");
      } else
        body =
          S.F.map(line).join("") +
          (S.kind === "state"
            ? `<p class="bwp-hint">Only the state changes. The other fields of the record stay as they are in the CRM.</p>`
            : "");
      return `${head()}${target()}${dncLine()}${offLine()}${errBox()}<div class="bwp-body" data-bw-scroll>${body}</div>${meta()}${foot()}`;
    }
    function draw() {
      if (!S.open) {
        if (S.el) {
          S.el.remove();
          S.el = null;
        }
        return;
      }
      let el = S.el;
      const first = !el;
      if (!el) {
        el = document.createElement("aside");
        S.el = el;
        el.setAttribute("data-bw-panel", "");
        el.setAttribute("role", "dialog");
        el.setAttribute("aria-label", "Add to the CRM");
        document.body.appendChild(el);
        bind(el);
      } else {
        const b = one(el, "[data-bw-scroll]");
        if (b) S.top = b.scrollTop;
      }
      const fit = S.kind !== "candidate" || S.phase === "written" || S.phase === "exists";
      el.className =
        `bwp-p ${fit ? "fit" : ""} ${S.choose ? "choose" : ""} ${locked() ? "ro" : ""} ${first ? "bwp-enter" : ""}`
          .replace(/\s+/g, " ")
          .trim();
      el.setAttribute("data-bw-kind", S.kind);
      el.setAttribute("data-bw-phase", S.phase);
      /* as drawn: the panel sits under the page's top bar (the crumbs stay in sight), 8 px from the edges */
      const bar = one(document, ".main > .top"),
        y = bar && bar.offsetHeight ? Math.round(bar.getBoundingClientRect().bottom) + 8 : 8;
      el.style.top = y + "px";
      el.style.maxHeight = `calc(100vh - ${y + 8}px)`;
      el.innerHTML = inner();
      if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
      const b = one(el, "[data-bw-scroll]");
      if (b) b.scrollTop = S.top;
      if (first) el.addEventListener("animationend", () => S.el && S.el.classList.remove("bwp-enter"), { once: true });
      const inp = one(el, "[data-bw-input]");
      if (inp) {
        inp.focus();
        if (inp instanceof HTMLInputElement || inp instanceof HTMLTextAreaElement)
          inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }

    /* ---------- the server ---------- */
    async function readServer() {
      try {
        const r = await fetch(PATH, { method: "GET", headers: { accept: "application/json" } });
        const b = await r.json().catch(() => null);
        S.server =
          r.ok && b && typeof b.enabled === "boolean"
            ? { mode: str(b.mode), enabled: b.enabled, reason: str(b.reason) }
            : { mode: "", enabled: false, reason: `The server did not say whether writing is on (answer ${r.status})` };
      } catch (e) {
        S.server = { mode: "", enabled: false, reason: "The server did not answer" };
      }
      draw();
    }
    function bodyOf() {
      const p = who1(),
        /** @type {{ [key: string]: FldValue }} */
        fields = {};
      for (const f of sends()) fields[f.k] = f.v;
      return {
        kind: S.kind,
        person: {
          id: p.id != null ? String(p.id) : crmNo(p) || str(p.name),
          name: str(p.name) || null,
          linkedin: linkOf(p) || null,
          crmId: crmNo(p) || null
        },
        fields,
        leftOut: leftOut()
      };
    }
    async function write() {
      if (S.phase === "writing" || !enabled() || n() === 0 || missingNeed()) return;
      const body = bodyOf();
      S.sent = Object.keys(body.fields).length;
      S.phase = "writing";
      S.edit = null;
      draw();
      /** @type {Response} */
      let r;
      /** @type {WriteAnswer | null} */
      let b;
      try {
        r = await fetch(PATH, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(body)
        });
        b = await r.json().catch(() => null);
      } catch (e) {
        S.phase = "failed";
        S.reason = "The server did not answer";
        return draw();
      }
      b = b || {};
      if (r.status === 200 && b.written === true && b.crmId != null) {
        S.phase = "written";
        S.crmId = String(b.crmId);
      } else if (r.status === 200 && b.available === false) {
        S.phase = "off";
        S.reason = str(b.reason) || "Writing to the CRM is switched off on this server";
      } else if (r.status === 409 && b.exists === true) {
        S.phase = "exists";
        S.crmId = b.crmId != null ? String(b.crmId) : "";
      } else if (r.status === 422) {
        S.phase = "refused";
        S.reason = str((b.error && b.error.message) || b.reason) || "No reason given";
        S.field = (b.error && b.error.field) || b.field || null;
      } else {
        S.phase = "failed";
        S.reason = `The server answered ${r.status}${b.error && b.error.message ? ": " + str(b.error.message) : ""}`;
      }
      draw();
    }

    /* ---------- clicks and keys inside the panel ---------- */
    function saveEdit(/** @type {string} */ k) {
      const f = get(k),
        el = S.el && one(S.el, `[data-bw-input="${k}"]`);
      if (
        !f ||
        !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)
      ) {
        S.edit = null;
        return;
      }
      const t = el.value.trim();
      if (f.chips)
        f.v = t
          ? t
              .split(",")
              .map(x => x.trim())
              .filter(Boolean)
              .map(x => {
                if (k !== "langs") return x;
                const m = x.match(/^(\S+)\s+(.*)$/);
                return m ? [m[1], m[2]] : [x, ""];
              })
          : [];
      else if (f.role) {
        const [title, company] = t.split(",").map(x => x.trim());
        f.v = { ...f.v, title: title || f.v.title, company: company || f.v.company };
      } else f.v = t;
      if (S.phase === "refused" && S.field === k) S.field = null;
      S.edit = null;
    }
    function bind(/** @type {HTMLElement} */ el) {
      el.addEventListener("click", e => {
        const t = near(
          e,
          "[data-bw-close],[data-bw-choose],[data-bw-tick],[data-bw-leave],[data-bw-send],[data-bw-change],[data-bw-save],[data-bw-write],[data-bw-asnote]"
        );
        if (!t || !el.contains(t)) return;
        e.stopPropagation();
        const d = t.dataset;
        if (t.hasAttribute("data-bw-close")) return close();
        if (t.hasAttribute("data-bw-write")) {
          if (!(t instanceof HTMLButtonElement && t.disabled)) write();
          return;
        }
        if (locked()) return;
        if (S.edit && d.bwSave === undefined && d.bwChange !== S.edit) saveEdit(S.edit);
        if (t.hasAttribute("data-bw-choose")) S.choose = !S.choose;
        else if (d.bwTick) {
          const f = get(d.bwTick);
          if (f && has(f.v) && !f.need) f.on = !f.on;
        } else if (d.bwLeave) {
          const f = get(d.bwLeave);
          if (f) f.on = false;
        } else if (d.bwSend) {
          const f = get(d.bwSend);
          if (f) f.on = true;
        } else if (d.bwChange) {
          const f = get(d.bwChange);
          if (f) {
            S.edit = f.k;
            f.on = true;
          }
        } else if (d.bwSave) saveEdit(d.bwSave);
        else if (t.hasAttribute("data-bw-asnote")) {
          const id = S.crmId;
          return open({ ...who1(), crmId: id ?? undefined }, { ...S.opts, kind: "note" });
        }
        draw();
      });
      el.addEventListener("keydown", e => {
        const inp = near(e, "[data-bw-input]");
        if (inp && e.key === "Enter" && inp.tagName !== "TEXTAREA") {
          e.preventDefault();
          saveEdit(inp.dataset.bwInput ?? "");
          draw();
        } else if (inp && e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          S.edit = null;
          draw();
        }
      });
      el.addEventListener("change", e => {
        const inp = near(e, "select[data-bw-input]");
        if (inp) {
          saveEdit(inp.dataset.bwInput ?? "");
          draw();
        }
      });
    }
    /* while the panel is open, keys stay in the panel: Escape closes it, the page's one-letter shortcuts wait */
    window.addEventListener(
      "keydown",
      e => {
        if (!S.open) return;
        if (e.key === "Escape" && !near(e, "[data-bw-input]")) {
          e.stopImmediatePropagation();
          e.preventDefault();
          if (S.phase !== "writing") close();
          return;
        }
        if (!(S.el && e.target instanceof Node && S.el.contains(e.target)) && !e.metaKey && !e.ctrlKey)
          e.stopImmediatePropagation();
      },
      true
    );

    /* ---------- open and close ---------- */
    /** @param {Person | null | undefined} person @param {WriteOpts} [opts] */
    function open(person, opts) {
      if (!person || typeof person !== "object") return false;
      const o = opts || {};
      let kind =
        o.kind && ["candidate", "note", "state"].includes(o.kind) ? o.kind : crmNo(person) ? "note" : "candidate";
      if (kind === "candidate" && crmNo(person))
        kind = "note"; /* a person already in CRM gets a note or a state change, never a second record */
      if (dnc(person)) kind = "note"; /* Do not contact: a note only */
      Object.assign(S, {
        open: true,
        kind,
        person,
        opts: o,
        F: fieldsOf(kind, person, o),
        choose: false,
        edit: null,
        phase: "review",
        reason: "",
        field: null,
        crmId: null,
        sent: 0,
        top: 0
      });
      if (S.el) {
        S.el.remove();
        S.el = null;
      }
      draw();
      readServer();
      return true;
    }
    function close() {
      S.open = false;
      S.edit = null;
      draw();
      return true;
    }

    /* a click on any element carrying data-crm-write opens the panel for its person */
    function personOfEl(/** @type {HTMLElement} */ el) {
      const K = APP,
        a = el.getAttribute("data-crm-person");
      if (K && K.P && a != null && a !== "" && K.P[+a]) return K.P[+a];
      if (K && K.P && typeof K.arg === "function") {
        const i = K.arg("p");
        const j = i == null || i === "" ? 0 : +i;
        if (K.P[j]) return K.P[j];
      }
      return null;
    }
    document.addEventListener("click", e => {
      const el = near(e, "[data-crm-write]");
      if (!el || (el instanceof HTMLButtonElement && el.disabled) || (S.el && S.el.contains(el))) return;
      const p = personOfEl(el);
      if (!p) return;
      e.preventDefault();
      e.stopPropagation();
      open(p, {
        kind: el.getAttribute("data-crm-write") || undefined,
        need: el.getAttribute("data-crm-need") || undefined
      });
    });

    AppCrmWrite = {
      version: "1",
      open,
      close,
      isOpen: () => S.open,
      body: () => (S.open ? bodyOf() : null),
      phase: () => (S.open ? S.phase : "rest")
    };
  })();
}
