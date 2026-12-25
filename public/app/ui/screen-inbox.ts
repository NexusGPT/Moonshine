/* The Inbox without its drawing: the conversations, what is open, each rule and what each control does. inbox/inbox.tsx draws it.
   In sample mode every message is invented (inbox/sample.ts); a real installation shows its own (inbox/stored.ts). No control
   sends anything, a send is a dry run, except one case: a conversation of the app's database on the reader's own account, while the
   messaging connection answers conversations itself and real sending is on (APPSERVICE.replies and .live). Then Send posts it
   (POST /api/actions/reply-message). */
import type { App, Needs, Person, Screen } from "../../../src/screen-types.ts";
import type { Team, Who } from "./inbox-team.ts";
import type { Entry, Fit, InboxDoc, InboxLine, Made, Reply, ServerThread, State, Thread } from "./inbox/types.ts";
import { colleagues, firstName, nameIn } from "./inbox-team.ts";
import { canEmail, stopOf } from "./contact-marks.ts";
import { askNeed, askReply } from "./inbox/ask.ts";
import { sampleThreads } from "./inbox/sample.ts";
import { byMail, dayOf, sayings } from "./inbox/said.ts";
import { postReply, readThreads } from "./inbox/server.ts";
import { isOpenNeed, joinPeople, madeAt, placesOf, storedThreads, whoOf, entryOf, newest } from "./inbox/stored.ts";
import { tab } from "./inbox/tab.ts";
import { dayLabel } from "./inbox/times.ts";
import { messagesIn } from "./last-contact.ts";
import { notReady } from "./not-connected.ts";
import { AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE, APPWORDS } from "./words.ts";
import { O01CLOCK } from "./data.ts";
import { O01CONN } from "./screen-connections.ts";
import { O01TEAM } from "./screen-team.ts";
import { O01PEOPLE } from "./screen-people.ts";
import { APP } from "../_kit/app.ts";
import { shared } from "./shared.ts";
import { one } from "./dom.ts";

/** what the other screens read: how many conversations wait on you (Home and the side bar, as "My turn" here), the ones that wait on
    anyone of the team (the Dashboard and each need), and every conversation */
export let O01INBOX: { waiting(K: App): number; waitingIds(K: App): string[]; threads(K: App): InboxLine[] };
export let INBOX: ReturnType<typeof model>;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  INBOX = model();
  O01INBOX = {
    waiting: INBOX.myTurn,
    waitingIds: INBOX.waitingIds,
    threads: INBOX.lines
  };
}

const VIEW = "o01-inbox";
const LANGS = [
  ["en", "English"],
  ["fr", "French"],
  ["nl", "Dutch"]
];
const say = (e: unknown) => (e instanceof Error && e.message) || String(e);

