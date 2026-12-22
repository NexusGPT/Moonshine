/* The profile of a person, above the needs (view o01-person). Written by the helper v3-person. */
/** @import { AskResult } from "./reason.js" */
/** @import { App, FoundRecord, Need, NeedAdded, Needs, Person, Screen } from "../../../src/screen-types.ts" */
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE, APPWORDS } from "./words.js";
import { O01CLOCK, O01ICON, O01LOGO } from "./data.js";
import { O01COPY } from "./copy.js";
import { O01NEEDDOC } from "./need-doc.js";
import { O01REASON } from "./reason.js";
import { O01NEEDPPL } from "./screen-need.js";
import { O01SRP } from "./screen-searches-prof.js";
import { O01NEEDADD } from "./screen-searches.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { saidOf } from "./verdicts.js";
import { must } from "./dom.js";

/** @typedef {{ id: string, name: string, type?: string, label?: string, size: number, at?: string }} PFile */
/** @typedef {{ st: string, files: PFile[], fresh?: boolean }} FileSlot */
/** one CV record of the copy's answer: text read from a person's CV */
/** @typedef {{ language?: string, level?: string }} CvLang */
/** @typedef {{ role?: string, org?: string, start?: string, end?: string, place?: string, text?: string }} CvJob */
/** @typedef {{ name?: string, file?: string, role?: string, languages?: CvLang[], tools?: { tool?: string }[], experiences?: CvJob[], degrees?: { title?: string, school?: string, year?: string }[], certifications?: { title?: string }[] } & CvJob} CvRec */
/** @typedef {{ st: string, recs: CvRec[], slow?: boolean }} CvSlot */
/** a job or a school of a person from the copy */
/** @typedef {{ title?: string, company?: string, from?: unknown, to?: unknown, location?: string, description?: string }} PcJob */
/** @typedef {{ email?: string | null, phone?: string | null, inNeeds?: number | null, off?: string }} CrmRaw */
/** What this screen keeps by the place of a person: the needs left and the notes written here. */
/** @typedef {{ add: Record<string, never>, out: { [place: string]: number[] }, sc: Record<string, never>, notes: { [place: string]: { t: string, at: string }[] }, ch: string }} PnMine */
/** @typedef {{ n: number, s: number, sc: number | null, at: string, real?: boolean, added?: boolean }} NeedMember */
/** @typedef {NeedMember & { need: Need, cl: ReturnType<Needs["needClosed"]>, ok: boolean, how: string }} NeedRow */
/** the person the panel of People hands over: a person of the copy, with its CRM id */
/** @typedef {{ bo?: { id: string | null }, linkedin?: string | null, linkedinFrom?: string | null, id?: undefined, vendor?: undefined }} FxPanelPerson */
/** @typedef {{ key: string, li: string | null, lf: string | null, vendorId: string | null }} FxWho */
/** what the server answered of a person (outside data): the text is read with txt() */
/** @typedef {{ title?: unknown, company?: unknown, headline?: unknown, location?: unknown, experience?: unknown, education?: unknown, skills?: unknown, languagesLevel?: unknown, languages?: unknown }} FxPerson */
/** @typedef {{ k: string, person?: FxPerson, readAt?: unknown, fresh?: boolean, msg?: string }} FxState */

