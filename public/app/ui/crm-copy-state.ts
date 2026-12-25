/* How the copy of the CRM stands, on any screen: what is drawn for each state (copyView), who it kept although the CRM no longer
   lists them (lineView, for the CRM's row and Home), and starting and following one (copyFollower). The server judges the state (GET /api/v3/crm-sync, its copy field:
   server/app/crm-copy/copy-state.ts); nothing here works it out, so no two screens can say something else. No screen is imported:
   the page hands over how it is drawn again and whether it is still on screen. */
import type { CopyEnded, CopyState } from "../../../src/contracts/setup.ts";
import type { Said } from "./not-connected.ts";
import { APPBOOT, AppStore } from "./store.ts";
import { readPageAgain } from "./typing.ts";
import { when } from "./when.ts";
import { APPBRAND } from "./words.ts";

/** unread: its progress could not be read for 30 seconds; null: not known yet, or no CRM is connected */
export type CopySeen = CopyState | "unread" | null;
export type Hold = NonNullable<CopyState["hold"]>;
/** The words of a copy; with hold, the button that asks before it removes them (held.tsx), after the act when there is one. */
export type CopySaid = Said & { hold?: Hold };
export type CopyView = {
  icon: string;
  /** the colour of the icon: "" for a plain one */
  tone: "" | "good" | "warn" | "bad";
  /** what the eye reads beside the icon; "" when the icon says it all */
  words: string;
  /** the beginning of the words, in the colour of the icon */
  lead?: string;
  /** what the icon says, for who cannot see it; "" when the words say it */
  said: string;
  /** a copy runs: its button waits, and keeps the focus */
  busy: boolean;
  act: "copy" | "reconnect" | "change" | "remove" | "read" | null;
  /** the act is an administrator's: a member reads the words, with no button */
  admins?: boolean;
  /** with remove: who would go */
  hold?: Hold;
  /** the act is the next thing to do. Once a copy was whole, copying again can wait */
  main: boolean;
};

/** The words of the button of each act. */
export const COPY_ACTS = {
  copy: "Copy now",
  reconnect: "Reconnect",
  change: "Change",
  remove: "Remove them",
  read: "Try again"
};
const figure = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
const counted = (n: number, one: string, many: string) => (n ? figure(n, one, many) : "");
const peopleWords = (n: number) => counted(n, "person", "people");
const LISTS = [
  ["people", "person", "people"],
  ["clients", "client", "clients"],
  ["requests", "request", "requests"]
] as const;
/** "245 people and 12 clients" */
export const holdWords = ({ people, clients }: Hold) =>
  [peopleWords(people), counted(clients, "client", "clients")].filter(Boolean).join(" and ");

const QUIET: CopyView = { icon: "database", tone: "", words: "", said: "", busy: false, act: null, main: false };
const sentence = (words: string) => words.slice(0, 1).toUpperCase() + words.slice(1);
/** What a copy brought is said after when it was. */
const withFigures = (words: string, lines: CopyState["lines"]) =>
  lines ? `${words}. ${LISTS.map(([list, one, many]) => figure(lines[list], one, many)).join(", ")}.` : words;
/** The words of a copy that is not whole, then when the last whole one was; without it when there never was one. */
const sinceWhole = (words: string, { whole }: CopyState) =>
  whole ? `${words.replace(/\.$/, "")}. Last full copy ${when(whole)}.` : words;
/** What the CRM did not give; null when it refused the key itself. */
const lacking = ({ missing = [] }: CopyState, service: string) =>
  missing.length
    ? `${sentence(service)} needs ${missing.length === 1 ? "one more permission" : `${missing.length} more permissions`}: ${missing.join(", ")}.`
    : null;
