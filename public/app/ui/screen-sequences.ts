/* Moonshine version: Sequences (lane sequences, prefix o01sq-). A sequence is a set of timed contact steps: network invitation, network message,
   paid message, email from the mailbox. Every send is a dry run. Reference: the Juicebox sequences screens (list with numbers and a schedule chart,
   create from a ready sequence, steps on the left and the message on the right, variables in the text, preview for one person).
   His finding on the first version: "Some screens/journeys are unfinished (e.g., start from template, clicking on a template, no way of
   knowing what to do here)". Here a ready sequence explains itself by its steps, a click shows its messages, and "Use this sequence"
   leads to a draft with a three-part guide: pick a start, check each step, add people.
   REAL: the need of the data and its client, the ten people (names, photos, companies, stages), the members.
   SAMPLE: every other sequence, message text and ready sequence. The overview's figures are x.sequences' own (sequence-figures.ts). */
import type { App, Member, Need, Person, Position, Screen } from "../../../src/screen-types.ts";
/** one timed step of a sequence */
export type Step = {
  ch: string;
  d: number;
  b: string;
  subj?: string;
  ok?: boolean;
  ai?: boolean;
  cond?: string;
  send?: string;
};
/** a step the sequences job sent or planned */
export type Sent = StepRecord & { at?: string };
/** what happened to one person in one sequence (or, under "@campaign", to the campaign) */
export type Run = {
  steps?: { [step: string]: Sent };
  stopped?: boolean | string;
  held?: string;
  status?: string;
  accepted?: boolean;
};
export type Runs = { [sequenceId: string]: { [personId: string]: Run } };
export type Seq = {
  id: string;
  name: string;
  need: number | null;
  needId?: string | null;
  steps: Step[];
  own: number[];
  state: string;
  people: number;
  sent: number;
  replied: number;
  real?: boolean;
  ready?: string;
  fresh?: boolean;
  lang?: string;
  rules?: boolean[];
  fitted?: string[];
  prev?: string;
};
/** the saved document "x.sequences" */
export type SeqDoc = {
  list: Seq[];
  enrolled: { [sequenceId: string]: string[] };
  runs: Runs;
  tests: { seq: string; step: number; ch: string; at: string; on: string; dry: boolean }[];
};
export type RunLine = { st: string; tone: string; ic: string };
export type Where = { at: number; done: number; st: string; tone: string; ic: string; next: string; day?: string };
/** a connected account */
export type Acc = { id: string; live?: boolean; paused?: boolean; sample?: boolean; state: string };
/** a ready sequence */
export type Ready = {
  id: string;
  name: string;
  ic: string;
  best: string;
  langs: string[];
  rate: number;
  steps: Step[];
};
export type UiDoc = { lang: { [key: string]: string } };
/** what the other screens read */
export type SeqApi = {
  added(now: string[] | undefined, ids: string[]): string[];
  replied(s: Seq | null | undefined, runs?: Runs | null): number;
  all(): { id: string; name: string; need: number | null; state: string; steps: number; people: number }[];
  enroll(sequenceId: string, personIds: (string | number)[]): number;
  of(personId: string | number): { id: string; name: string; state: string }[];
  /** what happened to a person in every sequence, a deleted one too */
  runs(personId: string | number): Run[];
  line(K: App, run: Run | null | undefined): RunLine | null;
  firstStep(s?: Pick<Seq, "rules">): string;
  kinds(i: number): string[];
  locked(s: Seq | null | undefined): boolean;
  fit(steps: Step[], notes?: string[]): Step[];
  done(run: Run, s: Seq, done: number): Where;
  guide(K: App, s: Seq): string;
  hours(s: Seq): string;
  pill(K: App, s: Seq, runs?: Runs): string;
};
import { AppStore } from "./store.ts";
import { APPBRAND, APPSENDING, APPSERVICE, APPWORDS, plural } from "./words.ts";
import { asTemplate, draftOf, dropAiLine, noAi, noAiLine } from "./ai-draft.ts";
import { nothingConnected, partState } from "./not-connected.ts";
import { O01CLOCK, O01LOGO, O01X } from "./data.ts";
import { O01REASON } from "./reason.ts";
import { O01CONN } from "./screen-connections.ts";
import { O01TEAM } from "./screen-team.ts";
import { dayTime } from "./last-contact.ts";
import type { StepRecord } from "./sequence-figures.ts";
import { dayAfter, dayIn, figuresOf, LIMITS, nextStep, sendDay, sendTime, stepCounts } from "./sequence-figures.ts";
import { APP } from "../_kit/app.ts";
import { shared } from "./shared.ts";
import { field, must, near, one, oneOf, qsa } from "./dom.ts";

