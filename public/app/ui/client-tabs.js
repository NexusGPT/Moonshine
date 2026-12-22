/* They plug into O01CLIENT (screen-client.js). consistent with the rest of UI"; "the flow is not as good as our funnel. You need to do better and consistent with the rest".
   A tab is built once per drawing of the page; a chip, a page of lines or a fold redraws only the part of the tab it changes, from the answer already in the page (no network call).
   The only calls: "Load older" (Activity) and "Show more" past the loaded proposals (Candidates), each on a click. New classes carry the prefix o01cl2t-. Listeners sit on the root of the tab. */
/** @import { BoNeed, ClientFound, Ctx, OkCtx, TabDef, Thread } from "./screen-client.js" */
/** @import { Reason, Snapshot } from "./reason.js" */
/** @import { Need } from "../../../src/screen-types.ts" */
/** @typedef {ClientFound["activity"]["rows"][number]} ActRow */
/** @typedef {ClientFound["proposals"]["rows"][number]} PropRow */
/** One line of the timeline of the Activity tab. */
/** @typedef {{ k: string, at: string | null | undefined, act: boolean, up: boolean, find: string, row: string, conv?: boolean }} Ev */
/** @typedef {{ af: string, cf: string, pf: string, pn: number, act: ActRow[], prop: PropRow[], q: string, cq: string, fo: Set<string> }} TabState */
/** @typedef {{ name: string, kind: string, text: string, at: string, reason: Reason, was: Snapshot }} ChoiceRow */
/** @typedef {{ [outcome: string]: number }} OutCount */
/** @typedef {{ html(c: OkCtx): string, mount(root: HTMLElement, c: OkCtx): void, count?(c: Ctx): number | null, split?: TabDef["split"] }} Tab */
import { APPBRAND } from "./words.js";
import { O01LOGO, O01NEEDSHUT } from "./data.js";
import { O01COPY } from "./copy.js";
import { O01FLOW } from "./flow.js";
import { O01REASON } from "./reason.js";
import { O01NEED } from "./screen-need.js";
import { O01PEOPLE } from "./screen-people.js";
import { O01CLIENT } from "./screen-client.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { near, oneOf, must, qsa } from "./dom.js";

