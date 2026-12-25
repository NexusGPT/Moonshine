/* The invented conversations of the sample, written for the ten people of its data. A real installation shows none of them. */
import type { App, Needs } from "../../../../src/screen-types.ts";
import type { Thread } from "./types.ts";

type Words = { networkHead: string; emailHead: string; search: string };
/** today, some minutes before now but not before that hour of the morning; how many minutes ago that is */
export type Today = (minutesAgo: number, place: number) => { time: string; ago: number };

export function sampleThreads(K: App, X: Needs, me: string, words: Words, brand: string, today: Today): Thread[] {
  const P = K.P,
    B = K.T.members,
    col = String(B[1].n).split(" ")[0],
    n0 = X.open,
    cl = n0.client,
    nt = n0.need,
    ten = X.needs.find(n => n.need === "Bid Manager") || X.needs[1];
  const f = (i: number) => K.first(P[i]),
    co = (i: number) => String(P[i].positions?.[0]?.company || "your company").trim();
  const ours = (by: number, at: string, via: string, t: string) => ({ by, at, via, t });
  return [
    {
      id: "dragos",
      meaning: "interested",
      p: 3,
      ch: "rec",
      need: n0,
      own: 0,
      wait: true,
      unread: true,
      ...today(79, 5),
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
          at: today(79, 5).time,
          t: `Hi ${me}, thanks for reaching out. The project sounds interesting. Is it a freelance or a fixed role, and how many days on site?`
        }
      ],
      draft: {
        t: `Hi ${f(3)}, thank you. It is a fixed role: you join our firm as a consultant on ${cl}'s infrastructure projects. On site is usually two or three days a week; I confirm the exact days with ${cl}. Could you send me your CV and a phone number? I can call you Thursday at 10:00 or Friday at 14:00.`,
        why: [
          ["Answers both questions", "type of contract, days on site"],
          ["Asks CV, phone, a slot", "what the need still misses"]
        ]
      },
      next: ["Answer both questions", "Then ask the CV, a phone number and a slot", "Today"]
    },
    {
      id: "dragos-li",
      meaning: "interested",
      p: 3,
      ch: "li",
      need: ten,
      own: 1,
      wait: true,
      unread: false,
      time: "Thursday",
      ago: 2880,
      msgs: [
        { day: "March 2025" },
        ours(
          1,
          "10:04",
          words.networkHead,
          `Hello ${f(3)}, a client in energy looks for a bid engineer. Would you like to talk?`
        ),
        { by: "them", at: "16:30", t: `Thank you ${col}, not for now. I just started a new project.` },
        { day: "Thursday 26 November" },
        ours(
          1,
          "09:15",
          words.networkHead,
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
      kind: "first",
      need: null,
      own: 0,
      wait: true,
      unread: true,
      ...today(100, 4),
      msgs: [
        { day: "Today" },
        {
          by: "them",
          at: today(100, 4).time,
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
      next: ["Add to a need", `${brand} proposes one need that fits`, "Today"]
    },
    {
      id: "esra",
      meaning: "interested",
      p: 5,
      ch: "li",
      need: n0,
      own: 0,
      wait: true,
      unread: false,
      ...today(128, 3),
      msgs: [
        { day: "28 November" },
        ours(
          0,
          "10:30",
          words.networkHead,
          `Hello ${f(5)}, ${cl} is looking for a ${nt}. Your role at ${co(5)} is close to the need. Open to a short call?`
        ),
        { day: "Today" },
        {
          by: "them",
          at: today(128, 3).time,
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
      need: ten,
      own: 1,
      wait: false,
      unread: false,
      time: "Monday",
      msgs: [
        { day: "Monday 30 November" },
        ours(1, "09:40", words.emailHead, `Dear ${f(5)}, a client looks for a bid manager. May I send you the role?`),
        { by: "them", at: "12:10", t: "Yes, please send it." },
        ours(1, "12:30", words.emailHead, "Here it is. Tell me what you think.")
      ],
      next: [`${col} holds this thread`, "Answered on Monday", "Done"]
    },
    {
      id: "bernard",
      meaning: "interested",
      p: 1,
      ch: "ol",
      need: n0,
      own: 0,
      wait: true,
      unread: true,
      ...today(165, 2),
      msgs: [
        { day: "27 November" },
        ours(
          0,
          "14:20",
          words.emailHead,
          `Dear ${f(1)}, ${cl} is looking for a ${nt}. Your contract work at ${co(1)} fits the need well. Could you send me your latest CV?`
        ),
        { day: "Today" },
        {
          by: "them",
          at: today(165, 2).time,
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
      kind: "app",
      need: null,
      own: null,
      wait: true,
      unread: false,
      ...today(182, 1),
      msgs: [
        {
          by: "them",
          at: today(182, 1).time,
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
      kind: "app",
      need: null,
      own: null,
      wait: true,
      unread: false,
      ...today(210, 0),
      msgs: [
        {
          by: "them",
          at: today(210, 0).time,
          t: `Applied to the post "Contract manager, Brussels" with a profile from ${words.search}.`,
          file: ["CV, 2 pages", "160 KB"]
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
      meaning: "interested",
      p: 4,
      ch: "li",
      need: n0,
      own: 0,
      wait: true,
      unread: false,
      time: "Yesterday",
      ago: 1440,
      lang: "Dutch",
      msgs: [
        { day: "Monday 30 November" },
        ours(
          0,
          "11:05",
          words.networkHead,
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
      meaning: "later",
      p: 6,
      ch: "ol",
      need: n0,
      own: 0,
      wait: true,
      unread: false,
      time: "Yesterday",
      ago: 1440,
      msgs: [
        { day: "Monday 30 November" },
        ours(
          0,
          "09:10",
          words.emailHead,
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
      need: n0,
      own: 0,
      wait: false,
      unread: false,
      time: "Monday",
      msgs: [
        { day: "Monday 30 November" },
        ours(
          0,
          "16:02",
          words.emailHead,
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
      need: ten,
      own: 1,
      wait: false,
      unread: false,
      time: "Tuesday",
      msgs: [
        { day: "Tuesday 1 December" },
        ours(1, "11:20", words.networkHead, `Hello ${f(7)}, a client looks for a bid manager. Open to talk?`),
        { by: "them", at: "13:05", t: "Yes, happy to. Send me the details by mail." },
        ours(1, "13:30", words.networkHead, "Great, I will send the details by mail.")
      ],
      next: [`${col} follows this person`, "Answered on Tuesday", "Done"]
    }
  ];
}