export let O01SEQ: SeqApi;
export let O01SEQNEW: {
  ready(): { id: string; name: string; line: string }[];
  create(K: App, pick: string | null | undefined, name: string): Seq;
};
export let O01SEQSAMPLE: (id: string) => { steps: string; state: string; people: number } | null;
export let __o01sqDoc: boolean | undefined;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  (function () {
    const reg = (id: string, def: Omit<Screen, "states"> & { states?: string[][] }) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    let XX: import("../../../src/screen-types.ts").Needs | undefined;
    const data = (K: App) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("the needs document is not built yet");
      return (XX = shared.O01(K));
    };
    const LG = (K: App, n: Need | null | undefined, s: string) => O01LOGO(K, n, s);
    /* a phone (a window of 760 px or less): the head's actions go to the top bar; a sequence beside the list and a step's editor open as sheets */
    const PH = () => !!window.matchMedia && matchMedia("(max-width:760px)").matches;
    const AW =
      APPWORDS; /* the stage names of the settings (ui/words.ts); AW.KEY: the fixed keys a person's stage is kept under */

    /* ---------- channels and variables ---------- */
    const CH: {
      [ch: string]: { l: string; s: string; ic: string; from: string; max?: number; unit?: string; subj?: boolean };
    } = {
      inv: {
        l: `${APPSERVICE.networkHead} invitation`,
        s: "Invitation",
        ic: "user-plus",
        from: "LinkedIn",
        max: 300,
        unit: "note"
      },
      msg: {
        l: `${APPSERVICE.networkHead} message`,
        s: "Message",
        ic: "message-square",
        from: "LinkedIn",
        max: 1900
      },
      inm: { l: "Paid message", s: "Paid message", ic: "mail-plus", from: "LinkedIn Recruiter", max: 1900, subj: true },
      out: {
        l: APPSERVICE.email === "e-mail" ? "Email" : `Email from ${APPSERVICE.email}`,
        s: "Email",
        ic: "mail",
        from: "Outlook",
        subj: true
      }
    };
    const CHK: string[] = ["inv", "msg", "inm", "out"];
    /* The messaging connection runs each sequence as its own campaign (boot.ts app.messaging.campaigns): an invitation first, with
     no note (a message reaches only people already connected), then messages only, no approval before each send, and the steps
     of a started sequence stay as they are. */
    const CMP = () => !!(APPSERVICE && APPSERVICE.campaigns);
    const kindsAt = (i: number) => (CMP() ? (i ? ["msg"] : ["inv"]) : CHK);
    const locked = (s: Seq | null | undefined) =>
      CMP() && !!s && s.state !== "draft"; /* no sequence open (the New sequence sheet): nothing is locked */
    const FIRST = "a campaign starts with an invitation: a message reaches only people already connected";
    /* the steps as a campaign takes them: the first invitation goes first, with no note; messages keep their order; any other step
     is left out; an invitation is put first when there is none, and a message after it when there is none. Each change is
     said in notes (pushed there), never made silently. */
    const fitSteps = (steps: Step[], notes: string[] = []) => {
      if (!CMP()) return steps;
      const at = (x: Step, i: number) => `step ${i + 1} (${CH[x.ch] ? CH[x.ch].s.toLowerCase() : x.ch})`,
        k = steps.findIndex(x => x.ch === "inv"),
        out: Step[] = [];
      if (k < 0) notes.push(`an invitation was put first: ${FIRST.split(": ")[1]}`);
      else {
        if (k) notes.push(`${at(steps[k], k)} was moved first: ${FIRST}`);
        if (String(steps[k].b || "").trim())
          notes.push(`the invitation's note was taken out: a campaign's invitation has none`);
      }
      out.push(k < 0 ? { ch: "inv", d: 0, b: "", subj: "" } : { ...steps[k], d: 0, b: "" });
      steps.forEach((x, i) => {
        if (i === k) return;
        if (x.ch === "msg") out.push(x);
        else
          notes.push(
            `${at(x, i)} was left out: ${x.ch === "inv" ? "an invitation goes only first" : "a campaign sends an invitation and messages only"}`
          );
      });
      if (out.length < 2) {
        out.push({ ch: "msg", d: 3, b: "Hello {first}, ", subj: "", cond: "Once the invitation is accepted" });
        notes.push("a message was added after the invitation: a campaign sends at least one");
      }
      return out;
    };
    /* what fitSteps changed in a draft, shown on its guide until it is checked */
    const fitNote = (K: App, s: Seq) =>
      Array.isArray(s.fitted) && s.fitted.length
        ? `<p class="o01sq-note">${K.ic("info")}Changed to run as a campaign: ${s.fitted.map(x => K.esc(x)).join("; ")}.</p>`
        : "";
    const LOCKED = "A started sequence keeps its steps: duplicate it to change them";
    const VARS: [string, string][] = [
      ["first", "First name"],
      ["company", "Current company"],
      ["role", "Current role"],
      ["title", "Title of the need"],
      ["sector", "Sector of the client"],
      ["me", "Your first name"]
    ];
    const VL = Object.fromEntries(VARS);
    const WIN = [APPSENDING.start, APPSENDING.end],
      plan = () => sendTime(APPSENDING, new Date());
    const whenOf = (v: string) => (v || "").replace(/^Today /, "").replace(/^Tomorrow (.*)$/, "$1 tomorrow");
    const dayNow = () => dayIn(APPSENDING.zone)(new Date()),
      dueDay = () => dayAfter(dayNow(), plan().day === "Today" ? 0 : 1);
    /* the day and hour a planned step goes: what is due today goes in what is left of the sending hours, else tomorrow */
    const goesAt = (day: string) =>
      day <= dueDay()
        ? plan().l
        : `${day === dayAfter(dayNow(), 1) ? "Tomorrow" : new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} ${WIN[0]}`;

    /* ---------- sample message texts (invented), each with its variables ---------- */
    const T: { [text: string]: string } = {
      inv1: "Hello {first}, I am Business Manager at our firm. We look for a {title} on {sector} projects in Belgium, and your work at {company} fits well. Can we connect?",
      msg1: "Thank you for connecting, {first}.\nThe assignment: {title} on {sector} works, contracts and claims, start in January, French and Dutch.\nWould you send me your CV and your availability? A call of 15 minutes this week also works.\n{me}",
      out1s: "{title} on {sector} works, start in January",
      out1:
        "Hello {first},\nI wrote to you on " +
        APPSERVICE.network +
        " last week. In short: a {title} assignment on {sector} works in Belgium, 12 months, start in January.\nYour years as {role} at {company} match what the team asks for.\nCould you send me your CV and the date you are free?\nBest regards,\n{me}",
      msg2: "{first}, a short follow-up on my message. Is it the timing, or the role? One line is enough, and I stop here.",
      inm1s: "A {title} role on {sector} works",
      inm1: "Hello {first},\nI am Business Manager at a consulting firm in Brussels. A client in {sector} looks for a {title} for 12 months.\nYour experience at {company} is close to what they need. Are you open to a short call this week?\n{me}",
      inm2: "{first}, I come back once on my message. If the timing is wrong, tell me when to write again.",
      out2s: "Following up: {title}",
      out2: "Hello {first},\nA short follow-up on my email. The client meets candidates next week. Should I keep a place for you?\n{me}",
      gr1: "Hello {first}, congratulations on your degree. Our firm starts young engineers on {sector} projects every quarter. Can we connect?",
      gr2: "Thank you, {first}. Our next start is in February: training, then a first project in {sector}. Would you like the details?",
      gr3: "{first}, the places for February close on 20 December. Should I send the form?",
      ow1: "Hello {first}, I saw that you are open to new roles. A client in {sector} looks for a {title} now. Interested in the details?",
      ow2: "{first}, the client decides this week. Shall I send your profile, yes or no?"
    };
    const st = (ch: string, d: number, b: string, x: Partial<Step> = {}) => ({
      ch,
      d,
      b,
      ...x
    });
    /* The ready sequences a member starts from (field facts of the first version: Specific mission, Young graduate, Open to Work,
     General screening, in French, Dutch and English). SAMPLE texts. */
    const READY: Ready[] = [
      {
        id: "r1",
        name: "Specific mission",
        ic: "target",
        best: "A client need with a precise profile. Warm first, email last.",
        langs: ["FR", "NL", "EN"],
        rate: 24,
        steps: [
          st("inv", 0, "inv1", { send: WIN[0] }),
          st("msg", 3, "msg1", { cond: "Once the invitation is accepted" }),
          st("out", 4, "out1", { subj: "out1s" }),
          st("msg", 7, "msg2")
        ]
      },
      {
        id: "r2",
        name: "Young graduate",
        ic: "graduation-cap",
        best: "People out of school in the last two years. Short and friendly.",
        langs: ["FR", "NL", "EN"],
        rate: 31,
        steps: [
          st("inv", 0, "gr1"),
          st("msg", 3, "gr2", { cond: "Once the invitation is accepted" }),
          st("msg", 5, "gr3")
        ]
      },
      {
        id: "r3",
        name: "Open to work",
        ic: "zap",
        best: "People who say they look. Fast, two touches, no email.",
        langs: ["FR", "NL", "EN"],
        rate: 38,
        steps: [st("msg", 0, "ow1"), st("msg", 3, "ow2")]
      },
      {
        id: "r4",
        name: "General screening",
        ic: "list-checks",
        best: "A pool with no client yet. Find who is free in the next months.",
        langs: ["FR", "NL", "EN"],
        rate: 17,
        steps: [
          st("inv", 0, "inv1"),
          st("msg", 4, "msg1", { cond: "Once the invitation is accepted" }),
          st("msg", 7, "msg2")
        ]
      },
      {
        id: "r5",
        name: "Paid message first",
        ic: "mail-plus",
        best: "Senior people who do not accept invitations. Uses paid message credits.",
        langs: ["FR", "NL", "EN"],
        rate: 21,
        steps: [
          st("inm", 0, "inm1", { subj: "inm1s" }),
          st("out", 5, "out1", { subj: "out1s" }),
          st("inm", 7, "inm2", { subj: "inm1s" })
        ]
      },
      {
        id: "r6",
        name: `${APPSERVICE.emailHead} only`,
        ic: "mail",
        best: "People you know already, with an email in the CRM.",
        langs: ["FR", "NL", "EN"],
        rate: 14,
        steps: [st("out", 0, "out1", { subj: "out1s" }), st("out", 4, "out2", { subj: "out2s" })]
      }
    ];
    /** the ready sequence with this id: the page only offers ids that exist */
    const readyOf = (id: string | null | undefined) => {
      const r = READY.find(x => x.id === id);
      if (!r) throw new Error(`No ready sequence ${id}`);
      return r;
    };
    const clone = (s: Step[]) =>
      s.map(x => ({
        ...x,
        b: T[x.b] != null ? T[x.b] : x.b,
        subj: x.subj ? (T[x.subj] != null ? T[x.subj] : x.subj) : ""
      }));
    /* lane need-people B4: the sample's own sequences as build() makes them (ready sequence, state, people), read by data.ts sampleSeq to tell a sample sequence the person
     has not made their own (same steps, same state, same people) from one they edited, started or paused, or put people into. s1's people are the sample's ten. */
    const SAMPLE0: { [id: string]: [string, string, number] } = {
      s1: ["r1", "active", 10],
      s2: ["r5", "active", 24],
      s3: ["r2", "active", 41],
      s4: ["r6", "active", 18],
      s5: ["r3", "paused", 12],
      s6: ["r4", "draft", 0]
    };
    const S0C: { [id: string]: { steps: string; state: string; people: number } | null } =
      {}; /* built once per id: the check runs on every read of the list */
    O01SEQSAMPLE = id => {
      if (S0C[id] !== undefined) return S0C[id];
      const o = Object.prototype.hasOwnProperty.call(SAMPLE0, id) ? SAMPLE0[id] : null,
        r = o && READY.find(x => x.id === o[0]);
      return (S0C[id] = r
        ? { steps: JSON.stringify(JSON.parse(JSON.stringify(clone(r.steps)))), state: o[1], people: o[2] }
        : null);
    };

    /* The sequences of the team. s1 runs on the need of the data with its ten real people. SAMPLE: the others and every count. */
    function build(K: App): Seq[] {
      const X = data(K),
        N = X.needs,
        byT = (t: string) => {
          const n = N.find(x => x.need === t);
          return n ? n.i : null;
        };
      if (X.real) return []; /* real mode: no invented sequence; the list starts empty */
      const one = (
        id: string,
        name: string,
        need: number | null,
        ready: string,
        own: number[],
        state: string,
        people: number,
        sent: number,
        replied: number,
        x: Partial<Seq> = {}
      ) => ({
        id,
        name,
        need,
        steps: clone(readyOf(ready).steps),
        own,
        state,
        people,
        sent,
        replied,
        ...x
      });
      return [
        one("s1", N[0].need + ", first touch", 0, "r1", [0, 1], "active", K.P.length, 17, 3, {
          real: true,
          ready: "Specific mission"
        }),
        one("s2", "Bid managers, paid message first", byT("Bid Manager") ?? 1, "r5", [1], "active", 24, 41, 7, {
          ready: "Paid message first"
        }),
        one("s3", "Young engineers, February start", null, "r2", [2, 0], "active", 41, 88, 14, {
          ready: "Young graduate"
        }),
        one(
          "s4",
          `Validation engineers, ${APPSERVICE.email} only`,
          byT("Validation Engineer") ?? 2,
          "r6",
          [3],
          "active",
          18,
          30,
          2,
          { ready: `${APPSERVICE.emailHead} only` }
        ),
        one("s5", "Open to work, quick reply", byT("HSE Advisor") ?? 3, "r3", [0], "paused", 12, 19, 6, {
          ready: "Open to work"
        }),
        one(
          "s6",
          "Grid operator, contact again after 90 days",
          byT("Bid Manager") ?? 1,
          "r4",
          [1, 2],
          "draft",
          0,
          0,
          0,
          {
            ready: "General screening"
          }
        )
      ];
    }

    /* ---------- the saved document "x.sequences" (store.ts): { list, enrolled: { <sequence id>: [person ids] }, runs, tests } ----------
     runs[<sequence id>][<person id>] = { steps: { <step index>: { ch, at, on, dry } }, stopped, held }: each step the sequences job
     (server/app/schedule/sequences.ts) sent, dry: false only for a real send; held, why it waits. A sequence keeps its need's uid (needId)
     and its owner, the user id of the person who last changed what it sends (owner), set by the server when it is saved (routes/v3/state.ts
     keepSequences), never by this page: its steps go from the owner's own accounts. A save never takes away the job's records. */
    const KEY = "x.sequences";
    const pid = (K: App, p: Person) => (p.id != null ? String(p.id) : "i" + K.idx(p));
    const byId = (K: App, id: string | number) => K.P.find(p => pid(K, p) === String(id));
    let DOC: SeqDoc | null = null;
    function doc(K?: App) {
      if (DOC) return DOC;
      K = K || APP;
      if (!K || !K.P || !shared.O01 || !AppStore) return null;
      DOC = AppStore.get(
        KEY,
        () => ({ list: build(K), enrolled: { s1: K.P.map(p => pid(K, p)) }, runs: {}, tests: [] }),
        1
      );
      if (!Array.isArray(DOC.list)) DOC.list = build(K);
      /* a sample written before its steps held their texts names each text by its key */
      for (const s of DOC.list) s.steps = clone(s.steps || []);
      DOC.enrolled = DOC.enrolled || {};
      DOC.runs = DOC.runs || {};
      DOC.tests = DOC.tests || [];
      return DOC;
    }
    /* the states "draft" and "add" of the drawings work on a copy, so opening them never adds a draft to the database */
    const sv = () => {
      if (!Q.ro) AppStore.save(KEY);
    };
    const runOf = (K: App, s: Seq, p: Person) => ((Q.D && Q.D.runs[s.id]) || {})[pid(K, p)];
    /* empty-states r6: in real mode the sample's sequences a store kept are hidden by a view (data.ts X.hideSequences); nothing is written */
    const vw = (L: Seq[]): Seq[] => {
      const X = O01X || (shared.O01 && APP ? data(APP) : null);
      return X && typeof X.hideSequences === "function" ? X.hideSequences(L) : L;
    };
    /* Add people only adds: the people ticked join those already in the sequence, and nobody is taken out by being left unticked (a
     teammate's add never removes anyone; in a campaign a person taken out never joins again). Taking a person out is its own action. */
    const added = (now: string[] | undefined, ids: string[]) => [
      ...new Set([...(Array.isArray(now) ? now : []), ...ids])
    ];
    /* for the other screens (People, the need page) */
    O01SEQ = {
      added,
      replied: (s, runs) => repliedOf(s, runs),
      all() {
        const D = doc();
        return D
          ? [...vw(D.list)].map(s => ({
              id: s.id,
              name: s.name,
              need: s.need,
              state: s.state,
              steps: s.steps.length,
              people: (D.enrolled[s.id] || []).length || s.people || 0
            }))
          : [];
      },
      enroll(sequenceId, personIds) {
        const D = doc();
        if (!D) return 0;
        const s = vw(D.list).find(x => x.id === sequenceId);
        if (!s) return 0;
        const cur = D.enrolled[sequenceId] || (D.enrolled[sequenceId] = []);
        let n = 0;
        (personIds || []).forEach(id => {
          id = String(id);
          if (!cur.includes(id)) {
            cur.push(id);
            n++;
          }
        });
        if (n) {
          s.people = cur.length;
          AppStore.save(KEY);
          if (Q.K && document.body.dataset.cur === "o01-sequences") Q.K.redraw();
        }
        return n;
      },
      of(personId) {
        const D = doc();
        return D
          ? vw(D.list)
              .filter(s => (D.enrolled[s.id] || []).includes(String(personId)))
              .map(s => ({ id: s.id, name: s.name, state: s.state }))
          : [];
      },
      runs: id => Object.values(doc()?.runs || {}).flatMap(r => r?.[String(id)] || []),
      line: (K, run) => runLine(K, run) /* what a person's run says: { st, tone, ic } or null */,
      firstStep: s => firstStep(s) /* what the screen says of step 1 once people are added */,
      kinds: i => kindsAt(i),
      locked: s => locked(s),
      fit: (steps, notes) =>
        fitSteps(steps, notes) /* the campaign mode's step kinds, locked steps, a new sequence's steps */,
      done: (run, s, done) => doneLine(run, s, done) /* a person's steps done, from their records */,
      guide: (K, s) => guide(K, s),
      hours: s => hoursOf(s) /* a new sequence's guide, its sending hours */,
      pill: (K, s, runs) => stPill(K, s, runs) /* a sequence's state, its campaign's wait first */
    };

    /* ---------- state of the screen ---------- */
    const Q: {
      D: SeqDoc | null;
      ro: boolean;
      ai: { i: number; busy?: boolean; note: string; none?: boolean } | null;
      scope: string;
      last: string;
      mode: string;
      sel: string | null;
      tab: string;
      step: number;
      /** the step drawn in the editor: it may have another place once a colleague's change came in */
      st?: Step;
      who: number;
      pp: number | null;
      way: string;
      pick: string | null | undefined;
      needFor: number;
      lang: string;
      seqs: Seq[] | null;
      tabF: string;
      flt: string;
      checked: Set<number>;
      guide: boolean;
      add: Set<number>;
      from: string;
      top: number;
      keep: boolean;
      K: App | null;
      bch?: string;
      bname?: string;
      focus?: boolean;
      rsOk?: boolean;
    } = {
      D: null,
      ro: false,
      ai: null,
      scope: "team",
      last: "",
      mode: "list",
      sel: null,
      tab: "steps",
      step: 0,
      who: 0,
      pp: null,
      way: "ready",
      pick: "r1",
      needFor: 0,
      lang: "EN",
      seqs: null,
      tabF: "all",
      flt: "all",
      checked: new Set(),
      guide: false,
      add: new Set(),
      from: "",
      top: 0,
      keep: false,
      K: null
    };
    const seq = () => (Q.seqs || []).find(s => s.id === Q.sel);
    /** the open sequence, for a click that has no meaning without one */
    const openSeq = () => {
      const s = seq();
      if (!s) throw new Error("No sequence is open");
      return s;
    };
    /** whether a colleague removed the step open in the editor; a step they only moved keeps being the open one */
    const stepGone = (K: App) => {
      const s = seq();
      if (!s || !Q.st || (Q.mode !== "step" && Q.mode !== "preview")) return false;
      const i = s.steps.indexOf(Q.st);
      if (i > -1) {
        Q.step = i;
        return false;
      }
      Q.mode = "open";
      K.toast("A colleague removed this step");
      again(K);
      return true;
    };
    const curDoc = () => {
      if (!Q.D) throw new Error("The sequences document is not loaded");
      return Q.D;
    };
    const pageSelection = () => {
      const s = getSelection();
      if (!s) throw new Error("No selection");
      return s;
    };
    const again = (K: App) => {
      const r = one(document, "#view .scr");
      Q.top = r ? r.scrollTop : 0;
      Q.keep = true;
      K.redraw();
    };
    const ini = (n: string) =>
      String(n || "")
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
    const me = (K: App): Member => {
      const B = (K.T && K.T.members) || [],
        kit = B.find((b: Member) => b.me);
      let t: { n: string; idx: number } | null = null;
      try {
        t = O01TEAM && typeof O01TEAM.me === "function" ? O01TEAM.me() : null;
      } catch (e) {
        t = null;
      }
      if (t && t.n) return { ...(B[t.idx] || kit || {}), n: t.n, i: ini(t.n), me: true };
      return kit || { n: "You", i: "Y", me: true };
    };
    const member = (K: App, i: number) => {
      const B = (K.T && K.T.members) || [],
        b = B[i % (B.length || 1)];
      return b && b.me ? me(K) : b;
    };
    const needOf = (K: App, s: Seq) => (s.need == null ? null : data(K).needs[s.need]);
    /* open-rule (data.ts X.needClosed): a sequence whose need is closed stays in the list (HISTORY) with "Need closed" and the Needs page's text;
     it leaves the figures of running sequences (NOW), and nothing on it adds people or starts it again */
    const nCl = (K: App, s: Seq) => {
      const n = needOf(K, s);
      return n ? data(K).needClosed(n) : null;
    };
    const clPill = (K: App, s: Seq) => {
      const c = nCl(K, s);
      return c
        ? `<span class="pill t-${c.tone === "ink" ? "ink" : "mute"}" data-sq-closed>Need closed · ${K.esc(c.text)}</span>`
        : "";
    };
    const pos = (p: Person): Partial<Position> => (p.positions || [])[0] || {};
    const day = (s: { steps: Step[] }) => s.steps.reduce((a, x) => a + (x.d || 0), 0);
    const dayAt = (s: { steps: Step[] }, i: number) => s.steps.slice(0, i + 1).reduce((a, x) => a + (x.d || 0), 0);
    /* the people a sequence's runs stopped as replied (the sequences job and the campaign's moves write it); a sample sequence keeps its own figure */
    const repliedOf = (s: Seq | null | undefined, runs: Runs | null | undefined) =>
      s && s.real
        ? Object.values((runs && runs[s.id]) || {}).filter(r => r && r.stopped === "replied").length
        : (s && s.replied) || 0;
    const repl = (s: Seq) => repliedOf(s, Q.D && Q.D.runs);
    const rate = (s: Seq) => (s.people ? Math.round((repl(s) / Math.max(1, Math.min(s.people, s.sent))) * 100) : 0);

    /* the values of the variables for one real person */
    const sector = (n: Need | null) =>
      !n
        ? "infrastructure"
        : /grid|northvale|energy/i.test(n.client + n.clientTeam)
          ? "energy grid"
          : /fresco|market|retail|loyal/i.test(n.client + n.clientTeam)
            ? "retail"
            : /helix|pharma|valid|quality/i.test(n.client + n.clientTeam + n.need)
              ? "pharma"
              : "infrastructure";
    const vals = (K: App, s: Seq, p?: Person | null): { [variable: string]: string } => {
      const n = needOf(K, s);
      return {
        first: p ? K.first(p) : "",
        company: p ? String(pos(p).company || "").trim() : "",
        role: p ? String(pos(p).title || p.current || "").trim() : "",
        title: n ? n.need : "consultant",
        sector: sector(n),
        me: me(K).n.split(" ")[0]
      };
    };
    const fill = (text: string | undefined, v: { [variable: string]: string }) =>
      String(text || "").replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m));
    /* the text with its variables drawn as chips; in a preview, the filled values are marked */
    const rich = (K: App, text: string | undefined, v?: { [variable: string]: string } | null) =>
      K.esc(text || "")
        .replace(/\{(\w+)\}/g, (m, k) =>
          !VL[k]
            ? m
            : v
              ? v[k]
                ? `<mark class="o01sq-fv" data-tip="${VL[k]}">${K.esc(v[k])}</mark>`
                : `<mark class="o01sq-fv miss" data-tip="${VL[k]}: not on the profile">${VL[k]} missing</mark>`
              : `<span class="o01sq-var" contenteditable="false" data-v="${k}">${VL[k]}</span>`
        )
        .replace(/\n/g, "<br>");
    const flat = (el: Node): string => {
      let s = "";
      el.childNodes.forEach(n => {
        if (n.nodeType === 3) s += n.textContent;
        else if (n instanceof HTMLElement && n.dataset.v) s += "{" + n.dataset.v + "}";
        else if (n.nodeName === "BR") s += "\n";
        else if (n.nodeName === "DIV" || n.nodeName === "P") s += (s && !s.endsWith("\n") ? "\n" : "") + flat(n);
        else s += n.textContent;
      });
      return s;
    };

    /* ---------- the connection state, as the Connections screen saves it (x.connections, read through O01CONN) ---------- */
    const ACC: { [label: string]: string } = { "LinkedIn": "li", "LinkedIn Recruiter": "li", "Outlook": "ol" },
      ACCN: { [key: string]: string } = {
        li: APPSERVICE.networkCap,
        ol: APPSERVICE.emailCap
      }; /* the subject of "... is not connected" */
    /* an account key (network or mailbox) drawn as the label of its messaging channel; the paid seat keeps its words */
    const SQL = (f: string) =>
      f === "Outlook" ? APPSERVICE.emailName : f === "LinkedIn" ? APPSERVICE.networkName : f; /* after "Your" */
    const accOf = (f: string): Acc | null => {
      const C = O01CONN;
      if (!C || typeof C.accounts !== "function") return null;
      try {
        return C.accounts().find((a: Acc) => a.id === ACC[f]) || null;
      } catch (e) {
        return null;
      }
    };
    /* v3-connections: connected means live === true (a real account, not paused); a sample account reads "sample", never connected */
    const accOn = (a: Acc | null) => !!a && a.live === true && !a.paused;
    const accSmp = (a: Acc | null) =>
      !!a && a.live !== true && a.sample === true && !a.paused && !/^(off|down)$/.test(a.state);
    /* ask the servers once when the screen draws (never with nostore=1); redraw on each answer unless a field of the screen has the focus */
    let connAsked = false;
    const connAsk = () => {
      const C = O01CONN;
      if (connAsked || !C || typeof C.refresh !== "function" || !AppStore || AppStore.off) return;
      connAsked = true;
      try {
        Promise.resolve(C.refresh()).catch(e => console.info("[app sequences] connections: " + e));
      } catch (e) {
        console.info("[app sequences] connections: " + e);
      }
    };
    window.addEventListener("o01conn", () => {
      const K = Q.K,
        a = document.activeElement;
      if (
        !K ||
        document.body.dataset.cur !== "o01-sequences" ||
        (a && a.closest && a.closest("#view") && a.matches("input,textarea,select,[contenteditable=true]"))
      )
        return;
      if (one(document, '#view [data-e29-empty="sequences"]'))
        return; /* empty-states r1: the empty card shows no account: nothing to draw again */
      again(K);
    });
    const accOff = (K: App, f: string) =>
      `<b class="o01sq-off">${ACCN[ACC[f]]} is not connected</b><a class="lnk" data-go="o01-connections">Connections${K.ic("arrow-right")}</a>`;
    const SMPL = `<span class="o01sq-smp" data-tip="A sample account: no real account is connected yet">sample</span>`;

    /* ---------- small parts ---------- */
    const chIc = (K: App, c: string, cls: string = "") =>
      `<span class="o01sq-ch ${cls} c-${c}" data-tip="${CH[c].l}">${K.ic(CH[c].ic)}</span>`;
    const chain = (K: App, s: { steps: Step[] }, big?: boolean) =>
      `<span class="o01sq-chain ${big ? "big" : ""}">${s.steps.map((x, i) => `${i ? `<em class="num">${x.d}d</em>` : ""}${chIc(K, x.ch)}`).join("")}</span>`;
    /* a running sequence whose campaign does not send: why, from the campaign's own record (runs[<id>]["@campaign"], the server's,
     server/app/schedule/sequence-campaigns.ts), else null; such a sequence never shows as Running */
    const campWhy = (s: Seq | null | undefined, R: Runs = (Q.D && Q.D.runs) || {}) => {
      const c = CMP() && s && s.state === "active" ? (R[s.id] || {})["@campaign"] : null;
      return !c
        ? null
        : typeof c.held === "string" && c.held.trim()
          ? c.held.trim()
          : c.status === "paused"
            ? "its campaign is paused"
            : c.status === "stopped"
              ? "its campaign was stopped: start a new sequence"
              : null;
    };
    const stPill = (K: App, s: Seq, R?: Runs) => {
      const w = campWhy(s, R);
      return w
        ? `<span class="pill t-warn" data-tip="${K.esc("Waiting: " + w)}">${K.ic("hourglass")}Waiting</span>`
        : s.state === "active"
          ? `<span class="pill t-good"><i class="live"></i>Running</span>`
          : s.state === "archived"
            ? K.pill("Archived", "mute", "archive")
            : s.state === "paused"
              ? K.pill("Paused", "mute", "pause")
              : K.pill("Draft", "warn", "pencil");
    };
    const mark = (K: App, s: Seq, sz: string) => {
      const n = needOf(K, s);
      return n
        ? LG(K, n, sz)
        : `<span class="tile ${sz} t-soft" data-tip="No client: a pool of consultants">${K.ic("users")}</span>`;
    };
    const sub = (K: App, s: Seq) => {
      const n = needOf(K, s);
      return n ? `${K.esc(n.need)} · ${K.esc(n.client)}` : "No client · pool of consultants";
    };
    const line1 = (b: string | undefined) => {
      const L = String(b || "")
        .split("\n")
        .map(x => x.trim())
        .filter(Boolean);
      return L.find(x => x.replace(/\{\w+\}/g, "").length > 30) || L[0] || "";
    };
    /* the time a step goes, as its schedule says: step 1 when the person is added (today from 15:42, inside the sending hours), every later step at their start */
    const slot = (s: Seq, i: number) => (i ? WIN[0] : whenOf(goesFirst(s)));
    const dry = (K: App, ch: string, t: string) =>
      noSends()
        ? ""
        : `<div class="o01sq-dry">${K.ic("flask-conical")}<span><b>Not sent: dry run.</b> Would go from your ${CH[ch].from} at ${t}</span></div>`;
    /* with own data and no messaging nothing goes, not even a dry run: what starts or sends is disabled beside this line, and no
     step is said to go. The one question for the screen: the buttons and what a press does ask it alike */
    const noSends = () => (partState("messaging")?.state ?? "ready") !== "ready";
    const sendLine = (K: App) => nothingConnected(K, "messaging", "line");
    const held = () => (noSends() ? 'disabled aria-describedby="nc-line-messaging"' : "");
    /* the screen says "dry run" of a step to come only when the messaging connection sends dry runs (its live(), read at the start:
     words.ts APPSERVICE.live false); sending for real, or not known: queued, the next run sends it */
    const dryRuns = () => !noSends() && !!APPSERVICE && APPSERVICE.live === false;
    const dryNote = () => (dryRuns() ? ", dry run" : "");
    const goesFirst = (s: Pick<Seq, "rules">) => goesAt(sendDay(s, dueDay()));
    const firstStep = (s: Pick<Seq, "rules"> = {}) => {
      const when = goesFirst(s)
        .replace(/^To/, "to")
        .replace(/ (?=\S+$)/, " from ");
      return dryRuns()
        ? `Step 1 goes ${when} in dry run. Nothing is sent.`
        : `Queued: the next run sends step 1, ${when}.`;
    };
    /* a person's steps done, from their records: "dry run" only when every one of them was a dry run */
    const doneLine = (R: Run, s: Seq, done: number): Where => {
      const n = s.steps.length,
        dr = Object.values(R.steps || {}).every(x => x && x.dry === true) ? ", dry run" : "",
        at = Math.min(done, n - 1);
      return done >= n
        ? { at: n - 1, done: n, st: `Every step done${dr}`, tone: "good", ic: "check-check", next: "" }
        : {
            at,
            done,
            st: `Step ${done} done${dr}`,
            tone: "ink",
            ic: dr ? "flask-conical" : "check",
            next: s.steps[at].cond ? "When accepted" : `Day ${dayAt(s, at)}`
          };
    };
    /* a rule of a sequence, each with its own default when the saved list is short (server/app/schedule/sequences.ts ruleOn) */
    const ruleAt = (s: Seq, k: number) =>
      Array.isArray(s.rules) && typeof s.rules[k] === "boolean" ? s.rules[k] : [true, true, true, false][k];
    /* the sending hours of a sequence, as its rule "Weekdays only" has them */
    const hoursOf = (s: Seq) =>
      `${ruleAt(s, 1) ? "Weekdays" : "Every day"}, ${WIN[0]} to ${WIN[1]}, ${APPSENDING.place} time`;

    const sentAt = (x: Sent | undefined) =>
      x ? `${x.dry === false ? "Sent" : "Not sent: dry run,"} ${dayTime(x.on)}` : "Done";
    /* what a person's run says, in words: who stopped it ("replied": the sequences job, on a reply), or why its next step waits (held,
     written by the sequences job, server/app/schedule/sequences.ts: its own words, escaped) */
    const runLine = (K: App, R: Run | null | undefined): RunLine | null =>
      !R
        ? null
        : R.stopped
          ? R.stopped === "replied"
            ? { st: "Stopped: they replied", tone: "info", ic: "reply" }
            : typeof R.stopped === "string"
              ? { st: K.esc("Stopped: " + R.stopped), tone: "mute", ic: "octagon-x" }
              : { st: "Stopped by you", tone: "mute", ic: "circle-pause" }
          : typeof R.held === "string" && R.held.trim()
            ? {
                st: K.esc(
                  /^waiting\b/i.test(R.held) ? R.held[0].toUpperCase() + R.held.slice(1) : "Waiting: " + R.held
                ),
                tone: "warn",
                ic: "hourglass"
              }
            : null;
    /* where a person stands in a sequence, from their own run */
    function where(K: App, s: Seq, p: Person): Where {
      const R = runOf(K, s, p),
        plan0 = noSends() ? null : nextStep(s, R, APPSENDING.zone, new Date(), dueDay()),
        next = plan0 ? goesAt(plan0.day) : "",
        done = Object.keys(R?.steps ?? {}).length,
        w: Where =
          R && done
            ? doneLine(R, s, done)
            : { at: 0, done: 0, st: "First step to go", tone: "ink", ic: "clock", next: "" },
        l = runLine(K, R);
      return { ...w, ...l, next: l ? "" : next || (w.next === "When accepted" ? w.next : ""), day: plan0?.day };
    }
    const inSeq = (K: App, s: Seq) =>
      ((Q.D && Q.D.enrolled[s.id]) || [])
        .flatMap(id => {
          const p = byId(K, id);
          return p ? [p] : [];
        })
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

    /* ---------- the list ---------- */
    function overview(K: App) {
      const S = (Q.seqs || []).filter(s => s.state !== "draft" && s.state !== "archived" && !nCl(K, s)),
        sum = (k: "people" | "sent" | "replied") => S.reduce((a, s) => a + s[k], 0),
        ppl = sum("people"),
        rep = S.reduce((a, s) => a + repl(s), 0);
      const { enrolled = {}, runs = {} } = Q.D ?? {};
      const F = figuresOf({ list: S, enrolled, runs }, APPSENDING.zone, new Date(), dueDay()),
        v = [...F.sent.slice(0, 7), ...F.due.slice(7)],
        mx = Math.max(1, ...v),
        lim = { ...LIMITS, ...(O01TEAM?.rules().lim ?? {}) },
        W = 22,
        G = 10,
        H = 74;
      const limRows: [string, string, keyof typeof LIMITS][] = [
        ["user-plus", "Invitations", "inv"],
        ["send", `${APPSERVICE.networkHead} messages`, "msg"],
        ["mail-plus", "Paid messages", "inm"],
        ["mail", APPSERVICE.emailHead, "mail"]
      ];
      const bars = v
        .map((x, i) => {
          const h = x ? Math.max(4, (x / mx) * H) : 2,
            X = i * (W + G);
          return `<g data-tip="${x} ${i < 7 ? `sent${dryNote()}` : "planned"} · ${F.labels[i]}"><rect x="${X}" y="${H - h}" width="${W}" height="${h}" rx="4" class="${i < 7 ? "p" : i === 7 ? "t" : "f"} ${x ? "" : "z"}"/><text x="${X + W / 2}" y="${H + 15}" class="${i === 7 ? "on" : ""}">${i === 7 ? "Today" : F.labels[i].split(" ")[0]}</text></g>`;
        })
        .join("");
      const k = (ic: string, l: string, n: string | number, x: string, t: string = "") =>
        `<div class="o01sq-k"><span class="tile sm t-soft">${K.ic(ic)}</span><div><small>${l}</small><b class="num">${n}</b>${x ? `<em class="${t}">${x}</em>` : ""}</div></div>`;
      return `<section class="card o01sq-ov"><div class="o01sq-ks">
        ${k("users", "People", ppl, `in ${plural(S.length, "sequence")}`)}
        ${k("send", "Steps sent", F.sent30, `in 30 days${dryNote()}`)}
        ${k("reply", K.esc(AW.stage(3)), rep, `${Math.round((rep / Math.max(1, ppl)) * 100)}% of the people`, "up")}
        ${k("clock", "Due " + plan().day.toLowerCase(), F.due[7] + (plan().day === "Today" ? 0 : F.due[8]), F.due[7] || F.due[8] ? "next at " + whenOf(plan().l) : "")}</div>
      <div class="o01sq-chart"><div class="o01sq-ch-h"><b>Steps per day</b><span class="sp"></span><span class="o01sq-lg"><i class="p"></i>Sent${dryNote()}</span><span class="o01sq-lg"><i class="f"></i>Planned</span></div>
        <svg viewBox="0 0 ${v.length * (W + G) - G} ${H + 20}" preserveAspectRatio="none" class="o01sq-svg">${bars}</svg></div>
      <div class="o01sq-lim"><b>Team limits today</b>
        ${limRows
          .map(
            ([ic, l, n]) =>
              `<div class="o01sq-lr"><span>${K.ic(ic)}${l}</span><b class="num">${F.used[n]}<small> of ${lim[n]}</small></b><i><u style="width:${lim[n] ? Math.min(100, (F.used[n] / lim[n]) * 100) : 0}%"></u></i></div>`
          )
          .join("")}</div></section>`;
    }
    function list(K: App) {
      const mi = ((K.T && K.T.members) || []).findIndex(b => b.me),
        rows = (Q.seqs || []).filter(
          s =>
            (Q.tabF === "all"
              ? s.state !== "draft" && s.state !== "archived"
              : Q.tabF === "draft"
                ? s.state === "draft"
                : s.state === "archived") &&
            (Q.scope !== "mine" || s.own.includes(mi))
        );
      return `<div class="card o01sq-tw"><div class="o01sq-tb"><div class="o01sq-tr hd"><span>Sequence</span><span class="cS">Steps</span><span class="r">People</span><span class="r cX">Sent</span><span>${AW.stage(3)}</span><span class="cX">Owners</span><span>State</span></div>
      ${rows
        .map(s => {
          const r = rate(s);
          return `<div class="o01sq-tr ${Q.sel === s.id ? "on" : ""}" data-sq-row="${s.id}">
        <span class="o01sq-nm">${mark(K, s, "sm")}<span class="t"><b>${K.esc(s.name)}</b><small>${sub(K, s)}</small></span>${clPill(K, s)}</span>
        <span class="cS">${chain(K, s)}<small class="o01sq-dd num">${s.steps.length} steps · ${day(s)} days</small></span>
        <span class="r num">${s.people || `<span class="muted">0</span>`}</span><span class="r num cX">${s.sent}</span>
        <span class="o01sq-rp">${s.people ? `<b class="num">${repl(s)}</b><i><u style="width:${Math.min(100, r * 2.5)}%"></u></i><em class="num">${r}%</em>` : `<span class="muted">Not started</span>`}</span>
        <span class="cX">${K.bfaces(
          s.own.map(i => member(K, i)),
          22
        )}</span><span>${stPill(K, s)}</span></div>`;
        })
        .join("")}</div></div>`;
    }
    function panel(K: App, s: Seq) {
      const P = inSeq(K, s),
        nx = P.map(p => ({ p, w: where(K, s, p) }))
          .filter(x => x.w.next && x.w.day)
          .sort((a, b) => String(a.w.day).localeCompare(String(b.w.day)))
          .slice(0, 3);
      return `<aside class="o01pn o01sq-pn"><header class="o01sq-ph">${mark(K, s, "")}<div class="tt"><b>${K.esc(s.name)}</b><small>${sub(K, s)}</small></div>${clPill(K, s)}<button class="btn icon sm" data-sq-open data-tip="Expand to the full page">${K.ic("maximize-2")}</button><button class="btn icon sm" data-sq-close data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01pb"><div class="o01sq-pk">${[
        ["People", s.people],
        ["Sent", s.sent],
        [K.esc(AW.stage(3)), repl(s)],
        ["Reply rate", rate(s) + "%"]
      ]
        .map(([l, v]) => `<span><b class="num">${v}</b><small>${l}</small></span>`)
        .join("")}</div>
        <div class="o01lab">${K.ic("workflow")}Steps<span class="cntb">${s.steps.length}</span><span class="sp"></span>${stPill(K, s)}</div>
        <ol class="o01sq-mini">${s.steps.map((x, i) => `<li>${chIc(K, x.ch)}<div class="t"><b>Day ${dayAt(s, i)} · ${CH[x.ch].l}</b><small>${rich(K, line1(x.b))}</small></div></li>`).join("")}
          <li class="end"><span class="o01sq-ch c-end">${K.ic("octagon-x")}</span><div class="t"><b>Stops on a reply</b><small>Or on a refusal, or when the person is selected</small></div></li></ol>
        <div class="o01lab">${K.ic("clock")}Next sends${dryRuns() ? ", dry run" : ""}</div>
        ${
          sendLine(K) ||
          (nx.length
            ? `<div class="o01pl">${nx.map(x => `<div class="li">${K.av(x.p, 26)}<span class="t"><b>${K.esc(x.p?.short)}</b><small>Step ${x.w.at + 1}, ${CH[s.steps[x.w.at].ch].l}</small></span><span class="o01sq-tm num">${K.esc(whenOf(x.w.next))}</span></div>`).join("")}</div>`
            : `<p class="o01sq-none">${s.state === "draft" ? "Nothing yet. Add people to start it." : s.state === "paused" ? "Paused. Nothing goes out until you start it again." : campWhy(s) ? K.esc(`Waiting: ${campWhy(s)}`) : "No step is planned."}</p>`)
        }</div>
      <footer><button class="btn" data-sq-addp ${nCl(K, s) ? `disabled data-tip="The need is closed"` : ""}>${K.ic("user-plus")}Add people</button><span class="sp"></span><button class="btn pri" data-sq-open>Open the sequence${K.ic("arrow-right")}</button></footer></aside>`;
    }

    /* ---------- one sequence ---------- */
    function guide(K: App, s: Seq) {
      if (!s.fresh) return "";
      const n = s.steps.length,
        c = s.steps.filter(x => x.ok).length,
        added = s.people > 0;
      const part = (i: string, t: string, d: string, done: boolean, now?: boolean) =>
        `<div class="o01sq-gp ${done ? "done" : ""} ${now ? "now" : ""}"><i>${K.ic(done ? "check" : i)}</i><div><b>${t}</b><small>${d}</small></div></div>`;
      const next =
        c < n
          ? `<button class="btn pri sm" data-sq-step="${s.steps.findIndex(x => !x.ok)}">Check step ${s.steps.findIndex(x => !x.ok) + 1}${K.ic("arrow-right")}</button>`
          : added
            ? ""
            : `<button class="btn pri sm" data-sq-addp>${K.ic("user-plus")}Add people</button>`;
      return `${fitNote(K, s)}<section class="o01sq-guide">${part("layout-template", "Pick a start", `From "${K.esc(s.ready)}"`, true)}<span class="ln"></span>${part("eye", "Check each step", `${c} of ${n} checked`, c === n, c < n)}<span class="ln"></span>${part("user-plus", "Add people", added ? `${s.people} people${dryNote()}` : `Then it starts${dryRuns() ? ", in dry run" : ""}`, added, c === n && !added)}<span class="sp"></span>${next}</section>`;
    }
    function head(K: App, s: Seq) {
      const n = needOf(K, s),
        ended = s.state === "draft" || s.state === "archived" || (nCl(K, s) && s.state === "paused");
      return `<header class="o01sq-hd">${mark(K, s, "lg")}<div class="tt"><div class="o01sq-nmw"><h1 class="o01sq-nmx" data-sq-name contenteditable="true" spellcheck="false" data-tip="Click to rename">${K.esc(s.name)}</h1><button class="o01sq-pen" data-sq-ren data-tip="Rename">${K.ic("pencil")}</button></div><small>${n ? `${K.esc(n.need)} · ${K.esc(n.client)} · ${K.esc(n.clientTeam)}` : "No client · pool of consultants"}${s.ready ? ` · from the ready sequence ${K.esc(s.ready)}` : ""}</small></div>${clPill(K, s)}${K.bfaces(
        s.own.map(i => member(K, i)),
        26
      )}${stPill(K, s)}
      <button class="btn icon" data-sq-dup data-tip="Duplicate">${K.ic("copy")}</button><button class="btn icon" data-sq-arch data-tip="${s.state === "archived" ? "Restore from the archive" : "Archive"}">${K.ic(s.state === "archived" ? "archive-restore" : "archive")}</button>
      ${ended ? "" : `<button class="btn" data-sq-pause ${s.state === "paused" ? held() : ""}>${K.ic(s.state === "paused" ? "play" : "pause")}${s.state === "paused" ? "Start again" : "Pause"}</button>`}<button class="btn ${s.fresh && s.steps.some(x => !x.ok) ? "" : "pri"}" data-sq-addp ${nCl(K, s) ? `disabled data-tip="The need is closed"` : ""}>${K.ic("user-plus")}Add people</button></header>${ended || Q.mode === "add" || Q.mode === "preview" ? "" : sendLine(K)}`;
    }
    function tabs(K: App, s: Seq) {
      return `<div class="o01sq-tabs"><div class="tabs"><button class="tab ${Q.tab === "steps" ? "on" : ""}" data-sq-tab="steps">Steps<span class="cnt">${s.steps.length}</span></button><button class="tab ${Q.tab === "people" ? "on" : ""}" data-sq-tab="people">People<span class="cnt">${s.people}</span></button><button class="tab ${Q.tab === "results" ? "on" : ""}" data-sq-tab="results">Results<span class="cnt">${Object.values(Q.D?.runs[s.id] || {}).reduce((a, r) => a + Object.keys(r.steps || {}).length, 0)}</span></button></div>
      <span class="sp"></span><span class="o01sq-rule">${K.ic("octagon-x")}Stops on a reply</span><span class="o01sq-rule">${K.ic("calendar-clock")}${hoursOf(s)}</span></div>`;
    }
    function timeline(K: App, s: Seq) {
      const v0 = vals(K, s, null),
        runs = Q.D?.runs[s.id] ?? {},
        SC = stepCounts(s, runs),
        accepted = Object.values(runs).filter(r => r.accepted === true).length;
      return `<div class="o01sq-tl">${s.steps
        .map(
          (x, i) => `
      ${i ? `<div class="o01sq-wait"><span class="o01sq-wp">${K.ic("hourglass")}Wait <b class="num">${x.d} days</b>${x.cond ? `<em>${K.esc(x.cond.toLowerCase())}</em>` : ""}</span></div>` : ""}
      <article class="o01sq-st ${x.ok ? "ok" : ""}" data-sq-step="${i}"><div class="o01sq-sn" data-tip="Day ${dayAt(s, i)} · ${CH[x.ch].l}">${K.ic(CH[x.ch].ic)}</div>
        <div class="o01sq-sc"><header>${chIc(K, x.ch, "md")}<div class="t"><b>${CH[x.ch].l}</b><small>Day ${dayAt(s, i)} · ${i ? "sent at " + WIN[0] : `sent when a person is added, ${ruleAt(s, 1) ? "on weekdays" : "every day"} from ${WIN[0]} to ${WIN[1]}`}</small></div><span class="sp"></span>
          ${s.people && !s.fresh ? `<span class="o01sq-sx num"><b>${SC[i].sent}</b> sent<i></i><b>${i === 0 && x.ch === "inv" ? accepted : SC[i].replied}</b> ${i === 0 && x.ch === "inv" ? "accepted" : "replied"}</span>` : x.ok ? `<span class="pill t-good">${K.ic("check")}Checked</span>` : s.fresh ? `<span class="pill t-warn">${K.ic("eye")}To check</span>` : ""}
          <button class="btn sm" data-sq-prev="${i}">${K.ic("eye")}Preview</button><button class="btn sm" data-sq-step="${i}">${K.ic("pencil")}Edit</button></header>
          ${x.subj ? `<p class="o01sq-subj"><small>Subject</small>${rich(K, x.subj)}</p>` : ""}<div class="o01sq-body">${rich(K, x.b)}</div></div></article>`
        )
        .join("")}
      <div class="o01sq-wait">${locked(s) ? `<span class="o01sq-wp">${K.ic("lock")}${LOCKED}</span>` : `<button class="o01sq-addst" data-sq-addst>${K.ic("plus")}Add a step</button>`}</div>
      <article class="o01sq-st end"><div class="o01sq-sn">${K.ic("octagon-x")}</div><div class="o01sq-sc"><header><div class="t"><b>The sequence stops for a person who replies</b><small>Also on a refusal, when the person is selected for an interview, or when you stop it for that person</small></div></header></div></article></div>`;
    }
    function rail(K: App, s: Seq) {
      const m = me(K),
        more = `<a class="lnk" data-go="o01-connections">Your accounts in Connections${K.ic("arrow-right")}</a>`;
      return `<div class="o01sq-rail">
      <section class="card o01sq-rc"><div class="mh"><h3>Sends from</h3></div>${[
        "LinkedIn",
        "LinkedIn Recruiter",
        "Outlook"
      ]
        .filter(f => s.steps.some(x => CH[x.ch].from === f))
        .map(f => {
          const a = accOf(f);
          return accOn(a)
            ? `<div class="o01sq-acc">${K.bav(m, 26)}<div class="t"><b>Your ${SQL(f)}</b><small>${f === "Outlook" ? "Signed in, same thread for each email" : "Signed in, through your own session"}</small></div><span class="pill t-good">${K.ic("check")}On</span></div>`
            : accSmp(a)
              ? `<div class="o01sq-acc">${K.bav(m, 26)}<div class="t"><b>Your ${SQL(f)}</b><small>A sample account, not connected for real</small></div>${SMPL}</div>`
              : `<div class="o01sq-acc off"><span class="tile sm t-soft">${K.ic("plug")}</span><div class="t">${a ? `<b>${ACCN[ACC[f]]} is not connected</b>` : `<b>${ACCN[ACC[f]]}: state not known</b>`}</div></div>`;
        })
        .join("")}${more}</section>
      <section class="card o01sq-rc"><div class="mh"><h3>Rules</h3></div>${[
        ["Stop on a reply", "On every channel of the person"],
        ["Weekdays only", "Nothing on Saturday and Sunday"],
        ["Skip people contacted in 90 days", "By anyone of the firm"],
        ["Ask me before each send", dryRuns() ? "Off: each send waits in dry run" : "Off: each step goes at its time"]
      ]
        .map(([t, d], k) =>
          CMP() && k === 3 && !ruleAt(s, 3)
            ? ""
            : `<button class="o01sq-tg ${ruleAt(s, k) ? "on" : ""}" data-sq-tg="${k}"><span class="sw"><i></i></span><span class="t"><b>${t}</b><small>${d}</small></span></button>`
        )
        .join("")}</section>
      <section class="card o01sq-rc"><div class="mh"><h3>Language</h3><span class="sp"></span><div class="o01seg">${["FR", "NL", "EN"].map(l => `<button class="${(s.lang || "EN") === l ? "on" : ""}" data-sq-lang="${l}">${l}</button>`).join("")}</div></div><p class="o01sq-note">One text per language. ${K.esc(APPBRAND.name)} picks the language of each profile.</p></section></div>`;
    }
    function peopleTab(K: App, s: Seq) {
      const P = inSeq(K, s),
        W = P.map(p => ({ p, w: where(K, s, p) }));
      const F: { [filter: string]: (x: { p: Person; w: Where }) => boolean } = {
        all: () => true,
        due: x => !!x.w.day && x.w.day <= dueDay(),
        wait: x => /Waiting/.test(x.w.st),
        stop: x => /stopped/i.test(x.w.st)
      };
      const rows = W.filter(F[Q.flt] || F.all),
        n = s.steps.length;
      if (!P.length)
        return `<section class="card o01sq-empty"><span class="tile t-soft">${K.ic("users")}</span><b>${s.people ? `${s.people} people in this sequence` : "No one in this sequence yet"}</b><small>${s.people ? "Their list is drawn on the first sequence of the need." : `Add the selected people of the need.${noSends() ? "" : " Nothing is sent: dry run."}`}</small><button class="btn pri" data-sq-addp>${K.ic("user-plus")}Add people</button></section>`;
      return `<section class="card o01sq-pt"><div class="mh"><div class="o01seg">${[
        ["all", "All"],
        ["due", "Due " + plan().day.toLowerCase()],
        ["wait", "Waiting"],
        ["stop", "Stopped"]
      ]
        .map(
          ([k, l]) =>
            `<button class="${Q.flt === k ? "on" : ""}" data-sq-flt="${k}">${l}<em class="num">${W.filter(F[k]).length}</em></button>`
        )
        .join(
          ""
        )}</div><span class="sp"></span><label class="o01in q">${K.ic("search")}<input data-sq-find placeholder="Find a person"></label></div>
      <div class="o01sq-tb ppl"><div class="o01sq-tr hd"><span>Person</span><span>Where in the sequence</span><span>Status</span><span>Next send</span><span>Owner</span></div>
      ${rows
        .map(
          ({
            p,
            w
          }) => `<div class="o01sq-tr ${Q.pp === K.idx(p) ? "on" : ""}" data-sq-pp="${K.idx(p)}" data-q="${K.esc((p?.short + " " + (p?.current || "")).toLowerCase())}">
        <span class="o01sq-nm">${K.av(p, 30)}<span class="t"><b>${K.esc(p?.short)}</b><small>${K.esc(pos(p).title || p?.current || "")}${pos(p).company ? " · " + K.esc(pos(p).company) : ""}</small></span></span>
        <span class="o01sq-at"><span class="o01sq-dots">${s.steps.map((x, i) => `<i class="${i < w.done ? "d" : i === w.at && !/stopped/i.test(w.st) ? "c" : ""}" data-tip="Step ${i + 1}, ${CH[x.ch].l}">${K.ic(CH[x.ch].ic)}</i>`).join("")}</span><small>Step ${w.at + 1} of ${n} · ${CH[s.steps[w.at].ch].s}</small></span>
        <span><span class="pill t-${w.tone}">${K.ic(w.ic)}${w.st}</span></span>
        <span class="o01sq-nx">${w.next ? `<b class="num">${K.esc(w.next)}</b>` : `<span class="muted">None</span>`}</span>
        <span>${K.bfaces([member(K, s.own[K.idx(p) % s.own.length])], 24)}</span></div>`
        )
        .join("")}</div></section>`;
    }
    function personPanel(K: App, s: Seq, p: Person) {
      const w = where(K, s, p),
        R = runOf(K, s, p),
        v = vals(K, s, p),
        stopped = /stopped/i.test(w.st),
        /* a later step goes its own days after the one before it */
        planned = (i: number) => {
          if (!w.day) return "Not planned yet";
          const goes = (day: string, x: Step) => sendDay(s, dayAfter(day, Number(x.d) || 0));
          return `Planned ${goesAt(s.steps.slice(w.at + 1, i + 1).reduce(goes, w.day))}`;
        };
      return `<aside class="o01pn o01sq-pn"><header>${K.av(p, 40)}<div class="tt"><b>${K.esc(p.short)}</b><small>${K.esc(p.current || "")}</small></div><button class="btn icon sm" data-peek="${K.idx(p)}" data-tip="Expand to the full profile">${K.ic("maximize-2")}</button><button class="btn icon sm" data-sq-close data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01pb"><div class="o01sq-pst"><span class="pill t-${w.tone}">${K.ic(w.ic)}${w.st}</span><span class="muted">${K.ic("map-pin")}${K.esc(K.city(p))}</span></div>
        <div class="o01lab">${K.ic("workflow")}In this sequence</div>
        <ol class="o01sq-mini pp">${s.steps
          .map((x, i) => {
            const done = i < w.done,
              cur = i === w.at && !stopped;
            return `<li class="${done ? "d" : cur ? "c" : "f"}">${chIc(K, x.ch)}<div class="t"><b>Step ${i + 1} · ${CH[x.ch].l}</b><small>${done ? K.esc(sentAt(R?.steps?.[i])) : cur ? (w.day ? `${goesAt(w.day)}${dryNote()}` : s.steps[i].cond ? "Waits for the acceptance" : "Not planned yet") : stopped ? "Will not go: the sequence stopped" : planned(i)}</small></div></li>`;
          })
          .join("")}</ol>
        ${w.next && w.day ? `<div class="o01lab">${K.ic("eye")}What goes next</div><div class="o01sq-bub sm">${rich(K, s.steps[w.at].b, v)}</div>${dry(K, s.steps[w.at].ch, whenOf(w.next))}` : ""}</div>
      <footer><button class="btn" data-sq-stopp="${K.idx(p)}" ${stopped ? "disabled" : ""}>${K.ic("circle-pause")}Stop for this person</button><span class="sp"></span><button class="btn pri" data-go="o01-inbox">${K.ic("inbox")}Conversation</button></footer></aside>`;
    }

    /* ---------- results: read from the dry-run records of the document ---------- */
    function results(K: App, s: Seq) {
      const R = Q.D?.runs[s.id] || {},
        rows: { p: Person; i: number; r: Sent }[] = [];
      Object.keys(R).forEach(id => {
        const p = byId(K, id);
        const steps = R[id].steps || {};
        if (p) Object.keys(steps).forEach(i => rows.push({ p, i: +i, r: steps[i] }));
      });
      if (!rows.length)
        return `<section class="card o01sq-empty"><span class="tile t-soft">${K.ic("flask-conical")}</span><b>${noSends() ? "Nothing sent yet" : "No dry run recorded yet"}</b><small>Add people: each step is recorded here per person${noSends() ? "." : ", as a dry run. Nothing is sent."}</small><button class="btn pri" data-sq-addp>${K.ic("user-plus")}Add people</button></section>`;
      rows.sort((a, b) => a.i - b.i || String(a.r.at).localeCompare(String(b.r.at)));
      return `<section class="card o01sq-pt"><div class="mh"><div class="o01seg">${s.steps.map((x, i) => `<button class="on" data-tip="${CH[x.ch].l}">${K.ic(CH[x.ch].ic)}Step ${i + 1}<em class="num">${rows.filter(y => y.i === i).length}</em></button>`).join("")}</div><span class="sp"></span><span class="muted">${K.ic("flask-conical")}${rows.length} dry runs recorded, 0 sent</span></div>
      <div class="o01sq-tb ppl"><div class="o01sq-tr hd"><span>Person</span><span>Step</span><span>Status</span><span>Would go at</span><span>Owner</span></div>
      ${rows
        .map(
          ({
            p,
            i,
            r
          }) => `<div class="o01sq-tr" data-sq-rr="${K.idx(p)}"><span class="o01sq-nm">${K.av(p, 30)}<span class="t"><b>${K.esc(p.short)}</b><small>${K.esc(p.current || "")}</small></span></span>
        <span class="o01sq-at">${chIc(K, r.ch || s.steps[i].ch)}<small>Step ${i + 1} · ${CH[r.ch || s.steps[i].ch].s}</small></span>
        <span><span class="pill t-mute">${K.ic("flask-conical")}Not sent: dry run</span></span>
        <span class="o01sq-nx"><b class="num">${K.esc(r.at || "")}</b><small>${K.esc(String(r.on || "").slice(0, 10))}</small></span>
        <span>${K.bfaces([member(K, s.own[K.idx(p) % s.own.length])], 24)}</span></div>`
        )
        .join("")}</div></section>`;
    }

    /* ---------- one step, edited ---------- */
    function editor(K: App, s: Seq) {
      const i = Q.step,
        x = s.steps[i],
        c = CH[x.ch],
        P = inSeq(K, s),
        v = vals(K, s, P[0] || null),
        len = fill(x.b, v).length,
        ro = locked(s),
        bare =
          CMP() && x.ch === "inv" && !String(x.b || "").trim(); /* a note kept from before shows, to be taken away */
      const cnt = c.max
        ? `<span class="o01sq-cn ${len > c.max ? "bad" : ""}" data-sq-cnt><b class="num">${len}</b> of ${c.max.toLocaleString("en")} characters once filled</span>`
        : `<span class="o01sq-cn" data-sq-cnt><b class="num">${fill(x.b, v).split(/\s+/).filter(Boolean).length}</b> words</span>`;
      return `<div class="o01sq-ed2"><nav class="card o01sq-sl"><div class="mh"><h3>Steps</h3><span class="cntb">${s.steps.length}</span></div>
        ${s.steps.map((y, j) => `${j ? `<div class="o01sq-slw">${K.ic("hourglass")}${y.d} days</div>` : ""}<button class="o01sq-si ${j === i ? "on" : ""} ${y.ok ? "ok" : ""}" data-sq-step="${j}">${chIc(K, y.ch)}<span class="t"><b>Step ${j + 1} · ${CH[y.ch].s}</b><small>Day ${dayAt(s, j)}</small></span>${y.ok ? `<i class="ck">${K.ic("check")}</i>` : ""}</button>`).join("")}
        ${ro ? "" : `<button class="o01sq-addst sl" data-sq-addst>${K.ic("plus")}Add a step</button>`}</nav>
      <section class="card o01sq-ed"><header><span class="o01sq-sn sm" data-tip="Day ${dayAt(s, i)} · ${c.l}">${K.ic(c.ic)}</span><b class="o01sq-et">Day ${dayAt(s, i)} · ${c.l}</b><span class="sp"></span>
          ${ro ? "" : `<button class="btn sm" data-sq-del ${s.steps.length < 2 ? "disabled" : ""} data-tip="Remove this step">${K.ic("trash-2")}</button>`}<button class="btn sm" data-sq-prev="${i}">${K.ic("eye")}Preview with a person</button></header>
        <div class="o01sq-eb">
          ${ro ? `<p class="o01sq-note">${LOCKED}.</p>` : ""}<div class="o01sq-chs">${(ro ? [x.ch] : kindsAt(i)).map(k => `<button class="${x.ch === k ? "on" : ""}" data-sq-ch="${k}">${K.ic(CH[k].ic)}<span>${CH[k].l}</span></button>`).join("")}</div>
          <div class="o01sq-time">${K.ic("hourglass")}${i ? `Wait <span class="o01sq-stp" data-tip="${APPSERVICE.networkCap} allows 3 to 28 days"><button data-sq-d="-1" ${x.d <= 3 || ro ? "disabled" : ""}>${K.ic("minus")}</button><b class="num" data-sq-days>${x.d} days</b><button data-sq-d="1" ${x.d >= 28 || ro ? "disabled" : ""}>${K.ic("plus")}</button></span> after step ${i}${x.cond ? `, ${K.esc(x.cond.toLowerCase())}` : ""}` : `Goes when a person is added`}<i></i>${K.ic("clock")}<b>${i ? WIN[0] : `${WIN[0]} to ${WIN[1]}`}</b> on weekdays, ${APPSENDING.place} time</div>
          <div class="o01sq-fr"><small>From</small>${K.bav(me(K), 22)}${(() => {
            const a = accOf(c.from);
            return accOn(a)
              ? `<b>Your ${c.from}</b><span class="pill t-good">${K.ic("check")}Signed in</span>`
              : accSmp(a)
                ? `<b>Your ${c.from}</b>${SMPL}`
                : accOff(K, c.from);
          })()}</div>
          ${c.subj ? `<label class="o01sq-sj"><small>Subject</small><input data-sq-subj value="${K.esc(x.subj || "")}"></label>` : ""}
          ${
            bare
              ? `<p class="o01sq-note">An invitation goes with no note.</p>`
              : `${ro ? "" : `<div class="o01sq-vb"><small>Insert</small>${VARS.map(([k, l]) => `<button data-sq-var="${k}">${K.ic("braces")}${l}</button>`).join("")}</div>`}
          <div class="o01sq-tx" contenteditable="${ro ? "false" : "true"}" data-sq-tx spellcheck="false">${rich(K, x.b)}</div>`
          }
          ${Q.ai?.none && Q.ai.i === i ? noAiLine(K) : ""}<div class="o01sq-ef">${cnt}${Q.ai && Q.ai.i === i && Q.ai.note ? `<span class="o01sq-ain">${K.ic("info")}${K.esc(Q.ai.note)}</span>` : ""}<span class="sp"></span>${ro || bare ? "" : `<button class="btn sm" data-sq-ai ${Q.ai && Q.ai.busy ? "disabled" : ""}>${K.ic("sparkles")}${Q.ai && Q.ai.busy ? "Writing" : "Write with AI"}</button><span class="o01sq-lng" data-tip="The language of the next draft for this step">${K.ic("languages")}</span><div class="o01seg o01sq-wls">${WL.map(([k, l]) => `<button class="${wl(s, i) === k ? "on" : ""}" data-sq-wl="${k}">${l}</button>`).join("")}</div>`}</div></div>
        <footer><button class="btn" data-sq-back>${K.ic("arrow-left")}All steps</button><span class="sp"></span><button class="btn ${x.ok ? "on" : ""}" data-sq-ok>${K.ic(x.ok ? "check-check" : "check")}${x.ok ? "Checked" : "Mark as checked"}</button><button class="btn pri" data-sq-prev="${i}">${K.ic("eye")}Preview with a person</button></footer></section></div>`;
    }

    /* ---------- the preview: the message as one real person of the data gets it ---------- */
    function preview(K: App, s: Seq) {
      const i = Q.step,
        x = s.steps[i],
        c = CH[x.ch],
        P = inSeq(K, s).length ? inSeq(K, s) : [...K.P].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
        p = P[Q.who % P.length],
        v = vals(K, s, p),
        m = me(K);
      const miss = Object.keys(VL).filter(k => (x.b + (x.subj || "")).includes("{" + k + "}") && !v[k]);
      const used = VARS.filter(([k]) => (x.b + (x.subj || "")).includes("{" + k + "}"));
      const lin = x.ch !== "out",
        t = slot(s, i);
      return `<div class="o01ov" data-sq-ovx><div class="o01sheet o01sq-pv"><header><span class="tile sm t-soft">${K.ic("eye")}</span><h2>Preview of step ${i + 1}, ${c.l}</h2><span class="sp"></span>
        <div class="o01sq-who">${K.av(p, 26)}<span class="t"><b>${K.esc(p?.short)}</b><small class="num">${(Q.who % P.length) + 1} of ${P.length} people</small></span><button class="btn icon sm" data-sq-who="-1" data-tip="Previous person">${K.ic("chevron-left")}</button><button class="btn icon sm" data-sq-who="1" data-tip="Next person">${K.ic("chevron-right")}</button></div>
        <button class="btn icon sm" data-sq-ovx data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01sb o01sq-pvb"><div class="o01sq-frame ${lin ? "li" : "ol"}">
          <div class="o01sq-fh">${lin ? `${K.ic("message-square")}<b>${c.l}</b>` : `${K.ic("mail")}<b>${APPSERVICE.emailHead}</b>`}<span class="sp"></span><small>${x.ch === "inv" ? "Invitation with a note" : lin ? `${APPSERVICE.networkHead} conversation` : "New email"}</small></div>
          <div class="o01sq-to"><small>From</small>${K.bav(m, 22)}<b>${K.esc(m.n)}</b><small class="gap">To</small>${K.av(p, 22)}<b>${K.esc(p?.short)}</b></div>
          ${x.subj ? `<div class="o01sq-to sj"><small>Subject</small><b>${rich(K, x.subj, v)}</b></div>` : ""}
          <div class="o01sq-bub">${rich(K, x.b, v)}</div>
          ${dry(K, x.ch, t)}</div>
        <aside class="o01sq-fill"><div class="o01lab">${K.ic("braces")}Filled for this person</div>
          ${used.map(([k, l]) => `<div class="o01sq-fl ${v[k] ? "" : "miss"}"><small>${l}</small><b>${v[k] ? K.esc(v[k]) : "Not on the profile"}</b><em>${k === "title" || k === "sector" ? "From the need" : k === "me" ? "From your account" : `From the ${APPSERVICE.searchName} profile`}</em></div>`).join("")}
          ${miss.length ? `<p class="o01sq-warn">${K.ic("triangle-alert")}This person misses ${miss.length} value. Edit the text, or ${K.esc(APPBRAND.name)} skips the step for this person.</p>` : `<p class="o01sq-okl">${K.ic("check")}Every value is filled for this person</p>`}
          <div class="o01sq-fl"><small>Length</small><b class="num">${fill(x.b, v).length}${c.max ? ` of ${c.max.toLocaleString("en")} characters` : " characters"}</b></div></aside></div>
      <footer><button class="btn" data-sq-test ${held()}>${K.ic("send")}Send a test to myself</button>${sendLine(K) || `<span class="muted">${K.ic("flask-conical")}${dryRuns() ? "Every send is a dry run" : "The test is a dry run"}</span>`}<span class="sp"></span><button class="btn" data-sq-ovx>Close</button><button class="btn pri" data-sq-okpv>${K.ic("check")}Looks right</button></footer></div></div>`;
    }

    /* ---------- add people ---------- */
    function addSheet(K: App, s: Seq) {
      const rk = (p: Person) => (K.stage(p) === "Kept" ? 0 : K.stage(p) === "To review" ? 2 : 1),
        P = [...K.P].sort((a, b) => rk(a) - rk(b) || (b.score ?? 0) - (a.score ?? 0)),
        n = needOf(K, s),
        other = (p: Person) => K.stage(p) === AW.KEY.replied || K.stage(p) === "Interview";
      return `<div class="o01ov" data-sq-ovx><div class="o01sheet o01sq-as"><header><span class="tile sm t-soft">${K.ic("user-plus")}</span><h2>Add people to ${K.esc(s.name)}</h2><span class="sp"></span><button class="btn icon sm" data-sq-ovx data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01sb"><div class="o01sq-asf"><span class="chip">${n ? LG(K, n, "xs") : ""}People of ${n ? K.esc(n.need) : "the pool"}</span><span class="chip">${K.ic("bookmark")}${K.esc(AW.stage(1))} first</span><span class="sp"></span><span class="muted num"><b data-sq-addn>${Q.add.size}</b> of ${P.length} ticked</span></div>
        <div class="o01sq-asl">${P.map(p => {
          const i = K.idx(p),
            o = other(p);
          return `<label class="o01sq-ar ${o ? "dim" : ""}"><input type="checkbox" data-sq-addt="${i}" ${Q.add.has(i) ? "checked" : ""}>${K.av(p, 28)}<span class="t"><b>${K.esc(p.short)}</b><small>${K.esc(p.current || "")}</small></span>${o ? `<span class="pill t-mute">${K.ic("reply")}Already replied</span>` : `<span class="pill t-${K.stage(p) === "Kept" ? "ink" : "mute"}">${K.esc(K.stage(p) === "Kept" ? AW.stage(1) : K.stage(p) === "To review" ? "Found, not reviewed" : AW.stageOf(K.stage(p)))}</span>`}${K.ring(p, 26)}</label>`;
        }).join("")}</div></div>
      <footer>${sendLine(K) || `<span class="muted">${K.ic(dryRuns() ? "flask-conical" : "clock")}${firstStep(s)}</span>`}<span class="sp"></span><button class="btn" data-sq-ovx>Cancel</button><button class="btn pri" data-sq-addok ${held() || (Q.add.size ? "" : "disabled")}>${K.ic("play")}Start with <span data-sq-addn2>${Q.add.size}</span> people</button></footer></div></div>`;
    }

    /* ---------- new sequence ---------- */
    function newSheet(K: App) {
      const X = data(K),
        ways: [string, string, string, number | string][] = [
          ["ready", "From a ready sequence", "layout-template", READY.length],
          ["copy", "Copy one of yours", "copy", X.count(Q.seqs)],
          ["blank", "Start blank", "file-plus-2", ""]
        ];
      const pickR = READY.find(r => r.id === Q.pick),
        pickC = (Q.seqs || []).find(s => s.id === Q.pick),
        pk = Q.way === "ready" ? pickR : Q.way === "copy" ? pickC : null;
      const cardR = (r: Ready) =>
        `<button class="o01sq-rc2 ${Q.pick === r.id ? "on" : ""}" data-sq-pick="${r.id}"><header><span class="tile sm t-soft">${K.ic(r.ic)}</span><b>${K.esc(r.name)}</b><span class="sp"></span>${Q.pick === r.id ? `<i class="o01sq-tick">${K.ic("check")}</i>` : ""}</header><p>${K.esc(r.best)}</p>${chain(K, r, true)}<footer><span class="num">${r.steps.length} steps · ${day(r)} days</span><span class="sp"></span><span class="num" data-tip="Share of people who replied, on the firm's past sequences of this kind">${r.rate}% replied</span></footer></button>`;
      const cardC = (s: Seq) =>
        `<button class="o01sq-rc2 ${Q.pick === s.id ? "on" : ""}" data-sq-pick="${s.id}"><header>${mark(K, s, "sm")}<b>${K.esc(s.name)}</b><span class="sp"></span>${Q.pick === s.id ? `<i class="o01sq-tick">${K.ic("check")}</i>` : ""}</header><p>${sub(K, s)}</p>${chain(K, s, true)}<footer><span class="num">${s.steps.length} steps · ${day(s)} days</span><span class="sp"></span><span class="num">${s.people ? rate(s) + "% replied" : "Not started"}</span></footer></button>`;
      const ON = X.openNeeds().map(o => o.n);
      if (Q.needFor !== -1 && !ON.some(n => n.i === Q.needFor))
        Q.needFor = ON.length ? ON[0].i : -1; /* PICKER: open needs only */
      const needSel = `<label class="o01sq-fld"><small>For the need</small><select data-sq-needfor>${ON.map(n => `<option value="${n.i}" ${Q.needFor === n.i ? "selected" : ""}>${K.esc(n.need)} · ${K.esc(n.client)}</option>`).join("")}<option value="-1" ${Q.needFor === -1 ? "selected" : ""}>No client: a pool of consultants</option></select></label>`;
      const detail =
        Q.way === "blank"
          ? `<div class="o01sq-dt"><b class="o01sq-dtt">A blank sequence</b><p class="o01sq-note">One first step. You add the next ones in the editor.</p>
          <label class="o01sq-fld"><small>Name</small><input data-sq-bname placeholder="For example: Planners, first touch"></label>${needSel}
          <div class="o01sq-fld"><small>First step</small><div class="o01sq-chs v">${kindsAt(0)
            .map(
              k =>
                `<button class="${Q.bch === k ? "on" : ""}" data-sq-bch="${k}">${K.ic(CH[k].ic)}<span>${CH[k].l}</span></button>`
            )
            .join("")}</div></div></div>`
          : pk
            ? `<div class="o01sq-dt"><div class="o01sq-dth">${pickR && Q.way === "ready" ? `<span class="tile t-soft">${K.ic(pickR.ic)}</span>` : pickC ? mark(K, pickC, "") : ""}<div><b class="o01sq-dtt">${K.esc(pk.name)}</b><small class="num">${pk.steps.length} steps over ${day(pk)} days · stops on a reply</small></div></div>
          <ol class="o01sq-mini dt">${pk.steps
            .map((x, i) => {
              const b = T[x.b] != null ? T[x.b] : x.b;
              return `<li>${chIc(K, x.ch)}<div class="t"><b>Day ${dayAt(pk, i)} · ${CH[x.ch].l}</b><small>${rich(K, line1(b))}</small></div></li>`;
            })
            .join("")}</ol>
          ${needSel}<div class="o01sq-fld"><small>Language of the texts</small><div class="o01seg">${["FR", "NL", "EN"].map(l => `<button class="${Q.lang === l ? "on" : ""}" data-sq-nlang="${l}">${l}</button>`).join("")}</div></div></div>`
            : `<div class="o01sq-dt o01sq-dt0"><span class="tile t-soft">${K.ic("mouse-pointer-click")}</span><b>Pick a sequence on the left</b><small>Its steps and their messages show here</small></div>`;
      const can = Q.way === "blank" || !!pk;
      return `<div class="o01ov" data-sq-ovx><div class="o01sheet o01sq-nw"><header><span class="tile sm t-soft">${K.ic("workflow")}</span><h2>New sequence</h2>
        <div class="o01sq-stepper"><span class="on"><i>${K.ic("layout-template")}</i>Pick a start</span>${K.ic("chevron-right")}<span><i>${K.ic("eye")}</i>Check each step</span>${K.ic("chevron-right")}<span><i>${K.ic("user-plus")}</i>Add people</span></div><span class="sp"></span><button class="btn icon sm" data-sq-ovx data-tip="Close  Esc">${K.ic("x")}</button></header>
      <div class="o01sq-nb"><nav class="o01sq-ways">${ways.map(([k, l, ic, n]) => `<button class="${Q.way === k ? "on" : ""}" data-sq-way="${k}">${K.ic(ic)}<span>${l}</span>${n ? `<em class="num">${n}</em>` : ""}</button>`).join("")}</nav>
        <div class="o01sq-grid">${Q.way === "ready" ? READY.map(cardR).join("") : Q.way === "copy" ? (Q.seqs || []).map(cardC).join("") : `<div class="o01sq-blank"><span class="tile t-soft">${K.ic("file-plus-2")}</span><b>Start from one step</b><small>Name it, pick its need and its first channel on the right</small></div>`}</div>
        ${detail}</div>
      <footer><span class="muted">${K.ic("info")}${can ? "Next: you check each step, then you add people. Nothing is sent." : "Pick a sequence to go on"}</span><span class="sp"></span><button class="btn" data-sq-ovx>Cancel</button><button class="btn pri" data-sq-use ${can ? "" : "disabled"}>${Q.way === "blank" ? "Create the sequence" : "Use this sequence"}${K.ic("arrow-right")}</button></footer></div></div>`;
    }

    /* create a draft from the pick of the new-sequence sheet */
    function make(K: App): Seq {
      const X = data(K),
        n = Q.needFor >= 0 ? X.needs[Q.needFor] : null;
      let steps: Step[], name: string, ready: string;
      if (Q.way === "blank") {
        steps = [{ ch: Q.bch || "inv", d: 0, b: "Hello {first}, ", subj: "" }];
        name = (Q.bname || "").trim() || (n ? n.need + ", new sequence" : "New sequence");
        ready = "blank";
      } else if (Q.way === "copy") {
        const c = (Q.seqs || []).find(s => s.id === Q.pick);
        if (!c) throw new Error(`No sequence ${Q.pick} to copy`);
        steps = c.steps.map(x => ({ ...x, ok: false }));
        name = c.name + " (copy)";
        ready = c.name;
      } else {
        const r = readyOf(Q.pick);
        steps = clone(r.steps);
        name = (n ? n.need : "Pool") + ", " + r.name.toLowerCase();
        ready = r.name;
      }
      const fitted: string[] = [];
      steps = fitSteps(steps, fitted);
      const s = {
        id: "d" + (Date.now() % 1e6),
        name,
        need: n ? n.i : null,
        needId: (n && n.uid) || null,
        steps,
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
      curDoc().list.unshift(s);
      return s; /* r6: the stored list (Q.seqs may be a view) */
    }

    const WORD: { [ch: string]: string } = {
      inv: "invitation",
      msg: `${APPSERVICE.networkHead} message`,
      inm: "paid message",
      out: "email"
    };
    O01SEQNEW = {
      ready: () =>
        READY.map(r => ({
          id: r.id,
          name: r.name,
          line: `${r.steps.length} steps · ${r.steps.map(x => WORD[x.ch] || x.ch).join(", then ")}`
        })),
      create: (K, pick, name) => {
        if (!Q.seqs) reset(K, "loaded");
        Q.K = K;
        Q.way = pick === "blank" ? "blank" : "ready";
        Q.pick = pick === "blank" ? Q.pick : pick;
        if (pick === "blank") Q.bname = name;
        const ns = make(K);
        ns.name = name;
        sv();
        Q.sel = ns.id;
        Q.mode = "open";
        Q.tab = "steps";
        Q.top = 0;
        K.toast(
          `Draft made from ${ns.ready === "blank" ? "a blank start" : ns.ready}. Check each step, then add people`
        );
        if (document.body.dataset.cur === "o01-sequences") K.redraw();
        else K.go("o01-sequences");
        return ns;
      }
    };
    /* The default is the language of the sequence (EN when none). */
    const WL: [string, string][] = [
      ["en", "English"],
      ["fr", "French"],
      ["nl", "Dutch"]
    ];
    let UI: UiDoc | null = null;
    const ui = () =>
      UI ||
      (UI = (() => {
        const d: UiDoc = AppStore.get("ui.sequences", { lang: {} }, 1);
        if (!d.lang || typeof d.lang !== "object") d.lang = {};
        return d;
      })());
    const wl = (s: Seq, i: number) => {
      const v = ui().lang[s.id + ":" + i];
      return WL.some(([k]) => k === v) ? v : String(s.lang || "EN").toLowerCase();
    };

    /* ---------- Write with AI: POST ai/write-message; the step changes only on a real answer (ai-draft.ts), else a line or a note says why ---------- */
    async function aiWrite(K: App, s: Seq, i: number) {
      const x = s.steps[i],
        P = inSeq(K, s),
        p: Person | undefined = P[0] || [...K.P].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0],
        n = needOf(K, s),
        v = vals(K, s, p);
      Q.ai = { i, busy: !noAi(), note: "", none: noAi() };
      again(K);
      if (Q.ai.none) return;
      const wmBody: import("../../../src/screen-types.ts").WriteMessageBody = {
        person: {
          name: p?.short,
          first: v.first,
          current: p?.current || "",
          title: (p && pos(p).title) || "",
          company: v.company,
          city: p ? K.city(p) : ""
        },
        need: { title: n ? n.need : "consultant", client: n ? n.client : "" },
        step: { channel: CH[x.ch].l, intent: i ? "follow-up, step " + (i + 1) : "first contact" },
        tone: "short, warm, professional",
        language: wl(s, i)
      };
      const r = draftOf(await AppStore.ai("write-message", wmBody).catch((e: unknown) => e));
      if ("none" in r)
        Q.ai = { i, note: r.none === "unread" ? "AI not reached. Try again." : "", none: r.none === "no-ai" };
      else {
        x.b = asTemplate(r.text, v).slice(0, CH[x.ch].max || 5000);
        if (CH[x.ch].subj && r.subject) x.subj = asTemplate(r.subject, v);
        x.ok = false;
        x.ai = true;
        Q.ai = { i, note: "" };
        sv();
        K.toast(`Written by AI. Check it${dryRuns() ? ": every send stays a dry run" : ""}`);
      }
      if (seq() === s && (Q.mode === "step" || Q.mode === "preview")) again(K);
    }

    document.addEventListener("app:connected", e => {
      if (Q.ai?.none && "detail" in e && e.detail === "ai-steps") Q.ai = null;
    });

    /* ---------- reset from the URL state ---------- */
    function reset(K: App, st: string) {
      const D0 = doc(K);
      Q.ro = st === "draft" || st === "add";
      const D: SeqDoc = Q.ro ? JSON.parse(JSON.stringify(D0)) : D0;
      Q.D = D;
      const list = vw(D.list);
      Q.seqs = list;
      Q.ai = null;
      Object.assign(Q, {
        mode: "list",
        sel: null,
        tab: "steps",
        step: 0,
        who: 0,
        pp: null,
        way: "ready",
        pick: "r1",
        needFor: 0,
        lang: "EN",
        tabF: "all",
        flt: "all",
        add: new Set(),
        bch: "inv",
        bname: "",
        top: 0,
        keep: false
      });
      /* lane need-people B3: an address that names a state opens the sample's s1 when it shows, else the first sequence that shows, else the list (or the empty screen): never a hidden one */
      const first = () => {
        const L = [...list];
        return (L.find(s => s && s.id === "s1") || L.find(Boolean) || {}).id || null;
      };
      if (st === "panel") Q.sel = first();
      if (["open", "step", "preview", "people"].includes(st) && first()) {
        Q.sel = first();
        Q.mode = st === "preview" ? "preview" : st === "step" ? "step" : "open";
        Q.tab = st === "people" ? "people" : "steps";
        Q.step = 1;
      }
      if (st === "new") Q.mode = "new";
      if (st === "draft" || st === "add") {
        const s = make(K);
        Q.sel = s.id;
        Q.mode = st === "add" ? "add" : "open";
        if (st === "add") {
          s.steps.forEach(x => {
            x.ok = true;
          });
          Q.add = new Set(K.P.filter(p => K.stage(p) !== AW.KEY.replied && K.stage(p) !== "Interview").map(K.idx));
        }
      }
    }

    reg("o01-sequences", {
      title: "Sequences",
      icon: "workflow",
      nav: "o01-sequences",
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
      /* on a phone the link to the list carries data-go too, so the top bar shows it as its back arrow */
      crumbs: (K: App) => {
        const s = Q.seqs && seq();
        return s && Q.mode !== "list" && Q.mode !== "new"
          ? `<a data-sq-list${PH() ? ` data-go="o01-sequences"` : ""}>Sequences</a>${K.ic("chevron-right")}<b>${K.esc(s.name)}</b>`
          : `<b>Sequences</b>`;
      },
      acts: (K: App) => {
        const s = PH() && Q.seqs && Q.mode !== "list" && Q.mode !== "new" ? seq() : null;
        if (s)
          return `<button class="btn pri" data-sq-px="addp" ${nCl(K, s) ? "disabled" : ""}>${K.ic("user-plus")}<span class="lbl">Add people</span></button>${s.state === "draft" || s.state === "archived" || (nCl(K, s) && s.state === "paused") ? "" : `<button class="btn" data-sq-px="pause" ${s.state === "paused" ? held() : ""}>${K.ic(s.state === "paused" ? "play" : "pause")}<span class="lbl">${s.state === "paused" ? "Start again" : "Pause"}</span></button>`}<button class="btn" data-sq-px="dup">${K.ic("copy")}<span class="lbl">Duplicate</span></button><button class="btn" data-sq-px="arch">${K.ic(s.state === "archived" ? "archive-restore" : "archive")}<span class="lbl">${s.state === "archived" ? "Restore from the archive" : "Archive"}</span></button><button class="btn" data-sq-new>${K.ic("plus")}<span class="lbl">New sequence</span></button>`;
        return `<button class="btn pri" data-sq-new>${K.ic("plus")}<span class="lbl">New sequence</span>${K.kbd("N")}</button>`;
      },
      html(K: App, st: string) {
        Q.K = K;
        if (st !== Q.last || !Q.seqs) {
          Q.last = st;
          reset(K, st);
        }
        /* the people of a sequence are those in it now, a colleague's additions included; the sample's others keep their own figure */
        for (const s of curDoc().list) s.people = curDoc().enrolled[s.id]?.length || s.people;
        const s = seq();
        /* No figure, no chart, no limit is drawn while nothing exists. */
        if (Q.mode === "list" && data(K).real && !data(K).count(Q.seqs))
          return `<div class="o01 o01sq e29-one" data-e29-empty="sequences"><section class="card" style="--i:0"><div class="e29-s"><div><span class="tile">${K.ic("workflow")}</span><h3>No sequence yet</h3><p>A sequence is a series of messages that ${K.esc(APPBRAND.name)} prepares for you, with a wait between each.</p><div class="e29-acts"><button class="btn pri" data-sq-new>${K.ic("plus")}New sequence</button></div>
        <div class="e29-tpl">${READY.slice(0, 3)
          .map(r => [r.id, r.name])
          .map(
            ([id, l]) => `<button class="chip sm" data-sq-new data-sq-pick="${id}">${K.ic("file-text")}${l}</button>`
          )
          .join("")}</div></div></div></section></div>`;
        if (Q.mode === "list" || (Q.mode === "new" && !s)) {
          const nA = (Q.seqs || []).filter(x => x.state !== "draft" && x.state !== "archived").length,
            nR = (Q.seqs || []).filter(x => x.state === "archived").length,
            nD = (Q.seqs || []).filter(x => x.state === "draft").length;
          return `<div class="o01 o01sq"><div class="o01tl"><div class="tabs"><button class="tab ${Q.tabF === "all" ? "on" : ""}" data-sq-tf="all">In use<span class="cnt">${nA}</span></button><button class="tab ${Q.tabF === "draft" ? "on" : ""}" data-sq-tf="draft">Drafts<span class="cnt">${nD}</span></button><button class="tab ${Q.tabF === "arch" ? "on" : ""}" data-sq-tf="arch">Archived<span class="cnt">${nR}</span></button></div>
            <div class="o01seg">${["Mine", "My team", "All teams"].map((l, i) => `<button class="${Q.scope === ["mine", "team", "all"][i] ? "on" : ""}" data-sq-scope="${["mine", "team", "all"][i]}">${l}</button>`).join("")}</div><span class="sp"></span><label class="o01in q">${K.ic("search")}<input data-sq-q placeholder="Find a sequence"></label></div>
          ${overview(K)}
          <div class="o01split o01sq-split ${s ? "open" : ""}"><div class="o01lw">${list(K)}</div>${s ? (PH() ? `<div class="o01ov o01sq-pov" data-sq-ovx>${panel(K, s)}</div>` : panel(K, s)) : ""}</div>
          ${Q.mode === "new" ? newSheet(K) : ""}</div>`;
        }
        if (!s) return "";
        Q.step = Math.min(Q.step, s.steps.length - 1);
        Q.st = s.steps[Q.step];
        if (Q.mode === "new")
          return `<div class="o01 o01sq">${head(K, s)}${tabs(K, s)}<div class="o01sq-body2">${timeline(K, s)}${rail(K, s)}</div>${newSheet(K)}</div>`;
        if ((Q.mode === "step" || Q.mode === "preview") && PH())
          return `<div class="o01 o01sq o01sq-one">${head(K, s)}${guide(K, s)}${tabs(K, s)}<div class="o01sq-body2">${timeline(K, s)}${rail(K, s)}</div><div class="o01ov o01sq-eov" data-sq-ovx>${editor(K, s)}</div>${Q.mode === "preview" ? preview(K, s) : ""}</div>`;
        if (Q.mode === "step" || Q.mode === "preview")
          return `<div class="o01 o01sq o01sq-one">${head(K, s)}${guide(K, s)}${editor(K, s)}${Q.mode === "preview" ? preview(K, s) : ""}</div>`;
        const pp = Q.tab === "people" && Q.pp != null ? K.P[Q.pp] : null;
        return `<div class="o01 o01sq o01sq-one">${head(K, s)}${guide(K, s)}${tabs(K, s)}
        ${Q.tab === "results" ? results(K, s) : Q.tab === "people" ? `<div class="o01split o01sq-split ${pp ? "open" : ""}"><div class="o01lw">${peopleTab(K, s)}</div>${pp ? personPanel(K, s, pp) : ""}</div>` : `<div class="o01sq-body2">${timeline(K, s)}${rail(K, s)}</div>`}
        ${Q.mode === "add" ? addSheet(K, s) : ""}</div>`;
      },
      mount(root: HTMLElement, K: App) {
        if (Q.keep) root.scrollTop = Q.top;
        Q.keep = false;
        connAsk();
        if (!__o01sqDoc) {
          __o01sqDoc = true;
          if (typeof window.matchMedia === "function")
            matchMedia("(max-width:760px)").addEventListener("change", () => {
              if (Q.K && document.body.dataset.cur === "o01-sequences") Q.K.redraw();
            });
          document.addEventListener("click", e => {
            const K2 = Q.K;
            if (!K2 || document.body.dataset.cur !== "o01-sequences") return;
            const nw = near(e, "[data-sq-new]");
            if (nw) {
              e.preventDefault();
              Q.mode = "new";
              Q.way = "ready";
              Q.pick = nw.dataset.sqPick || "r1";
              return again(K2);
            } /* empty-states r1: a ready one of the empty screen arrives picked */
            const px = near(e, "[data-sq-px]");
            if (px) return one(document, `#view .o01sq-hd [data-sq-${px.dataset.sqPx}]`)?.click();
            if (near(e, "[data-sq-list]")) {
              e.preventDefault();
              Q.mode = "list";
              Q.sel = null;
              Q.pp = null;
              return K2.redraw();
            }
          });
        }
        root.addEventListener("click", e => {
          if (near(e, "[data-go],[data-act],[data-peek],input,select,label.o01sq-ar,.o01sq-tx")) return;
          const t = near(
            e,
            "[data-sq-row],[data-sq-close],[data-sq-open],[data-sq-tf],[data-sq-tab],[data-sq-step],[data-sq-prev],[data-sq-back],[data-sq-ok],[data-sq-okpv],[data-sq-who],[data-sq-ovx],[data-sq-test],[data-sq-ch],[data-sq-d],[data-sq-var],[data-sq-del],[data-sq-addst],[data-sq-pause],[data-sq-addp],[data-sq-addok],[data-sq-flt],[data-sq-pp],[data-sq-stopp],[data-sq-way],[data-sq-pick],[data-sq-use],[data-sq-nlang],[data-sq-lang],[data-sq-bch],[data-sq-tg],[data-sq-ai],[data-sq-dup],[data-sq-arch],[data-sq-scope],[data-sq-wl]"
          );
          if (!t || stepGone(K)) return;
          const d = t.dataset,
            s = seq();
          /* asked again here: a button drawn before the messaging was taken away starts nothing either */
          if (
            noSends() &&
            t.matches(`[data-sq-addok],[data-sq-test]${s?.state === "paused" ? ",[data-sq-pause]" : ""}`)
          )
            return;
          if (t.hasAttribute("data-sq-ovx")) {
            if (t.classList.contains("o01ov") && e.target !== t) return;
            if (Q.mode === "preview") Q.mode = "step";
            else if (Q.mode === "add") Q.mode = "open";
            else if (Q.mode === "list") Q.sel = null;
            else Q.mode = s ? "open" : "list";
            return again(K);
          }
          if (d.sqVar && locked(s)) return;
          if (d.sqVar) {
            const tx = one(root, "[data-sq-tx]");
            if (!tx) return;
            const sel = pageSelection();
            const inside = sel.rangeCount && tx.contains(sel.anchorNode);
            tx.focus();
            if (!inside) {
              const r = document.createRange();
              r.selectNodeContents(tx);
              r.collapse(false);
              sel.removeAllRanges();
              sel.addRange(r);
            }
            const r = sel.getRangeAt(0),
              sp = document.createElement("span");
            sp.className = "o01sq-var";
            sp.contentEditable = "false";
            sp.dataset.v = d.sqVar;
            sp.textContent = VL[d.sqVar];
            r.deleteContents();
            r.insertNode(sp);
            const sp2 = document.createTextNode(" ");
            sp.after(sp2);
            r.setStartAfter(sp2);
            r.collapse(true);
            sel.removeAllRanges();
            sel.addRange(r);
            tx.dispatchEvent(new Event("input", { bubbles: true }));
            return;
          }
          if (d.sqTest != null) {
            const s = openSeq();
            curDoc().tests.push({
              seq: s.id,
              step: Q.step,
              ch: s.steps[Q.step].ch,
              at: O01CLOCK.todayIn(10),
              on: new Date().toISOString(),
              dry: true
            });
            const tests = curDoc().tests;
            if (tests.length > 50) tests.splice(0, tests.length - 50);
            sv();
            return K.toast(
              `Not sent: dry run. Would go from your ${CH[s.steps[Q.step].ch].from} to you at ${O01CLOCK.todayIn(10)}`
            );
          }
          if (d.sqTg != null) {
            const s = openSeq();
            const k = +d.sqTg;
            s.rules = [0, 1, 2, 3].map(j => ruleAt(s, j));
            s.rules[k] = !s.rules[k];
            t.classList.toggle("on", s.rules[k]);
            sv();
            return;
          }
          if (t.hasAttribute("data-sq-ai")) return aiWrite(K, openSeq(), Q.step);
          if (d.sqWl) {
            const s = openSeq();
            ui().lang[s.id + ":" + Q.step] = d.sqWl;
            if (!Q.ro) AppStore.save("ui.sequences");
            return again(K);
          }
          if (t.hasAttribute("data-sq-dup")) {
            const s = openSeq();
            const c: Seq = JSON.parse(JSON.stringify(s));
            Object.assign(c, {
              id: "d" + (Date.now() % 1e6),
              name: s.name + " (copy)",
              state: "draft",
              people: 0,
              sent: 0,
              replied: 0,
              fresh: true,
              ready: s.name,
              real: false
            });
            const fitted: string[] = [];
            c.steps = fitSteps(c.steps, fitted);
            delete c.fitted;
            if (fitted.length) c.fitted = fitted;
            c.steps.forEach(x => {
              x.ok = false;
            });
            if (CMP()) c.rules = [...(c.rules || [true, true, true]).slice(0, 3), false];
            curDoc().list.unshift(c);
            Q.sel = c.id;
            Q.mode = "open";
            Q.tab = "steps";
            Q.top = 0;
            sv();
            K.toast("Duplicated as a draft. Check each step, then add people");
            K.redraw();
            return;
          }
          if (t.hasAttribute("data-sq-arch")) {
            const s = openSeq();
            if (s.state === "archived") {
              s.state = s.prev || "paused";
              K.toast("Restored from the archive");
            } else {
              s.prev = s.state === "active" ? "paused" : s.state;
              s.state = "archived";
              Q.mode = "list";
              Q.sel = null;
              Q.tabF = "arch";
              K.toast("Archived. Nothing goes out from it");
            }
            sv();
            return again(K);
          }
          if (d.sqScope) {
            Q.scope = d.sqScope;
            Q.sel = null;
            return again(K);
          }
          if (d.sqRow) {
            Q.sel = Q.sel === d.sqRow ? null : d.sqRow;
          } else if (t.hasAttribute("data-sq-close")) {
            if (Q.tab === "people" && Q.pp != null && Q.mode !== "list") Q.pp = null;
            else Q.sel = null;
          } else if (t.hasAttribute("data-sq-open")) {
            Q.mode = "open";
            Q.tab = "steps";
            Q.top = 0;
            K.redraw();
            return;
          } else if (d.sqTf) {
            Q.tabF = d.sqTf;
            Q.sel = null;
          } else if (d.sqTab) {
            Q.tab = d.sqTab;
            Q.pp = null;
          } else if (d.sqPrev != null) {
            Q.step = +d.sqPrev;
            Q.mode = "preview";
          } else if (d.sqStep != null) {
            Q.step = +d.sqStep;
            Q.mode = "step";
            Q.focus = !PH() && !!near(e, ".o01sq-body,.o01sq-subj,.o01sq-sc,.o01sq-si");
            K.redraw();
            return;
          } else if (t.hasAttribute("data-sq-back")) Q.mode = "open";
          else if (t.hasAttribute("data-sq-ok")) {
            const s = openSeq();
            const x = s.steps[Q.step];
            x.ok = !x.ok;
            sv();
            if (x.ok && s.fresh) {
              const n = s.steps.findIndex(y => !y.ok);
              if (n > -1) {
                Q.step = n;
                K.toast(`Step ${Q.step + 1} of ${s.steps.length}: check it next`);
              } else {
                Q.mode = "open";
                K.toast("Every step is checked. Add people to start");
              }
            }
          } else if (t.hasAttribute("data-sq-okpv")) {
            const s = openSeq();
            s.steps[Q.step].ok = true;
            Q.mode = "step";
            sv();
          } else if (d.sqWho) {
            Q.who = Math.max(0, Q.who + +d.sqWho + K.P.length) % K.P.length;
          } else if (
            locked(s) &&
            (d.sqCh ||
              d.sqD ||
              d.sqVar ||
              t.hasAttribute("data-sq-del") ||
              t.hasAttribute("data-sq-addst") ||
              t.hasAttribute("data-sq-ai"))
          ) {
            return K.toast(LOCKED);
          } else if (d.sqCh) {
            const s = openSeq();
            const x = s.steps[Q.step];
            x.ch = d.sqCh;
            if (CMP() && d.sqCh === "inv") x.b = "";
            if (CH[d.sqCh].subj && !x.subj) x.subj = "{title} on {sector} works";
            if (d.sqCh === "inv" && x.b.length > 300) x.b = T.inv1;
            sv();
          } else if (d.sqD) {
            const s = openSeq();
            const x = s.steps[Q.step];
            x.d = Math.max(3, Math.min(28, x.d + +d.sqD));
            sv();
          } else if (t.hasAttribute("data-sq-del")) {
            const s = openSeq();
            if (s.steps.length < 2) return;
            if (CMP() && Q.step === 0) return K.toast(`Step 1 stays: ${FIRST}`);
            s.steps.splice(Q.step, 1);
            if (s.steps[0]) s.steps[0].d = 0;
            Q.step = Math.max(0, Q.step - 1);
            sv();
            K.toast("Step removed");
          } else if (t.hasAttribute("data-sq-addst")) {
            const s = openSeq();
            s.steps.push({ ch: "msg", d: 7, b: "{first}, ", subj: "", ok: false });
            Q.step = s.steps.length - 1;
            Q.mode = "step";
            sv();
            K.redraw();
            return;
          } else if (t.hasAttribute("data-sq-pause")) {
            const s = openSeq();
            s.state = s.state === "paused" ? "active" : "paused";
            sv();
            K.toast(
              s.state === "paused"
                ? "Paused. Nothing goes out until you start it again"
                : dryRuns()
                  ? "Running again, in dry run"
                  : "Running again"
            );
          } else if (t.hasAttribute("data-sq-addp")) {
            if (!Q.sel) return;
            Q.mode = "add";
            if (!Q.add.size)
              Q.add = new Set(K.P.filter(p => K.stage(p) !== AW.KEY.replied && K.stage(p) !== "Interview").map(K.idx));
          } else if (
            t.hasAttribute("data-sq-addok") &&
            !Q.rsOk &&
            O01REASON &&
            O01X &&
            O01REASON.openNeeds(O01X, [...Q.add].map(i => K.P[i]).filter(Boolean)).length
          ) {
            const s = openSeq();
            /* No open need at all: the add goes through with no question. */
            const RS = O01REASON,
              X = O01X,
              ps = [...Q.add].map(i => K.P[i]).filter(Boolean);
            RS.askNeed(K, X, ps, {
              sub: (k: number, n: Need) =>
                k
                  ? `${k} ${k === 1 ? "person" : "people"}, into the sequence ${s.name}, for the need ${n.need}`
                  : `Every person has a reason on the need ${n.need}`
            }).then(r => {
              if (!r) return K.redraw();
              const need = r.need;
              if (need) r.res.forEach(x => RS.save(need, x.person, "yes", x.reason));
              Q.rsOk = true;
              try {
                t.isConnected ? t.click() : (one(document, "[data-sq-addok]") || { click() {} }).click();
              } finally {
                Q.rsOk = false;
              }
            });
            return;
          } else if (t.hasAttribute("data-sq-addok")) {
            const s = openSeq();
            if (!Q.D) throw new Error("The sequences document is not loaded");
            const ids = added(
                Q.D.enrolled[s.id],
                [...Q.add].map(i => pid(K, K.P[i]))
              ),
              RR = Q.D.runs[s.id] || {};
            Q.D.enrolled[s.id] = ids;
            s.people = ids.length;
            s.state = "active";
            s.real = true; /* step 1 is the sequences job's to send and record */
            s.sent = Object.values(RR).reduce(
              (a, r) => a + Object.values(r.steps || {}).filter(x => x && x.dry === false).length,
              0
            );
            sv();
            Q.mode = "open";
            Q.tab = "people";
            K.toast(`${s.people} people in the sequence. ${firstStep(s)}`);
          } else if (d.sqFlt) Q.flt = d.sqFlt;
          else if (d.sqPp) {
            const i = +d.sqPp;
            Q.pp = Q.pp === i ? null : i;
          } else if (d.sqStopp) {
            const s = openSeq();
            const p = K.P[+d.sqStopp],
              D = curDoc(),
              RR = D.runs[s.id] || (D.runs[s.id] = {}),
              r = RR[pid(K, p)] || (RR[pid(K, p)] = { steps: {} });
            r.stopped = true;
            sv();
            K.toast("Stopped for this person");
          } else if (d.sqWay) {
            Q.way = d.sqWay;
            Q.pick =
              d.sqWay === "ready" ? "r1" : d.sqWay === "copy" ? ((Q.seqs || []).find(() => true) || {}).id : null;
          } else if (d.sqPick) Q.pick = d.sqPick;
          else if (d.sqNlang) Q.lang = d.sqNlang;
          else if (d.sqLang) {
            const s = openSeq();
            s.lang = d.sqLang;
            sv();
            if (d.sqLang !== "EN") K.toast("Saved. French and Dutch texts: sample, the English text is shown");
          } else if (d.sqBch) Q.bch = d.sqBch;
          else if (t.hasAttribute("data-sq-use")) {
            const ns = make(K);
            sv();
            Q.sel = ns.id;
            Q.mode = "open";
            Q.tab = "steps";
            Q.top = 0;
            K.toast(
              `Draft made from ${ns.ready === "blank" ? "a blank start" : ns.ready}. Check each step, then add people`
            );
            K.redraw();
            return;
          }
          again(K);
        });
        /* a variable goes where the caret was; a press on its button keeps the caret in the text */
        root.addEventListener("mousedown", e => {
          if (near(e, "[data-sq-var]")) e.preventDefault();
        });
        root.addEventListener("input", e => {
          const t = e.target instanceof HTMLElement ? e.target : null,
            s = seq();
          if ((t?.matches("[data-sq-tx]") && locked(s)) || stepGone(K)) return;
          const subj = field(e, "[data-sq-subj]"),
            bname = field(e, "[data-sq-bname]"),
            finder = field(e, "[data-sq-q]"),
            who = field(e, "[data-sq-find]");
          if (t?.matches("[data-sq-tx]")) {
            const s = openSeq();
            const x = s.steps[Q.step];
            x.b = flat(t);
            if (Q.ai?.none) Q.ai = null;
            dropAiLine(root);
            const c = CH[x.ch],
              v = vals(K, s, inSeq(K, s)[0] || null),
              f = fill(x.b, v),
              el = one(root, "[data-sq-cnt]");
            if (el) {
              must(el, "b", HTMLElement).textContent = String(c.max ? f.length : f.split(/\s+/).filter(Boolean).length);
              el.classList.toggle("bad", !!c.max && f.length > c.max);
            }
            sv();
          } else if (subj) {
            openSeq().steps[Q.step].subj = subj.value;
            sv();
          } else if (t?.matches("[data-sq-name]")) {
            const v = (t.textContent || "").replace(/\s+/g, " ").trim();
            if (v) {
              openSeq().name = v.slice(0, 120);
              sv();
            }
          } else if (bname) Q.bname = bname.value;
          else if (finder) {
            const q = finder.value.trim().toLowerCase();
            qsa(root, "[data-sq-row]").forEach(r => {
              r.hidden = !!q && !(r.textContent || "").toLowerCase().includes(q);
            });
          } else if (who) {
            const q = who.value.trim().toLowerCase();
            qsa(root, "[data-sq-pp]").forEach(r => {
              r.hidden = !!q && !(r.dataset.q || "").includes(q);
            });
          }
        });
        root.addEventListener("change", e => {
          const t = e.target;
          if (t instanceof HTMLSelectElement && t.matches("[data-sq-needfor]")) {
            Q.needFor = +t.value;
            return again(K);
          }
          if (t instanceof HTMLInputElement && t.matches("[data-sq-addt]")) {
            const i = Number(t.dataset.sqAddt);
            if (!Q.add.delete(i)) Q.add.add(i);
            qsa(root, "[data-sq-addn],[data-sq-addn2]").forEach(x => {
              x.textContent = String(Q.add.size);
            });
            const b = oneOf(root, "[data-sq-addok]", HTMLButtonElement);
            if (b) b.disabled = noSends() || !Q.add.size;
          }
        });
        const tx = one(root, "[data-sq-tx]");
        if (tx)
          tx.addEventListener("keydown", e => {
            e.stopPropagation();
            if (e.key === "Escape") tx.blur();
          });
        /* while the focus is in a field of this screen, no key reaches the global shortcuts (g then a would leave the page) */
        root.addEventListener("keydown", e => {
          const t = e.target instanceof Element ? e.target : null;
          if (
            t &&
            t.closest("input,textarea,select,[contenteditable=true],[contenteditable='']") &&
            !(e.key === "Escape" && !t.matches("[data-sq-tx],[data-sq-name]"))
          )
            e.stopPropagation();
        });
        if (tx && Q.focus) {
          Q.focus = false;
          tx.focus();
          const r = document.createRange();
          r.selectNodeContents(tx);
          r.collapse(false);
          const sl = pageSelection();
          sl.removeAllRanges();
          sl.addRange(r);
        }
        const ren = one(root, "[data-sq-ren]");
        if (ren)
          ren.addEventListener("click", e => {
            e.preventDefault();
            e.stopPropagation();
            const h = one(root, "[data-sq-name]");
            if (!h) return;
            h.focus();
            const r = document.createRange();
            r.selectNodeContents(h);
            const sl = pageSelection();
            sl.removeAllRanges();
            sl.addRange(r);
          });
        const nm = one(root, "[data-sq-name]");
        if (nm) {
          nm.addEventListener("keydown", e => {
            e.stopPropagation();
            if (e.key === "Enter" || e.key === "Escape") {
              e.preventDefault();
              nm.blur();
            }
          });
          nm.addEventListener("blur", () => {
            const s = seq();
            if (s && !nm.textContent.trim()) nm.textContent = s.name;
          });
        }
      },
      esc(K: App) {
        if (Q.mode === "preview") {
          Q.mode = "step";
          again(K);
          return true;
        }
        if (Q.mode === "add") {
          Q.mode = "open";
          again(K);
          return true;
        }
        if (Q.mode === "new") {
          Q.mode = seq() ? "open" : "list";
          again(K);
          return true;
        }
        if (Q.mode === "step") {
          Q.mode = "open";
          again(K);
          return true;
        }
        if (Q.pp != null) {
          Q.pp = null;
          again(K);
          return true;
        }
        if (Q.mode === "list" && Q.sel) {
          Q.sel = null;
          again(K);
          return true;
        }
      },
      key(k: string, e: KeyboardEvent, K: App) {
        if (k === "n" && Q.mode !== "new") {
          Q.mode = "new";
          Q.way = "ready";
          Q.pick = "r1";
          again(K);
          return true;
        }
        if (Q.mode === "preview" && (k === "arrowright" || k === "arrowleft" || k === "j" || k === "k")) {
          Q.who = (Q.who + (k === "arrowright" || k === "j" ? 1 : -1) + K.P.length) % K.P.length;
          again(K);
          return true;
        }
      }
    });
  })();
}