/** @typedef {{ at?: string, date?: string | null, text?: string | null, type?: { label?: string } }} CrmEvent */
/** @typedef {CrmEvent[] | { off: string }} CrmHist */
/** @typedef {{ summary?: string, training?: string, diplomas?: unknown, languageLevels?: { name: string, level?: string }[], languages?: (string | { name: string, level?: string })[], positions?: PcJob[], cvs?: number, emails?: string[], phones?: string[], email?: string, phone?: string, inNeeds?: number, skills?: (string | { name?: string })[], photo?: string, linkedin?: string, linkedinFrom?: string | null }} CrmPerson */
/** @typedef {{ available?: boolean, reason?: string, person?: CrmPerson, history?: CrmEvent[], syncedAt?: string, detailSyncedAt?: string }} CrmCopy */
/** The parts shared with the People page (see PC, FL, CV and PH below). */
/** @typedef {{ when(f: unknown, t: unknown): string, newest(xs: PcJob[] | PcJob | null | undefined): PcJob[], clip(K: App, text: string, n: number, key?: string, cap?: boolean): string, job(K: App, x: PcJob, cut?: number, key?: string): string, mount(root: HTMLElement | null): void, list(v: unknown): PcJob[], files?: FilesApi, cv?: CvApi, photo?: PhotoApi }} PcApi */
/** @typedef {{ block(person: string, max?: number, extra?: string): string, mount(root: HTMLElement | null): void, count(person: string): number, esc(): boolean, state: { [person: string]: FileSlot }, open(person: string, fid: string): void, dl(fid: string, name?: string, cls?: string): string }} FilesApi */
/** @typedef {{ slot(person: string, mode?: string): string, mount(root: HTMLElement | null): void, focus(person: string): void, state: { [person: string]: CvSlot } }} CvApi */
/** @typedef {{ circle(person: string, photo: string | null | undefined, size: number, letters: string, cls: string, lazy?: boolean): string, scan(root: ParentNode | null): void }} PhotoApi */
/** @type {PcApi} */
export let O01PCOPY;
/** @type {{ panel(K: App, p: Person | { bo: { id: string | null }, linkedin: string | null, linkedinFrom: string | null | undefined }): string, state: object }} */
export let O01PFULL;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  /* not navigate from general to profile per need ... all the information on the person like the record the
   conversations, the notes, the needs related to them". And "You have sometimes issues of boxes hidden": every tip here is ONE fixed element
   kept inside the window, never a box drawn inside a card.
   Address: index.html?view=o01-person&state=<loaded|open|conversations|none|missing>&p=<place of the person in K.P>.
   Which needs a person is in: the rule of the "In needs" column of People (screen-people.js, members()), plus X.needs[i].added (People and
   this screen write it, X.save("needs")); a need left here is kept in "ui.person" (out). No link from this page to the page of the person inside a need.
   REAL: the person (photo, name, headline, place, years, employer, profile link, about, roles, education, skills, languages), the needs and
   clients, the status and the computed score in the need of data.js with its must-haves, results, weights and points (X.model), the notes
   written here (ui.person.notes), the channel picked (ui.person.ch), every add to a need.
   SAMPLE (marked "sample"): the CRM record, the messages, the team's earlier notes, the dates of the activity, the score in a need whose
   criteria are not in Moonshine. */
  (() => {
    const reg = (/** @type {string} */ id, /** @type {Omit<Screen, "states"> & { states?: string[][] }} */ def) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    /** @type {Needs | undefined} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("the need view is not loaded");
      return (XX = shared.O01(K));
    };
    const AW = APPWORDS,
      STEPS = AW.stages; /* the six stage names of the settings (ui/words.js); a step is kept as its number 0 to 5 */
    const SIC = ["search", "bookmark", "send", "reply", "video", "file-check-2"],
      STONE = ["mute", "ink", "sky", "warn", "good", "info"];
    /** @type {{ [level: string]: string }} */
    /** @type {{ [level: string]: string }} */
    const LV = {
      NATIVE_OR_BILINGUAL: "Native or bilingual",
      FULL_PROFESSIONAL: "Full professional",
      PROFESSIONAL_WORKING: "Professional working",
      LIMITED_WORKING: "Limited working",
      ELEMENTARY: "Elementary"
    };
    const YEAR = 2026;
    const TABS = [
      ["profile", "Profile", "user"],
      ["record", "Record", "database"],
      ["conv", "Conversations", "messages-square"],
      ["notes", "Notes", "sticky-note"],
      ["activity", "Activity", "history"]
    ];
    const CH = [
      ["all", "All channels", "filter"],
      ["linkedin", APPSERVICE.networkHead, "linkedin"],
      ["mail", "Email", "mail"],
      ["phone", "Phone", "phone"]
    ];
    const dec = (/** @type {unknown} */ s) =>
      String(s == null ? "" : s)
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&nbsp;/g, " ");
    /** @param {string} [ws] */
    const plural = (/** @type {number} */ n, /** @type {string} */ w, ws) => `${n} ${n === 1 ? w : ws || w + "s"}`;
    const SMP = `<em class="o01pn-smp">sample</em>`;
    /* The saved state of this screen. out: needs left; notes: notes written here; ch: the channel picked in Conversations. Keys: place in K.P. */
    const my = () => {
      /** @type {PnMine} */
      const d = AppStore.get("ui.person", { add: {}, out: {}, sc: {}, notes: {}, ch: "all" }, 1);
      d.out = d.out || {};
      d.notes = d.notes || {};
      d.ch = d.ch || "all";
      return d;
    };
    const save = () => AppStore.save("ui.person");
    /* Page memory: the tab, the open card, the open sheet, the person they belong to, the place of the scroll. */
    /** @type {{ tab: string, open: number, sheet: boolean, to: number, st: number, pi: null, last: string | null, top: number, keep: boolean, stop?: number, rsOk?: boolean }} */
    const S = { tab: "profile", open: -1, sheet: false, to: -1, st: 1, pi: null, last: null, top: 0, keep: false };
    /* a phone: a window of 760 px or less */
    const PHONE = () => !!window.matchMedia && matchMedia("(max-width:760px)").matches;
    /* an action of the top bar on a phone clicks the head's own button; the window crossing 760 px draws the page again */
    document.addEventListener("click", e => {
      /** @type {HTMLElement | null} */
      const b = e.target instanceof Element ? e.target.closest("[data-pn-px]") : null;
      if (!b) return;
      /** @type {HTMLElement | null} */
      const t = document.querySelector(`#view .o01pn-acts ${b.dataset.pnPx}`);
      if (t) {
        e.stopPropagation();
        t.click();
      }
    });
    if (typeof window.matchMedia === "function")
      matchMedia("(max-width:760px)").addEventListener("change", () => {
        if (document.querySelector("#view .scr.v-o01-person") && APP) APP.redraw();
      });
    /* On open, a person from CRM is read again (X.crm.person) and refreshed with X.crm.add, which keeps
     what Moonshine added (status, judged readings); notes and needs live in Moonshine documents. The email, the phone and the number of needs in CRM
     stay in page memory only (B.raw), shown on this page only. The history (X.crm.history) is read on open, newest first, "from CRM". */
    /** @type {{ ask: { [id: string]: string }, raw: { [id: string]: CrmRaw }, hist: { [id: string]: CrmHist }, copy: { [id: string]: CrmCopy }, fade: { [id: string]: number } }} */
    const B = { ask: {}, raw: {}, hist: {}, copy: {}, fade: {} };
    const REAL = (/** @type {App} */ K) => !!data(K).real;
    /* Sample mode as before. */
    const nkey = (/** @type {App} */ K, /** @type {Person} */ p) =>
      !REAL(K)
        ? K.idx(p)
        : p.bo && p.bo.id
          ? p.bo.id
          : p.id != null && p.id !== ""
            ? "id:" + p.id
            : "place:" + K.idx(p);
    const bday = (/** @type {string | number | null | undefined} */ d) => {
      const t = d ? new Date(d) : null;
      return t && !isNaN(t.getTime())
        ? t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
        : null;
    };
    /* person from the copy (lane person-copy-screen, 6 Dec): a person of CRM is read from Moonshine's copy (GET /api/v3/copy/person), never live
     from CRM: { person: { summary, training, diplomas, languageLevels, positions, cvs, emails, phones }, history }. The answer is kept in B.copy. */
    function readCrm(/** @type {App} */ K, /** @type {Person} */ p) {
      const X = data(K),
        C = O01COPY,
        id = p && p.bo && p.bo.id;
      if (!REAL(K) || !id || B.ask[id] || !C || !C.person) return;
      B.ask[id] = "loading";
      const back = () => {
        if (document.querySelector("#view .scr.v-o01-person")) again(K);
      };
      Promise.resolve(C.person(String(id))).then(
        a => {
          if (a && a.available !== false && a.person) {
            const q = a.person;
            B.copy[id] = a;
            B.raw[id] = {
              email: (q.emails || [])[0] || q.email || null,
              phone: (q.phones || [])[0] || q.phone || null,
              inNeeds: q.inNeeds != null ? q.inNeeds : null
            };
            B.hist[id] = (Array.isArray(a.history) ? a.history : []).map((/** @type {CrmEvent} */ h) =>
              Object.assign({}, h, { date: h.at || h.date || null, text: plainText(h.text) })
            );
            if (X.crm && X.crm.add) X.crm.add(q);
            B.ask[id] = "done";
          } else {
            const why = (a && a.reason) || "no answer";
            B.raw[id] = { off: why };
            B.hist[id] = { off: why };
            B.ask[id] = "off";
          }
          back();
        },
        () => {
          B.ask[id] = "off";
          B.raw[id] = { off: "no answer" };
          B.hist[id] = { off: "no answer" };
          back();
        }
      );
    }
    /* person-files r1: a CRM action's text can hold HTML (<p>, <br>, entities): the page shows it as plain text, lines kept, no tag. DOMParser runs no script and no handler. */
    const plainText = (/** @type {unknown} */ t) => {
      if (t == null) return null;
      const x = String(t);
      if (!/[<&]/.test(x)) return x;
      try {
        const d = new DOMParser().parseFromString(
          x.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6])\s*>/gi, "\n"),
          "text/html"
        );
        return (d.body.textContent || "")
          .replace(/[ \t]+\n/g, "\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
      } catch (e) {
        return x.replace(/<[^>]*>/g, "");
      }
    };
    const offLine = (/** @type {App} */ K, /** @type {string} */ why) =>
      `<div class="o01pn-off">${K.ic("cloud-off")}<span>The CRM copy did not answer: ${K.esc(why)}</span><span class="sp"></span><button class="btn sm" data-pn-retry>${K.ic("rotate-cw")}Try again</button></div>`;
    /* the shared parts of a person from the copy, used here and by the panel of People (screen-people.js): the dates of a job, the row of a job,
     a text cut at N lines with "more" (its open state survives a redraw), and mount() that shows "more" only where the text is cut */
    /** @type {PcApi} */
    const PC = (() => {
      const MON = [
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
        ],
        OPEN = new Set();
      const pd = (/** @type {unknown} */ v) => {
        const m = String(v == null ? "" : v).match(/^(\d{4})(?:-(\d{1,2}))?/);
        return m ? { y: +m[1], m: m[2] && +m[2] >= 1 && +m[2] <= 12 ? +m[2] : 0 } : null;
      };
      const pt = (/** @type {{ y: number, m: number }} */ d) => (d.m ? MON[d.m - 1] + " " : "") + d.y;
      const when = (/** @type {unknown} */ f, /** @type {unknown} */ t) => {
        const a = pd(f),
          b = pd(t);
        return a && b ? pt(a) + " to " + pt(b) : a ? "Since " + pt(a) : b ? "Until " + pt(b) : "";
      };
      const rank = (/** @type {{ from?: unknown, to?: unknown }} */ x) => {
        const d = pd(x.from) || pd(x.to);
        return d ? d.y * 100 + d.m : -1;
      };
      const list = (/** @type {unknown} */ v) =>
        (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean); /* the sample copy gives one diploma as a text */
      const newest = (/** @type {PcJob[] | PcJob | null | undefined} */ xs) =>
        list(xs)
          .map((x, i) => [x, i])
          .sort((a, b) => rank(b[0]) - rank(a[0]) || a[1] - b[1])
          .map(a => a[0]);
      const words = (/** @type {boolean | undefined} */ cap, /** @type {boolean} */ on) =>
        cap
          ? on
            ? "Less"
            : "More"
          : on
            ? "less"
            : "more"; /* person-cv r1: the CV block writes "More" / "Less" (cap) */
      /** @param {boolean} [cap] */
      const clip = (
        /** @type {App} */ K,
        /** @type {string} */ text,
        /** @type {number} */ n,
        /** @type {string | undefined} */ key,
        cap
      ) =>
        `<div class="o01pc-cl ${OPEN.has(key) ? "on" : ""}" style="--l:${n}" data-pc-key="${K.esc(key)}"${cap ? " data-cap" : ""}><p class="o01pc-tx">${K.esc(String(text).trim())}</p><button class="lnk o01pc-more" data-pc-more hidden>${words(cap, OPEN.has(key))}</button></div>`;
      /** @param {string} [key] */
      const job = (/** @type {App} */ K, /** @type {PcJob} */ x, /** @type {number | undefined} */ cut, key) =>
        `<div class="o01pc-job"><b>${K.esc(x.title || "Not stated")}</b><small>${[
          x.company,
          when(x.from, x.to),
          x.location
        ]
          .filter(Boolean)
          .map(v => K.esc(String(v)))
          .join(" · ")}</small>${cut && x.description ? clip(K, x.description, cut, key) : ""}</div>`;
      const still = () =>
        document.documentElement.classList.contains("still") ||
        !!(typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
      function toggle(/** @type {HTMLElement} */ c) {
        /** @type {HTMLElement | null} */
        const p = c.querySelector(".o01pc-tx");
        /** @type {HTMLElement | null} */
        const b = c.querySelector("[data-pc-more]");
        if (!p || !b) return;
        const h0 = p.getBoundingClientRect().height,
          on = !c.classList.contains("on"),
          k = c.dataset.pcKey;
        c.classList.toggle("on", on);
        if (on) OPEN.add(k);
        else OPEN.delete(k);
        b.textContent = words(c.hasAttribute("data-cap"), on);
        const h1 = p.getBoundingClientRect().height;
        if (!still() && p.animate && Math.abs(h1 - h0) > 1)
          p.animate([{ height: h0 + "px" }, { height: h1 + "px" }], {
            duration: 220,
            easing: getComputedStyle(document.documentElement).getPropertyValue("--ease").trim() || "ease-out"
          });
      }
      function mount(/** @type {(HTMLElement & { __pc?: number }) | null} */ root) {
        if (!root) return;
        if (PC.files) PC.files.mount(root);
        if (PC.cv) PC.cv.mount(root);
        if (!root.__pc) {
          root.__pc = 1;
          root.addEventListener("click", (/** @type {MouseEvent} */ e) => {
            const b = e.target instanceof Element ? e.target.closest("[data-pc-more]") : null;
            if (!b) return;
            e.stopPropagation();
            const c = b.closest(".o01pc-cl");
            if (c instanceof HTMLElement) toggle(c);
          });
        }
        root.querySelectorAll(".o01pc-cl").forEach(c => {
          if (!(c instanceof HTMLElement)) return;
          /** @type {HTMLElement | null} */
          const p = c.querySelector(".o01pc-tx");
          /** @type {HTMLElement | null} */
          const b = c.querySelector("[data-pc-more]");
          if (!p || !b) return;
          b.hidden = !(c.classList.contains("on") || p.scrollHeight > p.clientHeight + 1);
        });
      }
      return { when, newest, clip, job, mount, list };
    })();
    O01PCOPY = PC;
    /* person-files r1 (lane person-files, 6 Dec): a person's own files (CV, competence file), kept by Moonshine and listed by
     GET /api/v3/copy/person/files?person=<kind>:<crmId> -> { files: [{ id, name, type, size, at }] } (newest first); the bytes by
     GET /api/v3/copy/person/file?id=<fileId>. Real mode only (a person of the copy). One read per person per visit: FL.st[person].
     The block is drawn at render (two skeleton lines while the list comes); the answer fills the block in place, so nothing under it moves.
     A click opens the viewer of need-doc.js (O01NEEDDOC.openFiles) in a pop-up over the darkened, blurred window; Escape closes, the focus comes back. */
    const FL = (() => {
      const /** @type {{ [person: string]: FileSlot }} */ st = {},
        open = new Set(),
        API = "/api/v3/copy/person/";
      const esc = (/** @type {unknown} */ s) =>
        String(s == null ? "" : s).replace(
          /[&<>"']/g,
          c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c
        );
      const ic = (/** @type {string} */ n) => `<i data-lucide="${n}" class="ic"></i>`;
      const kind = (/** @type {PFile} */ f) => {
        const t = String(f.type || (/\.([a-z0-9]+)$/i.exec(f.name || "") || [])[1] || "").toLowerCase();
        return t === "pdf" ? "pdf" : t === "pptx" || t === "ppt" ? "slides" : "doc";
      };
      const KW = { pdf: "PDF", doc: "Word", slides: "PowerPoint" },
        KI = { pdf: "file-text", doc: "file-type", slides: "presentation" };
      const MIME = {
        pdf: "application/pdf",
        doc: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        slides: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
      };
      const size = (/** @type {number | undefined} */ n) => {
        n = Number(n) || 0;
        return n >= 1048576
          ? (Math.round(n / 104857.6) / 10).toLocaleString("en-GB") + " MB"
          : Math.max(1, Math.round(n / 1024)) + " KB";
      };
      const day = (/** @type {unknown} */ d) => {
        const t = /^\d{4}-\d\d-\d\d/.test(String(d || "")) ? new Date(String(d).slice(0, 10) + "T12:00:00Z") : null;
        return t && !isNaN(t.getTime())
          ? t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
          : "";
      };
      const real = () => !!(O01COPY && O01COPY.mode === "real");
      function load(/** @type {string} */ person) {
        if (st[person]) return; /* a failed read stays failed until Try again (a redraw does not ask again) */
        st[person] = { st: "wait", files: [] };
        fetch(API + "files?person=" + encodeURIComponent(person), { credentials: "same-origin" })
          .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
          .then(j => {
            if (!j || !Array.isArray(j.files)) throw new Error("no list");
            st[person] = { st: "ok", files: order(j.files.filter((/** @type {PFile} */ f) => f && f.id)), fresh: true };
          })
          .catch(() => {
            st[person] = { st: "fail", files: [], fresh: true };
          })
          .then(() => paint(person));
      }
      /* person-files r1, addition 2: the line's main text is the file's label ("CV", "Competence file", "File"; a second one of a label is "CV 2"); the file name (a code) shows after it, small and muted, on hover or focus */
      const ORD = { slides: 0, pdf: 1, doc: 2 };
      const order = (/** @type {PFile[]} */ fs) =>
        fs
          .map(/** @returns {[PFile, number]} */ (f, i) => [f, i])
          .sort((a, b) => ORD[kind(a[0])] - ORD[kind(b[0])] || a[1] - b[1])
          .map(x => x[0]);
      const labels = (/** @type {PFile[]} */ fs) => {
        /** @type {{ [label: string]: number }} */
        const seen = {};
        return fs.map(f => {
          const l = kind(f) === "slides" ? "Competence file" : String(f.label || "File").trim() || "File";
          seen[l] = (seen[l] || 0) + 1;
          return seen[l] > 1 ? l + " " + seen[l] : l;
        });
      };
      /* person-download r1: the small Download button (a Files line, the CV block's head). A click fetches the file's bytes and hands them to the
       browser under the file's own name; the viewer does not open. While it is on its way: the spinner, a second click starts nothing (busy). */
      const busy = new Set();
      /** @param {string} [cls] */
      const dlBtn = (/** @type {string} */ fid, /** @type {string | undefined} */ name, cls) =>
        `<button type="button" class="ib o01dl${cls ? " " + cls : ""}${busy.has(fid) ? " on" : ""}" data-fl-dl="${esc(fid)}" data-fl-name="${esc(name)}" data-tip="Download" aria-label="${esc("Download " + name)}"${busy.has(fid) ? ' aria-busy="true"' : ""}><span class="o01dl-a">${ic("download")}</span><span class="o01dl-s" aria-hidden="true">${ic("loader-circle")}</span></button>`;
      const mark = (/** @type {string} */ fid) =>
        document.querySelectorAll("[data-fl-dl]").forEach(b => {
          if (!(b instanceof HTMLElement)) return;
          if (b.dataset.flDl !== fid) return;
          const on = busy.has(fid);
          b.classList.toggle("on", on);
          if (on) b.setAttribute("aria-busy", "true");
          else b.removeAttribute("aria-busy");
        });
      function download(/** @type {string} */ fid, /** @type {string | undefined} */ name) {
        if (!fid || busy.has(fid)) return;
        busy.add(fid);
        mark(fid);
        const nm =
          String(name || "file")
            .replace(/[\\/:*?"<>|]+/g, " ")
            .trim() || "file";
        fetch(API + "file?id=" + encodeURIComponent(fid), { credentials: "same-origin" })
          .then(r => (r.ok ? r.blob() : Promise.reject(new Error("read " + r.status))))
          .then(bl => {
            const u = URL.createObjectURL(bl),
              a = document.createElement("a");
            a.href = u;
            a.download = nm;
            a.hidden = true;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(u), 60000);
          })
          .catch(() => {
            const K = APP;
            if (K && typeof K.toast === "function") K.toast(`${nm} could not be downloaded. Try again.`);
          })
          .then(() => {
            busy.delete(fid);
            mark(fid);
          });
      }
      const line = (/** @type {PFile} */ f, /** @type {string} */ person, /** @type {string} */ lab) => {
        const nm = String(f.name || "File"),
          cut = Math.max(0, nm.length - 12),
          k = kind(f);
        return `<div class="o01fl-row"><button type="button" class="o01fl-ln" data-fl-open="${esc(f.id)}" data-fl-person="${esc(person)}" title="${esc(nm)}" aria-label="${esc(lab + ", " + KW[k] + ", " + nm)}"><span class="o01fl-ic k-${k}">${ic(KI[k])}</span><span class="o01fl-t"><span class="o01fl-hd"><b class="o01fl-lb">${esc(lab)}</b><span class="o01fl-nm"><span class="a">${esc(nm.slice(0, cut))}</span><span class="b">${esc(nm.slice(cut))}</span></span></span><small>${[KW[k], size(f.size), day(f.at)].filter(Boolean).join(" · ")}</small></span></button>${dlBtn(f.id, nm, "o01fl-dl")}</div>`;
      };
      /* the body of the block: max = how many lines show before "Show all N" (0: all) */
      function body(/** @type {string} */ person, /** @type {number | undefined} */ max) {
        const s = st[person] || { st: "wait" },
          fd = s.fresh ? " o01fl-in" : "";
        if (s.st === "wait")
          return `<div class="o01fl-list" aria-busy="true"><span class="o01fl-sk"><i></i><b></b></span><span class="o01fl-sk"><i></i><b></b></span></div>`;
        if (s.st === "fail")
          return `<p class="o01fl-note${fd}" role="status">${ic("cloud-off")}<span>Files could not be read.</span><button type="button" class="lnk o01fl-retry" data-fl-retry="${esc(person)}">Try again</button></p>`;
        if (!s.files.length) return `<p class="o01fl-note o01fl-none${fd}">No file for this person yet.</p>`;
        const all = !max || open.has(person) || s.files.length <= max,
          fs = all ? s.files : s.files.slice(0, max);
        return `<div class="o01fl-list${fd}">${(L => fs.map((f, i) => line(f, person, L[i])).join(""))(labels(s.files))}</div>${all ? "" : `<button type="button" class="lnk o01fl-all" data-fl-all="${esc(person)}">Show all ${s.files.length}${ic("chevron-down")}</button>`}`;
      }
      /** @param {number} [max] @param {string} [extra] */
      const block = (/** @type {string} */ person, max, extra) => {
        if (!real() || !person) return "";
        load(person);
        return `<div class="o01fl" data-fl="${esc(person)}" data-fl-max="${max || 0}">${body(person, max)}${extra || ""}</div>`;
      };
      const count = (/** @type {string} */ person) => {
        const s = st[person];
        return s && s.st === "ok" ? s.files.length : 0;
      };
      function paint(/** @type {string} */ person) {
        document.querySelectorAll(".o01fl[data-fl]").forEach(el => {
          if (!(el instanceof HTMLElement)) return;
          if (el.dataset.fl !== person) return;
          const ex = el.querySelector(":scope > .o01fl-extra");
          el.innerHTML = body(person, +(el.dataset.flMax || 0)) + (ex ? ex.outerHTML : "");
        });
        document.querySelectorAll("[data-fl-n]").forEach(cb => {
          if (!(cb instanceof HTMLElement)) return;
          if (cb.dataset.flN !== person) return;
          cb.textContent = String(count(person) || "");
          cb.hidden = !count(person);
        });
        if (st[person]) st[person].fresh = false;
        if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
      }
      /* the viewer: one pop-up over the whole window, the viewer of need-doc.js drawn in it */
      /** @type {{ ov: HTMLElement, person: string, fid: string, h: { destroy(): void, close(): void } | null, key: ((e: KeyboardEvent) => void) | null } | null} */
      let VW = null;
      function shut(/** @type {boolean} */ back) {
        const v = VW;
        VW = null;
        if (!v) return;
        try {
          v.h && v.h.destroy();
        } catch (e) {
          /* gone */
        }
        try {
          v.ov.hidePopover();
        } catch (e) {
          /* closed */
        }
        v.ov.remove();
        if (v.key) document.removeEventListener("keydown", v.key, true);
        if (back) {
          const ln =
            [...document.querySelectorAll("[data-fl-open]")].find(
              x => x instanceof HTMLElement && x.dataset.flOpen === v.fid && x.dataset.flPerson === v.person
            ) || null;
          if (ln instanceof HTMLElement) ln.focus();
        }
      }
      function view(/** @type {string} */ person, /** @type {string} */ fid) {
        const s = st[person],
          OD = O01NEEDDOC;
        if (!s || !s.files.length) return;
        if (!OD || typeof OD.openFiles !== "function") {
          console.warn("the file viewer is not loaded");
          return;
        }
        shut(false);
        const ov = document.createElement("div");
        ov.className = "o01ov o01fl-ov";
        ov.setAttribute("popover", "manual");
        ov.innerHTML = `<div class="o01fl-slot"></div>`;
        document.body.appendChild(ov);
        try {
          ov.showPopover();
        } catch (e) {
          ov.classList.add("o01fl-ovf");
        }
        const files = s.files.map((/** @type {PFile} */ f) => ({
          id: f.id,
          name: f.name,
          mime: MIME[kind(f)],
          size: f.size,
          read: () =>
            fetch(API + "file?id=" + encodeURIComponent(f.id), { credentials: "same-origin" })
              .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("read " + r.status))))
              .then(b => new Uint8Array(b))
        }));
        VW = { ov, person, fid, h: null, key: null };
        const v = VW;
        /* Escape: the viewer closes itself (need-doc.js listens first); the pop-up then goes with it. A click on the darkened part closes too. */
        v.key = (/** @type {KeyboardEvent} */ e) => {
          if (e.key === "Escape" && VW === v && !v.h) shut(true);
        };
        document.addEventListener("keydown", v.key, true);
        ov.addEventListener("pointerdown", e => {
          if (e.target === ov && v.h) v.h.close();
        });
        v.h = OD.openFiles({
          id: "person." + person,
          files,
          key: fid,
          slot: must(ov, ".o01fl-slot", HTMLElement),
          K: APP,
          onChange: (/** @type {string} */ k, /** @type {{ [key: string]: unknown } | undefined} */ d) => {
            if (k === "viewer-open" && d && typeof d.key === "string" && d.key) v.fid = d.key;
            if (k === "viewer-close" && VW === v) setTimeout(() => shut(true), 0);
          }
        });
        if (!v.h) shut(true);
      }
      function mount(/** @type {(HTMLElement & { __fl?: number }) | null} */ root) {
        if (!root || root.__fl) return;
        root.__fl = 1;
        root.addEventListener("click", (/** @type {MouseEvent} */ e) => {
          /** @type {HTMLElement | null} */
          const t =
            e.target instanceof Element
              ? e.target.closest("[data-fl-open],[data-fl-all],[data-fl-retry],[data-fl-dl]")
              : null;
          if (!t) return;
          e.stopPropagation();
          if (t.dataset.flDl) download(t.dataset.flDl, t.dataset.flName);
          else if (t.dataset.flOpen) view(t.dataset.flPerson || "", t.dataset.flOpen);
          else if (t.dataset.flAll) {
            open.add(t.dataset.flAll);
            paint(t.dataset.flAll);
          } else if (t.dataset.flRetry) {
            const p = t.dataset.flRetry;
            delete st[p];
            load(p);
            paint(p);
          }
        });
      }
      /* Escape: the shell gives the key to the screen's esc() first (shell.js), so each screen asks this first */
      const escKey = () => {
        if (!VW) return false;
        const v = VW;
        if (v.h) v.h.close();
        if (VW === v) shut(true);
        return true;
      };
      /* person-cv r1: "Read from <file>" opens a file of the person the way a Files line does (the list is read first when it is not yet) */
      const openFile = (/** @type {string} */ person, /** @type {string} */ fid) => {
        if (st[person] && st[person].st === "ok") return view(person, fid);
        delete st[person];
        load(person);
        const t = setInterval(() => {
          const s = st[person];
          if (!s || s.st === "wait") return;
          clearInterval(t);
          if (s.st === "ok") view(person, fid);
        }, 50);
      };
      return { block, mount, count, esc: escKey, state: st, open: openFile, dl: dlBtn };
    })();
    PC.files = FL;
    /*
     Real mode only; asked once per person per visit (CV.st[person]), kept for the visit. The main page draws the block "CV" right above "Files";
     the People side panel a short form above its files. No record (or no answer): nothing is drawn. Skeleton lines only past 150 ms.
     The block is filled in place (data-cv slots, display: contents), so a redraw never asks again. Shown to a recruiter only: nothing else reads it. */
    const CV = (() => {
      const /** @type {{ [person: string]: CvSlot }} */ st = {},
        /** @type {{ [person: string]: { i: number, tools: boolean, jobs: boolean, fresh: boolean } }} */
        ui = {},
        API = "/api/v3/copy/person/cv?person=",
        SLOW = 150,
        SHOWN = { tools: 12, jobs: 5, short: 3 };
      const esc = (/** @type {unknown} */ x) =>
        String(x == null ? "" : x).replace(
          /[&<>"']/g,
          c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c
        );
      const ic = (/** @type {string} */ n) => `<i data-lucide="${n}" class="ic"></i>`;
      const real = () => !!(O01COPY && O01COPY.mode === "real");
      const txt = (/** @type {unknown} */ v) => (typeof v === "string" ? v.trim() : "");
      const arr = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.filter(x => x && typeof x === "object") : []);
      const U = (/** @type {string} */ person) =>
        ui[person] || (ui[person] = { i: 0, tools: false, jobs: false, fresh: true });
      function load(/** @type {string} */ person) {
        if (st[person]) return;
        st[person] = { st: "wait", recs: [], slow: false };
        setTimeout(() => {
          const s = st[person];
          if (s && s.st === "wait") {
            s.slow = true;
            paint(person);
          }
        }, SLOW);
        fetch(API + encodeURIComponent(person), { credentials: "same-origin" })
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null)
          .then(j => {
            const recs =
              j && Array.isArray(j.records)
                ? j.records.filter((/** @type {CvRec} */ r) => r && typeof r === "object")
                : [];
            st[person] = { st: recs.length ? "ok" : "none", recs };
            paint(person);
          });
      }
      const KEYK = (/** @type {string} */ person) => esc(person);
      /** @param {number} [n] */
      const lab = (/** @type {string} */ t, n) =>
        `<h4 class="o01cv-h">${esc(t)}${n ? `<span class="cntb">${n}</span>` : ""}</h4>`;
      const when = (/** @type {CvRec} */ x) => {
        const a = txt(x.start),
          b = txt(x.end);
        return [a && b ? a + " to " + b : a || b, txt(x.place)].filter(Boolean).join(" · ");
      };
      const jobLine = (/** @type {CvRec} */ x) => [txt(x.role), txt(x.org)].filter(Boolean).join(" · ") || "Not stated";
      /* the whole block of the main page */
      function full(/** @type {string} */ person) {
        const s = st[person],
          u = U(person),
          n = s.recs.length,
          i = Math.min(u.i, n - 1),
          r = s.recs[i],
          K = APP;
        const langs = arr(r.languages).filter(l => txt(l.language)),
          tools = arr(r.tools).filter(t => txt(t.tool)),
          jobs = arr(r.experiences),
          degs = arr(r.degrees).filter(d => txt(d.title) || txt(d.school)),
          certs = arr(r.certifications).filter(c => txt(c.title));
        const sw =
          n > 1
            ? `<span class="o01cv-sw" role="group" aria-label="CV records"><button type="button" class="btn icon sm" data-cv-step="-1" data-cv-p="${KEYK(person)}" aria-label="Previous CV" title="Previous CV" ${i === 0 ? "disabled" : ""}>${ic("chevron-left")}</button><span class="num" data-cv-of>CV ${i + 1} of ${n}</span><button type="button" class="btn icon sm" data-cv-step="1" data-cv-p="${KEYK(person)}" aria-label="Next CV" title="Next CV" ${i === n - 1 ? "disabled" : ""}>${ic("chevron-right")}</button></span>`
            : "";
        const from = txt(r.name)
          ? `<button type="button" class="lnk o01cv-from" data-cv-file="${esc(r.file)}" data-cv-p="${KEYK(person)}" title="Open ${esc(r.name)}">${ic("file-text")}<span>Read from ${esc(r.name)}</span></button>`
          : "";
        const fromW = from
          ? `<span class="o01cv-fromw">${from}${txt(r.file) ? FL.dl(txt(r.file), txt(r.name), "o01cv-dl") : ""}</span>`
          : ""; /* person-download r1: the same Download button, for the record shown */
        const tl = u.tools ? tools : tools.slice(0, SHOWN.tools),
          jl = u.jobs ? jobs : jobs.slice(0, SHOWN.jobs);
        const parts = [
          txt(r.role) ? `<p class="o01cv-role">${esc(txt(r.role))}</p>` : "",
          langs.length
            ? `<div class="o01cv-part">${lab("Languages")}<div class="o01cv-chips">${langs.map(l => `<span class="chip">${esc(txt(l.language))}${txt(l.level) ? ` · ${esc(txt(l.level))}` : ""}</span>`).join("")}</div></div>`
            : "",
          tools.length
            ? `<div class="o01cv-part">${lab("Tools", tools.length)}<div class="o01cv-chips">${tl.map(t => `<span class="chip">${esc(txt(t.tool))}</span>`).join("")}${tools.length > tl.length ? `<button type="button" class="chip o01cv-plus" data-cv-tools="${KEYK(person)}" title="Show the ${tools.length - tl.length} other tools">+${tools.length - tl.length}</button>` : ""}</div></div>`
            : "",
          jobs.length
            ? `<div class="o01cv-part">${lab("Experience", jobs.length)}<div class="o01cv-jobs">${jl.map((x, k) => `<div class="o01cv-job" data-cv-job="${k}"><b>${esc(jobLine(x))}</b>${when(x) ? `<small>${esc(when(x))}</small>` : ""}${txt(x.text) ? PC.clip(K, txt(x.text), 3, "cv:" + person + ":" + i + ":" + k, true) : ""}</div>`).join("")}</div>${jobs.length > jl.length ? `<button type="button" class="lnk o01cv-all" data-cv-jobs="${KEYK(person)}">Show all ${jobs.length}${ic("chevron-down")}</button>` : ""}</div>`
            : "",
          degs.length
            ? `<div class="o01cv-part">${lab("Education")}<div class="o01cv-lines">${degs.map(d => `<p><b>${esc(txt(d.title) || txt(d.school))}</b>${[txt(d.title) ? txt(d.school) : "", txt(d.year)].filter(Boolean).length ? `<small>${esc([txt(d.title) ? txt(d.school) : "", txt(d.year)].filter(Boolean).join(" · "))}</small>` : ""}</p>`).join("")}</div></div>`
            : "",
          certs.length
            ? `<div class="o01cv-part">${lab("Certifications")}<div class="o01cv-lines">${certs.map(c => `<p><b>${esc(txt(c.title))}</b></p>`).join("")}</div></div>`
            : ""
        ].join("");
        return `<section class="card o01pn-s o01cv${u.fresh ? " o01cv-in" : ""}" data-cv-sec="${KEYK(person)}"><h3>CV${sw}<span class="sp"></span>${fromW}</h3><div class="o01cv-body" data-cv-rec="${i}">${parts}</div></section>`;
      }
      /* the short form of the side panel */
      function short(/** @type {string} */ person) {
        const s = st[person],
          r = s.recs[0],
          u = U(person),
          langs = arr(r.languages).filter(l => txt(l.language)),
          jobs = arr(r.experiences).slice(0, SHOWN.short);
        return `<div class="o01pc-b o01cv-s${u.fresh ? " o01cv-in" : ""}" data-cv-short="${KEYK(person)}"><div class="o01lab">CV${s.recs.length > 1 ? `<span class="cntb">${s.recs.length}</span>` : ""}</div>${txt(r.role) ? `<p class="o01cv-role">${esc(txt(r.role))}</p>` : ""}${langs.length ? `<div class="o01cv-chips">${langs.map(l => `<span class="chip sm">${esc(txt(l.language))}${txt(l.level) ? ` · ${esc(txt(l.level))}` : ""}</span>`).join("")}</div>` : ""}${jobs.length ? `<div class="o01cv-sj">${jobs.map(x => `<p><b>${esc(jobLine(x))}</b>${txt(x.start) || txt(x.end) ? `<small>${esc([txt(x.start), txt(x.end)].filter(Boolean).join(" to "))}</small>` : ""}</p>`).join("")}</div>` : ""}<button type="button" class="lnk o01cv-open" data-pp-full="${KEYK(person)}" data-cv-go="${KEYK(person)}">Open the full CV${ic("arrow-right")}</button></div>`;
      }
      const skel = () => `<div class="o01cv-sk" aria-busy="true"><i></i><i></i><i></i></div>`;
      const inner = (/** @type {string} */ person, /** @type {string | undefined} */ mode) => {
        const s = st[person];
        if (!s || s.st === "none") return "";
        if (s.st === "wait") return s.slow ? skel() : "";
        return mode === "short" ? short(person) : full(person);
      };
      /* the slot: display: contents, so an empty slot takes no place and adds no gap */
      const slot = (/** @type {string} */ person, /** @type {string | undefined} */ mode) => {
        if (!real() || !person || !/^(candidate|resource):[A-Za-z0-9_-]{1,40}$/.test(person)) return "";
        load(person);
        return `<div class="o01cv-slot" data-cv="${KEYK(person)}" data-cv-mode="${mode}">${inner(person, mode)}</div>`;
      };
      function paint(/** @type {string} */ person) {
        document.querySelectorAll(".o01cv-slot[data-cv]").forEach(el => {
          if (!(el instanceof HTMLElement)) return;
          if (el.dataset.cv === person) el.innerHTML = inner(person, el.dataset.cvMode);
        });
        const u = U(person);
        if (st[person] && st[person].st === "ok") u.fresh = false;
        if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
        document.querySelectorAll(`.o01cv-slot[data-cv]`).forEach(el => {
          if (!(el instanceof HTMLElement)) return;
          if (el.dataset.cv === person) PC.mount(el);
        });
        focusIf(person);
      }
      /** @type {string | null} */
      let FOCUS = null;
      function focusIf(/** @type {string} */ person) {
        if (!FOCUS || FOCUS !== person) return;
        const sec = [...document.querySelectorAll(".o01pn-main .o01cv[data-cv-sec]")].find(
          e => e instanceof HTMLElement && e.dataset.cvSec === person
        );
        if (!sec) return;
        FOCUS = null;
        sec.scrollIntoView({ block: "start", behavior: "auto" });
      }
      /* a redraw of the block in place, the clicked element kept at the same height on the screen */
      function repaint(/** @type {string} */ person, /** @type {HTMLElement | undefined} */ keep) {
        const y0 = keep ? keep.getBoundingClientRect().top : 0,
          sel = keep && keep.dataset.cvJob != null ? `[data-cv-job="${keep.dataset.cvJob}"]` : null;
        paint(person);
        if (sel) {
          const sc = document.querySelector("#view .scr"),
            el = [...document.querySelectorAll(".o01pn-main .o01cv " + sel)][0];
          if (sc && el) sc.scrollTop += el.getBoundingClientRect().top - y0;
        }
      }
      function mount(/** @type {(HTMLElement & { __cv?: number }) | null} */ root) {
        if (!root || root.__cv) return;
        root.__cv = 1;
        root.addEventListener("click", (/** @type {MouseEvent} */ e) => {
          /** @type {HTMLElement | null} */
          const t =
            e.target instanceof Element
              ? e.target.closest("[data-cv-step],[data-cv-tools],[data-cv-jobs],[data-cv-file],[data-cv-go]")
              : null;
          if (!t) return;
          if (t.dataset.cvGo) {
            FOCUS = t.dataset.cvGo;
            return;
          } /* the People panel's own handler opens the main page (data-pp-full) */
          e.stopPropagation();
          const person = t.dataset.cvP || t.dataset.cvTools || t.dataset.cvJobs || "",
            u = U(person),
            s = st[person];
          if (!s || s.st !== "ok") return;
          if (t.dataset.cvStep) {
            u.i = Math.max(0, Math.min(s.recs.length - 1, u.i + +t.dataset.cvStep));
            u.tools = false;
            u.jobs = false;
            paint(person);
            const b =
              document.querySelector(`.o01cv[data-cv-sec] [data-cv-step="${t.dataset.cvStep}"]:not([disabled])`) ||
              document.querySelector(".o01cv [data-cv-of]");
            if (b instanceof HTMLElement) b.focus();
            return;
          }
          if (t.dataset.cvTools) {
            u.tools = true;
            paint(person);
            return;
          }
          if (t.dataset.cvJobs) {
            const jobs = [...document.querySelectorAll(".o01pn-main .o01cv .o01cv-job")];
            u.jobs = true;
            const last = jobs[jobs.length - 1];
            repaint(person, last instanceof HTMLElement ? last : undefined);
            return;
          }
          if (t.dataset.cvFile) FL.open(person, t.dataset.cvFile);
        });
      }
      return { slot, mount, focus: (/** @type {string} */ p) => focusIf(p), state: st };
    })();
    PC.cv = CV;
    /* person-photos r1 (lane person-photos, 6 Dec): the person's picture in the circle of their letters (the list line, the side panel, the main page).
     Real mode only, and only when the row's `photo` is set. The letters stay under the picture until it has loaded, and for good when it fails
     (the failed address is not asked again in this visit). A list line asks its picture only when the line is in view of the list (lazy: data-ph-src,
     read by one IntersectionObserver per scroll box): the browser's own lazy loading asks lines far below the fold. A picture is never an input of anything. */
    const PH = (() => {
      const ok = new Set(),
        bad = new Set(),
        ios = new WeakMap();
      const real = () => !!(O01COPY && O01COPY.mode === "real");
      const url = (/** @type {string} */ person, /** @type {string} */ v) =>
        "/api/v3/copy/person/photo?person=" + encodeURIComponent(person) + "&v=" + encodeURIComponent(v);
      const esc = (/** @type {string} */ x) =>
        String(x == null ? "" : x).replace(
          /[&<>"']/g,
          c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c
        );
      /* the circle: cls = the circle's own classes ("av o01pp-avb"), letters = its escaped letters, lazy = the list (asked in view only) */
      /** @param {boolean} [lazy] */
      function circle(
        /** @type {string} */ person,
        /** @type {string | null | undefined} */ photo,
        /** @type {number} */ size,
        /** @type {string} */ letters,
        /** @type {string} */ cls,
        lazy
      ) {
        const u = real() && person && photo ? url(person, photo) : "",
          show = u && !bad.has(u);
        const im = show
          ? `<img class="o01ph-i${ok.has(u) ? " on o01ph-now" : ""}" ${lazy && !ok.has(u) ? `data-ph-src="${esc(u)}"` : `src="${esc(u)}"`} alt="" width="${size}" height="${size}" decoding="async" onload="O01PCOPY.photo.loaded(this)" onerror="O01PCOPY.photo.failed(this)">`
          : "";
        return `<span class="${cls || "av"}${show ? " o01ph" : ""}" style="--s:${size}px">${letters}${im}</span>`;
      }
      const src = (/** @type {HTMLImageElement} */ i) => i.getAttribute("src") || i.dataset.phSrc || "";
      function loaded(/** @type {HTMLImageElement} */ i) {
        ok.add(src(i));
        i.classList.add("on");
      }
      function failed(/** @type {HTMLImageElement} */ i) {
        bad.add(src(i));
        i.remove();
      }
      /* the list: each picture is asked when its line comes into the list's view */
      function scan(/** @type {ParentNode | null} */ root) {
        if (!root) return;
        const imgs = root.querySelectorAll("img.o01ph-i[data-ph-src]");
        if (!imgs.length) return;
        imgs.forEach(i => {
          const box = i.closest(".o01bw") || null;
          let io = ios.get(box || document);
          if (!io) {
            io = new IntersectionObserver(
              es =>
                es.forEach(e => {
                  if (!e.isIntersecting) return;
                  const t = e.target;
                  io.unobserve(t);
                  if (!(t instanceof HTMLImageElement)) return;
                  if (t.dataset.phSrc) {
                    t.src = t.dataset.phSrc;
                    delete t.dataset.phSrc;
                  }
                }),
              { root: box, rootMargin: "0px" }
            );
            ios.set(box || document, io);
          }
          io.observe(i);
        });
      }
      return { circle, loaded, failed, scan, url };
    })();
    PC.photo = PH;
    /* A person whose profile address the page shows (CRM's own link, or a found
     person's own link; never a link read from a file) gets ONE button "Get full info" in the header's button group, and in the People side panel
     (screen-people.js calls O01PFULL.panel). Its price shows before the click with the search list's cost line (the class o01rn-ln and the
     price list the search list read, O01SRP.RN.cost, record: 1 credit). A click asks POST /api/v3/person/full
     { personId, linkedin, linkedinFrom, vendorId }: one request per person at a time. The block "From" the people search sits first in the Profile tab,
     beside the CRM's blocks (they stay as they are). Never shown: a picture, a birth date, an age, a gender. */
    const FX = (() => {
      const API = "/api/v3/person/full",
        st = new Map(),
        SEEN = new Map();
      const esc = (/** @type {unknown} */ x) =>
        String(x == null ? "" : x).replace(
          /[&<>"']/g,
          c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c
        );
      const ic = (/** @type {string} */ n) => `<i data-lucide="${n}" class="ic"></i>`;
      const MON = [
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
      const day = (/** @type {unknown} */ iso) => {
        const d = new Date(String(iso || ""));
        return isNaN(d.getTime()) ? "" : `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
      };
      const txt = (/** @type {unknown} */ v) => (typeof v === "string" ? v.trim() : "");
      /* the price of the profile: the search list's own price list (record), 1 while it is not read */
      /* no request of its own: the price list the search list already read (O01SRP.RN.cost), else its record price, 1 */
      const price = () => {
        const S = O01SRP,
          c = S && S.RN && S.RN.cost ? S.RN.cost : null;
        return c && Number.isFinite(+c.record) && +c.record > 0 ? +c.record : 1;
      };
      const credits = (/** @type {number} */ n) => `${n} ${n === 1 ? "credit" : "credits"}`;
      /* who: { key, li, lf, vendorId, name } of a person of the page or of the panel */
      function who(/** @type {App} */ K, /** @type {Person | FxPanelPerson} */ p) {
        const bid = p && p.bo && p.bo.id,
          cp = (bid && B.copy[bid] && B.copy[bid].person) || null;
        const li = txt((cp && cp.linkedin) || (p && p.linkedin)) || null,
          lf = cp && cp.linkedinFrom !== undefined ? cp.linkedinFrom : p ? p.linkedinFrom : null;
        const key = bid ? String(bid) : p && p.id != null && p.id !== "" ? String(p.id) : "place:" + K.idx(p);
        const vendorId = p && p.vendor === "renidly" && O01SRP && O01SRP.rnId ? O01SRP.rnId(p) : null;
        const w = { key, li, lf: lf || null, vendorId };
        SEEN.set(key, w);
        return w;
      }
      const usable = (/** @type {FxWho} */ w) => !!w.li && w.lf !== "file";
      async function get(/** @type {FxWho} */ w) {
        const s0 = st.get(w.key);
        if (!usable(w) || (s0 && (s0.k === "ask" || s0.k === "ok"))) return;
        st.set(w.key, { k: "ask" });
        paint(w.key);
        let r = null,
          j = null;
        try {
          r = await fetch(API, {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ personId: w.key, linkedin: w.li, linkedinFrom: w.lf, vendorId: w.vendorId })
          });
          try {
            j = await r.json();
          } catch (e) {
            j = null;
          }
        } catch (e) {
          r = null;
        }
        if (r && r.ok && j && j.person) {
          st.set(w.key, { k: "ok", person: j.person, readAt: j.readAt, fresh: true });
          const K = APP;
          if (K && K.toast)
            K.toast(
              j.credits
                ? `Full info read from ${APPSERVICE.search} · ${credits(j.credits)}`
                : "Full info was already stored · no credit used"
            );
        } else
          st.set(w.key, {
            k: "fail",
            msg:
              txt(j && j.error && j.error.message) ||
              (r
                ? `The server answered ${r.status}. Nothing was read.`
                : "The server could not be reached. Nothing was read and no credit was used.")
          });
        paint(w.key);
      }
      /* the button with its cost line (the page's header, or the panel's button row) */
      function btn(/** @type {App} */ K, /** @type {FxWho} */ w, /** @type {string | undefined} */ where) {
        if (!usable(w)) return "";
        const s = st.get(w.key) || {},
          sm = where === "panel" ? " sm" : "",
          cl = credits(price());
        const tip = `data-tip="${APPSERVICE.searchHead} profile, read once and kept for everyone"`,
          pr = `<span class="o01pf-fxpr" data-pfx-price>${cl}</span>`;
        const inner =
          s.k === "ok"
            ? `<span class="btn${sm} o01pf-fxdone" data-pfx-done="${esc(w.key)}" aria-disabled="true">${ic("circle-check")}Full info, read on ${esc(day(s.readAt))}</span>`
            : s.k === "ask"
              ? `<button type="button" class="btn${sm}" data-pfx-get="${esc(w.key)}" disabled aria-busy="true" ${tip}><span class="o01sr-spin"></span>Reading ${APPSERVICE.search}…${pr}</button>`
              : `<button type="button" class="btn${sm}" data-pfx-get="${esc(w.key)}" ${tip}>${ic(s.k === "fail" ? "rotate-cw" : "linkedin")}Get full info${pr}</button>`;
        return `<span class="o01pf-fxw o01pf-fx${where}" data-pfx-w="${esc(w.key)}" data-pfx-where="${where}">${inner}</span>`;
      }
      /** @param {string} [extra] */
      const sec = (/** @type {string} */ body, extra) =>
        `<h3>${ic("linkedin")}From ${APPSERVICE.search}<span class="sp"></span>${extra || ""}</h3>${body}`;
      const when = (/** @type {unknown} */ f, /** @type {unknown} */ t) =>
        PC.when(f, t); /* the page's own dates: "September 2015 to February 2022", "Since March 2022" */
      function filled(/** @type {FxState} */ s) {
        const p = s.person || {},
          role = [txt(p.title), txt(p.company)].filter(Boolean).join(" at "),
          xs = Array.isArray(p.experience) ? p.experience.filter(x => x && typeof x === "object") : [];
        const ed = Array.isArray(p.education) ? p.education.filter(x => x && typeof x === "object") : [],
          sk = (Array.isArray(p.skills) ? p.skills : []).map(txt).filter(Boolean);
        const lv =
          Array.isArray(p.languagesLevel) && p.languagesLevel.length
            ? p.languagesLevel
            : (Array.isArray(p.languages) ? p.languages : []).map(n => ({ name: n }));
        const lg = lv.filter(l => l && txt(l.name));
        const lab = (/** @type {string} */ t, /** @type {number} */ n) =>
          `<div class="o01pn-lab o01pf-fxlab"><b>${t}</b>${n ? `<span class="cntb">${n}</span>` : ""}</div>`;
        return [
          txt(p.headline) ? `<p class="o01pn-tx o01pf-fxhl">${esc(p.headline)}</p>` : "",
          role || txt(p.location)
            ? `<div class="o01pn-meta o01pf-fxmeta">${role ? `<span>${ic("briefcase")}${esc(role)}</span>` : ""}${txt(p.location) ? `<span>${ic("map-pin")}${esc(p.location)}</span>` : ""}</div>`
            : "",
          xs.length
            ? lab("Experience", xs.length) +
              xs
                .map(
                  x =>
                    `<div class="o01pn-g" data-pfx-job><span class="tile t-soft">${esc((txt(x.company) || txt(x.title) || "?")[0].toUpperCase())}</span><div class="o01pn-gb"><b>${esc(txt(x.title) || "Not stated")}</b><small class="o01pn-co">${esc(txt(x.company))}</small><small>${esc([when(x.from, x.to), txt(x.location)].filter(Boolean).join(" · "))}</small></div></div>`
                )
                .join("")
            : "",
          ed.length
            ? lab("Education", ed.length) +
              ed
                .map(
                  x =>
                    `<div class="o01pn-g" data-pfx-edu><span class="tile t-soft">${ic("graduation-cap")}</span><div class="o01pn-gb"><b>${esc(txt(x.school) || [txt(x.degree), txt(x.field)].filter(Boolean).join(", ") || "Not stated")}</b>${txt(x.school) && (txt(x.degree) || txt(x.field)) ? `<small class="o01pn-co">${esc([txt(x.degree), txt(x.field)].filter(Boolean).join(", "))}</small>` : ""}<small>${esc(when(x.from, x.to))}</small></div></div>`
                )
                .join("")
            : "",
          sk.length
            ? lab("Skills", sk.length) +
              `<div class="o01pn-sk">${sk.map(x => `<span class="chip" data-pfx-skill>${esc(x)}</span>`).join("")}</div>`
            : "",
          lg.length
            ? lab("Languages", lg.length) +
              `<div class="o01pn-lg">${lg.map(l => `<div data-pfx-lang><b>${esc(l.name)}</b><small>${esc(LV[l.level || ""] || txt(l.level))}</small></div>`).join("")}</div>`
            : ""
        ].join("");
      }
      function inner(/** @type {App} */ K, /** @type {FxWho} */ w) {
        if (!w.li)
          return sec(`<p class="o01pn-none" data-pfx-none>No ${APPSERVICE.searchName} address on this person.</p>`);
        if (w.lf === "file")
          return sec(
            `<p class="o01pn-none" data-pfx-none>The ${APPSERVICE.searchName} address of this person was read from a file, not from the CRM: no full info is read for it.</p>`
          );
        const s = st.get(w.key) || {};
        if (s.k === "ok")
          return sec(
            filled(s),
            `<small class="o01pn-none o01pf-fxat" data-pfx-at>Read on ${esc(day(s.readAt))}</small>`
          );
        if (s.k === "ask")
          return sec(
            `<p class="o01pn-none" data-pfx-asking>${ic("loader")}Reading the ${APPSERVICE.searchName} profile</p>`
          );
        if (s.k === "fail")
          return sec(
            `<p class="o01pn-none o01pf-fxfail" role="status">${ic("cloud-off")}<span data-pfx-fail>${esc(s.msg)}</span></p>`
          );
        return sec(
          `<p class="o01pn-none" data-pfx-wait>Not read yet. Get full info reads it once (${credits(price())}); it is then kept for everyone.</p>`
        );
      }
      const block = (/** @type {App} */ K, /** @type {Person | FxPanelPerson} */ p) => {
        const w = who(K, p);
        return `<section class="card o01pn-s o01pf-fxs" data-pfx-block="${esc(w.key)}">${inner(K, w)}</section>`;
      };
      const head = (/** @type {App} */ K, /** @type {Person | FxPanelPerson} */ p) => btn(K, who(K, p), "page");
      /* the panel of People: its person, or { bo: { id }, linkedin, linkedinFrom } of a person of the copy */
      const panel = (/** @type {App} */ K, /** @type {Person | FxPanelPerson} */ p) => {
        try {
          const b = btn(K, who(K, p), "panel");
          return b ? `<div class="o01pf-fxrow">${b}</div>` : "";
        } catch (e) {
          return "";
        }
      }; /* its own row under the panel's button row */
      const same = (/** @type {Element} */ a, /** @type {string} */ k) => a.getAttribute(k);
      function paint(/** @type {string} */ key) {
        const K = APP,
          w = SEEN.get(key);
        if (!K || !w) return;
        document.querySelectorAll("[data-pfx-w]").forEach(el => {
          if (!(el instanceof HTMLElement) || same(el, "data-pfx-w") !== key) return;
          const t = document.createElement("div");
          t.innerHTML = btn(K, w, el.dataset.pfxWhere);
          if (t.firstElementChild) el.replaceWith(t.firstElementChild);
          else el.remove();
        });
        document.querySelectorAll("[data-pfx-block]").forEach(el => {
          if (same(el, "data-pfx-block") === key) el.innerHTML = inner(K, w);
        });
        if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
      }
      /* one listener for the page and the panel (capture: the panel's own handlers never see this click) */
      document.addEventListener(
        "click",
        e => {
          /** @type {HTMLButtonElement | null} */
          const b = e.target instanceof Element ? e.target.closest("[data-pfx-get]") : null;
          if (!b) return;
          e.preventDefault();
          e.stopPropagation();
          if (b.disabled) return;
          const w = SEEN.get(b.dataset.pfxGet);
          if (w) get(w);
        },
        true
      );
      return { head, block, panel, state: st };
    })();
    O01PFULL = { panel: FX.panel, state: FX.state };
    /* On this page the Contact block of a found person (screen-searches-prof.js,
     drawn and redrawn in place inside [data-pn-rn]) asks the email and the phone: its button is named "Get email and phone" here (label only;
     its price line, its route and its behaviour stay; the search screen keeps its own label) */
    const RNLAB = "Get email and phone";
    const relabel = (/** @type {ParentNode | null} */ root = null) =>
      (root || document).querySelectorAll("[data-pn-rn] button[data-rn-ask]").forEach(b => {
        for (const n of b.childNodes)
          if (n.nodeType === 3 && (n.nodeValue || "").trim() === "Get full info") n.nodeValue = RNLAB;
      });
    if (window.MutationObserver)
      new MutationObserver(ms => {
        if (
          ms.some(
            m =>
              (m.target instanceof Element && m.target.closest("[data-pn-rn]")) ||
              [...m.addedNodes].some(
                x =>
                  x instanceof Element &&
                  (x.matches("[data-pn-rn], [data-rn-box]") || (x.querySelector && x.querySelector("[data-pn-rn]")))
              )
          )
        )
          relabel();
      }).observe(document.documentElement, { childList: true, subtree: true });
    let NS = "Not on this profile";

    /* ---------------- which needs: the rule of People's "In needs" column ---------------- */
    const ranked = (/** @type {App} */ K) => [...K.P].sort((a, b) => (b.score || 0) - (a.score || 0));
    const stage0 = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const s = K.stage(p),
        sub = K.P.find(x => K.stage(x) === "Interview");
      return p === sub
        ? 5
        : s === "Interview"
          ? 4
          : s === AW.KEY.replied
            ? 3
            : s === AW.KEY.contacted
              ? 2
              : s === "Kept"
                ? 1
                : 0;
    };
    function base(/** @type {App} */ K) {
      const X = data(K),
        N = (/** @type {string} */ t) => X.needs.findIndex(n => n.need === t),
        R = ranked(K),
        tm = N("Bid Manager"),
        hse = N("HSE Advisor");
      let k = 0;
      /** @type {Map<number, NeedMember[]>} */
      const M = new Map(
        K.P.map(p => {
          if (X.real)
            return [K.idx(p), []]; /* real mode: no invented membership, only the needs a recruiter added (below) */
          const i = K.idx(p),
            t = String(((p.positions || [])[0] || {}).title || "").toLowerCase(),
            r = R.indexOf(p);
          /** @type {NeedMember[]} */
          const m = [
            {
              n: 0,
              s: stage0(K, p),
              sc: p.score,
              at: r < 5 ? "Today " + O01CLOCK.todayAt(240) : "1 December",
              real: true
            }
          ];
          if (hse > -1 && /safety|hse|prevention/.test(t)) m.push({ n: hse, s: 2, sc: 86, at: "28 November" });
          else if (tm > -1 && /contract manager/.test(t) && k < 3) {
            m.push({ n: tm, s: k === 0 ? 1 : 0, sc: Math.min(94, (p.score ?? 0) + 9 - k * 4), at: "26 November" });
            k++;
          }
          return [i, m];
        })
      );
      /* SAVED: the people added to a need on People or here (X.needs[i].added, the source People reads). */
      /* lane need-people (A3): an added entry is read in each stored shape ({ id, s, sc, at } or a plain id); a person removed from the need by identity (n.gone, O01NEEDPPL.who) is not in it */
      const aid = (/** @type {string | number | Partial<NeedAdded> | null | undefined} */ a) =>
          a && typeof a === "object" ? a.id : a,
        outOf = (/** @type {Need} */ n, /** @type {Person} */ p) => {
          const W = O01NEEDPPL;
          return !!(W && p && Array.isArray(n.gone) && n.gone.includes(W.who(p) ?? ""));
        };
      X.needs.forEach(n =>
        (n.added || []).forEach(a => {
          const j =
              aid(a) == null
                ? -1
                : K.P.findIndex(p => p && (p.id === aid(a) || (O01NEEDPPL && O01NEEDPPL.who(p) === aid(a)))),
            m = M.get(j);
          if (a && typeof a !== "object") a = { id: a };
          if (m && !outOf(n, K.P[j]) && !m.some(x => x.n === n.i))
            m.push({
              n: n.i,
              s: (typeof a === "object" && a.s) || 0,
              sc: typeof a !== "object" || a.sc == null ? null : a.sc,
              at: (typeof a === "object" && a.at) || "Today",
              added: true,
              real: !!(X.real && X.open && n === X.open)
            });
        })
      );
      return M;
    }
    function needsOf(/** @type {App} */ K, /** @type {Person} */ p) {
      const X = data(K),
        i = K.idx(p),
        out = my().out[nkey(K, p)] || [];
      /* open-rule: HISTORY. Every need of the person, the open ones first, then the closed ones (x.cl: X.needClosed of data.js,
       the text the Needs page writes); the order inside each part is kept. */
      const L = (base(K).get(i) || [])
        .filter(x => X.needs[x.n] && !out.includes(x.n))
        .map(x => {
          /* No score while the assessment criteria of THAT need are not confirmed. */
          const need = X.needs[x.n],
            ok = !!X.critOK(need),
            cl = X.needClosed(need);
          if (!ok) return { ...x, need, cl, sc: null, ok, how: "nocrit" };
          const sc = x.real ? X.scoreOf(p, need) : x.sc;
          return { ...x, need, cl, sc, ok, how: x.real ? "real" : sc == null ? "none" : "sample" };
        });
      return L.filter(x => !x.cl).concat(L.filter(x => x.cl));
    }
    /* data(K) first: in real mode data.js empties the invented people of K.P when it starts */
    const person = (/** @type {App} */ K) => {
      data(K);
      const a = K.arg("p"),
        st = K.state();
      if (st === "missing") return null;
      const i = a == null || a === "" ? 0 : +a;
      return Number.isInteger(i) && K.P[i] ? K.P[i] : null;
    };

    /* ---------------- the top block ---------------- */
    const ini = (/** @type {App} */ K, /** @type {unknown} */ t) =>
      K.esc(((dec(t) || "?").trim()[0] || "?").toUpperCase());
    /** @param {number | string | null} [f] @param {number | string | null} [t] */
    const span = (f, t) => {
      const a = +(f || 0) || 0,
        now = t === "now",
        b = now ? YEAR : +(t || 0) || 0;
      if (!a && !b) return "";
      if (!a) return String(b);
      if (!b) return String(a);
      const n = b - a;
      return `${a} to ${now ? "today" : b} · ${n < 1 ? "under 1 year" : plural(n, "year")}`;
    };
    function head(/** @type {App} */ K, /** @type {Person} */ p) {
      const E = (/** @type {unknown} */ v) => K.esc(dec(v)),
        pos = (p.positions || [])[0] || {};
      /* person-download r1: the profile link says where it comes from (the copy's linkedinFrom: "crm" | "file" | null; no hint when absent) */
      const cp = (REAL(K) && p.bo && p.bo.id && B.copy[p.bo.id] && B.copy[p.bo.id].person) || null,
        li = (cp && cp.linkedin) || p.linkedin || null;
      const lf = cp && cp.linkedinFrom !== undefined ? cp.linkedinFrom : p.linkedinFrom,
        liTip = lf === "crm" ? "From CRM" : lf === "file" ? "From their CV" : "";
      return `<section class="card o01pn-head"><div class="o01pn-ban"></div>
      <div class="o01pn-id">${REAL(K) && p.bo && p.bo.id ? PH.circle(String(p.bo.id), (cp && cp.photo) || p.photo || null, 104, K.esc(p.initials || ini(K, p.name)), "av") : K.av(p, 104)}<div class="o01pn-who"><h1>${E(p.name)}${p.open_to_work ? K.pill("Open to work", "good") : ""}${data(K).canContact && !data(K).canContact(p) ? `<span class="pill t-bad o01pn-dnc">${K.ic("ban")}Do not contact</span>` : ""}</h1>${p.headline || !REAL(K) ? `<p>${E(p.headline)}</p>` : ""}
        <div class="o01pn-meta"><span>${K.ic("map-pin")}${E(p.location || (REAL(K) ? "Not stated" : ""))}</span>${p.years_total != null ? `<span>${K.ic("clock")}${p.years_total} years of experience</span>` : ""}${pos.company ? `<span>${K.ic("building-2")}${E(pos.company)}</span>` : ""}${li ? `<a class="o01pn-li o01pf-fxli" href="${E(li)}" target="_blank" rel="noopener"${liTip ? ` data-tip="${liTip}"` : ""}>${K.ic("linkedin")}${APPSERVICE.searchHead} profile${K.ic("arrow-up-right")}</a>` : ""}</div></div>
        <div class="o01pn-acts">${FX.head(K, p)}<button class="btn" data-crm-write="${p.bo && p.bo.id ? "note" : "candidate"}" data-crm-person="${K.idx(p)}">${K.ic(p.bo && p.bo.id ? "sticky-note" : "database")}${p.bo && p.bo.id ? "Note in the CRM" : "Add to the CRM"}</button><button class="btn pri" data-pn-add>${K.ic("plus")}Add to a need</button><a class="btn" data-go="o01-people">${K.ic("users")}All people</a></div></div></section>`;
    }

    /* ---------------- the main column ---------------- */
    const sec = (/** @type {string} */ t, /** @type {number} */ n, /** @type {string} */ body, extra = "", cls = "") =>
      `<section class="card o01pn-s ${cls}"><h3>${t}${n ? `<span class="cntb">${n}</span>` : ""}<span class="sp"></span>${extra}</h3>${body || `<p class="o01pn-none">${NS}</p>`}</section>`;
    /* the profile of a person of the copy: every job newest first (its text cut at four lines), the diplomas and the training, the CV files */
    function profileCopy(/** @type {App} */ K, /** @type {Person} */ p, /** @type {CrmCopy} */ a) {
      const q = a.person || {},
        id = String(p.bo?.id ?? ""),
        E = (/** @type {unknown} */ v) => K.esc(String(v)),
        jobs = PC.newest(q.positions),
        dip = PC.list(q.diplomas),
        tr = q.training && String(q.training).trim(),
        n = q.cvs;
      const fd = B.fade[id] ? "" : "o01pc-in";
      B.fade[id] = 1;
      const lg = (
          (q.languageLevels || []).length
            ? q.languageLevels || []
            : (q.languages || []).map(x => (typeof x === "string" ? { name: x } : x))
        ).filter(l => l && l.name),
        sk = (q.skills || p.skills || []).filter(Boolean);
      const exp = jobs
        .map(
          (x, i) =>
            `<div class="o01pn-g"><span class="tile t-soft">${ini(K, x.company || x.title)}</span>${PC.job(K, x, 4, id + ":j" + i)}</div>`
        )
        .join("");
      const edu =
        dip
          .map(
            d =>
              `<div class="o01pn-g o01pc-dg"><span class="tile t-soft">${K.ic("graduation-cap")}</span><div class="o01pc-job"><b>${E(d)}</b></div></div>`
          )
          .join("") + (tr ? `<div class="o01pc-tr"><small>Training</small>${PC.clip(K, tr, 4, id + ":tr")}</div>` : "");
      /* person-files r1: the Files block right under Experience (the files Moonshine keeps; CRM's own count of CV files as its quiet foot) */
      const fc = FL.count(id),
        files = `<section class="card o01pn-s o01pc-files ${fd}" data-fl-sec><h3>Files<span class="cntb" data-fl-n="${E(id)}" ${fc ? "" : "hidden"}>${fc || ""}</span></h3>${FL.block(id, 0, (n ?? 0) > 0 ? `<p class="o01fl-extra" data-pc-cvn>${K.ic("database")}<span>${plural(n ?? 0, "CV file")} in the CRM</span></p>` : "")}</section>`;
      return (
        FX.block(K, p) +
        sec("About", 0, q.summary ? PC.clip(K, q.summary, 6, id + ":ab") : "", "", fd) +
        sec("Experience", jobs.length, exp, "", fd) +
        CV.slot(id, "full") +
        (FL.block(id) ? files : "") +
        sec("Education", dip.length, edu, "", fd) +
        `<div class="o01pn-two">${sec("Skills", sk.length, sk.length ? `<div class="o01pn-sk">${sk.map(s => `<span class="chip">${E(typeof s === "string" ? s : s && s.name)}</span>`).join("")}</div>` : "")}${sec("Languages", lg.length, lg.length ? `<div class="o01pn-lg">${lg.map(l => `<div><b>${E(l.name)}</b><small>${E(LV[l.level || ""] || l.level || "")}</small></div>`).join("")}</div>` : "")}</div>`
      );
    }
    function profile(/** @type {App} */ K, /** @type {Person} */ p) {
      const E = (/** @type {unknown} */ v) => K.esc(dec(v)),
        bid = p.bo && p.bo.id;
      if (REAL(K) && bid) {
        if (B.copy[bid]) return profileCopy(K, p, B.copy[bid]);
        if (B.ask[bid] === "loading")
          return sec("Profile", 0, `<p class="o01pn-none">${K.ic("loader")}Reading the CRM copy</p>`);
        if (B.raw[bid] && B.raw[bid].off) return sec("Profile", 0, offLine(K, B.raw[bid].off));
      }
      const exp = (p.positions || [])
        .map(
          x =>
            `<div class="o01pn-g"><span class="tile t-soft"${O01ICON ? O01ICON.box(x.website) : ""}>${ini(K, x.company)}${O01ICON ? O01ICON.img(x.website) : ""}</span><div class="o01pn-gb"><b>${E(x.title)}</b><small class="o01pn-co">${E(x.company || "")}${x.industry ? ` · ${E(x.industry)}` : ""}</small><small>${[span(x.from, x.to), x.location].filter(Boolean).map(E).join(" · ")}</small>${x.description ? `<p>${E(x.description)}</p>` : ""}</div></div>`
        )
        .join("");
      const edu = (p.education || [])
        .map(
          x =>
            `<div class="o01pn-g"><span class="tile t-soft">${K.ic("graduation-cap")}</span><div class="o01pn-gb">${x.school || !REAL(K) ? `<b>${E(x.school || "")}</b>${x.degree || x.field ? `<small class="o01pn-co">${[x.degree, x.field].filter(Boolean).map(E).join(", ")}</small>` : ""}` : `<b>${[x.degree, x.field].filter(Boolean).map(E).join(", ") || NS}</b>`}<small>${E(x.from && x.to ? `${x.from} to ${x.to}` : String(x.from || x.to || ""))}</small></div></div>`
        )
        .join("");
      const /** @type {(string | { name?: string })[]} */ sk = p.skills || [],
        lg = p.languages || [];
      return (
        FX.block(K, p) +
        sec("About", 0, p.summary ? `<p class="o01pn-tx">${E(p.summary)}</p>` : "") +
        sec("Experience", (p.positions || []).length, exp) +
        sec("Education", (p.education || []).length, edu) +
        `<div class="o01pn-two">${sec("Skills", sk.length, sk.length ? `<div class="o01pn-sk">${sk.map(s => `<span class="chip">${E(typeof s === "string" ? s : s && s.name)}</span>`).join("")}</div>` : "")}${sec("Languages", lg.length, lg.length ? `<div class="o01pn-lg">${lg.map(l => `<div><b>${E(l.name)}</b><small>${E(LV[l.level || ""] || l.level || "")}</small></div>`).join("")}</div>` : "")}</div>` +
        (p.xf ? foundPart(K, p) : "")
      );
    }
    /* need-found (W4): a person found by a search and kept in a need (data.js x.found): what the search gave of its contact, and, on this page only,
     the gender and the birth year when the search gave them (kept in the record, never on the person the rules, filters, sorts or the AI read). */
    function foundPart(/** @type {App} */ K, /** @type {Person} */ p) {
      const E = (/** @type {unknown} */ v) => K.esc(dec(v)),
        c = p.contact || {},
        /** @type {Partial<FoundRecord>} */
        rec = (data(K).foundOf && data(K).foundOf(p.id)) || {};
      const mails = [c.workEmail, ...(c.personalEmails || []), ...(c.emails || []).map(e => e && e.address)]
        .filter(Boolean)
        .filter((v, i, a) => a.indexOf(v) === i);
      const tels = [c.mobilePhone, ...(c.phones || [])].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i),
        links = (c.profiles || []).filter(x => x && x.url);
      const rows = [
        ...mails.map(
          m =>
            `<div class="o01pn-g"><span class="tile t-soft">${K.ic("mail")}</span><div class="o01pn-gb"><b>${E(m)}</b></div></div>`
        ),
        ...tels.map(
          t =>
            `<div class="o01pn-g"><span class="tile t-soft">${K.ic("phone")}</span><div class="o01pn-gb"><b>${E(t)}</b></div></div>`
        ),
        ...links.map(
          x =>
            `<div class="o01pn-g"><span class="tile t-soft">${K.ic("link")}</span><div class="o01pn-gb"><a href="${E(x.url)}" target="_blank" rel="noopener">${E(x.network || x.url)}</a></div></div>`
        ),
        ...(p.linkedin
          ? [
              `<div class="o01pn-g"><span class="tile t-soft">${K.ic("linkedin")}</span><div class="o01pn-gb"><a href="${E(p.linkedin)}" target="_blank" rel="noopener">${APPSERVICE.searchHead} profile</a></div></div>`
            ]
          : [])
      ];
      /* renidly-info (B6): a person found by renidly gets the Contact block of the search screen, with its "Get full info" (screen-searches-prof.js) */
      if (p.vendor === "renidly" && O01SRP && O01SRP.block) {
        const li = p.linkedin
          ? `<div class="o01pn-g"><span class="tile t-soft">${K.ic("linkedin")}</span><div class="o01pn-gb"><a href="${E(p.linkedin)}" target="_blank" rel="noopener">${APPSERVICE.searchHead} profile</a></div></div>`
          : "";
        rows.length = 0;
        rows.push(`<div class="o01rn-pn" data-pn-rn>${O01SRP.block(K, p)}</div>`, li);
      }
      const marks =
        !mails.length && !tels.length && (p.cm || p.ct) && p.vendor !== "renidly"
          ? `<p class="o01pn-tx">${[p.cm ? "An email" : "", p.ct ? "a phone number" : ""].filter(Boolean).join(" and ")} found by the search; open the search for the details.</p>`
          : "";
      const facts = [
        rec.gender
          ? `<span>${K.ic("user")}${E(String(rec.gender).charAt(0).toUpperCase() + String(rec.gender).slice(1))}</span>`
          : "",
        Number.isInteger(rec.birthYear) ? `<span>${K.ic("cake")}Born in ${rec.birthYear}</span>` : ""
      ]
        .filter(Boolean)
        .join("");
      return (
        sec("Contact", p.vendor === "renidly" ? 0 : rows.length, rows.join("") + marks) +
        (facts
          ? `<section class="card o01pn-s" data-pn-found-facts><h3>From the search<span class="sp"></span><small class="o01pn-none">${E(rec.search ? "Found by " + rec.search : "Found by a search")}</small></h3><div class="o01pn-meta">${facts}</div></section>`
          : "")
      );
    }
    /* The last line of the "CRM record" card, as on a client's page (screen-client.js syncLine, the About card): when the copy last read this person and
     "Sync now". The time: the copy's own last read of the person (detailSyncedAt) when its answer gives one, else the copy's last finished run
     (syncedAt of the person's answer, else of the copy's status); in sample mode the sample copy's time. No time known: no line. A person not in the
     CRM (found by a search only) has no line. "Sync now" starts the read the client's page starts (O01COPY.sync.start("manual")); while it runs the
     line says so and the link is off; in sample mode no call is made: the running state shows for a moment, then "just now". */
    /** @type {{ on: boolean, fail: boolean, at: number, t: ReturnType<typeof setTimeout> | null, st: CrmCopy | null, ask: boolean }} */
    const SY = { on: false, fail: false, at: 0, t: null, st: null, ask: false };
    const inCrm = (/** @type {App} */ K, /** @type {Person} */ p) =>
      !!p && (REAL(K) ? !!(p.bo && p.bo.id) : !(p.xf || p.pdl || p.src === "found"));
    const agoOf = (/** @type {string | null | undefined} */ iso) => {
      const t = iso ? Date.parse(iso) : NaN;
      if (!isFinite(t)) return "";
      const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
      return m < 2
        ? "just now"
        : m < 90
          ? `${m} min ago`
          : m < 2880
            ? `${Math.round(m / 60)} h ago`
            : `${Math.round(m / 1440)} days ago`;
    };
    function syncIso(/** @type {App} */ K, /** @type {Person} */ p) {
      if (SY.at) return new Date(SY.at).toISOString();
      const a = REAL(K) && p.bo && p.bo.id ? B.copy[p.bo.id] : null,
        C = O01COPY;
      if (a && (a.detailSyncedAt || a.syncedAt)) return a.detailSyncedAt || a.syncedAt;
      if (!SY.st && C && typeof C.peek === "function") {
        const k = C.peek("status");
        if (k && k.available !== false) SY.st = k;
      }
      if (!SY.st && !SY.ask && C && C.status) {
        SY.ask = true;
        Promise.resolve(C.status()).then(
          s => {
            SY.ask = false;
            if (s && s.available !== false) {
              SY.st = s;
              paintSync(K);
            }
          },
          () => {
            SY.ask = false;
          }
        );
      }
      return SY.st && SY.st.syncedAt ? SY.st.syncedAt : null;
    }
    const syncLine = (/** @type {App} */ K, /** @type {Person} */ p) => {
      if (!inCrm(K, p)) return "";
      const iso = syncIso(K, p),
        when = iso ? agoOf(iso) : "";
      if (!when && !SY.on && !SY.fail) return `<div class="o01pn-sync" data-pn-syncline hidden></div>`;
      return `<div class="o01pn-sync" data-pn-syncline>${K.ic(SY.on ? "loader" : "refresh-cw")}<span>${SY.on ? "Syncing with the CRM" : SY.fail ? "The sync did not start" : `Synced with the CRM ${K.esc(when)}`}</span><span class="sp"></span>${SY.on ? "" : `<button class="o01pn-syncnow" data-pn-syncnow>${SY.fail ? "Try again" : "Sync now"}</button>`}</div>`;
    };
    const syncHere = () => !!document.querySelector("#view .scr.v-o01-person");
    const paintSync = (/** @type {App} */ K) => {
      const el = document.querySelector("#view [data-pn-syncline]"),
        p = syncHere() && person(K);
      if (el && p) {
        el.outerHTML = syncLine(K, p);
        if (K.icons) K.icons();
      }
    };
    function syncDone(/** @type {App} */ K, /** @type {boolean} */ ok) {
      clearTimeout(SY.t ?? undefined);
      SY.on = false;
      SY.fail = !ok;
      if (ok) SY.at = Date.now();
      if (!syncHere()) return;
      const C = O01COPY;
      if (ok && C && C.mode === "real") {
        SY.at = 0;
        SY.st = null;
        C.forget();
        const p = person(K),
          id = p && p.bo && p.bo.id;
        if (id && B.ask[id] !== "loading") {
          delete B.ask[id];
          readCrm(K, p);
        }
        again(K);
      } else paintSync(K);
    }
    function syncPoll(/** @type {App} */ K, /** @type {number} */ n) {
      SY.t = setTimeout(() => {
        const C = O01COPY;
        if (!syncHere()) {
          SY.on = false;
          return;
        }
        C.forget();
        Promise.resolve(C.status())
          .then(st => {
            if (st && st.run && n < 150) syncPoll(K, n + 1);
            else syncDone(K, true);
          })
          .catch(() => syncDone(K, false));
      }, 4000);
    }
    function syncNow(/** @type {App} */ K) {
      const C = O01COPY;
      if (!C || !C.sync || SY.on) return;
      SY.on = true;
      SY.fail = false;
      paintSync(K);
      if (C.mode !== "real") {
        SY.t = setTimeout(() => syncDone(K, true), 1400);
        return;
      }
      Promise.resolve(C.sync.start("manual"))
        .then(r => {
          if (r && r.available === false) return syncDone(K, false);
          syncPoll(K, 0);
        })
        .catch(() => syncDone(K, false));
    }
    function recordReal(/** @type {App} */ K, /** @type {Person} */ p) {
      if (!p.bo || !p.bo.id)
        return sec("CRM record", 0, `<p class="o01pn-none">Not in the CRM. This person was found outside the CRM.</p>`);
      const b = p.bo,
        raw = B.raw[String(b.id)] || {},
        st = B.ask[String(b.id)],
        E = (/** @type {unknown} */ v) => K.esc(dec(v)),
        ns = (/** @type {unknown} */ v) => (v == null || v === "" ? "Not stated" : v),
        wait = st === "loading" ? "Reading the CRM" : null;
      const f = [
        ["Record", String(b.id).split(":").pop()],
        ["State in the CRM", b.state && b.state.label],
        ["Title", p.headline || ((p.positions || [])[0] || {}).title],
        ["Place", p.location],
        ["Availability", b.availability],
        ["Owner", b.owner && b.owner.name],
        ["In CRM since", bday(b.since)],
        ["Needs in the CRM", raw.inNeeds != null ? String(raw.inNeeds) : wait],
        ["Email", raw.email || wait],
        ["Phone", raw.phone || wait]
      ];
      return sec(
        "CRM record",
        0,
        `${raw.off ? offLine(K, raw.off) : ""}<div class="o01pn-rec">${f.map(([l, v]) => `<div><small>${l}</small><b class="e">${E(ns(v))}</b></div>`).join("")}</div>${syncLine(K, p)}`
      );
    }
    function record(/** @type {App} */ K, /** @type {Person} */ p) {
      if (REAL(K)) return recordReal(K, p);
      const i = K.idx(p),
        pos = (p.positions || [])[0] || {},
        E = (/** @type {string} */ v) => K.esc(dec(v));
      const f = [
        ["Record", "BND-" + (40210 + i * 137)],
        ["Status in the CRM", "Candidate"],
        ["Current title", pos.title || "Not stated"],
        ["Company", pos.company || "Not stated"],
        ["Place", K.city(p) || p.location || "Not stated"],
        ["Availability", "From 2 January"],
        ["Daily rate wished", "650 to 720 EUR"]
      ];
      return sec(
        "CRM record",
        0,
        `<div class="o01pn-rec">${f.map(([l, v]) => `<div><small>${l}</small><b class="e">${E(v)}</b></div>`).join("")}</div>
      <div class="o01pn-lab"><b>Documents</b></div><div class="o01pn-sk"><span class="chip">${K.ic("file-text")}CV from ${APPSERVICE.search}, generated</span><span class="chip">${K.ic("file-text")}Call notes, 2 December</span></div>${syncLine(K, p)}`,
        `${SMP}<button class="btn sm" data-act="soon" data-tip="Not connected here: the record shows sample values">${K.ic("external-link")}Open in the CRM</button>`
      );
    }
    /* Messages: SAMPLE, made from the status in each need (the product has no message store per person yet). Newest first. */
    function msgs(/** @type {App} */ K, /** @type {Person} */ p, /** @type {NeedRow[]} */ L) {
      const f = K.esc(K.first(p)),
        /** @type {[string, string, string, string, number, string][]} */
        out = [];
      L.forEach(x => {
        const nd = x.need.need;
        if (x.real) {
          if (x.s >= 4)
            out.push([
              "phone",
              "me",
              `Call of 12 minutes before the interview. Available from January, notice of one month.`,
              "3 December, 11:05",
              6,
              nd
            ]);
          if (x.s >= 3)
            out.push([
              "linkedin",
              "them",
              `Hello, thank you for reaching out. I am open to hear more. Can we speak Thursday after 17:00?`,
              "3 December, 18:04",
              5,
              nd
            ]);
          if (x.s >= 2)
            out.push(
              [
                "linkedin",
                "me",
                `Thanks for connecting, ${f}. A client team needs a ${nd} from January. Open to 15 minutes this week?`,
                "3 December, 09:12",
                4,
                nd
              ],
              [
                "linkedin",
                "me",
                `Invitation with a note: I work with infrastructure owners on contract roles. Glad to connect.`,
                "2 December, 09:30",
                2,
                nd
              ]
            );
        } else
          out.push([
            "mail",
            "me",
            `Hello ${f}, a client prepares a ${nd} role for next quarter. Would it interest you?`,
            "2 December, 14:30",
            3,
            nd
          ]);
      });
      return out.sort((a, b) => b[4] - a[4]);
    }
    /** @returns {{ none?: boolean, wait?: boolean, off?: string, lines?: CrmEvent[] }} */
    const histOf = (/** @type {App} */ K, /** @type {Person} */ p) => {
      const id = p.bo && p.bo.id;
      if (!id) return { none: true };
      const h = B.hist[id];
      if (!h) return { wait: true };
      if (!Array.isArray(h)) return { off: h.off };
      return { lines: [...h].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))) };
    };
    const tl = (/** @type {CrmEvent} */ x) => (x.type && x.type.label) || "Action";
    function convReal(/** @type {App} */ K, /** @type {Person} */ p) {
      const H = histOf(K, p),
        ch = my().ch,
        labs = H.lines ? [...new Set(H.lines.map(tl))] : [];
      if (H.none)
        return sec(
          "Conversations",
          0,
          `<p class="o01pn-none">Not in the CRM: no history yet. What ${K.esc(APPBRAND.name)} records shows here.</p>`
        );
      if (H.wait) return sec("Conversations", 0, `<p class="o01pn-none">Reading the history in the CRM</p>`);
      if (H.off) return sec("Conversations", 0, offLine(K, H.off));
      const cur = labs.includes(ch) ? ch : "all",
        lines = H.lines || [],
        M = cur === "all" ? lines : lines.filter(x => tl(x) === cur);
      const bar = lines.length
        ? `<div class="o01seg o01pn-chf"><button class="${cur === "all" ? "on" : ""}" data-pn-ch="all">${K.ic("filter")}All<span class="num">${lines.length}</span></button>${labs.map(l => `<button class="${cur === l ? "on" : ""}" data-pn-ch="${K.esc(l)}">${K.esc(l)}<span class="num">${lines.filter(x => tl(x) === l).length}</span></button>`).join("")}</div>`
        : "";
      const body = M.length
        ? `<div class="o01pn-conv">${M.map(x => `<div class="o01pn-msg"><div class="o01pn-mh"><span class="o01pn-ch">${K.ic("history")}${K.esc(tl(x))}</span><span class="o01pn-nd">${K.ic("database")}<span>from the CRM</span></span><span class="sp"></span><time>${K.esc(bday(x.date) || "Not stated")}</time></div>${x.text ? `<p class="o01pc-hx">${K.esc(x.text)}</p>` : ""}</div>`).join("")}</div>`
        : `<p class="o01pn-none">No history in the CRM for this person</p>`;
      return sec("Conversations", lines.length, bar + body);
    }
    function conv(/** @type {App} */ K, /** @type {Person} */ p, /** @type {NeedRow[]} */ L) {
      if (REAL(K)) return convReal(K, p);
      const all = msgs(K, p, L),
        ch = my().ch,
        M = ch === "all" ? all : all.filter(m => m[0] === ch),
        cnt = (/** @type {string} */ id) => (id === "all" ? all.length : all.filter(m => m[0] === id).length);
      /** @type {{ [channel: string]: string }} */
      const NAME = { linkedin: APPSERVICE.networkHead, mail: "Email", phone: "Phone call" };
      const bar = `<div class="o01seg o01pn-chf">${CH.map(([id, l, i]) => `<button class="${ch === id ? "on" : ""}" data-pn-ch="${id}">${K.ic(i)}${l}<span class="num">${cnt(id)}</span></button>`).join("")}</div>`;
      const body = M.length
        ? `<div class="o01pn-conv">${M.map(([c, who, tx, d, , nd]) => `<div class="o01pn-msg pn-${who}"><div class="o01pn-mh"><span class="o01pn-ch">${K.ic(c)}${NAME[c]}</span><span class="o01pn-nd">${K.ic("briefcase")}<span>${K.esc(nd)}</span></span><span class="sp"></span><time>${d}</time></div><p>${tx}</p><small>${who === "them" ? `${K.ic("reply")}From ${K.esc(K.first(p))}` : c === "phone" ? `${K.ic("phone")}Logged by you` : `${K.ic("check-check")}Sent by you`}</small></div>`).join("")}</div>`
        : `<p class="o01pn-none">${all.length ? "No message on this channel" : "No message with this person yet"}</p>`;
      return sec("Conversations", all.length, bar + body, SMP);
    }
    const NOTES0 = [
      ["IK", "Ines K.", "Ask the notice period in writing before we present.", "2 December, 11:20"],
      ["TR", "Tomas R.", "Check for a conflict with the client's main contractor.", "1 December, 16:40"]
    ];
    function notes(/** @type {App} */ K, /** @type {Person} */ p) {
      const mine = my().notes[nkey(K, p)] || [];
      const all = [...mine.map(n => ["YO", "You", n.t, n.at, true]), ...(REAL(K) ? [] : NOTES0)];
      return sec(
        "Notes",
        all.length,
        `<div class="o01pn-cmp"><textarea data-pn-note rows="2" placeholder="Write a note for the team"></textarea><div class="o01pn-cmf"><small class="muted">${K.ic("users-round")}Seen by your team</small><span class="sp"></span><button class="btn sm pri" data-pn-addnote>${K.ic("plus")}Add the note</button></div></div>
      ${all.length ? "" : `<p class="o01pn-none">No note yet. Write the first one above.</p>`}<div class="o01pn-notes">${all.map(([i, w, t, d, nw]) => `<div class="o01pn-note"><span class="av" style="--s:26px">${i}</span><div><div class="o01pn-nh"><b>${K.esc(w)}</b><time>${K.esc(d)}</time>${nw ? "" : SMP}</div><p>${K.esc(t)}</p></div></div>`).join("")}</div>`
      );
    }
    function activity(/** @type {App} */ K, /** @type {Person} */ p, /** @type {NeedRow[]} */ L) {
      const mine = my().notes[nkey(K, p)] || [],
        H = REAL(K) ? histOf(K, p) : {};
      const ev = [
        ...mine.map(n => ["sticky-note", "mute", "Note added", "By you", n.at]),
        ...L.flatMap(x => [
          [SIC[x.s], STONE[x.s], `${STEPS[x.s]} in ${x.need.need}`, x.need.client, x.at || "Today"],
          ...(x.real && x.ok && x.sc != null
            ? [["calculator", "mute", `Score: ${x.sc}`, x.need.need, x.at || "Today"]]
            : [])
        ]),
        ...(H.lines || []).map(x => [
          "database",
          "mute",
          (x.type && x.type.label) || "Action",
          "from the CRM",
          bday(x.date) || "Not stated"
        ])
      ];
      return sec(
        "Activity across needs",
        ev.length,
        (H.off ? offLine(K, H.off) : "") +
          (ev.length
            ? `<ol class="o01pn-tl">${ev.map(([i, t, a, s, d]) => `<li><span class="o01pn-dot t-${t}">${K.ic(i)}</span><div><b>${K.esc(a)}</b><small>${K.esc(s)}</small></div><time>${K.esc(d)}</time></li>`).join("")}</ol>`
            : `<p class="o01pn-none">${REAL(K) ? "No activity yet" : "No activity in a need yet"}</p>`),
        REAL(K) ? "" : SMP
      );
    }
    function mainCol(/** @type {App} */ K, /** @type {Person} */ p, /** @type {NeedRow[]} */ L) {
      const R0 = REAL(K),
        H = R0 ? histOf(K, p) : null,
        nn = (my().notes[nkey(K, p)] || []).length + (R0 ? 0 : NOTES0.length),
        nm = R0 ? (H?.lines || []).length : msgs(K, p, L).length;
      /* on a phone the Profile tab is the one column of the page: the CRM record first, the needs (the side column), the profile, the history last */
      const body =
        S.tab === "record"
          ? record(K, p)
          : S.tab === "conv"
            ? conv(K, p, L)
            : S.tab === "notes"
              ? notes(K, p)
              : S.tab === "activity"
                ? activity(K, p, L)
                : PHONE()
                  ? `<div class="o01pn-ph1">${record(K, p)}</div>${profile(K, p)}<div class="o01pn-ph9">${activity(K, p, L)}</div>`
                  : profile(K, p);
      return `<div class="o01pn-main"><div class="tabs o01pn-tabs">${TABS.map(([id, l, i]) => `<button class="tab ${S.tab === id ? "on" : ""}" data-pn-tab="${id}">${K.ic(i)}${l}${id === "conv" && nm ? `<span class="cnt">${nm}</span>` : id === "notes" && nn ? `<span class="cnt">${nn}</span>` : ""}</button>`).join("")}</div>${body}</div>`;
    }

    /* ---------------- the side column: scores by need ---------------- */
    function detail(/** @type {App} */ K, /** @type {Person} */ p, /** @type {NeedRow} */ x) {
      const X = data(K),
        M = X.model;
      if (!x.ok) return `<div class="o01pn-cb"><div class="o01pn-cl">${X.critLine(x.need)}</div></div>`;
      if (!x.real)
        return `<div class="o01pn-cb"><p class="o01pn-none o01pn-pad">The criteria of this need are not in ${K.esc(APPBRAND.name)} yet: its score is a sample.</p></div>`;
      const wd = (
        /** @type {{ ev?: string, status: import("../../../src/screen-types.ts").EvaluationStatus, pending?: boolean }} */ r
      ) => `<small class="o01pn-hw" data-tip="${K.esc(r.ev)}">${saidOf(r)}</small>`;
      const must = M.musts
        .map(c => {
          const r = M.read(p, c),
            nj = !!r.pending,
            y = r.status !== "not_met";
          return `<div class="o01pn-row"><span class="o01pn-rn"><span class="e">${K.esc(c.name)}</span>${wd(r)}</span><span></span><span></span>${nj ? `<span class="pill t-mute">${K.ic("circle-help")}Open</span>` : `<span class="pill t-${y ? "good" : "bad"}">${K.ic(y ? "check" : "x")}${y ? "Yes" : "No"}</span>`}</div>`;
        })
        .join("");
      const tw = M.scored.reduce((a, c) => a + M.S.w[c.id], 0) || 1,
        pts = M.scored.map(c => M.pts(p, c));
      const sc = M.scored
        .map((c, j) => {
          const r = M.read(p, c),
            nj = !!r.pending;
          return `<div class="o01pn-row"><span class="o01pn-rn"><span class="e">${K.esc(c.name)}</span>${wd(r)}</span><span class="num o01pn-v">${nj ? "–" : r.v}<small>/10</small></span><span class="num o01pn-w">${M.S.w[c.id]}%</span><b class="num o01pn-p">+${pts[j].toFixed(1)}</b></div>`;
        })
        .join("");
      const sum = pts.reduce((a, v) => a + v, 0);
      return `<div class="o01pn-cb"><div class="o01pn-lab"><b>Must-haves</b><span class="sp"></span><small class="muted">Out only on a No</small></div>${must}
      <div class="o01pn-lab"><b>Scored criteria</b><span class="sp"></span><small class="muted">result · weight · points</small></div>${sc}
      <div class="o01pn-sum"><span>Sum of the points</span><span class="sp"></span><span class="num">${pts.map(v => v.toFixed(1)).join(" + ")}${tw === 100 ? "" : ` × 100 ÷ ${tw}`} = </span><b class="num">${x.sc}</b></div>
      <div class="o01pn-how"><button class="o01pn-hl" data-pn-how data-tip="Each result out of 10 times its weight, divided by 10; the points are added into the score of 100.">${K.ic("calculator")}How this is computed</button></div></div>`;
    }
    function card(/** @type {App} */ K, /** @type {Person} */ p, /** @type {NeedRow} */ x, /** @type {number} */ j) {
      const on = S.open === j,
        X = data(K);
      const scH = !x.ok
        ? `${X.noScore(46)}<small class="muted">Criteria not confirmed</small>`
        : x.sc == null
          ? `<span class="o01pn-ns">–</span><small>Not scored yet</small>`
          : `<span class="ring" style="--s:46px;--v:${x.sc}"><b>${x.sc}</b></span><small>${x.real ? "read by the AI" : "sample"}</small>`;
      return `<div class="card o01pn-card ${on ? "on" : ""}"><button class="o01pn-ch2" data-pn-card="${j}" aria-expanded="${on}">${O01LOGO(K, x.need, "sm")}<span class="o01pn-nt"><b>${K.esc(x.need.need)}</b><small class="e">${K.esc(x.need.client)}</small>${x.cl ? `<span class="pill t-${x.cl.tone === "ink" ? "ink" : "mute"}" data-pn-closed>${K.esc(x.cl.text)}</span>` : `<span class="pill t-${STONE[x.s]}">${K.ic(SIC[x.s])}${STEPS[x.s]}</span>`}</span><span class="o01pn-sc">${scH}</span>${K.ic(on ? "chevron-up" : "chevron-down", "o01pn-chev")}</button>${on ? detail(K, p, x) : ""}</div>`;
    }
    /* open-rule: the count beside "Scores by need" is a present fact (the open needs); the cards keep a closed need after the open ones */
    const side = (
      /** @type {App} */ K,
      /** @type {Person} */ p,
      /** @type {NeedRow[]} */ L,
      /** @type {boolean} */ forced
    ) => {
      const on = L.filter(x => !x.cl).length;
      return `<aside class="o01pn-side"><div class="o01pn-sh"><b>Scores by need</b><span class="cntb">${on}</span></div>
    ${L.length ? L.map((x, j) => card(K, p, x, j)).join("") : `<div class="o01pn-empty">${K.ic("briefcase")}<span>Not in a need yet</span>${forced ? SMP : ""}</div>`}
    <button class="btn ${on ? "" : "pri"} o01pn-addb" data-pn-add>${K.ic("plus")}Add to a need</button></aside>`;
    };

    function sheet(/** @type {App} */ K, /** @type {Person} */ p, /** @type {NeedRow[]} */ L) {
      if (!S.sheet) return "";
      const X = data(K),
        have = new Set(L.map(x => x.n)),
        free = X.openNeeds()
          .map(o => o.n)
          .filter(n => !have.has(n.i)); /* PICKER: open needs only (open-rule) */
      if (S.to < 0 || have.has(S.to)) S.to = free.length ? free[0].i : -1;
      const to = X.needs[S.to];
      return `<div class="o01ov" data-pn-ov><div class="o01sheet o01pn-sheet"><header><span class="tile sm t-ink">${K.ic("briefcase")}</span><h2>Add ${K.esc(K.first(p))} to a need</h2><span class="sp"></span><button class="btn icon sm" data-pn-shut aria-label="Close">${K.ic("x")}</button></header>
      <div class="o01pn-sb">${free.length ? free.map(n => `<button class="o01pn-pick ${S.to === n.i ? "on" : ""}" data-pn-to="${n.i}">${O01LOGO(K, n, "sm")}<span class="o01pn-nt"><b class="e">${K.esc(n.need)}</b><small class="e">${K.esc(n.client)}</small></span>${S.to === n.i ? K.ic("circle-check") : ""}</button>`).join("") : `<p class="o01pn-none">Already in every need</p>`}
        <div class="o01pn-sto"><span class="muted">Status in the need</span><div class="o01seg">${[0, 1].map(j => `<button class="${S.st === j ? "on" : ""}" data-pn-st="${j}">${K.ic(SIC[j])}${STEPS[j]}</button>`).join("")}</div></div></div>
      <footer><span class="muted">${K.ic("info")}Keeps the other needs</span><span class="sp"></span><button class="btn" data-pn-shut>Cancel</button><button class="btn pri" data-pn-ok ${to ? "" : "disabled"}>${K.ic("plus")}Add${to ? " to " + K.esc(to.need) : ""}</button></footer></div></div>`;
    }
    const again = (/** @type {App} */ K) => {
      const r = document.querySelector("#view .scr"),
        sd = r && r.querySelector(".o01pn-side");
      S.top = r ? r.scrollTop : 0;
      S.stop = sd ? sd.scrollTop : 0;
      S.keep = true;
      K.redraw();
    };

    /* the hints of this page are the kit's: one layer on the body (_kit/tip.js), kept whole inside the window and above every box */

    reg("o01-person", {
      title: "Person",
      icon: "user",
      nav: "o01-people",
      states: [
        ["loaded", "Two needs, cards folded"],
        ["open", "One need's score unfolded"],
        ["conversations", "Conversations"],
        ["none", "A person in no need"],
        ["missing", "A person not found"]
      ],
      crumbs: (/** @type {App} */ K) => {
        const p = person(K);
        return `<a data-go="o01-people">People</a>${K.ic("chevron-right")}<b>${p ? K.esc(p.short || K.first(p)) : "Not found"}</b>`;
      },
      /* on a phone the head's actions are the top bar's: "Add to a need" its main action, the others in its "more actions" sheet; each clicks the head's own button */
      acts: (/** @type {App} */ K) => {
        const p = PHONE() && person(K);
        if (!p)
          return `<button class="btn" data-go="o01-people">${K.ic("arrow-left")}<span class="lbl">People</span></button>`;
        const crm = p.bo && p.bo.id,
          fx = /data-pfx-get/.test(FX.head(K, p));
        return `<button class="btn pri" data-pn-px="[data-pn-add]">${K.ic("plus")}<span class="lbl">Add to a need</span></button>${fx ? `<button class="btn" data-pn-px="[data-pfx-get]">${K.ic("linkedin")}<span class="lbl">Get full info</span></button>` : ""}<button class="btn" data-pn-px="[data-crm-write]">${K.ic(crm ? "sticky-note" : "database")}<span class="lbl">${crm ? "Note in the CRM" : "Add to the CRM"}</span></button><button class="btn" data-go="o01-people">${K.ic("users")}<span class="lbl">All people</span></button>`;
      },
      html(/** @type {App} */ K, st0) {
        const st = st0 || "loaded",
          p = person(K);
        NS = REAL(K) ? "Not stated" : "Not on this profile";
        if (!p && REAL(K) && !K.P.length)
          return `<div class="o01 o01pn-page"><section class="card o01pn-missing">${K.ic("users")}<b>No person in ${K.esc(APPBRAND.name)} yet</b><small>People come from a search or from the CRM.</small><button class="btn pri" data-go="o01-people">${K.ic("users")}Go to People</button></section></div>`;
        if (!p)
          return `<div class="o01 o01pn-page"><section class="card o01pn-missing">${K.ic("user-x")}<b>Person not found</b><small>No person sits at this place in People. The link may be old.</small><button class="btn pri" data-go="o01-people">${K.ic("arrow-left")}Back to People</button></section></div>`;
        readCrm(K, p);
        const key = st + ":" + K.idx(p);
        if (key !== S.last) {
          S.last = key;
          S.tab = st === "conversations" ? "conv" : "profile";
          S.open = st === "open" ? 0 : -1;
          S.sheet = false;
          S.top = 0;
          S.keep = false;
        }
        /* the state "none" shows the page of a person in no need; for a person who is in needs it carries the "sample" mark */
        const all = needsOf(K, p),
          L = st === "none" ? [] : all;
        return `<div class="o01 o01pn-page">${head(K, p)}<div class="o01pn-grid">${mainCol(K, p, L)}${side(K, p, L, st === "none" && all.length > 0)}</div>${sheet(K, p, L)}</div>`;
      },
      mount(root, /** @type {App} */ K) {
        PC.mount(root);
        PH.scan(root);
        CV.mount(root);
        if (S.keep) {
          root.scrollTop = S.top;
          const sd = root.querySelector(".o01pn-side");
          if (sd) sd.scrollTop = S.stop || 0;
          S.keep = false;
        }
        {
          const bid = (person(K) || {}).bo;
          if (bid?.id) CV.focus(String(bid.id));
        } /* person-cv r1: "Open the full CV" lands with the block in view (after the kept scroll is put back) */
        if (S.sheet) {
          const o = root.querySelector(".o01ov");
          if (o instanceof HTMLElement) o.style.top = root.scrollTop + "px";
        }
        root.addEventListener("click", e => {
          if (!(e.target instanceof Element)) return;
          if (e.target.closest("a[href]")) return;
          /** @type {HTMLElement | null} */
          const t = e.target.closest(
            "[data-pn-syncnow],[data-pn-retry],[data-pn-add],[data-pn-tab],[data-pn-card],[data-pn-ch],[data-pn-addnote],[data-pn-to],[data-pn-st],[data-pn-ok],[data-pn-shut],[data-pn-ov]"
          );
          if (!t) return;
          const d = t.dataset,
            p = person(K);
          if (!p) return;
          const i = K.idx(p),
            X = data(K),
            D = my();
          e.stopPropagation();
          if (t.hasAttribute("data-pn-syncnow")) {
            syncNow(K);
            return;
          }
          if (t.hasAttribute("data-pn-retry")) {
            const id = p.bo && p.bo.id;
            if (id && B.ask[id] !== "loading") {
              delete B.ask[id];
              delete B.hist[id];
              delete B.raw[id];
              readCrm(K, p);
              again(K);
            }
            return;
          }
          if (t.hasAttribute("data-pn-ov")) {
            if (e.target === t) {
              S.sheet = false;
              again(K);
            }
            return;
          }
          if (t.hasAttribute("data-pn-shut")) {
            S.sheet = false;
            again(K);
            return;
          }
          if (t.hasAttribute("data-pn-add")) {
            S.sheet = true;
            S.to = -1;
            S.st = 1;
            again(K);
            return;
          }
          if (t.hasAttribute("data-pn-to")) {
            S.to = Number(d.pnTo);
            again(K);
            return;
          }
          if (t.hasAttribute("data-pn-st")) {
            S.st = Number(d.pnSt);
            again(K);
            return;
          }
          if (d.pnTab) {
            S.tab = d.pnTab;
            again(K);
            return;
          }
          if (d.pnCard != null) {
            const j = +d.pnCard;
            S.open = S.open === j ? -1 : j;
            again(K);
            return;
          }
          if (d.pnCh) {
            D.ch = d.pnCh;
            save();
            again(K);
            return;
          }
          if (t.hasAttribute("data-pn-addnote")) {
            const /** @type {HTMLTextAreaElement | null} */ ta = root.querySelector("[data-pn-note]"),
              v = ta ? ta.value.trim() : "";
            if (!v) {
              if (ta) ta.focus();
              return;
            }
            const at =
              new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" }) +
              ", " +
              new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
            const nk = nkey(K, p);
            (D.notes[nk] = D.notes[nk] || []).unshift({ t: v.slice(0, 2000), at });
            save();
            K.toast("Note added for the team");
            again(K);
            return;
          }
          if (
            t.hasAttribute("data-pn-ok") &&
            !S.rsOk &&
            O01REASON &&
            X.needs[S.to] &&
            !needsOf(K, p).some(x => x.n === X.needs[S.to].i) &&
            O01REASON.noYes(X.needs[S.to], [p]).length
          ) {
            /* reason-b (R3): the need is named: "Why Selected?" first ("1 person, into the need <name>"); Save stores the reason, then this same add runs (one add function); Cancel adds nobody */
            const RS = O01REASON,
              n = X.needs[S.to];
            RS.ask(K, X, n, [p], "yes", { sub: `1 person, into the need ${n.need}` }).then(
              (/** @type {AskResult} */ res) => {
                if (!res || !Array.isArray(res)) return again(K);
                res.forEach(r => RS.save(n, r.person, "yes", r.reason));
                S.rsOk = true;
                try {
                  const b = root.querySelector("[data-pn-ok]") || document.querySelector("[data-pn-ok]");
                  if (b instanceof HTMLElement) b.click();
                } finally {
                  S.rsOk = false;
                }
              }
            );
            return;
          }
          if (t.hasAttribute("data-pn-ok")) {
            const n = X.needs[S.to];
            if (!n) return;
            const ok0 = nkey(K, p),
              out = D.out[ok0] || [];
            if (out.includes(n.i)) D.out[ok0] = out.filter(x => x !== n.i);
            if (REAL(K) && O01NEEDADD) O01NEEDADD(n, [p], { s: S.st, search: null });
            else if (!needsOf(K, p).some(x => x.n === n.i)) {
              const at = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" });
              (n.added = n.added || []).push({ id: p.id, s: S.st, sc: null, at });
              X.save("needs");
            }
            save();
            S.sheet = false;
            K.toast(`${K.first(p)} added to ${n.need}`);
            again(K);
            return;
          }
        });
      },
      esc(/** @type {App} */ K) {
        if (FL.esc()) return true;
        if (S.sheet) {
          S.sheet = false;
          again(K);
          return true;
        }
        if (S.open >= 0) {
          S.open = -1;
          again(K);
          return true;
        }
        K.go("o01-people");
        return true;
      }
    });
  })();
}
