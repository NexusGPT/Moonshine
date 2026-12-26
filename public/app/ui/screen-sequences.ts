/* The Sequences screen without its drawing: a sequence is a set of timed contact steps (network invitation, network message,
   paid message, e-mail), and this file holds the list, what is open, each rule and what each control does. sequences/sequences.tsx
   draws it. In sample mode the first sequence runs on the need of the data with its ten people; the others are invented, and so
   are the ready sequences (sequences/ready.ts). The overview's figures are x.sequences' own (sequence-figures.ts). */
import type { App, Member, Person, Position } from "../../../src/screen-types.ts";
import type { Step } from "./sequences/ready.ts";
import type { Run, Runs, Seq, SeqDoc, Where } from "./sequences/types.ts";
import { AppStore } from "./store.ts";
import { APPSENDING, APPSERVICE, APPWORDS } from "./words.ts";
import { asTemplate, draftOf, noAi } from "./ai-draft.ts";
import { notReady } from "./not-connected.ts";
import { O01X } from "./data.ts";
import { O01REASON } from "./reason.ts";
import { O01NEEDPPL } from "./screen-need.ts";
import { O01CONN } from "./screen-connections.ts";
import { O01TEAM } from "./screen-team.ts";
import { spread, weekdays } from "./needs/angles.ts";
import { figuresOf, LIMITS, nextStep, sentByWeek } from "./sequence-figures.ts";
import { campaignRules } from "./sequences/campaign.ts";
import { readySequences } from "./sequences/ready.ts";
import { accountOf, dayAt, figuresOfSteps, fill, gist, initials, linesOf, sector, stopped } from "./sequences/said.ts";
import { firstDoc, sampleOf } from "./sequences/sample.ts";
import { joinable, joinedSaid, offeredOf } from "./sequences/joining.ts";
import { ownerIn } from "./sequences/owner.ts";
import { sendingTimes } from "./sequences/times.ts";
import { FRESH } from "./sequences/types.ts";
import { APP } from "../_kit/app.ts";
import { shared } from "./shared.ts";

/** what the other screens read */
export type SeqApi = {
  all(): { id: string; name: string; need: number | null; state: string; steps: number; people: number }[];
  /** the sequences these people can still join: not archived, for a need that is open, not holding all of them; the running ones first */
  open(personIds: (string | number)[]): { id: string; name: string; steps: string; state: string }[];
  /** puts people into a sequence, and says what happens to them next */
  join(sequenceId: string, personIds: (string | number)[]): string;
  /** the first message of a sequence as this person gets it, with the account it goes from */
  first(sequenceId: string, p: Person): { text: string; from: string } | null;
  of(personId: string | number): { id: string; name: string; state: string }[];
  /** what happened to a person in every sequence, a deleted one too */
  runs(personId: string | number): Run[];
};

export let O01SEQ: SeqApi;
export let O01SEQSAMPLE: (id: string) => { steps: string; state: string; people: number } | null;
/** the screen's state, rules and controls, for sequences/*.tsx */
export let SEQ: ReturnType<typeof model>;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  SEQ = model();
}

