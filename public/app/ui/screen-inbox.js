/* Moonshine version: the Inbox. Three zones, each a card: a narrow list, the one conversation (the widest), and the
   profile, which opens beside the conversation on a click on the name while the list folds to the photos.
   The conversation holds messages only, each one signed: writer, to whom, channel, time. Needs, scores, criteria and facts live in the profile.
   No row of figures: the only numbers are counts of the list and scores of the model.
   REAL: the ten people (photo, role, company, place, score, stage, criteria readings), the needs and their clients, the members of the team.
   SAMPLE: every message text, time, channel, next step, earlier contact and application. Real mode shows none of them: the screen is then its
   calm empty state. No control sends anything: a send is a dry run ("Not sent: dry run. Would go from your network account at 15:42"),
   except one case: a conversation of the app's database on the reader's own account, while the messaging connection answers
   conversations itself and real sending is on (APPSERVICE.replies and .live): Send posts it (POST /api/actions/reply-message). */
/** @import { App, Criterion, Member, Need, Needs, Person, Screen } from "../../../src/screen-types.ts" */
/**
 * @typedef {{ day?: string, by?: "them" | number, at?: string, t?: string, via?: string, file?: string[], sys?: boolean, tr?: boolean }} InboxMsg
 * @typedef {{ t: string, why: string[][], lang?: string }} InboxDraft
 * @typedef {{ id: string, p: number, ch: string, ans: string, kind?: string, need: Need | null, own: number | null, wait: boolean,
 *   unread: boolean, time: string, age?: string, since?: number, subject?: string, reads?: [string, string[]], msgs: InboxMsg[],
 *   draft?: InboxDraft, why?: string[][], next: string[], real?: boolean, srv?: boolean, mine?: boolean, fresh?: boolean,
 *   post?: string, lang?: string }} Thread
 * @typedef {{ id: string, p?: number, ch: string, need: number | null, who?: string | null, mode?: string }} MadeThread
 * @typedef {{ at?: string, day?: string, t?: string, by?: unknown }} StoredMsg
 * @typedef {{ kind: string, sample?: boolean, person: { id: string | number }, threadId: string, connectionId?: string, mine?: boolean,
 *   lastMessage?: { at: string, direction: string, text: string }, sent?: { at: string, text: string }[], waiting?: boolean,
 *   product?: string, ownedByMe?: boolean }} ServerThread
 * @typedef {{ p: number, ts: Thread[] }} PersonGroup
 * @typedef {{ t: string, ch: string, day: string, note: string }} InboxReply
 * @typedef {{ unread?: boolean, own?: number | null, status?: string, snooze?: string | null, archived?: boolean, need?: number | null,
 *   added?: boolean, person?: number | null, replies?: InboxReply[], who?: string | null, ch?: string, msgs?: StoredMsg[],
 *   application?: { file?: string[], via?: string } | null }} InboxEntry
 * @typedef {{ c: { [id: string]: InboxEntry }, made?: MadeThread[] }} InboxDoc
 * @typedef {{ p: number, ch: string, need: number | null }} NewThread
 * @typedef {{ kind: string, id?: string | number }} InboxFx
 * @typedef {{ last: string, sel: string | null, turn: string, who: number | "none" | null, open: Set<number>, menu: string | null,
 *   beside: string | null, nt: NewThread | null, list: boolean, fx: InboxFx | null, ch: string, need: number | null, q: string,
 *   draft: boolean, text: { [id: string]: string }, done: Set<string>, sheet: boolean, pick: number | null, fmenu: boolean,
 *   hmenu: boolean, more: boolean, prof: boolean, crit: boolean, sec: { [id: string]: boolean }, lt: number, st: number | null,
 *   keep: boolean, ai: string | null, auto: boolean, slide: boolean, focus?: boolean, jump?: boolean, smp?: { [id: string]: boolean },
 *   restored?: boolean, osel?: string | null, py: number | null, ph: number, sending?: boolean }} InboxState
 */
import { AppStore } from "./store.js";
import { APPBRAND, APPSERVICE, APPWORDS } from "./words.js";
import { AiSampleLine } from "./ai-sample-line.js";
import { O01CLOCK, O01LOGO } from "./data.js";
import { O01CONN } from "./screen-connections.js";
import { O01TEAM } from "./screen-team.js";
import { O01PEOPLE } from "./screen-people.js";
import { APP } from "../_kit/app.js";
import { shared } from "./shared.js";
import { field, near, one, oneOf, qsa } from "./dom.js";

/**
 * @typedef {{ id: string, name: string, need: number | null, channel: string, channelKey: string, time: string, last: string,
 *   lastBy: string, wait: boolean, mine: boolean, unread: boolean, closed: boolean }} InboxLine
 */
