/* What was said with a person in this need, and what happened to them in it. In the sample the messages and the days are invented,
   made from the step the person is at. */
import type { App, InboxConv, InboxDoc, Person, WriteMessageBody } from "../../../../src/screen-types.ts";
import { O01CLOCK, O01SNAME } from "../data.ts";
import { draftToShow, noAi } from "../ai-draft.ts";
import { dayTime, sentBy } from "../last-contact.ts";
import { data, idx, isReal, noContact, steps } from "../people/members.ts";
import { notReady } from "../not-connected.ts";
import { decode } from "../person/text.ts";
import { messagesWith } from "../replies-waiting.ts";
import { O01INBOX } from "../screen-inbox.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { AppStore } from "../store.ts";
import { APPBRAND, APPSERVICE, plural } from "../words.ts";
import { inCrm, keep, kept, log, now, sequenceOf, sequences } from "./actions.ts";
import { people } from "./state.ts";

export type Said = { them: boolean; by: string; text: string; when: string; dry?: boolean; step?: string };
export type Talk = {
  /** the sequence they are in, and how far it went */
  sequence: string;
  far: string;
  said: Said[];
  /** the text of the box; null where nothing can be answered */
  draft: string | null;
};

const noInbox = (): InboxDoc => ({ c: {} });
/** the conversation the Inbox holds with them: under their own id, or one started on a page */
function threadOf(K: App, p: Person): InboxConv | null {
  if (p.id == null) return null;
  try {
    O01INBOX?.waitingIds(K);
  } catch {
    /* the Inbox shows its own error */
  }
  const doc: InboxDoc = AppStore.get("x.inbox", noInbox, 1),
    own = Object.entries(doc).find(([id]) => id === String(p.id))?.[1],
    mine = (who: string | undefined) => who === `id:${p.id}` || (!!p.bo?.id && who === `bo:${p.bo.id}`);
  if (own && "replies" in own && Array.isArray(own.replies)) return own;
  return Object.values(doc.c ?? {}).find(x => mine(x?.who) && Array.isArray(x.replies)) ?? null;
}
type Dry = string | { t: string; at?: string };
const dryRun = (x: Dry): Said & { at: number } => {
  const at = typeof x === "string" ? "" : (x.at ?? "");
  return {
    them: false,
    by: "Written by you",
    text: typeof x === "string" ? x : x.t,
    when: dayTime(at),
    dry: true,
    at: Date.parse(at) || 0
  };
};
/** the messages of the Inbox, then what was written here in a dry run */
const messagesOf = (K: App, p: Person, t: InboxConv | null): Said[] =>
  [
    ...messagesWith(K, idx(K, p)).map(m => ({
      them: m.them,
      by: m.them ? K.first(p) : m.dry ? "Written by you" : sentBy(m.by),
      text: m.text,
      when: dayTime(m.at),
      dry: m.dry,
      at: m.at || 0
    })),
    ...(t?.replies ?? []).flatMap(r =>
      r?.text
        ? [
            {
              them: true,
              by: K.first(p),
              text: r.text,
              when: dayTime(r.at),
              dry: false,
              at: Date.parse(r.at ?? "") || 0
            }
          ]
        : []
    ),
    ...(t ? (t.dry ?? []) : kept(K, p).sent).map(dryRun)
  ].sort((a, b) => a.at - b.at);

/** the first message of a sequence, as the sample writes it */
export const opening = (K: App, p: Person) =>
  `Hello ${K.first(p)}, I work with infrastructure owners in Belgium on contract and claim roles. Your path at ${decode(p.positions?.[0]?.company) || "your company"} caught my eye. Glad to connect.`;
