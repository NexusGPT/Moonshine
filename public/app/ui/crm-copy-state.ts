/* How the copy of the CRM stands, on any screen: what is drawn for each state (copyView), and starting and following one
   (copyFollower). Used by the CRM's row on Connections. The server judges the state (GET /api/v3/crm-sync, its copy field:
   server/app/crm-copy/copy-state.ts); nothing here works it out, so no two screens can say something else. No screen is imported:
   the page hands over how it is drawn again and whether it is still on screen. */
import type { CopyState } from "../../../src/contracts/setup.ts";
import type { RowKit } from "./connector-row.ts";
import { AppStore } from "./store.ts";
import { APPBRAND } from "./words.ts";

/** unread: its progress could not be read for 30 seconds; null: not known yet, or no CRM is connected */
export type CopySeen = CopyState | "unread" | null;
type ViewGiven = { /** of the CRM */ account: string | null /** the name of this app */; product: string };
export type CopyView = {
  /** HTML, for the tile */
  icon: string;
  /** the colour of the tile: plain, good, warn or bad */
  tone: string;
  /** what the eye reads beside the tile: plain text, "" when the icon says it all */
  words: string;
  /** what the icon says, for who cannot see it; "" when the words say it */
  said: string;
  act: "copy" | "reconnect" | "read" | null;
  /** the act is the next thing to do: a black button. Once a copy was whole, copying again can wait */
  main: boolean;
};

/** The words of the button of each act. */
export const COPY_ACTS = { copy: "Copy now", reconnect: "Reconnect", read: "Try again" };
const peopleWords = (n: number) => (n ? `${n.toLocaleString("en")} ${n === 1 ? "person" : "people"}` : "");

/** What to draw for a state of the copy. */
export function copyView(K: Pick<RowKit, "ic">, copy: CopySeen, given: ViewGiven): CopyView {
  const wait = (icon: string, words: string, act: CopyView["act"]) => {
    return { icon: K.ic(icon), tone: "warn", words, said: "", act, main: true };
  };
  if (!copy) return { icon: K.ic("database"), tone: "plain", words: "", said: "", act: null, main: false };
  if (copy === "unread") return wait("cloud-off", `${given.product} did not answer.`, "read");
  switch (copy.state) {
    case "none":
      return { icon: K.ic("database"), tone: "plain", words: "", said: "Nothing copied yet", act: "copy", main: true };
    case "copying": {
      const words = peopleWords(copy.people);
      return { icon: `<i class="o01cx-spin"></i>`, tone: "plain", words, said: "Copying", act: null, main: false };
    }
    case "whole":
      return {
        icon: K.ic("check"),
        tone: "good",
        words: given.account ?? "",
        said: "Copied",
        act: "copy",
        main: false
      };
    case "partial":
      return wait("circle-alert", "Copied in part", "copy");
    case "stopped":
      return wait("circle-alert", "The copy stopped.", "copy");
    case "refused":
      return { ...wait("key-round", "Key refused", "reconnect"), tone: "bad" };
  }
}
/** The words beside the tile. The figure of a running copy is written into them, in place, by the follower. */
export const copyWords = (K: Pick<RowKit, "esc">, v: CopyView) =>
  `${v.said ? `<span class="ck-sr o01cx-cps">${K.esc(v.said)} </span>` : ""}<span class="o01cx-cpw" data-copy-people>${K.esc(v.words)}</span>`;

/** The whole line: the tile, the words and the button, whose data-cx-copy names its act. */
export const copyLine = (K: Pick<RowKit, "esc">, v: CopyView) =>
  `<div class="o01cx-copy" tabindex="-1"><span class="o01cx-cpt ${v.tone}">${v.icon}</span>${copyWords(K, v)}${v.act ? `<button class="o01cx-btn${v.main ? " pri" : ""}" data-cx-copy="${v.act}">${COPY_ACTS[v.act]}</button>` : ""}</div>`;

/** The copy, seen with the last test of the CRM's key: one that passed since the copy was refused works, and the copy only stopped. */
export const copySince = (copy: CopySeen, testedAt: string | null | undefined): CopySeen =>
  copy && copy !== "unread" && copy.state === "refused" && Date.parse(testedAt ?? "") > Date.parse(copy.at ?? "")
    ? { ...copy, state: "stopped" }
    : copy;

/* ---------- what the server answers ---------- */
type Listed = { read?: number; written?: number; failed?: number };
type CopyAnswer = {
  available?: boolean;
  copy?: { state?: string; people?: number; at?: string | null } | null;
  last?: { progress?: { objects?: { [list: string]: Listed | string | null } } | null } | null;
} | null;
/** The last copy that ended, for the History: when, how, and what it did with each list, in words. */
type LastCopy = { at: string; how: string; lists: string };
const HOW: { [state: string]: string } = { whole: "copied", partial: "copied in part" };

const COPY_URL = "/api/v3/crm-sync";
const COPY_STATES = ["none", "copying", "whole", "partial", "stopped", "refused"] as const;
/** The state in an answer; undefined when the answer is not one. */
function stateIn(j: CopyAnswer): CopyState | null | undefined {
  if (j?.available === false) return null;
  const state = COPY_STATES.find(s => s === j?.copy?.state),
    people = j?.copy?.people;
  return state && typeof people === "number" ? { state, people, at: j?.copy?.at ?? null } : undefined;
}
function listsIn(j: CopyAnswer) {
  const lists: string[] = [];
  for (const [name, l] of Object.entries(j?.last?.progress?.objects ?? {})) {
    if (!l || typeof l !== "object") continue;
    const figures = (["read", "written", "failed"] as const).map(f => `${Number(l[f] ?? 0).toLocaleString("en")} ${f}`);
    lists.push(`${name.slice(0, 1).toUpperCase()}${name.slice(1)}: ${figures.join(", ")}.`);
  }
  return lists.join(" ");
}