function model() {
  const {
    channels: CH,
    variables: VARS,
    texts,
    sampleTexts,
    ready: READY
  } = readySequences(APPSERVICE, APPSENDING.start);
  const REPLIED = APPWORDS.KEY.replied;
  const VIEW = "o01-sequences";
  const data = (K: App) => {
    if (!shared.O01) throw new Error("the needs document is not built yet");
    return shared.O01(K);
  };

  const { campaigns, kinds, locked, FIRST, LOCKED, fit } = campaignRules(APPSERVICE, CH),
    times = sendingTimes(APPSENDING, APPSERVICE, () => new Date()),
    { plan, dueDay, goesAt, clock, goesFirst, dryRuns, dryNote, goesFrom, firstStep, rule, hours } = times,
    { waitsFor, stateOf, sentAt, doneLine, runLine, planned, guide, fitNote } = linesOf(
      campaigns,
      times,
      () => Q.D.runs
    );

  /* ---------- the sample's own sequences ---------- */
  const readyOf = (id: string | null | undefined) => {
    const r = READY.find(x => x.id === id);
    if (!r) throw new Error(`No ready sequence ${id}`);
    return r;
  };
  /** steps with their texts in place of the texts' keys */
  const withTexts = (steps: Step[], from = texts) =>
    steps.map(x => ({ ...x, b: from[x.b] ?? x.b, subj: x.subj ? (from[x.subj] ?? x.subj) : "" }));
  const SAMPLE = sampleOf(readyOf, steps => withTexts(steps, sampleTexts), APPSERVICE.email);
  O01SEQSAMPLE = SAMPLE.untouched;
  /* real mode: no invented sequence, the list starts empty */
  const sample = (K: App) => (data(K).real ? [] : SAMPLE.list(data(K).needs, K.P.length));

  /* ---------- the saved document "x.sequences" (store.ts) ----------
     { list, enrolled: { <sequence id>: [person ids] }, runs, tests }; runs[<sequence id>][<person id>] = { steps: { <step index>:
     { ch, at, on, dry } }, stopped, held }: each step the sequences job (server/app/schedule/sequences.ts) sent, dry: false only for
     a real send; held, why it waits. A sequence keeps its need's uid (needId) and its owner, the user id of the person who last
     changed what it sends (owner), set by the server when it is saved (routes/v3/state.ts keepSequences), never by this page: its
     steps go from the owner's own accounts. A save never takes away the job's records. */
  const KEY = "x.sequences";
  const pid = (K: App, p: Person) => (p.id != null ? String(p.id) : `i${K.idx(p)}`);
  let DOC: SeqDoc | null = null;
  function doc(K: App = APP) {
    if (DOC) return DOC;
    if (!K?.P || !shared.O01 || !AppStore) return null;
    const everyone = K.P.map(p => ({ id: pid(K, p), stage: K.stage(p) }));
    DOC = AppStore.get(KEY, () => firstDoc(sample(K), everyone, REPLIED), 1);
    if (!Array.isArray(DOC.list)) DOC.list = sample(K);
    /* a sample written before its steps held their texts names each text by its key */
    for (const s of DOC.list) s.steps = withTexts(s.steps || [], sampleTexts);
    DOC.enrolled ||= {};
    DOC.runs ||= {};
    return DOC;
  }
  /* the states "draft" and "add" of the drawings work on a copy, so opening them never adds a draft to the database */
  /** `s`: what it sends changed, so it sends as this person from now on; the server writes the same */
  const save = (s?: Seq) => {
    if (s) s.owner = AppStore.me()?.userId;
    if (!Q.copy) AppStore.save(KEY);
  };
  /** in real mode the sample's sequences a store kept are hidden by a view (data.ts hideSequences); nothing is written. The view keeps a
   *  hole for each hidden one: spread, the list holds only what shows, so its length and its places are right */
  const shownOf = (list: Seq[]): Seq[] => {
    const X = O01X || (shared.O01 && APP ? data(APP) : null);
    return [...(X?.hideSequences?.(list) ?? list)];
  };
  /** Add people only adds: the people ticked join those already in the sequence, and nobody is taken out by being left unticked (a
   *  teammate's add never removes anyone; in a campaign a person taken out never joins again). */
  const added = (now: string[] | undefined, ids: string[]) => [...new Set([...(now || []), ...ids])];

  O01SEQ = {
    all() {
      const D = doc();
      return D
        ? shownOf(D.list).map(s => ({
            id: s.id,
            name: s.name,
            need: s.need,
            state: s.state,
            steps: s.steps.length,
            people: D.enrolled[s.id]?.length || s.people || 0
          }))
        : [];
    },
    open(personIds) {
      const D = doc();
      return joinable(D ? shownOf(D.list) : [], D?.enrolled ?? {}, personIds, s => !!needClosed(APP, s)).map(s => ({
        id: s.id,
        name: s.name,
        state: stateOf(s, D?.runs).st,
        steps: `${s.steps.length} ${s.steps.length === 1 ? "step" : "steps"} over ${dayAt(s)} days`
      }));
    },
    first(sequenceId, p) {
      const s = doc()?.list.find(x => x.id === sequenceId),
        x = s?.steps[0];
      return s && x ? { text: fill(x.b, valuesFor(APP, s, p)), from: account(CH[x.ch].from).name } : null;
    },
    join(sequenceId, personIds) {
      const D = doc(),
        s = D && shownOf(D.list).find(x => x.id === sequenceId);
      if (!D || !s) return "This sequence is no longer there: nobody was added";
      const now = D.enrolled[sequenceId] ?? [],
        all = added(now, personIds.map(String)),
        n = all.length - now.length;
      if (n) {
        D.enrolled[sequenceId] = all;
        s.people = all.length;
        AppStore.save(KEY);
        if (Q.K && document.body.dataset.cur === VIEW) Q.K.redraw();
      }
      return joinedSaid(n, s, firstStep(s));
    },
    of(personId) {
      const D = doc();
      return D
        ? shownOf(D.list)
            .filter(s => D.enrolled[s.id]?.includes(String(personId)))
            .map(s => ({ id: s.id, name: s.name, state: s.state }))
        : [];
    },
    runs: id => Object.values(doc()?.runs || {}).flatMap(r => r?.[String(id)] || [])
  };

  /* ---------- state of the screen ---------- */
  type State = typeof FRESH & {
    D: SeqDoc;
    /** what the list shows; null until the screen first draws */
    seqs: Seq[] | null;
    /** the page works on a copy that is never saved */
    copy: boolean;
    scope: string;
    /** the state of the address drawn last */
    last: string;
    /** the step drawn in the editor: it may have another place once a colleague's change came in */
    drawn: Step | null;
    /** the people ticked in Add people */
    add: Set<number>;
    /** the editor opens with the caret in the text */
    focus: boolean;
    /** the reasons are being asked: their window needs the page */
    asking: boolean;
    /** what the last test of the preview said */
    ai: { step: Step; busy?: boolean; note?: string; none?: boolean } | null;
    K: App | null;
  };
  const Q: State = {
    ...FRESH,
    D: { list: [], enrolled: {}, runs: {}, tests: [] },
    seqs: null,
    copy: false,
    scope: "team",
    last: "",
    drawn: null,
    add: new Set(),
    focus: false,
    asking: false,
    ai: null,
    K: null
  };
  const list = () => Q.seqs ?? [],
    seq = () => list().find(s => s.id === Q.sel),
    /** the sequence whose page is open; one beside the list is not */
    whole = () => (Q.mode === "list" ? undefined : seq());
  /** the open sequence, for a control that has no meaning without one */
  const openSeq = () => {
    const s = seq();
    if (!s) throw new Error("No sequence is open");
    return s;
  };
  const openStep = () => openSeq().steps[Q.step];
  const set = (K: App, to: Partial<State>) => {
    Object.assign(Q, to);
    K.redraw();
  };
  /** whether a colleague removed the step open in the editor; a step they only moved keeps being the open one */
  const gone = (K: App) => {
    const s = seq();
    if (!s || !Q.drawn || Q.mode !== "step") return false;
    const i = s.steps.indexOf(Q.drawn);
    if (i > -1) {
      Q.step = i;
      return false;
    }
    K.toast("A colleague removed this step");
    set(K, { mode: "open", over: "" });
    return true;
  };
  /** a change of the open step: not made when a colleague removed it, or when the sequence keeps its steps */
  const change = (K: App, does: (x: Step, s: Seq) => void, redraw = true) => {
    if (gone(K)) return;
    const s = openSeq();
    if (locked(s)) return void K.toast(LOCKED);
    does(s.steps[Q.step], s);
    save(s);
    if (redraw) K.redraw();
  };

  /* ---------- who and what for ---------- */
  const me = (K: App): Member => {
    const B = K.T?.members || [],
      kit = B.find(b => b.me),
      t = O01TEAM?.me?.();
    if (t?.n) return { ...(B[t.idx] || kit || {}), n: t.n, i: initials(t.n), me: true };
    return kit || { n: "You", i: "Y", me: true };
  };
  const member = (K: App, i: number) => {
    const b = K.T?.members[i % (K.T.members.length || 1)];
    return b?.me ? me(K) : b;
  };
  const sender = (K: App, s: Seq) => ownerIn(s, me(K), AppStore.me()?.userId, O01TEAM.ofUser);
  const owners = (K: App, s: Seq) => (data(K).real ? [sender(K, s)] : s.own.map(i => member(K, i)).filter(Boolean));
  const ownerOf = (K: App, s: Seq, p: Person) => owners(K, s)[K.idx(p) % s.own.length] ?? sender(K, s);
  const needOf = (K: App, s: Seq) => (s.need == null ? null : data(K).needs[s.need]);
  /** a sequence whose need is closed stays in the list with the Needs page's own words; it leaves the figures of the running
   *  sequences, and nothing on it adds people or starts it again */
  const needClosed = (K: App, s: Seq) => {
    const n = needOf(K, s);
    return n ? data(K).needClosed(n) : null;
  };
  const pos = (p: Person): Partial<Position> => p.positions?.[0] || {};
  /** the people a sequence's runs stopped as replied (the sequences job and the campaign's moves write it); a sample sequence keeps its own figure */
  const replied = (s: Seq, runs: Runs = Q.D.runs) =>
    ran(s, runs) ? Object.values(runs[s.id] || {}).filter(r => r?.stopped === "replied").length : s.replied || 0;
  const reached = (s: Seq) => Math.min(s.people, s.sent);
  const share = (s: Seq) => (reached(s) ? replied(s) / reached(s) : 0);
  const rate = (s: Seq) => Math.round(share(s) * 100);
  /** SAMPLE: a sequence of the sample holds figures and no record of its steps */
  const ran = (s: Seq, runs: Runs = Q.D.runs) => s.real && (!!runs[s.id] || data(APP).real);
  /** the steps sent in each of the last eight weeks */
  const weeksOf = (s: Seq) =>
    ran(s) ? sentByWeek(Q.D.runs[s.id] ?? {}) : spread(s.sent, s.state === "paused" ? 3 : s.own[0] % 3);

  const valuesFor = (K: App, s: Seq, p?: Person): { [variable: string]: string } => {
    const n = needOf(K, s);
    return {
      first: p ? K.first(p) : "",
      company: p ? (pos(p).company || "").trim() : "",
      role: p ? (pos(p).title || p.current || "").trim() : "",
      title: n ? n.need : "consultant",
      sector: sector(n, data(K).real),
      me: sender(K, s).n.split(" ")[0]
    };
  };
  const people = (K: App, s: Seq) => {
    const by = new Map(K.P.map(p => [pid(K, p), p]));
    return (Q.D.enrolled[s.id] || [])
      .flatMap(id => by.get(String(id)) ?? [])
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  };
  const byScore = (K: App) => K.P.toSorted((a, b) => (b.score ?? 0) - (a.score ?? 0));
  /** the people a message is previewed for: those in the sequence, everyone while it has none */
  const readers = (K: App, s: Seq) => {
    const P = people(K, s);
    return P.length ? P : byScore(K);
  };

  /* ---------- the accounts, as the Connections screen reads them ---------- */
  const account = (from: string) => accountOf(from, APPSERVICE, O01CONN?.accounts?.() ?? []);
  /** asks the servers for the accounts once, never with nostore=1; the screen draws again on each answer */
  let asked = false;
  const readAccounts = () => {
    if (asked || !O01CONN?.refresh || !AppStore || AppStore.off) return;
    asked = true;
    Promise.resolve(O01CONN.refresh()).catch(e => console.info(`[app sequences] connections: ${e}`));
  };
  window.addEventListener("o01conn", () => {
    if (Q.K && document.body.dataset.cur === VIEW) Q.K.redraw();
  });

  /* ---------- how things stand, in words ---------- */
  const runOf = (K: App, s: Seq, p: Person): Run | undefined => Q.D.runs[s.id]?.[pid(K, p)];
  /** where a person stands in a sequence, from their own run */
  function where(K: App, s: Seq, p: Person): Where {
    const R = runOf(K, s, p),
      plan0 = notReady("messaging") ? null : nextStep(s, R, APPSENDING.zone, new Date(), dueDay()),
      next = plan0 ? goesAt(plan0.day) : "",
      done = Object.keys(R?.steps ?? {}).length,
      w: Where =
        R && done
          ? doneLine(R, s, done)
          : { at: 0, done: 0, st: "First step to go", tone: "mute", ic: "clock", next: "" },
      l = runLine(R);
    return { ...w, ...l, next: l ? "" : next || (w.next === "When accepted" ? w.next : ""), day: plan0?.day };
  }
  /** the filters of the people of a sequence */
  const FILTERS: { [filter: string]: (w: Where) => boolean } = {
    all: () => true,
    due: w => !!w.day && w.day <= dueDay(),
    wait: w => /Waiting/.test(w.st),
    stop: stopped
  };
  /* ---------- the figures ---------- */
  const listed = (tab = Q.state) =>
    list().filter(s =>
      tab === "all" ? !["draft", "archived"].includes(s.state) : s.state === (tab === "arch" ? "archived" : tab)
    );
  const rows = (K: App) => listed().filter(s => Q.scope !== "mine" || owners(K, s).some(b => b.me));
  function overview(K: App) {
    const S = listed("all").filter(s => !needClosed(K, s)),
      { enrolled, runs } = Q.D,
      F = figuresOf({ list: S, enrolled, runs }, APPSENDING.zone, new Date(), dueDay()),
      limit: { [k: string]: number } = { ...LIMITS, ...(O01TEAM?.rules().lim ?? {}) },
      today = plan().day === "Today",
      told = weekdays(
        S.reduce((a, s) => a + (ran(s) ? 0 : (weeksOf(s).at(-1) ?? 0)), 0),
        F.days.slice(0, 7)
      ),
      ppl = S.reduce((a, s) => a + s.people, 0),
      rep = S.reduce((a, s) => a + replied(s), 0);
    return {
      sequences: S.length,
      people: ppl,
      /* SAMPLE: a sample sequence keeps its own figure, as in its line of the list */
      sent30: S.reduce((a, s) => a + (ran(s) ? 0 : s.sent), F.sent30),
      dry30: F.dry30,
      replied: rep,
      share: Math.round((rep / Math.max(1, ppl)) * 100),
      weeks: S.map(weeksOf).reduce((a, by) => a.map((v, i) => v + by[i]), Array<number>(8).fill(0)),
      due: F.due[7] + (today ? 0 : F.due[8]),
      dueName: `Due ${plan().day.toLowerCase()}`,
      next: F.due[7] || F.due[8] ? `next at ${clock(plan().l)}` : "",
      days: F.labels.map((label, i) => ({
        label,
        n: i < 7 ? F.sent[i] + told[i] : F.due[i],
        sent: i < 7,
        today: i === 7
      })),
      limits: [
        ["Invitations", "inv"],
        ["Messages", "msg"],
        ["Paid messages", "inm"],
        [APPSERVICE.emailHead, "mail"]
      ].map(([label, k]) => ({ label, used: F.used[k], of: limit[k] }))
    };
  }
  /** the first sends to come, at most three */
  const nextSends = (K: App, s: Seq) =>
    people(K, s)
      .map(p => ({ p, w: where(K, s, p) }))
      .filter(x => x.w.next && x.w.day)
      .sort((a, b) => String(a.w.day).localeCompare(String(b.w.day)))
      .slice(0, 3);
  const figures = (s: Seq) => figuresOfSteps(s, Q.D.runs[s.id] ?? {});
  /** every step the job recorded, step by step */
  const records = (K: App, s: Seq) => {
    const by = new Map(K.P.map(p => [pid(K, p), p]));
    return Object.entries(Q.D.runs[s.id] || {})
      .flatMap(([id, run]) => {
        const p = by.get(id);
        return p ? Object.entries(run.steps || {}).map(([i, r]) => ({ p, i: +i, r })) : [];
      })
      .sort((a, b) => a.i - b.i || String(a.r.at).localeCompare(String(b.r.at)));
  };
  /* ---------- Write with AI: POST ai/write-message; the step changes only on a real answer (ai-draft.ts) ---------- */
  type UiDoc = { lang: { [key: string]: string } };
  let UI: UiDoc | null = null;
  const ui = () => {
    UI ??= AppStore.get("ui.sequences", { lang: {} }, 1);
    if (!UI.lang || typeof UI.lang !== "object") UI.lang = {};
    return UI;
  };
  const LANGS: { [lang: string]: string } = { en: "English", fr: "French", nl: "Dutch" };
  /** the language of a step's next draft: the sequence's own until another is picked */
  const draftLang = (s: Seq, i: number) => {
    const v = ui().lang[`${s.id}:${i}`];
    return v in LANGS ? v : String(s.lang || "EN").toLowerCase();
  };
  async function write(K: App) {
    const s = openSeq(),
      i = Q.step,
      x = s.steps[i],
      p = readers(K, s).at(0),
      n = needOf(K, s),
      v = valuesFor(K, s, p),
      c = CH[x.ch];
    if (noAi()) return set(K, { ai: { step: x, none: true } });
    set(K, { ai: { step: x, busy: true } });
    const body: import("../../../src/screen-types.ts").WriteMessageBody = {
      person: {
        name: p?.short,
        first: v.first,
        current: p?.current || "",
        title: (p && pos(p).title) || "",
        company: v.company,
        city: p ? K.city(p) : ""
      },
      need: { title: n ? n.need : "consultant", client: n ? n.client : "" },
      step: { channel: c.l, intent: i ? `follow-up, step ${i + 1}` : "first contact" },
      tone: "short, warm, professional",
      language: draftLang(s, i)
    };
    const r = draftOf(await AppStore.ai("write-message", body).catch((e: unknown) => e));
    if ("none" in r)
      Q.ai = { step: x, note: r.none === "unread" ? "AI not reached. Try again." : "", none: r.none === "no-ai" };
    else {
      /* the answer is written for one person: their name and company become the variables again */
      Object.assign(x, { b: asTemplate(r.text, v).slice(0, c.max || 5000), ok: false, ai: true });
      if (c.subj && r.subject) x.subj = asTemplate(r.subject, v);
      Q.ai = { step: x };
      save(openSeq());
      K.toast(`Written by AI. Check it${dryRuns() ? ": every send stays a dry run" : ""}`);
    }
    if (document.body.dataset.cur === VIEW) K.redraw();
  }
  document.addEventListener("app:connected", e => {
    if (Q.ai?.none && "detail" in e && e.detail === "ai-steps") Q.ai = null;
  });

  /* ---------- a new sequence ---------- */
  /** the open needs a sequence can be for; a need that closed since is no longer the pick */
  const openNeeds = (K: App) => {
    const ns = data(K)
      .openNeeds()
      .map(o => o.n);
    if (Q.needFor !== -1 && !ns.some(n => n.i === Q.needFor)) Q.needFor = ns.length ? ns[0].i : -1;
    return ns;
  };
  /** creates a draft from the pick of New sequence */
  function make(K: App): Seq {
    const n = Q.needFor >= 0 ? data(K).needs[Q.needFor] : null;
    let steps: Step[], name: string, ready: string;
    if (Q.way === "blank") {
      steps = [{ ch: Q.channel, d: 0, b: "Hello {first}, ", subj: "" }];
      name = Q.name.trim() || (n ? `${n.need}, new sequence` : "New sequence");
      ready = "blank";
    } else if (Q.way === "copy") {
      const c = list().find(s => s.id === Q.pick);
      if (!c) throw new Error(`No sequence ${Q.pick} to copy`);
      steps = c.steps.map(x => ({ ...x, ok: false }));
      name = `${c.name} (copy)`;
      ready = c.name;
    } else {
      const r = readyOf(Q.pick);
      steps = withTexts(r.steps);
      name = `${n ? n.need : "Pool"}, ${r.name.toLowerCase()}`;
      ready = r.name;
    }
    const fitted: string[] = [];
    const s: Seq = {
      id: `d${Date.now() % 1e6}`,
      name,
      need: n ? n.i : null,
      needId: n?.uid || null,
      steps: fit(steps, fitted),
      own: [0],
      state: "draft",
      people: 0,
      sent: 0,
      replied: 0,
      fresh: true,
      ready,
      lang: Q.lang,
      real: false,
      rules: [true, true, true, false],
      ...(fitted.length ? { fitted } : {})
    };
    Q.D.list.unshift(s); /* the stored list: what shows may be a view of it */
    Q.seqs = shownOf(Q.D.list);
    return s;
  }
  const made = (s: Seq) =>
    `Draft made from ${s.ready === "blank" ? "a blank start" : s.ready}. Check each step, then add people`;
  /** opens New sequence; `pick` is what the empty screen offers: a ready one, or "blank" */
  const startNew = (K: App, pick = "r1") =>
    set(K, { over: "new", ...(pick === "blank" ? { way: "blank", pick: "" } : { way: "ready", pick }) });

  /* ---------- the state of the address ---------- */
  const contacted = (K: App, p: Person) => K.stage(p) === REPLIED || K.stage(p) === "Interview";
  const offered = (K: App, s: Seq) => {
    const n = needOf(K, s),
      of = new Set(n ? O01NEEDPPL.of(n).people : []);
    return offeredOf(K.P, n, (need, p) => (of.has(p) ? O01NEEDPPL.step(need, p) : undefined), data(K).canContact);
  };
  /** ticked at first: only those already selected for the need of the sequence, never the whole pool */
  const tickSelected = (K: App, s: Seq) =>
    new Set(offered(K, s).flatMap(({ p, step }) => (step === 1 && !contacted(K, p) ? [K.idx(p)] : [])));
  function reset(K: App, st: string) {
    const D0 = doc(K);
    if (!D0) throw new Error("The sequences document is not loaded");
    Q.copy = st === "draft" || st === "add";
    const D: SeqDoc = Q.copy ? structuredClone(D0) : D0;
    Object.assign(Q, FRESH, { D, seqs: shownOf(D.list), ai: null, add: new Set(), drawn: null });
    /* an address that names a state opens the sample's first sequence when it shows, else the first that shows: never a hidden one */
    const first = (list().find(s => s.id === "s1") || list()[0])?.id ?? "";
    if (st === "panel") Q.sel = first;
    if (["open", "step", "preview", "people"].includes(st) && first)
      Object.assign(Q, {
        sel: first,
        mode: st === "step" || st === "preview" ? "step" : "open",
        over: st === "preview" ? "preview" : "",
        tab: st === "people" ? "people" : "steps",
        step: 1
      });
    if (st === "new") Q.over = "new";
    if (Q.copy) {
      const s = make(K);
      Object.assign(Q, { sel: s.id, mode: "open", over: st === "add" ? "add" : "" });
      if (st === "add") {
        for (const x of s.steps) x.ok = true;
        Q.add = tickSelected(K, s);
      }
    }
  }
  /** what the screen shows now: called by each draw, before it reads anything else */
  function open(K: App, st: string) {
    Q.K = K;
    if (st !== Q.last || !Q.seqs) {
      Q.last = st;
      reset(K, st);
    }
    /* the people of a sequence are those in it now, a colleague's additions included; the sample's others keep their own figure */
    for (const s of Q.D.list) s.people = Q.D.enrolled[s.id]?.length || s.people;
    const s = seq();
    if (s) {
      Q.step = Math.min(Q.step, s.steps.length - 1);
      Q.drawn = s.steps[Q.step];
    }
    return s;
  }

  /* ---------- what a control does ---------- */
  const toList = (K: App) => set(K, { mode: "list", sel: "", person: -1 });
  const does = {
    startNew,
    toList,
    pickState: (K: App, state: string) => set(K, { state, sel: "" }),
    pickScope: (K: App, scope: string) => set(K, { scope, sel: "" }),
    /** the panel of a sequence beside the list; the same one again closes it */
    pick: (K: App, id: string) => set(K, { sel: Q.sel === id ? "" : id }),
    openOne: (K: App) => set(K, { mode: "open", tab: "steps" }),
    pickTab: (K: App, tab: string) => set(K, { tab, person: -1 }),
    rename(name: string) {
      const v = name.replace(/\s+/g, " ").trim();
      if (!v) return;
      openSeq().name = v.slice(0, 120);
      save();
    },
    duplicate(K: App) {
      const s = openSeq(),
        fitted: string[] = [],
        c: Seq = {
          ...structuredClone(s),
          id: `d${Date.now() % 1e6}`,
          name: `${s.name} (copy)`,
          state: "draft",
          people: 0,
          sent: 0,
          replied: 0,
          fresh: true,
          ready: s.name,
          real: false
        };
      c.steps = fit(c.steps, fitted).map(x => ({ ...x, ok: false }));
      delete c.fitted;
      if (fitted.length) c.fitted = fitted;
      if (campaigns()) c.rules = [...(c.rules || [true, true, true]).slice(0, 3), false];
      Q.D.list.unshift(c);
      save();
      K.toast("Duplicated as a draft. Check each step, then add people");
      set(K, { seqs: shownOf(Q.D.list), sel: c.id, mode: "open", tab: "steps" });
    },
    archive(K: App) {
      const s = openSeq();
      if (s.state === "archived") {
        s.state = s.prev || "paused";
        K.toast("Restored from the archive");
      } else {
        s.prev = s.state === "active" ? "paused" : s.state;
        s.state = "archived";
        Object.assign(Q, { mode: "list", sel: "", state: "arch" });
        K.toast("Archived. Nothing goes out from it");
      }
      save();
      K.redraw();
    },
    pause(K: App) {
      const s = openSeq();
      /* asked again here: a button drawn before the messaging was taken away starts nothing either */
      if (s.state === "paused" && notReady("messaging")) return;
      s.state = s.state === "paused" ? "active" : "paused";
      save(s.state === "active" ? s : undefined);
      K.toast(
        s.state === "paused"
          ? "Paused. Nothing goes out until you start it again"
          : `Running again${dryRuns() ? ", in dry run" : ""}`
      );
      K.redraw();
    },
    setRule(K: App, k: number, on: boolean) {
      const s = openSeq();
      s.rules = [0, 1, 2, 3].map(j => (j === k ? on : rule(s, j)));
      save(s);
      K.redraw();
    },
    setLang(K: App, lang: string) {
      openSeq().lang = lang;
      save();
      K.redraw();
    },

    /* the steps */
    edit: (K: App, step: number, focus = false) => set(K, { step, focus, mode: "step" }),
    preview(K: App, step: number) {
      if (!gone(K)) set(K, { step, mode: "step", over: "preview" });
    },
    /** one layer back: what lies over the page, then the editor */
    back: (K: App) => set(K, Q.over ? { over: "" } : { mode: "open" }),
    check(K: App) {
      if (gone(K)) return;
      const s = openSeq(),
        x = openStep();
      x.ok = !x.ok;
      save();
      if (x.ok && s.fresh) {
        const n = s.steps.findIndex(y => !y.ok);
        if (n > -1) Q.step = n;
        else Q.mode = "open";
        K.toast(
          n > -1 ? `Step ${n + 1} of ${s.steps.length}: check it next` : "Every step is checked. Add people to start"
        );
      }
      K.redraw();
    },
    looksRight(K: App) {
      if (gone(K)) return;
      openStep().ok = true;
      save();
      set(K, { over: "" });
    },
    setChannel: (K: App, ch: string) =>
      change(K, x => {
        x.ch = ch;
        if (campaigns() && ch === "inv") x.b = "";
        if (CH[ch].subj && !x.subj) x.subj = "{title}";
      }),
    setDays: (K: App, d: number) =>
      change(K, x => {
        x.d = Math.max(3, Math.min(28, d));
      }),
    setText: (K: App, b: string) =>
      change(K, x => {
        x.b = b;
        if (Q.ai?.none) Q.ai = null;
      }),
    setSubject: (K: App, subj: string) =>
      change(K, x => {
        x.subj = subj;
      }),
    removeStep(K: App) {
      if (openSeq().steps.length < 2) return;
      if (campaigns() && Q.step === 0) return void K.toast(`Step 1 stays: ${FIRST}`);
      change(K, (_, s) => {
        s.steps.splice(Q.step, 1);
        s.steps[0].d = 0;
        Q.step = Math.max(0, Q.step - 1);
        K.toast("Step removed");
      });
    },
    addStep(K: App) {
      const s = openSeq();
      if (gone(K)) return;
      if (locked(s)) return void K.toast(LOCKED);
      s.steps.push({ ch: "msg", d: 7, b: "{first}, ", subj: "", ok: false });
      save();
      set(K, { step: s.steps.length - 1, mode: "step" });
    },
    setDraftLang(K: App, lang: string) {
      ui().lang[`${Q.sel}:${Q.step}`] = lang;
      if (!Q.copy) AppStore.save("ui.sequences");
      K.redraw();
    },
    write: (K: App) => (gone(K) ? undefined : locked(openSeq()) ? K.toast(LOCKED) : write(K)),
    /** the person before or after in the preview */
    reader(K: App, by: number) {
      const n = readers(K, openSeq()).length;
      set(K, { who: ((Q.who % n) + by + n) % n });
    },

    /* the people */
    pickFilter: (K: App, filter: string) => set(K, { filter }),
    pickPerson: (K: App, i: number) => set(K, { person: Q.person === i ? -1 : i }),
    stop(K: App, p: Person) {
      const RR = (Q.D.runs[Q.sel] ??= {}),
        r = (RR[pid(K, p)] ??= { steps: {} });
      r.stopped = true;
      save();
      K.toast("Stopped for this person");
      K.redraw();
    },
    askPeople(K: App) {
      if (Q.sel) set(K, { over: "add", add: tickSelected(K, openSeq()) });
    },
    tick(K: App, i: number) {
      if (!Q.add.delete(i)) Q.add.add(i);
      K.redraw();
    },
    /** adds the ticked people and starts the sequence; the open needs they are not in yet first ask why each person fits */
    async addPeople(K: App) {
      if (notReady("messaging")) return;
      const s = openSeq(),
        ps = [...Q.add].flatMap(i => K.P[i] ?? []);
      set(K, { asking: true });
      const go = await O01REASON.askSequence(K, O01X, ps, s.name);
      Q.asking = false;
      if (!go) return K.redraw();
      const ids = added(
        Q.D.enrolled[s.id],
        ps.map(p => pid(K, p))
      );
      Q.D.enrolled[s.id] = ids;
      Object.assign(s, {
        people: ids.length,
        state: "active",
        real: true /* step 1 is the sequences job's to send and record */,
        sent: Object.values(Q.D.runs[s.id] || {}).flatMap(r =>
          Object.values(r.steps || {}).filter(x => x?.dry === false)
        ).length
      });
      save();
      K.toast(`${s.people} people in the sequence. ${firstStep(s)}`);
      set(K, { mode: "open", over: "", tab: "people" });
    },

    /* New sequence */
    pickWay: (K: App, way: string) =>
      set(K, { way, pick: way === "ready" ? "r1" : way === "copy" ? (list()[0]?.id ?? "") : "" }),
    setNew: (K: App, to: Partial<Pick<State, "pick" | "needFor" | "lang" | "channel" | "name">>) => set(K, to),
    use(K: App) {
      const s = make(K);
      save();
      K.toast(made(s));
      set(K, { sel: s.id, mode: "open", over: "", tab: "steps", name: "" });
    }
  };

  /* the top bar draws its buttons as text: their clicks come here */
  document.addEventListener("click", e => {
    const { K } = Q,
      t =
        e.target instanceof Element
          ? e.target.closest<HTMLElement>("[data-sq-new],[data-sq-list],[data-sq-top]")
          : null;
    if (!t || !K || document.body.dataset.cur !== VIEW) return;
    e.preventDefault();
    if (t.dataset.sqNew != null) startNew(K, t.dataset.sqPick);
    else if (t.dataset.sqList != null) toList(K);
    else does.askPeople(K);
  });

  shared.SCREENS ||= {};
  shared.SCREENS[VIEW] = {
    title: "Sequences",
    icon: "workflow",
    nav: VIEW,
    states: [
      ["loaded", "The list"],
      ["panel", "A sequence beside the list"],
      ["open", "One sequence, its steps"],
      ["step", "A step being edited"],
      ["preview", "The message for one person"],
      ["people", "The people in it"],
      ["new", "New: blank or from a ready one"],
      ["draft", "A draft from a ready one, with its guide"],
      ["add", "Add people, then it starts"]
    ],
    view: () => import("./sequences/sequences.tsx"),
    /* data-go too: on a phone the top bar shows the link as its back arrow */
    crumbs: K =>
      whole() ? `${K.ic("arrow-left")}<a data-sq-list data-go="${VIEW}">All sequences</a>` : "<b>Sequences</b>",
    acts(K) {
      const s = whole(),
        /* the one main button of the page; a draft whose steps are not checked has its own, under the painting */
        add = !!s && !(s.fresh && s.steps.some(x => !x.ok)),
        fresh = `<button class="btn ${s ? "" : "pri"}" data-sq-new>${K.ic("plus")}<span class="lbl">New sequence</span>${K.kbd("N")}</button>`;
      return s
        ? `${fresh}<button class="btn ${add ? "pri" : ""}" data-sq-top ${needClosed(K, s) ? `disabled data-tip="The need is closed"` : ""}>${K.ic("user-plus")}<span class="lbl">Add people</span></button>`
        : fresh;
    },
    esc(K) {
      if (Q.asking) return;
      if (Q.over || Q.mode === "step") does.back(K);
      else if (Q.person > -1) set(K, { person: -1 });
      else if (Q.mode === "list" && Q.sel) set(K, { sel: "" });
      else return;
      return true;
    },
    key(k, _, K) {
      if (k === "n" && Q.over !== "new") {
        startNew(K);
        return true;
      }
      if (Q.over === "preview" && ["arrowright", "arrowleft", "j", "k"].includes(k)) {
        does.reader(K, k === "arrowright" || k === "j" ? 1 : -1);
        return true;
      }
    }
  };

  return {
    ...does,
    Q,
    CH,
    VARS,
    READY,
    LANGS,
    FILTERS,
    LOCKED,
    REPLIED,
    open,
    data,
    campaigns,
    kinds,
    locked,
    fit,
    fitNote,
    guide,
    added,
    replied,
    reached,
    share,
    weeksOf,
    rate,
    rule,
    hours,
    firstStep,
    dryRuns,
    dryNote,
    goesFrom,
    clock,
    goesFirst,
    me,
    owners,
    sender,
    ownerOf,
    needOf,
    needClosed,
    pos,
    dayAt,
    valuesFor,
    fill,
    people,
    readers,
    account,
    readAccounts,
    waitsFor,
    stateOf,
    sentAt,
    doneLine,
    runLine,
    runOf,
    where,
    stopped,
    planned,
    listed,
    rows,
    overview,
    gist,
    nextSends,
    figures,
    records,
    draftLang,
    openNeeds,
    contacted,
    offered,
    texts: (steps: Step[]) => withTexts(steps),
    isEmpty: (K: App) => data(K).real && !data(K).count(list())
  };
}