const at = (words: string, hour: string | null) => [words, when(hour)].filter(Boolean).join(" ");
/** What to draw for a state of the copy. service: the CRM, in the middle of a sentence. */
export function copyView(copy: CopySeen, product: string, service = "the CRM"): CopyView {
  if (!copy) return QUIET;
  /* what happened, then the last whole copy */
  const wait = (icon: string, lead: string, act: CopyView["act"]): CopyView => ({
    ...QUIET,
    icon,
    tone: "warn",
    lead,
    words: copy === "unread" ? lead : sinceWhole(lead, copy),
    act,
    main: true
  });
  if (copy === "unread") return wait("cloud-off", `${product} did not answer.`, "read");
  switch (copy.state) {
    case "none":
      return { ...QUIET, said: "Nothing copied yet", act: "copy", main: true };
    case "copying":
      return { ...QUIET, icon: "loader", words: peopleWords(copy.people), said: "Copying", busy: true, act: "copy" };
    case "whole": {
      const lead = at("Copied", copy.at);
      const words = withFigures(lead, copy.lines);
      const daily = copy.daily ? `${words.replace(/\.$/, "")}. Copied again each day.` : words;
      return { ...QUIET, icon: "check", tone: "good", lead, words: daily, act: "copy" };
    }
    case "partial":
      return wait("circle-alert", at("Copied in part", copy.at), "copy");
    case "stopped":
      return wait("circle-alert", "The copy stopped.", "copy");
    case "waiting":
      return wait(copy.why === "rate-limited" ? "clock" : "cloud-off", "Trying again.", "copy");
    case "refused":
      return {
        ...wait(copy.missing ? "lock" : "key-round", lacking(copy, service) ?? "Key refused", "reconnect"),
        tone: "bad",
        admins: true
      };
    case "group-gone": {
      /* a member is not told which one it was */
      const words = copy.group
        ? `The list ${copy.group} is no longer in ${service}.`
        : `The list to copy is no longer in ${service}. An administrator chooses another one.`;
      return { ...wait("circle-alert", words, "change"), tone: "bad", admins: true };
    }
  }
}

/** Whom the copy kept although the CRM no longer lists them; null when it kept nobody. An empty list offers no removal: its usual
    cause is a permission or a filter in the CRM. */
function keptView({ hold, empty }: CopyState): CopyView | null {
  const line = { ...QUIET, icon: "user-minus", tone: "warn", admins: true } as const;
  const none = (["people", "clients", "requests"] as const).find(list => empty?.[list]);
  if (empty && none)
    return {
      ...line,
      words: `The CRM lists no ${none}. Your ${empty[none].toLocaleString("en")} ${empty[none] === 1 ? "was" : "were"} kept.`,
      act: "copy"
    };
  if (!hold) return null;
  const fewer = [
    counted(hold.people, "fewer person", "fewer people"),
    counted(hold.clients, "fewer client", "fewer clients")
  ];
  return {
    ...line,
    words: `The CRM lists ${fewer.filter(Boolean).join(" and ")}. ${hold.clients ? "Nothing" : "Nobody"} was removed.`,
    act: "remove",
    hold
  };
}
/** The one line about the copy, where it is drawn once: the first cause that is true. A list of people, clients or requests says
    only how its copy went (copyView). */
export function lineView(copy: CopySeen, product: string, service?: string): CopyView {
  const ended = !!copy && copy !== "unread" && !["copying", "refused", "group-gone"].includes(copy.state);
  return (ended && keptView(copy)) || copyView(copy, product, service);
}

/** The same as one line to read, with the one act; an administrator's act is not offered to a member. */
export function copySaid(
  v: CopyView,
  admin: boolean,
  does: { start: () => void; again: () => void; change?: () => void }
): CopySaid {
  const words = v.busy ? ["Copying", v.words].filter(Boolean).join(" ") : v.words || v.said;
  const said: Said = { icon: v.icon, tone: v.tone, words, lead: v.busy ? undefined : v.lead };
  if (!v.act || (v.admins && !admin)) return said;
  /* the other way out is to mend the list in the CRM, and then to copy again */
  if (v.act === "remove") return { ...said, hold: v.hold, act: { says: COPY_ACTS.copy, press: does.start } };
  const says = COPY_ACTS[v.act];
  if (v.act === "reconnect") return { ...said, act: { says, name: "Reconnect CRM", connect: "crm" } };
  /* the page that holds the CRM's card opens its window itself */
  const to = does.change ? { press: does.change } : { connect: "crm" };
  if (v.act === "change") return { ...said, act: { says, name: "Change your CRM", ...to } };
  return { ...said, act: { says, busy: v.busy, press: v.act === "read" ? does.again : does.start } };
}

