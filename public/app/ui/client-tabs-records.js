/* They plug into O01CLIENT (screen-client.js). consistent with the rest of UI"; "performance is important".
   Teams: one card per team of the answer, its contacts, its numbers, and the criteria and weights of the team's newest need in Moonshine (named); no weight for a team with no need.
   Contacts: the table, chips, the "decides" mark (ctx.doc().decides, one document with the frame's right card); "Add" says that writing to CRM is not on yet.
   Notes: CRM's notes (the client's activity of type Note) and Moonshine's own, each signed; a new note is kept in Moonshine (ctx.doc().notes), never sent to CRM.
   Files: kept in Moonshine, up to 5 MB each, the bytes cut into pieces under "clientdoc-f.<client>.<file>.<n>" (as need-doc.js does for a need); a click on a file opens the viewer of need-doc.js (O01NEEDDOC.openFiles, ONE viewer) beside the tab: the right column gives way, previous and next walk the files, Escape steps back.
   A tab switch makes no call: everything is read from the one answer of the client. Listeners sit on the tab's root, never on the document. */
/** @import { Need } from "../../../src/screen-types.ts" */
/** @import { ClientDoc, ClientFound, Ctx, OkCtx } from "./screen-client.js" */
/** @import { SnapCrit } from "./reason.js" */
/** @typedef {ClientFound["teams"][number]} Team */
/** @typedef {ClientFound["contacts"][number]} Contact */
/** @typedef {ClientDoc["files"][number]} DocFileRec */
/** @typedef {{ n: Need, i: number }} Found */
import { AppStore } from "./store.js";
import { APPBRAND, plural } from "./words.js";
import { O01NEEDDOC } from "./need-doc.js";
import { O01REASON } from "./reason.js";
import { O01NEED } from "./screen-need.js";
import { O01CLIENT } from "./screen-client.js";
import { shared } from "./shared.js";
import { near, one, oneOf, qsa } from "./dom.js";

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const O = O01CLIENT;
    if (!O || typeof O.register !== "function") return;
    const P = O.parts,
      MAXB = 5 * 1024 * 1024,
      CHUNK = 600000,
      NOTE_MAX = 4000,
      TITLE_MAX = 90;
    const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const S = {
      cid: null,
      cchip: "all",
      cq: "",
      cfind: false,
      nchip: "all",
      compose: false,
      ntitle: "",
      ntext: "",
      fnote: "",
      focus: ""
    };
    /** @type {Map<string, Uint8Array<ArrayBuffer>>} */
    const bytes = new Map(),
      /** @type {Map<string, Promise<Uint8Array<ArrayBuffer>>>} */
      reading = new Map();
    const esc = (/** @type {unknown} */ s) =>
      String(s == null ? "" : s).replace(
        /[&<>"']/g,
        ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch
      );
    const norm = (/** @type {unknown} */ s) =>
      String(s || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .trim();
    const uid = () => Math.random().toString(36).slice(2, 9);
    const ic = (/** @type {Ctx} */ c, /** @type {string} */ n) => c.K.ic(n);
    const dayOf = (/** @type {unknown} */ v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
      return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    };
    const shortDay = (/** @type {unknown} */ v) => {
      const d = dayOf(v);
      return d
        ? `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() === new Date().getFullYear() ? "" : " " + d.getFullYear()}`
        : "";
    };
    const when = (/** @type {string | null | undefined} */ iso) => {
      const d = new Date(iso ?? NaN);
      if (isNaN(d.getTime())) return "";
      const n = new Date(),
        p = (/** @type {number} */ x) => String(x).padStart(2, "0"),
        day = (/** @type {Date} */ x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(),
        diff = Math.round((day(n) - day(d)) / 864e5);
      return diff === 0
        ? "Today " + p(d.getHours()) + ":" + p(d.getMinutes())
        : diff === 1
          ? "Yesterday " + p(d.getHours()) + ":" + p(d.getMinutes())
          : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
    };
    const fmtSize = (/** @type {number} */ k) =>
      k < 1024 ? k + " B" : k < 1048576 ? Math.round(k / 1024) + " KB" : (k / 1048576).toFixed(1) + " MB";
    const who = (/** @type {OkCtx} */ c) => {
      const K = c.K;
      if (K && K.H && K.H.member) return String(K.H.member);
      const m = AppStore && AppStore.me && AppStore.me();
      if (m && m.email)
        return String(m.email)
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, x => x.toUpperCase());
      return "You";
    };
    const teamOf = (/** @type {{ department?: string | null }} */ x) => x.department || "No team stated";
    const live = (/** @type {OkCtx} */ c) => c.rec.contacts.filter(x => !x.removedAt);
    const sync = (/** @type {OkCtx} */ c) => {
      const id = c.rec && c.rec.client && c.rec.client.id;
      if (S.cid !== id)
        Object.assign(S, {
          cid: id,
          cchip: "all",
          cq: "",
          cfind: false,
          nchip: "all",
          compose: false,
          ntitle: "",
          ntext: "",
          fnote: "",
          focus: ""
        });
    };
    const idp = (/** @type {OkCtx} */ c) =>
      String(c.rec.client.id)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40);
    const pkey = (/** @type {OkCtx} */ c, /** @type {string} */ fid, /** @type {number} */ k) =>
      `clientdoc-f.${idp(c)}.${fid}.${k}`;
    const chipsHtml = (
      /** @type {{ id: string, label: string, n?: number }[]} */ list,
      /** @type {string} */ on,
      /** @type {string} */ attr
    ) =>
      `<div class="o01cl2-chips">${list.map(o => `<button class="btn sm ${o.id === on ? "pri" : ""}" ${attr}="${esc(o.id)}" aria-pressed="${o.id === on}">${esc(o.label)} <span class="n">${o.n}</span></button>`).join("")}</div>`;
    /** @param {string} [btn] */
    const noneBox = (
      /** @type {Ctx} */ c,
      /** @type {string} */ icon,
      /** @type {string} */ title,
      /** @type {string} */ sub,
      btn
    ) =>
      `<div class="o01nt-none"><span class="o">${ic(c, icon)}</span><b>${title}</b><small>${sub}</small>${btn || ""}</div>`;
    const setChips = (/** @type {Element} */ root, /** @type {string} */ attr, /** @type {string} */ on) =>
      root.querySelectorAll(`[${attr}]`).forEach(b => {
        const x = b.getAttribute(attr) === on;
        b.classList.toggle("pri", x);
        b.setAttribute("aria-pressed", String(x));
      });

    /* ================= Teams ================= */
    /* the needs of Moonshine by the team they were made for: the team of the CRM request when it is matched, else the team named in Moonshine; the newest = the last one made in Moonshine */
    function needsByTeam(/** @type {OkCtx} */ c) {
      /** @type {Map<string, Found>} */
      const out = new Map();
      c.needs.forEach(n => {
        const bid = String(n.boId || (n.bo && n.bo.id) || n.crmId || ""),
          m = c.rec.needs.find(
            b =>
              (bid &&
                [b.id, String(b.id).replace(/^\D+/, ""), b.reference].filter(Boolean).map(String).includes(bid)) ||
              norm(b.title) === norm(n.need)
          );
        const t = norm((m && m.team) || n.clientTeam || "No team stated"),
          i = c.X.needs.indexOf(n),
          cur = out.get(t);
        if (!cur || i > cur.i) out.set(t, { n, i });
      });
      return out;
    }
    /* the criteria of a need: the live weights when it is the open need of the app, else those kept with its latest choice; null when neither exists */
    /** @returns {{ list: { name: string, must: boolean, w: number }[] } | null} */
    function criteriaOf(/** @type {OkCtx} */ c, /** @type {Need} */ n) {
      try {
        const m = c.X.model;
        if (c.X.open === n && m && m.crit && m.crit.length)
          return { list: m.crit.map(x => ({ name: x.name, must: !!x.must, w: x.must ? 0 : +(m.S.w[x.id] || 0) })) };
        const key = O01NEED && O01NEED.key ? O01NEED.key(n) : String(n.id != null ? n.id : n.client + "|" + n.need),
          R = O01REASON,
          ch = R && R.choices ? R.choices(key) : [];
        for (let i = ch.length - 1; i >= 0; i--) {
          const w = ch[i].was;
          if (w && Array.isArray(w.crit) && w.crit.length)
            return {
              list: w.crit.map((/** @type {SnapCrit} */ x) => ({
                name: x.name,
                must: x.kind === "must",
                w: Number(x.w) || 0
              }))
            };
        }
      } catch (e) {
        /* the criteria are not readable: the card says so */
      }
      return null;
    }
    function weightsHtml(/** @type {OkCtx} */ c, /** @type {Found | undefined} */ found) {
      const sec = (/** @type {string} */ body) =>
        `<div class="o01cl2r-sec"><h4>What this team values</h4>${body}</div>`;
      if (!found)
        return sec(
          `<div class="o01cl2r-none">No need of ${esc(APPBRAND.name)} for this team yet, so there are no criteria and no weights to show.</div>`
        );
      /* open-rule (HISTORY): the newest need of the team may be closed; its criteria still say what the team values, and its name carries the Needs page's text */
      const cl = c.X && typeof c.X.needClosed === "function" ? c.X.needClosed(found.n) : null;
      const nm = `<b data-cl2r-wneed>${esc(found.n.need)}</b>${cl ? ` <span class="pill t-${cl.tone === "ink" ? "ink" : "mute"}" data-cl2r-closed>${esc(cl.text)}</span>` : ""}`,
        cr = criteriaOf(c, found.n);
      if (!cr)
        return sec(
          `<div class="o01cl2r-from">From ${nm}, the newest need of this team in ${esc(APPBRAND.name)}</div><div class="o01cl2r-none">No criteria and no weights are kept for this need yet.</div>`
        );
      const sc = cr.list
          .filter(x => !x.must && x.w > 0)
          .sort((a, b) => b.w - a.w || String(a.name).localeCompare(String(b.name))),
        mu = cr.list.filter(x => x.must),
        tot = sc.reduce((a, x) => a + x.w, 0) || 1;
      let acc = 0;
      const bars = sc
        .map((x, i) => {
          const v = i === sc.length - 1 ? Math.max(0, 100 - acc) : Math.round((100 * x.w) / tot);
          acc += v;
          return `<div class="o01cl2-bar" data-cl2r-w="${v}"><span>${esc(x.name)}</span><b>${v}%</b><i><u class="k" style="width:${v}%"></u></i></div>`;
        })
        .join("");
      return sec(
        `<div class="o01cl2r-from">From ${nm}, the newest need of this team in ${esc(APPBRAND.name)}</div>${bars}${mu.length ? `<div class="o01cl2r-must">Must-have ${mu.map(x => `<span class="pill t-ink">${esc(x.name)}</span>`).join("")}</div>` : ""}${!sc.length && !mu.length ? `<div class="o01cl2r-none">No criteria are kept for this need yet.</div>` : ""}`
      );
    }
    function teamCard(
      /** @type {OkCtx} */ c,
      /** @type {Team} */ t,
      /** @type {Found | undefined} */ found,
      /** @type {Map<string, Map<string, number>>} */ noWhen
    ) {
      const cs = live(c).filter(x => teamOf(x) === t.name),
        d = c.doc().decides,
        go = (t.byOutcome && t.byOutcome.go) || 0;
      const rowOf = (/** @type {Contact} */ x) =>
        P.row(
          P.av(x.name),
          esc(x.name) + (d[x.id] ? `<span class="o01cl2-dec">decides</span>` : ""),
          esc(x.role || ""),
          ""
        );
      const k = cs.length > 4 ? 3 : cs.length,
        hid = cs.slice(k),
        no = noWhen.get(t.name);
      const nos = no
        ? [...no.entries()].sort((a, b) => b[1] - a[1])
        : []; /* a reason wider than the card ends with an ellipsis in its pill; the tip holds it whole */
      return `<section class="card o01nt-cd o01cl2r-team" data-cl2r-team="${esc(t.name)}">${P.head("network", esc(t.name), "", `<button class="btn xs" data-cl2r-teamneed="${esc(t.name)}" data-tip="New need for this team">${ic(c, "plus")}New need</button>`)}
      <div class="o01cl2r-nums">${plural(t.needs, "need")} · ${t.openNeeds} open · ${t.proposals} proposed · ${go} accepted</div>
      <div class="o01cl2-rows o01cl2r-tcont">${cs.slice(0, k).map(rowOf).join("") || `<div class="o01cl2r-none">No contact in this team.</div>`}</div>
      ${hid.length ? `<div class="o01cl2-xtra"><div class="in o01cl2r-tcont">${hid.map(rowOf).join("")}</div></div><button class="o01cl2-more" data-cl2r-more aria-expanded="false" data-more="See the ${hid.length} ${hid.length === 1 ? "other" : "others"}">See the ${hid.length} ${hid.length === 1 ? "other" : "others"}</button>` : ""}
      ${weightsHtml(c, found)}
      <div class="o01cl2r-sec"><h4>They say no when</h4>${nos.length ? `<div class="o01cl2r-no">${nos.map(([r, k2]) => `<span class="pill t-bad" data-cl2r-no="${esc(r)}" data-tip="${esc(r)}"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(r)}</span>${k2 > 1 ? `<i>${k2}</i>` : ""}</span>`).join("")}</div>` : `<div class="o01cl2r-none">No refusal with a reason from this team yet.</div>`}</div>
    </section>`;
    }
    function teamsHtml(/** @type {OkCtx} */ c) {
      sync(c);
      const by = needsByTeam(c),
        /** @type {Map<string, Map<string, number>>} */
        noWhen = new Map(),
        rows = c.rec.proposals.rows;
      rows.forEach(p => {
        if (p.outcome && p.outcome.class === "declined-client" && p.reason) {
          const t = (p.need && p.need.team) || "No team stated",
            m = noWhen.get(t) || new Map();
          m.set(p.reason, (m.get(p.reason) || 0) + 1);
          noWhen.set(t, m);
        }
      });
      if (!c.rec.teams.length)
        return P.card(
          P.head("network", "Teams", ""),
          noneBox(
            c,
            "network",
            "No team stated",
            "The contacts of this client name no team, and no need says which team it is for.",
            `<button class="btn sm" data-cl2r-teamneed="">${ic(c, "plus")}New need</button>`
          )
        );
      return `<div class="o01cl2r"><div class="o01cl2r-teams">${c.rec.teams.map(t => teamCard(c, t, by.get(norm(t.name)), noWhen)).join("")}</div>${c.rec.proposals.total > rows.length ? `<div class="o01cl2r-foot">The reasons are read in the latest ${rows.length} of ${c.rec.proposals.total} proposals.</div>` : ""}</div>`;
    }

    /* ================= Contacts ================= */
    const COLS =
      "minmax(170px,1.3fr) minmax(80px,1fr) minmax(80px,1fr) 78px 82px"; /* the columns share the full width; Role and Team wrap at a word, never cut; the e-mail has its own line under the name (.o01cl2r-emc) */
    function contactRow(/** @type {OkCtx} */ c, /** @type {Contact} */ x, /** @type {ClientDoc["decides"]} */ d) {
      const dec = !!d[x.id],
        tag = dec ? `<span class="o01cl2-dec">decides</span>` : "",
        lead = x.lastContact ? shortDay(x.lastContact) : "never",
        tm = teamOf(x);
      return `<div class="o01cl2-tr o01cl2r-crow" data-cl2r-crow="${esc(x.id)}" data-team="${esc(tm)}" data-dec="${dec ? 1 : 0}" data-find="${esc(norm([x.name, x.role, x.department, x.email, x.town].join(" ")))}" style="grid-template-columns:${COLS}">
      <span class="o01cl2-who">${P.av(x.name)}<span><b>${esc(x.name)}${tag}</b><small class="o01cl2r-sub2">${esc([x.role, tm].filter(Boolean).join(" · "))}</small></span></span>${x.email ? `<span class="o01cl2r-emc"><small class="o01cl2r-em" data-tip="${esc(x.email)}">${esc(x.email)}</small></span>` : ""}
      <span class="o01cl2r-role">${esc(x.role || "")}</span><span class="o01cl2r-tm">${esc(tm)}</span><span>${esc(lead)}</span>
      <span class="o01cl2r-ca"><button class="o01cl2-db" data-cl2r-decide="${esc(x.id)}" aria-pressed="${dec}" data-tip="${dec ? "Remove the mark: decides" : "Mark as the one who decides"}" aria-label="${dec ? "Remove the mark: decides for " : "Mark as the one who decides: "}${esc(x.name)}">${ic(c, "user-check")}</button>${x.email ? `<a class="o01cl2-db" href="mailto:${esc(x.email)}" data-tip="Write to ${esc(x.name)}" aria-label="Write to ${esc(x.name)}">${ic(c, "mail")}</a>` : ""}${x.phone ? `<a class="o01cl2-db" href="tel:${esc(String(x.phone).replace(/[^+\d]/g, ""))}" data-tip="Call ${esc(x.name)}" aria-label="Call ${esc(x.name)}">${ic(c, "phone")}</a>` : ""}</span></div>`;
    }
    function contactsHtml(/** @type {OkCtx} */ c) {
      sync(c);
      const d = c.doc().decides,
        list = live(c),
        teams = [...new Set(list.map(teamOf))],
        gone = c.rec.contacts.length - list.length;
      const chips = [
        { id: "all", label: "All", n: list.length },
        { id: "decides", label: "Decides", n: list.filter(x => d[x.id]).length }
      ].concat(teams.map(t => ({ id: "team:" + t, label: t, n: list.filter(x => teamOf(x) === t).length })));
      if (!chips.some(o => o.id === S.cchip)) S.cchip = "all";
      const bar = `<div class="o01cl2r-bar">${chipsHtml(chips, S.cchip, "data-cl2r-cchip")}<span class="o01cl2r-fw"><label class="o01in o01cl2r-fi" ${S.cfind ? "" : "hidden"}>${ic(c, "search")}<input data-cl2r-cq autocomplete="off" spellcheck="false" placeholder="Find a contact" aria-label="Find a contact" value="${esc(S.cq)}"></label><button class="btn icon sm" data-cl2r-cfind aria-expanded="${S.cfind}" data-tip="Find a contact" aria-label="Find a contact">${ic(c, "search")}</button></span></div>`;
      const head = P.head(
        "contact",
        "Contacts",
        list.length,
        `<button class="btn xs" data-cl2r-add data-tip="Writing to the CRM is not on yet">${ic(c, "plus")}Add</button>`
      );
      const body = list.length
        ? `<div class="o01cl2-th o01cl2r-th" style="grid-template-columns:${COLS}"><span>Person</span><span class="o01cl2r-hr">Role</span><span class="o01cl2r-hr">Team</span><span>Last contact</span><span></span></div>${list.map(x => contactRow(c, x, d)).join("")}<div class="o01nt-none sm o01cl2r-empty" data-cl2r-cnone hidden><small></small></div>`
        : noneBox(c, "contact", "No contact in the CRM yet", "The CRM lists no contact for this client.");
      return `<div class="o01cl2r">${list.length ? bar : ""}${P.card(head, `<div class="o01cl2r-notice" data-cl2r-addnote role="status" aria-live="polite" hidden></div>${body}<div class="o01cl2r-foot">From the CRM${gone ? `. ${plural(gone, "contact")} gone from the CRM ${gone === 1 ? "is" : "are"} left out` : ""}.</div>`, 'data-cl2-card="contacts-tab"')}</div>`;
    }
    function applyContacts(/** @type {Element} */ root) {
      const t = norm(S.cq);
      let k = 0;
      qsa(root, "[data-cl2r-crow]").forEach(r => {
        const ok =
          (S.cchip === "all" ||
            (S.cchip === "decides" && r.dataset.dec === "1") ||
            (S.cchip.startsWith("team:") && r.dataset.team === S.cchip.slice(5))) &&
          (!t || (r.dataset.find ?? "").includes(t));
        r.hidden = !ok;
        if (ok) k++;
      });
      setChips(root, "data-cl2r-cchip", S.cchip);
      const e = one(root, "[data-cl2r-cnone]");
      if (e) {
        e.hidden = k > 0;
        if (e.firstElementChild)
          e.firstElementChild.textContent =
            S.cchip === "decides" && !t
              ? "Nobody is marked as the one who decides yet. Use the button on a line."
              : "No contact matches.";
      }
    }

    /* ================= Notes ================= */
    const crmNotes = (/** @type {OkCtx} */ c) =>
      c.rec.activity.rows.filter(a => a.type && /^note$/i.test(a.type.label) && a.text);
    const allNotes = (/** @type {OkCtx} */ c) =>
      crmNotes(c)
        .map(a => ({
          src: "crm",
          id: a.id,
          at: a.at,
          who: (a.by && a.by.name) || "CRM",
          title: a.about && a.about.kind !== "company" && a.about.name ? a.about.name : "About the client",
          text: a.text
        }))
        .concat(
          c.doc().notes.map(n => ({
            src: "app",
            id: n.id,
            at: n.at,
            who: n.who || "Someone",
            title:
              n.title ||
              String(n.text || "")
                .split("\n")[0]
                .slice(0, 60),
            text: n.text || ""
          }))
        );
    function noteCard(
      /** @type {OkCtx} */ c,
      /** @type {ReturnType<typeof allNotes>[number]} */ n,
      /** @type {boolean} */ fresh
    ) {
      return `<article class="card o01nt-cd o01cl2r-note ${n.src}${fresh ? " o01cl2r-rise" : ""}" data-cl2r-note="${n.src}" data-id="${esc(n.id)}"><header><b>${esc(n.title)}</b>${n.src === "app" ? `<button class="o01cl2-db" data-cl2r-nrm="${esc(n.id)}" data-tip="Remove this note" aria-label="Remove this note">${ic(c, "trash-2")}</button>` : ""}</header>
      <p class="o01cl2r-nbody">${esc(n.text)}</p>${n.text.length > 260 ? `<button class="o01cl2r-nmore" data-cl2r-nmore aria-expanded="false">Show more</button>` : ""}
      <footer>${P.av(n.who, 18)}<span class="who">${esc(n.who)}</span><span class="o01cl2r-src">${n.src === "crm" ? "CRM" : `Kept in ${esc(APPBRAND.name)}`}</span><span class="sp"></span><time>${esc(when(n.at))}</time></footer></article>`;
    }
    function notesHtml(/** @type {OkCtx} */ c) {
      sync(c);
      const all = allNotes(c).sort((a, b) => String(b.at).localeCompare(String(a.at))),
        nb = all.filter(x => x.src === "crm").length,
        na = all.length - nb;
      const chips = [
        { id: "all", label: "All", n: all.length },
        { id: "crm", label: "From CRM", n: nb },
        { id: "app", label: `Kept in ${APPBRAND.name}`, n: na }
      ];
      const comp = `<section class="card o01nt-cd o01cl2r-rise" data-cl2r-comp ${S.compose ? "" : "hidden"}>${P.head("pen-line", "New note", "")}<div class="o01cl2r-comp"><input class="o01cl2r-in" data-cl2r-ntitle maxlength="${TITLE_MAX}" placeholder="Title (optional)" aria-label="Title of the note" value="${esc(S.ntitle)}"><textarea class="o01cl2r-ta" data-cl2r-ntext maxlength="${NOTE_MAX}" placeholder="What did you learn about this client?" aria-label="Text of the note">${esc(S.ntext)}</textarea>
      <div class="o01cl2r-ch"><span>Kept in ${esc(APPBRAND.name)} only. Nothing is sent to the CRM.</span><span class="sp"></span><button class="btn sm" data-cl2r-ncancel>Cancel</button><button class="btn sm pri" data-cl2r-nsave ${S.ntext.trim() ? "" : "disabled"}>Save note</button></div></div></section>`;
      const lim = c.rec.activity.total > c.rec.activity.rows.length;
      const list = all.length
        ? `<div class="o01cl2r-notes">${all.map(n => noteCard(c, n, false)).join("")}</div>`
        : P.card(
            "",
            noneBox(
              c,
              "sticky-note",
              "No note yet",
              "The CRM holds no note for this client and nobody wrote one here.",
              `<button class="btn sm pri" data-cl2r-newnote>${ic(c, "plus")}New note</button>`
            )
          );
      return `<div class="o01cl2r"><div class="o01cl2r-bar">${chipsHtml(chips, S.nchip, "data-cl2r-nchip")}<span class="sp"></span><button class="btn sm" data-cl2r-newnote>${ic(c, "plus")}New note</button></div>${comp}${list}<div class="o01cl2r-none" data-cl2r-nnone hidden>No note in this list.</div>${lim ? `<div class="o01cl2r-foot">The CRM's notes are read in the latest ${c.rec.activity.rows.length} of ${c.rec.activity.total} lines of its activity.</div>` : ""}</div>`;
    }
    function applyNotes(/** @type {Element} */ root) {
      let k = 0;
      qsa(root, "[data-cl2r-note]").forEach(r => {
        const ok = S.nchip === "all" || r.dataset.cl2rNote === S.nchip;
        r.hidden = !ok;
        if (ok) k++;
      });
      setChips(root, "data-cl2r-nchip", S.nchip);
      const e = one(root, "[data-cl2r-nnone]");
      if (e) e.hidden = k > 0 || !root.querySelector("[data-cl2r-note]");
    }
    function openComposer(/** @type {Element} */ root, /** @type {boolean} */ on) {
      const box = one(root, "[data-cl2r-comp]");
      if (!box) return;
      S.compose = on;
      box.hidden = !on;
      if (on) {
        const ta = one(box, "[data-cl2r-ntext]");
        if (ta) ta.focus({ preventScroll: false });
      } else {
        S.ntext = "";
        S.ntitle = "";
        const tx = oneOf(box, "[data-cl2r-ntext]", HTMLTextAreaElement),
          ti = oneOf(box, "[data-cl2r-ntitle]", HTMLInputElement),
          sv = oneOf(box, "[data-cl2r-nsave]", HTMLButtonElement);
        if (tx) tx.value = "";
        if (ti) ti.value = "";
        if (sv) sv.disabled = true;
      }
    }
    function saveNote(/** @type {OkCtx} */ c, /** @type {Element} */ root) {
      const text = S.ntext.trim().slice(0, NOTE_MAX);
      if (!text) return;
      const m = AppStore && AppStore.me && AppStore.me();
      c.doc().notes.push({
        id: uid(),
        who: who(c),
        uid: (m && m.userId) || null,
        at: new Date().toISOString(),
        title: S.ntitle.trim().slice(0, TITLE_MAX),
        text
      });
      S.ntext = "";
      S.ntitle = "";
      S.compose = false;
      c.saveDoc();
      c.redraw();
    }

    /* ================= Files ================= */
    const b64 = (/** @type {Uint8Array} */ u) => {
      let s = "";
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      return btoa(s);
    };
    const unb64 = (/** @type {string} */ s) => {
      const bin = atob(s),
        u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return u;
    };
    function bytesOf(/** @type {OkCtx} */ c, /** @type {DocFileRec} */ f) {
      const got = bytes.get(f.id),
        pending = reading.get(f.id);
      if (got) return Promise.resolve(got);
      if (pending) return pending;
      const ST = AppStore;
      if (!ST || !f.n || typeof ST.load !== "function") return Promise.reject(new Error("no pieces"));
      const p = Promise.all(Array.from({ length: f.n }, (_, k) => ST.load(pkey(c, f.id, k), 1)))
        .then(cs => {
          const parts = cs.map(x => {
              const d = x && typeof x === "object" && "d" in x ? x.d : null;
              if (typeof d !== "string") throw new Error("a piece is missing");
              return unb64(d);
            }),
            out = new Uint8Array(parts.reduce((a, u) => a + u.length, 0));
          let o = 0;
          parts.forEach(u => {
            out.set(u, o);
            o += u.length;
          });
          bytes.set(f.id, out);
          return out;
        })
        .finally(() => reading.delete(f.id));
      reading.set(f.id, p);
      return p;
    }
    const setFileNote = (/** @type {Element} */ root, /** @type {string} */ text) => {
      S.fnote = text;
      const e = one(root, "[data-cl2r-fnotice]");
      if (!e) return;
      e.hidden = !text;
      const sp = e.querySelector("span");
      if (sp) sp.textContent = text;
    };
    async function addFiles(
      /** @type {OkCtx} */ c,
      /** @type {Element} */ root,
      /** @type {FileList | File[]} */ files
    ) {
      const ST = AppStore,
        d = c.doc(),
        /** @type {string[]} */
        msgs = [];
      let added = 0;
      for (const file of files) {
        if (file.size > MAXB) {
          msgs.push(
            `“${file.name}” is ${fmtSize(file.size)}. A file can be 5 MB at most in this version, so it was not added.`
          );
          continue;
        }
        try {
          const u = new Uint8Array(await file.arrayBuffer()),
            f = {
              id: uid(),
              name: file.name,
              mime: file.type || "",
              size: file.size,
              n: 0,
              at: new Date().toISOString(),
              by: who(c)
            };
          bytes.set(f.id, u);
          if (ST && !ST.off) {
            const s = b64(u);
            f.n = Math.max(1, Math.ceil(s.length / CHUNK));
            for (let k = 0; k < f.n; k++) ST.set(pkey(c, f.id, k), { d: s.slice(k * CHUNK, (k + 1) * CHUNK) }, 1);
          }
          d.files.push(f);
          added++;
        } catch (e) {
          msgs.push(`“${file.name}” could not be read, so it was not added.`);
        }
      }
      S.fnote = msgs.join(" ");
      if (added) {
        c.saveDoc();
        c.redraw();
      } else setFileNote(root, S.fnote);
    }
    async function download(/** @type {OkCtx} */ c, /** @type {Element} */ root, /** @type {string} */ id) {
      const f = c.doc().files.find(x => x.id === id);
      if (!f) return;
      try {
        const u = await bytesOf(c, f),
          url = URL.createObjectURL(new Blob([u], { type: f.mime || "application/octet-stream" })),
          a = document.createElement("a");
        a.href = url;
        a.download = f.name;
        root.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 8000);
      } catch (e) {
        setFileNote(root, `“${f.name}” could not be read from ${APPBRAND.name}. Try again in a moment.`);
      }
    }
    function removeFile(/** @type {OkCtx} */ c, /** @type {string} */ id) {
      const d = c.doc(),
        i = d.files.findIndex(x => x.id === id);
      if (i < 0) return;
      const f = d.files[i],
        ST = AppStore;
      d.files.splice(i, 1);
      bytes.delete(f.id);
      if (ST && !ST.off) for (let k = 0; k < (f.n ?? 0); k++) ST.set(pkey(c, f.id, k), null, 1);
      c.saveDoc();
      c.redraw();
    }
    /* the viewer: need-doc.js draws it for this client's files (the bytes are read from the store only when a file is opened) */
    /** @type {{ h: { open(key: string): void, close(): void, mode(): string, destroy(): void } | null, cid: string | null, key: string | null, mo: MutationObserver | null }} */
    const VW = { h: null, cid: null, key: null, mo: null };
    const markFile = (/** @type {string | null} */ key) => {
      VW.key = key;
      qsa(document, "[data-cl2r-file]").forEach(r => {
        const on = r.dataset.cl2rFile === key;
        r.classList.toggle("on", on);
        if (on) r.setAttribute("aria-current", "true");
        else r.removeAttribute("aria-current");
      });
    };
    function endView() {
      const h = VW.h;
      VW.h = null;
      markFile(null);
      if (VW.mo) {
        VW.mo.disconnect();
        VW.mo = null;
      }
      const g = document.querySelector(".o01cl2-grid.o01cl2r-view");
      if (g) {
        g.classList.remove("o01cl2r-view");
        const sl = g.querySelector(".o01cl2r-vslot");
        if (sl)
          setTimeout(() => {
            if (!g.classList.contains("o01cl2r-view")) sl.remove();
          }, 200);
      }
      if (h) h.destroy();
    }
    /**
     * @param {OkCtx} c
     * @param {Element} root
     * @param {string} id
     * @param {boolean} [quiet]
     */
    function openView(c, root, id, quiet) {
      const OD = O01NEEDDOC,
        grid = root.closest(".o01cl2-grid");
      if (!OD || typeof OD.openFiles !== "function" || !grid) {
        setFileNote(root, "The viewer is not available here.");
        return;
      }
      if (VW.h && VW.cid === idp(c)) {
        VW.h.open(id);
        return;
      }
      if (VW.h) endView();
      /** @type {HTMLElement | null} */
      let slot = one(grid, ".o01cl2r-vslot");
      if (!slot) {
        slot = document.createElement("div");
        slot.className = "o01cl2r-vslot";
        grid.appendChild(slot);
      }
      grid.classList.add("o01cl2r-view");
      VW.cid = idp(c);
      const files = c
        .doc()
        .files.slice()
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .map(f => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, read: () => bytesOf(c, f) }));
      VW.h = OD.openFiles({
        id: idp(c),
        files,
        key: id,
        slot,
        K: c.K,
        onChange: (kind, det) => {
          if (kind === "viewer-open" && det && typeof det.key === "string" && det.key) markFile(det.key);
          else if (kind === "viewer-close" && VW.h) endView();
        }
      });
      markFile(id);
      const panel = root.closest(".o01cl2-panel");
      if (panel && window.MutationObserver) {
        VW.mo = new MutationObserver(() => {
          if (!panel.classList.contains("on")) endView();
        });
        VW.mo.observe(panel, { attributes: true, attributeFilter: ["class"] });
      }
      void quiet;
    }
    function filesHtml(/** @type {OkCtx} */ c) {
      sync(c);
      const fs = c
        .doc()
        .files.slice()
        .sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const rows = fs
        .map(f =>
          P.row(
            P.ib("file-text"),
            esc(f.name),
            esc(`${fmtSize(f.size)} · added by ${f.by || "someone"} · ${when(f.at)}`),
            `<span class="o01cl2r-fa"><button class="o01cl2-db" data-cl2r-dl="${esc(f.id)}" data-tip="Download" aria-label="Download ${esc(f.name)}">${ic(c, "download")}</button><button class="o01cl2-db" data-cl2r-rm="${esc(f.id)}" data-tip="Remove from ${esc(APPBRAND.name)}" aria-label="Remove ${esc(f.name)}">${ic(c, "trash-2")}</button></span>`,
            `data-cl2r-file="${esc(f.id)}"`
          )
        )
        .join("");
      return `<div class="o01cl2r">${P.card(
        P.head(
          "folder",
          "Files",
          fs.length,
          `<button class="btn xs" data-cl2r-upload>${ic(c, "upload")}Upload</button><input type="file" multiple hidden data-cl2r-input>`
        ),
        `<div class="o01cl2r-notice" data-cl2r-fnotice role="status" aria-live="polite" ${S.fnote ? "" : "hidden"}>${ic(c, "circle-alert")}<span>${esc(S.fnote)}</span></div>${rows ? `<div class="o01cl2-rows o01cl2r-files">${rows}</div>` : ""}<div class="o01cl2r-drop" data-cl2r-drop tabindex="0" role="button" aria-label="Choose a file to keep in ${esc(APPBRAND.name)}"><b>Drop a file here</b><small>or choose one from this computer. Files stay in ${esc(APPBRAND.name)}; up to 5 MB each.</small></div>`,
        'data-cl2-card="files-tab"'
      )}</div>`;
    }

    /* ================= the mount: every listener sits on the tab's root ================= */
    function mount(/** @type {HTMLElement & { __cl2r?: number }} */ root, /** @type {OkCtx} */ c0) {
      if (root.__cl2r) return;
      root.__cl2r = 1;
      const cur = () => O.ctx(),
        box = root.querySelector(".o01cl2r");
      if (VW.h && root.querySelector("[data-cl2r-files],.o01cl2r-files,[data-cl2r-drop]")) {
        /* the page was drawn again (an upload, a removal): the viewer is drawn again in the new page, on the same file */
        const key = VW.key,
          h = VW.h,
          same = VW.cid === idp(c0),
          has = same && c0.doc().files.some(f => f.id === key);
        VW.h = null;
        if (VW.mo) {
          VW.mo.disconnect();
          VW.mo = null;
        }
        h.destroy();
        VW.key = null;
        if (has && key) openView(c0, root, key);
      }
      if (S.focus) {
        const f = one(root, S.focus);
        S.focus = "";
        if (f) f.focus({ preventScroll: true });
      }
      if (root.querySelector("[data-cl2r-crow]")) applyContacts(root);
      if (root.querySelector("[data-cl2r-note]") || root.querySelector("[data-cl2r-nchip]")) applyNotes(root);
      root.addEventListener("click", e => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        /** @type {HTMLElement | null} */
        let el;
        const c = cur();
        if (!c.rec) return;
        if ((el = near(e, "[data-cl2r-teamneed]"))) {
          const team = el.dataset.cl2rTeamneed;
          shared.O01NNPICK = team ? { client: c.name, team } : { client: c.name };
          return c.K.go("o01-newneed");
        }
        if ((el = near(e, "[data-cl2r-more]"))) {
          const x = el.previousElementSibling,
            on = !x?.classList.contains("open");
          x?.classList.toggle("open", on);
          el.setAttribute("aria-expanded", String(on));
          el.textContent = on ? "Show less" : (el.dataset.more ?? null);
          return;
        }
        if ((el = near(e, "[data-cl2r-cchip]"))) {
          S.cchip = el.dataset.cl2rCchip ?? "";
          return applyContacts(root);
        }
        if (t.closest("[data-cl2r-cfind]")) {
          S.cfind = !S.cfind;
          const lab = one(root, ".o01cl2r-fi"),
            inp = oneOf(root, "[data-cl2r-cq]", HTMLInputElement);
          if (lab) lab.hidden = !S.cfind;
          if (S.cfind) inp?.focus();
          else {
            S.cq = "";
            if (inp) inp.value = "";
            applyContacts(root);
          }
          return;
        }
        if ((el = near(e, "[data-cl2r-decide]"))) {
          const d = c.doc(),
            id = el.dataset.cl2rDecide ?? "";
          if (d.decides[id]) delete d.decides[id];
          else d.decides[id] = true;
          S.focus = `[data-cl2r-decide="${CSS.escape(id)}"]`;
          c.saveDoc();
          return c.redraw();
        }
        if (t.closest("[data-cl2r-add]")) {
          const n = one(root, "[data-cl2r-addnote]");
          if (!n) return;
          n.hidden = false;
          n.innerHTML = `${ic(c, "circle-alert")}<span>Writing to the CRM is not on yet. Nothing was written: the CRM stays as it is.</span>`;
          c.K.icons();
          if (typeof c.K.toast === "function") c.K.toast("Writing to the CRM is not on yet");
          return;
        }
        if ((el = near(e, "[data-cl2r-nchip]"))) {
          S.nchip = el.dataset.cl2rNchip ?? "";
          return applyNotes(root);
        }
        if (t.closest("[data-cl2r-newnote]")) return openComposer(root, true);
        if (t.closest("[data-cl2r-ncancel]")) return openComposer(root, false);
        if (t.closest("[data-cl2r-nsave]")) return saveNote(c, root);
        if ((el = near(e, "[data-cl2r-nmore]"))) {
          const card = el.closest(".o01cl2r-note"),
            on = !card?.classList.contains("open");
          card?.classList.toggle("open", on);
          el.setAttribute("aria-expanded", String(on));
          el.textContent = on ? "Show less" : "Show more";
          return;
        }
        if ((el = near(e, "[data-cl2r-nrm]"))) {
          const d = c.doc(),
            nid = el.dataset.cl2rNrm,
            i = d.notes.findIndex(x => x.id === nid);
          if (i > -1) {
            d.notes.splice(i, 1);
            c.saveDoc();
            c.redraw();
          }
          return;
        }
        if (t.closest("[data-cl2r-upload]") || t.closest("[data-cl2r-drop]")) {
          const i = one(root, "[data-cl2r-input]");
          return i && i.click();
        }
        if ((el = near(e, "[data-cl2r-dl]"))) return download(c, root, el.dataset.cl2rDl ?? "");
        if ((el = near(e, "[data-cl2r-file]")) && !t.closest("[data-cl2r-rm]"))
          return openView(c, root, el.dataset.cl2rFile ?? "");
        if ((el = near(e, "[data-cl2r-rm]"))) {
          if (VW.h && VW.key === el.dataset.cl2rRm) endView();
          return removeFile(c, el.dataset.cl2rRm ?? "");
        }
      });
      root.addEventListener("input", e => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) return;
        if (t.matches("[data-cl2r-cq]")) {
          S.cq = t.value;
          applyContacts(root);
        } else if (t.matches("[data-cl2r-ntext]")) {
          S.ntext = t.value;
          const b = oneOf(root, "[data-cl2r-nsave]", HTMLButtonElement);
          if (b) b.disabled = !t.value.trim();
        } else if (t.matches("[data-cl2r-ntitle]")) S.ntitle = t.value;
      });
      root.addEventListener("keydown", e => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        if (e.key === "Escape" && t.matches("[data-cl2r-ntext],[data-cl2r-ntitle]")) {
          e.stopPropagation();
          e.preventDefault();
          return openComposer(root, false);
        }
        if (e.key === "Escape" && t.matches("[data-cl2r-cq]")) {
          e.stopPropagation();
          e.preventDefault();
          S.cfind = false;
          S.cq = "";
          if (t instanceof HTMLInputElement) t.value = "";
          const fi = one(root, ".o01cl2r-fi");
          if (fi) fi.hidden = true;
          return applyContacts(root);
        }
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && t.matches("[data-cl2r-ntext]")) {
          e.preventDefault();
          const c = cur();
          if (c.rec) return saveNote(c, root);
          return;
        }
        if ((e.key === "Enter" || e.key === " ") && t.matches("[data-cl2r-drop]")) {
          e.preventDefault();
          const i = one(root, "[data-cl2r-input]");
          if (i) i.click();
        }
      });
      root.addEventListener("change", e => {
        const t = e.target;
        if (t instanceof HTMLInputElement && t.matches("[data-cl2r-input]")) {
          const fl = [...(t.files ?? [])];
          t.value = "";
          const c = cur();
          if (fl.length && c.rec) addFiles(c, root, fl);
        }
      });
      const dz = () => one(root, "[data-cl2r-drop]"),
        isFiles = (/** @type {DragEvent} */ e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
      root.addEventListener("dragover", e => {
        if (!dz() || !isFiles(e)) return;
        e.preventDefault();
        dz()?.classList.add("drag");
      });
      root.addEventListener("dragleave", e => {
        if (dz() && !(e.relatedTarget instanceof Node && root.contains(e.relatedTarget)))
          dz()?.classList.remove("drag");
      });
      root.addEventListener("drop", e => {
        if (!dz() || !isFiles(e)) return;
        e.preventDefault();
        dz()?.classList.remove("drag");
        const c = cur();
        if (c.rec) addFiles(c, root, [...(e.dataTransfer?.files ?? [])]);
      });
      void box;
      void c0;
    }

    O.register("teams", { html: teamsHtml, mount });
    O.register("contacts", { html: contactsHtml, mount });
    O.register("notes", {
      html: notesHtml,
      mount,
      count: c => (c.rec ? crmNotes(c).length + c.doc().notes.length : null)
    });
    O.register("files", { html: filesHtml, mount, count: c => (c.rec ? c.doc().files.length : null) });
  })();
}