/* ---------- a start that was refused ---------- */
/* The server keeps no run of it, so the page remembers: it reads as a copy that stopped until one starts */
let startRefused = false;
const REFUSED = "app.connections.copy";
/** Before the page is read again: the next one still says that the copy did not start. */
export const keepRefusedStart = () => {
  if (startRefused) sessionStorage.setItem(REFUSED, "1");
};
function takeRefusedStart() {
  if (!sessionStorage.getItem(REFUSED)) return;
  sessionStorage.removeItem(REFUSED);
  startRefused = true;
}

/* ---------- said to a screen reader ---------- */
/** Says it once. The place is outside the screens, which are drawn again as a whole: words in there would be read out each time. */
function tell(role: "status" | "alert", words: string) {
  for (const r of ["status", "alert"]) {
    let place = document.querySelector(`[data-copy-told="${r}"]`);
    if (!place) {
      place = document.createElement("p");
      place.className = "ck-sr";
      place.setAttribute("role", r);
      place.setAttribute("data-copy-told", r);
      document.body.append(place);
    }
    place.textContent = r === role ? words : "";
  }
}

const EACH = 1000,
  GIVE_UP = 30_000;
/**
 * One page's view of the copy. follow() each time the page is drawn: it asks once, then each second while a copy runs. leave() when
 * the page is opened anew, or left; one that is not here any more stops by itself.
 */
export function copyFollower(page: { redraw: () => void; here: () => boolean }) {
  let copy: CopySeen = null,
    last: LastCopy | null = null,
    following = false,
    /* the answer of an earlier turn is not listened to */
    turn = 0,
    next: ReturnType<typeof setTimeout> | undefined,
    silence: ReturnType<typeof setTimeout> | undefined;
  takeRefusedStart();

  /** Its button goes while a copy runs and is back when it ends: the focus waits there, not at the top of the page. */
  function redraw() {
    const held = document.activeElement?.closest(".o01cx-copy");
    page.redraw();
    const line = held && (document.querySelector(".o01cx-copy button") ?? document.querySelector(".o01cx-copy"));
    if (line && "focus" in line && typeof line.focus === "function") line.focus({ preventScroll: true });
  }
  const isCopying = (c: CopySeen) => !!c && c !== "unread" && c.state === "copying";
  /** Its words, or its figure alone, which is written in its place: the page is not drawn again each second. */
  function show(c: CopySeen) {
    const before = copy;
    copy = c;
    const v = copyView({ ic: () => "" }, c, { account: null, product: APPBRAND?.name ?? "The app" });
    if (!isCopying(before)) return redraw();
    if (isCopying(c)) {
      const places = document.querySelectorAll("[data-copy-people]");
      for (const p of places) p.textContent = v.words;
      if (!places.length) redraw();
      return;
    }
    if (c === "unread" || v.tone === "warn" || v.tone === "bad") tell("alert", v.words);
    else if (c) tell("status", ["Copied", peopleWords(c.people)].filter(Boolean).join(": "));
    redraw();
  }
  const spinning = (): CopyState => ({ state: "copying", people: 0, at: null });
  function leave() {
    following = false;
    turn++;
    clearTimeout(next);
    clearTimeout(silence);
    silence = undefined;
  }
  async function ask() {
    if (!page.here()) return leave();
    const mine = turn;
    silence ??= setTimeout(() => {
      leave();
      following = true; /* it waits for "Try again" */
      show("unread");
    }, GIVE_UP);
    let j: CopyAnswer = null;
    try {
      const r = await fetch(COPY_URL);
      if (r.ok) j = await r.json();
    } catch {
      /* no answer: asked again below */
    }
    if (mine !== turn) return;
    let c = stateIn(j);
    if (c === undefined) {
      if (!isCopying(copy) || (copy && copy !== "unread" && copy.people)) show(spinning());
      next = setTimeout(ask, EACH);
      return;
    }
    clearTimeout(silence);
    silence = undefined;
    if (c?.state === "copying") {
      startRefused = false;
      next = setTimeout(ask, EACH);
    } else if (c?.at) last = { at: c.at, how: HOW[c.state] ?? "the copy stopped", lists: listsIn(j) };
    if (c && startRefused) c = { ...c, state: "stopped" };
    show(c);
  }
  return {
    now: () => copy,
    last: () => last,
    /** Copies now. A start that was refused reads as a copy that stopped. */
    async start() {
      if (isCopying(copy) || AppStore?.off) return;
      leave();
      following = true;
      const mine = turn;
      tell("status", "Copying");
      show(spinning());
      let j: { started?: boolean; reason?: string } | null = null;
      try {
        const r = await fetch(`${COPY_URL}/start`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "manual" })
        });
        j = await r.json();
      } catch {
        /* no answer: it did not start */
      }
      startRefused = !j?.started && j?.reason !== "already-running";
      if (mine !== turn) return;
      if (startRefused) show({ state: "stopped", people: 0, at: null });
      else ask();
    },
    /** "Try again": its progress is read again. The key is not tested. */
    again() {
      leave();
      following = true;
      tell("status", "Copying");
      show(spinning());
      ask();
    },
    follow() {
      if (following) return;
      following = true;
      next = setTimeout(ask, 0);
    },
    leave
  };
}