/**
 * What Home says of the copy, or null: the first that is true of a refused key, a list that is gone, who it kept, and a whole day with no whole copy.
 * A night's copy that ran is no news there, and neither is an outage before that day is over.
 * @param mine this page started the copy: its progress is said where it was pressed, and what went wrong with it
 * @param service the name of the CRM
 */
export function homeSaid(
  copy: CopySeen,
  admin: boolean,
  does: { start: () => void; again: () => void },
  mine = false,
  service = "the CRM"
): CopySaid | null {
  if (!copy) return null;
  const now = copy === "unread" ? null : copy;
  if (now?.state === "refused") {
    const lead = lacking(now, service) ?? `${sentence(service)} refused the key.`,
      words = sinceWhole(lead, now);
    return copySaid(
      { ...copyView(now, service), lead, words: admin ? words : `${words} An administrator connects it.` },
      admin,
      does
    );
  }
  if (now?.state === "group-gone") return copySaid(copyView(now, service, service), admin, does);
  const kept = now && now.state !== "copying" ? keptView(now) : null;
  if (kept) {
    const said = copySaid(kept, admin, does);
    return said.hold ? { ...said, act: undefined } : said;
  }
  if (now?.late && now.whole)
    return copySaid(
      { ...QUIET, icon: "clock", tone: "warn", words: `The CRM was last copied ${when(now.whole)}.`, act: "copy" },
      admin,
      does
    );
  return mine && now?.state !== "whole" ? copySaid(copyView(copy, APPBRAND?.name ?? "The app"), admin, does) : null;
}

/** Whether a person sees "Stop" on a running copy: the server lets only an administrator stop the night's. */
export const mayStop = (run: CopyRun, admin = APPBOOT?.app?.admin === true) =>
  admin || (run.kind !== "nightly" && !run.progress?.scheduled);

/* ---------- what the server answers ---------- */
type CopyAnswer = {
  available?: boolean;
  copy?: (Partial<Omit<CopyState, "state">> & { state?: string }) | null;
  history?: CopyEnded[];
  run?: CopyRun | null;
} | null;
/** The run now. The built-in copy knows how long its lists are, a connector's does not. */
export type CopyRun = {
  kind?: string | null;
  progress?: {
    objects?: { [list: string]: { read?: number; total?: number | null } | null };
    /** the schedule started it, of whatever kind it is */
    scheduled?: boolean;
  } | null;
};
/** How far a run is, in percent; null when that is not known. */
export function percentOf(run: CopyRun | null | undefined) {
  const lists = Object.values(run?.progress?.objects ?? {}),
    sum = (of: "read" | "total") => lists.reduce((n, l) => n + (l?.[of] ?? 0), 0);
  return sum("total") ? Math.round((100 * sum("read")) / sum("total")) : null;
}
/** A copy that ended, as the History says it: how, then why and what it did with each list. It stays as it was said, whatever
    follows: nothing here is about now. */
export function pastCopy({ state, missing = [], objects }: CopyEnded): { how: string; more: string } {
  const why =
    state === "group-gone"
      ? "The list to copy was no longer in the CRM."
      : state !== "refused"
        ? ""
        : missing.length
          ? `The key had no permission for ${missing.join(", ")}.`
          : "The CRM refused the key.";
  const lists = LISTS.flatMap(([list, one, many]) => {
    const o = objects[list];
    /* a copy that ended before its lists did never asked for the others */
    if (!o || (!o.read && !o.cut && state !== "whole")) return [];
    const said = [
      figure(o.read, one, many),
      o.gone ? `${o.gone.toLocaleString("en")} gone` : "",
      o.failed ? `${o.failed.toLocaleString("en")} could not be read` : "",
      o.cut ? "and the rest was not read" : ""
    ];
    return `${said.filter(Boolean).join(", ")}.`;
  });
  return { how: HOW[state] ?? "the copy stopped", more: [why, ...lists].filter(Boolean).join(" ") };
}
const HOW: { [state in CopyEnded["state"]]?: string } = {
  whole: "copied",
  partial: "copied in part",
  refused: "the copy was refused"
};

