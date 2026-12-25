/* How the copy of the CRM stands, on any screen: what is drawn for each state (copyView), and starting and following one
   (copyFollower). Used by the CRM's row on Connections. The server judges the state (GET /api/v3/crm-sync, its copy field:
   server/app/crm-copy/copy-state.ts); nothing here works it out, so no two screens can say something else. No screen is imported:
   the page hands over how it is drawn again and whether it is still on screen. */
import type { CopyState } from "../../../src/contracts/setup.ts";
import type { Said } from "./not-connected.ts";
import { APPBOOT, AppStore } from "./store.ts";
import { APPBRAND } from "./words.ts";

/** unread: its progress could not be read for 30 seconds; null: not known yet, or no CRM is connected */
export type CopySeen = CopyState | "unread" | null;
export type CopyView = {
  icon: string;
  /** the colour of the icon: "" for a plain one */
  tone: "" | "good" | "warn" | "bad";
  /** what the eye reads beside the icon; "" when the icon says it all */
  words: string;
  /** what the icon says, for who cannot see it; "" when the words say it */
  said: string;
  /** a copy runs: its button waits, and keeps the focus */
  busy: boolean;
  act: "copy" | "reconnect" | "read" | null;
  /** the act is the next thing to do. Once a copy was whole, copying again can wait */
  main: boolean;
};

/** The words of the button of each act. */
export const COPY_ACTS = { copy: "Copy now", reconnect: "Reconnect", read: "Try again" };
const peopleWords = (n: number) => (n ? `${n.toLocaleString("en")} ${n === 1 ? "person" : "people"}` : "");

const QUIET: CopyView = { icon: "database", tone: "", words: "", said: "", busy: false, act: null, main: false };
/** What to draw for a state of the copy. */
export function copyView(copy: CopySeen, product: string): CopyView {
  const wait = (icon: string, words: string, act: CopyView["act"]): CopyView => ({
    ...QUIET,
    icon,
    tone: "warn",
    words,
    act,
    main: true
  });
  if (!copy) return QUIET;
  if (copy === "unread") return wait("cloud-off", `${product} did not answer.`, "read");
  switch (copy.state) {
    case "none":
      return { ...QUIET, said: "Nothing copied yet", act: "copy", main: true };
    case "copying":
      return { ...QUIET, icon: "loader", words: peopleWords(copy.people), said: "Copying", busy: true, act: "copy" };
    case "whole":
      return { ...QUIET, icon: "check", tone: "good", words: "Copied", act: "copy" };
    case "partial":
      return wait("circle-alert", "Copied in part", "copy");
    case "stopped":
      return wait("circle-alert", "The copy stopped.", "copy");
    case "refused":
      return { ...wait("key-round", "Key refused", "reconnect"), tone: "bad" };
  }
}

/** The same as one line to read, with the one act; an administrator's act is not offered to a member. */
export function copySaid(v: CopyView, admin: boolean, does: { start: () => void; again: () => void }): Said {
  const words = v.busy ? ["Copying", v.words].filter(Boolean).join(" ") : v.words || v.said;
  const said: Said = { icon: v.icon, tone: v.tone, words };
  if (!v.act || (v.act === "reconnect" && !admin)) return said;
  const says = COPY_ACTS[v.act];
  if (v.act === "reconnect") return { ...said, act: { says, name: "Reconnect CRM", connect: "crm" } };
  return { ...said, act: { says, busy: v.busy, press: v.act === "read" ? does.again : does.start } };
}

/** Whether a person sees "Stop" on a running copy: the server lets only an administrator stop the night's. */
export const mayStop = (run: { kind?: string | null }, admin = APPBOOT?.app?.admin === true) =>
  admin || run.kind !== "nightly";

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

  const isCopying = (c: CopySeen) => !!c && c !== "unread" && c.state === "copying";
  function show(c: CopySeen) {
    const before = copy;
    copy = c;
    if (isCopying(before) && !isCopying(c)) {
      const v = copyView(c, APPBRAND?.name ?? "The app");
      if (v.tone === "warn" || v.tone === "bad") tell("alert", v.words);
      else if (c && c !== "unread") tell("status", ["Copied", peopleWords(c.people)].filter(Boolean).join(": "));
    }
    /* a figure that did not move is not worth a drawing */
    if (JSON.stringify(before) !== JSON.stringify(c) || !isCopying(c)) page.redraw();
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
      takeRefusedStart();
      next = setTimeout(ask, 0);
    },
    leave
  };
}
