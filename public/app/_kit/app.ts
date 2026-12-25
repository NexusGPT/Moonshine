/* The frame of the app: the side bar, the top bar, the search box (mod K), the keyboard shortcuts, the message at the foot, and the
   moves between the screens of shared.SCREENS. K is what each screen is handed. */
import type { App, AppData, AppState, Person, Screen } from "../../../src/screen-types.ts";
import { liveScreen } from "../ui/live-screen.ts";
import { AppStore } from "../ui/store.ts";
import { APPBRAND, APPWORDS } from "../ui/words.ts";
import { TEAM } from "./team.ts";
import { O01ME } from "../ui/data.ts";
import { APPSIDEBAR } from "../ui/shell.ts";
import { shared } from "../ui/shared.ts";
import { sampleTag } from "../ui/sample-tag.ts";
import { field, hit, must, near, one, qsa } from "../ui/dom.ts";

export let APP: App;

type CmdRow = { group: string; label: string; icon: string; keys: string; run: () => void; person?: Person };
const HOME = "o01-home";
/** the screens the search box and the keys G + letter go to */
const PAGES: [view: string, letter: string][] = [
  [HOME, "h"],
  ["o01-dash", "d"],
  ["o01-needs", "n"],
  ["o01-people", "p"],
  ["o01-sequences", "s"],
  ["o01-inbox", "i"],
  ["o01-connections", "c"],
  ["o01-team", "t"]
];

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function () {
    "use strict";
    const D: AppData = shared.DATA || (shared.DATA = { criteria: [], people: [] });
    if (!Array.isArray(D.people)) D.people = [];
    const NEED0 = { title: "", client: "", unit: "", deadline: "", limit: "", received: "", text: "" },
      DN = () => D.need || NEED0;
    const HOME0 = {
      member: "",
      campaigns: [],
      accounts: [],
      replies_waiting: 0,
      inbox_waiting: 0
    };
    const P = D.people,
      H = D.home || HOME0,
      T = TEAM,
      SC = shared.SCREENS || {};
    const ESCAPES: { [c: string]: string } = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
    const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, c => ESCAPES[c]);
    const qs = new URLSearchParams(location.search);
    const MAC = /Mac|iP(hone|ad)/.test(navigator.platform),
      MODK = MAC ? "⌘" : "Ctrl";
    if (qs.get("still") === "1") document.documentElement.classList.add("still");
    const ic = (n: string, c = "") => `<i data-lucide="${n}" class="ic ${c}"></i>`;
    const kbd = (k: string) =>
      `<span class="kbds">${k
        .split(" ")
        .map(x => `<kbd>${x === "mod" ? MODK : esc(x)}</kbd>`)
        .join("")}</span>`;
    const city = (p: Person | Pick<Person, "location">) => String(p.location || "").split(",")[0];
    /* a person's picture: the https address a people search gave (picture), else a sample person's file (img); the letters stay under it,
   and for good when it does not load. No referrer: the picture's host is not told which page shows it. */
    const img = (p: Person) =>
      /^https:\/\//i.test(String(p.picture))
        ? String(p.picture)
        : "../../_data/img/" +
          encodeURIComponent(
            String(p.img || "")
              .split("/")
              .pop() ?? ""
          );
    const av = (p: Person, s = 32) =>
      `<span class="av" style="--s:${s}px">${esc(p.initials)}${p.picture ? `<img src="${esc(img(p))}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}</span>`;
    /* a person's stage is kept under a fixed key (KW.KEY); a screen draws KW.stageOf(key) */
    const KW = APPWORDS;
    const stage = (p: Person) =>
      p.skipped
        ? "Skipped"
        : !p.kept
          ? "To review"
          : !p.stage || KW.key(p.stage) === KW.KEY.sourced
            ? "Kept"
            : KW.key(p.stage);
    const ring = (p: Person | Pick<Person, "score">, s = 34) =>
      `<span class="ring" style="--s:${s}px;--v:${p.score ?? 0}"${p.score == null ? ` data-tip="No score yet"` : ""}><b>${p.score ?? "–"}</b></span>`;
    const first = (p: Person) => p.short.split(" ")[0];
    const idx = (p: Person) => P.indexOf(p);
    const NEEDS = () =>
      !T
        ? []
        : [
            ...H.campaigns.map((c, i) => ({
              ...c,
              own: T.owners[i].map(j => T.members[j]),
              closes: i === 0 ? DN().deadline : "",
              team: T.name,
              mine: T.owners[i].includes(0)
            })),
            ...T.extra.map(c => ({
              ...c,
              own: c.owners.map(j => T.members[j]),
              team: T.name,
              mine: c.owners.includes(0)
            }))
          ];

    /* ---------- state ---------- */
    const known = (v: string | null) => (v && SC[v] ? v : HOME),
      stateOf = (v: string, state: string | null) => {
        const all = SC[v]?.states || [[""]];
        return all.find(x => x[0] === state)?.[0] ?? all[0][0];
      };
    const S: AppState = { view: known(qs.get("view")), state: "", arg: qs };
    S.state = stateOf(S.view, qs.get("state"));

    /* ---------- the side bar and the top bar ---------- */
    /* The brand comes from the settings through the boot read (ui/words.ts: APPBRAND): its logo when the settings name one, else
   the product's mark (drawn by the brand's own file into [data-brand-mark]); the product's name beside it. */
    const BR = () => APPBRAND || { name: "", logo: null };
    /* The product's own name with no logo of the settings: the whole logo, the mark and the word in its own lettering
   ([data-brand-lockup]), and no typed name beside it. Another name: the mark and that name, typed. */
    const ownBrand = () => !BR().logo && BR().name === "Moonshine";
    const logo = () =>
      BR().logo
        ? `<img class="logo" src="${esc(BR().logo)}" alt="${esc(BR().name)}">`
        : ownBrand()
          ? `<span class="lockup" data-brand-lockup role="img" aria-label="${esc(BR().name)}"></span>`
          : `<span class="logo mark" data-brand-mark aria-hidden="true"></span>`;
    const prodName = () => (ownBrand() ? "" : `<span class="prod" data-brand-name>${esc(BR().name)}</span>`);
    /* Real mode (app/ui/data.ts, O01ME): the signed-in person from the server, and "No team yet" when no team is known. data.ts rewrites
   the [data-me-*] parts when the team read of CRM answers. Sample mode: the sample person of the data file. */
    const meSub = () => {
      const M = O01ME;
      const R0 = APPWORDS ? APPWORDS.role("recruiter") : "";
      return M
        ? M.team
          ? `${esc(M.role || R0)} · ${esc(M.team)}${/\bteam$/i.test(M.team) ? "" : " team"}`
          : M.role
            ? `${esc(M.role)} · No team yet`
            : "No team yet"
        : `${esc(R0)} · ${esc(T.name)} team`;
    };
    /* The person chip. With a session in the page (the store's start read named a person) it is a button that opens the account menu
   (ui/shell.ts, the chip's events); with none (a test opening, the store off) it is plain: no button, no chevrons. */
    const meLive = () => !!(AppStore && !AppStore.off && typeof AppStore.me === "function" && AppStore.me());
    const meIn = () =>
      `<span class="av self" style="--s:28px" data-me-ini>${esc((H.member || "?")[0])}</span><span class="t"><b data-me-name>${esc(H.member)}</b><small data-me-sub title="${meSub()}">${meSub()}</small></span>`;
    const me = () =>
      meLive()
        ? `<button type="button" class="me" data-me-menu aria-haspopup="menu" aria-expanded="false" aria-label="Account of ${esc(H.member)}">${meIn()}${ic("chevrons-up-down")}</button>`
        : `<div class="me plain">${meIn()}</div>`;
    /* ui/shell.ts fills the menu */
    const navHTML = () => `<aside class="side">
    <div class="brand">${logo()}${prodName()}<button class="ib" data-act="collapse" data-tip="Collapse  [">${ic("panel-left")}</button></div>
    <button class="sfield" data-act="cmd">${ic("search")}<span>Search or run…</span>${kbd("mod K")}</button>
    <nav class="nav"></nav>
    <div class="sfoot">${me()}</div>
  </aside>`;
    const topHTML = (sc: Screen) =>
      `<div class="crumbs">${ic(sc.icon || "square", "lead")}${sc.crumbs ? sc.crumbs(K, S.state) : `<b>${esc(sc.title)}</b>`}</div>${sampleTag()}<div class="tacts"><button class="ib" data-act="help" data-tip="Shortcuts  ?">${ic("keyboard")}</button><span class="vsep"></span>${sc.acts ? sc.acts(K, S.state) : ""}</div>`;
    const sbCollapse = () => {
      const on = must(document, "#app", HTMLElement).classList.toggle("collapsed");
      if (APPSIDEBAR) APPSIDEBAR.keepCollapsed(on);
    };

    /* ---------- the search box: pages, what can be done, people (ui/shell.ts adds the needs and the clients) ---------- */
    const CMDS = (): CmdRow[] => [
      ...PAGES.filter(([v]) => SC[v]).map(([v, letter]) => ({
        group: "Go to",
        label: SC[v].title,
        icon: SC[v].icon || "square",
        keys: `G ${letter.toUpperCase()}`,
        run: () => go(v)
      })),
      { group: "Do", label: "New need", icon: "plus", keys: "N", run: () => go("o01-newneed") },
      { group: "Do", label: "Keyboard shortcuts", icon: "keyboard", keys: "?", run: () => toggleHelp(true) },
      ...P.map(p => ({
        group: "People",
        label: p.short,
        icon: "user",
        keys: "",
        run: () => go("o01-person", `p=${idx(p)}`),
        person: p
      }))
    ];
    let cmdOpen = false,
      cmdI = 0,
      cmdL: CmdRow[] = [];
    function cmdList(text: string) {
      const q = text.toLowerCase();
      cmdL = CMDS()
        .filter(c => !q || `${c.label} ${c.group} ${c.person?.current ?? ""}`.toLowerCase().includes(q))
        .slice(0, 14);
      cmdI = Math.min(cmdI, Math.max(0, cmdL.length - 1));
      let g = "";
      must(document, "#cl", HTMLElement).innerHTML =
        cmdL
          .map(
            (c, i) =>
              `${c.group !== g ? `<div class="cg">${(g = c.group)}</div>` : ""}<div class="co ${i === cmdI ? "on" : ""}" data-ci="${i}">${c.person ? av(c.person, 22) : `<span class="tile sm t-soft">${ic(c.icon)}</span>`}<span>${esc(c.label)}</span>${c.person ? `<small class="muted">${esc(c.person.current)}</small>` : ""}<span class="sp"></span>${c.keys ? kbd(c.keys) : ""}</div>`
          )
          .join("") || `<div class="empty">Nothing matches.</div>`;
      icons();
    }
    const SHORT: [string, [string, string][]][] = [
      [
        "Everywhere",
        [
          ["mod K", "Search and commands"],
          ...PAGES.filter(([v]) => SC[v]).map(([v, l]): [string, string] => [
            `G ${l.toUpperCase()}`,
            `Go to ${SC[v].title}`
          ]),
          ["N", "New need"],
          ["/", "Find a person"],
          ["[", "Collapse the menu"],
          ["?", "This list"],
          ["Esc", "Close what is open"]
        ]
      ],
      [
        "On a person of a need",
        [
          ["J K", "Next and previous person"],
          ["S", "Select"],
          ["X", "Skip"]
        ]
      ],
      [
        "In the Inbox",
        [
          ["J K", "Next and previous conversation"],
          ["/", "Find a person"],
          ["R", "Write a reply"],
          ["U", "Use the draft"],
          ["E", "Done"],
          ["P", "Show the profile"]
        ]
      ]
    ];
    const overlays =
      () => `<div class="ov" id="cmd"><div class="cmd"><div class="ci">${ic("search")}<input id="cmdq" placeholder="Search people, or type a command…" autocomplete="off" spellcheck="false">${kbd("Esc")}</div><div class="cl" id="cl"></div><div class="cf"><span>${kbd("↑")}${kbd("↓")} move</span><span>${kbd("↵")} run</span><span class="sp"></span><span>${kbd("mod K")} open anywhere</span></div></div></div>
  <div class="ov" id="help"><div class="sheet"><div class="sh"><b>${ic("keyboard")}Keyboard shortcuts</b><button class="ib" data-act="help">${ic("x")}</button></div><div class="sg">${SHORT.map(([t, l]) => `<div><h5>${t}</h5>${l.map(([k, d]) => `<div class="sr"><span>${d}</span>${kbd(k)}</div>`).join("")}</div>`).join("")}</div></div></div>
  <div class="pop" id="pop"></div><div class="toast" id="toast"></div>`;
    let toastT: ReturnType<typeof setTimeout> | undefined;
    function toast(t: string, undo?: unknown) {
      const el = must(document, "#toast", HTMLElement);
      el.innerHTML = `<span>${esc(t)}</span>${undo ? `<button data-act="undo">Undo${kbd("Z")}</button>` : ""}`;
      el.classList.add("on");
      clearTimeout(toastT);
      toastT = setTimeout(() => el.classList.remove("on"), 2600);
    }
    /* The upward placement (the account menu of the person chip): ABOVE the anchor, left edges aligned, 6 px between, as wide as the anchor
   with a minimum of 220 px, never outside the window. The width rides on the content's own box. */
    function popUp(anchor: Element, html: string, k?: string) {
      const el = must(document, "#pop", HTMLElement),
        r = anchor.getBoundingClientRect(),
        W = Math.min(Math.max(220, Math.round(r.width)), innerWidth - 16);
      el.dataset.k = k || "";
      el.innerHTML = `<div class="pop-up" style="width:${W - 14}px">${html}</div>`;
      el.classList.add("on");
      icons();
      popUpAt(anchor);
    }
    /* placed again after its content changed: the bottom edge stays 6 px above the anchor, the menu grows upward */
    function popUpAt(anchor: Element) {
      const el = must(document, "#pop", HTMLElement),
        r = anchor.getBoundingClientRect(),
        w = el.offsetWidth,
        h = el.offsetHeight;
      el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
      el.style.top = Math.max(8, Math.min(r.top - 6 - h, innerHeight - h - 8)) + "px";
    }
    const closePop = () => must(document, "#pop", HTMLElement).classList.remove("on");

    /* ---------- draw ---------- */
    const icons = () => window.lucide && window.lucide.createIcons({ attrs: { "stroke-width": 1.75 } });
    const LIVE = liveScreen();
    function drawView() {
      const sc = SC[S.view];
      if (!sc) return; /* a test page with no screens draws the frame alone */
      if (LIVE.draw(K, sc.view)) must(document, "#top", HTMLElement).innerHTML = topHTML(sc);
      qsa(document, ".side .ni").forEach(n => n.classList.toggle("on", n.dataset.go === (sc.nav || S.view)));
      icons();
    }
    function show(v: string, arg: URLSearchParams, state: string | null) {
      if (S.view !== v || state != null) S.state = stateOf(v, state);
      S.view = v;
      S.arg = arg;
      closePop();
      drawView();
    }
    /* what a test opened the page with stays in the address on every move between screens */
    const kept = ["nostore", "nopdl", "store"].flatMap(k => {
      const v = qs.get(k);
      return v && /^[a-z0-9-]{1,20}$/.test(v) ? [`&${k}=${v}`] : [];
    });
    function go(v: string, arg = "") {
      if (!SC[v]) return;
      /* a move to another screen adds a step to the browser history, so Back returns to the screen before; the same screen replaces its own step */
      history[S.view !== v ? "pushState" : "replaceState"](
        null,
        "",
        `${location.pathname}?view=${v}${arg ? `&${arg}` : ""}${kept.join("")}`
      );
      show(v, new URLSearchParams(arg), null);
    }
    /* Back and Forward of the browser: draw the screen the address names, without adding a step */
    window.addEventListener("popstate", () => {
      const q = new URLSearchParams(location.search),
        v = q.get("view"),
        state = q.get("state");
      if (!v || !SC[v]) return;
      ["view", "nostore", "nopdl", "store", "state"].forEach(k => q.delete(k));
      show(v, q, state);
    });
    function toggleCmd(on = !cmdOpen) {
      cmdOpen = on;
      must(document, "#cmd", HTMLElement).classList.toggle("open", on);
      if (!on) return;
      cmdI = 0;
      const box = must(document, "#cmdq", HTMLInputElement);
      box.value = "";
      cmdList("");
      box.focus();
    }
    const helpOpen = () => must(document, "#help", HTMLElement).classList.contains("open");
    const toggleHelp = (on = !helpOpen()) => must(document, "#help", HTMLElement).classList.toggle("open", on);
    function run(i: number) {
      const c = cmdL[i];
      toggleCmd(false);
      c?.run();
    }

    /* ---------- events ---------- */
    const ACTS: { [act: string]: () => void } = {
      cmd: () => toggleCmd(true),
      help: () => toggleHelp(),
      collapse: sbCollapse
    };
    document.addEventListener("click", e => {
      const line = near(e, "[data-ci]"),
        act = ACTS[near(e, "[data-act]")?.dataset.act ?? ""],
        link = near(e, "[data-go]");
      if (line) return run(Number(line.dataset.ci));
      if (act) return act();
      if (link) return go(link.dataset.go ?? "", link.dataset.arg);
      if (!near(e, "#pop")) closePop();
      if (hit(e, "#cmd")) toggleCmd(false);
      if (hit(e, "#help")) toggleHelp(false);
    });
    document.addEventListener("input", e => {
      const box = field(e, "#cmdq");
      if (!box) return;
      cmdI = 0;
      cmdList(box.value);
    });
    let afterG = 0; /* when G was pressed: the next key names a page */
    const KEYS: { [key: string]: (e: KeyboardEvent) => void } = {
      "g": () => (afterG = Date.now()),
      "/": e => {
        e.preventDefault();
        if (S.view !== "o01-people") go("o01-people");
      },
      "?": () => toggleHelp(),
      "n": () => go("o01-newneed"),
      "c": () => go("o01-newneed"),
      "[": sbCollapse
    };
    document.addEventListener("keydown", e => {
      const tg = e.target instanceof HTMLElement ? e.target : null,
        typing = /INPUT|TEXTAREA|SELECT/.test(tg?.tagName ?? "") || !!tg?.isContentEditable,
        mod = e.metaKey || e.ctrlKey,
        k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (mod && k === "k") {
        e.preventDefault();
        return toggleCmd();
      }
      if (k === "Escape") {
        if (cmdOpen) return toggleCmd(false);
        if (helpOpen()) return toggleHelp(false);
        if (must(document, "#pop", HTMLElement).classList.contains("on")) return closePop();
        if (typing) tg?.blur();
        return;
      }
      if (cmdOpen) {
        if (k === "ArrowDown" || k === "ArrowUp") {
          e.preventDefault();
          cmdI = Math.max(0, Math.min(cmdL.length - 1, cmdI + (k === "ArrowDown" ? 1 : -1)));
          cmdList(must(document, "#cmdq", HTMLInputElement).value);
          one(document, ".co.on")?.scrollIntoView({ block: "nearest" });
        }
        if (k === "Enter") run(cmdI);
        return;
      }
      /* a window over the page has the keys to itself */
      if (typing || mod || e.altKey || one(document, "dialog:modal")) return;
      if (Date.now() - afterG < 900) {
        afterG = 0;
        const page = PAGES.find(([, letter]) => letter === k);
        if (page) go(page[0]);
        return;
      }
      if (SC[S.view]?.key?.(k, e, K) === true) return;
      KEYS[k]?.(e);
    });

    /* ---------- the kit handed to each screen ---------- */
    const K: App = (APP = {
      D,
      P,
      H,
      T,
      S,
      esc,
      ic,
      kbd,
      av,
      ring,
      city,
      first,
      idx,
      stage,
      NEEDS,
      toast,
      popUp,
      popUpAt,
      closePop,
      go,
      icons,
      arg: n => S.arg.get(n),
      state: () => S.state,
      setState: s => {
        S.state = s;
        drawView();
      },
      redraw: () => drawView()
    });

    /* ---------- boot ---------- */
    const app = must(document, "#app", HTMLElement);
    app.className = "app nav-side table-rows";
    app.innerHTML = `${navHTML()}<div class="main"><div class="top" id="top"></div><div class="view" id="view"></div></div>${overlays()}`;
    drawView();
  })();
}