/** @type {{ choices: ((c: OkCtx) => ChoiceRow[] | null) | null, html(t: string, c: OkCtx): string, mount(t: string, root: HTMLElement, c: OkCtx): void }} */
export let O01CLIENTTABS;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const CL = O01CLIENT;
    if (!CL) return;
    const P = CL.parts,
      K0 = () => APP,
      esc = (/** @type {unknown} */ s) => K0().esc(s == null ? "" : String(s)),
      ic = (/** @type {string} */ n) => K0().ic(n);
    const norm = (/** @type {unknown} */ s) =>
      String(s || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .trim();
    const num = (/** @type {number | string | null | undefined} */ v) => (Number(v) || 0).toLocaleString("en-US"),
      plural = /** @param {number | null | undefined} n @param {string} w @param {string} [ws] */ (n, w, ws) =>
        `${num(n)} ${n === 1 ? w : ws || w + "s"}`;
    const MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      MONL = [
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
      DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dayOf = (/** @type {unknown} */ v) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
      return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    };
    const today = () => {
      const t = new Date();
      return new Date(t.getFullYear(), t.getMonth(), t.getDate());
    };
    const daysTo = (/** @type {unknown} */ v) => {
      const d = dayOf(v);
      return d ? Math.round((d.getTime() - today().getTime()) / 864e5) : null;
    };
    const short = (/** @type {unknown} */ v) => {
      const d = dayOf(v);
      return d
        ? `${d.getDate()} ${MONS[d.getMonth()]}${d.getFullYear() === today().getFullYear() ? "" : " " + d.getFullYear()}`
        : "";
    };
    const long = (/** @type {unknown} */ v) => {
      const d = dayOf(v);
      return d ? `${DAYS[d.getDay()]} ${d.getDate()} ${MONS[d.getMonth()]}` : "";
    };
    const monthName = (/** @type {string} */ k) => {
      const m = /^(\d{4})-(\d{2})/.exec(k);
      return m ? `${MONL[+m[2] - 1]} ${m[1]}` : k;
    };
    O01CLIENTTABS = {
      choices: null,
      html: (t, c) => TAB[t].html(c),
      mount: (t, root, c) => TAB[t].mount(root, c)
    };
    const T = O01CLIENTTABS;
    /** @type {{ [id: string]: TabState }} */
    const ST = {},
      st = (/** @type {Ctx} */ c) => {
        const id = c.rec ? c.rec.client.id : "none";
        return (
          ST[id] ||
          (ST[id] = { af: "all", cf: "all", pf: "all", pn: 50, act: [], prop: [], q: "", cq: "", fo: new Set() })
        );
      };
    const redo = (
      /** @type {Element} */ root,
      /** @type {string} */ sel,
      /** @type {string} */ html,
      /** @type {Ctx} */ c
    ) => {
      const h = root.querySelector(sel);
      if (h) {
        h.innerHTML = html;
        c.K.icons();
      }
    };
    const chipsOf = (
      /** @type {{ id: string, label: string, n: number }[]} */ list,
      /** @type {string} */ on,
      /** @type {string} */ attr
    ) =>
      `<div ${attr}>${P.chips(
        list.filter((x, i) => !i || x.n > 0),
        on
      )}</div>`;

    /* ============================ Activity: the whole timeline of the client ============================ */
    const KIND = (/** @type {string} */ l) =>
      /note/i.test(l)
        ? "note"
        : /mail|call|answer|prospection|message/i.test(l)
          ? "message"
          : /qm|interview|meeting|follow/i.test(l)
            ? "meeting"
            : "other";
    /** @type {{ [k: string]: [string, string] }} */
    const AI = {
      note: ["sticky-note", ""],
      message: ["mail", "blue"],
      meeting: ["users", "blue"],
      other: ["list-checks", ""]
    };
    const acts = (/** @type {OkCtx} */ c) => {
      const seen = new Set(),
        /** @type {ActRow[]} */
        out = [];
      c.rec.activity.rows.concat(st(c).act).forEach(a => {
        if (!seen.has(a.id)) {
          seen.add(a.id);
          out.push(a);
        }
      });
      return out.sort((x, y) => Date.parse(y.at ?? "") - Date.parse(x.at ?? ""));
    };
    const typeOf = (/** @type {ActRow} */ a) => (a.type && a.type.label) || "Activity";
    const when = (/** @type {unknown} */ d) => {
      const n = daysTo(d);
      return `${long(d)} · ${n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`}`;
    };
    const strip = (/** @type {string} */ h) =>
      String(h)
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ");
    /* one line of the timeline: k = the kind (the chip), act = a CRM action (counted by "Load older") */
    const mk = /**
     * @param {string} k
     * @param {string} ico
     * @param {string} tone
     * @param {string} title
     * @param {string} sub
     * @param {string} right
     * @param {string | null | undefined} at
     * @param {{ act?: boolean, up?: boolean, due?: boolean, inb?: number }} [o]
     * @returns {Ev}
     */ (k, ico, tone, title, sub, right, at, o) => ({
      k,
      at,
      act: !!(o && o.act),
      up: !!(o && o.up),
      find: norm(strip(title + " " + sub)),
      row: P.row(
        P.ib(ico, tone),
        title,
        sub,
        right,
        `data-o01cl2t-line ${o && o.act ? "data-o01cl2t-act" : ""} ${o && o.due ? "data-o01cl2t-due" : ""} ${o && o.inb != null ? `data-o01cl2t-inb="${o.inb}" tabindex="0" role="link"` : ""} data-at="${esc(at || "")}" data-k="${k}"`
      )
    });
    function events(/** @type {OkCtx} */ c) {
      /** @type {Ev[]} */
      const ev = [],
        W = (/** @type {unknown} */ d) => `<span class="o01cl2-when">${short(d)}</span>`,
        now = Date.now(),
        rec = c.rec;
      acts(c).forEach(a => {
        const k = KIND(typeOf(a)),
          who = a.about && a.about.kind !== "company" && a.about.name ? ` · ${esc(a.about.name)}` : "",
          ico = /call/i.test(typeOf(a)) ? "phone" : AI[k][0];
        ev.push(
          mk(
            k,
            ico,
            AI[k][1],
            esc(typeOf(a)) + who,
            esc(`${a.by && a.by.name ? a.by.name + ": " : ""}${String(a.text || "")}`),
            W(a.at),
            a.at,
            { act: true, up: Date.parse(a.at ?? "") > now }
          )
        );
      });
      /** @type {Map<string, PropRow[]>} */
      const g = new Map();
      props(c).forEach(r => {
        const k = r.need.id + "|" + String(r.at).slice(0, 10);
        (g.get(k) || g.set(k, []).get(k))?.push(r);
      });
      g.forEach(rs => {
        const n = rs.length,
          r0 = rs[0],
          names = rs.map(r => r.person.name),
          chips =
            names
              .slice(0, 6)
              .map(x => `<span class="o01cl2t-pp">${P.av(x, 22)}${esc(x)}</span>`)
              .join("") + (n > 6 ? `<span class="o01cl2t-pp">+${n - 6}</span>` : "");
        ev.push(
          mk(
            "prop",
            "send",
            "blue",
            `${n} ${n === 1 ? "person" : "people"} proposed to ${esc(r0.need.title)}`,
            `<span class="o01cl2t-ppl">${chips}</span>`,
            W(r0.at),
            r0.at
          )
        );
        ev[ev.length - 1].find += " " + norm(names.join(" "));
      });
      props(c)
        .filter(r => /^declined|^go$/.test((r.outcome && r.outcome.class) || ""))
        .forEach(r => {
          const cl = r.outcome?.class,
            nm0 = esc(r.person.name),
            at = r.updatedAt || r.at;
          const t =
              cl === "declined-client"
                ? `Refused: ${nm0}`
                : cl === "declined-person"
                  ? `Declined by ${nm0}`
                  : `Accepted: ${nm0}`,
            ico = cl === "go" ? "badge-check" : cl === "declined-person" ? "user-x" : "x",
            tone = cl === "go" ? "green" : "red";
          ev.push(
            mk(
              "ans",
              ico,
              tone,
              t,
              `${esc(r.need.title)}${r.reason ? ` <span class="o01cl2t-why">${esc(r.reason)}</span> reason written in the CRM` : ""}`,
              W(at),
              at
            )
          );
        });
      rec.needs.forEach(n => {
        if (n.received)
          ev.push(
            mk(
              "need",
              "briefcase-business",
              "green",
              `Need opened: ${esc(n.title)}`,
              esc(`${n.team || "No team stated"} · from the CRM`),
              W(n.received),
              n.received
            )
          );
        if (!n.open && n.closed) {
          const won = n.state && n.state.code === 1;
          ev.push(
            mk(
              "need",
              "archive",
              won ? "green" : "",
              `Need closed: ${esc(n.title)}, ${won ? "won" : "lost"}`,
              esc(n.team || "No team stated"),
              W(n.closed),
              n.closed
            )
          );
        }
      });
      rec.needs
        .filter(n => n.open && n.answerDue && (daysTo(n.answerDue) ?? 0) >= 0)
        .forEach(n =>
          ev.push(
            Object.assign(
              mk(
                "need",
                "calendar-clock",
                "amber",
                "Answer due from the client",
                esc(`${n.title}${n.team ? " · " + n.team : ""} · ${plural(n.proposals, "person", "people")} proposed`),
                `<span class="o01cl2-when ${(daysTo(n.answerDue) ?? 0) <= 6 ? "due" : ""}">${when(n.answerDue)}</span>`,
                n.answerDue,
                { due: true }
              ),
              { up: true, due: true, at: n.answerDue }
            )
          )
        );
      c.threads()
        .filter(t => t.wait && t.mine)
        .forEach(t =>
          ev.push(
            Object.assign(
              mk(
                "message",
                "mail",
                "blue",
                `Message from ${esc(t.name)}${t.channel ? `, by ${esc(t.channel)}` : ""}`,
                t.last ? `<span class="o01cl2t-q">${esc(t.last)}</span>` : "waits for your answer",
                `<span class="pill t-info">Your turn</span>${t.time ? `<span class="o01cl2-when">${esc(t.time)}</span>` : ""}`,
                "",
                { inb: t.need ? c.X.needs.indexOf(t.need) : -1 }
              ),
              { up: true, conv: true }
            )
          )
        );
      const t0 = today(),
        iso = `${t0.getFullYear()}-${String(t0.getMonth() + 1).padStart(2, "0")}-${String(t0.getDate()).padStart(2, "0")}`;
      ev.forEach(e => {
        if (!e.up && e.at && String(e.at).slice(0, 10) > iso) e.up = true;
      }); /* a line of any kind dated after today is Upcoming, never among the past lines of a month */
      return ev;
    }
    const evTime = (/** @type {Ev} */ e) => (e.at ? Date.parse(e.at.length === 10 ? e.at + "T00:00:00" : e.at) : 0);
    function actStream(/** @type {OkCtx} */ c, /** @type {string} */ f, /** @type {string} */ q) {
      const all = events(c),
        t = norm(q),
        rows = all.filter(e => (f === "all" || e.k === f) && (!t || e.find.includes(t))),
        /** @type {string[]} */
        out = [];
      const up = rows.filter(e => e.up).sort((a, b) => (a.conv ? 1 : 0) - (b.conv ? 1 : 0) || evTime(a) - evTime(b)),
        past = rows.filter(e => !e.up);
      if (up.length) {
        const nc = up.filter(e => e.conv),
          head = up.filter(e => !e.conv).concat(nc.slice(0, 3)),
          rest = up.filter(e => e.conv).slice(3),
          fold = !t && rest.length,
          open = st(c).fo.has("upcoming"),
          lab = `See the ${rest.length === 1 ? "1 other" : rest.length + " others"}`;
        out.push(
          P.card(
            P.head("calendar", "Upcoming", up.length),
            fold
              ? `<div class="o01cl2-rows">${head.map(e => e.row).join("")}</div><div class="o01cl2-xtra ${open ? "open" : ""}"><div class="in">${rest.map(e => e.row).join("")}</div></div><button class="o01cl2-more" data-o01cl2t-fold="upcoming" aria-expanded="${open}" data-more="${lab}">${open ? "Show less" : lab}</button>`
              : `<div class="o01cl2-rows">${up.map(e => e.row).join("")}</div>`,
            `data-o01cl2t-card="upcoming"`
          )
        );
      }
      /** @type {Map<string, Ev[]>} */
      const g = new Map();
      past.forEach(e => {
        const k = String(e.at).slice(0, 7);
        (g.get(k) || g.set(k, []).get(k))?.push(e);
      });
      [...g.keys()]
        .sort()
        .reverse()
        .forEach(k =>
          out.push(
            P.card(
              P.head("calendar-days", monthName(k), (g.get(k) ?? []).length),
              `<div class="o01cl2-rows">${(g.get(k) ?? [])
                .sort((a, b) => evTime(b) - evTime(a))
                .map(e => e.row)
                .join("")}</div>`,
              `data-o01cl2t-card="month" data-o01cl2t-month="${k}"`
            )
          )
        );
      if (!out.length)
        out.push(
          P.card(
            "",
            `<div class="o01nt-none sm"><small>${all.length ? "Nothing matches." : "No activity for this client yet."}</small></div>`
          )
        );
      const have = acts(c).length,
        tot = c.rec.activity.total;
      out.push(
        `<div class="o01cl2t-foot"><span>${have >= tot ? `The actions of the CRM (${num(tot)}), the proposals and the needs of this client` : `${num(have)} of ${num(tot)} actions of the CRM loaded`}</span>${have < tot ? `<button class="btn xs" data-o01cl2t-older>Load older</button>` : ""}</div>`
      );
      return { html: out.join(""), n: rows.length, total: all.length };
    }
    /** @type {[string, string][]} */
    const CHIPS = [
      ["all", "All"],
      ["prop", "Proposals"],
      ["ans", "Answers"],
      ["note", "Notes"],
      ["message", "Messages"],
      ["meeting", "Meetings"],
      ["need", "Needs"],
      ["other", "Other"]
    ];
    const findBox = (/** @type {string} */ attr) =>
      `<label class="o01in o01cl2t-find">${ic("search")}<input ${attr} autocomplete="off" spellcheck="false" placeholder="Find" aria-label="Find in this tab"></label><small class="o01cl2t-found" data-o01cl2t-found></small>`;
    const chipBar = (
      /** @type {Ctx} */ c,
      /** @type {{ id: string, label: string, n: number }[]} */ list,
      /** @type {string} */ on,
      /** @type {string} */ attr
    ) =>
      `<div class="o01cl2t-bar"><div ${attr}>${P.chips(
        list.filter((x, i) => !i || x.n > 0),
        on
      )}</div>${findBox("data-o01cl2t-find")}</div>`;
    const actChips = (/** @type {OkCtx} */ c) => {
      const ev = events(c);
      return CHIPS.map(([id, label]) => ({
        id,
        label,
        n: id === "all" ? ev.length : ev.filter(e => e.k === id).length
      }));
    };
    const found = (/** @type {Element} */ root, /** @type {string} */ q, /** @type {number} */ n) => {
      const e = root.querySelector("[data-o01cl2t-found]");
      if (e) e.textContent = q ? `${n} found` : "";
    };
    const actHtml = (/** @type {OkCtx} */ c) => {
      const s = st(c),
        r = actStream(c, s.af, s.q);
      return `${chipBar(c, actChips(c), s.af, 'data-o01cl2t-chipbar="act"')}<div class="o01cl2t-stack" data-o01cl2t-stream>${r.html}</div>`;
    };
    function paintAct(/** @type {Element} */ root, /** @type {OkCtx} */ c, /** @type {boolean} */ chips) {
      const s = st(c),
        r = actStream(c, s.af, s.q);
      if (chips)
        must(root, '[data-o01cl2t-chipbar="act"]', HTMLElement).innerHTML = P.chips(
          actChips(c).filter((x, i) => !i || x.n > 0),
          s.af
        );
      redo(root, "[data-o01cl2t-stream]", r.html, c);
      found(root, s.q, r.n);
    }
    function actMount(/** @type {HTMLElement} */ root, /** @type {OkCtx} */ c) {
      const fi = must(root, "[data-o01cl2t-find]", HTMLInputElement);
      fi.addEventListener("input", () => {
        st(c).q = fi.value;
        paintAct(root, c, false);
      });
      fi.addEventListener("keydown", e => {
        if (e.key === "Escape") {
          e.stopPropagation();
          e.preventDefault();
          fi.value = "";
          st(c).q = "";
          paintAct(root, c, false);
        }
      });
      root.addEventListener("click", e => {
        const s = st(c),
          ch = near(e, "[data-cl2-chip]");
        if (ch && ch.closest('[data-o01cl2t-chipbar="act"]')) {
          s.af = ch.dataset.cl2Chip ?? "";
          paintAct(root, c, true);
          return;
        }
        const fb = near(e, "[data-o01cl2t-fold]");
        if (fb) {
          const card = fb.closest("[data-o01cl2t-card]"),
            x = card && card.querySelector(".o01cl2-xtra"),
            on = !x?.classList.contains("open");
          x?.classList.toggle("open", on);
          on ? s.fo.add("upcoming") : s.fo.delete("upcoming");
          fb.setAttribute("aria-expanded", String(on));
          fb.textContent = on ? "Show less" : (fb.dataset.more ?? null);
          return;
        }
        const ib = near(e, "[data-o01cl2t-inb]");
        if (ib) return openInbox(CL.ctx(), Number(ib.dataset.o01cl2tInb));
        const b = near(e, "[data-o01cl2t-older]");
        if (b) {
          if (b instanceof HTMLButtonElement) b.disabled = true;
          Promise.resolve(O01COPY.activity(c.rec.client.id, acts(c).length)).then(a => {
            if (a && a.rows) s.act.push(...a.rows);
            paintAct(root, c, true);
          });
        }
      });
      root.addEventListener("keydown", e => {
        const ib = near(e, "[data-o01cl2t-inb]");
        if (ib && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          openInbox(CL.ctx(), Number(ib.dataset.o01cl2tInb));
        }
      });
    }

    /* ============================ Conversations ============================ */
    const cls = (/** @type {Thread} */ t) => (t.closed ? "closed" : t.wait && t.mine ? "turn" : "wait");
    const THREADS = (/** @type {Ctx} */ c) => c.threads({ closed: true });
    function convLine(/** @type {Thread} */ t, /** @type {number} */ idx) {
      const pill = t.closed
          ? `<span class="pill t-mute">Closed</span>`
          : cls(t) === "turn"
            ? `<span class="pill t-info">Your turn</span>`
            : `<span class="pill t-mute">Waiting</span>`,
        ch = t.channel ? `<span class="o01cl2t-ch"> · ${esc(t.channel)}</span>` : "";
      const sub = t.last
        ? `${t.lastBy ? esc(t.lastBy) + ": " : ""}${esc(t.last)}`
        : cls(t) === "turn"
          ? "They wrote and wait for your answer"
          : "Waiting for a reply";
      return P.row(
        P.av(t.name),
        `${esc(t.name)}${t.unread ? `<i class="o01cl2t-un" aria-label="Unread" data-tip="Unread"></i>` : ""}${ch}`,
        sub,
        `${pill}${t.time ? `<span class="o01cl2-when">${esc(t.time)}</span>` : ""}`,
        `data-o01cl2t-thread="${esc(t.id)}" data-o01cl2t-ni="${idx}" data-find="${esc(norm([t.name, t.channel, t.last].join(" ")))}" tabindex="0" role="link"`
      );
    }
    function convBody(/** @type {OkCtx} */ c, /** @type {string} */ f, /** @type {string} */ q) {
      const th = THREADS(c),
        s = st(c),
        t = norm(q),
        /** @type {string[]} */
        out = [];
      let n = 0;
      c.needs.forEach(nd => {
        const mine = th.filter(x => x.need === nd),
          idx = c.X.needs.indexOf(nd),
          wait = mine.filter(x => cls(x) === "turn").length;
        const shown = mine.filter(
          x => (f === "all" || cls(x) === f) && (!t || norm([x.name, x.channel, x.last].join(" ")).includes(t))
        );
        if ((f !== "all" || t) && !shown.length) return;
        n += shown.length;
        const first = shown.slice(0, 4),
          rest = shown.slice(4),
          open = s.fo.has(nd.need);
        const rows = shown.length
          ? `<div class="o01cl2-rows">${first.map(x => convLine(x, idx)).join("")}</div>${rest.length ? `<div class="o01cl2-xtra ${open ? "open" : ""}"><div class="in">${rest.map(x => convLine(x, idx)).join("")}</div></div><button class="o01cl2-more" data-o01cl2t-fold="${esc(nd.need)}" aria-expanded="${open}" data-more="See the ${rest.length === 1 ? "1 other" : rest.length + " others"}">${open ? "Show less" : `See the ${rest.length === 1 ? "1 other" : rest.length + " others"}`}</button>` : ""}`
          : `<div class="o01nt-none sm"><small>No conversation yet for this need.</small></div>`;
        out.push(
          P.card(
            P.head(
              "briefcase-business",
              esc(nd.need),
              mine.length,
              `${wait ? `<span class="o01cl2t-turn">${wait} ${wait === 1 ? "waits" : "wait"} for you</span>` : ""}<button class="btn xs" data-o01cl2t-inbox="${idx}">Inbox${ic("arrow-up-right")}</button>`
            ),
            rows,
            `data-o01cl2t-need="${esc(nd.need)}"`
          )
        );
      });
      return { html: out.join(""), n };
    }
    const convList = (/** @type {Ctx} */ c) => {
      const th = THREADS(c),
        n = (/** @type {string} */ k) => th.filter(x => cls(x) === k).length;
      return [
        { id: "all", label: "All", n: th.length },
        { id: "turn", label: "Your turn", n: n("turn") },
        { id: "wait", label: "Waiting", n: n("wait") },
        { id: "closed", label: "Closed", n: n("closed") }
      ];
    };
    function convHtml(/** @type {OkCtx} */ c) {
      if (!c.needs.length)
        return P.card(
          P.head("messages-square", "Conversations", ""),
          `<div class="o01nt-none"><span class="o">${ic("messages-square")}</span><b>No need of ${esc(APPBRAND.name)} for this client yet</b><small>The conversations of a need appear here, need by need, once a need exists in ${esc(APPBRAND.name)}.</small><button class="btn sm pri" data-cl2-newneed>${ic("plus")}New need for ${esc(c.name)}</button></div>`
        );
      const s = st(c);
      return `${THREADS(c).length ? chipBar(c, convList(c), s.cf, 'data-o01cl2t-chipbar="conv"') : ""}<div class="o01cl2t-stack" data-o01cl2t-stream>${convBody(c, s.cf, s.cq).html}</div>`;
    }
    const openInbox = (/** @type {Ctx} */ c, /** @type {number} */ idx) => {
      if (idx >= 0) shared.O01INBOXNEED = idx;
      c.K.go("o01-inbox");
    };
    function convMount(/** @type {HTMLElement} */ root) {
      const paint = (/** @type {boolean} */ chips) => {
        const c2 = CL.ctx();
        if (!c2.rec) return;
        const s = st(c2),
          r = convBody(c2, s.cf, s.cq);
        if (chips)
          must(root, '[data-o01cl2t-chipbar="conv"]', HTMLElement).innerHTML = P.chips(
            convList(c2).filter((x, i) => !i || x.n > 0),
            s.cf
          );
        redo(root, "[data-o01cl2t-stream]", r.html, c2);
        found(root, s.cq, r.n);
      };
      const go = (/** @type {HTMLElement} */ el) =>
        openInbox(CL.ctx(), Number(el.dataset.o01cl2tNi != null ? el.dataset.o01cl2tNi : el.dataset.o01cl2tInbox));
      const fi = oneOf(root, "[data-o01cl2t-find]", HTMLInputElement);
      if (fi) {
        fi.addEventListener("input", () => {
          st(CL.ctx()).cq = fi.value;
          paint(false);
        });
        fi.addEventListener("keydown", e => {
          if (e.key === "Escape") {
            e.stopPropagation();
            e.preventDefault();
            fi.value = "";
            st(CL.ctx()).cq = "";
            paint(false);
          }
        });
      }
      root.addEventListener("click", e => {
        const ch = near(e, "[data-cl2-chip]");
        if (ch && ch.closest('[data-o01cl2t-chipbar="conv"]')) {
          st(CL.ctx()).cf = ch.dataset.cl2Chip ?? "";
          paint(true);
          return;
        }
        const fb = near(e, "[data-o01cl2t-fold]");
        if (fb) {
          const s = st(CL.ctx()),
            card = fb.closest("[data-o01cl2t-need]"),
            x = card && card.querySelector(".o01cl2-xtra"),
            on = !x?.classList.contains("open");
          x?.classList.toggle("open", on);
          on ? s.fo.add(fb.dataset.o01cl2tFold ?? "") : s.fo.delete(fb.dataset.o01cl2tFold ?? "");
          fb.setAttribute("aria-expanded", String(on));
          fb.textContent = on ? "Show less" : (fb.dataset.more ?? null);
          return;
        }
        const el = near(e, "[data-o01cl2t-thread],[data-o01cl2t-inbox]");
        if (el) go(el);
      });
      root.addEventListener("keydown", e => {
        const el = near(e, "[data-o01cl2t-thread]");
        if (el && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          go(el);
        }
      });
    }

    /* ============================ Candidates ============================ */
    const STEPS = [
        ["Idea", "lightbulb"],
        ["CF Sent", "send"],
        ["QM", "users"],
        ["GO", "badge-check"]
      ],
      COLS = ["#0078d7", "#374151", "#8b929e", "#7fb7e8"],
      /** @type {OutCount} */
      ZERO = {};
    const FULL = "Declined by candidate / resource",
      /** @type {{ [outcome: string]: [string | null, string] }} */
      OUT = {
        idea: ["Idea", "mute"],
        sent: ["CF Sent", "info"],
        meeting: ["QM", "info"],
        go: ["GO", "good"],
        "declined-client": ["Declined by client", "mute"],
        "declined-person": ["Declined by candidate", "mute"],
        unknown: [null, "mute"]
      };
    const reach = (/** @type {OutCount | null | undefined} */ o) => {
      o = o || ZERO;
      const g = (/** @type {string} */ k) => o[k] || 0;
      return [
        g("idea") + g("sent") + g("meeting") + g("go") + g("declined-client") + g("declined-person"),
        g("sent") + g("meeting") + g("go") + g("declined-client"),
        g("meeting") + g("go"),
        g("go")
      ];
    };
    const add = (/** @type {number[]} */ a, /** @type {number[]} */ b) => a.map((v, i) => v + b[i]);
    const sumOut = (/** @type {BoNeed[]} */ needs, /** @type {string} */ k) =>
      needs.reduce((a, n) => {
        /** @type {OutCount} */
        const o = n.byOutcome || ZERO;
        return a + (o[k] || 0);
      }, 0);
    function funnel(/** @type {OkCtx} */ c) {
      const needs = c.rec.needs.filter(n => n.proposals),
        /** @type {Map<string, number[]>} */
        by = new Map();
      needs.forEach(n => {
        const t = n.team || "No team stated";
        by.set(t, add(by.get(t) || [0, 0, 0, 0], reach(n.byOutcome)));
      });
      let teams = [...by.entries()].filter(e => e[1][0] > 0).sort((a, b) => b[1][0] - a[1][0]);
      if (!teams.length)
        return P.card(
          P.head("filter", "Where the proposals stand", ""),
          `<div class="o01nt-none sm"><small>The state of the proposals is not known in the CRM, so no funnel is drawn.</small></div>`,
          `data-o01cl2t-card="nofunnel"`
        );
      if (teams.length > 4)
        teams = teams
          .slice(0, 3)
          .concat([["Other teams", teams.slice(3).reduce((a, e) => add(a, e[1]), [0, 0, 0, 0])]]);
      const tot = teams.reduce((a, e) => add(a, e[1]), [0, 0, 0, 0]),
        F = O01FLOW,
        K = c.K;
      return `<section class="card o01flow need o01cl2t-flow" data-o01cl2t-card="funnel">${F.svg(
        teams.map((e, i) => ({ col: COLS[i], v: e[1] })),
        { h: 130, glow: true }
      )}<div class="o01fleg">${teams.map((e, i) => `<span data-tip="${esc(e[0])}"><i style="background:${F.paint(COLS[i])}"></i>${esc(e[0])}<b class="num">${e[1][0]}</b></span>`).join("")}</div><div class="o01fcs">${STEPS.map((s, i) => F.col(K, s[0], s[1], tot[i], i ? tot[i - 1] : 0, "")).join("")}</div></section>`;
    }
    function tiles(/** @type {OkCtx} */ c) {
      const rec = c.rec,
        cl = rec.client,
        sent =
          typeof cl.sent === "number"
            ? cl.sent
            : sumOut(rec.needs, "sent") +
              sumOut(rec.needs, "meeting") +
              sumOut(rec.needs, "go") +
              sumOut(rec.needs, "declined-client"),
        acc = typeof cl.accepted === "number" ? cl.accepted : sumOut(rec.needs, "go");
      const dc = sumOut(rec.needs, "declined-client"),
        dp = sumOut(rec.needs, "declined-person");
      return `<div class="o01cl2-stats">${P.stat("Accepted", "badge-check", sent ? `${Math.round((100 * acc) / sent)}%` : "–", sent ? `${acc} of ${sent} sent to the client` : "nothing sent to the client yet", `data-o01cl2t-share data-tip="Proposals the client accepted (GO), over proposals sent to the client"`)}${P.stat("Declined by client", "thumbs-down", num(dc), sent ? `${Math.round((100 * dc) / sent)}% of the ${sent} sent` : "none sent yet", `data-o01cl2t-decl="client"`)}${P.stat("Declined by candidate", "user-x", num(dp), "the person said no first", `data-o01cl2t-decl="person" data-tip="${FULL}"`)}</div>`;
    }
    const props = (/** @type {OkCtx} */ c) => {
      const seen = new Set(),
        /** @type {PropRow[]} */
        out = [];
      c.rec.proposals.rows.concat(st(c).prop).forEach(r => {
        if (!seen.has(r.id)) {
          seen.add(r.id);
          out.push(r);
        }
      });
      return out.sort((a, b) => Date.parse(b.at ?? "") - Date.parse(a.at ?? ""));
    };
    const reasonText = (/** @type {Pick<ChoiceRow, "reason" | "was">} */ ch) => {
      const r = ch.reason || {},
        names = [...(r.good || []), ...(r.weak || [])].map(id =>
          ((ch.was && ch.was.crit) || []).find(k => k.id === id)
        ),
        list = names.map((k, i) => (k ? k.name : [...(r.good || []), ...(r.weak || [])][i])).concat(r.new || []);
      return String(r.text || "").trim() || list.join(", ");
    };
    const choices = (/** @type {OkCtx} */ c) => {
      if (typeof T.choices === "function") return T.choices(c) || [];
      const R = O01REASON,
        N = O01NEED,
        /** @type {ChoiceRow[]} */
        out = [];
      if (!R || !R.choices) return out;
      c.needs.forEach(n => {
        try {
          R.choices(N && N.key ? N.key(n) : n).forEach((/** @type {import("./reason.js").Choice} */ ch) =>
            out.push({ name: ch.name, kind: ch.kind, text: reasonText(ch), at: ch.at, reason: ch.reason, was: ch.was })
          );
        } catch (e) {
          /* no choice read for this need */
        }
      });
      return out;
    };
    const nm = (/** @type {unknown} */ s) => {
      const w = norm(s).replace(/[.]/g, "").split(/\s+/).filter(Boolean);
      return w.length > 1 ? `${w[0]} ${w[w.length - 1][0]}` : w[0] || "";
    };
    const reasons = (/** @type {PropRow[]} */ rows, /** @type {string} */ cls) => {
      /** @type {Map<string, number>} */
      const m = new Map();
      rows
        .filter(r => r.outcome?.class === cls)
        .forEach(r => {
          const k = r.reason || "No reason written";
          m.set(k, (m.get(k) || 0) + 1);
        });
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const barCard = (
      /** @type {string} */ id,
      /** @type {string} */ icon,
      /** @type {string} */ title,
      /** @type {[string, number][]} */ list,
      /** @type {string} */ tone,
      /** @type {string} */ empty
    ) => {
      const sum = list.reduce((a, e) => a + e[1], 0),
        max = Math.max(1, ...list.map(e => e[1]));
      return P.card(
        P.head(icon, title, sum),
        list.length
          ? `<div class="o01cl2t-bars">${list.map(e => P.bar(e[0], e[1], max, tone)).join("")}</div>`
          : `<div class="o01nt-none sm"><small>${empty}</small></div>`,
        `data-o01cl2t-card="${id}"`
      );
    };
    function why(/** @type {OkCtx} */ c) {
      const rows = props(c),
        ch = choices(c).filter(x => x.kind === "yes"),
        /** @type {Map<string, number>} */
        cnt = new Map();
      ch.forEach(x => {
        const r = x.reason || {},
          toks = (r.good || [])
            .map(id => ((x.was && x.was.crit) || []).find(k => k.id === id))
            .map((k, i) => (k ? k.name : (r.good || [])[i]))
            .concat(r.new || [])
            .filter(Boolean);
        (toks.length ? toks : x.text ? [String(x.text).trim()] : []).forEach(t => cnt.set(t, (cnt.get(t) || 0) + 1));
      });
      const yes = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
      return `<div class="o01cl2t-two">${barCard("no", "thumbs-down", "Why they say no", reasons(rows, "declined-client"), "", "The client declined no one yet.")}${barCard("noperson", "user-x", "Why the people say no", reasons(rows, "declined-person"), "k", "No one declined a proposal.")}${yes.length ? barCard("yes", "thumbs-up", "Why they say yes", yes, "g", "") : ""}</div>`;
    }
    const GRID =
      "minmax(196px,1.5fr) 144px minmax(0,1.3fr)"; /* the person and need column takes the room a 25-letter need title needs (196 px with the avatar); Outcome keeps its longest sample pill ("Declined by candidate", 142 px); Reason takes the rest and wraps at a word, never cut; the column gap is 10 px (lane-client-tabs.css) */
    const goDay = (/** @type {PropRow} */ r) =>
      (r.outcome && r.outcome.class) === "go" && (r.end || r.start)
        ? `<b>placed ${r.end ? "until " + short(r.end) : "since " + short(r.start)}</b>`
        : "<small>–</small>";
    function propLine(/** @type {PropRow} */ r, /** @type {Map<string, ChoiceRow>} */ mine) {
      const o = OUT[(r.outcome && r.outcome.class) ?? "unknown"] || OUT.unknown,
        label = ((r.outcome && r.outcome.label) || o[0] || `State ${r.outcome ? r.outcome.code : "?"}`).replace(
          FULL,
          "Declined by candidate"
        ),
        dec = /^declined/.test((r.outcome && r.outcome.class) || ""),
        a = mine.get(nm(r.person.name));
      const crm = r.reason ? `<b>${esc(r.reason)}</b><small>written in the CRM · ${short(r.at)}</small>` : "",
        atl = a
          ? r.reason
            ? `<small class="o01cl2t-atl">Your reason in ${esc(APPBRAND.name)}: ${esc(a.text)}</small>`
            : `<b>${esc(a.text)}</b><small>your reason in ${esc(APPBRAND.name)}${a.at ? " · " + short(a.at) : ""}</small>`
          : "";
      const pid =
        r.person.id && String(r.person.id).includes(":") && O01PEOPLE && O01PEOPLE.openPerson ? r.person.id : "";
      return `<div class="o01cl2-tr o01cl2t-tr" ${pid ? `data-o01cl2t-person="${esc(pid)}" tabindex="0" role="button"` : ""} data-o01cl2t-prop data-cls="${esc(r.outcome && r.outcome.class)}" style="grid-template-columns:${GRID}"><span class="o01cl2-who">${P.av(r.person.name)}<span><b>${esc(r.person.name)}${r.person.doNotContact ? ` <i class="o01cl2t-dnc" data-tip="Do not contact">DNC</i>` : ""}</b><small class="o01cl2t-nd">${r.need.title ? `<span class="o01cl2t-nt" data-tip="${esc(r.need.title)}">${esc(r.need.title)}</span>` : ""}${esc(
        [r.need.team, short(r.at)]
          .filter(Boolean)
          .map((x, i) => (i || r.need.title ? " · " : "") + x)
          .join("")
      )}</small></span></span><span><span class="pill t-${o[1]} o01cl2t-pill"${label !== ((r.outcome && r.outcome.label) || o[0]) && (r.outcome && r.outcome.class) === "declined-person" ? ` data-tip="${FULL}"` : ""}>${esc(label)}</span></span><span class="o01cl2t-rs">${crm}${atl}${crm || atl ? "" : dec ? "<small>No reason written</small>" : goDay(r)}</span></div>`;
    }
    function propBody(/** @type {OkCtx} */ c) {
      const s = st(c),
        rows = props(c),
        /** @type {Map<string, ChoiceRow>} */
        mine = new Map();
      choices(c).forEach(x => mine.set(nm(x.name), x));
      const list = rows.filter(r => s.pf === "all" || (r.outcome && r.outcome.class) === s.pf),
        shown = list.slice(0, s.pn),
        tot = c.rec.proposals.total;
      const more =
        list.length > shown.length
          ? `Show ${Math.min(50, list.length - shown.length)} more`
          : rows.length < tot && s.pf === "all"
            ? "Load more from the CRM"
            : "";
      return `<div class="o01cl2-th o01cl2t-th" style="grid-template-columns:${GRID}"><span>Person and need</span><span>Outcome</span><span>Reason</span></div>${shown.length ? shown.map(r => propLine(r, mine)).join("") : `<div class="o01nt-none sm"><small>No proposal of this kind.</small></div>`}<div class="o01cl2t-foot"><span>${shown.length ? `1 to ${shown.length} of ${num(s.pf === "all" ? Math.max(tot, list.length) : list.length)}` : "0"} · from the CRM's proposals and from your choices in ${esc(APPBRAND.name)}</span>${more ? `<button class="btn xs" data-o01cl2t-more>${more}</button>` : ""}</div>`;
    }
    const propChips = (/** @type {OkCtx} */ c) => {
      const rows = props(c),
        s = st(c),
        n = (/** @type {string} */ k) => rows.filter(r => (r.outcome && r.outcome.class) === k).length;
      const list = [{ id: "all", label: "All", n: rows.length }].concat(
        ["idea", "sent", "meeting", "go", "declined-client", "declined-person", "unknown"].map(k => ({
          id: k,
          label: OUT[k][0] || "Other",
          n: n(k)
        }))
      );
      return `<div class="o01nt-bar" data-o01cl2t-prop-chips>${P.chips(
        list.filter((x, i) => !i || x.n > 0),
        s.pf
      ).replace('data-cl2-chip="declined-person"', `data-cl2-chip="declined-person" data-tip="${FULL}"`)}</div>`;
    };
    function candHtml(/** @type {OkCtx} */ c) {
      const tot = c.rec.proposals.total;
      if (!tot)
        return P.card(
          P.head("users", "Candidates", ""),
          `<div class="o01nt-none"><span class="o">${ic("users")}</span><b>No one was proposed yet</b><small>Every person proposed to ${esc(c.name)}, with the outcome and the reason, appears here.</small></div>`
        );
      return `${funnel(c)}${tiles(c)}<div data-o01cl2t-why>${why(c)}</div>${P.card(P.head("users", "Everyone proposed", tot), `<div data-o01cl2t-propbar>${propChips(c)}</div><div data-o01cl2t-props>${propBody(c)}</div>`, `data-o01cl2t-card="everyone"`)}`;
    }
    function candMount(/** @type {HTMLElement} */ root, /** @type {OkCtx} */ c) {
      const open = (/** @type {HTMLElement | null} */ el) => {
        if (!el) return;
        const c0 = CL.ctx(),
          id =
            el.dataset.o01cl2tPerson ??
            ""; /* review-fix-c (C6): the person docks beside this list; the People page only when the panel cannot be called */
        if (
          !(
            c0.dockPerson &&
            c0.dockPerson(
              id,
              qsa(root, "[data-o01cl2t-person]").map(x => x.dataset.o01cl2tPerson ?? "")
            )
          )
        )
          c0.openPerson(id);
      };
      root.addEventListener("keydown", e => {
        const el = near(e, "[data-o01cl2t-person]");
        if (el && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          open(el);
        }
      });
      root.addEventListener("click", e => {
        const pe = near(e, "[data-o01cl2t-person]");
        if (pe && !near(e, "button")) return open(pe);
        const c2 = c,
          s = st(c2),
          ch = near(e, "[data-cl2-chip]");
        if (ch && ch.closest("[data-o01cl2t-prop-chips]")) {
          s.pf = ch.dataset.cl2Chip ?? "";
          s.pn = 50;
          redo(root, "[data-o01cl2t-propbar]", propChips(c2), c2);
          redo(root, "[data-o01cl2t-props]", propBody(c2), c2);
          return;
        }
        const mb = near(e, "[data-o01cl2t-more]");
        if (!mb) return;
        const rows = props(c2),
          shown = Math.min(s.pn, rows.length);
        if (s.pf !== "all" || rows.filter(r => s.pf === "all" || r.outcome?.class === s.pf).length > s.pn) {
          s.pn += 50;
          redo(root, "[data-o01cl2t-propbar]", propChips(c2), c2);
          redo(root, "[data-o01cl2t-props]", propBody(c2), c2);
          return;
        }
        if (mb instanceof HTMLButtonElement) mb.disabled = true;
        Promise.resolve(O01COPY.proposals(c2.rec.client.id, rows.length)).then(a => {
          if (a && a.rows) s.prop.push(...a.rows);
          s.pn += 50;
          redo(root, "[data-o01cl2t-why]", why(c2), c2);
          redo(root, "[data-o01cl2t-propbar]", propChips(c2), c2);
          redo(root, "[data-o01cl2t-props]", propBody(c2), c2);
        });
        void shown;
      });
    }

    /* ============================ Needs ============================ */
    const appOnly = (/** @type {OkCtx} */ c) => c.needs.filter(a => !c.rec.needs.some(bn => c.appNeedOf(bn) === a));
    const tile = (/** @type {OkCtx} */ c) =>
      O01LOGO(c.K, { client: c.name, clientId: c.rec && c.rec.client ? c.rec.client.id : null, tone: "ink" }, "sm");
    const mini = (/** @type {OutCount | null | undefined} */ o) => {
      const v = reach(o),
        F = O01FLOW;
      return `<span class="o01cl2t-mini" data-tip="${v[0]} proposed, ${v[1]} CF Sent, ${v[2]} QM, ${v[3]} GO">${F.svg([{ col: "#0078d7", v }], { h: 28, min: 3, pad: 0.09, solid: true, cls: "mini", align: "left" })}</span>`;
    };
    const review = (/** @type {Need} */ n) => {
      try {
        const w = O01NEED && O01NEED.review ? O01NEED.review(n) : 0;
        return w > 0 ? `<b class="o01cl2t-rv">${w} to review</b>` : "";
      } catch (e) {
        return "";
      }
    };
    function needRow(/** @type {OkCtx} */ c, /** @type {BoNeed} */ bn) {
      const a = c.appNeedOf(bn),
        [pl, tone] = bn.state && bn.state.label === "Lead" ? ["Lead", "sky"] : ["Open", "info"],
        idx = a ? c.X.needs.indexOf(a) : -1;
      const sub = [
        bn.team || "No team stated",
        bn.received ? `opened ${short(bn.received)}` : "",
        bn.answerDue ? `answer due ${short(bn.answerDue)}` : "",
        a ? "" : "in the CRM only"
      ]
        .filter(Boolean)
        .join(" · ");
      const right = a
        ? `${review(a)}<button class="btn xs" data-o01cl2t-openneed="${idx}">Open in ${esc(APPBRAND.name)}</button>`
        : `<button class="btn xs" data-o01cl2t-create="${esc(bn.id)}">Create the need</button>`;
      return `<div class="o01cl2-r o01cl2t-need" data-o01cl2t-need="${esc(bn.title)}">${tile(c)}<span class="o01cl2-t"><b>${esc(bn.title)}</b><small>${esc(sub)}</small></span>${mini(bn.byOutcome)}<span class="pill t-${tone}">${pl}</span><span class="o01cl2t-end">${right}</span></div>`;
    }
    function pastRow(/** @type {OkCtx} */ c, /** @type {BoNeed} */ bn) {
      const won = bn.state && bn.state.code === 1,
        g = (bn.byOutcome || ZERO).go || 0,
        sub = [
          bn.team || "No team stated",
          bn.closed || bn.end ? `closed ${short(bn.closed || bn.end)}` : "",
          plural(bn.proposals, "proposal")
        ].join(" · ");
      return `<div class="o01cl2-r o01cl2t-need" data-o01cl2t-need="${esc(bn.title)}">${tile(c)}<span class="o01cl2-t"><b>${esc(bn.title)}</b><small>${esc(sub)}</small></span>${mini(bn.byOutcome)}<span class="pill t-${won ? "good" : "mute"}">${won ? "Won" : "Lost"}</span><span class="o01cl2t-end o01cl2-when">${g ? plural(g, "placed", "placed") : ""}</span></div>`;
    }
    /* closed-everywhere r1 (K3, K4): a need closed in Moonshine reads the Needs page's words ("Filled by us · 7 Dec", "Lost · 7 Dec", "Cancelled · 7 Dec",
     "Closed · 7 Dec"; O01NEEDSHUT of screen-dash.js) and counts among the past needs of the client, never among the open ones */
    const SH = () => O01NEEDSHUT,
      shut = (/** @type {Need | null | undefined} */ a) => !!a && !!SH() && !SH().open(a);
    const shutPill = (/** @type {Need} */ a) => `<span class="pill t-${SH().tone(a)}">${esc(SH().label(a))}</span>`;
    const appRow = (/** @type {OkCtx} */ c, /** @type {Need} */ a) =>
      `<div class="o01cl2-r o01cl2t-need" data-o01cl2t-need="${esc(a.need)}" data-o01cl2t-apponly>${tile(c)}<span class="o01cl2-t"><b>${esc(a.need)}</b><small>${esc([a.clientTeam || "No team stated", `made in ${APPBRAND.name}`].join(" · "))}</small></span>${shut(a) ? shutPill(a) : `<span class="pill t-${a.state === "filled" ? "mute" : "info"}">${esc(a.state === "filled" ? "Filled" : "Searching")}</span>`}<span class="o01cl2t-end">${review(a)}<button class="btn xs" data-o01cl2t-openneed="${c.X.needs.indexOf(a)}">Open in ${esc(APPBRAND.name)}</button></span></div>`;
    /* a CRM need still open in CRM whose need in Moonshine is closed: a past need, with the words of Moonshine */
    const shutRow = (/** @type {OkCtx} */ c, /** @type {BoNeed} */ bn, /** @type {Need} */ a) =>
      `<div class="o01cl2-r o01cl2t-need" data-o01cl2t-need="${esc(bn.title)}">${tile(c)}<span class="o01cl2-t"><b>${esc(bn.title)}</b><small>${esc([bn.team || "No team stated", `closed in ${APPBRAND.name}`, "open in the CRM"].join(" · "))}</small></span>${mini(bn.byOutcome)}${shutPill(a)}<span class="o01cl2t-end"><button class="btn xs" data-o01cl2t-openneed="${c.X.needs.indexOf(a)}">Open in ${esc(APPBRAND.name)}</button></span></div>`;
    function needsHtml(/** @type {OkCtx} */ c) {
      const bOpen = c.rec.needs.filter(n => n.open),
        open = bOpen.filter(n => !shut(c.appNeedOf(n))),
        shutB = bOpen.filter(n => shut(c.appNeedOf(n))),
        past = c.rec.needs.filter(n => !n.open),
        only = appOnly(c),
        onlyOpen = only.filter(a => !shut(a)),
        onlyShut = only.filter(shut);
      if (!open.length && !past.length && !only.length && !shutB.length)
        return P.card(
          P.head("briefcase-business", "Needs", ""),
          `<div class="o01nt-none"><span class="o">${ic("briefcase")}</span><b>No need yet</b><small>Neither CRM nor ${esc(APPBRAND.name)} holds a need for ${esc(c.name)}.</small><button class="btn sm pri" data-cl2-newneed>${ic("plus")}New need for ${esc(c.name)}</button></div>`
        );
      const won = past.filter(n => n.state && n.state.code === 1).length,
        nShut = shutB.length + onlyShut.length,
        nPast = past.length + nShut;
      const when = [
        past.length ? `${won} won, ${past.length - won} lost` : "",
        nShut ? `${nShut} closed in ${APPBRAND.name}` : ""
      ]
        .filter(Boolean)
        .join(" · ");
      return (
        P.card(
          P.head(
            "briefcase-business",
            "Open needs",
            open.length + onlyOpen.length,
            `<button class="btn xs" data-cl2-newneed>${ic("plus")}New need</button>`
          ),
          open.length + onlyOpen.length
            ? `<div class="o01cl2-rows">${open.map(n => needRow(c, n)).join("")}${onlyOpen.map(a => appRow(c, a)).join("")}</div>`
            : `<div class="o01nt-none sm"><small>No open need. Every need of ${esc(c.name)} is closed.</small></div>`,
          `data-o01cl2t-card="open"`
        ) +
        (nPast
          ? P.card(
              P.head("archive", "Past needs", nPast, `<span class="o01cl2-when">${esc(when)}</span>`),
              `<div class="o01cl2-rows">${shutB
                .map(n => {
                  const a = c.appNeedOf(n);
                  return a ? shutRow(c, n, a) : "";
                })
                .join("")}${onlyShut.map(a => appRow(c, a)).join("")}${past.map(n => pastRow(c, n)).join("")}</div>`,
              `data-o01cl2t-card="past"`
            )
          : "")
      );
    }
    function needsMount(/** @type {HTMLElement} */ root) {
      root.addEventListener("click", e => {
        const c = CL.ctx(),
          o = near(e, "[data-o01cl2t-openneed]"),
          cr = near(e, "[data-o01cl2t-create]");
        if (o) {
          if (O01NEED) O01NEED.open(Number(o.dataset.o01cl2tOpenneed));
          return;
        }
        if (cr && c.rec) {
          const cid = cr.dataset.o01cl2tCreate,
            bn = c.rec.needs.find(n => n.id === cid);
          if (!bn) return;
          shared.O01NNPICK = c.pickOf(bn);
          c.K.go("o01-newneed");
        }
      });
    }

    /** @type {{ [tab: string]: Tab }} */
    const TAB = {
      activity: { html: actHtml, mount: actMount, count: c => (c.rec ? events(c).length : null) },
      conversations: { html: convHtml, mount: convMount, count: c => (c.rec ? THREADS(c).length : null) },
      candidates: { html: candHtml, mount: candMount },
      needs: {
        html: needsHtml,
        mount: needsMount,
        count: c => (c.rec ? c.rec.needs.length + appOnly(c).length : null),
        /* review-fix-c (C10): the split of the Needs tab itself (open, past: CRM's closed ones won or lost, and the ones closed in Moonshine), for the Overview's card */
        split: (/** @type {Ctx} */ c) => {
          if (!c.rec) return null;
          const bOpen = c.rec.needs.filter(n => n.open),
            past = c.rec.needs.filter(n => !n.open),
            only = appOnly(c),
            won = past.filter(n => n.state && n.state.code === 1).length;
          const shutN = bOpen.filter(n => shut(c.appNeedOf(n))).length + only.filter(shut).length;
          return {
            open: bOpen.length - bOpen.filter(n => shut(c.appNeedOf(n))).length + only.filter(a => !shut(a)).length,
            past: past.length + shutN,
            won,
            lost: past.length - won,
            shut: shutN
          };
        }
      }
    };
    Object.keys(TAB).forEach(t => CL.register(t, TAB[t]));
  })();
}