function sampleTalk(K: App, p: Person): Omit<Talk, "sequence" | "draft"> {
  const step = P.stepOf(p),
    you = "Sent by you",
    ask = `Thanks for connecting, ${K.first(p)}. A client team in grid projects needs a ${data(K).open.need} from January. Your claims work looks close to it. Open to 15 minutes this week?`,
    yes =
      "Hello, thank you for reaching out. I am open to hear more. Can we speak Thursday after 17:00? I would like to know the daily rate range first.";
  if (step < 2) {
    const now = sequences().find(s => s.name === sequenceOf(K, p));
    return {
      far: `Step 1${now ? ` of ${now.steps}` : ""} is ready`,
      said: now ? [{ them: false, by: "Step 1", text: opening(K, p), when: "", dry: true }] : []
    };
  }
  return {
    far: step >= 3 ? "Stopped on the reply" : "Step 2 of 3 sent, the follow-up goes on 5 December",
    said: [
      {
        them: false,
        by: you,
        step: "Invitation with a note",
        text: opening(K, p),
        when: "Accepted 2 December, 21:15"
      },
      { them: false, by: you, step: "Message", text: ask, when: "Read 3 December, 17:50" },
      ...(step >= 3 ? [{ them: true, by: K.first(p), text: yes, when: "3 December, 18:04" }] : []),
      ...kept(K, p).sent.map(dryRun)
    ]
  };
}
export function talkOf(K: App, p: Person): Talk {
  const t = threadOf(K, p),
    real = isReal(K),
    own = kept(K, p).draft,
    name = t?.seq?.name || sequenceOf(K, p),
    step = P.stepOf(p);
  if (noContact(K, p)) return { sequence: "", far: "", said: messagesOf(K, p, t), draft: null };
  if (t || real) {
    const said = messagesOf(K, p, t),
      done = Number(t?.seq?.done) || 0,
      /* a person nobody wrote to yet is reached through a sequence, not an answer */
      answers = !!t || step >= 3 || said.some(m => !m.dry);
    return {
      sequence: name,
      far: t?.seq
        ? `${plural(done, "step")} done${t.seq.stoppedOnReply ? ", stopped on the reply" : ""}`
        : "Each step shows here before it goes",
      said,
      draft: answers ? (own ?? t?.draft ?? "") : null
    };
  }
  const answer = `Thank you ${K.first(p)}. Thursday at 17:30 works for me. The daily rate range is one of the first things I will share. Speak soon.`;
  return { ...sampleTalk(K, p), sequence: name, draft: step >= 3 ? (own ?? answer) : null };
}

/** what a message sent here would do: nothing leaves */
export const notSent = (from = APPSERVICE.networkName) =>
  `Not sent: dry run. Would go from your ${from} at ${O01CLOCK.todayIn(10)}`;
export const keepDraft = (K: App, p: Person, text: string) =>
  keep(K, p, r => {
    r.draft = text;
  });
export function send(K: App, p: Person) {
  const text = talkOf(K, p).draft?.trim(),
    t = threadOf(K, p);
  if (!text || notReady("messaging")) return;
  if (t) {
    t.dry = [...(t.dry ?? []), { t: text, at: now(), dry: true }];
    t.draft = null;
    AppStore.save("x.inbox");
    AppStore.flush();
  }
  keep(K, p, r => {
    if (!t) r.sent.push({ t: text, at: now() });
    r.draft = "";
  });
  ai.of = null;
  log(K, p, "send", "Reply written", "Not sent: dry run");
  K.toast(notSent());
  K.redraw();
}

/* ---- the draft of the AI ---- */

export const LANGS = [
  ["en", "EN", "English"],
  ["fr", "FR", "French"],
  ["nl", "NL", "Dutch"]
];
const langs = (): { lang: { [person: string]: string } } => AppStore.get("ui.profile", { lang: {} }, 1);
export const langOf = (p: Person) => LANGS.find(([id]) => id === langs().lang?.[p.id])?.[0] ?? "en";
/** the next draft is written in it; the one in the box stays */
export function setLang(K: App, p: Person, to: string) {
  const d = langs();
  d.lang = { ...d.lang, [p.id]: to };
  AppStore.save("ui.profile");
  K.redraw();
}
/** the last draft that was asked here: for whom, and how it went */
export const ai: { of: Person | null; st: "wait" | "fail" | "none" | "sample" | "ok" } = { of: null, st: "ok" };
export async function writeDraft(K: App, p: Person) {
  if (ai.of && ai.st === "wait") return;
  /* no AI: the text stays and a line says so; nothing is asked */
  if (noAi()) {
    Object.assign(ai, { of: p, st: "none" });
    K.redraw();
    return document.querySelector<HTMLElement>("[data-pf-draft]")?.focus();
  }
  const n = data(K).open,
    person: WriteMessageBody["person"] = {
      first: K.first(p),
      headline: decode(p.headline),
      location: decode(p.location),
      positions: (p.positions ?? []).slice(0, 3).map(x => ({
        title: decode(x.title),
        company: decode(x.company),
        from: x.from || null,
        to: x.to || null
      }))
    };
  Object.assign(ai, { of: p, st: "wait" });
  K.redraw();
  try {
    const r = draftToShow(
      await AppStore.ai("write-message", {
        person,
        need: { title: n?.need ?? "", client: n?.client ?? "" },
        step: { channel: "linkedin", intent: "reply" },
        tone: "warm",
        language: langOf(p)
      })
    );
    if ("none" in r) throw new Error("no text");
    keepDraft(K, p, r.text);
    ai.st = r.sample ? "sample" : "ok";
    K.toast(
      ai.st === "sample" ? "Sample draft. Nothing is sent" : `Draft written by ${APPBRAND.name} AI. Nothing is sent`
    );
  } catch {
    ai.st = "fail";
  }
  if (document.body.dataset.cur === "o01-profile") K.redraw();
}