/** @type {{ waiting(K: App): number, waitingIds(K: App): string[], threads?(K: App): InboxLine[] }} */
export let O01INBOX;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  (function () {
    const reg = (/** @type {string} */ id, /** @type {Omit<Screen, "states"> & { states?: string[][] }} */ def) => {
      shared.SCREENS = shared.SCREENS || {};
      shared.SCREENS[id] = { states: [["loaded", "Loaded"]], ...def };
    };
    /** @type {Needs} */
    let XX;
    const data = (/** @type {App} */ K) => {
      if (XX) return XX;
      if (!shared.O01) throw new Error("Missing shared.O01");
      return (XX = shared.O01(K));
    };
    const LG = (/** @type {App} */ K, /** @type {Need | null | undefined} */ n, /** @type {string} */ s) =>
      O01LOGO(K, n, s);
    const AT = O01CLOCK.todayIn(10);
    const AGE = (/** @type {string} */ t) => {
      const d = new Date(),
        m = Math.max(0, d.getHours() * 60 + d.getMinutes() - (+t.slice(0, 2) * 60 + +t.slice(3, 5)));
      return m < 60 ? m + " min" : Math.floor(m / 60) + " h";
    };
    /** @type {{ [channel: string]: [name: string, icon: string, kind: string] }} */
    const CH = {
      li: [APPSERVICE.networkHead, "share-2", "li"],
      rec: ["Paid messages", "mail-plus", "li"],
      ol: [APPSERVICE.emailHead, "mail", "ol"],
      web: ["Website form", "globe", "web"],
      job: [`${APPSERVICE.searchHead} job post`, "briefcase", "li"]
    };
    const CHF = [
      ["all", "All", "layers"],
      ["li", APPSERVICE.networkHead, "share-2"],
      ["ol", APPSERVICE.emailHead, "mail"],
      ["web", "Website", "globe"]
    ];
    const EV = {
      met: ["good", "check"],
      probable: ["info", "equal"],
      not_stated: ["warn", "circle-help"],
      not_met: ["bad", "x"]
    };
    const pc = (/** @type {number} */ v) => Math.round(v * 100);
    const from = (/** @type {string} */ ch) => (CH[ch][2] === "li" ? "network" : "email");
    const dry = (/** @type {string} */ ch) =>
      linked().includes(from(ch))
        ? `Not sent: dry run. Would go from your ${SVL(from(ch))} at ${AT}`
        : `Not sent: dry run. No ${SVL(from(ch))} account is connected.`;
    /* the account key of a channel ("network", "email") drawn as the label of the messaging channel */
    const SVL = (/** @type {string} */ k) =>
      k === "email" ? APPSERVICE.emailName : APPSERVICE.networkName; /* after "your" and "No" */
    /* a conversation Send answers for real: from the app's database (srv), on the reader's own account (mine), while the messaging connection
     answers conversations itself and real sending is on (boot.mjs app.messaging.replies and .live) */
    const liveReply = (/** @type {Thread} */ t) =>
      !!(t && t.srv && t.mine && APPSERVICE.replies === true && APPSERVICE.live === true);
    const LIVE_LINE = () =>
      `Send writes from your ${SVL("network")} now. Answering them yourself takes them out of any sequence they are in.`;

    /* ---------------- the conversations (SAMPLE texts, written for the real people of the data) ---------------- */
    /** @type {Thread[] | null} */
    let TH = null;
    /* the recruiter a sample message greets is the signed-in person: first name from O01TEAM.me() (as the Sequences sender); the kit's first member is the fallback */
    const meFirst = (/** @type {App} */ K) => {
      let t = null;
      try {
        t = O01TEAM && typeof O01TEAM.me === "function" ? O01TEAM.me() : null;
      } catch (e) {
        t = null;
      }
      const n = t && t.n ? t.n : K.T.members[0].n;
      return String(n).trim().split(/\s+/)[0];
    };
    function threads(/** @type {App} */ K) {
      if (TH) return TH;
      /* real mode (docs/CRM-MAP.md, "Everything real"): no invented conversation is shown; and with no open need (the first day) there is nothing to write about.
       Both give an empty list: the screen draws its calm empty state and O01INBOX.waiting(K) answers 0. */
      const X0 = data(K);
      if (X0.real) {
        TH = stored(K, X0);
        return TH;
      }
      if (!X0.open) {
        TH = [];
        return TH;
      }
      const X = X0,
        P = K.P,
        B = K.T.members,
        me = meFirst(K),
        col = String(B[1].n).split(" ")[0],
        n0 = X.open,
        cl = n0.client,
        nt = n0.need;
      const ten = X.needs.find((/** @type {Need} */ n) => n.need === "Bid Manager") || X.needs[1];
      const f = (/** @type {number} */ i) => K.first(P[i]),
        co = (/** @type {number} */ i) => String(((P[i].positions || [])[0] || {}).company || "your company").trim();
      /** @param {number} by @param {string} at @param {string} via @param {string} t @param {string} [day] */
      const ours = (by, at, via, t, day) => ({
        by,
        at,
        via,
        t,
        day
      });
      TH = [
        {
          id: "dragos",
          p: 3,
          ch: "rec",
          ans: "Questions",
          need: n0,
          own: 0,
          wait: true,
          unread: true,
          ...(tt => ({ time: tt, age: AGE(tt) }))(O01CLOCK.todayAt(79, 5)),
          reads: ["Yes, with 2 questions", ["Type of contract", "Days on site"]],
          msgs: [
            { day: "28 November" },
            ours(
              0,
              "10:12",
              "Paid messages",
              `Hello ${f(3)}, I am a business manager at our firm. ${cl} is looking for a ${nt} for its infrastructure projects. Your work at ${co(3)} fits the need. Are you open to a short call?`
            ),
            { day: "Today" },
            {
              by: "them",
              at: O01CLOCK.todayAt(79, 5),
              t: `Hi ${me}, thanks for reaching out. The project sounds interesting. Is it a freelance or a fixed role, and how many days on site?`
            }
          ],
          draft: {
            t: `Hi ${f(3)}, thank you. It is a fixed role: you join our firm as a consultant on ${cl}'s infrastructure projects. On site is usually two or three days a week; I confirm the exact days with ${cl}. Could you send me your CV and a phone number? I can call you Thursday at 10:00 or Friday at 14:00.`,
            why: [
              ["Answers both questions", "type of contract, days on site"],
              ["Asks CV, phone, a slot", "what the need still misses"]
            ],
            lang: "In English, like the reply"
          },
          next: ["Answer both questions", "Then ask the CV, a phone number and a slot", "Today"]
        },
        {
          id: "dragos-li",
          p: 3,
          ch: "li",
          ans: "Yes",
          need: ten,
          own: 1,
          wait: true,
          unread: false,
          time: "Thursday",
          age: "2 days",
          msgs: [
            { day: "March 2025" },
            ours(
              1,
              "10:04",
              APPSERVICE.networkHead,
              `Hello ${f(3)}, a client in energy looks for a bid engineer. Would you like to talk?`
            ),
            { by: "them", at: "16:30", t: `Thank you ${col}, not for now. I just started a new project.` },
            { day: "Thursday 26 November" },
            ours(
              1,
              "09:15",
              APPSERVICE.networkHead,
              `Hello ${f(3)}, a bid manager role opened at a client in rail. Is the timing better now?`
            ),
            {
              by: "them",
              at: "18:02",
              t: `Hi ${col}, yes, the timing is better. Tell me more about the role and the client.`
            }
          ],
          next: [`${col} holds this thread`, "The person asked for details", "Today"]
        },
        {
          id: "amelie",
          p: 8,
          ch: "li",
          ans: "Wrote first",
          kind: "first",
          need: null,
          own: 0,
          wait: true,
          unread: true,
          ...(tt => ({ time: tt, age: AGE(tt) }))(O01CLOCK.todayAt(100, 4)),
          msgs: [
            { day: "Today" },
            {
              by: "them",
              at: O01CLOCK.todayAt(100, 4),
              t: `Hello, I saw that your firm works on energy and rail projects. I am looking for a new contract role from January. Could we talk?`
            }
          ],
          draft: {
            t: `Hello ${f(8)}, thank you for writing. We have an open role close to your background. Could you send me your CV? I can call you this week.`,
            why: [
              ["Thanks the person", "first contact from them"],
              ["Asks the CV", "to read it against a need"]
            ]
          },
          next: ["Add to a need", `${APPBRAND.name} proposes one need that fits`, "Today"]
        },
        {
          id: "esra",
          p: 5,
          ch: "li",
          ans: "Yes",
          need: n0,
          own: 0,
          wait: true,
          unread: false,
          ...(tt => ({ time: tt, age: AGE(tt) }))(O01CLOCK.todayAt(128, 3)),
          reads: ["Yes, asks for a call", ["Thursday or Friday morning"]],
          msgs: [
            { day: "28 November" },
            ours(
              0,
              "10:30",
              APPSERVICE.networkHead,
              `Hello ${f(5)}, ${cl} is looking for a ${nt}. Your role at ${co(5)} is close to the need. Open to a short call?`
            ),
            { day: "Today" },
            {
              by: "them",
              at: O01CLOCK.todayAt(128, 3),
              t: `Hello ${me}, happy to talk. Could we have a call this week? Thursday or Friday morning works for me.`
            }
          ],
          draft: {
            t: `Hello ${f(5)}, great. Thursday at 10:00 or Friday at 09:30? Could you also send me your CV and a phone number before the call?`,
            why: [
              ["Proposes two slots", "from your calendar"],
              ["Asks the CV and a phone number", "the need misses both"]
            ]
          },
          next: ["Propose a slot", "Thursday or Friday morning", "Today"]
        },
        {
          id: "esra-ol",
          p: 5,
          ch: "ol",
          ans: "Yes",
          need: ten,
          own: 1,
          wait: false,
          unread: false,
          time: "Monday",
          subject: "Bid manager role",
          msgs: [
            { day: "Monday 30 November" },
            ours(
              1,
              "09:40",
              APPSERVICE.emailHead,
              `Dear ${f(5)}, a client looks for a bid manager. May I send you the role?`
            ),
            { by: "them", at: "12:10", t: "Yes, please send it." },
            ours(1, "12:30", APPSERVICE.emailHead, "Here it is. Tell me what you think.")
          ],
          next: [`${col} holds this thread`, "Answered on Monday", "Done"]
        },
        {
          id: "bernard",
          p: 1,
          ch: "ol",
          ans: "Yes",
          need: n0,
          own: 0,
          wait: true,
          unread: true,
          ...(tt => ({ time: tt, age: AGE(tt) }))(O01CLOCK.todayAt(165, 2)),
          subject: `${nt} for ${cl}`,
          reads: ["Yes, sent the CV", ["Can start in February"]],
          msgs: [
            { day: "27 November" },
            ours(
              0,
              "14:20",
              APPSERVICE.emailHead,
              `Dear ${f(1)}, ${cl} is looking for a ${nt}. Your contract work at ${co(1)} fits the need well. Could you send me your latest CV?`
            ),
            { day: "Today" },
            {
              by: "them",
              at: O01CLOCK.todayAt(165, 2),
              t: `Dear ${me}, thank you for thinking of me. Please find my updated CV attached. I can start in February.`,
              file: ["CV, 2 pages", "184 KB"]
            }
          ],
          draft: {
            t: `Dear ${f(1)}, thank you for the CV. I read it with the ${nt} role in mind and would like to talk this week. Could you share a phone number and a time that suits you on Thursday or Friday?`,
            why: [
              ["Thanks for the CV", "attached to the reply"],
              ["Asks a phone number and a slot", "next step of the need"]
            ]
          },
          next: ["Read the CV, propose a call", "The CV came with the reply", "Today"]
        },
        {
          id: "fahd",
          p: 2,
          ch: "web",
          ans: "Website form",
          kind: "app",
          need: null,
          own: null,
          wait: true,
          unread: false,
          ...(tt => ({ time: tt, age: AGE(tt) }))(O01CLOCK.todayAt(182, 1)),
          msgs: [
            {
              by: "them",
              at: O01CLOCK.todayAt(182, 1),
              t: `Hello, I apply for contract management roles on infrastructure projects. My CV is attached. I am available from March.`,
              file: ["CV, 3 pages", "212 KB"]
            }
          ],
          draft: {
            t: `Hello ${f(2)}, thank you for your application. Your profile is close to a role we fill now. Could we have a short call this week?`,
            why: [
              ["Thanks for the application", "website form"],
              ["Proposes a call", "the profile fits an open need"]
            ]
          },
          next: ["Add to a need", "Nobody took this application yet", "Today"]
        },
        {
          id: "steven",
          p: 9,
          ch: "job",
          ans: `${APPSERVICE.searchHead} job post`,
          kind: "app",
          need: null,
          own: null,
          wait: true,
          unread: false,
          ...(tt => ({ time: tt, age: AGE(tt) }))(O01CLOCK.todayAt(210, 0)),
          post: "Contract manager, Brussels",
          msgs: [
            {
              by: "them",
              at: O01CLOCK.todayAt(210, 0),
              t: `Applied to the post "Contract manager, Brussels" with a profile from ${APPSERVICE.search}.`,
              file: ["CV, 2 pages", "160 KB"],
              sys: true
            }
          ],
          draft: {
            t: `Hello ${f(9)}, thank you for applying. Could you tell me about your experience with contracts on construction or energy projects?`,
            why: [["Asks one question", "the profile is far from the need"]]
          },
          next: ["Add to a need or decline", "The profile fits the need less", "Today"]
        },
        {
          id: "kevin",
          p: 4,
          ch: "li",
          ans: "Yes",
          need: n0,
          own: 0,
          wait: true,
          unread: false,
          time: "Yesterday",
          age: "1 day",
          lang: "Dutch",
          reads: ["Yes, asks for a call", ["Next week", "Written in Dutch"]],
          msgs: [
            { day: "Monday 30 November" },
            ours(
              0,
              "11:05",
              APPSERVICE.networkHead,
              `Hello ${f(4)}, ${cl} is looking for a ${nt} for its infrastructure projects. Would you be open to a short call?`
            ),
            { day: "Yesterday" },
            {
              by: "them",
              at: "17:22",
              t: `Hello ${me}, thanks for your message. I now work as a safety officer, but I have five years of experience in contract management. Can we call next week?`,
              tr: true
            }
          ],
          draft: {
            t: `Dag ${f(4)}, bedankt. Volgende week dinsdag om 10:00 of woensdag om 14:00? Kan je ook je cv sturen?`,
            why: [
              ["Written in Dutch", "like the reply"],
              ["Proposes two slots", "next week"]
            ]
          },
          next: ["Propose a call next week", "In Dutch, like the reply", "Today"]
        },
        {
          id: "ronny",
          p: 6,
          ch: "ol",
          ans: "No",
          need: n0,
          own: 0,
          wait: true,
          unread: false,
          time: "Yesterday",
          age: "1 day",
          subject: `A ${nt} role at ${cl}`,
          reads: ["No, not looking now", ["Keep the door open"]],
          msgs: [
            { day: "Monday 30 November" },
            ours(
              0,
              "09:10",
              APPSERVICE.emailHead,
              `Dear ${f(6)}, ${cl} is looking for a ${nt}. Your contract work at ${co(6)} fits the need. Would you like to hear more?`
            ),
            { day: "Yesterday" },
            {
              by: "them",
              at: "15:48",
              t: `Hello ${me}, thank you, but I am not looking for a change at the moment. Good luck with the search.`
            }
          ],
          draft: {
            t: `Dear ${f(6)}, thank you for your answer. May I come back to you in six months if a role fits you?`,
            why: [["Keeps the door open", "a reminder in six months"]]
          },
          next: ["Note the no for the team", "And set a reminder in six months", "Today"]
        },
        {
          id: "reginald",
          p: 0,
          ch: "ol",
          ans: "Yes",
          need: n0,
          own: 0,
          wait: false,
          unread: false,
          time: "Monday",
          subject: "Interview, Thursday 14:00",
          msgs: [
            { day: "Monday 30 November" },
            ours(
              0,
              "16:02",
              APPSERVICE.emailHead,
              `Dear ${f(0)}, thank you for the call. I booked the interview on Thursday at 14:00, at our Brussels office.`
            ),
            { by: "them", at: "16:40", t: "Perfect, see you Thursday at 14:00." }
          ],
          next: ["Prepare the interview", "Thursday 14:00", "Thursday"]
        },
        {
          id: "rietje",
          p: 7,
          ch: "li",
          ans: "Yes",
          need: ten,
          own: 1,
          wait: false,
          unread: false,
          time: "Tuesday",
          msgs: [
            { day: "Tuesday 1 December" },
            ours(1, "11:20", APPSERVICE.networkHead, `Hello ${f(7)}, a client looks for a bid manager. Open to talk?`),
            { by: "them", at: "13:05", t: "Yes, happy to. Send me the details by mail." },
            ours(1, "13:30", APPSERVICE.networkHead, "Great, I will send the details by mail.")
          ],
          next: [`${col} follows this person`, "Answered on Tuesday", "Done"]
        }
      ];
      return TH;
    }
    /* real mode: the conversations of the saved x.inbox, one thread per entry whose person is on the page. The person is the one
     whose id the entry stored (`who`, as whoOf below); an entry with no `who` shows nobody (its place in K.P, `person`, is never read). An entry of a thread started on the
     page (an entry of `made` with the same id) is left to the made list (doc below): it shows only under the person whose id the made
     entry stored, and its `person` is never read. Each message keeps its writer
     (`by`: "them", or a place in K.T.members), its day and its time (an ISO time, or "HH:MM" with the day written as "8 December").
     The channel is the stored one ("msg" the messaging channel, "mail" e-mail, or a key of CH). Nothing invented is added. */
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
    const msOf = (/** @type {{ at?: string, day?: string }} */ m) => {
      const a = String(m.at || "");
      if (/^\d{4}-\d\d-\d\dT/.test(a)) return Date.parse(a);
      const y = new Date().getFullYear(),
        t = Date.parse(`${m.day || ""} ${y} ${a}`);
      return t > Date.now() ? Date.parse(`${m.day || ""} ${y - 1} ${a}`) : t;
    };
    /** @param {number} ms @param {string} [d] */
    const dayLabel = (ms, d) => {
      if (!Number.isFinite(ms)) return d || "";
      const x = new Date(ms),
        n = new Date(),
        k = Math.round(
          (new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() -
            new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()) /
            864e5
        );
      return k === 0 ? "Today" : k === 1 ? "Yesterday" : `${x.getDate()} ${MON[x.getMonth()]}`;
    };
    /** @param {number} ms @param {string} [a] */
    const hhmm = (ms, a) => (Number.isFinite(ms) ? new Date(ms).toTimeString().slice(0, 5) : String(a || ""));
    const ageOf = (/** @type {number} */ ms) => {
      if (!Number.isFinite(ms)) return "";
      const m = Math.max(0, Math.round((Date.now() - ms) / 6e4));
      return m < 60
        ? m + " min"
        : m < 1440
          ? Math.floor(m / 60) + " h"
          : Math.floor(m / 1440) + (m < 2880 ? " day" : " days");
    };
    const chKey = (/** @type {string} */ c) => (CH[c] ? c : c === "mail" ? "ol" : "li");
    /* the signed-in member's conversations in the app's database (GET /api/screens/inbox), not samples: asked once a page; when they come
     the threads are made again and an open Inbox is drawn again. A read that fails leaves the saved conversations as they are. */
    const /** @type {{ items: ServerThread[], asked: boolean }} */ SRV = { items: [], asked: false },
      /** @type {{ [product: string]: string }} */
      SRV_CH = {
        linkedin: "li",
        "linkedin recruiter": "rec",
        outlook: "ol"
      }; /* the account's product, as the server names it, in lower case */
    const server = () => {
      if (SRV.asked || typeof fetch !== "function") return SRV.items;
      SRV.asked = true;
      fetch("/api/screens/inbox")
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          const it = (j && j.data && Array.isArray(j.data.items) ? j.data.items : []).filter(
            (/** @type {ServerThread} */ x) => x && x.kind === "thread" && !x.sample && x.person && x.threadId
          );
          if (!it.length) return;
          /* a conversation on one of the reader's own accounts (data.accounts: the reader's connections): only these can be answered from here */
          const own = new Set(
            (Array.isArray(j.data.accounts) ? j.data.accounts : []).map(
              (/** @type {{ connectionId?: string } | null} */ a) => a && a.connectionId
            )
          );
          it.forEach((/** @type {ServerThread} */ x) => {
            x.mine = own.has(x.connectionId);
          });
          SRV.items = it;
          TH = null;
          DD = null;
          if (document.body && document.body.dataset.cur === "o01-inbox" && APP && APP.redraw) APP.redraw();
        })
        .catch(e => console.info("[app inbox] the conversations of the app: " + ((e && e.message) || e)));
      return SRV.items;
    };
    function stored(/** @type {App} */ K, /** @type {Needs} */ X) {
      /** @type {InboxDoc} */
      const D = AppStore.get("x.inbox", () => ({ c: {} }), 1),
        E = D && D.c && typeof D.c === "object" ? D.c : {};
      const ids = new Map();
      K.P.forEach((p, i) => {
        const w = whoOf(p);
        if (w != null && !ids.has(w)) ids.set(w, i);
      });
      const /** @type {Thread[]} */ out = [],
        M = new Map(
          (D && Array.isArray(D.made) ? D.made : [])
            .filter((/** @type {MadeThread} */ m) => m && m.id != null)
            .map((/** @type {MadeThread} */ m) => [m.id, m])
        );
      Object.keys(E).forEach(id => {
        const e = E[id];
        if (!e || typeof e !== "object") return;
        /* a thread started on the page is drawn by the made list (doc, madeAt), under the person whose id it stored; never here by its place */
        if (M.has(id)) return;
        /* only the person whose id the entry stored; a place alone (`person` with no `who`) names nobody */
        const p = e.who != null ? ids.get(e.who) : undefined;
        if (p == null) return;
        const /** @type {InboxMsg[]} */ ms = [],
          all = (Array.isArray(e.msgs) ? e.msgs : [])
            .filter((/** @type {StoredMsg} */ m) => m && typeof m.t === "string")
            .map((/** @type {StoredMsg} */ m) => ({ m, w: msOf(m) }));
        /** @type {string | null} */
        let last = null;
        all.forEach((/** @type {{ m: StoredMsg, w: number }} */ { m, w }, /** @type {number} */ i) => {
          const d = dayLabel(w, m.day);
          if (d && d !== last) {
            ms.push({ day: d });
            last = d;
          }
          ms.push({
            by: m.by === "them" ? "them" : typeof m.by === "number" && Number.isInteger(m.by) ? m.by : 0,
            at: hhmm(w, m.at),
            t: m.t,
            ...(i === 0 && e.application && e.application.file ? { file: e.application.file } : {})
          });
        });
        const lt = all.slice(-1)[0],
          th = all.filter((/** @type {{ m: StoredMsg, w: number }} */ x) => x.m.by === "them").slice(-1)[0],
          since = th ? th.w : NaN,
          n = e.need != null ? X.needs[e.need] || null : null;
        const app = e.application && typeof e.application === "object" ? e.application : null,
          ch = chKey(e.ch ?? ""),
          wait = e.status === "waiting";
        out.push({
          id,
          p,
          ch,
          real: true,
          ans: app ? String(app.via || "Application") : th ? "Reply" : "Sent",
          ...(app ? { kind: "app" } : {}),
          need: n,
          own: typeof e.own === "number" && Number.isInteger(e.own) ? e.own : null,
          wait,
          unread: !!e.unread,
          time: lt ? (dayLabel(lt.w, lt.m.day) === "Today" ? hhmm(lt.w, lt.m.at) : dayLabel(lt.w, lt.m.day)) : "",
          age: wait ? ageOf(since) : "",
          since,
          msgs: ms,
          why: [
            ["Answers the last reply", th ? "the last message of the person" : "the thread so far"],
            [n ? "Names the next step of the need" : "Asks for the CV", n ? n.need : "to read it against a need"]
          ],
          next: wait
            ? [
                app ? "Add to a need" : "Answer the reply",
                app ? "Nobody took this application yet" : "The person waits on an answer",
                "Today"
              ]
            : ["Nothing to answer", "Answered", "Done"]
        });
      });
      /* the conversations of the app's database (server below): a reply the messaging connection brought in lands there. Each one
       x.inbox does not draw already shows under its person on the page, by the person's own id, with its last message */
      const drawn = new Set(out.map(t => t.id));
      server().forEach(it => {
        if (drawn.has(it.threadId)) return;
        const p = K.P.findIndex(x => x && x.id != null && String(x.id) === String(it.person.id));
        if (p < 0) return;
        const lm = it.lastMessage,
          w = lm ? Date.parse(lm.at) : NaN,
          them = !!lm && lm.direction === "in",
          sent = Array.isArray(it.sent) ? it.sent : [],
          wait = !!it.waiting && !sent.length;
        /* the messages sent from here since the read (sendLive): drawn at once, as the next read draws them */
        const more = sent.map((/** @type {{ at: string, text: string }} */ x) => ({
          by: 0,
          at: hhmm(Date.parse(x.at)),
          t: x.text
        }));
        out.push({
          id: it.threadId,
          p,
          ch: SRV_CH[String(it.product || "").toLowerCase()] || "li",
          real: true,
          srv: true,
          mine: !!it.mine,
          ans: them && !sent.length ? "Reply" : "Sent",
          need: null,
          own: it.ownedByMe ? ME : null,
          wait,
          unread: wait,
          time: lm ? (dayLabel(w) === "Today" ? hhmm(w) : dayLabel(w)) : "",
          age: wait ? ageOf(w) : "",
          since: them ? w : NaN,
          msgs: lm
            ? [
                { day: dayLabel(w) },
                { by: them ? "them" : 0, at: hhmm(w), t: lm.text },
                ...(more.length && dayLabel(w) !== "Today" ? [{ day: "Today" }] : []),
                ...more
              ]
            : more.length
              ? [{ day: "Today" }, ...more]
              : [],
          why: [
            ["Answers the last reply", them ? "the last message of the person" : "the thread so far"],
            ["Asks for the CV", "to read it against a need"]
          ],
          next: wait
            ? ["Answer the reply", "The person waits on an answer", "Today"]
            : ["Nothing to answer", "Answered", "Done"]
        });
      });
      /* the waiting threads first, the longest wait first; then the others, the latest first */
      const key = (/** @type {Thread} */ t) =>
        t.wait ? (typeof t.since === "number" && Number.isFinite(t.since) ? t.since : Infinity) : Infinity;
      return out.sort((a, b) => (a.wait === b.wait ? 0 : a.wait ? -1 : 1) || (a.wait ? key(a) - key(b) : 0));
    }

    /* ---------------- state of the screen ---------------- */
    /* the saved document "x.inbox": one entry per conversation, by id. It holds what a person does to a conversation:
     read or unread, the owner (a place in K.T.members), the status (waiting, done, declined), a snooze, the archive mark,
     the need (a place in X.needs), the person (a place in K.D.people) and the dry-run replies. Plain JSON, no copy of a need or a person. */
    /** @type {InboxDoc | null} */
    let DD = null;
    /* A thread a person starts (`made`) stores WHO it is with:
     `who`, the person's own id as the page holds it ("bo:<CRM id>" for a person read from the firm's database, p.bo.id; else "id:<p.id>":
     the sample's own id "sample-N", a People Data Labs person's "pdl-..."), and `mode`, the mode it was started in. `p` stays as a hint only.
     At a load a made thread shows ONLY under the person whose id it stored, at the place that person stands now. An entry with no `who` (stored
     before this change) shows in sample mode by its place, as before (the sample's list never changes), and never in real mode; an entry of the
     other mode never shows. Nothing is written or removed at a load: an entry that does not show stays in the document as it is. */
    const modeNow = (/** @type {App} */ K) => (data(K).real ? "real" : "sample");
    const whoOf = (/** @type {Person} */ p) =>
      !p
        ? null
        : p.bo && p.bo.id != null && p.bo.id !== ""
          ? "bo:" + p.bo.id
          : p.id != null && p.id !== ""
            ? "id:" + p.id
            : null;
    const madeAt = (
      /** @type {App} */ K,
      /** @type {MadeThread | null | undefined} */ m,
      /** @type {Map<string, number>} */ ids
    ) => {
      const md = modeNow(K);
      if (!m || (m.mode != null && m.mode !== md)) return -1;
      if (m.who == null) return md === "sample" && m.mode == null && typeof m.p === "number" && K.P[m.p] ? m.p : -1;
      const at = ids.get(m.who);
      return at == null ? -1 : at;
    };
    const doc = (/** @type {App} */ K) => {
      if (DD) return DD;
      const T = threads(K);
      DD = AppStore.get(
        "x.inbox",
        () => ({
          c: Object.fromEntries(
            T.map((/** @type {Thread} */ t) => [
              t.id,
              {
                unread: !!t.unread,
                own: t.own,
                status: t.wait ? "waiting" : "answered",
                snooze: null,
                archived: false,
                need: t.need ? t.need.i : null,
                added: false,
                person: K.idx(K.P[t.p]),
                replies: []
              }
            ])
          )
        }),
        1
      );
      const M = Array.isArray(DD.made) ? DD.made : [];
      if (M.length) {
        const ids = new Map();
        K.P.forEach((p, i) => {
          const w = whoOf(p);
          if (w != null && !ids.has(w)) ids.set(w, i);
        });
        M.forEach((/** @type {MadeThread} */ m) => {
          const p = madeAt(K, m, ids);
          if (p < 0 || T.some((/** @type {Thread} */ t) => t.id === m.id)) return;
          const at = T.map((/** @type {Thread} */ t) => t.p).lastIndexOf(p);
          T.splice(at + 1, 0, made(K, m, p));
        });
      }
      return DD;
    };
    const C = (/** @type {Thread} */ t) => {
      if (!DD) throw new Error("the Inbox document is read before a thread is");
      return (
        DD.c[t.id] ||
        (DD.c[t.id] = {
          unread: !!t.unread,
          own: t.own,
          status: t.wait ? "waiting" : "answered",
          snooze: null,
          archived: false,
          need: t.need ? t.need.i : null,
          added: false,
          person: null,
          replies: []
        })
      );
    };
    /* a change of the Inbox is written at once, not at the store's next round: it is kept across a reload that comes right after */
    /* the open conversation of this tab, kept for a reload */
    const PHONE = () => !!(typeof matchMedia === "function" && matchMedia("(max-width:760px)").matches);
    const MN = () =>
      PHONE()
        ? " o01menu"
        : ""; /* a menu of the screen opens as a sheet from the bottom on a phone (shell.js lifts .o01menu) */
    /* the back link of the phone's breadcrumb closes the conversation before the kit draws the screen again */
    document.addEventListener(
      "click",
      e => {
        if (e.target instanceof Element && e.target.closest("[data-ib-back]"))
          Object.assign(Q, {
            sel: null,
            prof: false,
            beside: null,
            draft: false,
            ai: null,
            menu: null,
            hmenu: false,
            more: false
          });
      },
      true
    );
    /* the window crosses 760 px: the breadcrumb and the menus are drawn again for that width */
    if (typeof matchMedia === "function")
      matchMedia("(max-width:760px)").addEventListener("change", () => {
        if (document.body.dataset.cur === "o01-inbox" && APP && APP.redraw) APP.redraw();
      });
    const SEL = {
      get: () => {
        try {
          return sessionStorage.getItem("app.inbox.sel") || "";
        } catch (e) {
          return "";
        }
      },
      put: (/** @type {string | null} */ v) => {
        try {
          sessionStorage.setItem("app.inbox.sel", v || "");
        } catch (e) {
          /* no session storage: a reload opens the list alone */
        }
      }
    };
    /* the change is in the store's waiting set at once, so a page that goes away a moment later still sends it (store.js, pagehide);
     the store writes one key after the other, each with the version the write before made */
    const keep = () => AppStore.save("x.inbox");
    /* a dry-run reply and a done mark are written at once, not after the store's short wait: a reload right after keeps them */
    const keepNow = () => {
      keep();
      const S = AppStore;
      if (typeof S.flush === "function")
        S.flush().catch(e => console.info("[app inbox] save: " + ((e && e.message) || e)));
    };
    const archN = () => (TH || []).filter((/** @type {Thread} */ t) => DD && C(t).archived).length;
    /* ONE count of the people who wait for an answer, for every screen (Home, Dashboard, Inbox): conversations of the saved x.inbox
     with status "waiting", not snoozed, not archived. Read it with O01INBOX.waiting(K) (list: .waitingIds(K)). */
    const waitIds = (/** @type {App} */ K) => {
      data(K);
      threads(K);
      doc(K);
      return (TH || [])
        .filter((/** @type {Thread} */ t) => {
          const c = C(t);
          return c.status === "waiting" && !c.snooze && !c.archived;
        })
        .map((/** @type {Thread} */ t) => t.id);
    };
    O01INBOX = {
      waiting: (/** @type {App} */ K) => waitIds(K).length,
      waitingIds: (/** @type {App} */ K) => waitIds(K)
    };
    const lastR = (/** @type {Thread} */ t) => (C(t).replies || []).slice(-1)[0];
    const ME = 0; /* the reader's place in K.T.members */
    /** @type {InboxState} */
    const Q = {
      last: "",
      py: null,
      ph: 0,
      sel: null,
      turn: "all",
      who: null,
      open: new Set(),
      menu: null,
      beside: null,
      nt: null,
      list: false,
      fx: null,
      ch: "all",
      need: null,
      q: "",
      draft: false,
      text: {},
      done: new Set(),
      sheet: false,
      pick: null,
      fmenu: false,
      hmenu: false,
      more: false,
      prof: false,
      crit: true,
      sec: { thr: true, det: true, next: true, hist: true },
      lt: 0,
      st: null,
      keep: false,
      ai: null,
      auto: false,
      slide: false
    };
    const again = (/** @type {App} */ K) => {
      const r = document.querySelector("#view .o01ib-lw"),
        s = document.querySelector("#view .o01ib-st");
      Q.lt = r ? r.scrollTop : 0;
      Q.st = s ? s.scrollTop : null;
      Q.keep = true;
      K.redraw();
    };
    const tOf = (/** @type {string | null} */ id) => (TH || []).find((/** @type {Thread} */ t) => t.id === id);
    const needOf = (/** @type {Thread} */ t) => {
      const nd = C(t).need;
      return nd != null ? XX.needs[nd] || null : null;
    };
    /* open-rule (data.js X.needClosed): the pill of a closed need, as the Needs page writes it (HISTORY: a thread of a closed need keeps it) */
    const cPill = (/** @type {App} */ K, /** @type {Need | null} */ n) => {
      const c = n && XX.needClosed(n);
      return c
        ? `<span class="pill t-${c.tone === "ink" ? "ink" : "mute"}" data-ib-closed>${K.esc(c.text)}</span>`
        : "";
    };
    /* the needs a person is in, read from the People screen's own list, so the Inbox and People never disagree (judge, fault 2) */
    const pneeds = (/** @type {App} */ K, /** @type {Person} */ p) => {
      try {
        return O01PEOPLE && typeof O01PEOPLE.ms === "function" ? O01PEOPLE.ms(K, p).filter(m => XX.needs[m.n]) : [];
      } catch (e) {
        console.info("[app inbox] needs of the person not read: " + e);
        return [];
      }
    };
    const waits = (/** @type {Thread} */ t) =>
      C(t).status === "waiting" &&
      !C(t).snooze &&
      !Q.done.has(t.id); /* a dry run sends nothing: the person still waits */
    const chOk = (/** @type {Thread} */ t) => Q.ch === "all" || CH[t.ch][2] === Q.ch;
    const ndOk = (/** @type {Thread} */ t) => Q.need == null || needOf(t)?.i === Q.need;
    const isNew = (/** @type {Thread} */ t) => !!t.kind && !needOf(t);
    /* the four groups of the list; a conversation is in exactly one */
    const GRP = [
      ["me", "Waiting on you"],
      ["new", "New people"],
      ["team", "Waiting on the team"],
      ["ans", "Answered"]
    ];
    const grpOf = (/** @type {Thread} */ t) => (!waits(t) ? "ans" : isNew(t) ? "new" : C(t).own === ME ? "me" : "team");
    const inTab = (/** @type {Thread} */ t, /** @type {string} */ tab) => tab === "all" || grpOf(t) === tab;
    /* inbox-made r2: a colleague is a PLACE in K.T.members (c.own, the writer of a message); the page holds no stable id for a member (sample: { n, i };
     real: only the signed-in person, data.js:36-37 and :516). In real mode a stored place that is not the reader names nobody: "A colleague". */
    const bN = (/** @type {App} */ K, /** @type {number | "them" | null | undefined} */ i) =>
      i === ME
        ? K.T.members[ME].n
        : data(K).real || typeof i !== "number" || !K.T.members[i]
          ? "A colleague"
          : K.T.members[i].n;
    const bFirst = (/** @type {App} */ K, /** @type {number | "them" | null | undefined} */ i) => {
      const v = bN(K, i);
      return v === "A colleague" ? v : String(v).trim().split(/\s+/)[0];
    };
    const meName = (/** @type {App} */ K) => {
      let t = null;
      try {
        t = O01TEAM && typeof O01TEAM.me === "function" ? O01TEAM.me() : null;
      } catch (e) {
        t = null;
      }
      return t && t.n ? t.n : K.T.members[ME].n;
    };
    const ini = (/** @type {unknown} */ n) =>
      String(n)
        .trim()
        .split(/\s+/)
        .map(x => x[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
    /* the last line of a conversation and who wrote it ("" = the person) */
    const lastLine = (/** @type {App} */ K, /** @type {Thread} */ t) => {
      const r = lastR(t);
      if (r) return ["You", r.t];
      const m = t.msgs.filter(x => x.t).slice(-1)[0];
      return m ? [m.by === "them" ? "" : m.by === ME ? "You" : bFirst(K, m.by ?? ME), m.t] : ["", ""];
    };
    /* 6 Dec (client page): what another screen may read of every conversation, the closed ones included: the person's name, the need (a place in
     X.needs), the channel, the time, the last line and who wrote it ("" = the person), and the marks. Read fresh at each call; nothing is copied. */
    O01INBOX.threads = (/** @type {App} */ K) => {
      data(K);
      threads(K);
      doc(K);
      return (TH || []).map((/** @type {Thread} */ t) => {
        const c = C(t),
          l = lastLine(K, t),
          p = K.P[t.p];
        return {
          id: t.id,
          name: p ? p.short || p.name : "Someone",
          need: needOf(t) ? (c.need ?? null) : null,
          channel: CH[t.ch][0],
          channelKey: CH[t.ch][2],
          time: t.time || "",
          last: l[1] || "",
          lastBy: l[0] || "",
          wait: c.status === "waiting" && !c.snooze,
          mine: c.own === ME,
          unread: !!c.unread,
          closed: !!c.archived
        };
      });
    };
    const avc = (/** @type {App} */ K, /** @type {Thread} */ t, /** @type {number} */ s) =>
      `<span class="o01ib-avw">${K.av(K.P[t.p], s)}<i class="o01ib-chb c-${CH[t.ch][2]}" data-tip="${CH[t.ch][0]}">${K.ic(CH[t.ch][1])}</i></span>`;
    const SMP = `<em class="o01ib-sl" data-tip="Comes from a connected account; none is connected, so this is drawn">sample</em>`;
    /* the accounts the Connections screen shows as connected (O01CONN). Only the network and the e-mail accounts bring messages here.
     An account is named only when its `live` is true (a real connection the servers confirmed); a sample state never counts.
     O01CONN.refresh() asks the servers once (never with nostore=1); an "o01conn" event fires after each answer, then the Inbox draws again. */
    let askedConn = false;
    const askConn = (/** @type {App} */ K) => {
      if (askedConn || !O01CONN || typeof O01CONN.refresh !== "function") return;
      askedConn = true;
      window.addEventListener("o01conn", () => {
        const em = document.querySelector(
          '#view [data-e29-empty="inbox"] .e29-acts'
        ); /* empty-states r1: only its buttons follow the accounts; the card keeps its entry motion */
        if (em && !(TH || []).length) {
          const h = noneReal(K).match(/<div class="e29-acts">([\s\S]*?)<\/div><\/div><\/div><\/section>/);
          if (h && em.innerHTML !== h[1]) {
            em.innerHTML = h[1];
            K.icons();
          }
          const s = document.querySelector(".o01ib-sy");
          if (s) s.innerHTML = syncLine();
          return;
        }
        if (document.querySelector(".scr.v-o01-inbox")) again(K);
        else {
          const s = document.querySelector(".o01ib-sy");
          if (s) s.innerHTML = syncLine() + (data(K).real ? "" : SMP);
        }
      });
      O01CONN.refresh().catch(e => console.info("[app inbox] connections not read: " + e));
    };
    const linked = () => {
      const A = O01CONN && typeof O01CONN.accounts === "function" ? O01CONN.accounts() : [];
      const on = (/** @type {string} */ k) => A.some(a => a.kind === k && a.live === true);
      return [on("linkedin") ? "network" : null, on("outlook") ? "email" : null].filter(k => k !== null);
    };
    /* an account key drawn as a head word: the messaging connector's label of the channel */
    const KEYHEAD = (/** @type {string} */ k) => (k === "email" ? APPSERVICE.emailHead : APPSERVICE.networkHead);
    const syncLine = () => {
      const n = linked();
      return n.length ? `<i class="live"></i>${n.map(KEYHEAD).join(" and ")} connected` : `No account connected`;
    };

    /* ---------------- the list (left): people, each unfolding into threads; one filter per question ---------------- */
    /* A thread = one person, one need, one channel, one colleague who holds it. */
    const TURN = [
      ["all", "All threads"],
      ["me", "My turn"],
      ["col", "A colleague's turn"],
      ["cand", "The candidate's turn"]
    ];
    const turnOf = (/** @type {Thread} */ t) =>
      !waits(t) ? "cand" : C(t).own == null || C(t).own === ME ? "me" : "col";
    const inTurn = (/** @type {Thread} */ t) => Q.turn === "all" || Q.turn === "arch" || turnOf(t) === Q.turn;
    const whoOk = (/** @type {Thread} */ t) =>
      Q.who == null || (Q.who === "none" ? C(t).own == null : C(t).own === Q.who);
    const RANK = { me: 0, col: 1, cand: 2 };
    const turnPill = (/** @type {App} */ K, /** @type {Thread} */ t) => {
      const g = turnOf(t),
        c = C(t);
      return g === "me"
        ? `<span class="o01ib-tp me">${c.own == null ? "Nobody yet" : "Your turn"}${t.age ? ` · ${K.esc(t.age)}` : ""}</span>`
        : g === "col"
          ? `<span class="o01ib-tp">${K.esc(bFirst(K, c.own))}'s turn</span>`
          : `<span class="o01ib-tp z">${t.fresh && !(c.replies || []).length ? "New" : c.status === "done" ? "Done" : "Their turn"}</span>`;
    };
    const face = (/** @type {App} */ K, /** @type {number | null | undefined} */ i) => {
      const l = i == null ? "Nobody took it yet" : i === ME ? "Held by you" : "Held by " + K.esc(bN(K, i));
      return `<span class="o01ib-wa ${i == null ? "w-no" : i === ME ? "w-me" : "w-col"}" data-tip="${l}" role="img" aria-label="${l}">${i == null ? "?" : K.esc(ini(i === ME ? meName(K) : bN(K, i)))}</span>`;
    };
    /* the three things every thread names: its channel, its need, who of the team holds it */
    const facts = (/** @type {App} */ K, /** @type {Thread} */ t) => {
      const n = needOf(t);
      return `<span class="o01ib-fs"><i class="o01ib-chb c-${CH[t.ch][2]}" data-tip="${CH[t.ch][0]}" role="img" aria-label="${CH[t.ch][0]}">${K.ic(CH[t.ch][1])}</i><span class="nd ${n ? "" : "no"}" data-tip="${n ? K.esc(n.need + ", " + n.client) : "Not in a need yet"}">${n ? K.esc(n.need) : "No need yet"}</span>${cPill(K, n)}${face(K, C(t).own)}</span>`;
    };
    const people = (/** @type {Thread[]} */ rows) => {
      const m = new Map();
      rows.forEach((/** @type {Thread} */ t) => {
        if (!m.has(t.p)) m.set(t.p, []);
        m.get(t.p).push(t);
      });
      return [...m]
        .map(([p, ts]) => ({ p, ts, rank: Math.min(...ts.map((/** @type {Thread} */ t) => RANK[turnOf(t)])) }))
        .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
    };
    const threadsOf = (/** @type {number} */ p) =>
      (TH || []).filter((/** @type {Thread} */ t) => t.p === p && !C(t).archived);
    const mOpt = (
      /** @type {boolean} */ on,
      /** @type {string} */ attr,
      /** @type {string} */ lead,
      /** @type {string} */ a,
      /** @type {string} */ b,
      /** @type {string | number} */ c
    ) =>
      `<button class="${on ? "on" : ""}" ${attr} role="menuitemradio" aria-checked="${on}">${lead}<span class="t"><b>${a}</b>${b ? `<small>${b}</small>` : ""}</span><em class="num ${c ? "" : "z"}">${c}</em></button>`;
    function listHead(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Thread[]} */ T) {
      const cnt = (/** @type {(t: Thread) => boolean} */ f) => T.filter(f).length,
        tile = (/** @type {string} */ i) => `<span class="tile xs t-soft">${K.ic(i)}</span>`,
        nd = Q.need != null ? X.needs[Q.need] : null;
      const fb = (
        /** @type {string} */ key,
        /** @type {string | undefined} */ label,
        /** @type {boolean} */ on,
        /** @type {string} */ body
      ) =>
        `<span class="o01ib-mw"><button class="o01ib-fbt ${on ? "on" : ""}" data-s-menu="${key}" aria-haspopup="menu" aria-expanded="${Q.menu === key}"><span>${label}</span>${K.ic("chevron-down")}</button>${Q.menu === key ? `<div class="o01ib-mn${MN()} o01ib-fm" role="menu">${body}</div>` : ""}</span>`;
      return `<header class="o01ib-lh"><label class="o01in o01ib-q">${K.ic("search")}<input data-s-find data-surface-filter placeholder="Find a person" aria-label="Find a person" value="${K.esc(Q.q)}"></label>
      <div class="o01ib-fb" role="group" aria-label="Filters">
        ${fb(
          "turn",
          Q.turn === "arch" ? "Archived" : Q.turn === "all" ? "Turn" : TURN.find(x => x[0] === Q.turn)?.[1],
          Q.turn !== "all",
          TURN.map(([id, l]) =>
            mOpt(
              Q.turn === id,
              `data-s-turn="${id}"`,
              tile(id === "me" ? "user" : id === "col" ? "users" : id === "cand" ? "hourglass" : "layers"),
              l,
              "",
              cnt((/** @type {Thread} */ t) => id === "all" || turnOf(t) === id)
            )
          ).join("") +
            (archN() ? mOpt(Q.turn === "arch", `data-s-turn="arch"`, tile("archive"), "Archived", "", archN()) : "")
        )}
        ${fb(
          "need",
          nd ? K.esc(nd.need) : "Need",
          !!nd,
          mOpt(Q.need == null, `data-s-need=""`, tile("layers"), "All needs", "", T.length) +
            X.openNeeds()
              .map(o => o.n)
              .concat(
                X.needs.filter(
                  (x, j) =>
                    !X.needOpen(x) && !X.isHidden(X.needs, j) && T.some((/** @type {Thread} */ t) => needOf(t) === x)
                )
              )
              .map(x =>
                mOpt(
                  Q.need === x.i,
                  `data-s-need="${x.i}"`,
                  LG(K, x, "xs"),
                  K.esc(x.need),
                  K.esc(X.needClosed(x)?.text ?? x.client),
                  cnt((/** @type {Thread} */ t) => needOf(t)?.i === x.i)
                )
              )
              .join("")
        )}
        ${fb(
          "ch",
          Q.ch === "all" ? "Channel" : CHF.find(x => x[0] === Q.ch)?.[1],
          Q.ch !== "all",
          CHF.map(([id, l, i]) =>
            mOpt(
              Q.ch === id,
              `data-s-ch="${id}"`,
              tile(i),
              id === "all" ? "All channels" : l,
              "",
              cnt((/** @type {Thread} */ t) => id === "all" || CH[t.ch][2] === id)
            )
          ).join("")
        )}
        ${fb(
          "who",
          Q.who == null ? "Contact" : Q.who === "none" ? "Nobody yet" : Q.who === ME ? "Me" : K.esc(bN(K, Q.who)),
          Q.who != null,
          mOpt(Q.who == null, `data-s-who=""`, tile("users"), "Anyone", "", T.length) +
            K.T.members
              .map(/** @returns {[Member, number]} */ (b, i) => [b, i])
              .filter(x => T.some((/** @type {Thread} */ t) => C(t).own === x[1]))
              .map(([b, i]) =>
                mOpt(
                  Q.who === i,
                  `data-s-who="${i}"`,
                  face(K, i),
                  i === ME ? "Me" : K.esc(b.n),
                  "",
                  cnt((/** @type {Thread} */ t) => C(t).own === i)
                )
              )
              .join("") +
            (T.some((/** @type {Thread} */ t) => C(t).own == null)
              ? mOpt(
                  Q.who === "none",
                  `data-s-who="none"`,
                  tile("circle-help"),
                  "Nobody yet",
                  "",
                  cnt((/** @type {Thread} */ t) => C(t).own == null)
                )
              : "")
        )}
      </div>${Q.turn !== "all" || Q.need != null || Q.ch !== "all" || Q.who != null ? `<button class="o01ib-clr" data-s-clear>${K.ic("x")}Clear filters</button>` : ""}</header>`;
    }
    const qOf = (/** @type {App} */ K, /** @type {Thread} */ t) => {
      const p = K.P[t.p],
        n = needOf(t);
      return [p.name, p.current, n ? n.need + " " + n.client : "", lastLine(K, t)[1], CH[t.ch][0]]
        .join(" ")
        .toLowerCase();
    };
    /* one thread = one line; `sub` = indented under its person */
    function tline(/** @type {App} */ K, /** @type {Thread} */ t, /** @type {boolean} */ sub) {
      const p = K.P[t.p],
        c = C(t),
        on = Q.sel === t.id,
        [w, l] = lastLine(K, t),
        tm = `<span class="o01ib-tm num">${c.snooze ? "Snoozed" : K.esc(t.time)}</span>`;
      return `<button class="o01ib-r ${sub ? "sub" : ""} ${c.unread ? "un" : ""} ${on ? "on" : ""} ${Q.beside === t.id ? "bs" : ""}" data-s-th="${t.id}" data-q="${K.esc(qOf(K, t))}" ${on ? `aria-current="true"` : ""}>${sub ? "" : K.av(p, 32)}
      <span class="o01ib-nb">${sub ? "" : `<span class="l1"><b>${K.esc(p.short)}</b>${tm}</span>`}
        <span class="l1 fx">${facts(K, t)}${sub ? tm : ""}</span>
        <span class="l2 tx">${turnPill(K, t)}<span class="sn">${w ? `<em>${K.esc(w)}:</em> ` : ""}${K.esc(l)}</span></span></span>${c.unread ? `<i class="o01ib-dot" role="img" aria-label="Unread"></i>` : ""}</button>`;
    }
    function pgroup(/** @type {App} */ K, /** @type {PersonGroup} */ g) {
      if (g.ts.length === 1) return tline(K, g.ts[0], false);
      const p = K.P[g.p],
        open = Q.open.has(g.p),
        top = g.ts
          .slice()
          .sort((/** @type {Thread} */ a, /** @type {Thread} */ b) => RANK[turnOf(a)] - RANK[turnOf(b)])[0],
        un = g.ts.some((/** @type {Thread} */ t) => C(t).unread);
      return `<div class="o01ib-pg ${open ? "open" : ""}" data-pg="${g.p}"><button class="o01ib-r pl ${un ? "un" : ""}" data-s-fold="${g.p}" aria-expanded="${open}" data-q="${K.esc(g.ts.map((/** @type {Thread} */ t) => qOf(K, t)).join(" "))}">${K.av(p, 32)}
        <span class="o01ib-nb"><span class="l1"><b>${K.esc(p.short)}</b><span class="o01ib-tm num">${K.esc(top.time)}</span></span>
          <span class="l2 tx"><span class="o01ib-n3">${g.ts.length} threads</span>${turnPill(K, top)}</span></span><i class="o01ib-cv2">${K.ic("chevron-right")}</i>${un && !open ? `<i class="o01ib-dot" role="img" aria-label="Unread"></i>` : ""}</button>
      ${open ? `<div class="o01ib-sub">${g.ts.map((/** @type {Thread} */ t) => tline(K, t, true)).join("")}<button class="o01ib-nt" data-s-nt="${g.p}">${K.ic("plus")}<span>New thread with ${K.esc(K.first(p))}</span></button></div>` : ""}</div>`;
    }
    function list(
      /** @type {App} */ K,
      /** @type {Needs} */ X,
      /** @type {Thread[]} */ T,
      /** @type {Thread[]} */ rows
    ) {
      const hid =
        Q.sel && tOf(Q.sel) && !rows.some((/** @type {Thread} */ r) => r.id === Q.sel)
          ? `<p class="o01ib-hid" role="status">${K.ic("filter")}<span>The open thread is hidden by the filters.</span><button class="btn xs" data-s-show>Show it</button></p>`
          : "";
      const body = people(rows)
        .map(g => pgroup(K, g))
        .join("");
      return `<section class="card o01ib-lc" aria-label="Threads, by person" data-n-me="${T.filter((/** @type {Thread} */ t) => turnOf(t) === "me").length}" data-n-col="${T.filter((/** @type {Thread} */ t) => turnOf(t) === "col").length}">${listHead(K, X, T)}
      <div class="o01ib-lw" data-surface><i class="o01ib-selp" aria-hidden="true"></i>${hid}${body || `<p class="o01ib-nr">${K.ic("inbox")}<span>${Q.turn === "me" ? "Nobody waits on you" : "No thread here"}</span></p>`}<div class="o01ib-nf" hidden>${K.ic("search-x")}No thread holds these words</div></div>
      <footer class="o01ib-lf">${syncLine()}<span class="o01ib-gap"></span>${K.kbd("J")}${K.kbd("K")}<span>move</span></footer></section>`;
    }

    /* no conversation at all (real mode, or no open need): one calm card with the one next action. No invented person, no "sample" mark. */
    const noneReal = (/** @type {App} */ K) => {
      const on = linked(),
        b = (/** @type {string} */ k, /** @type {string} */ l, /** @type {string} */ i) =>
          on.includes(k)
            ? ""
            : `<button class="btn" data-go="o01-connections" data-e29-conn="${k.toLowerCase()}">${K.ic(i)}${l}</button>`;
      return `<div class="o01 o01ib o01ib-none e29-one" data-e29-empty="inbox"><section class="card" style="--i:0"><div class="e29-s"><div><span class="tile">${K.ic("inbox")}</span><h3>No conversation yet</h3><p>The replies to your messages arrive here, from ${APPSERVICE.network} and from your mailbox.</p><div class="e29-acts">${b("network", `Connect ${APPSERVICE.network}`, "share-2")}${b("email", "Connect your mailbox", "mail")}</div></div></div></section></div>`;
    };
    const none = (/** @type {App} */ K) =>
      data(K).real
        ? noneReal(K)
        : `<div class="o01 o01ib o01ib-none"><section class="card o01ib-em"><div class="o01ib-emh"><span class="o01ib-ok">${K.ic("inbox")}</span><h2>No conversation yet.</h2>
      <p class="muted">${linked().length ? `${linked().map(KEYHEAD).join(" and ")} connected. Replies and applications land here.` : `Replies and applications land here once ${APPSERVICE.network} or ${APPSERVICE.email} is connected.`}</p>
      ${linked().length ? "" : `<button class="btn sm pri" data-go="o01-connections">${K.ic("plug")}Connect an account</button>`}
      ${data(K).real ? `<a class="btn sm o01ib-sa" href="?view=o01-inbox&nostore=1&samples=1">${K.ic("eye")}See it with sample conversations</a>` : ""}</div></section></div>`;
    /* no conversation is open: the reading zone says how many people wait on the reader. A count of the list, no other figure. */
    const rest = (/** @type {App} */ K, /** @type {Thread[]} */ T) => {
      const w = T.filter((/** @type {Thread} */ t) => turnOf(t) === "me").length; /* as the list's "Your turn" pills */
      return `<section class="card o01ib-rs"><div class="o01ib-emh"><span class="o01ib-ok">${K.ic(w ? "inbox" : "check-check")}</span><h2>${w ? `${w} ${w === 1 ? "person waits" : "people wait"} on you` : "Nobody waits on you"}</h2>
      <p class="muted">${w ? "Pick a conversation in the list." : "The next replies land here."}</p>${w ? "" : `<button class="btn sm" data-s-turn="all">${K.ic("inbox")}See every thread</button>`}</div></section>`;
    };

    /* ---------------- the conversation (centre): messages only, each one signed ---------------- */
    const dayOf = (/** @type {Thread} */ t, /** @type {number} */ i) => {
      const d = t.msgs
        .slice(0, i + 1)
        .reverse()
        .find(x => x.day);
      return d ? d.day : "";
    };
    const whenS = (/** @type {string | undefined} */ d) =>
      !d
        ? ""
        : /^(today|yesterday)$/i.test(d)
          ? d.toLowerCase()
          : /^[A-Z][a-z]+ \d{4}$/.test(d)
            ? "in " + d
            : "on " + d;
    /* one line of state, worked out from the messages and the saved state only: who must answer and since when, and which colleague wrote before */
    function stateLine(/** @type {App} */ K, /** @type {Thread} */ t) {
      const c = C(t),
        ms = t.msgs,
        out = [];
      let li = -1,
        lo = -1;
      ms.forEach((m, i) => {
        if (m.by === "them") li = i;
        else if (m.by != null) lo = i;
      });
      const since = li >= 0 ? `since ${ms[li].at}${dayOf(t, li) ? " " + whenS(dayOf(t, li)) : ""}` : "";
      if (c.archived) out.push("Archived.");
      else if (c.status === "done") out.push("Marked done.");
      else if (c.status === "declined") out.push("Not now. Nothing was sent.");
      else if (c.snooze) out.push(`Snoozed until ${c.snooze}.`);
      else if (waits(t))
        out.push(
          c.own === ME
            ? `Waiting on you ${since}.`
            : c.own == null
              ? `Waiting ${since}; nobody took it yet.`
              : `Waiting on ${bFirst(K, c.own)} ${since}.`
        );
      else if (lo >= 0)
        out.push(
          `Answered ${whenS(dayOf(t, lo))} by ${ms[lo].by === ME ? "you" : bFirst(K, ms[lo].by)}.`.replace("  ", " ")
        );
      if (lastR(t)) out.push("Your last reply is a dry run: nothing was sent.");
      const seen = new Map();
      ms.forEach((m, i) => {
        if (m.by != null && m.by !== "them" && m.by !== ME && m.by !== c.own) seen.set(m.by, dayOf(t, i));
      });
      const col = [...seen].map(([b, d], k) =>
        k ? `${bFirst(K, b)} ${whenS(d)}` : `${bFirst(K, b)} last wrote ${whenS(d)}`
      );
      if (col.length) out.push(col.join(", ") + ".");
      if (t.kind && li === ms.findIndex(m => m.by === "them") && lo < 0)
        out.push(
          t.ch === "web"
            ? "First message, through the website form."
            : t.ch === "job"
              ? `Applied to a ${APPSERVICE.searchName} job post.`
              : "This person wrote first."
        );
      return out.join(" ");
    }
    /* who a message is written to: the person for ours; for theirs, the colleague who wrote just before, else the owner, else the firm */
    function toOf(/** @type {App} */ K, /** @type {Thread} */ t, /** @type {number} */ i) {
      const m = t.msgs[i];
      if (m.by !== "them") return K.first(K.P[t.p]);
      for (let j = i - 1; j >= 0; j--) {
        const x = t.msgs[j];
        if (x.by != null && x.by !== "them") return x.by === ME ? "you" : bFirst(K, x.by);
      }
      return C(t).own === ME ? "you" : "the firm";
    }
    /* the three writers are told apart at a glance: the reader (filled), a colleague (ringed), the person (their own picture) */
    const wav = (/** @type {App} */ K, /** @type {Thread} */ t, /** @type {number | "them" | undefined} */ by) =>
      by === "them"
        ? K.av(K.P[t.p], 28)
        : `<span class="o01ib-wa ${by === ME ? "w-me" : "w-col"}" aria-hidden="true">${K.esc(ini(by === ME ? meName(K) : bN(K, by)))}</span>`;
    const fileCard = (/** @type {App} */ K, /** @type {InboxMsg} */ m) =>
      !m.file
        ? ""
        : `<span class="o01ib-fl">${K.ic("file-text")}<span class="t"><b>${m.file[0]}</b><small>${m.file[1]}</small></span><button class="btn xs" data-s-smp="The CV comes with a connected account: this one is a sample">Open</button></span>`;
    function letter(/** @type {App} */ K, /** @type {Thread} */ t, /** @type {InboxMsg} */ m, /** @type {number} */ i) {
      if (m.day) return `<div class="o01ib-day"><span>${K.esc(m.day)}</span></div>`;
      const p = K.P[t.p],
        them = m.by === "them",
        who = them ? K.esc(p.short) : m.by === ME ? "You" : K.esc(bN(K, m.by));
      const prev = them
          ? t.msgs
              .slice(0, i)
              .reverse()
              .find(x => x.via)
          : null,
        byName = (/** @type {string | undefined} */ v) => Object.values(CH).find(c => c[0] === v);
      const via = them ? (prev && byName(prev.via)) || CH[t.ch] : byName(m.via) || CH[t.ch];
      return `<article class="o01ib-m ${them ? "w-them" : m.by === ME ? "w-me" : "w-col"}">${wav(K, t, m.by)}<div class="o01ib-bw"><header><b>${who}</b><span class="to">to ${K.esc(toOf(K, t, i))}</span><span class="via">${K.ic(via[1])}${K.esc(via[0])}</span><span class="o01ib-tm num">${K.esc(m.at)}</span>${m.tr ? `<em class="o01ib-tr">${K.ic("languages")}Written in Dutch, shown in English</em>` : ""}</header>
      <div class="o01ib-bb">${K.esc(m.t)}</div>${fileCard(K, m)}</div></article>`;
    }
    /* The default is the language the person wrote in.
     A choice is kept per conversation in the screen's own document "ui.inbox" ({ lang: { <conversation id>: "en"|"fr"|"nl" } }). A draft already in the box is never rewritten. */
    const LANGS = [
      ["en", "English"],
      ["fr", "French"],
      ["nl", "Dutch"]
    ];
    /** @typedef {{ lang?: { [id: string]: string } }} UiInbox */
    /** @type {UiInbox | null} */
    let UIB = null;
    const uib = () => UIB || (UIB = AppStore.get("ui.inbox", /** @returns {UiInbox} */ () => ({ lang: {} }), 1));
    const defLang = (/** @type {Thread} */ t) => (t.lang === "Dutch" ? "nl" : t.lang === "French" ? "fr" : "en");
    const langOf = (/** @type {Thread} */ t) => {
      const l = uib().lang?.[t.id];
      return LANGS.some(x => x[0] === l) ? l : defLang(t);
    };
    const langSw = (/** @type {App} */ K, /** @type {Thread} */ t) =>
      `<span class="o01seg o01ib-lg" role="radiogroup" aria-label="Language of the draft" data-tip="Language of the next draft">${LANGS.map(([id, l]) => `<button role="radio" aria-checked="${langOf(t) === id}" class="${langOf(t) === id ? "on" : ""}" data-s-lang="${id}" ${id === defLang(t) ? `data-default data-tip="${l}, like the reply"` : ""}>${l}</button>`).join("")}</span>`;
    /* the reply box. "Draft" pulls Moonshine's draft into the box; nothing sits above the box. A send is a dry run. */
    function composer(/** @type {App} */ K, /** @type {Thread} */ t) {
      const p = K.P[t.p],
        d = t.draft,
        own = C(t).own,
        why = (d || t).why,
        txt = Q.text[t.id] != null ? Q.text[t.id] : Q.draft && d ? d.t : "";
      const to =
        t.ch === "ol"
          ? `Reply by ${APPSERVICE.email}`
          : t.ch === "web"
            ? `Reply by ${APPSERVICE.email}, to the address of the form`
            : "Reply on " + (t.ch === "rec" ? "a paid message" : APPSERVICE.network);
      if (own != null && own !== ME)
        return `<div class="o01ib-cp ro">${K.ic("lock")}<span>${K.esc(bN(K, own))} holds this thread. You can read it.</span><button class="btn sm" data-s-ask="${t.id}">${K.ic("user-check")}Ask for a hand-over</button><button class="btn sm pri" data-s-nt="${t.p}">${K.ic("plus")}New thread</button></div>`;
      const ai =
        Q.ai === "wait"
          ? "Writing…"
          : Q.ai === "fail"
            ? t.real
              ? "AI not reached: write the reply yourself"
              : "AI not reached: sample shown"
            : Q.ai === "ok"
              ? Q.smp && Q.sel != null && Q.smp[Q.sel]
                ? ""
                : `Written by ${K.esc(APPBRAND.name)} AI`
              : ""; /* a sample answer is not the AI's own: its line says so below */
      return `<div class="o01ib-cp ${Q.draft ? "on" : ""}">${Q.draft ? `<div class="o01ib-dh"><b>${K.ic("sparkles")}Draft from ${K.esc(APPBRAND.name)}</b>${why ? why.map(([a, b]) => `<span class="o01ib-wy" data-tip="${K.esc(b)}">${K.ic("check")}${K.esc(a)}</span>`).join("") : ""}${ai ? `<em class="o01ib-ain" role="status">${ai}</em>` : ""}</div>${Q.ai === "ok" && Q.smp && Q.sel != null && Q.smp[Q.sel] && AiSampleLine ? AiSampleLine.html(true) : ""}` : ""}
      <textarea data-s-text rows="${Q.draft ? 4 : 2}" placeholder="Write to ${K.esc(K.first(p))}" aria-label="Reply to ${K.esc(p.short)}">${K.esc(txt)}</textarea>
      ${liveReply(t) ? `<div class="o01ib-dry" data-s-live>${K.ic("send")}<span>${LIVE_LINE()}</span></div>` : Q.draft ? `<div class="o01ib-dry">${K.ic("shield-check")}<span>${dry(t.ch)}</span></div>` : ""}
      <div class="o01ib-cf"><span class="o01ib-rc" data-tip="${to}">${K.ic(CH[t.ch][1])}<span>${to}</span></span>${langSw(K, t)}<span class="o01ib-gap"></span>
        <button class="btn icon sm" data-s-smp="A file goes with a connected account: none is connected (sample)" data-tip="Attach a file" aria-label="Attach a file">${K.ic("paperclip")}</button>
        ${
          Q.draft
            ? `<button class="btn sm" data-s-suggest="shorter" data-tip="Suggest a shorter reply">${K.ic("scissors")}Shorter</button><button class="btn sm" data-s-suggest="friendly" data-tip="Suggest another reply">${K.ic("refresh-cw")}Another</button><button class="btn sm" data-s-undraft>Discard</button>`
            : `<button class="btn sm" ${d ? "data-s-draft" : `data-s-suggest="friendly"`} data-tip="Put ${K.esc(APPBRAND.name)}'s draft in the box">${K.ic("sparkles")}Draft${K.kbd("U")}</button>`
        }
        <button class="btn sm pri" data-s-send>${K.ic("send")}Send${Q.draft ? K.kbd("mod ↵") : ""}</button></div></div>`;
    }
    function conversation(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Thread} */ t) {
      const p = K.P[t.p],
        n = needOf(t),
        c = C(t),
        prop = !n && t.kind && X.needOpen(X.open) ? X.open : null,
        real = n && n.i === X.open.i; /* open-rule: "could fit" names an open need only */
      /* the main need and its score sit beside the name while the profile is closed; a click opens the profile */
      const chip = Q.prof
        ? ""
        : n
          ? `<button class="o01ib-nc" data-s-prof data-tip="Open the profile">${LG(K, n, "xs")}<span>${K.esc(n.need)}</span>${real ? `<b class="num">${p.score}</b>` : ""}</button>`
          : (k =>
              `<button class="o01ib-nc no" data-s-prof data-tip="Open the profile">${k ? `<span>No need on this thread</span><em>in ${k} need${k > 1 ? "s" : ""}</em>` : `<span>Not in a need</span>${prop ? `<em>could fit ${K.esc(prop.need)}</em><b class="num">${p.score}</b>` : ""}`}</button>`)(
              pneeds(K, p).length
            );
      const others = threadsOf(t.p).filter((/** @type {Thread} */ x) => x.id !== t.id),
        side = Q.prof || (Q.beside && tOf(Q.beside));
      const bes = !others.length
        ? ""
        : `<span class="o01ib-mw"><button class="btn sm ${Q.beside ? "on" : ""}" data-s-menu="beside" aria-haspopup="menu" aria-expanded="${Q.menu === "beside"}">${K.ic("columns-2")}Read beside<span class="cnt">${others.length}</span></button>${Q.menu === "beside" ? `<div class="o01ib-mn${MN()} o01ib-bm" role="menu">${others.map((/** @type {Thread} */ o) => `<button data-s-bes="${o.id}" role="menuitemradio" aria-checked="${Q.beside === o.id}" class="${Q.beside === o.id ? "on" : ""}">${facts(K, o)}<span class="o01ib-gap"></span>${turnPill(K, o)}</button>`).join("")}</div>` : ""}</span>`;
      const sent = (c.replies || [])
        .map(
          (/** @type {InboxReply} */ r) =>
            `<article class="o01ib-m w-me dry">${wav(K, t, ME)}<div class="o01ib-bw"><header><b>You</b><span class="to">to ${K.esc(K.first(p))}</span><span class="o01ib-tm num">${K.esc(r.day || "now")}</span></header><div class="o01ib-bb">${K.esc(r.t)}</div><span class="o01ib-dl">${K.ic("shield-check")}${dry(r.ch || t.ch)}</span></div></article>`
        )
        .join("");
      const hand = !Q.hmenu
        ? ""
        : `<div class="o01ib-mn${MN()} o01ib-hm" role="menu">${K.T.members.map((b, i) => `<button class="${c.own === i ? "on" : ""}" data-s-hand="${i}" role="menuitemradio" aria-checked="${c.own === i}">${K.bfaces([b], 22)}<span class="t"><b>${i === ME ? "You" : K.esc(b.n)}</b></span>${c.own === i ? K.ic("check") : ""}</button>`).join("")}</div>`;
      const more = !Q.more
        ? ""
        : `<div class="o01ib-mn${MN()} o01ib-om" role="menu"><button data-s-unread role="menuitem">${K.ic("mail")}<span class="t"><b>Mark as unread</b></span></button><button data-s-snooze role="menuitem">${K.ic("alarm-clock")}<span class="t"><b>${c.snooze ? "Wake now" : "Snooze until tomorrow 09:00"}</b></span></button><button data-s-archive role="menuitem">${K.ic(c.archived ? "archive-restore" : "archive")}<span class="t"><b>${c.archived ? "Back to the inbox" : "Archive"}</b></span></button></div>`;
      return `<section class="card o01ib-cv" aria-label="Thread with ${K.esc(p.short)}"><header class="o01ib-ch">${side ? `<button class="btn sm o01ib-bl" data-s-list aria-label="Back to the list">${K.ic("arrow-left")}List</button>` : ""}<button class="o01ib-who" data-s-prof aria-expanded="${Q.prof}" data-tip="${Q.prof ? "Close the profile" : "Open the profile"}">${K.av(p, 36)}<span class="tt"><b>${K.esc(p.short)}</b><small>${K.esc(CH[t.ch][0])}<i class="o01ib-sep"></i>${c.own === ME ? "Held by you" : c.own == null ? "Nobody took it yet" : "Held by " + K.esc(bN(K, c.own))}</small></span></button>${chip}<span class="o01ib-gap"></span>
        ${bes}<button class="btn sm ${Q.prof ? "on" : ""}" data-s-prof aria-pressed="${Q.prof}">${K.ic("user")}Profile</button>
        <span class="o01ib-mw"><button class="btn sm" data-s-hmenu aria-haspopup="menu" aria-expanded="${Q.hmenu}">${K.ic("user-check")}Hand over</button>${hand}</span>
        ${c.status === "done" ? `<button class="btn sm" data-s-reopen>${K.ic("rotate-ccw")}Reopen</button>` : `<button class="btn sm" data-s-done ${waits(t) ? "" : "disabled"}>${K.ic("check")}Done${K.kbd("E")}</button>`}
        <span class="o01ib-mw"><button class="btn icon sm" data-s-more aria-haspopup="menu" aria-expanded="${Q.more}" data-tip="More" aria-label="More actions">${K.ic("ellipsis")}</button>${more}</span></header>
      <p class="o01ib-sl2" role="status">${K.ic("clock")}<span>${K.esc(stateLine(K, t) || "New thread. Nothing was sent yet.")}</span></p>
      <div class="o01ib-st" data-surface>${t.msgs.length || sent ? t.msgs.map((m, i) => letter(K, t, m, i)).join("") + sent : `<p class="o01ib-ne">${K.ic("mail-plus")}<span>A new thread on ${K.esc(CH[t.ch][0])}${n ? ` for ${K.esc(n.need)}` : ""}. Write the first letter below.</span></p>`}</div>
      ${composer(K, t)}</section>`;
    }

    /* ---------------- a second thread of the same person, read beside the one I answer on: read-only, never merged ---------------- */
    function beside(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Thread} */ t) {
      const c = C(t),
        hn = c.own == null ? "Nobody" : c.own === ME ? "You" : K.esc(bN(K, c.own));
      return `<aside class="card o01ib-bs" aria-label="${c.own === ME ? "Your other thread" : hn + "'s thread"}, read beside"><header><span class="tt"><b>${c.own === ME ? "Your other thread" : hn + "'s thread"}</b>${facts(K, t)}</span><span class="pill t-mute">Read-only</span><button class="btn icon sm" data-s-besx data-tip="Close  Esc" aria-label="Close the thread read beside">${K.ic("x")}</button></header>
      <p class="o01ib-sl2" role="status">${K.ic("clock")}<span>${K.esc(stateLine(K, t) || "New thread. Nothing was sent yet.")}</span></p>
      <div class="o01ib-st sm">${t.msgs.length ? t.msgs.map((m, i) => letter(K, t, m, i)).join("") : `<p class="o01ib-ne">${K.ic("mail-plus")}<span>No letter yet in this thread.</span></p>`}</div>
      <footer>${c.own != null && c.own !== ME ? `<button class="btn sm" data-s-ask="${t.id}">${K.ic("user-check")}Ask for a hand-over</button>` : ""}<span class="sp"></span><button class="btn sm" data-s-th="${t.id}">${K.ic("arrow-left-right")}Open as the main thread</button></footer></aside>`;
    }
    /* ---------------- a new thread with a person: another channel or another need, held by the reader ---------------- */
    const NTCH = [
      ["li", APPSERVICE.networkHead],
      ["rec", "Paid messages"],
      ["ol", APPSERVICE.emailHead]
    ];
    const made = (/** @type {App} */ K, /** @type {MadeThread} */ m, /** @type {number} */ p) => ({
      id: m.id,
      p,
      ch: m.ch,
      ans: "New",
      need: m.need != null ? XX.needs[m.need] || null : null,
      own: ME,
      wait: false,
      unread: false,
      time: "Now",
      fresh: true,
      msgs: [],
      next: ["Write the first message", "New thread", "Today"]
    });
    function ntSheet(/** @type {App} */ K, /** @type {Needs} */ X) {
      const nt = Q.nt;
      if (!nt) return "";
      const p = K.P[nt.p],
        taken = (/** @type {string} */ id) =>
          threadsOf(nt.p).some(
            (/** @type {Thread} */ t) => t.ch === id && (needOf(t)?.i ?? null) === nt.need && C(t).own === ME
          );
      return `<div class="o01ov" data-s-ntx><div class="o01sheet o01ib-sh nt"><header><span class="tile sm t-soft">${K.ic("message-square-plus")}</span><h2>New thread with ${K.esc(K.first(p))}</h2><span class="sp"></span><button class="btn icon sm" data-s-ntx data-tip="Close  Esc" aria-label="Close">${K.ic("x")}</button></header>
      <div class="o01ib-shb"><div class="o01lab">Channel</div>${NTCH.map(([id, l]) => `<button class="o01ib-so ${nt.ch === id ? "on" : ""}" data-s-ntch="${id}" aria-pressed="${nt.ch === id}" ${taken(id) ? "disabled" : ""}><span class="tile sm t-soft">${K.ic(CH[id][1])}</span><span class="t"><b>${l}</b><small>${taken(id) ? "You already hold this thread for this need" : "From your " + from(id)}</small></span><i class="o01ib-rb"></i></button>`).join("")}
        <div class="o01lab">Need</div>${X.openNeeds()
          .map((/** @type {{ n: Need }} */ o) => o.n)
          .map(
            (/** @type {Need} */ x) =>
              `<button class="o01ib-so ${nt.need === x.i ? "on" : ""}" data-s-ntneed="${x.i}" aria-pressed="${nt.need === x.i}">${LG(K, x, "")}<span class="t"><b>${K.esc(x.need)}</b><small>${K.esc(x.client)}</small></span><i class="o01ib-rb"></i></button>`
          )
          .join("")}</div>
      <footer><span class="muted">${K.ic("shield-check")}Nothing is sent. The thread opens empty, held by you.</span><span class="sp"></span><button class="btn" data-s-ntx>Cancel</button><button class="btn pri" data-s-ntok ${taken(nt.ch) || nt.need == null ? "disabled" : ""}>${K.ic("plus")}Start the thread</button></footer></div></div>`;
    }
    function ntOk(/** @type {App} */ K) {
      const n = Q.nt;
      if (!n || n.need == null) return;
      const D = doc(K),
        T = threads(K),
        who = whoOf(K.P[n.p]),
        md = modeNow(K);
      /* the thread of this person, channel and need already on the page; else a new id that no stored entry holds (an entry that does not show
       keeps its id and its state: a new thread never takes them over) */
      const have = (TH || []).find(
        (/** @type {Thread} */ t) => t.p === n.p && t.ch === n.ch && t.fresh && C(t).need === n.need
      );
      let id = have ? have.id : "nt-" + n.p + "-" + n.ch + "-" + n.need;
      if (!have) {
        const used = (/** @type {string} */ id0) =>
          (D.made || []).some((/** @type {MadeThread} */ m) => m && m.id === id0) ||
          Object.prototype.hasOwnProperty.call(D.c, id0) ||
          !!tOf(id0);
        for (let k = 2; used(id); k++) id = "nt-" + n.p + "-" + n.ch + "-" + n.need + "-" + k;
        const at = T.map((/** @type {Thread} */ t) => t.p).lastIndexOf(n.p),
          m = { id, p: n.p, ch: n.ch, need: n.need, who, mode: md };
        T.splice(at + 1, 0, made(K, m, n.p));
        (D.made = D.made || []).push(m);
        D.c[id] = {
          unread: false,
          own: ME,
          status: "answered",
          snooze: null,
          archived: false,
          need: n.need,
          added: false,
          person: null,
          replies: []
        };
        keep();
      }
      Q.nt = null;
      Q.sel = id;
      Q.open.add(n.p);
      Q.draft = false;
      Q.ai = null;
      Q.focus = true;
      Q.jump = true;
      Q.fx = { kind: "new", id };
      again(K);
    }

    /* ---------------- the fit of an application (a stored conversation): the AI step "fit an applicant to a need" ---------------- */
    /* POST /api/v3/ai/inbox { kind: "application" }: the lines are the person's messages and the label of the CV; the needs are the open
     needs, each with its own criteria (X.critOf), named by place ("n<k>", "c<k>"); a need with no criterion is left out (the step reads 1 to 12 per need).
     Asked once per conversation; the answer (or the failure) is kept in FIT. */
    /** @typedef {{ wait?: boolean, fail?: string, need?: Need | null, score?: number | null, reason?: string, sample?: boolean }} Fit */
    /** @type {{ [threadId: string]: Fit }} */
    const FIT = {};
    const fitAsk = (/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Thread} */ t) => {
      const lines = t.msgs
        .filter(m => m.by === "them" && m.t)
        .map(m => m.t)
        .concat(t.msgs.filter(m => m.file).map(m => "CV: " + m.file?.join(", ")));
      const critOf = (/** @type {Need} */ n) => {
        /** @type {Criterion[]} */
        let L = [];
        try {
          L = typeof X.critOf === "function" ? X.critOf(n) : n === X.open && X.model ? X.model.crit : [];
        } catch (e) {
          L = [];
        }
        return (L || []).slice(0, 12).map((cr, k) => ({
          id: "c" + (k + 1),
          kind: cr.must ? "must" : "nice",
          question: String(cr.name),
          levels: cr.must
            ? []
            : [
                { s: 1, t: "Not shown" },
                { s: 10, t: "Fully shown" }
              ]
        }));
      };
      const open = X.openNeeds()
        .map(o => o.n)
        .slice(0, 5);
      FIT[t.id] = { wait: true };
      Promise.resolve()
        .then(() =>
          AppStore.ai("inbox", {
            kind: "application",
            lines,
            needs: open
              .map((n, k) => ({ id: "n" + (k + 1), title: n.need, criteria: critOf(n) }))
              .filter(x => x.criteria.length)
          })
        )
        .then(answer => {
          /** @type {{ need?: { id: string }, score?: number | null, reason?: string, sample?: boolean } | null} */
          const r = typeof answer === "object" ? answer : null;
          const k = r && r.need ? +String(r.need.id).slice(1) - 1 : -1;
          FIT[t.id] = {
            need: open[k] || null,
            score: r ? r.score : null,
            reason: (r && r.reason) || "",
            sample: !!(r && r.sample)
          };
        })
        .catch(e => {
          FIT[t.id] = { fail: String((e && e.message) || e) };
        })
        .then(() => {
          if (Q.sel === t.id && Q.prof) again(K);
        });
    };
    function fitLine(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Thread} */ t) {
      const f = FIT[t.id];
      if (!f) fitAsk(K, X, t);
      /** @type {Fit} */
      const g = FIT[t.id] || {};
      const say = g.wait
        ? `${APPBRAND.name} reads the application…`
        : g.fail
          ? "The AI step was not reached: the reading below is the app's own."
          : g.need
            ? `The app fits this person to one open need: ${g.need.need}${g.score != null ? `, ${g.score}/10` : ""}.${g.reason ? " " + g.reason : ""}`
            : `The app fits this person to no open need.${g.reason ? " " + g.reason : ""}`;
      return `<p class="muted o01ib-pm" role="status">${K.esc(say)}</p>${g.sample && AiSampleLine ? AiSampleLine.html(true) : ""}`;
    }

    /* ---------------- the profile (right): the person, the needs with a score, the facts ---------------- */
    function profile(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Thread} */ t) {
      const p = K.P[t.p],
        n = needOf(t),
        M = X.model,
        c = C(t),
        prop = !n && t.kind && X.needOpen(X.open) ? X.open : null,
        rn = n || prop,
        real = rn && rn.i === X.open.i;
      const ed = (p.education || [])[0] || {};
      /** @type {{ by: number, d: string | undefined, via?: string }[]} */
      const before = [];
      t.msgs.forEach((m, i) => {
        if (m.by != null && m.by !== "them" && !before.some(b => b.by === m.by))
          before.push({ by: m.by, d: dayOf(t, i), via: m.via });
      });
      const crit = !real
        ? `<p class="muted o01ib-pm">${K.esc(APPBRAND.name)} reads this person against the need once its criteria are set.</p>`
        : `<div class="o01ib-crs">${M.crit
            .map(cr => {
              const r = M.read(p, cr),
                v = EV[r.status] || EV.not_stated;
              return `<div class="o01ib-cr"><span class="o01mk t-${v[0]}">${K.ic(v[1])}</span><span class="t" data-tip="${K.esc(r.ev)}">${K.esc(cr.name)}</span><b class="num">${cr.must ? (r.status === "not_met" ? "No" : r.status === "not_stated" ? "Unsure" : "Yes") : r.v + "/10"}</b>${r.computed ? "" : `<em class="num" data-tip="How sure ${K.esc(APPBRAND.name)} is of this reading">${pc(r.sure)}%</em>`}</div>`;
            })
            .join("")}</div>`;
      const sec = (/** @type {string} */ id, /** @type {string} */ title, /** @type {string} */ body) =>
        `<h3 class="o01ib-ph"><button data-s-sec="${id}" aria-expanded="${!!Q.sec[id]}">${K.ic(Q.sec[id] ? "chevron-down" : "chevron-right")}<span>${title}</span></button></h3>${Q.sec[id] ? body : ""}`;
      const fact = (/** @type {string} */ ic, /** @type {string} */ k, /** @type {string} */ v) =>
        v
          ? `<div class="o01ib-fx">${K.ic(ic)}<span class="o01ib-fk">${k}</span><span class="o01ib-fv">${v}</span></div>`
          : "";
      const pms = pneeds(K, p);
      const also = pms
          .filter(m => X.needs[m.n] && (!n || m.n !== n.i))
          .sort((a, b) => (X.needOpen(X.needs[a.n]) ? 0 : 1) - (X.needOpen(X.needs[b.n]) ? 0 : 1)),
        kN = (n ? 1 : 0) + also.length;
      const alsoRows = also.length
        ? `<div class="o01ib-al">${also
            .map(m => {
              const x = X.needs[m.n];
              return `<div class="o01ib-ar">${LG(K, x, "xs")}<span class="t"><b>${K.esc(x.need)}</b><small>${K.esc(x.client)}</small></span>${cPill(K, x)}<b class="num">${m.nc || m.sc == null ? "No score yet" : m.sc}</b></div>`;
            })
            .join("")}</div>`
        : "";
      const needBlock = n
        ? `<h3 class="o01ib-ph">In ${kN} need${kN > 1 ? "s" : ""}</h3><div class="o01ib-nd"><button class="o01ib-nh" data-s-crit aria-expanded="${Q.crit}">${LG(K, n, "")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)} · ${K.esc(APPWORDS.stageOf(K.stage(p)))}${c.added ? " · added today" : ""}</small></span>${cPill(K, n)}${real ? K.ring(p, 38) : ""}${K.ic(Q.crit ? "chevron-down" : "chevron-right")}</button>${Q.crit ? crit : ""}</div>${alsoRows}`
        : also.length
          ? `<h3 class="o01ib-ph">In ${kN} need${kN > 1 ? "s" : ""}</h3>${alsoRows}<p class="muted o01ib-pm">This thread is not attached to a need yet.</p><div class="o01ib-fa"><button class="btn pri sm" data-s-add>${K.ic("plus")}Add to a need${K.kbd("A")}</button>${c.own == null ? `<small class="muted o01ib-fn">Every member sees it until someone takes it.</small>` : ""}</div>`
          : `<h3 class="o01ib-ph">${prop ? "Not in a need yet. Could fit" : "Not in a need yet"}</h3>${
              prop
                ? `<div class="o01ib-nd fit"><div class="o01ib-nh">${LG(K, prop, "")}<span class="t"><b>${K.esc(prop.need)}</b><small>${K.esc(prop.client)} · ${K.esc(prop.clientTeam)}</small></span>${K.ring(p, 38)}</div>${t.real ? fitLine(K, X, t) : ""}${crit}
          <div class="o01ib-fa"><button class="btn pri sm" data-s-add>${K.ic("plus")}Add to a need${K.kbd("A")}</button><button class="btn sm" data-s-decline ${c.status === "declined" ? "disabled" : ""}>${K.ic("x")}Not now</button>${c.own == null ? `<small class="muted o01ib-fn">Every member sees it until someone takes it.</small>` : ""}</div></div>`
                : `<p class="muted o01ib-pm">${c.status === "declined" ? "Not now." : "Add this person to a need to read the profile against its criteria."}</p>`
            }`;
      return `<aside class="card o01ib-pp ${Q.slide ? "in" : ""}" aria-label="Profile of ${K.esc(p.short)}"><header>${K.av(p, 44)}<span class="tt"><b>${K.esc(p.short)}</b><small data-tip="${K.esc(p.current)}">${K.esc(p.current)}</small><small class="pl">${K.ic("map-pin")}${K.esc(K.city(p))} · ${p.years_total} years</small></span>
        <button class="btn icon sm" data-peek="${K.idx(p)}" data-tip="Open the full profile" aria-label="Open the full profile">${K.ic("maximize-2")}</button><button class="btn icon sm" data-s-prof data-tip="Close  Esc" aria-label="Close the profile">${K.ic("x")}</button></header>
      <div class="o01ib-pb">${needBlock}
        ${sec(
          "thr",
          "Threads with this person",
          `<div class="o01ib-tl">${threadsOf(t.p)
            .map(
              (/** @type {Thread} */ o) =>
                `<button class="o01ib-to ${o.id === t.id ? "on" : ""}" data-s-th="${o.id}" ${o.id === t.id ? `aria-current="true"` : ""}>${facts(K, o)}<span class="o01ib-gap"></span>${turnPill(K, o)}</button>`
            )
            .join(
              ""
            )}<button class="o01ib-nt" data-s-nt="${t.p}">${K.ic("plus")}<span>New thread with ${K.esc(K.first(p))}</span></button></div>`
        )}
        ${sec("det", "Details", `${fact("briefcase", "Current role", K.esc(p.current))}${fact("clock", "Experience", `${p.years_total} years`)}${fact("map-pin", "Location", K.esc(K.city(p)))}${fact("languages", "Languages", (p.languages || []).map(l => K.esc(l.name)).join(", "))}${fact("graduation-cap", "Studies", K.esc([ed.school, ed.degree, ed.field].filter(Boolean).join(", ")))}`)}
        ${sec("next", "Next step", `<div class="o01ib-nxs"><span class="t"><b>${K.esc(t.next[0])}</b><small>${K.esc(t.next[1])}</small></span><span class="pill t-${t.next[2] === "Today" ? "warn" : "mute"}">${K.esc(t.next[2])}</span></div>`)}
        ${before.length ? sec("hist", "Contacted by the firm", `<div class="o01ib-bf">${before.map(b => `<div><span class="o01ib-wa ${b.by === ME ? "w-me" : "w-col"}" aria-hidden="true">${K.esc(ini(b.by === ME ? meName(K) : bN(K, b.by)))}</span><b>${b.by === ME ? "You" : K.esc(bN(K, b.by))}</b><small>${K.esc(b.d)}${b.via ? " · " + K.esc(b.via) : ""}</small></div>`).join("")}</div>`) : ""}
      </div>
      <footer><button class="btn sm" data-peek="${K.idx(p)}">${K.ic("user")}Open the full profile</button><span class="sp"></span>${n ? `<button class="btn sm" data-go="o01-need">${K.ic("briefcase")}Open the need</button>` : `<button class="btn sm pri" data-s-add>${K.ic("plus")}Add to a need</button>`}</footer></aside>`;
    }

    /* ---------------- add to a need ---------------- */
    function sheet(/** @type {App} */ K, /** @type {Needs} */ X, /** @type {Thread} */ t) {
      const p = K.P[t.p],
        pick = Q.pick != null ? X.needs[Q.pick] : null;
      return `<div class="o01ov" data-s-shut><div class="o01sheet o01ib-sh"><header><span class="tile sm t-soft">${K.ic("briefcase")}</span><h2>Add ${K.esc(K.first(p))} to a need</h2><span class="sp"></span><button class="btn icon sm" data-s-shut data-tip="Close  Esc" aria-label="Close">${K.ic("x")}</button></header>
      <div class="o01ib-shb">${X.openNeeds()
        .map(o => o.n)
        .map(n => {
          const r = n.i === X.open.i;
          return `<button class="o01ib-so ${Q.pick === n.i ? "on" : ""}" data-s-pick="${n.i}" aria-pressed="${Q.pick === n.i}">${LG(K, n, "")}<span class="t"><b>${K.esc(n.need)}</b><small>${K.esc(n.client)} · ${K.esc(n.clientTeam)}</small></span>${K.bfaces(n.own, 22)}${r ? `<span class="o01ib-sf">${K.ring(p, 32)}<small>${K.esc(APPBRAND.name)} read<br>the profile</small></span>` : `<span class="o01ib-sf z"><small>Read after<br>you add</small></span>`}<i class="o01ib-rb"></i></button>`;
        })
        .join("")}</div>
      <footer><span class="muted">${K.ic("shield-check")}Nothing is sent. The person joins the need as Selected.</span><span class="sp"></span><button class="btn" data-s-shut>Cancel</button><button class="btn pri" data-s-addok ${pick ? "" : "disabled"}>${K.ic("plus")}${pick ? `Add to ${K.esc(pick.need)}` : "Pick a need"}</button></footer></div></div>`;
    }

    reg("o01-inbox", {
      title: "Inbox",
      icon: "inbox",
      nav: "o01-inbox",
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
      /* on a phone an open conversation fills the screen: the breadcrumb names it under a link back to the list (the top bar's back arrow) */
      crumbs: (/** @type {App} */ K) => {
        const t = PHONE() && Q.sel ? tOf(Q.sel) : null;
        return t
          ? `<a data-go="o01-inbox" data-ib-back>Inbox</a>${K.ic("chevron-right")}<b>${K.esc(K.P[t.p].short)}</b>`
          : `<b>Inbox</b>`;
      },
      /* real mode: no "sample" mark and no sample-only "New message"; the account button stays */
      acts: (/** @type {App} */ K) =>
        data(K).real
          ? `<span class="o01ib-sy">${syncLine()}</span><button class="btn" data-go="o01-connections">${K.ic("plug")}<span class="lbl">Accounts</span></button>`
          : `<span class="o01ib-sy">${syncLine()}${SMP}</span><button class="btn" data-go="o01-connections">${K.ic("plug")}<span class="lbl">Accounts</span></button><button class="btn pri" data-s-new>${K.ic("pen-line")}<span class="lbl">New message</span></button>`,
      html(/** @type {App} */ K, st) {
        const X = data(K);
        const TH = threads(K);
        doc(K);
        const T = TH.filter((/** @type {Thread} */ x) => !C(x).archived);
        if (!TH.length) {
          Q.last = st;
          Q.sel = null;
          Q.sheet = false;
          Q.draft = false;
          Q.prof = false;
          return none(K);
        } /* the first day: nothing to list yet */
        if (st !== Q.last) {
          Q.last = st;
          Object.assign(Q, {
            sel:
              { thread: "dragos", draft: "dragos", application: "fahd", beside: "dragos", newthread: "dragos" }[st] ||
              null,
            turn: st === "filter" || st === "empty" ? "me" : "all",
            who: null,
            open: new Set(),
            menu: null,
            beside: st === "beside" ? "dragos-li" : null,
            nt: st === "newthread" ? { p: 3, ch: "ol", need: X.open.i } : null,
            list: false,
            fx: null,
            osel: null,
            ch: "all",
            need: null,
            q: "",
            draft: st === "draft",
            text: {},
            done: new Set(
              st === "empty" ? T.filter((/** @type {Thread} */ t) => t.wait).map((/** @type {Thread} */ t) => t.id) : []
            ),
            sheet: false,
            pick: null,
            fmenu: false,
            hmenu: false,
            more: false,
            prof: st === "thread" || st === "application",
            crit: true,
            sec: { thr: true, det: true, next: true, hist: true },
            lt: 0,
            st: null,
            keep: false,
            ai: null,
            auto: !X.real,
            slide: false
          });
        }
        /* the conversation open in this tab before a reload opens again (sessionStorage, this tab only; a thread that is gone is not opened) */
        if (!Q.restored) {
          Q.restored = true;
          const was = SEL.get();
          if (!Q.sel && was && TH.some((/** @type {Thread} */ x) => x.id === was)) Q.sel = was;
        }
        /* 6 Dec (side bar, "Replies waiting" of a need): the desk opens filtered on that need (O01INBOXNEED = the need's place, read once) */
        if (shared.O01INBOXNEED != null) {
          const ni = +shared.O01INBOXNEED;
          shared.O01INBOXNEED = null;
          if (XX.needs[ni]) {
            Q.need = ni;
            Q.turn = "all";
          }
        }
        const rows = (
          Q.turn === "arch" ? TH.filter((/** @type {Thread} */ x) => C(x).archived) : T.filter(inTurn)
        ).filter((/** @type {Thread} */ x) => chOk(x) && ndOk(x) && whoOk(x));
        /* the sample desk opens on the first conversation that waits on the reader (signed in, the list opens alone until a row is picked); a conversation the reader closed stays closed */
        if (Q.auto) {
          Q.auto = false;
          if (!Q.sel) {
            const f = rows.find((/** @type {Thread} */ x) => grpOf(x) === "me");
            Q.sel = f ? f.id : null;
          }
        }
        SEL.put(Q.sel);
        const t = Q.sel ? tOf(Q.sel) : null;
        if (t && C(t).unread) {
          C(t).unread = false;
          keep();
        }
        /* the person of the thread just opened is unfolded once; a fold by hand stays */
        if (t && Q.osel !== t.id) {
          Q.osel = t.id;
          Q.open.add(t.p);
        }
        const t2 = t && Q.beside && Q.beside !== t.id && tOf(Q.beside)?.p === t.p ? tOf(Q.beside) : null;
        if (!t2) Q.beside = null;
        const side = t && Q.prof ? "prof" : t2 ? "bes" : "";
        const smp = /[?&]samples=1/.test(location.search)
          ? `<p class="o01ib-sbn" role="status">${K.ic("flask-conical")}<span>Sample conversations. Nothing here is real or saved.</span><a class="btn xs" href="?view=o01-inbox">Back to real data</a></p>`
          : "";
        return `<div class="o01 o01ib ${smp ? "smp" : ""}${t ? " o01ib-one" : ""}">${smp}<div class="o01ib-sp ${side} ${side && !Q.list ? "nolist" : ""}">${list(K, X, T, rows)}${t ? conversation(K, X, t) + (Q.prof ? profile(K, X, t) : t2 ? beside(K, X, t2) : "") : rest(K, T)}</div>
        ${t && Q.sheet ? sheet(K, X, t) : ""}${Q.nt ? ntSheet(K, X) : ""}</div>`;
      },
      mount(root, /** @type {App} */ K) {
        const lw = one(root, ".o01ib-lw"),
          st = one(root, ".o01ib-st");
        /* motion: one effect per change, on the part that changed (Q.fx); a plain redraw moves nothing */
        const fx = Q.fx;
        Q.fx = null;
        if (fx && st && fx.kind === "open") {
          st.classList.add("fx-open");
          qsa(st, ":scope > *")
            .slice(-8)
            .forEach((el, i) => el.style.setProperty("--i", String(i)));
        }
        if (fx && fx.kind === "unfold") {
          const g = root.querySelector(`.o01ib-pg[data-pg="${fx.id}"] .o01ib-sub`);
          if (g) g.classList.add("fx-unfold");
        }
        if (fx && fx.kind === "side") {
          const sd = root.querySelector(".o01ib-bs,.o01ib-pp");
          if (sd) sd.classList.add("in");
        }
        if (fx && fx.kind === "new") {
          const r = root.querySelector(`.o01ib-r[data-s-th="${fx.id}"]`);
          if (r) r.classList.add("fx-new");
        }
        if (fx && fx.kind === "sent" && st) {
          const m = [...st.querySelectorAll(".o01ib-m.dry")].pop();
          if (m) m.classList.add("fx-sent");
        }
        /* the selection is one blue-soft pill that slides from the last line to the new one */
        const pill = one(root, ".o01ib-selp"),
          cur = lw && one(lw, ".o01ib-r.on");
        if (pill && cur) {
          const y = cur.offsetTop,
            h = cur.offsetHeight,
            put = (/** @type {number} */ yy, /** @type {number} */ hh) => {
              pill.style.transform = `translateY(${yy}px)`;
              pill.style.height = hh + "px";
            };
          if (Q.py != null && Q.py !== y && fx && (fx.kind === "open" || fx.kind === "new")) {
            put(Q.py, Q.ph);
            pill.classList.add("at");
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                pill.classList.add("mv");
                put(y, h);
              })
            );
          } else {
            put(y, h);
            pill.classList.add("at");
          }
          Q.py = y;
          Q.ph = h;
        } else Q.py = null;
        if (lw && Q.keep) lw.scrollTop = Q.lt;
        const sKeep = Q.keep && Q.st != null && !Q.jump,
          sAt = Q.st;
        const place = () => {
          if (st) st.scrollTop = sKeep && sAt != null ? sAt : st.scrollHeight;
        };
        place();
        if (lw && Q.sel && !Q.keep) {
          const r = lw.querySelector(".o01ib-r.on");
          if (r) r.scrollIntoView({ block: "nearest" });
        }
        Q.keep = false;
        Q.jump = false;
        Q.slide = false;
        const find = root.querySelector("[data-s-find]");
        if (find && Q.q) filter(root);
        const ta = oneOf(root, "[data-s-text]", HTMLTextAreaElement);
        const fit = () => {
          if (ta) {
            ta.style.height = "auto";
            ta.style.height = Math.min(ta.scrollHeight + 2, 190) + "px";
          }
        };
        /* the profile panel: a cue at its foot while more lies below */
        const pb = root.querySelector(".o01ib-pb"),
          pp = pb && pb.closest(".o01ib-pp");
        const cue = () => {
          if (pp) pp.classList.toggle("o01ib-more", pb.scrollHeight - pb.scrollTop - pb.clientHeight > 4);
        };
        if (pb) {
          pb.addEventListener("scroll", cue);
          cue();
        }
        /* once laid out at its real width: fit the reply box, keep the letters at their place, check the cue */
        requestAnimationFrame(() => {
          fit();
          place();
          cue();
        });
        if (document.fonts && document.fonts.ready)
          document.fonts.ready.then(() =>
            requestAnimationFrame(() => {
              if (!pb || pb.isConnected) {
                fit();
                place();
                cue();
              }
            })
          );
        if (window.ResizeObserver) {
          const ro = new ResizeObserver(() => {
            fit();
            cue();
          });
          if (ta?.parentElement) ro.observe(ta.parentElement);
          if (pb) ro.observe(pb);
        }
        if (ta) {
          fit();
          place();
          ta.addEventListener("input", fit);
          if (Q.focus) {
            ta.focus();
            ta.setSelectionRange(ta.value.length, ta.value.length);
          }
          Q.focus = false;
          ta.addEventListener("keydown", e => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              e.stopPropagation();
              send(K);
            } else if (e.key === "Escape") {
              e.stopPropagation();
              ta.blur();
            }
          });
          ta.addEventListener("input", () => {
            if (Q.sel) Q.text[Q.sel] = ta.value;
          });
        }
        askConn(K);
        /* on a phone the state line of the conversation is one line; a tap shows it whole */
        const sl = one(root, ".o01ib-cv>.o01ib-sl2");
        if (sl && PHONE()) {
          sl.tabIndex = 0;
          sl.setAttribute("aria-expanded", "false");
          sl.addEventListener("click", () =>
            sl.setAttribute("aria-expanded", String(sl.getAttribute("aria-expanded") !== "true"))
          );
        }
        const nb = one(document, "[data-s-new]");
        if (nb)
          nb.onclick = () =>
            K.toast(
              `Sample: a new message needs a connected ${APPSERVICE.networkName} or ${APPSERVICE.emailName} account. Nothing was sent.`
            );
        root.addEventListener("click", e => {
          if (near(e, "a[href],[data-peek],[data-go],[data-act]") && !near(e, "[data-s-turn]")) return;
          const lg = near(e, "[data-s-lang]");
          if (lg) {
            e.stopPropagation();
            const t = Q.sel ? tOf(Q.sel) : null;
            if (!t) return;
            const u = uib();
            u.lang = u.lang || {};
            const v = lg.dataset.sLang ?? "";
            if (v === defLang(t)) delete u.lang[t.id];
            else u.lang[t.id] = v;
            AppStore.save("ui.inbox");
            return again(K);
          } /* the text in the box stays; the next draft uses this language */
          const ex = near(
            e,
            "[data-s-smp],[data-s-suggest],[data-s-assign],[data-s-unread],[data-s-snooze],[data-s-archive],[data-s-reopen],[data-s-decline],[data-s-hand],[data-s-ask]"
          );
          if (ex) {
            e.stopPropagation();
            Q.hmenu = false;
            Q.more = false;
            return act(K, ex);
          }
          let shut = false;
          /** @type {("fmenu" | "hmenu" | "more")[]} */
          const flags = ["fmenu", "hmenu", "more"];
          for (const k of flags)
            if (Q[k] && !near(e, ".o01ib-mw")) {
              Q[k] = false;
              shut = true;
            }
          if (Q.menu && !near(e, ".o01ib-mw")) {
            Q.menu = null;
            shut = true;
          }
          const el = near(
            e,
            "[data-s-th],[data-s-clear],[data-s-show],[data-s-turn],[data-s-who],[data-s-menu],[data-s-fold],[data-s-nt],[data-s-bes],[data-s-besx],[data-s-list],[data-s-ntch],[data-s-ntneed],[data-s-ntok],[data-s-ntx],[data-s-ch],[data-s-need],[data-s-fmenu],[data-s-hmenu],[data-s-more],[data-s-prof],[data-s-crit],[data-s-sec],[data-s-done],[data-s-draft],[data-s-undraft],[data-s-send],[data-s-add],[data-s-pick],[data-s-addok],[data-s-shut]"
          );
          if (!el) {
            if (shut) again(K);
            return;
          }
          const d = el.dataset,
            menu = (/** @type {"fmenu" | "hmenu" | "more"} */ k) => {
              const v = !Q[k];
              Q.fmenu = Q.hmenu = Q.more = false;
              Q.menu = null;
              Q[k] = v;
            };
          if (el.hasAttribute("data-s-shut")) {
            if (near(e, ".o01sheet") && !near(e, "button[data-s-shut]")) return;
            Q.sheet = false;
            Q.pick = null;
          } else if (d.sTh) {
            if (Q.sel !== d.sTh) {
              Q.sel = d.sTh;
              Q.draft = false;
              Q.ai = null;
              Q.jump = true;
              Q.fx = { kind: "open" };
            }
            if (Q.beside === d.sTh) Q.beside = null;
          } else if (el.hasAttribute("data-s-clear") || el.hasAttribute("data-s-show")) {
            Q.turn = "all";
            Q.need = null;
            Q.ch = "all";
            Q.who = null;
            Q.menu = null;
          } else if (d.sTurn) {
            Q.turn = d.sTurn;
            Q.menu = null;
          } else if (d.sWho != null) {
            Q.who = d.sWho === "" ? null : d.sWho === "none" ? "none" : +d.sWho;
            Q.menu = null;
          } else if (d.sMenu) {
            const v = Q.menu === d.sMenu ? null : d.sMenu;
            Q.fmenu = Q.hmenu = Q.more = false;
            Q.menu = v;
          } else if (d.sFold != null) {
            const p = +d.sFold;
            if (Q.open.has(p)) Q.open.delete(p);
            else {
              Q.open.add(p);
              Q.fx = { kind: "unfold", id: p };
            }
          } else if (d.sNt != null) {
            const p = +d.sNt,
              cur = Q.sel ? tOf(Q.sel) : null,
              base =
                cur && cur.p === p && C(cur).own === ME
                  ? cur
                  : threadsOf(p).find((/** @type {Thread} */ t) => C(t).own === ME) || null,
              nd = (base && needOf(base)?.i) ?? data(K).open.i;
            Q.nt = {
              p,
              ch:
                ["ol", "rec", "li"].find(
                  c =>
                    !threadsOf(p).some(
                      (/** @type {Thread} */ t) => t.ch === c && needOf(t)?.i === nd && C(t).own === ME
                    )
                ) || "ol",
              need: nd
            };
          } else if (d.sBes) {
            Q.beside = Q.beside === d.sBes ? null : d.sBes;
            Q.prof = false;
            Q.menu = null;
            if (Q.beside) Q.fx = { kind: "side" };
          } else if (el.hasAttribute("data-s-besx")) {
            Q.beside = null;
          } else if (el.hasAttribute("data-s-list")) {
            Q.beside = null;
            Q.prof = false;
            Q.list = false;
          } /* a narrow window holds the list or a side column, never both */ else if (d.sNtch) {
            if (Q.nt) Q.nt.ch = d.sNtch;
          } else if (d.sNtneed != null) {
            if (Q.nt) Q.nt.need = +d.sNtneed;
          } else if (el.hasAttribute("data-s-ntok")) return ntOk(K);
          else if (el.hasAttribute("data-s-ntx")) {
            if (near(e, ".o01sheet") && !near(e, "button[data-s-ntx]")) return;
            Q.nt = null;
          } else if (d.sCh) {
            Q.ch = d.sCh;
            Q.menu = null;
          } else if (d.sNeed != null) {
            Q.need = d.sNeed === "" ? null : +d.sNeed;
            Q.menu = null;
          } else if (el.hasAttribute("data-s-fmenu")) menu("fmenu");
          else if (el.hasAttribute("data-s-hmenu")) menu("hmenu");
          else if (el.hasAttribute("data-s-more")) menu("more");
          else if (el.hasAttribute("data-s-prof")) {
            Q.prof = !Q.prof;
            Q.slide = Q.prof;
            if (Q.prof) Q.fx = { kind: "side" };
          } else if (el.hasAttribute("data-s-crit")) Q.crit = !Q.crit;
          else if (d.sSec) Q.sec[d.sSec] = !Q.sec[d.sSec];
          else if (el.hasAttribute("data-s-done")) return done(K);
          else if (el.hasAttribute("data-s-draft")) {
            Q.draft = true;
            Q.focus = true;
          } else if (el.hasAttribute("data-s-undraft")) {
            Q.draft = false;
            Q.ai = null;
            if (Q.sel) delete Q.text[Q.sel];
          } else if (el.hasAttribute("data-s-send")) return send(K);
          else if (el.hasAttribute("data-s-add")) {
            const X1 = data(K),
              o1 = X1.openNeeds();
            Q.sheet = true;
            Q.pick = X1.needOpen(X1.open) ? X1.open.i : o1.length ? o1[0].n.i : null;
          } /* PICKER: open needs only */ else if (d.sPick != null) Q.pick = +d.sPick;
          else if (el.hasAttribute("data-s-addok")) return addOk(K);
          again(K);
        });
        root.addEventListener("input", e => {
          const q = field(e, "[data-s-find]");
          if (q) {
            Q.q = q.value;
            filter(root);
          }
        });
      },
      esc(/** @type {App} */ K) {
        if (Q.nt) {
          Q.nt = null;
          again(K);
          return true;
        }
        if (Q.sheet) {
          Q.sheet = false;
          Q.pick = null;
          again(K);
          return true;
        }
        if (Q.menu || Q.fmenu || Q.hmenu || Q.more) {
          Q.menu = null;
          Q.fmenu = Q.hmenu = Q.more = false;
          again(K);
          return true;
        }
        if (Q.prof && Q.sel) {
          Q.prof = false;
          again(K);
          return true;
        }
        if (Q.beside && Q.sel) {
          Q.beside = null;
          again(K);
          return true;
        }
        if (Q.sel) {
          Q.sel = null;
          Q.draft = false;
          again(K);
          return true;
        }
      },
      key(k, e, /** @type {App} */ K) {
        if (Q.sheet || Q.nt) return;
        if (k === "j" || k === "k") {
          /** @type {(string | null)[]} */
          const ids = qsa(document, "#view .o01ib-r[data-s-th]:not([hidden])").map(r => r.dataset.sTh ?? "");
          if (!ids.length) return;
          const i = ids.indexOf(Q.sel);
          Q.sel = ids[Math.max(0, Math.min(ids.length - 1, i < 0 ? 0 : i + (k === "j" ? 1 : -1)))];
          Q.draft = false;
          Q.ai = null;
          Q.jump = true;
          Q.fx = { kind: "open" };
          again(K);
          return true;
        }
        if (k === "/") {
          const f = one(document, "#view [data-s-find]");
          if (f) {
            e.preventDefault();
            f.focus();
            return true;
          }
        }
        if (!Q.sel) return;
        const t = tOf(Q.sel);
        if (!t) return;
        if (k === "p") {
          Q.prof = !Q.prof;
          Q.slide = Q.prof;
          if (Q.prof) Q.fx = { kind: "side" };
          again(K);
          return true;
        }
        if (k === "b") {
          const o = threadsOf(t.p).filter((/** @type {Thread} */ x) => x.id !== t.id);
          if (o.length) {
            Q.beside = Q.beside ? null : o[0].id;
            Q.prof = false;
            if (Q.beside) Q.fx = { kind: "side" };
            again(K);
            return true;
          }
        }
        if (k === "u" && (t.draft || t.real) && (C(t).own == null || C(t).own === ME)) {
          e.preventDefault(); /* the key puts the draft in the box; it is not typed into it */
          if (t.real) {
            Q.focus = true;
            suggest(K, "friendly");
            return true;
          } /* a stored conversation: the draft of the AI step "write a message" */
          Q.draft = true;
          Q.focus = true;
          again(K);
          return true;
        }
        if (k === "r") {
          const ta = one(document, "#view [data-s-text]");
          if (ta) {
            e.preventDefault();
            ta.focus();
            return true;
          }
        }
        if (k === "e") {
          done(K);
          return true;
        }
        if (k === "a" && isNew(t)) {
          Q.sheet = true;
          Q.pick = data(K).open.i;
          again(K);
          return true;
        }
      }
    });
    function filter(/** @type {ParentNode} */ root) {
      const q = Q.q.trim().toLowerCase();
      let k = 0;
      qsa(root, ".o01ib-lw > .o01ib-r[data-s-th]").forEach(r => {
        const hit = !q || (r.dataset.q || "").includes(q);
        r.hidden = !hit;
        if (hit) k++;
      });
      qsa(root, ".o01ib-pg").forEach(g => {
        const h = one(g, "[data-s-fold]"),
          hit = !q || ((h && h.dataset.q) || "").includes(q);
        g.hidden = !hit;
        if (hit) k++;
      });
      const nf = one(root, ".o01ib-nf");
      if (nf) nf.hidden = k > 0;
    }
    function send(/** @type {App} */ K) {
      const t = tOf(Q.sel);
      if (!t) return;
      const ta = oneOf(document, "#view [data-s-text]", HTMLTextAreaElement),
        v = (ta ? ta.value : Q.text[t.id] || "").trim();
      if (!v) {
        K.toast("Write a message first");
        return;
      }
      if (liveReply(t)) return sendLive(K, t, v);
      keepDry(K, t, v);
    }
    function keepDry(/** @type {App} */ K, /** @type {Thread} */ t, /** @type {string} */ v) {
      /* a dry run: the text is kept in the conversation with the signed line; nothing leaves Moonshine */
      (C(t).replies = C(t).replies || []).push({ t: v, ch: t.ch, day: "Today", note: dry(t.ch) });
      keepNow();
      Q.draft = false;
      Q.ai = null;
      delete Q.text[t.id];
      Q.jump = true;
      Q.fx = { kind: "sent" };
      again(K);
    }
    /* a real answer (POST /api/actions/reply-message): one key per text, so a press again after an answer that was lost asks the same send and
     the server writes it once. Sent: the message joins the conversation at once. The server's dry run (real sending turned off meanwhile)
     is kept as a dry run here. A refusal is said in the server's words and the text stays in the box. */
    const SENT = new Map(); /* conversation id -> { v, key } */
    function sendLive(/** @type {App} */ K, /** @type {Thread} */ t, /** @type {string} */ v) {
      if (Q.sending) return;
      Q.sending = true;
      const was = SENT.get(t.id),
        key =
          was && was.v === v
            ? was.key
            : "rp-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
      SENT.set(t.id, { v, key });
      fetch("/api/actions/reply-message", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId: t.id, text: v, key })
      })
        .then(r =>
          r
            .json()
            .catch(() => null)
            .then(j => ({ ok: r.ok, j }))
        )
        .then(({ ok, j }) => {
          if (!ok || !j || j.ok !== true) {
            K.toast((j && j.error && j.error.message) || "Not sent: the server could not answer. Try again.");
            return;
          }
          SENT.delete(t.id);
          if (
            !(j.changes || []).some((/** @type {{ after?: string } | null | undefined} */ c) => c && c.after === "live")
          )
            return keepDry(K, t, v);
          const it = SRV.items.find(x => x.threadId === t.id);
          if (it) (it.sent = it.sent || []).push({ text: v, at: new Date().toISOString() });
          TH = null;
          DD = null;
          Q.draft = false;
          Q.ai = null;
          delete Q.text[t.id];
          Q.jump = true;
          again(K);
          K.toast(
            `Sent from your ${SVL("network")}. They leave any sequence they were in: you answer them yourself now.`
          );
        })
        .catch(() => K.toast("Not sent: the server could not be reached. Try again."))
        .then(() => {
          Q.sending = false;
        });
    }
    /* the person of an application joins the people when new: same keys as the people already there, saved with X.save("data") */
    function ensurePerson(/** @type {App} */ K, /** @type {Thread} */ t) {
      const X = data(K),
        D = K.D && K.D.people ? K.D.people : K.P,
        p = K.P[t.p];
      let i = D.indexOf(p);
      if (i < 0 && p && p.id != null) i = D.findIndex(x => x && x.id === p.id);
      if (i < 0 && p) {
        const had = new Map(Object.entries(p)),
          q = Object.entries(D[0] || p).map(([k, x]) => [k, had.get(k) ?? (Array.isArray(x) ? [] : null)]);
        D.push(JSON.parse(JSON.stringify(Object.fromEntries(q))));
        i = D.length - 1;
        X.save("data");
      }
      C(t).person = i;
      return i;
    }
    function suggest(/** @type {App} */ K, /** @type {string} */ tone) {
      const t = tOf(Q.sel),
        X = data(K);
      if (!t) return;
      const p = K.P[t.p],
        n = needOf(t) || X.open,
        id = t.id;
      const fo = !!Q.focus;
      Q.ai = "wait";
      Q.draft = true;
      again(K); /* fo: the box takes the focus again once the draft is in it */
      /* what the person does while the draft is written wins: a text typed in the box stays, a reply sent meanwhile closes the draft */
      const had = Q.text[id],
        sent = (C(t).replies || []).length,
        mine = () => Q.text[id] !== had || (C(t).replies || []).length !== sent;
      let late = false;
      const person = {
        name: p.name,
        headline: p.current,
        city: K.city(p),
        years: p.years_total,
        positions: (p.positions || [])
          .slice(0, 3)
          .map(x => ({ title: x.title, company: x.company, from: x.from, to: x.to })),
        lastMessage: (t.msgs.filter((/** @type {InboxMsg} */ m) => m.by === "them").slice(-1)[0] || {}).t || ""
      };
      Promise.resolve()
        .then(() =>
          AppStore.ai("write-message", {
            person,
            need: { title: n.need, client: n.client },
            step: { channel: CH[t.ch][0], intent: "reply" },
            tone,
            language: langOf(t)
          })
        )
        .then(answer => {
          /** @type {{ text?: string, sample?: boolean } | null} */
          const r = typeof answer === "object" ? answer : null;
          if ((late = mine())) return;
          if (!r || typeof r.text !== "string" || !r.text.trim()) throw new Error("no text");
          Q.text[id] = r.text.trim();
          /** @type {{ [id: string]: boolean }} */
          const smp = Q.smp || {};
          Q.smp = smp;
          smp[id] = r.sample === true;
          if (Q.sel === id) Q.ai = "ok";
        })
        .catch(() => {
          if ((late = mine())) return;
          Q.text[id] = t.draft ? t.draft.t : Q.text[id] || "";
          if (Q.sel === id) Q.ai = "fail";
        })
        .then(() => {
          if (Q.sel !== id) return;
          if (late) {
            if (Q.ai === "wait") {
              Q.ai = null;
              const w = document.querySelector("#view .o01ib-ain");
              if (w) w.remove();
            }
            return;
          } /* no redraw: the box keeps the focus */
          Q.draft = true;
          Q.focus = fo;
          again(K);
        });
    }
    function act(/** @type {App} */ K, /** @type {HTMLElement} */ el) {
      const d = el.dataset,
        t = Q.sel ? tOf(Q.sel) : null;
      if (d.sSmp != null) {
        K.toast(d.sSmp || "Sample");
        return;
      }
      if (!t) return;
      if (d.sAsk != null) {
        const o = tOf(d.sAsk) || t,
          h = C(o).own;
        K.toast(`Hand-over asked to ${h != null ? bN(K, h) : "the team"}: dry run, nothing was sent.`);
        return;
      }
      const c = C(t),
        who = K.P[t.p].short;
      if (d.sSuggest != null) return suggest(K, d.sSuggest || "friendly");
      if (d.sHand != null) {
        const i = +d.sHand;
        c.own = i;
        keep();
        K.toast(i === ME ? `${who}: assigned to you.` : `${who}: handed over to ${bN(K, i)}. Nothing was sent.`);
      } else if (el.hasAttribute("data-s-assign")) {
        c.own = ME;
        keep();
        K.toast(`${who}: assigned to you.`);
      } else if (el.hasAttribute("data-s-unread")) {
        c.unread = true;
        keep();
        Q.sel = null;
        Q.draft = false;
        K.toast(`${who}: marked as unread.`);
      } else if (el.hasAttribute("data-s-snooze")) {
        c.snooze = c.snooze ? null : "tomorrow 09:00";
        keep();
        K.toast(c.snooze ? `${who}: snoozed until tomorrow 09:00.` : `${who}: back on your list.`);
      } else if (el.hasAttribute("data-s-archive")) {
        const was = !!c.archived;
        c.archived = !was;
        keep();
        Q.sel = null;
        Q.draft = false;
        if (was && !archN()) Q.turn = "all";
        K.toast(was ? `${who}: back in the inbox.` : `${who}: archived.`);
      } else if (el.hasAttribute("data-s-reopen")) {
        c.status = "waiting";
        keep();
        K.toast(`${who}: waiting on you again.`);
      } else if (el.hasAttribute("data-s-decline")) {
        c.status = "declined";
        keep();
        K.toast(`${who}: not now. Nothing was sent.`);
      }
      again(K);
    }
    function done(/** @type {App} */ K) {
      const t = tOf(Q.sel);
      if (!t || !waits(t)) return;
      C(t).status = "done";
      keepNow();
      Q.done.add(t.id);
      const nx = (TH || []).find(
        (/** @type {Thread} */ x) =>
          !C(x).archived && waits(x) && turnOf(x) === "me" && chOk(x) && ndOk(x) && inTurn(x) && whoOk(x)
      ); /* the next thread that waits on the reader, never a colleague's */
      Q.sel = nx ? nx.id : null;
      Q.draft = false;
      Q.ai = null;
      Q.jump = true;
      again(K);
      K.toast(`${K.P[t.p].short}: done.${nx ? " Next conversation open." : ""}`);
    }
    function addOk(/** @type {App} */ K) {
      const t = tOf(Q.sel),
        X = data(K);
      if (!t || Q.pick == null) return;
      /* an application added to a need is handled: it no longer waits on anyone (the person is in the need; nothing is sent) */
      const c = C(t);
      c.need = Q.pick;
      c.added = true;
      if (c.own == null) c.own = ME;
      if (t.kind && c.status === "waiting") c.status = "answered";
      ensurePerson(K, t);
      keep();
      const n = X.needs[Q.pick];
      Q.sheet = false;
      Q.pick = null;
      again(K);
      K.toast(`Added to ${n.need}. Nothing was sent.`);
    }
  })();
}