const COPY_URL = "/api/v3/crm-sync";
const COPY_STATES = ["none", "copying", "whole", "partial", "stopped", "waiting", "refused", "group-gone"] as const;
/** The state in an answer; undefined when the answer is not one. */
function stateIn(j: CopyAnswer): CopyState | null | undefined {
  if (j?.available === false) return null;
  const state = COPY_STATES.find(s => s === j?.copy?.state),
    people = j?.copy?.people;
  return state && typeof people === "number" ? { ...j?.copy, state, people, at: j?.copy?.at ?? null } : undefined;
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
export function tell(role: "status" | "alert", words: string) {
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
  /* a paused copy goes on by itself: looked at now and then, so the line does not stay wrong */
  PAUSED = 60_000,
  GIVE_UP = 30_000;
/**
 * One page's view of the copy. follow() each time the page is drawn: it asks once, then each second while a copy runs. leave() when
 * the page is opened anew, or left; one that is not here any more stops by itself.
 */
export function copyFollower(page: { redraw: () => void; here: () => boolean }) {
  let copy: CopySeen = null,
    history: CopyEnded[] = [],
    run: CopyRun | null = null,
    following = false,
    mine = false,
    /* the answer of an earlier turn is not listened to */
    turn = 0,
    next: ReturnType<typeof setTimeout> | undefined,
    silence: ReturnType<typeof setTimeout> | undefined;

  const isCopying = (c: CopySeen) => !!c && c !== "unread" && c.state === "copying";
  function show(c: CopySeen) {
    const before = copy;
    copy = c;
    if (isCopying(before) && !isCopying(c)) {
      const v = lineView(c, APPBRAND?.name ?? "The app");
      if (v.tone === "warn" || v.tone === "bad") tell("alert", v.words);
      else if (c && c !== "unread") tell("status", ["Copied", peopleWords(c.people)].filter(Boolean).join(": "));
    }
    /* a figure that did not move is not worth a drawing */
    if (JSON.stringify(before) !== JSON.stringify(c) || !isCopying(c)) page.redraw();
  }
  const spinning = (): CopyState => {
    const whole = copy && copy !== "unread" ? copy.whole : undefined;
    return { state: "copying", people: 0, at: null, ...(whole ? { whole } : {}) };
  };
  function leave() {
    following = false;
    turn++;
    clearTimeout(next);
    clearTimeout(silence);
    silence = undefined;
  }
  async function ask() {
    if (!page.here()) return leave();
    const asked = turn;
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
    if (asked !== turn) return;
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
    }
    /* the sample left with this copy, and the lists of this page were filled before */
    if (run?.kind === "first" && c?.state === "whole" && readPageAgain()) return;
    history = j?.history ?? [];
    run = j?.run ?? null;
    /* another copy than the one this page started, unless that one paused */
    if (isCopying(c) && copy && copy !== "unread" && !isCopying(copy) && copy.state !== "waiting") mine = false;
    if (c && startRefused) c = { ...c, state: "stopped" };
    if (c?.state === "waiting") next = setTimeout(ask, PAUSED);
    show(c);
  }
  return {
    now: () => copy,
    /** the last copies that ended, the newest first */
    history: () => history,
    /** the run now, as it was last read */
    run: () => run,
    /** whether the copy it follows was started by this page, or joined by a press here */
    mine: () => mine,
    /** Copies now. A start that was refused reads as a copy that stopped. first: the person read that the sample leaves with it. */
    async start(kind: "first" | "manual" = "manual") {
      if (AppStore?.off || (isCopying(copy) && mine)) return;
      if (isCopying(copy)) {
        mine = true;
        tell("status", "Copying");
        return page.redraw();
      }
      leave();
      following = true;
      mine = true;
      const asked = turn;
      tell("status", "Copying");
      show(spinning());
      let j: { started?: boolean; reason?: string } | null = null;
      try {
        const r = await fetch(`${COPY_URL}/start`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind })
        });
        j = await r.json();
      } catch {
        /* no answer: it did not start */
      }
      startRefused = !j?.started && j?.reason !== "already-running";
      if (asked !== turn) return;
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