/* ---- the activity ---- */

export type Did = { icon: string; what: string; how: string; day: string };
export function activityOf(K: App, p: Person): Did[] {
  const X = data(K),
    own = kept(K, p)
      .act.filter(a => a[2] !== "Scored again by AI")
      .map(([icon, , what, how, at]) => ({ icon, what, how, day: dayTime(at) }));
  if (isReal(K)) return own;
  const { open: n, model } = X,
    step = P.stepOf(p),
    score = X.scoreOf(p),
    by = `By ${(n.own.find(b => b.me) ?? n.own[0]).n}`,
    first = sequences()[0].name,
    early = people(K).indexOf(p) % 3 === 1,
    search = X.searches[early ? 1 : 0],
    line = (icon: string, what: string, how: string, day: string) => ({ icon, what, how, day }),
    at = (from: number, ...lines: Did[]) => (step >= from ? lines : []);
  return [
    ...own,
    ...at(5, line("file-check-2", "Sent to the client", `${n.client}, b${by.slice(1)}`, "3 December, 11:20")),
    ...at(4, line("video", "Interview held", "45 minutes, video call", "2 December, 16:00")),
    ...at(
      3,
      line("reply", `${steps()[3]} in ${APPSERVICE.search}`, "Stopped the sequence at step 2 of 3", "3 December, 18:04")
    ),
    ...at(
      2,
      line("send", "Invitation sent with a note", `Sequence ${first}, step 1 of 3`, "2 December, 09:30"),
      line("workflow", `Added to the sequence ${first}`, by, "2 December, 09:28")
    ),
    ...at(1, line("bookmark", `Status changed to ${steps()[1]}`, by, "1 December, 09:12")),
    ...(score == null
      ? []
      : [
          line(
            "target",
            `Scored ${score} by ${APPBRAND.name}`,
            `${plural(model.musts.length, "must-have")} and ${plural(model.scored.length, "scored criterion", "scored criteria")} read`,
            early ? "1 December, 14:01" : "1 December, 07:01"
          )
        ]),
    line(
      search.ic,
      `Found by the search ${O01SNAME ? O01SNAME(search) : search.name}`,
      early ? `Already in the CRM since ${2021 + (idx(K, p) % 4)}` : `${search.found} people in that run`,
      early ? "1 December, 14:00" : "1 December, 07:00"
    )
  ];
}
/** the history of a sample record; a real one comes from the CRM copy */
export function sampleHistory(K: App, p: Person): Did[] {
  const i = idx(K, p),
    line = (icon: string, what: string, how: string, day: string) => ({ icon, what, how, day }),
    made = kept(K, p).bo || P.addedToCrm(p);
  if (!inCrm(K, p)) return [];
  if (made) return [line("user-plus", "Record created", `By you, from ${APPBRAND.name}`, "Just now")];
  if (P.stepOf(p) >= 5)
    return [line("user-plus", "Record created", `By ${APPBRAND.name}, sent to the client`, "3 December")];
  return [
    line(
      "file-check-2",
      "Presented to a rail operator",
      "Project controls role, not retained",
      `June ${2022 + (i % 3)}`
    ),
    line("video", "Interview with the firm", "Notes in the file", `May ${2022 + (i % 3)}`),
    line("user-plus", "Record created", "From an application", `March ${2021 + (i % 4)}`)
  ];
}