function model() {
  const CH: { [channel: string]: { name: string; icon: string; kind: string } } = {
      li: { name: APPSERVICE.networkHead, icon: "share-2", kind: "li" },
      rec: { name: "Paid messages", icon: "mail-plus", kind: "li" },
      ol: { name: APPSERVICE.emailHead, icon: "mail", kind: "ol" },
      web: { name: "Website form", icon: "globe", kind: "web" },
      job: { name: `${APPSERVICE.searchHead} job post`, icon: "briefcase", kind: "li" }
    },
    KINDS = [
      ["li", APPSERVICE.networkHead, "share-2"],
      ["ol", APPSERVICE.emailHead, "mail"],
      ["web", "Website", "globe"]
    ];

  /* ---------- who reads, and the team ---------- */
  let XX: Needs;
  /* the reader: their member id, or place 0 in the sample. A stored 0 of an older page in real mode was its writer, whoever that was. */
  let ME: Who = 0;
  const data = (K: App) => {
    if (XX) return XX;
    if (!shared.O01) throw new Error("the needs document is not built yet");
    XX = shared.O01(K);
    if (XX.real) ME = AppStore.me?.()?.memberId || 0;
    return XX;
  };
  const here = () => document.body?.dataset.cur === VIEW,
    /* the screens that show a conversation or a colleague's name */
    redraw = () => {
      if (/^o01-(inbox|people|person|profile)$/.test(document.body?.dataset.cur || "")) APP?.redraw();
    };
  /* in real mode the page holds the reader only, so the colleagues come from the Team screen's read, asked once */
  let mates: Team | null = null;
  const folk = (K: App): Team => {
    if (typeof ME === "number") return K.T.members.map((b, i) => [i, b]);
    if (!mates) {
      mates = [];
      colleagues(ME).then(l => {
        mates = l;
        if (l.length) redraw();
      });
    }
    return [[ME, K.T.members[0]], ...mates];
  };
  const nameOf = (K: App, who: Who | null | undefined) => nameIn(folk(K), who),
    firstOf = (K: App, who: Who | null | undefined) => firstName(nameOf(K, who));
  /** the reader's own name: the Team screen knows it first */
  const myName = (K: App) => {
    try {
      return O01TEAM?.me?.()?.n || K.T.members[0].n;
    } catch {
      return K.T.members[0].n;
    }
  };

  /* ---------- the conversations ---------- */
  let TH: Thread[] | null = null;
  let DD: InboxDoc | null = null;
  const today = (ago: number, place: number) => {
    const time = O01CLOCK.todayAt(ago, place),
      d = new Date(),
      m = Math.max(0, d.getHours() * 60 + d.getMinutes() - (+time.slice(0, 2) * 60 + +time.slice(3, 5)));
    return { time, age: m < 60 ? `${m} min` : `${Math.floor(m / 60)} h` };
  };
  const threads = (K: App): Thread[] => {
    if (TH) return TH;
    const X = data(K);
    TH = X.real
      ? storedThreads(
          K,
          X,
          AppStore.get("x.inbox", (): InboxDoc => ({ c: {} }), 1),
          received(),
          ME,
          CH
        )
      : X.open
        ? sampleThreads(K, X, myName(K).trim().split(/\s+/)[0], APPSERVICE, APPBRAND.name, today)
        : [];
    return TH;
  };
  /* the signed-in member's conversations in the app's database (GET /api/screens/inbox): asked once a page, then the list is made again */
  const SRV: { items: ServerThread[]; state: "" | "wait" | "ok" | "fail" } = { items: [], state: "" };
  const received = () => {
    if (SRV.state || typeof fetch !== "function") return SRV.items;
    SRV.state = "wait";
    readThreads()
      .then(items => {
        SRV.items = items;
        SRV.state = "ok";
      })
      .catch(e => {
        SRV.state = "fail";
        console.info(`[app inbox] the conversations of the app: ${say(e)}`);
      })
      .then(() => {
        TH = null;
        DD = null;
        redraw();
      });
    return SRV.items;
  };

  /* the saved document "x.inbox": one entry per conversation, by id, with what a person did to it: read or unread, the owner, the
     status (waiting, answered, done, declined), a snooze, the archive mark, the need (a place in X.needs) and the dry-run replies.
     `made` holds the conversations started here, each with the id of its person; one that does not show stays as it is. */
  const madeThread = (m: Made, p: number): Thread => ({
    id: m.id,
    p,
    ch: m.ch,
    need: m.need != null ? XX.needs[m.need] || null : null,
    own: ME,
    wait: false,
    unread: false,
    time: "Now",
    fresh: true,
    msgs: [],
    next: ["Write the first message", "New thread", "Today"]
  });
  /** after the other conversations of the same person */
  const place = (T: Thread[], t: Thread) => T.splice(T.map(x => x.p).lastIndexOf(t.p) + 1, 0, t);
  const doc = (K: App) => {
    if (DD) return DD;
    const T = threads(K);
    DD = AppStore.get(
      "x.inbox",
      (): InboxDoc => ({ c: Object.fromEntries(T.map(t => [t.id, entryOf(t, K.idx(K.P[t.p]))])) }),
      1
    );
    const at = placesOf(K.P);
    for (const m of Array.isArray(DD.made) ? DD.made : []) {
      const p = madeAt(m, !!XX.real, K.P, at);
      if (p >= 0 && !T.some(t => t.id === m.id)) place(T, madeThread(m, p));
    }
    return DD;
  };
  const C = (t: Thread) => {
    if (!DD) throw new Error("the Inbox document is read before a thread is");
    const c = (DD.c[t.id] ??= entryOf(t, null)),
      since = t.since || 0;
    if (c.since != null && c.status !== "waiting" && since > c.since) {
      Object.assign(c, { since, unread: true, status: "waiting" });
      Q.done.delete(t.id);
    }
    return c;
  };
  /** the conversation waits on nobody, until the person writes after what they wrote so far */
  const settle = (t: Thread, status: string) => Object.assign(C(t), { status, since: t.since || 0 });
  /** every conversation, with its document read */
  const all = (K: App) => {
    data(K);
    const T = threads(K);
    doc(K);
    return T;
  };
  const save = () => AppStore.save("x.inbox");
  /** written at once, not after the store's short wait: a reload right after keeps it */
  const saveNow = () => {
    save();
    AppStore.flush?.().catch(e => console.info(`[app inbox] save: ${say(e)}`));
  };

  /* ---------- what is open ---------- */
  const NONE: Pick<State, "turn" | "need" | "ch" | "who"> = { turn: "all", need: null, ch: "all", who: null },
    CLOSED: Pick<State, "prof" | "beside" | "draft" | "ai"> = { prof: false, beside: null, draft: false, ai: null };
  const Q: State = {
    ...NONE,
    ...CLOSED,
    state: "",
    sel: "",
    q: "",
    open: new Set(),
    unfolded: "",
    nt: null,
    add: false,
    pick: null,
    text: {},
    smp: {},
    done: new Set(),
    focus: false,
    sending: false
  };
  let restored = false,
    /* the conversation open before a reload, until it is on the page: one of the app's database comes a moment later */
    want = "",
    asked = false;
  const tOf = (id: string | null) => (TH || []).find(t => t.id === id);
  const go = (K: App, id: string) => {
    if (Q.sel !== id) Object.assign(Q, { sel: id, draft: false, ai: null });
    if (Q.beside === id) Q.beside = null;
    K.redraw();
  };
  const set = (K: App, o: Partial<State>) => {
    Object.assign(Q, o);
    K.redraw();
  };
  const write = (id: string, v: string | null) => {
    if (v) Q.text[id] = v;
    else delete Q.text[id];
    tab.put("text", JSON.stringify({ me: ME, text: Q.text }));
  };

  /** the state asked by the address, and what this tab had open before a reload; answers the open conversation */
  const open = (K: App, state: string) => {
    const X = data(K),
      T = all(K);
    if (state !== Q.state) {
      const waits = state === "filter" || state === "empty";
      Object.assign(Q, NONE, CLOSED, {
        state,
        sel:
          { thread: "dragos", draft: "dragos", application: "fahd", beside: "dragos", newthread: "dragos" }[state] ||
          "",
        turn: waits ? "me" : "all",
        q: "",
        open: new Set(),
        unfolded: "",
        beside: state === "beside" ? "dragos-li" : null,
        nt: state === "newthread" ? { p: 3, ch: "ol", need: X.open?.i ?? null } : null,
        add: false,
        text: {},
        done: new Set(state === "empty" ? T.filter(t => t.wait).map(t => t.id) : []),
        draft: state === "draft",
        prof: state === "thread" || state === "application"
      });
      if (!restored) restore();
      reopenWanted();
      /* the sample opens on the first conversation that waits on the reader; signed in, the list opens alone until one is picked */
      if (!X.real && !Q.sel) Q.sel = T.find(t => shown(t) && turnOf(t) === "me" && !(t.kind && !needOf(t)))?.id || "";
    }
    /* the side bar's "Replies waiting" of a need opens the Inbox on that need: its place, read once */
    if (shared.O01INBOXNEED != null) {
      const need = +shared.O01INBOXNEED;
      shared.O01INBOXNEED = null;
      if (XX.needs[need]) Object.assign(Q, { need, turn: "all" });
    }
    reopenWanted();
    const t = tOf(Q.sel);
    if (!t) Object.assign(Q, CLOSED, { sel: "", add: false });
    tab.put("sel", Q.sel || want);
    if (!t) return;
    if (C(t).unread) {
      C(t).unread = false;
      save();
    }
    if (Q.unfolded !== t.id) {
      Q.unfolded = t.id;
      Q.open.add(t.p);
    }
    if (Q.beside && (Q.beside === t.id || tOf(Q.beside)?.p !== t.p)) Q.beside = null;
    return t;
  };
  const reopenWanted = () => {
    if (!Q.sel && tOf(want)) {
      Q.sel = want;
      Q.focus = tab.get("focus") === want;
    }
    if (Q.sel || SRV.state !== "wait") want = "";
  };
  const restore = () => {
    restored = true;
    try {
      const kept: { me?: Who; text?: { [id: string]: string } } = JSON.parse(tab.get("text") || "{}");
      if (kept.me === ME) Q.text = kept.text || {};
    } catch {
      /* not ours: nothing was being written */
    }
    want = tab.get("sel");
  };

  /* ---------- what is said of a conversation ---------- */
  /** who holds it; a 0 of an older page names nobody here, so anyone may take it */
  const holder = (t: Thread) => {
    const o = C(t).own ?? null;
    return o === 0 && ME !== 0 ? null : o;
  };
  const isMe = (who: Who | null | undefined) => who === ME;
  const held = (K: App, t: Thread) => {
    const who = holder(t);
    return who == null ? "Nobody took it yet" : isMe(who) ? "Held by you" : `Held by ${nameOf(K, who)}`;
  };
  const needOf = (t: Thread) => {
    const at = C(t).need;
    return at != null ? XX.needs[at] || null : null;
  };
  /** a dry run sends nothing: the person still waits after it */
  const waits = (t: Thread) => C(t).status === "waiting" && !C(t).snooze && !Q.done.has(t.id);
  const turnOf = (t: Thread) => {
    if (!waits(t)) return "cand";
    return holder(t) == null || isMe(holder(t)) ? "me" : "col";
  };
  const turn = (K: App, t: Thread) => {
    const c = C(t),
      whose = turnOf(t);
    if (whose === "me") return `${holder(t) == null ? "Nobody yet" : "Your turn"}${t.age ? ` · ${t.age}` : ""}`;
    if (whose === "col") return `${firstOf(K, holder(t))}'s turn`;
    return t.fresh && !c.replies?.length ? "New" : c.status === "done" ? "Done" : "Their turn";
  };
  const saidIn = (K: App, t: Thread) =>
    messagesIn(t.msgs, C(t).replies || [], by => (isMe(by) ? "You" : firstOf(K, by)));
  const last = (K: App, t: Thread) => saidIn(K, t).at(-1);
  const { stateLine, toOf, viaOf } = sayings({ CH, entry: C, holder, isMe, firstOf, waits });

  /* ---------- the accounts that send ---------- */
  /* an account counts only when a server confirmed it; a sample state never does */
  const accounts = () => {
    const on = (kind: string) => !!O01CONN?.accounts?.().some(a => a.kind === kind && a.live === true);
    return { network: on("linkedin"), email: on("outlook") };
  };
  const readAccounts = () => {
    if (asked || typeof O01CONN?.refresh !== "function") return;
    asked = true;
    window.addEventListener("o01conn", () => here() && APP?.redraw());
    O01CONN.refresh().catch(e => console.info(`[app inbox] connections not read: ${say(e)}`));
  };
  const linked = () => {
    const on = accounts();
    return [on.network ? APPSERVICE.networkHead : "", on.email ? APPSERVICE.emailHead : ""]
      .filter(Boolean)
      .join(" and ");
  };
  const dry = (ch: string) => {
    const network = CH[ch].kind === "li",
      name = network ? APPSERVICE.networkName : APPSERVICE.emailName;
    return accounts()[network ? "network" : "email"]
      ? `Not sent: dry run. Would go from your ${name} at ${O01CLOCK.todayIn(10)}`
      : `Not sent: dry run. No ${name} account is connected.`;
  };
  const liveReply = (t: Thread) => !!(t.srv && t.mine && APPSERVICE.replies === true && APPSERVICE.live === true);

  /* ---------- the list ---------- */
  const TURN = [
    ["all", "All"],
    ["me", "My turn"],
    ["col", "Colleague's"],
    ["cand", "Theirs"]
  ];
  const RANK: { [turn: string]: number } = { me: 0, col: 1, cand: 2 };
  const inbox = () => (TH || []).filter(t => !C(t).archived);
  const archived = () => (TH || []).filter(t => C(t).archived);
  const shown = (t: Thread) =>
    (Q.turn === "all" || Q.turn === "arch" || turnOf(t) === Q.turn) &&
    (Q.ch === "all" || CH[t.ch].kind === Q.ch) &&
    (Q.need == null || needOf(t)?.i === Q.need) &&
    (Q.who == null || (Q.who === "none" ? holder(t) == null : holder(t) === Q.who));
  const filtered = () => Q.turn !== "all" || Q.need != null || Q.ch !== "all" || Q.who != null;
  /** the choices of each filter, with how many conversations each holds */
  const filters = (K: App) => {
    const X = data(K),
      T = inbox(),
      count = (f: (t: Thread) => boolean) => T.filter(f).length,
      gone = archived().length,
      closed = X.needs.filter((n, i) => !X.needOpen(n) && !X.isHidden(X.needs, i) && T.some(t => needOf(t) === n));
    return {
      turn: [
        ...TURN.map(([id, label]) => ({ id, label, n: count(t => id === "all" || turnOf(t) === id) })),
        ...(gone || Q.turn === "arch" ? [{ id: "arch", label: "Archived", n: gone }] : [])
      ],
      need: [...X.openNeeds().map(o => o.n), ...closed].map(n => ({ need: n, n: count(t => needOf(t)?.i === n.i) })),
      ch: KINDS.map(([id, label, icon]) => ({ id, label, icon, n: count(t => CH[t.ch].kind === id) })),
      who: [
        ...folk(K)
          .filter(([who]) => isMe(who) || T.some(t => holder(t) === who))
          .map(([who, b]) => ({ id: String(who), label: isMe(who) ? "You" : b.n, n: count(t => holder(t) === who) })),
        { id: "none", label: "Nobody yet", n: count(t => holder(t) == null) }
      ],
      all: T.length
    };
  };
  const pickWho = (K: App, id: string) =>
    set(K, { who: id === "none" ? "none" : (folk(K).find(([who]) => String(who) === id)?.[0] ?? null) });
  const clear = (K: App) => set(K, { ...NONE, q: "" });
  /** the conversations the list shows, by person: those that wait on the reader first */
  const groups = (K: App) => {
    const q = Q.q.trim().toLowerCase(),
      by = new Map<number, Thread[]>();
    for (const t of Q.turn === "arch" ? archived() : inbox()) if (shown(t)) by.set(t.p, [...(by.get(t.p) || []), t]);
    const says = (t: Thread) => {
      const p = K.P[t.p],
        n = needOf(t);
      return [p.name, p.current, n?.need, n?.client, last(K, t)?.text, CH[t.ch].name].join(" ").toLowerCase();
    };
    /* those that wait keep their order, the longest wait first; the others go by their last message, the newest first */
    return [...by]
      .map(([p, ts]) => ({ p, ts, rank: Math.min(...ts.map(t => RANK[turnOf(t)])) }))
      .sort((a, b) => a.rank - b.rank || (a.rank === RANK.cand ? newest(b.ts) - newest(a.ts) : 0))
      .filter(g => !q || g.ts.some(t => says(t).includes(q)));
  };
  const threadsOf = (p: number) => inbox().filter(t => t.p === p);

  const fold = (K: App, p: number) => {
    if (!Q.open.delete(p)) Q.open.add(p);
    K.redraw();
  };

  /* ---------- the profile beside a conversation ---------- */
  /* read from the People screen's own list, so the two never disagree */
  const needsOf = (K: App, p: Person) => {
    try {
      return O01PEOPLE?.ms ? O01PEOPLE.ms(K, p).filter(m => XX.needs[m.n]) : [];
    } catch (e) {
      console.info(`[app inbox] needs of the person not read: ${say(e)}`);
      return [];
    }
  };
  /** the open need an application could join */
  const couldFit = (t: Thread) => (!needOf(t) && t.kind && XX.needOpen(XX.open) ? XX.open : null);
  const profile = (K: App, t: Thread) => {
    const p = K.P[t.p],
      need = needOf(t),
      fits = couldFit(t),
      ms = needsOf(K, p),
      before = new Map<Who, { by: Who; day: string; via?: string }>();
    t.msgs.forEach((m, i) => {
      if (m.by != null && m.by !== "them" && !before.has(m.by))
        before.set(m.by, { by: m.by, day: dayOf(t, i), via: m.via });
    });
    return {
      p,
      need,
      fits,
      /* only the open need of the page has criteria read for each person */
      crit: isOpenNeed(XX, need || fits) ? XX.model.crit.map(c => ({ c, r: XX.model.read(p, c) })) : null,
      stage: APPWORDS.stages[ms.find(m => m.n === need?.i)?.s ?? -1] ?? APPWORDS.stageOf(K.stage(p)),
      also: ms
        .filter(m => m.n !== need?.i)
        .map(m => ({ need: XX.needs[m.n], score: m.nc || m.sc == null ? null : m.sc }))
        .sort((a, b) => Number(!XX.needOpen(a.need)) - Number(!XX.needOpen(b.need))),
      /* what waited is done: its next step no longer stands */
      next:
        turnOf(t) === "cand" && t.next[2] === "Today" && !t.fresh ? ["Nothing to answer", "Answered", "Done"] : t.next,
      before: [...before.values()]
    };
  };

  /* which open need an application fits, asked once per conversation */
  const FIT: { [id: string]: Fit } = {};
  const askFit = async (K: App, t: Thread) => {
    if (FIT[t.id]) return;
    FIT[t.id] = { wait: true };
    FIT[t.id] = await askNeed(data(K), t);
    if (here()) K.redraw();
  };
  const fitLine = (t: Thread) => {
    const f = FIT[t.id];
    if (!f || f.wait) return `${APPBRAND.name} reads the application…`;
    if (f.fail) return "The AI step was not reached: the reading below is the app's own.";
    const why = f.reason ? ` ${f.reason}` : "";
    return f.need
      ? `The app fits this person to one open need: ${f.need.need}${f.score != null ? `, ${f.score}/10` : ""}.${why}`
      : `The app fits this person to no open need.${why}`;
  };

  /* ---------- the reply ---------- */
  type UiInbox = { lang?: { [id: string]: string } };
  let UI: UiInbox | null = null;
  const ui = () => (UI ??= AppStore.get("ui.inbox", (): UiInbox => ({ lang: {} }), 1));
  const ownLang = (t: Thread) => LANGS.find(([, name]) => name === t.lang)?.[0] || "en";
  /** the language of the next draft: the one the person wrote in until another is picked for this conversation */
  const langOf = (t: Thread) => {
    const l = ui().lang?.[t.id];
    return l && LANGS.some(([id]) => id === l) ? l : ownLang(t);
  };
  const setLang = (K: App, t: Thread, v: string) => {
    const l = (ui().lang ??= {});
    if (v === ownLang(t)) delete l[t.id];
    else l[t.id] = v;
    AppStore.save("ui.inbox");
    K.redraw();
  };
  const textOf = (t: Thread) => Q.text[t.id] ?? (Q.draft && t.draft ? t.draft.t : "");
  const discard = (K: App, t: Thread) => {
    write(t.id, null);
    set(K, { draft: false, ai: null });
  };
  const draft = (K: App, t: Thread, focus: boolean) => {
    if (t.draft) set(K, { draft: true, focus });
    else suggest(K, t, "friendly", focus);
  };
  /** a draft of the AI step "write a message"; what the person does meanwhile wins: a text typed in the box stays, a reply sent closes the draft */
  const suggest = async (K: App, t: Thread, tone: string, focus = false) => {
    /* no AI: the box keeps what it holds and has the focus again; a line says so, and nothing is asked */
    if (notReady("ai-steps")) return set(K, { ai: "none", focus: true });
    const n = needOf(t) || data(K).open,
      had = Q.text[t.id],
      sent = C(t).replies?.length || 0,
      late = () => Q.text[t.id] !== had || (C(t).replies?.length || 0) !== sent;
    set(K, { draft: true, ai: "wait", focus });
    let ai: string | null = "ok",
      text = "";
    try {
      const r = await askReply(K, t, n, CH[t.ch].name, tone, langOf(t));
      text = r.text;
      if (!late()) Q.smp[t.id] = r.sample;
    } catch {
      ai = "fail";
      text = t.draft?.t || had || "";
    }
    if (late()) ai = null;
    else write(t.id, text);
    if (Q.sel !== t.id) return;
    if (ai || Q.ai === "wait") Q.ai = ai;
    if (ai) Object.assign(Q, { draft: true, focus });
    if (here()) K.redraw();
  };

  const keepDry = (K: App, t: Thread, v: string) => {
    /* the text is kept in the conversation with the signed line; nothing leaves the app */
    (C(t).replies ??= []).push({ t: v, ch: t.ch, day: "Today", note: dry(t.ch), on: new Date().toISOString(), by: ME });
    saveNow();
    if (textOf(t).trim() === v) discard(K, t);
  };
  /** a real answer: it joins the conversation at once; the server's own dry run is kept as one here; after a refusal the text stays in the box */
  const sendLive = async (K: App, t: Thread, v: string) => {
    if (Q.sending) return;
    set(K, { sending: true });
    const r = await postReply(t.id, v);
    let said = "";
    if ("refused" in r) said = r.refused;
    else if (r.went === "dry") keepDry(K, t, v);
    else {
      const it = SRV.items.find(x => x.threadId === t.id);
      if (it) (it.sent ??= []).push({ text: v, at: new Date().toISOString() });
      settle(t, "answered");
      save();
      TH = null;
      DD = null;
      all(K);
      /* what was typed while the answer was on its way stays */
      if (textOf(t).trim() === v) {
        write(t.id, null);
        if (Q.sel === t.id) Object.assign(Q, { draft: false, ai: null });
      }
      said = `Sent from your ${APPSERVICE.networkName}. They leave any sequence they were in: you answer them yourself now.`;
    }
    set(K, { sending: false });
    if (said) K.toast(said);
  };
  const send = (K: App, t: Thread) => {
    const v = textOf(t).trim();
    /* asked again here: Ctrl Enter sends without the button */
    if (notReady("messaging") || stopOf(K, K.P[t.p], byMail(t.ch))) return false;
    if (!v) K.toast("Write a message first");
    else if (liveReply(t)) sendLive(K, t, v);
    else keepDry(K, t, v);
    return !!v;
  };

  /* ---------- what is done to a conversation ---------- */
  const change = (K: App, t: Thread, o: Partial<Entry>, said: string, close = false) => {
    Object.assign(C(t), o);
    save();
    if (close) Object.assign(Q, { sel: "", draft: false });
    K.redraw();
    K.toast(`${K.P[t.p].short}: ${said}`);
  };
  const handOver = (K: App, t: Thread, id: string) => {
    const who = folk(K).find(([x]) => String(x) === id)?.[0];
    if (who == null || who === holder(t)) return;
    change(K, t, { own: who }, isMe(who) ? "assigned to you." : `handed over to ${nameOf(K, who)}. Nothing was sent.`);
  };
  const askFor = (K: App, t: Thread) => {
    const who = holder(t);
    K.toast(`Hand-over asked to ${who != null ? nameOf(K, who) : "the team"}: dry run, nothing was sent.`);
  };
  const snooze = (K: App, t: Thread) =>
    C(t).snooze
      ? change(K, t, { snooze: null }, "back on your list.")
      : change(K, t, { snooze: "tomorrow 09:00" }, "snoozed until tomorrow 09:00.");
  const archive = (K: App, t: Thread) => {
    const was = !!C(t).archived;
    if (was && archived().length === 1) Q.turn = "all";
    change(K, t, { archived: !was }, was ? "back in the inbox." : "archived.", true);
  };
  const reopen = (K: App, t: Thread) => {
    Q.done.delete(t.id);
    change(K, t, { status: "waiting" }, "waiting on you again.");
  };
  /** marks it done and opens the next one that waits on the reader, never a colleague's */
  const done = (K: App) => {
    const t = tOf(Q.sel);
    if (!t || !waits(t)) return;
    settle(t, "done");
    saveNow();
    Q.done.add(t.id);
    const next = inbox().find(x => turnOf(x) === "me" && shown(x));
    set(K, { sel: next?.id || "", draft: false, ai: null });
    K.toast(`${K.P[t.p].short}: done.${next ? " Next conversation open." : ""}`);
  };

  /* the open need of the page, or the first open one */
  const addTo = (K: App) => {
    const X = data(K);
    set(K, { add: true, pick: X.needOpen(X.open) ? X.open.i : (X.openNeeds()[0]?.n.i ?? null) });
  };
  const add = (K: App, t: Thread) => {
    if (Q.pick == null) return;
    /* an application added to a need is handled: it no longer waits on anyone */
    const c = C(t);
    c.need = Q.pick;
    if (holder(t) == null) c.own = ME;
    if (t.kind && c.status === "waiting") settle(t, "answered");
    const at = joinPeople(K, K.P[t.p]);
    c.person = at.i;
    if (at.isNew) data(K).save("data");
    save();
    const n = data(K).needs[Q.pick];
    set(K, { add: false, pick: null });
    K.toast(`Added to ${n.need}. Nothing was sent.`);
  };

  /* ---------- a new conversation with a person: another channel or another need, held by the reader ---------- */
  const taken = (p: number, ch: string, need: number | null) =>
    threadsOf(p).some(t => t.ch === ch && (needOf(t)?.i ?? null) === need && isMe(holder(t)));
  const newThread = (K: App, p: number) => {
    const cur = tOf(Q.sel),
      base = cur?.p === p && isMe(holder(cur)) ? cur : threadsOf(p).find(t => isMe(holder(t))),
      need = (base && needOf(base)?.i) ?? data(K).open?.i ?? null;
    /* a new one starts by e-mail when it may, and on a channel that is allowed when it may not */
    const kinds = canEmail(K, K.P[p]) ? ["ol", "rec", "li"] : ["li", "rec"];
    set(K, { nt: { p, ch: kinds.find(ch => !taken(p, ch, need)) ?? kinds[0], need } });
  };
  const startThread = (K: App) => {
    const n = Q.nt;
    if (n?.need == null) return;
    const D = doc(K),
      T = threads(K);
    let id = T.find(t => t.p === n.p && t.ch === n.ch && t.fresh && C(t).need === n.need && isMe(holder(t) ?? ME))?.id;
    if (!id) {
      /* an id no stored conversation holds: one that does not show keeps its id and its state */
      const base = `nt-${n.p}-${n.ch}-${n.need}`,
        used = (x: string) => !!D.made?.some(m => m?.id === x) || Object.hasOwn(D.c, x) || !!tOf(x);
      id = base;
      for (let k = 2; used(id); k++) id = `${base}-${k}`;
      const m: Made = { ...n, id, who: whoOf(K.P[n.p]), mode: data(K).real ? "real" : "sample" },
        t = madeThread(m, n.p);
      place(T, t);
      (D.made ??= []).push(m);
      D.c[id] = entryOf(t, null);
      save();
    }
    Q.open.add(n.p);
    set(K, { nt: null, sel: id, draft: false, ai: null, focus: true });
  };

  /* ---------- the page ---------- */
  const PHONE = () => typeof matchMedia === "function" && matchMedia("(max-width:760px)").matches;
  document.addEventListener(
    "click",
    e => {
      if (!(e.target instanceof Element) || !here()) return;
      /* on a phone the back arrow of the top bar closes the conversation before the kit draws the screen again */
      if (e.target.closest("[data-ib-back]")) Object.assign(Q, CLOSED, { sel: "" });
      if (e.target.closest("[data-s-new]"))
        APP.toast(
          `Sample: a new message needs a connected ${APPSERVICE.networkName} or ${APPSERVICE.emailName} account. Nothing was sent.`
        );
    },
    true
  );
  if (typeof matchMedia === "function")
    matchMedia("(max-width:760px)").addEventListener("change", () => here() && APP?.redraw());
  /* the AI read a person: an open Inbox shows the score */
  window.addEventListener("app:readings", () => here() && APP?.redraw());

  shared.SCREENS = shared.SCREENS || {};
  const screen: Screen = {
    title: "Inbox",
    icon: "inbox",
    nav: VIEW,
    states: [
      ["loaded", "The reading desk"],
      ["thread", "A conversation with the profile beside it"],
      ["application", "An application"],
      ["draft", "The reply drafted by Moonshine"],
      ["filter", "Waiting on you"],
      ["empty", "Nobody waits"],
      ["beside", "A colleague's thread read beside mine"],
      ["newthread", "A new thread with a person"]
    ],
    view: () => import("./inbox/inbox.tsx"),
    crumbs: K => {
      const t = PHONE() ? tOf(Q.sel) : null;
      return t
        ? `<a data-go="${VIEW}" data-ib-back>Inbox</a>${K.ic("chevron-right")}<b>${K.esc(K.P[t.p].short)}</b>`
        : "<b>Inbox</b>";
    },
    acts: K =>
      `<span class="o01ib-sy">${linked() ? `<i class="live"></i>${K.esc(linked())} connected` : "No account connected"}</span><button class="btn" data-go="o01-connections">${K.ic("plug")}<span class="lbl">Accounts</span></button>${data(K).real ? "" : `<button class="btn ${Q.sel ? "" : "pri"}" data-s-new>${K.ic("pen-line")}<span class="lbl">New message</span></button>`}`,
    esc(K) {
      if (Q.nt) set(K, { nt: null });
      else if (Q.add) set(K, { add: false, pick: null });
      else if (Q.sel && Q.prof) set(K, { prof: false });
      else if (Q.beside) set(K, { beside: null });
      else if (Q.sel) set(K, { sel: "", draft: false });
      else return;
      return true;
    },
    key(k, e, K) {
      if (Q.add || Q.nt) return;
      const focus = (sel: string) => {
        const box = one(document, `#view ${sel}`);
        if (!box) return;
        e.preventDefault();
        box.focus();
        return true;
      };
      if (k === "/") return focus("[data-s-find]");
      if (k === "j" || k === "k") {
        /* the lines in sight: a person whose conversations are folded is passed */
        const ids = groups(K).flatMap(g => (g.ts.length === 1 || Q.open.has(g.p) ? g.ts.map(t => t.id) : [])),
          i = ids.indexOf(Q.sel);
        if (!ids.length) return;
        go(K, ids[Math.max(0, Math.min(ids.length - 1, i < 0 ? 0 : i + (k === "j" ? 1 : -1)))]);
        return true;
      }
      const t = tOf(Q.sel);
      if (!t) return;
      if (k === "r") return focus("[data-s-text]");
      if (k === "p") set(K, { prof: !Q.prof });
      else if (k === "e") done(K);
      else if (k === "b") {
        const other = threadsOf(t.p).find(x => x.id !== t.id);
        if (!other) return;
        set(K, { beside: Q.beside ? null : other.id, prof: false });
      } else if (k === "u" && (t.draft || t.real) && (holder(t) == null || isMe(holder(t)))) {
        e.preventDefault(); /* the key puts the draft in the box; it is not typed into it */
        draft(K, t, true);
      } else if (k === "a" && t.kind && !needOf(t)) addTo(K);
      else return;
      return true;
    }
  };
  shared.SCREENS[VIEW] = screen;

  return {
    Q,
    CH,
    LANGS,
    tab,
    open,
    set,
    go,
    write,
    data,
    folk,
    nameOf,
    myName,
    isMe,
    holder,
    held,
    needOf,
    waits,
    turnOf,
    turn,
    last,
    stateLine,
    toOf,
    viaOf,
    accounts,
    readAccounts,
    dry,
    writtenOn: (r: Reply) => dayLabel(Date.parse(r.on || ""), r.day) || "now",
    liveReply,
    filters,
    filtered,
    pickWho,
    clear,
    groups,
    fold,
    threadsOf,
    profile,
    couldFit,
    needsOf,
    askFit,
    fitLine,
    fitOf: (t: Thread) => FIT[t.id],
    ownLang,
    langOf,
    setLang,
    textOf,
    discard,
    draft,
    suggest,
    send,
    change,
    handOver,
    askFor,
    snooze,
    archive,
    reopen,
    done,
    addTo,
    add,
    taken,
    newThread,
    startThread,
    entry: C,
    thread: tOf,
    count: () => inbox().filter(t => turnOf(t) === "me"),
    isEmpty: (K: App) => !all(K).length,
    /** "wait" while the app's own conversations are read, "fail" when that read did not answer */
    reading: () => SRV.state,
    readAgain: (K: App) => {
      SRV.state = "";
      TH = null;
      DD = null;
      K.redraw();
    },
    myTurn: (K: App) => all(K).filter(t => turnOf(t) === "me" && !C(t).archived).length,
    waitingIds: (K: App) =>
      all(K)
        .filter(t => C(t).status === "waiting" && !C(t).snooze && !C(t).archived)
        .map(t => t.id),
    /** what another screen may read of every conversation, the archived ones included; read fresh at each call */
    lines: (K: App): InboxLine[] =>
      all(K).map(t => {
        const c = C(t),
          p = K.P[t.p],
          said = saidIn(K, t),
          l = said.at(-1);
        return {
          id: t.id,
          p: t.p,
          messages: said,
          name: p ? p.short || p.name : "Someone",
          need: needOf(t) ? (c.need ?? null) : null,
          channel: CH[t.ch].name,
          channelKey: CH[t.ch].kind,
          time: t.time || "",
          last: l?.text || "",
          lastBy: l?.by || "",
          wait: c.status === "waiting" && !c.snooze,
          mine: isMe(holder(t)),
          unread: !!c.unread,
          closed: !!c.archived
        };
      })
  };
}
